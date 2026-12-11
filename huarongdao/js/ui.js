/* =========================================================
   4) 页面逻辑：渲染 / 拖拽 / 分级求助 / 防依赖计分
   ========================================================= */
(function () {
'use strict';
var HRD = window.HRD, ENG = window.HRDENG, C = window.HRDC, S = HRD.S;
function $(id) { return document.getElementById(id); }

var elBoard = $('board'), elBubble = $('bubble'), elOverlay = $('overlay'),
    elDialog = $('dialog'), elRain = $('rain'), elLvCards = $('lvCards'),
    elSkinRow = $('skinRow'), elMini = $('mini');

/* ---------------- 常量 ---------------- */
var FOCUS_MAX   = 100;
var COST_TIP    = 16;   // 讲方法（不代劳）
var COST_SHOW   = 30;   // 帮我搬一步
var COST_ROUTE  = 55;   // 看完整路线
var SELF_GAIN   = 3;    // 自己走对一步回一点能量
var TIP_CD      = 6000; // 思路冷却
var SHOW_CD     = 9000; // 演示冷却
var ROUTE_CD    = 20000;

/* ---------------- 对局状态 ---------------- */
var G = {
  skin: S.skin || 'hero', level: null, pz: null, startPz: null,
  cell: 60, step: 0, focus: FOCUS_MAX,
  helpCount: 0, tipUsed: 0, showUsed: 0, routeUsed: 0,
  consecHelp: 0, over: false, t0: 0, timer: null, elapsed: 0,
  optimal: null, undo: [], sel: null, drag: null, lastHint: null
};
var lastTipAt = 0, lastShowAt = 0, lastRouteAt = 0;

/* =========================================================
   通用工具
   ========================================================= */
function fmtTime(sec) {
  var m = Math.floor(sec / 60), s = sec % 60;
  return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
}
function sayIt(text, speak) {
  elBubble.textContent = text;
  elBubble.classList.add('show');
  clearTimeout(sayIt._t);
  sayIt._t = setTimeout(function () { elBubble.classList.remove('show'); }, 3800);
  if (speak) HRD.say(text.replace(/[^\u4e00-\u9fa5A-Za-z0-9，。！？~ ]/g, ''));
}
function showModal() { elOverlay.classList.add('show'); }
function hideModal() { elOverlay.classList.remove('show'); }

/* =========================================================
   首页 / 选关
   ========================================================= */
function goHome() {
  stopTimer();
  show('scHome');
  renderLevels();
  syncTopChips();
}
function show(id) {
  var scs = document.querySelectorAll('.screen');
  for (var i = 0; i < scs.length; i++) scs[i].classList.toggle('is-active', scs[i].id === id);
}
function syncTopChips() {
  $('valCoins').textContent = S.coins;
  $('valMedal').textContent = S.medals;
  $('valDone').textContent = HRD.totalDone();
  $('btnSound').classList.toggle('off', !S.sound);
  $('btnSound').textContent = S.sound ? '🔊' : '🔇';
}
function renderLevels() {
  // 皮肤高亮
  var skins = elSkinRow.querySelectorAll('.skin');
  for (var i = 0; i < skins.length; i++)
    skins[i].classList.toggle('on', skins[i].getAttribute('data-skin') === G.skin);

  var lv = C.LEVELS[G.skin] || [];
  var meta = C.SKIN[G.skin];
  var html = '';
  for (var j = 0; j < lv.length; j++) {
    var L = lv[j], best = S.best[L.id];
    html +=
      '<button class="dcard ' + L.cls + '" data-lv="' + L.id + '">' +
        '<span class="dc-badge">' + L.badge + '</span>' +
        (best ? '<span class="dc-best">👣 ' + best + '</span>' : '') +
        '<span class="dc-ico">' + L.ico + '</span>' +
        '<h3>' + L.name + '</h3>' +
        '<div class="dc-star">' + L.star + '</div>' +
        '<p>' + meta.goalWord + ' · ' + L.tip + '</p>' +
        '<span class="dc-grid">' + L.grid + '</span>' +
      '</button>';
  }
  elLvCards.innerHTML = html;
  $('lvLabel').textContent = '「' + meta.label + '」挑一个关卡';
  $('homeNote').innerHTML = meta.exit
    ? '🌟 玩法：拖动方块，把 <b>' + meta.goalWord + '</b> 移到最下方的<b>城门</b>。<br>卡住可以「求助」，但自己动手才有 <b>🎖️ 独立勋章</b>！'
    : '🌟 玩法：借助唯一的空格，把所有数字按 <b>1、2、3…</b> 排好。<br>别急着求助，一行一行还原更有成就感！';
}

/* =========================================================
   开局
   ========================================================= */
function startLevel(lvId) {
  var lv = C.LEVELS[G.skin], L = null;
  for (var i = 0; i < lv.length; i++) if (lv[i].id === lvId) L = lv[i];
  if (!L) L = lv[0];
  G.level = L;
  show('scPlay');
  buildPuzzle(L);
  HRD.voiceInit();
  sayIt('🏯 ' + L.name + '：' + L.tip, true);
}
function buildPuzzle(L) {
  var pz = L.build();
  G.pz = pz; G.startPz = ENG.clonePz(pz);
  G.step = 0; G.focus = FOCUS_MAX;
  G.helpCount = 0; G.tipUsed = 0; G.showUsed = 0; G.routeUsed = 0;
  G.consecHelp = 0; G.over = false; G.undo = []; G.sel = null; G.lastHint = null;
  G.elapsed = 0; G.t0 = Date.now();
  G.optimal = null;
  clearHintMarks();
  layout(); renderBoard(); syncPanel(); startTimer();
  $('statusName').textContent = G.skin === 'slide' ? '数字排队开始！' : '出发啦！';
  $('statusSub').textContent = C.SKIN[G.skin].label + ' · ' + L.name;
  renderGoal();
  // 轻量题（非固定名局）才异步计算最优步数，避免大布局卡顿
  if (!L.fixed) { setTimeout(function () { computeOptimalAsync(pz, L); }, 30); }
}
function computeOptimalAsync(pz, L) {
  var sol = null;
  try { sol = ENG.solveBFS(ENG.clonePz(pz), 120000); } catch (e) { sol = null; }
  if (G.level === L && !G.over) {
    G.optimal = sol ? sol.length : null;
    syncPanel();
  }
}
function computeOptimal(pz) {
  // 保留：4×5 华容道可解状态总数有限（~6.5万），BFS 总能快速完成
  if (pz.winType === 'order') return null;
  try {
    var sol = ENG.solveBFS(ENG.clonePz(pz), 160000);
    return sol ? sol.length : null;
  } catch (e) { return null; }
}

/* =========================================================
   棋盘渲染
   ========================================================= */
function layout() {
  var frame = elBoard.parentNode;
  var availW = frame.clientWidth - 28;         // 减去 padding
  var availH = Math.max(240, window.innerHeight * 0.56);
  var cell = Math.floor(Math.min(availW / G.pz.W, availH / G.pz.H));
  cell = Math.max(38, Math.min(96, cell));
  G.cell = cell;
  elBoard.style.width = (cell * G.pz.W) + 'px';
  elBoard.style.height = (cell * G.pz.H) + 'px';
  elBoard.style.backgroundSize = cell + 'px ' + cell + 'px, ' + cell + 'px ' + cell + 'px';
}
function renderBoard() {
  elBoard.innerHTML = '';
  // 出口标记（exit 类）：贴在棋盘底边的城门开口处
  if (G.pz.winType === 'exit') {
    var gate = document.createElement('div');
    gate.className = 'gate';
    var gw = getHeroW(), gh = getHeroH();
    gate.style.left = (G.pz.goal.x * G.cell) + 'px';
    gate.style.top = ((G.pz.goal.y + gh) * G.cell) + 'px';  // hero 底边 = 城门线
    gate.style.width = (gw * G.cell) + 'px';
    gate.style.height = '0';
    gate.innerHTML = '<span class="gk">🏮 城门</span>';
    elBoard.appendChild(gate);
  }
  for (var i = 0; i < G.pz.pieces.length; i++) {
    var p = G.pz.pieces[i];
    var t = document.createElement('div');
    t.className = 'tile' + (p.type === 'hero' ? ' hero' : '');
    t.setAttribute('data-id', p.id);
    place(t, p);
    var colors = C.tileColors(p.type);
    var fs = Math.min(p.w, p.h) >= 2 ? G.cell * 0.5
             : Math.max(15, G.cell * (p.h === 2 ? 0.42 : 0.5));
    var inner;
    if (G.skin === 'hero') {
      // 三国人物版：大卡通头像 + 角落/底部小汉字
      inner = faceAvatarHTML(p.label, colors[0], colors[1], p);
    } else if (G.skin === 'slide') {
      var nc = C.numColors(parseInt(p.label, 10) || 1);
      inner = faceHTML(p.label, '', nc[0], nc[1], fs);
      t.style.setProperty('--c', nc[0]);
    } else {
      inner = faceHTML(p.label, subLabel(p), colors[0], colors[1], fs);
    }
    t.innerHTML = inner;
    bindTile(t, p);
    elBoard.appendChild(t);
  }
  markOrderOk();
}
function getHeroW() { var hp = ENG.getHero(G.pz); return hp ? hp.w : 2; }
function getHeroH() { var hp = ENG.getHero(G.pz); return hp ? hp.h : 2; }
function faceHTML(main, sub, c1, c2, fs) {
  return '<div class="face" style="--c:' + c1 + ';--c2:' + c2 + ';--fs:' + Math.round(fs) + 'px">'
    + '<span class="t-main">' + main + '</span>'
    + (sub ? '<span class="t-sub">' + sub + '</span>' : '') + '</div>';
}
/* 人物版头像：卡通头像占主，汉字变小放底部 */
var FACE_MAP = {
  '曹操': 'caocao', '关羽': 'guanyu', '张飞': 'zhangfei',
  '赵云': 'zhaoyun', '马超': 'machao', '黄忠': 'huangzhong', '兵': 'bing'
};
function faceAvatarHTML(name, c1, c2, p) {
  var key = FACE_MAP[name] || 'bing';
  var svg = window.HRDF ? window.HRDF.face(key) : '';
  // 横将（宽>高）用左右布局，头像居左、名字居右；其余上下布局
  var dir = (p && p.w > p.h) ? ' av-row' : ' av-col';
  return '<div class="face face-avatar' + dir + '" style="--c:' + c1 + ';--c2:' + c2 + '">'
    + '<div class="ava">' + svg + '</div>'
    + '<span class="t-name">' + name + '</span></div>';
}
function subLabel(p) {
  if (G.skin === 'dg') return p.type === 'hero' ? '曹操' :
    p.type === 'v' ? '竖将' : p.type === 'h' ? '横将' : '兵';
  if (G.skin === 'hero') {
    return p.type === 'v' ? '竖' : p.type === 'h' ? '横' : p.type === 's' ? '卒' : '';
  }
  return '';
}
function tileEl(pid) { return elBoard.querySelector('.tile[data-id="' + pid + '"]'); }
function place(el, p) {
  el.style.left = (p.x * G.cell) + 'px';
  el.style.top = (p.y * G.cell) + 'px';
  el.style.width = (p.w * G.cell) + 'px';
  el.style.height = (p.h * G.cell) + 'px';
}
function reposition() {
  for (var i = 0; i < G.pz.pieces.length; i++) {
    var el = tileEl(G.pz.pieces[i].id); if (el) place(el, G.pz.pieces[i]);
  }
}
/* 数字华容道：把归位的块标绿 */
function markOrderOk() {
  if (G.pz.winType !== 'order') return;
  for (var i = 0; i < G.pz.pieces.length; i++) {
    var p = G.pz.pieces[i], el = tileEl(p.id); if (!el) continue;
    el.classList.toggle('ok', p.goal && p.x === p.goal.x && p.y === p.goal.y);
  }
}

/* =========================================================
   交互：拖拽 + 点击箭头（兼容 iOS Safari / 触控屏）
   优先 Pointer 事件；不支持时退回 touch/mouse。
   监听绑到 window，避免 setPointerCapture 失败时滑出方块丢事件。
   ========================================================= */
var HAS_POINTER = !!(window.PointerEvent);
function pt(ev) {
  // 统一取坐标：Pointer/Mouse 用 clientX/Y，Touch 用第一指
  if (ev.touches && ev.touches.length) return { x: ev.touches[0].clientX, y: ev.touches[0].clientY };
  if (ev.changedTouches && ev.changedTouches.length) return { x: ev.changedTouches[0].clientX, y: ev.changedTouches[0].clientY };
  return { x: ev.clientX, y: ev.clientY };
}
function bindTile(t, p) {
  if (HAS_POINTER) t.addEventListener('pointerdown', function (e) { onDown(e, t, p); });
  else {
    t.addEventListener('touchstart', function (e) { onDown(e, t, p); }, { passive: false });
    t.addEventListener('mousedown', function (e) { onDown(e, t, p); });
  }
  t.addEventListener('contextmenu', function (e) { e.preventDefault(); });
}
function onDown(e, t, p) {
  if (G.over) return;
  if (e.cancelable) e.preventDefault();
  HRD.actx();
  var start = pt(e);
  var startX = start.x, startY = start.y;
  var dirs = ['left', 'right', 'up', 'down'].map(function (k) {
    return { k: k, ext: maxExt(p, ENG.dirByKey(k)) };
  });
  var movable = dirs.filter(function (d) { return d.ext > 0; });
  G.drag = { p: p, t: t, sx: startX, sy: startY, moved: false,
    ox: p.x, oy: p.y, dirs: movable, axis: null, dir: null, off: 0 };
  if (HAS_POINTER && t.setPointerCapture) { try { t.setPointerCapture(e.pointerId); } catch (err) {} }

  function mv(ev) {
    if (!G.drag) return;
    if (ev.cancelable) ev.preventDefault();  // 阻止 iOS 拖动时页面滚动
    var c = pt(ev);
    var dx = c.x - startX, dy = c.y - startY;
    if (!G.drag.axis) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      var horiz = Math.abs(dx) >= Math.abs(dy);
      var want = horiz ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
      var found = null;
      for (var i = 0; i < movable.length; i++) if (movable[i].k === want) found = movable[i];
      if (!found) { // 尝试反方向（华容道可来回推）
        var opp = { left: 'right', right: 'left', up: 'down', down: 'up' }[want];
        for (var j = 0; j < movable.length; j++) if (movable[j].k === opp) found = movable[j];
      }
      if (!found) { G.drag = null; reposition(); off(); return; }
      G.drag.axis = horiz ? 'x' : 'y'; G.drag.dir = found.k; G.drag.ext = found.ext;
      t.classList.add('drag');
    }
    var d = ENG.dirByKey(G.drag.dir);
    var raw = (G.drag.axis === 'x') ? (dx * d.dx) : (dy * d.dy);
    raw = Math.max(0, Math.min(raw, G.drag.ext * G.cell));
    G.drag.off = raw;
    t.style.left = ((G.drag.ox + d.dx * raw / G.cell) * G.cell) + 'px';
    t.style.top = ((G.drag.oy + d.dy * raw / G.cell) * G.cell) + 'px';
    G.drag.moved = true;
  }
  function up(ev) {
    off();
    t.classList.remove('drag');
    if (!G.drag) return;
    if (G.drag.moved && G.drag.dir) {
      var cells = Math.round(G.drag.off / G.cell);
      if (cells >= 1) commitMove(p, G.drag.dir, cells);
      else reposition();
      G.drag = null;
      return;
    }
    G.drag = null;
    // 视为点击（tap）：选中并显示方向箭头
    selectTile(p, movable);
  }
  function off() {
    if (HAS_POINTER) {
      window.removeEventListener('pointermove', mv);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    } else {
      window.removeEventListener('touchmove', mv);
      window.removeEventListener('touchend', up);
      window.removeEventListener('touchcancel', up);
      window.removeEventListener('mousemove', mv);
      window.removeEventListener('mouseup', up);
    }
  }
  if (HAS_POINTER) {
    window.addEventListener('pointermove', mv, { passive: false });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  } else {
    window.addEventListener('touchmove', mv, { passive: false });
    window.addEventListener('touchend', up);
    window.addEventListener('touchcancel', up);
    window.addEventListener('mousemove', mv);
    window.addEventListener('mouseup', up);
  }
}
function maxExt(p, dir) {
  var ext = 0, np = ENG.clonePz(G.pz), tp = ENG.getPiece(np, p.id);
  for (var s = 0; s < Math.max(G.pz.W, G.pz.H); s++) {
    if (ENG.canMove(np, tp, dir)) { ENG.applyMove(np, tp.id, dir); ext++;
      tp = ENG.getPiece(np, p.id); }
    else break;
  }
  return ext;
}
function selectTile(p, movable) {
  clearArrows();
  var els = elBoard.querySelectorAll('.tile');
  for (var i = 0; i < els.length; i++) els[i].classList.remove('sel');
  var el = tileEl(p.id); if (el) el.classList.add('sel');
  G.sel = p.id;
  for (var m = 0; m < movable.length; m++) {
    var d = movable[m]; if (!d.ext) continue;
    var arrow = makeArrow(p, d);
    elBoard.appendChild(arrow);
  }
}
function makeArrow(p, d) {
  var dir = ENG.dirByKey(d.k);
  var a = document.createElement('button');
  a.className = 'arw'; a.setAttribute('data-arrow', p.id + ':' + d.k);
  a.textContent = { left: '◀', right: '▶', up: '▲', down: '▼' }[d.k];
  var R = 21; // 与 CSS .arw 半宽一致
  var cx = (p.x + (d.k === 'left' ? -0.5 : d.k === 'right' ? p.w - 0.5 : (p.w - 1) / 2)) * G.cell;
  var cy = (p.y + (d.k === 'up' ? -0.5 : d.k === 'down' ? p.h - 0.5 : (p.h - 1) / 2)) * G.cell;
  a.style.left = (cx + G.cell * 0.5 - R) + 'px';
  a.style.top = (cy + G.cell * 0.5 - R) + 'px';
  // 不在 pointerdown 里 preventDefault，否则 iOS 会吞掉 click；只阻止冒泡到棋盘
  a.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
  a.addEventListener('touchstart', function (e) { e.stopPropagation(); }, { passive: true });
  a.addEventListener('mousedown', function (e) { e.stopPropagation(); });
  var fired = false;
  function go(e) {
    e.stopPropagation();
    if (fired) return; fired = true;
    setTimeout(function () { fired = false; }, 400);
    commitMove(p, d.k, 1);
  }
  a.addEventListener('click', go);
  return a;
}
function clearArrows() {
  var ar = elBoard.querySelectorAll('.arw');
  for (var i = 0; i < ar.length; i++) ar[i].parentNode.removeChild(ar[i]);
}
function trySmartMove(p) {
  // 双击：朝第一个能走的方向走一步（低龄友好）
  var ds = ENG.DIRS;
  for (var i = 0; i < ds.length; i++) {
    if (ENG.canMove(G.pz, p, ds[i])) { commitMove(p, ds[i].k, 1); return; }
  }
}

/* 提交移动（cells 个单格），并计步 */
function commitMove(p, dirKey, cells) {
  var dir = ENG.dirByKey(dirKey);
  var moved = 0;
  G.undo.push({ id: p.id, dir: dirKey, count: 0, before: ENG.progress(G.pz) });
  for (var i = 0; i < cells; i++) {
    var cur = ENG.getPiece(G.pz, p.id);
    if (!ENG.canMove(G.pz, cur, dir)) break;
    ENG.applyMove(G.pz, p.id, dir);
    moved++;
  }
  if (!moved) { G.undo.pop(); return; }
  G.undo[G.undo.length - 1].count = moved;
  G.step += moved;
  clearArrows(); clearHintMarks();
  reposition(); markOrderOk();
  HRD.play('slide');
  // 独立奖励：自己走且离目标更近 -> 回能量
  var after = ENG.progress(G.pz), before = G.undo[G.undo.length - 1].before;
  if (G.consecHelp === 0 && after > before + 1e-6) G.focus = Math.min(FOCUS_MAX, G.focus + SELF_GAIN);
  if (G.consecHelp > 0 && after > before) G.consecHelp = Math.max(0, G.consecHelp - 1);
  if (Math.random() < 0.22 && ENG.progress(G.pz) > 0.55) sayIt(C.pick(C.CHAT.stuckNear));
  syncPanel();
  checkDone();
}
function undo() {
  if (!G.undo.length) { sayIt('还没有可以撤销的步子~'); return; }
  var u = G.undo.pop(), dir = ENG.dirByKey(u.dir), back = { left: 'right', right: 'left', up: 'down', down: 'up' }[u.dir];
  for (var i = 0; i < u.count; i++) {
    var cur = ENG.getPiece(G.pz, u.id);
    if (ENG.canMove(G.pz, cur, ENG.dirByKey(back))) ENG.applyMove(G.pz, u.id, back);
  }
  G.step = Math.max(0, G.step - u.count);
  HRD.play('back'); clearArrows(); reposition(); markOrderOk(); syncPanel();
}

/* =========================================================
   分级求助
   ========================================================= */
function thinkAloud() {
  if (G.over) return;
  HRD.play('hint');
  var tips = C.CHAT.helpThink;
  var lv = G.level;
  var line = (lv && lv.tip) ? ('🧠 本关口诀：' + lv.tip + ' 想一想谁能走进空位？') : C.pick(tips);
  sayIt(line, true);
  // 免费，但会“说一次就够”，多按会轮换不同提示，避免变成答案
  G.consecHelp = 0;
  syncPanel();
}
function giveTip() {
  if (G.over) return;
  if (!focusReady(lastTipAt, TIP_CD, 'cdTip')) return;
  if (G.focus < COST_TIP) { lowEnergy(); return; }
  var h = ENG.hintMove(G.pz, 130000);
  if (!h) { sayIt('这一步要绕一绕，先按「重来」换个思路试试～'); return; }
  lastTipAt = Date.now();
  spend(COST_TIP); G.helpCount++; G.tipUsed++; G.consecHelp++;
  markHint(h.move);
  var p = ENG.getPiece(G.pz, h.move.pid);
  var name = describePiece(p);
  var dirTxt = { up: '往上', down: '往下', left: '往左', right: '往右' }[h.move.dir];
  var lead = C.pick(C.CHAT.helpTip);
  sayIt(lead + '试试把「' + name + '」' + dirTxt + '挪一格，剩下的自己走！我不会帮你搬哦～', true);
  nudge(); syncPanel();
}
function showOne() {
  if (G.over) return;
  if (!focusReady(lastShowAt, SHOW_CD, 'cdShow')) return;
  if (G.focus <= 0) { lowEnergy(); return; }
  var h = ENG.hintMove(G.pz, 130000);
  if (!h) { sayIt('找不到可走的一步，按「重来」吧。'); return; }
  lastShowAt = Date.now();
  spend(COST_SHOW); G.helpCount++; G.showUsed++; G.consecHelp++;
  var p = ENG.getPiece(G.pz, h.move.pid);
  commitMoveAssisted(p, h.move.dir, 1);
  sayIt(C.pick(C.CHAT.helpShow));
  nudge(); syncPanel();
}
function showRoute() {
  if (G.over) return;
  if (!focusReady(lastRouteAt, ROUTE_CD, 'cdRoute')) return;
  if (G.focus < COST_ROUTE) { lowEnergy(); return; }
  if (G.pz.winType === 'order') {
    // 数字华容道：只给“让数字更接近归位”的前几步
    return drawRoute(greedyPlan(4), true);
  }
  var sol = ENG.solveBFS(G.pz, 160000);
  if (!sol || !sol.length) {
    var steps = greedyPlan(3);
    if (!steps.length) { sayIt('这局太大，先用「给个思路」一步步来吧～'); return; }
    return drawRoute(steps, true);
  }
  drawRoute(sol.slice(0, Math.min(6, sol.length)), false);
}
function greedyPlan(k) {
  var np = ENG.clonePz(G.pz), out = [];
  for (var i = 0; i < k; i++) {
    var g = ENG.greedyMove(np); if (!g) break;
    out.push(g); ENG.applyMove(np, g.pid, g.dir);
  }
  return out;
}
function drawRoute(steps, isGuess) {
  lastRouteAt = Date.now();
  spend(COST_ROUTE); G.helpCount++; G.routeUsed++; G.consecHelp++;
  clearHintMarks();
  var desc = [];
  for (var i = 0; i < steps.length; i++) {
    var p = ENG.getPiece(G.pz, steps[i].pid);
    desc.push((i + 1) + '.' + describePiece(p) + ({ up: '↑', down: '↓', left: '←', right: '→' }[steps[i].dir]));
    var el = tileEl(steps[i].pid);
    if (el) el.classList.add(i === 0 ? 'hintmove' : 'hintnext');
  }
  sayIt('🗺️ 接下来可以这样走：' + desc.join(' → ') +
    (isGuess ? '（大致方向）' : '（最优路线开头）') + '，剩下的自己完成会更好哦～', true);
  nudge(); syncPanel();
}
/* 求助“帮我搬”提交（消耗但不给独立奖励） */
function commitMoveAssisted(p, dirKey, cells) {
  var dir = ENG.dirByKey(dirKey);
  var cur = ENG.getPiece(G.pz, p.id);
  if (!ENG.canMove(G.pz, cur, dir)) return;
  ENG.applyMove(G.pz, p.id, dir);
  G.step += cells;
  clearArrows(); clearHintMarks(); reposition(); markOrderOk(); HRD.play('pick');
  syncPanel(); checkDone();
}
function describePiece(p) {
  if (G.skin === 'slide') return '数字' + p.label;
  if (G.skin === 'dg') {
    var m = C.DIGIT_TIPS[p.type] || ('数字' + p.label);
    return m;
  }
  return p.label;
}
function spend(cost) { G.focus = Math.max(0, G.focus - cost); }
function lowEnergy() {
  HRD.play('bad');
  sayIt('⚡ 独立思考能量不够啦！这一格自己试试看，你可以的～', true);
}
function focusReady(lastAt, cd, elId) {
  var wait = Math.ceil((cd - (Date.now() - lastAt)) / 1000);
  if (wait > 0) {
    HRD.play('bad');
    sayIt('🕐 求助冷却中，先自己走 ' + wait + ' 秒，让大脑动一动～');
    return false;
  }
  return true;
}
function nudge() {
  if (G.consecHelp >= 3) setTimeout(function () { sayIt(C.pick(C.CHAT.warn), true); }, 1100);
}
function markHint(mv) {
  clearHintMarks();
  var el = tileEl(mv.pid); if (el) el.classList.add('hintmove');
  var p = ENG.getPiece(G.pz, mv.pid), dir = ENG.dirByKey(mv.dir);
  var hint = document.createElement('div');
  hint.className = 'cellhint'; hint.setAttribute('data-hint', '1');
  hint.style.left = ((p.x + dir.dx) * G.cell + 2) + 'px';
  hint.style.top = ((p.y + dir.dy) * G.cell + 2) + 'px';
  hint.style.width = (p.w * G.cell - 4) + 'px';
  hint.style.height = (p.h * G.cell - 4) + 'px';
  elBoard.appendChild(hint);
}
function clearHintMarks() {
  // .cellhint 是单独生成的遮罩，可以直接删掉；
  // .hintmove / .hintnext 是贴在方块本身上的高亮类，
  // 只能去掉类名，不能把方块从棋盘上删掉（否则一移动方块就消失）。
  var ov = elBoard.querySelectorAll('.cellhint');
  for (var i = 0; i < ov.length; i++) ov[i].parentNode.removeChild(ov[i]);
  var hl = elBoard.querySelectorAll('.hintmove,.hintnext');
  for (var j = 0; j < hl.length; j++) {
    hl[j].classList.remove('hintmove');
    hl[j].classList.remove('hintnext');
  }
}

/* =========================================================
   面板同步 / 计时
   ========================================================= */
function syncPanel() {
  $('valTime').textContent = fmtTime(G.elapsed);
  $('valStep').textContent = G.step;
  $('valOpt').textContent = G.optimal ? G.optimal : '?';
  $('valHelp').textContent = G.helpCount;
  var prog = ENG.progress(G.pz);
  $('progBar').style.width = Math.round(prog * 100) + '%';
  $('progLabel').textContent = G.pz.winType === 'order'
    ? ('已归位 ' + Math.round(prog * 100) + '%')
    : ('主角离城门 ' + (prog >= 1 ? '就在门口！' : '还差 ' + ENG.heroDist(G.pz) + ' 步'));
  $('focusFill').style.width = Math.round(G.focus) + '%';
  // 求助按钮可用性
  $('btnShow').disabled = G.focus <= 0;
  $('btnTip').disabled = G.focus < COST_TIP;
  updateCd('cdTip', lastTipAt, TIP_CD);
  updateCd('cdShow', lastShowAt, SHOW_CD);
  var rBtn = $('btnRoute');
  if (rBtn) rBtn.disabled = G.focus < COST_ROUTE;
  syncTopChips();
}
function updateCd(elId, lastAt, cd) {
  var el = $(elId); if (!el) return;
  var wait = Math.ceil((cd - (Date.now() - lastAt)) / 1000);
  if (wait > 0) { el.hidden = false; el.textContent = wait + 's'; }
  else el.hidden = true;
}
function startTimer() {
  stopTimer();
  G.t0 = Date.now();
  G.timer = setInterval(function () {
    if (G.over) return;
    G.elapsed = Math.floor((Date.now() - G.t0) / 1000);
    $('valTime').textContent = fmtTime(G.elapsed);
    updateCd('cdTip', lastTipAt, TIP_CD);
    updateCd('cdShow', lastShowAt, SHOW_CD);
  }, 500);
}
function stopTimer() { if (G.timer) { clearInterval(G.timer); G.timer = null; } }

function renderGoal() {
  var meta = C.SKIN[G.skin];
  if (G.pz.winType === 'order') {
    var n = G.pz.n || G.pz.W, html = '';
    html = 'grid-template-columns:repeat(' + n + ',1fr)';
    elMini.setAttribute('style', html);
    var cells = '';
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
      var v = y * n + x + 1;
      var placed = false;
      var p = findNum(v);
      if (p && p.x === p.goal.x && p.y === p.goal.y) placed = true;
      cells += '<b class="' + (placed ? 'hi' : '') + '">' + (v < n * n ? v : '') + '</b>';
    }
    elMini.innerHTML = cells;
    $('goalText').textContent = '把 1~' + (n * n - 1) + ' 按顺序排好，右下角留空';
  } else {
    elMini.setAttribute('style', 'grid-template-columns:repeat(' + G.pz.W + ',1fr)');
    var grid = [];
    for (var yy = 0; yy < G.pz.H; yy++) { grid[yy] = []; for (var xx = 0; xx < G.pz.W; xx++) grid[yy][xx] = ''; }
    for (var i = 0; i < G.pz.pieces.length; i++) {
      var pc = G.pz.pieces[i];
      if (pc.x === G.pz.goal.x && pc.y === G.pz.goal.y) { grid[pc.y][pc.x] = '★'; }
    }
    var html2 = '';
    for (var r = G.pz.H - 1; r >= 0; r--) { for (var c = 0; c < G.pz.W; c++) {
      html2 += '<b class="' + (grid[r][c] === '★' ? 'hi' : '') + '">' + (grid[r][c] || '') + '</b>';
    } }
    elMini.innerHTML = html2;
    $('goalText').textContent = '把「' + meta.goalWord + '」移到底部门口（★ 位置）';
  }
}
function findNum(v) {
  for (var i = 0; i < G.pz.pieces.length; i++) if (G.pz.pieces[i].label === String(v)) return G.pz.pieces[i];
  return null;
}

