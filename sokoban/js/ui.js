/* =========================================================
   4) 游戏逻辑：选关 → 推箱 → 悔棋 → 分级求助 → 结算
   ========================================================= */
(function () {
'use strict';

var D = window.SKDATA, S = window.SK.S, K = window.SK, E = window.SKB;
var CHAT = D.CHAT;
var ALL = D.flat();                       /* 18 关，按顺序 */

/* ---------------- 小工具 ---------------- */
function $(id) { return document.getElementById(id); }
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function fmt(sec) {
  if (sec < 0) sec = 0;
  var m = Math.floor(sec / 60), s = sec % 60;
  return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
}
function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function show(id) {
  var list = document.querySelectorAll('.screen');
  for (var i = 0; i < list.length; i++) list[i].classList.toggle('is-active', list[i].id === id);
}
var DIRGLYPH = { up: '▲', down: '▼', left: '◀', right: '▶' };

/* ---------------- 对局状态 ---------------- */
var G = null;
var lastStepAt = 0, lastDemoAt = 0;
var round = 0;                 /* 每开一局 +1：作废上一局残留的 setTimeout */
var anim = { timer: null, running: false };

function newGame(item) {
  var lv = E.parse(item.lv.rows);
  return {
    key: item.key, pack: item.pack.id, idx: ALL.indexOf(item),
    meta: item.lv, lv: lv, st: E.newState(lv),
    hist: [], steps: 0, pushes: 0, helps: 0, consecHelp: 0,
    focus: 100, over: false, t0: 0, timer: null, elapsed: 0
  };
}
function doneCount() {
  var lv = G.lv, n = 0;
  for (var i = 0; i < G.st.boxes.length; i++) if (E.onGoal(lv, G.st.boxes[i])) n++;
  return n;
}
function skinIco() {
  var m = D.skinMap(); var sk = m[S.skin] || m.kid;
  return sk ? sk.ico : '🧒';
}

/* =========================================================
   首页：仓库 + 关卡格 + 皮肤
   ========================================================= */
function renderPacks() {
  var box = $('packCards'), html = '';
  for (var i = 0; i < D.PACKS.length; i++) {
    var pk = D.PACKS[i];
    var first = null, cleared = 0, total = pk.levels.length;
    for (var j = 0; j < pk.levels.length; j++) {
      var key = pk.id + '#' + j;
      if (K.isCleared(key)) cleared++;
      if (j === 0) first = key;
    }
    var locked = cleared === 0 && i > 0 && !K.isCleared(D.PACKS[i - 1].id + '#' + (D.PACKS[i - 1].levels.length - 1));
    html += '<button class="dcard' + (pk.id === S.pack ? ' on' : '') + (locked ? ' locked' : '') + '" data-pack="' + pk.id + '">'
      + '<span class="dc-badge">' + pk.tag + '</span>'
      + (locked ? '<span class="dc-lock">🔒</span>' : '')
      + '<span class="dc-ico">' + pk.ico + '</span>'
      + '<h3>' + esc(pk.name) + '</h3>'
      + '<p>' + esc(pk.sub) + '</p>'
      + '<span class="dc-grid">已通 ' + cleared + ' / ' + total + ' 关</span>'
      + '</button>';
  }
  box.innerHTML = html;
  var btns = box.querySelectorAll('.dcard');
  for (var k = 0; k < btns.length; k++) {
    btns[k].addEventListener('click', function () {
      var pid = this.getAttribute('data-pack');
      var locked = this.classList.contains('locked');
      if (locked) { K.play('block'); setBubble('这个仓库还没解锁，先把前面的关卡通过去～'); return; }
      K.play('tap'); S.pack = pid; K.save();
      renderPacks(); renderLevels(); syncHome();
    });
  }
}
function renderLevels() {
  var pk = D.packMap()[S.pack] || D.PACKS[0];
  var box = $('levelGrid'), html = '';
  for (var j = 0; j < pk.levels.length; j++) {
    var item = null;
    for (var f = 0; f < ALL.length; f++) if (ALL[f].key === pk.id + '#' + j) { item = ALL[f]; break; }
    var unlocked = K.unlockedAt(ALL, ALL.indexOf(item));
    var cleared = K.isCleared(item.key);
    var best = S.best[item.key];
    var isSel = (S.curLevel === item.key);
    html += '<button class="lcell' + (cleared ? ' done' : '') + (unlocked ? '' : ' lock') + (isSel ? ' on' : '') + '" data-key="' + item.key + '" data-lock="' + (unlocked ? '0' : '1') + '">'
      + (cleared ? '<span class="lc-star">⭐</span>' : '')
      + '<span class="lc-ico">' + (unlocked ? item.lv.face : '🔒') + '</span>'
      + '<span class="lc-no">' + (ALL.indexOf(item) + 1) + (best ? ' · ' + best : '') + '</span>'
      + '</button>';
  }
  box.innerHTML = html;
  var btns = box.querySelectorAll('.lcell');
  for (var k = 0; k < btns.length; k++) {
    btns[k].addEventListener('click', function () {
      if (this.getAttribute('data-lock') === '1') { K.play('block'); setBubble('先通过上一种关卡才能解锁哦～'); return; }
      K.play('tap');
      S.curLevel = this.getAttribute('data-key'); K.save();
      renderLevels(); syncHome();
    });
  }
}
function renderSkins() {
  var box = $('skinRow'), html = '';
  var have = K.levelsCleared();
  for (var i = 0; i < D.SKINS.length; i++) {
    var sk = D.SKINS[i];
    var ok = have >= sk.need;
    html += '<button class="skm' + (sk.id === S.skin ? ' on' : '') + (ok ? '' : ' lock') + '" data-skin="' + sk.id + '" data-lock="' + (ok ? '0' : '1') + '" title="' + esc(sk.note) + '">'
      + (ok ? '' : '<span class="skm-lock">🔒</span>')
      + '<span class="skm-ico">' + sk.ico + '</span>'
      + '<span class="skm-name">' + esc(sk.name) + '</span>'
      + '</button>';
  }
  box.innerHTML = html;
  var btns = box.querySelectorAll('.skm');
  for (var k = 0; k < btns.length; k++) {
    btns[k].addEventListener('click', function () {
      if (this.getAttribute('data-lock') === '1') { K.play('block'); setBubble('多通几关就能解锁这个小人了～'); return; }
      K.play('tap'); S.skin = this.getAttribute('data-skin'); K.save();
      renderSkins();
      if (G && !G.over) renderBoard();
    });
  }
}
function currentItem() {
  if (S.curLevel) for (var i = 0; i < ALL.length; i++) if (ALL[i].key === S.curLevel) return ALL[i];
  /* 默认选当前仓库里第一个已解锁、未通过的关 */
  var pk = D.packMap()[S.pack] || D.PACKS[0];
  for (var j = 0; j < ALL.length; j++) {
    if (ALL[j].pack.id === pk.id && K.unlockedAt(ALL, j) && !K.isCleared(ALL[j].key)) return ALL[j];
  }
  for (var m = 0; m < ALL.length; m++) if (K.unlockedAt(ALL, m)) return ALL[m];
  return ALL[0];
}
function syncHome() {
  $('valDone').textContent = K.levelsCleared();
  $('valTotal').textContent = ALL.length;
  $('valMedal').textContent = S.medals;
  $('valCoins').textContent = S.coins;
  var item = currentItem();
  S.curLevel = item.key;
  var box = $('levelGrid').querySelectorAll('.lcell');
  for (var i = 0; i < box.length; i++) box[i].classList.toggle('on', box[i].getAttribute('data-key') === item.key);

  var cleared = K.isCleared(item.key), best = S.best[item.key];
  $('btnGo').textContent = cleared ? '🔁 再挑战这一关' : '▶ 开始第 ' + (item.idx + 1) + ' 关';
  var note = '当前：' + item.pack.ico + ' ' + item.pack.name + ' · 第 ' + (item.idx + 1) + ' 关「' + item.lv.name
    + '」，最少要推 <b>' + item.lv.par + '</b> 下。<b>一次求助都不点</b>通关能拿 🎖️ 独立勋章。';
  if (best) note += ' 你这只的最好成绩是 ' + best + ' 推。';
  if (S.streak >= 2) note += ' 已连续 ' + S.streak + ' 关零求助！';
  $('homeNote').innerHTML = note;
}

/* =========================================================
   建盘 / 渲染
   ========================================================= */
function renderBoard() {
  var board = $('board'), lv = G.lv;
  board.style.gridTemplateColumns = 'repeat(' + lv.w + ',1fr)';
  var boxSet = {}, i;
  for (i = 0; i < G.st.boxes.length; i++) boxSet[G.st.boxes[i]] = i;

  var html = '';
  for (var idx = 0; idx < lv.w * lv.h; idx++) {
    var cls = 'cell', inner = '';
    if (lv.walls[idx]) cls += ' wall';
    else {
      cls += E.onGoal(lv, idx) ? ' goal' : ' floor';
      if (boxSet[idx] !== undefined) {
        var on = E.onGoal(lv, idx);
        inner += '<span class="box' + (on ? ' on' : '') + '" data-box="' + idx + '">📦</span>';
      }
      if (idx === G.st.player) inner += '<span class="man">' + skinIco() + '</span>';
    }
    html += '<span class="' + cls + '" data-idx="' + idx + '">' + inner + '</span>';
  }
  board.innerHTML = html;
}
function cellEl(idx) { return $('board').querySelector('.cell[data-idx="' + idx + '"]'); }

/* =========================================================
   开局 / 结束
   ========================================================= */
function startLevel(item) {
  stopAnim(); stopTimer(); K.stopSay();
  round++;
  G = newGame(item);
  lastStepAt = 0; lastDemoAt = 0;
  show('scPlay');
  renderBoard();
  syncPanel();
  $('face').textContent = skinIco();
  $('statusName').textContent = '把箱子推进光圈！';
  $('statusSub').textContent = item.pack.name + ' · ' + item.lv.name;
  $('phName').textContent = '第 ' + (item.idx + 1) + ' 关 · ' + item.lv.name;
  $('phPar').innerHTML = '目标 <b>' + item.lv.par + '</b> 步推动';
  setTip(item.lv.tip || '走到箱子后面，把它推进光圈');
  setBubble('');
  K.play('start');
  K.say(pick(CHAT.start));
  G.t0 = Date.now();
  G.timer = setInterval(onTick, 1000);
}

function doMove(dir) {
  if (!G || G.over) return { ok: false };
  var snap = { player: G.st.player, boxes: G.st.boxes.slice() };
  var prev = G.st.boxes.slice();
  var r = E.move(G.st, dir);
  if (!r.ok) {
    K.play('block');
    var lv = G.lv, w = lv.w;
    var pr = E.rowOf(G.st.player, w) + (dir === 'up' ? -1 : dir === 'down' ? 1 : 0);
    var pc = E.colOf(G.st.player, w) + (dir === 'left' ? -1 : dir === 'right' ? 1 : 0);
    var t = pr * w + pc;
    if (E.boxAt({ lv: lv, boxes: prev }, t) >= 0) setBubble(pick(CHAT.block));
    else setBubble(pick(CHAT.bad));
    return { ok: false };
  }
  /* 记录到历史，方便悔棋 */
  G.hist.push(snap);
  if (G.hist.length > D.MAX_UNDO) G.hist.shift();
  G.steps++;
  var pushed = false, landedGoal = -1;
  for (var i = 0; i < G.st.boxes.length; i++) {
    if (G.st.boxes[i] !== prev[i]) {
      pushed = true;
      if (E.onGoal(G.lv, G.st.boxes[i])) landedGoal = G.st.boxes[i];
      break;
    }
  }
  if (pushed) { G.pushes++; S.totalPush++; }

  renderBoard();
  var manEl = cellEl(G.st.player); if (manEl) { var mm = manEl.querySelector('.man'); if (mm) mm.classList.add('walk'); }
  if (pushed) {
    if (landedGoal >= 0) {
      var ge = cellEl(landedGoal); if (ge) { var gb = ge.querySelector('.box'); if (gb) gb.classList.add('pop'); }
      K.play('done', doneCount());
      if (G.consecHelp === 0) G.focus = Math.min(100, G.focus + D.SELF_GAIN);
      setBubble(pick(CHAT.done));
    } else {
      K.play('push');
    }
    checkDeadlock();
  } else {
    K.play('step');
  }
  syncPanel();
  if (E.isWin(G.st)) win();
  return { ok: true, pushed: pushed };
}

function checkDeadlock() {
  var stuck = E.stuckBoxes(G.st);
  if (stuck.length) {
    setTip('⚠️ 有箱子卡进死角了，点「↩ 退一步」回到刚才吧。');
    setBubble(pick(CHAT.block));
  }
}

function undo() {
  if (!G || G.over || anim.running) return;
  if (!G.hist.length) { setBubble('已经是最开始啦'); return; }
  var s = G.hist.pop();
  G.st.player = s.player; G.st.boxes = s.boxes;
  G.steps++; K.play('undo');
  renderBoard(); syncPanel();
  setTip('退回来了，看看是不是哪里推错了。');
}

/* =========================================================
   分级求助
   ========================================================= */
function thinkAloud() {
  if (!G || G.over) return;
  K.play('hint');
  var line = pick(CHAT.think);
  setTip('🧠 ' + line);
  K.say(line);
  G.consecHelp = 0;
}
/* 教我推一步：算出解，走到并执行第一次推动，然后停下 */
function hintStep() {
  if (!G || G.over || anim.running) return;
  if (!ready(lastStepAt, D.STEP_CD)) return;
  if (G.focus < D.COST_STEP) { lowEnergy(); return; }
  var res = E.solve(G.st, { limit: 90000, maxPush: 40 });
  if (!res.found || !res.path.length) { setTip('这一关我一下子也没想出走法，先自己试试别的方向？'); return; }
  lastStepAt = Date.now();
  spend(D.COST_STEP); G.helps++; G.consecHelp++;
  K.play('hint'); K.say(pick(CHAT.step));
  var slice = firstPushSlice(res.path);
  runAnim(slice, 300, function () {
    setTip('看见没？箱子就是被这样推进光圈的，接下来你来。');
  });
  syncPanel(); nudge();
}
/* 看整关走法：把整条解自动演一遍 */
function fullDemo() {
  if (!G || G.over || anim.running) return;
  if (!ready(lastDemoAt, D.DEMO_CD)) return;
  if (G.focus < D.COST_DEMO) { lowEnergy(); return; }
  var res = E.solve(G.st, { limit: 120000, maxPush: 60 });
  if (!res.found || !res.path.length) { setTip('这关有点难，我暂时也没算出完整走法，先自己挪两步试试～'); return; }
  lastDemoAt = Date.now();
  spend(D.COST_DEMO); G.helps += 2; G.consecHelp += 2;
  K.play('hint'); K.say(pick(CHAT.demo));
  setTip('看我怎么走，看的时候也能点一下棋盘打断。');
  runAnim(res.path, 260, function () {
    if (G && !G.over) setTip('看懂了吗？点「🔄 重来本关」自己再走一遍。');
  });
  syncPanel(); nudge();
}
/* 在整条 path 里截到第一次真正推动箱子为止（含那一步） */
function firstPushSlice(path) {
  var sc = E.cloneState(G.st), out = [];
  for (var i = 0; i < path.length; i++) {
    var before = sc.boxes.join(',');
    var r = E.move(sc, path[i]);
    if (!r.ok) break;
    out.push(path[i]);
    if (sc.boxes.join(',') !== before) break;   /* 这一步推动了 */
  }
  return out;
}
function runAnim(dirs, ms, done) {
  var i = 0, r = round;
  anim.running = true; G.lock = true;
  var tick = function () {
    if (r !== round || !G) { stopAnim(); return; }
    if (i >= dirs.length) { anim.running = false; G.lock = false; if (done) done(); return; }
    doMove(dirs[i++]);
    if (G.over) { anim.running = false; G.lock = false; return; }
    anim.timer = setTimeout(tick, ms);
  };
  tick();
}
function stopAnim() {
  if (anim.timer) { clearTimeout(anim.timer); anim.timer = null; }
  anim.running = false;
  if (G) G.lock = false;
}

function spend(c) { G.focus = Math.max(0, G.focus - c); }
function lowEnergy() {
  K.play('block'); K.say(pick(CHAT.lowE));
  setTip('⚡ 独立思考能量不够啦，先自己推几步试试～');
}
function ready(lastAt, cd) {
  var wait = Math.ceil((cd - (Date.now() - lastAt)) / 1000);
  if (wait > 0) { K.play('block'); K.say('等一下下，' + wait + ' 秒后再求助～'); return false; }
  return true;
}
function nudge() {
  if (G.consecHelp >= 3) setTimeout(function () { setTip('🙌 求助用得多啦，接下来这几只试试自己想。'); }, 900);
}

/* =========================================================
   结算
   ========================================================= */
function win() {
  if (G.over) return;
  G.over = true; stopTimer(); stopAnim();
  var indep = G.helps === 0;
  var atPar = G.pushes <= G.meta.par + 2;
  var stars = indep ? (atPar ? 3 : 2) : (G.helps <= 2 ? 2 : 1);
  var coins = indep ? (atPar ? 8 : 6) : 3;

  S.coins += coins;
  S.done[G.key] = (S.done[G.key] || 0) + 1;
  if (!S.best[G.key] || G.pushes < S.best[G.key]) S.best[G.key] = G.pushes;
  if (!S.bestTime[G.key] || G.elapsed < S.bestTime[G.key]) S.bestTime[G.key] = G.elapsed;
  if (indep) { S.medals++; S.streak++; if (S.streak > S.bestStreak) S.bestStreak = S.streak; }
  else S.streak = 0;
  K.save();

  K.play(indep ? 'medal' : 'win');
  rain(indep ? 60 : 36);
  $('face').textContent = '🤩';
  $('statusName').textContent = '全部推进光圈啦！';
  setTip(pick(CHAT.win));
  K.say(pick(CHAT.win));
  if (indep) { var r = round; setTimeout(function () { if (r === round) K.say(pick(CHAT.medal)); }, 1500); }
  syncPanel();

  var nxt = ALL[G.idx + 1];
  var title = indep ? '🎖️ 全靠你自己！' : '🎉 过关啦！';
  var body = '<div class="dg-score">'
    + '<span>⭐ ' + stars + ' 星</span>'
    + '<span>📦 推 ' + G.pushes + ' / 目标 ' + G.meta.par + '</span>'
    + '<span>⏱️ ' + fmt(G.elapsed) + '</span>'
    + '<span>🪙 +' + coins + '</span>'
    + '</div>'
    + '<p>走了 <b>' + G.steps + '</b> 步，用了 <b>' + G.helps + '</b> 次求助。</p>'
    + (indep
        ? '<p>💛 ' + pick(CHAT.free) + '</p>'
        : '<p>下一次试试少用求助，能量和勋章都会更多哦。</p>')
    + '<div class="dg-row">'
    + (nxt ? '<button class="btn btn-green" id="aNext">➡ 下一关</button>' : '<button class="btn btn-green" id="aNext">🔁 再玩一次</button>')
    + '<button class="btn" id="aRe">🔁 重玩本关</button>'
    + '<button class="btn" id="aHome">🏠 选关</button>'
    + '</div>';
  openDlg(title, '', body);

  bind('aNext', function () { closeDlg(); if (nxt) startLevel(nxt); else startLevel(ALL[G.idx]); });
  bind('aRe', function () { closeDlg(); startLevel(ALL[G.idx]); });
  bind('aHome', function () { closeDlg(); toHome(); });
}

/* =========================================================
   面板 / 计时
   ========================================================= */
function setTip(text) { $('boardTip').textContent = text; }
function setBubble(text) {
  var b = $('bubble');
  if (!text) { b.classList.remove('show'); return; }
  b.textContent = text; b.classList.add('show');
}
function syncPanel() {
  $('valTime').textContent = fmt(G.elapsed);
  $('valStep').textContent = G.steps;
  $('valPush').textContent = G.pushes;
  $('valHelp').textContent = G.helps;
  var total = G.st.boxes.length, dn = doneCount();
  var pct = total ? Math.round(dn / total * 100) : 0;
  $('progBar').style.width = pct + '%';
  $('progLabel').textContent = '已推进 ' + dn + ' / ' + total + ' 只';
  $('focusFill').style.width = Math.max(0, Math.min(100, G.focus)) + '%';
  $('valCoins').textContent = S.coins;
  $('valDone').textContent = K.levelsCleared();
  $('valMedal').textContent = S.medals;
  /* 目标点小灯 */
  var dots = '';
  for (var i = 0; i < total; i++) dots += '<i class="' + (i < dn ? 'on' : '') + '"></i>';
  $('goalDots').innerHTML = dots;
  $('btnStep').disabled = G.focus < D.COST_STEP;
  $('btnDemo').disabled = G.focus < D.COST_DEMO;
  $('face').className = 'face' + (G.helps === 0 ? ' happy' : (G.focus > 55 ? '' : ' think'));
  if (!G.over) $('statusName').textContent = G.helps === 0 ? '全靠你自己，真棒！' : '继续推，别放弃';
  updateCd('cdStep', lastStepAt, D.STEP_CD);
  updateCd('cdDemo', lastDemoAt, D.DEMO_CD);
}
function updateCd(elId, lastAt, cd) {
  var el = $(elId); if (!el) return;
  var left = Math.ceil((cd - (Date.now() - lastAt)) / 1000);
  if (left > 0) { el.hidden = false; el.textContent = left; }
  else if (!el.hidden) { el.hidden = true; }
}
function onTick() {
  if (!G || G.over) return;
  G.elapsed = Math.floor((Date.now() - G.t0) / 1000);
  $('valTime').textContent = fmt(G.elapsed);
  updateCd('cdStep', lastStepAt, D.STEP_CD);
  updateCd('cdDemo', lastDemoAt, D.DEMO_CD);
}
function stopTimer() { if (G && G.timer) { clearInterval(G.timer); G.timer = null; } }

/* =========================================================
   弹层 + 彩带
   ========================================================= */
function openDlg(title, sub, body) {
  var d = $('dialog');
  d.innerHTML = '<button class="dlg-x" id="dlgX">✕</button>'
    + '<h2>' + title + '</h2>'
    + (sub ? '<p style="text-align:center">' + sub + '</p>' : '')
    + body;
  $('overlay').classList.add('show');
  var x = $('dlgX'); if (x) x.addEventListener('click', closeDlg);
  d.scrollTop = 0;
}
function closeDlg() { $('overlay').classList.remove('show'); $('dialog').innerHTML = ''; }

function showRules() {
  openDlg('📜 怎么玩', '推箱子，一句话',
    '<ol>'
    + '<li>用方向键 / 屏幕上的 ▲▼◀▶，或直接<b>点箱子旁边</b>，让小搬运工走动。</li>'
    + '<li>走到箱子<b>后面</b>再往前顶，箱子就会被推一格——<b>箱子只能推、不能拉</b>。</li>'
    + '<li>一次只能推<b>一只</b>箱子，前面有墙或另一只箱子就推不动。</li>'
    + '<li>把<b>所有箱子</b>都推进绿色光圈里，这一关就过了。</li>'
    + '<li>千万别把箱子顶进<b>墙角</b>，那里再也推不出来；走错了点「↩ 退一步」。</li>'
    + '<li>卡住了有三级求助：🤔 再想想（免费口诀）→ 👉 教我推一步 → 🎬 看整关走法，但会消耗 🎖️ 能量。</li>'
    + '<li>一局里<b>一次求助都不点</b>通关，能拿 🎖️ 独立勋章，星星更多。</li>'
    + '</ol>');
}

function rain(n) {
  var box = $('rain');
  box.innerHTML = '';
  var cols = ['#ff5d73', '#3b82f6', '#22c07a', '#ffb703', '#8b5cf6', '#06b6a4'];
  var emo = ['🎉', '⭐', '📦', '🏅', '💛'];
  for (var i = 0; i < n; i++) {
    var s = document.createElement('i');
    s.style.left = (Math.random() * 100) + '%';
    if (i % 3 === 0) { s.textContent = pick(emo); s.style.background = 'transparent'; }
    else { s.style.background = cols[i % cols.length]; s.style.width = '14px'; s.style.height = '18px'; s.style.borderRadius = '4px'; }
    s.style.animationDuration = (1.5 + Math.random() * 1.6) + 's';
    s.style.animationDelay = (Math.random() * 0.6) + 's';
    box.appendChild(s);
  }
  setTimeout(function () { box.innerHTML = ''; }, 3400);
}

function toHome() { stopAnim(); stopTimer(); K.stopSay(); show('scHome'); renderPacks(); renderLevels(); renderSkins(); syncHome(); }

/* =========================================================
   输入绑定
   ========================================================= */
function bind(id, fn) { var el = $(id); if (el) el.addEventListener('click', fn); }

/* 点击棋盘：点玩家旁边一格 = 往那走/推；点远一格 = 走过去 */
function onBoardClick(idx) {
  if (!G || G.over) return;
  if (anim.running) { stopAnim(); setTip('好的，停下来你来推。'); return; }
  var lv = G.lv, w = lv.w;
  if (lv.walls[idx]) return;
  K.actx();
  var pr = E.rowOf(G.st.player, w), pc = E.colOf(G.st.player, w);
  var tr = E.rowOf(idx, w), tc = E.colOf(idx, w);
  if (tr === pr && tc === pc) return;
  /* 相邻：直接走/推 */
  if (Math.abs(tr - pr) + Math.abs(tc - pc) === 1) {
    doMove(tr < pr ? 'up' : tr > pr ? 'down' : tc < pc ? 'left' : 'right');
    return;
  }
  /* 不相邻：朝目标方向走一步（简单寻路交给键盘太难，这里按主轴迈一步） */
  var dir;
  if (Math.abs(tc - pc) >= Math.abs(tr - pr)) dir = tc < pc ? 'left' : 'right';
  else dir = tr < pr ? 'up' : 'down';
  var r = doMove(dir);
  if (!r.ok) {
    var alt = (dir === 'left' || dir === 'right') ? (tr < pr ? 'up' : 'down') : (tc < pc ? 'left' : 'right');
    doMove(alt);
  }
}

bind('btnGo', function () { K.play('tap'); startLevel(currentItem()); });
bind('btnRulesHome', function () { K.play('tap'); showRules(); });
bind('btnRules', function () { K.play('tap'); showRules(); });
bind('btnBack', function () { K.play('tap'); toHome(); });
bind('btnHome', function () { K.play('tap'); toHome(); });
bind('btnLobby', function () { window.location.href = '../index.html'; });
bind('btnReset', function () { K.play('tap'); startLevel(ALL[G.idx]); });
bind('btnUndo', undo);
bind('btnUndoPad', undo);
bind('btnThink', thinkAloud);
bind('btnStep', hintStep);
bind('btnDemo', fullDemo);

function bindDir(el) {
  el.addEventListener('click', function () {
    if (anim.running) { stopAnim(); return; }
    doMove(this.getAttribute('data-dir'));
  });
}
var pads = document.querySelectorAll('.pad[data-dir]');
for (var p = 0; p < pads.length; p++) bindDir(pads[p]);

$('board').addEventListener('click', function (ev) {
  var c = ev.target.closest ? ev.target.closest('.cell') : null;
  if (c) onBoardClick(parseInt(c.getAttribute('data-idx'), 10));
});

bind('btnSound', function () {
  S.sound = !S.sound; K.save();
  var b = $('btnSound'); b.textContent = S.sound ? '🔊' : '🔇';
  b.classList.toggle('off', !S.sound);
  if (S.sound) K.play('tap'); else K.stopSay();
});
bind('btnVoice', function () {
  S.voice = !S.voice; K.save();
  var b = $('btnVoice'); b.textContent = S.voice ? '🗣️ 语音：开着' : '🗣️ 语音：关了';
  if (S.voice) K.say('语音打开啦'); else K.stopSay();
});

document.addEventListener('keydown', function (ev) {
  var map = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
              w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right' };
  if ($('scPlay').classList.contains('is-active') && map[ev.key]) {
    ev.preventDefault();
    if (anim.running) { stopAnim(); return; }
    doMove(map[ev.key]);
    return;
  }
  if (ev.key === 'Escape') closeDlg();
  if ((ev.key === 'u' || ev.key === 'U' || ev.key === 'z' || ev.key === 'Z') && $('scPlay').classList.contains('is-active')) undo();
});
$('overlay').addEventListener('click', function (ev) { if (ev.target === this) closeDlg(); });

/* 首次点击解锁 WebAudio */
function unlockAudio() {
  K.actx(); K.voiceInit();
  document.removeEventListener('pointerdown', unlockAudio, true);
  document.removeEventListener('touchstart', unlockAudio, true);
}
document.addEventListener('pointerdown', unlockAudio, true);
document.addEventListener('touchstart', unlockAudio, true);

/* ---------------- 初始化 ---------------- */
function init() {
  if (!S.sound) { var sb = $('btnSound'); sb.textContent = '🔇'; sb.classList.add('off'); }
  var vb = $('btnVoice'); if (vb) vb.textContent = S.voice ? '🗣️ 语音：开着' : '🗣️ 语音：关了';
  if (S.skin && D.skinMap()[S.skin] && K.levelsCleared() < D.skinMap()[S.skin].need) S.skin = 'kid';
  renderPacks(); renderLevels(); renderSkins(); syncHome();
  show('scHome');
  if (!S.seenTip) { S.seenTip = 1; K.save(); showRules(); }
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();

})();