/* =========================================================
   完成判定 + 计分（独立勋章 / 星级）
   ========================================================= */
function checkDone() {
  renderGoal();
  if (!ENG.isWin(G.pz)) { syncPanel(); return; }
  G.over = true; stopTimer();
  var assisted = G.showUsed + G.routeUsed;
  var independent = assisted === 0 && G.tipUsed === 0;
  var stars = 3;
  if (assisted >= 1) stars = 2;
  if (assisted >= 3 || G.routeUsed >= 2) stars = 1;
  if (G.optimal && G.step > G.optimal * 2.2 && assisted === 0) stars = Math.max(2, stars);

  var lid = G.level.id;
  S.done[lid] = (S.done[lid] || 0) + 1;
  var coins = 4 + stars * 2 + (independent ? 3 : 0);
  S.coins += coins;
  if (!S.best[lid] || G.step < S.best[lid]) S.best[lid] = G.step;
  if (!S.bestTime[lid] || G.elapsed < S.bestTime[lid]) S.bestTime[lid] = G.elapsed;

  var gotMedal = false;
  if (independent) { S.medals++; S.streak++; gotMedal = true; if (S.streak > S.bestStreak) S.bestStreak = S.streak; }
  else { S.streak = 0; }
  HRD.save();

  var hp = ENG.getHero(G.pz);
  if (hp) { var el = tileEl(hp.id); if (el) el.classList.add('esc'); }
  HRD.play('win'); if (gotMedal) HRD.play('medal');
  starRain();
  setTimeout(function () { winDialog(stars, coins, gotMedal, independent); }, 650);
}
function winDialog(stars, coins, gotMedal, independent) {
  var s = '';
  for (var i = 0; i < 3; i++) s += '<i class="' + (i < stars ? 'on' : '') + '">⭐</i>';
  var best = S.best[G.level.id], bt = S.bestTime[G.level.id];
  $('dialog').innerHTML =
    '<div class="dg-ico">' + (gotMedal ? '🎖️' : '🎉') + '</div>' +
    '<h2>' + (independent ? '全靠自己通关！' : '成功脱险！') + '</h2>' +
    '<div class="stars">' + s + '</div>' +
    '<p>' + C.pick(independent ? C.CHAT.win : C.CHAT.winHelp) + '</p>' +
    '<div class="stat">' +
      '<span>👣 步数 ' + G.step + (G.optimal ? ' / 最优 ' + G.optimal : '') + '</span>' +
      '<span>⏱️ ' + fmtTime(G.elapsed) + '</span>' +
      '<span>💡 求助 ' + G.helpCount + '</span>' +
    '</div>' +
    '<div class="loot">🪙 +' + coins + ' 智慧星星</div>' +
    (gotMedal ? '<div class="medal">🎖️ 获得「独立小英雄勋章」！连续 ' + S.streak + ' 局</div>'
              : '<div class="medal" style="background:#fff6e0">不用「帮我搬/看路线」通关，就能拿 🎖️ 勋章哦</div>') +
    '<div class="dg-btns">' +
      '<button class="btn btn-green" id="dlgNext">➡️ 下一关</button>' +
      '<button class="btn btn-blue" id="dlgAgain">🔄 再玩这关</button>' +
      '<button class="btn" id="dlgHome">🏠 选关</button>' +
    '</div>';
  showModal();
  syncTopChips();
  $('dlgNext').onclick = function () { hideModal(); nextLevel(); };
  $('dlgAgain').onclick = function () { hideModal(); buildPuzzle(G.level); };
  $('dlgHome').onclick = function () { hideModal(); goHome(); };
}
function nextLevel() {
  var lv = C.LEVELS[G.skin], idx = 0;
  for (var i = 0; i < lv.length; i++) if (lv[i].id === G.level.id) idx = i;
  var nx = lv[Math.min(lv.length - 1, idx + 1)];
  startLevel(nx.id);
}
function starRain() {
  var em = ['⭐', '🎉', '✨', '🏆', '🎈', '🪙'];
  elRain.innerHTML = '';
  for (var i = 0; i < 22; i++) {
    var s = document.createElement('i');
    s.textContent = em[i % em.length];
    s.style.left = (Math.random() * 100) + 'vw';
    s.style.animationDuration = (1.6 + Math.random() * 1.4) + 's';
    s.style.animationDelay = (Math.random() * 0.5) + 's';
    elRain.appendChild(s);
  }
  setTimeout(function () { elRain.innerHTML = ''; }, 3200);
}

/* =========================================================
   玩法说明 / 档案
   ========================================================= */
function showRules() {
  var meta = C.SKIN[G.skin];
  var legend = '';
  if (meta.exit) {
    var names = G.skin === 'dg'
      ? ['1=曹操(2×2)', '2=竖将(1×2)', '3=横将(2×1)', '4=小兵(1×1)']
      : ['曹操(2×2)', '五虎将(1×2/2×1)', '小兵(1×1)'];
    for (var i = 0; i < names.length; i++) legend += '<span>' + names[i] + '</span>';
  } else legend = '<span>只能把方块滑进相邻空格</span><span>不能跳过</span>';
  $('dialog').innerHTML =
    '<div class="dg-ico">📖</div><h2>怎么玩</h2>' +
    '<div class="rules">' +
      (meta.exit
        ? '<p>把 <b>' + meta.goalWord + '</b> 移到棋盘<b>最下方的城门</b>，就算闯关成功！</p>'
        : '<p>利用唯一的空格，把所有数字按 <b>1、2、3…</b> 顺序排好。</p>') +
      '<h5>规则</h5><ol>' +
        '<li>只能用<b>空位</b>滑动方块，<b>不能跳</b>过别的方块。</li>' +
        '<li>一次拖动算一步，越少步数越厉害。</li>' +
        '<li>先想清楚目标位置，再动手挪。</li></ol>' +
      '<h5>方块大小</h5><div class="legend">' + legend + '</div>' +
      '<h5>求助分级（越靠上越靠自己）</h5><ul>' +
        '<li>🤔 <b>我再想想</b>：免费讲方法，不给答案。</li>' +
        '<li>🔍 <b>给个思路</b>：指出该动哪一块，但<b>不帮你搬</b>。</li>' +
        '<li>👀 <b>演示一步</b>：帮你走一步（消耗较多能量）。</li>' +
        '<li>🗺️ <b>看路线</b>：直接给开头几步（消耗最多，慎用！）。</li></ul>' +
      '<div class="hint">🎖️ 一局里<b>不用「演示一步/看路线」</b>通关，就能拿到「独立小英雄勋章」。求助越依赖，能量越少——多用大脑，少点按钮！</div>' +
    '</div>' +
    '<div class="dg-btns"><button class="btn btn-primary" id="dlgClose">知道啦！</button></div>';
  showModal();
  $('dlgClose').onclick = hideModal;
}

/* =========================================================
   事件绑定
   ========================================================= */
// closest 兼容很老的 WebKit（iOS 9 以下）
function closestEl(el, sel) {
  if (el.closest) return el.closest(sel);
  while (el && el !== document) {
    if (el.matches ? el.matches(sel) :
      (el.msMatchesSelector ? el.msMatchesSelector(sel) : false)) return el;
    el = el.parentNode;
  }
  return null;
}
function bindUI() {
  elSkinRow.addEventListener('click', function (e) {
    var b = closestEl(e.target, '.skin'); if (!b) return;
    G.skin = b.getAttribute('data-skin'); S.skin = G.skin; HRD.save();
    HRD.play('tap'); renderLevels();
  });
  elLvCards.addEventListener('click', function (e) {
    var b = closestEl(e.target, '.dcard'); if (!b) return;
    HRD.play('tap'); startLevel(b.getAttribute('data-lv'));
  });
  $('btnHome').onclick = function () { HRD.play('tap'); goHome(); };
  $('btnBack').onclick = function () { HRD.play('tap'); goHome(); };
  $('btnLobby').onclick = function () { window.location.href = '../index.html'; };
  $('btnSound').onclick = function () {
    S.sound = !S.sound; HRD.save(); syncTopChips(); if (S.sound) HRD.play('coin');
  };
  $('btnRules').onclick = showRules;
  $('btnUndo').onclick = function () { undo(); };
  $('btnReset').onclick = function () {
    if (G.over) return;
    G.pz = ENG.clonePz(G.startPz); G.step = 0; G.undo = []; G.over = false;
    clearHintMarks(); reposition(); markOrderOk(); renderGoal(); syncPanel();
    HRD.play('back'); sayIt('🧹 摆回原样，再想想第一步怎么走～');
  };
  $('btnNew').onclick = function () {
    buildPuzzle(G.level); HRD.play('tap'); sayIt('🔄 换了一道新题，加油！');
  };
  $('btnNext').onclick = function () { hideModal(); nextLevel(); };
  $('btnThink').onclick = thinkAloud;
  $('btnTip').onclick = giveTip;
  $('btnShow').onclick = showOne;
  $('btnRoute').onclick = showRoute;
  elOverlay.addEventListener('click', function (e) { if (e.target === elOverlay) hideModal(); });
  document.addEventListener('keydown', function (e) {
    if (!$('scPlay').classList.contains('is-active')) return;
    if (e.key === 'z' || e.key === 'Z') undo();
    else if (e.key === 'r' || e.key === 'R') $('btnReset').click();
  });
  window.addEventListener('resize', function () {
    if ($('scPlay').classList.contains('is-active') && G.pz) { layout(); reposition(); clearArrows(); clearHintMarks(); }
  });
}

/* ---------------- 启动 ---------------- */
bindUI();
goHome();
})();
