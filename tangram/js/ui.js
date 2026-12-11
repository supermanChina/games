/* =========================================================
   4) 交互逻辑：渲染 / 拖拽 / 旋转翻面 / 吸附判定 / 求助 / 胜利 / 自由拼 / 作品墙
   依赖 window.TG(存档) window.TGEO(几何) window.TGL(关卡)
   ========================================================= */
(function () {
'use strict';
var T = window.TGEO, L = window.TGL, D = window.TG;
var S = D.S;

function $(id) { return document.getElementById(id); }
var mat = $('mat'), gFig = $('gFig'), gPieces = $('gPieces'), tray = $('tray');
var NS = 'http://www.w3.org/2000/svg';

/* ---------------- 关卡状态 ---------------- */
var st = {
  mode: S.mode || 'puz',
  level: null, fit: null, targets: {}, // pid -> {v, pose}
  pieces: {},          // pid -> {on,cx,cy,r,f}
  sel: null, steps: 0, help: 0, energy: 100,
  t0: 0, timer: null, seamOn: true, won: false,
  cdTip: 0, cdShow: 0
};
var IDS = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
var SNAP = 1.35;      // 吸附容差（造型单位）

/* ---------------- 几何工具（造型空间） ---------------- */
function pieceVerts(id, cx, cy, r, f) {
  var lv = T.LOCAL[id].pts, o = [];
  for (var i = 0; i < lv.length; i++) { var q = T.rotPt(lv[i], r, f || 0); o.push([cx + q[0], cy + q[1]]); }
  return o;
}
function targetPose(id, v) {
  var c = T.centroid(v);
  for (var f = 0; f <= (id === 'G' ? 1 : 0); f++) for (var r = 0; r < 8; r++) {
    if (T.sameSet(pieceVerts(id, c[0], c[1], r, f), v, SNAP)) return { cx: c[0], cy: c[1], r: r, f: f };
  }
  return { cx: c[0], cy: c[1], r: 0, f: 0 };
}
/* 造型 -> 屏幕(viewBox 0..400) 适配 */
function computeFit(out) {
  var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, i;
  for (i = 0; i < out.length; i++) {
    if (out[i][0] < x0) x0 = out[i][0]; if (out[i][0] > x1) x1 = out[i][0];
    if (out[i][1] < y0) y0 = out[i][1]; if (out[i][1] > y1) y1 = out[i][1];
  }
  var PAD = 34, bw = x1 - x0, bh = y1 - y0;
  var k = Math.min((400 - 2 * PAD) / bw, (400 - 2 * PAD) / bh);
  var ox = (400 - bw * k) / 2 - x0 * k, oy = (400 - bh * k) / 2 - y0 * k;
  return { k: k, ox: ox, oy: oy, x0: x0, y0: y0, x1: x1, y1: y1 };
}
function WX(x) { return x * st.fit.k + st.fit.ox; }
function WY(y) { return y * st.fit.k + st.fit.oy; }
function ptsStr(verts) { var s = ''; for (var i = 0; i < verts.length; i++) s += WX(verts[i][0]) + ',' + WY(verts[i][1]) + (i < verts.length - 1 ? ' ' : ''); return s; }
function svgToShape(evt) {
  var pt = mat.createSVGPoint(); pt.x = evt.clientX; pt.y = evt.clientY;
  var m = mat.getScreenCTM(); if (!m) return { x: 0, y: 0 };
  var p = pt.matrixTransform(m.inverse());
  return { x: (p.x - st.fit.ox) / st.fit.k, y: (p.y - st.fit.oy) / st.fit.k };
}
/* 把重心限制在目标图范围内，保证板子不会拖到看不见 */
function clampC(id, cx, cy) {
  var f = st.fit; if (!f) return { x: cx, y: cy };
  var m = 6;  // 允许略超出
  return { x: Math.max(f.x0 - m, Math.min(f.x1 + m, cx)), y: Math.max(f.y0 - m, Math.min(f.y1 + m, cy)) };
}

/* ---------------- 渲染目标图 ---------------- */
function renderFig() {
  var lv = st.level; gFig.innerHTML = '';
  if (st.mode === 'puz') {
    var poly = document.createElementNS(NS, 'polygon');
    poly.setAttribute('points', ptsStr(lv.out)); poly.setAttribute('class', 'fig-out');
    gFig.appendChild(poly);
    if (st.seamOn) for (var i = 0; i < lv.sol.length; i++) {
      var sm = document.createElementNS(NS, 'polygon');
      sm.setAttribute('points', ptsStr(lv.sol[i].v)); sm.setAttribute('class', 'fig-seam');
      gFig.appendChild(sm);
    }
  }
}

/* ---------------- 渲染七块板 ---------------- */
function renderPieces() {
  gPieces.innerHTML = '';
  for (var i = 0; i < IDS.length; i++) {
    var id = IDS[i], p = st.pieces[id], def = T.PIECE_MAP[id];
    var g = document.createElementNS(NS, 'g');
    g.setAttribute('class', 'pc'); g.setAttribute('data-pid', id);
    if (st.sel === id) g.classList.add('sel');
    if (!p.on) { g.style.display = 'none'; gPieces.appendChild(g); continue; }
    var verts = pieceVerts(id, p.cx, p.cy, p.r, p.f);
    var pg = document.createElementNS(NS, 'polygon');
    pg.setAttribute('points', ptsStr(verts)); pg.setAttribute('class', 'body');
    pg.setAttribute('fill', 'url(#grad_' + id + ')');
    if (p.locked) pg.setAttribute('fill', def.c2);
    g.appendChild(pg);
    var c = T.centroid(verts);
    var tx = document.createElementNS(NS, 'text');
    tx.setAttribute('x', WX(c[0])); tx.setAttribute('y', WY(c[1])); tx.setAttribute('class', 'mark');
    tx.textContent = def.mark; g.appendChild(tx);
    gPieces.appendChild(g);
  }
  ensureDefs();
  updateMini(); updateProgress();
}
function ensureDefs() {
  if ($('pcDefs')) return;
  var defs = document.createElementNS(NS, 'defs'); defs.setAttribute('id', 'pcDefs');
  for (var i = 0; i < IDS.length; i++) {
    var id = IDS[i], def = T.PIECE_MAP[id];
    var lg = document.createElementNS(NS, 'linearGradient');
    lg.setAttribute('id', 'grad_' + id); lg.setAttribute('x1', '0'); lg.setAttribute('y1', '0'); lg.setAttribute('x2', '0'); lg.setAttribute('y2', '1');
    var s1 = document.createElementNS(NS, 'stop'); s1.setAttribute('offset', '0'); s1.setAttribute('stop-color', def.c1);
    var s2 = document.createElementNS(NS, 'stop'); s2.setAttribute('offset', '1'); s2.setAttribute('stop-color', def.c2);
    lg.appendChild(s1); lg.appendChild(s2); defs.appendChild(lg);
  }
  mat.insertBefore(defs, mat.firstChild);
}

/* ---------------- 板盒 ---------------- */
function buildTray() {
  tray.innerHTML = '';
  for (var i = 0; i < IDS.length; i++) {
    var id = IDS[i], def = T.PIECE_MAP[id], p = st.pieces[id];
    var b = document.createElement('button');
    b.className = 'tray-pc'; b.setAttribute('data-pid', id);
    b.title = def.name + ' · ' + def.tip;
    var thumb = thumbSvg(pieceVerts(id, 0, 0, 0, 0), def, 40);
    b.innerHTML = thumb + '<span class="tp-tag">' + def.mark + '</span>';
    if (!p.on) b.classList.add('ready'); else b.classList.add('out');
    b.onclick = function () {
      var id2 = this.getAttribute('data-pid');
      if (st.pieces[id2].on) { toTray(id2); } else { bringOn(id2); }
      D.play('pick'); buildTray();
    };
    tray.appendChild(b);
  }
}
function thumbSvg(verts, def, box) {
  var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, i;
  for (i = 0; i < verts.length; i++) {
    if (verts[i][0] < x0) x0 = verts[i][0]; if (verts[i][0] > x1) x1 = verts[i][0];
    if (verts[i][1] < y0) y0 = verts[i][1]; if (verts[i][1] > y1) y1 = verts[i][1];
  }
  var k = (box - 6) / Math.max(x1 - x0, y1 - y0), ox = (box - (x1 - x0) * k) / 2 - x0 * k, oy = (box - (y1 - y0) * k) / 2 - y0 * k;
  var s = ''; for (i = 0; i < verts.length; i++) s += (verts[i][0] * k + ox) + ',' + (verts[i][1] * k + oy) + (i < verts.length - 1 ? ' ' : '');
  return '<svg viewBox="0 0 ' + box + ' ' + box + '" width="' + box + '" height="' + box + '"><polygon points="' + s + '" fill="' + def.c1 + '" stroke="#2a3a58" stroke-width="2" stroke-linejoin="round"/></svg>';
}

/* ---------------- 摆放动作 ---------------- */
function bringOn(id) {
  var p = st.pieces[id]; p.on = true; p.locked = false;
  var f = st.fit, cx = (f.x0 + f.x1) / 2, cy = (f.y0 + f.y1) / 2;
  var gx = IDS.indexOf(id), ang = gx / 7 * Math.PI * 2;
  p.cx = cx + Math.cos(ang) * 12; p.cy = cy + Math.sin(ang) * 12; p.r = 0; p.f = 0; st.sel = id;
  renderPieces(); buildTray(); bubble(L.randChat('pick'));
}
function toTray(id) { var p = st.pieces[id]; p.on = false; p.locked = false; renderPieces(); buildTray(); D.play('back'); }
function selectPiece(id) { st.sel = id; renderPieces(); D.play('tap'); }

/* ---------------- 拖拽 ---------------- */
var drag = null;
function onDown(evt) {
  var g = evt.target.closest ? evt.target.closest('.pc') : null;
  if (!g) return;
  var id = g.getAttribute('data-pid'); if (!id) return;
  if (st.pieces[id].locked) { selectPiece(id); return; }
  selectPiece(id);
  var sp = svgToShape(evt), p = st.pieces[id];
  drag = { id: id, dx: sp.x - p.cx, dy: sp.y - p.cy, moved: false };
  g.classList.add('drag');
  try { g.setPointerCapture(evt.pointerId); } catch (e) {}
  D.play('pick'); evt.preventDefault();
}
function onMove(evt) {
  if (!drag) return;
  var sp = svgToShape(evt), p = st.pieces[drag.id];
  var c = clampC(drag.id, sp.x - drag.dx, sp.y - drag.dy);
  p.cx = c.x; p.cy = c.y; drag.moved = true;
  renderPiecesLive();
}
function onUp() {
  if (!drag) return;
  var id = drag.id, d = drag; drag = null;
  if (d.moved) { st.steps++; trySnap(id); }
  renderPieces(); buildTray(); updateMeters();
}
function renderPiecesLive() {
  var id = drag.id, p = st.pieces[id], g = gPieces.querySelector('[data-pid="' + id + '"]');
  if (!g) return;
  var verts = pieceVerts(id, p.cx, p.cy, p.r, p.f), pg = g.querySelector('.body');
  pg.setAttribute('points', ptsStr(verts));
  var c = T.centroid(verts), tx = g.querySelector('.mark');
  tx.setAttribute('x', WX(c[0])); tx.setAttribute('y', WY(c[1]));
}
function isCorrect(id) {
  var p = st.pieces[id], tg = st.targets[id];
  if (!tg || !p.on) return false;
  return T.sameSet(pieceVerts(id, p.cx, p.cy, p.r, p.f), tg.v, SNAP);
}
function trySnap(id) {
  if (st.mode !== 'puz') return;
  if (isCorrect(id)) {
    var tp = st.targets[id].pose, p = st.pieces[id];
    p.cx = tp.cx; p.cy = tp.cy; p.r = tp.r; p.f = tp.f; p.locked = true;
    D.play('snap'); bubble('咔哒！这一块正好 ' + T.PIECE_MAP[id].mark);
    flash(id); checkWin();
  } else {
    // 落在图内但没对齐？给轻微鼓励
    var p2 = st.pieces[id];
    if (T.ptIn([p2.cx, p2.cy], st.level.out)) { D.play('drop'); }
  }
}
function flash(id) { var g = gPieces.querySelector('[data-pid="' + id + '"]'); if (g) { g.classList.add('snap'); setTimeout(function () { g.classList.remove('snap'); }, 460); } }

/* ---------------- 控制按钮 ---------------- */
function rot(dir) { var id = st.sel; if (!id) return; var p = st.pieces[id]; if (p.locked) return; p.r = (p.r + (dir > 0 ? 1 : 7)) % 8; D.play('turn'); st.steps++; renderPieces(); afterGeom(id); }
function flip() { var id = st.sel; if (!id) return; var p = st.pieces[id]; if (p.locked) return; p.f = p.f ? 0 : 1; D.play('turn'); st.steps++; renderPieces(); afterGeom(id); }
function nudge(dir) {
  var id = st.sel; if (!id) return; var p = st.pieces[id]; if (p.locked) return;
  var step = 5; if (dir === 'l') p.cx -= step; if (dir === 'r') p.cx += step; if (dir === 'u') p.cy -= step; if (dir === 'd') p.cy += step;
  renderPieces(); afterGeom(id);
}
function afterGeom(id) { if (st.mode === 'puz') { if (isCorrect(id)) { var tp = st.targets[id].pose; var p = st.pieces[id]; p.cx = tp.cx; p.cy = tp.cy; p.r = tp.r; p.f = tp.f; p.locked = true; D.play('snap'); flash(id); renderPieces(); checkWin(); } } updateMeters(); }

/* ---------------- 求助三档 ---------------- */
function helpThink() {
  D.play('hint'); bubble('💡 ' + (st.level ? st.level.tip : L.randChat('free')));
  $('helpNote').textContent = '口诀记住了吗？先放最大的两块三角，再用小三角补尖角。';
  setFace('think');
}
function helpTip() {
  if (st.cdTip > 0) return;
  var id = firstUnplaced(); if (!id) return;
  st.help++; spendEnergy(18);
  setFace('think');
  // 在目标区画一个闪烁的幽灵
  var tg = st.targets[id];
  var gh = document.createElementNS(NS, 'polygon');
  gh.setAttribute('points', ptsStr(tg.v)); gh.setAttribute('class', 'pc'); gh.style.fill = 'rgba(59,130,246,.28)';
  gh.style.stroke = '#3b82f6'; gh.style.strokeWidth = '3'; gh.style.strokeDasharray = '6 5';
  gFig.appendChild(gh);
  setTimeout(function () { if (gh.parentNode) gh.parentNode.removeChild(gh); }, 2600);
  $('helpNote').textContent = '🔍 ' + T.PIECE_MAP[id].name + '："「' + T.PIECE_MAP[id].tip + '」"，试试把它放到蓝色闪烁的那块区域。';
  st.sel = id; renderPieces(); D.play('hint'); cooldown('cdTip', 8);
}
function helpShow() {
  if (st.cdShow > 0) return;
  var id = firstUnplaced(); if (!id) return;
  st.help++; spendEnergy(30);
  var tp = st.targets[id].pose, p = st.pieces[id];
  p.on = true; p.cx = tp.cx; p.cy = tp.cy; p.r = tp.r; p.f = tp.f; p.locked = true;
  st.sel = id; renderPieces(); buildTray(); checkWin(); D.play('snap');
  $('helpNote').textContent = '👀 已经帮你放好「' + T.PIECE_MAP[id].mark + '」这块，剩下的自己来！';
  cooldown('cdShow', 12);
}
function firstUnplaced() {
  for (var i = 0; i < IDS.length; i++) { var id = IDS[i]; if (!st.pieces[id].on || !st.pieces[id].locked) return id; }
  return null;
}
function spendEnergy(n) { st.energy = Math.max(0, st.energy - n); $('focusFill').style.width = st.energy + '%'; }
function cooldown(elId, sec) {
  var el = $(elId); el.hidden = false; var left = sec; el.textContent = left;
  var iv = setInterval(function () { left--; el.textContent = left; if (left <= 0) { clearInterval(iv); el.hidden = true; if (elId === 'cdTip') st.cdTip = 0; else st.cdShow = 0; } }, 1000);
  if (elId === 'cdTip') st.cdTip = sec; else st.cdShow = sec;
}

/* ---------------- 进度/计量 ---------------- */
function placedCount() { var n = 0; for (var i = 0; i < IDS.length; i++) if (st.pieces[IDS[i]].on) n++; return n; }
function correctCount() { var n = 0; for (var i = 0; i < IDS.length; i++) if (st.pieces[IDS[i]].locked) n++; return n; }
function updateProgress() {
  if (st.mode === 'puz') {
    $('progBar').style.width = (correctCount() / 7 * 100) + '%';
    $('progLabel').textContent = '已拼对 ' + correctCount() + ' / 7 块';
  } else {
    $('progBar').style.width = (placedCount() / 7 * 100) + '%';
    $('progLabel').textContent = '已上场 ' + placedCount() + ' / 7 块';
  }
}
function updateMini() {
  var m = $('mini'); m.innerHTML = '';
  for (var i = 0; i < IDS.length; i++) {
    var id = IDS[i], def = T.PIECE_MAP[id], b = document.createElement('b');
    b.textContent = def.mark;
    if (st.pieces[id].locked) b.className = 'hi'; else if (!st.pieces[id].on) b.className = 'empty';
    m.appendChild(b);
  }
}
function updateMeters() { $('valStep').textContent = st.steps; $('valHelp').textContent = st.help; }
function tick() {
  if (!st.t0) return; var s = Math.floor((Date.now() - st.t0) / 1000);
  $('valTime').textContent = pad(Math.floor(s / 60)) + ':' + pad(s % 60);
}
function pad(n) { return n < 10 ? '0' + n : '' + n; }

/* ---------------- 胜利 ---------------- */
function checkWin() {
  if (st.won || st.mode !== 'puz') { updateProgress(); return; }
  if (correctCount() === 7) win();
  else updateProgress();
}
function win() {
  st.won = true; stopTimer();
  gPieces.classList.add('win');
  var secs = st.t0 ? Math.floor((Date.now() - st.t0) / 1000) : 0;
  var indep = st.help === 0;
  var reward = indep ? 6 : 3;
  S.coins += reward;
  var id = st.level.id;
  S.done[id] = (S.done[id] || 0) + 1;
  if (S.best[id] === undefined || st.steps < S.best[id]) S.best[id] = st.steps;
  if (S.bestTime[id] === undefined || secs < S.bestTime[id]) S.bestTime[id] = secs;
  if (indep) { S.medals++; S.streak++; if (S.streak > S.bestStreak) S.bestStreak = S.streak; }
  D.save(); syncTop();
  starRain();
  D.play('win'); if (indep) setTimeout(function () { D.play('medal'); }, 700);
  D.say(L.randChat('win')); if (indep) setTimeout(function () { D.say(L.CHAT.medal[0]); }, 1400);
  setFace('happy');
  setTimeout(function () { winDialog(secs, indep, reward); }, 900);
}
function winDialog(secs, indep, reward) {
  var t = st.level;
  var html = '<div class="dg-big">🎉</div><h2>拼好啦！<span>' + t.name + '</span></h2>' +
    '<div class="dg-score"><span>⏱️ ' + pad(Math.floor(secs / 60)) + ':' + pad(secs % 60) + '</span>' +
    '<span>👣 放板 ' + st.steps + '</span><span>🪙 +' + reward + '</span>' +
    (indep ? '<span>🎖️ 独立勋章</span>' : '') + '</div>' +
    '<p>' + L.randChat('win') + '</p>' +
    '<div class="dg-row">' +
    '<button class="btn btn-sm" id="dgAgain">🔁 再拼一次</button>' +
    '<button class="btn btn-sm btn-gold" id="dgNext">➡️ 下一张</button>' +
    '<button class="btn btn-primary" id="dgHome">🏠 选图</button></div>';
  openDialog(html);
  $('dgAgain').onclick = function () { closeDialog(); startLevel(st.level.id); };
  $('dgNext').onclick = function () { closeDialog(); goNext(); };
  $('dgHome').onclick = function () { closeDialog(); showHome(); };
}

/* ---------------- 计时控制 ---------------- */
function startTimer() { st.t0 = Date.now(); if (st.timer) clearInterval(st.timer); st.timer = setInterval(tick, 500); tick(); }
function stopTimer() { if (st.timer) { clearInterval(st.timer); st.timer = null; } }

/* ---------------- 星星雨 ---------------- */
function starRain() {
  var box = $('rain'); box.innerHTML = '';
  var em = ['⭐', '🌟', '✨', '🎊', '💫'];
  for (var i = 0; i < 26; i++) {
    var s = document.createElement('i'); s.textContent = em[i % em.length];
    s.style.left = (Math.random() * 100) + 'vw';
    s.style.fontSize = (18 + Math.random() * 22) + 'px';
    s.style.animationDuration = (1.4 + Math.random() * 1.6) + 's';
    s.style.animationDelay = (Math.random() * 0.6) + 's';
    box.appendChild(s);
  }
  setTimeout(function () { box.innerHTML = ''; }, 3400);
}

/* ---------------- 气泡 / 表情 ---------------- */
var bubbleTimer = null;
function bubble(txt) {
  var b = $('bubble'); b.textContent = txt; b.classList.add('show');
  if (bubbleTimer) clearTimeout(bubbleTimer);
  bubbleTimer = setTimeout(function () { b.classList.remove('show'); }, 2400);
}
function setFace(k) { var f = $('face'); f.className = 'face'; f.textContent = k === 'happy' ? '😄' : (k === 'think' ? '🤔' : '🧒'); if (k) f.classList.add(k); }

/* ---------------- 弹层 ---------------- */
function openDialog(html) { $('dialog').innerHTML = html; $('overlay').classList.add('show'); }
function closeDialog() { $('overlay').classList.remove('show'); }

/* ---------------- 场景切换 ---------------- */
function show(el) { $('scHome').classList.remove('is-active'); $('scPlay').classList.remove('is-active'); el.classList.add('is-active'); }
function showHome() { stopTimer(); renderCards(); syncTop(); show($('scHome')); }

/* ---------------- 关卡卡片 ---------------- */
function renderCards() {
  var wrap = $('lvCards'); wrap.innerHTML = '';
  $('freeBox').hidden = st.mode !== 'free';
  $('lvLabel').textContent = st.mode === 'puz' ? '挑一张图开始' : '挑一张图当灵感';
  if (st.mode === 'free') $('freeNote').textContent = '自由拼不设定目标，把七块板都搬上场，拼出你想要的东西，再保存到作品墙。';
  var lv = L.LEVELS;
  for (var i = 0; i < lv.length; i++) {
    (function (t) {
      var card = document.createElement('button');
      var cls = t.tag === '启蒙' ? 'is-easy' : (t.tag === '进阶' ? 'is-mid' : 'is-hard');
      card.className = 'dcard ' + cls;
      var doneN = S.done[t.id] || 0;
      var thumb = thumbSvgOutline(t.out, t);
      card.innerHTML = '<span class="dc-badge">' + t.tag + '</span>' +
        (doneN ? '<span class="dc-best">✅' + doneN + '</span>' : '') +
        '<div class="dc-ico">' + t.ico + '</div><h3>' + t.name + '</h3>' +
        thumb +
        '<div class="dc-star">' + starOf(t.tag) + '</div>' +
        '<p>' + t.tip + '</p>';
      card.onclick = function () { D.play('tap'); startLevel(t.id); };
      wrap.appendChild(card);
    })(lv[i]);
  }
}
function starOf(tag) { return tag === '启蒙' ? '★' : (tag === '进阶' ? '★★' : '★★★'); }
function thumbSvgOutline(out, t) {
  var box = 118, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, i;
  for (i = 0; i < out.length; i++) {
    if (out[i][0] < x0) x0 = out[i][0]; if (out[i][0] > x1) x1 = out[i][0];
    if (out[i][1] < y0) y0 = out[i][1]; if (out[i][1] > y1) y1 = out[i][1];
  }
  var k = (box - 14) / Math.max(x1 - x0, y1 - y0), ox = (box - (x1 - x0) * k) / 2 - x0 * k, oy = (box - (y1 - y0) * k) / 2 - y0 * k;
  var pts = ''; for (i = 0; i < out.length; i++) pts += (out[i][0] * k + ox) + ',' + (out[i][1] * k + oy) + (i < out.length - 1 ? ' ' : '');
  var seams = ''; if (t.sol) for (i = 0; i < t.sol.length; i++) { var sp = ''; for (var j = 0; j < t.sol[i].v.length; j++) sp += (t.sol[i].v[j][0] * k + ox) + ',' + (t.sol[i].v[j][1] * k + oy) + (j < t.sol[i].v.length - 1 ? ' ' : ''); seams += '<polygon points="' + sp + '" fill="none" stroke="#c3d2e4" stroke-width="1.2" stroke-dasharray="3 3"/>'; }
  return '<svg class="dc-thumb" viewBox="0 0 ' + box + ' ' + box + '"><polygon points="' + pts + '" fill="#eef4ff" stroke="#2a3a58" stroke-width="2.4" stroke-linejoin="round"/>' + seams + '</svg>';
}

/* ---------------- 开始关卡 ---------------- */
function startLevel(id) {
  var t = L.MAP[id] || L.LEVELS[0]; st.level = t;
  st.fit = computeFit(t.out);
  st.targets = {};
  for (var i = 0; i < t.sol.length; i++) { var s = t.sol[i]; st.targets[s.p] = { v: s.v, pose: targetPose(s.p, s.v) }; }
  st.pieces = {}; st.sel = null; st.steps = 0; st.help = 0; st.energy = 100; st.won = false;
  for (i = 0; i < IDS.length; i++) st.pieces[IDS[i]] = { on: false, cx: 50, cy: 50, r: 0, f: 0, locked: false };
  $('focusFill').style.width = '100%'; $('valStep').textContent = '0'; $('valHelp').textContent = '0'; $('valTime').textContent = '00:00';
  $('btnWorks').hidden = st.mode !== 'free';
  gPieces.classList.remove('win');
  renderFig(); renderPieces(); buildTray();
  $('statusName').textContent = st.mode === 'free' ? '自由创作中' : t.name;
  $('statusSub').textContent = st.mode === 'free' ? '拼你想拼的' : (t.tag + ' · 照着虚线拼');
  $('helpNote').textContent = '';
  show($('scPlay')); setFace('');
  bubble(st.mode === 'free' ? L.randChat('free') : ('目标：拼出「' + t.name + '」！' + t.tip));
  startTimer();
}
function goNext() {
  var idx = 0; for (var i = 0; i < L.LEVELS.length; i++) if (L.LEVELS[i].id === st.level.id) idx = i;
  startLevel(L.LEVELS[(idx + 1) % L.LEVELS.length].id);
}

/* ---------------- 自由拼：保存作品 + 作品墙 ---------------- */
function saveWork() {
  var ps = []; for (var i = 0; i < IDS.length; i++) { var p = st.pieces[IDS[i]]; if (p.on) ps.push({ pid: IDS[i], cx: Math.round(p.cx * 10) / 10, cy: Math.round(p.cy * 10) / 10, r: p.r, f: p.f }); }
  if (ps.length < 2) { bubble('再多放几块板，就能保存作品啦'); D.play('bad'); return; }
  var name = '作品' + (S.works.length + 1);
  S.works.unshift({ name: name, ts: Date.now(), ps: ps });
  if (S.works.length > 12) S.works.length = 12;
  S.coins += 2; D.save(); syncTop(); D.play('coin');
  bubble('已保存到作品墙 ✨ +2🪙');
}
function showGallery() {
  if (!S.works.length) { openDialog('<div class="dg-big">🖼️</div><h2>作品墙</h2><p>还没有作品呢，去自由拼里创作你的第一个七巧板作品吧！</p><div class="dg-row"><button class="btn btn-primary" id="gClose">好的</button></div>'); $('gClose').onclick = closeDialog; return; }
  var h = '<div class="dg-big">🖼️</div><h2>我的作品墙</h2><div class="works">';
  for (var i = 0; i < S.works.length; i++) h += '<div class="work">' + workSvg(S.works[i].ps) + '<div class="wk-meta">' + S.works[i].name + '</div></div>';
  h += '</div><div class="dg-row"><button class="btn btn-sm" id="gGo">🎨 去创作</button><button class="btn btn-primary" id="gClose">关闭</button></div>';
  openDialog(h);
  $('gClose').onclick = closeDialog; $('gGo').onclick = function () { closeDialog(); startLevel(st.level ? st.level.id : L.LEVELS[0].id); };
}
function workSvg(ps) {
  var box = 120, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, polys = [], i, j;
  for (i = 0; i < ps.length; i++) {
    var v = pieceVerts(ps[i].pid, ps[i].cx, ps[i].cy, ps[i].r, ps[i].f); polys.push({ v: v, id: ps[i].pid });
    for (j = 0; j < v.length; j++) { if (v[j][0] < x0) x0 = v[j][0]; if (v[j][0] > x1) x1 = v[j][0]; if (v[j][1] < y0) y0 = v[j][1]; if (v[j][1] > y1) y1 = v[j][1]; }
  }
  if (!polys.length) return '';
  var k = (box - 12) / Math.max(x1 - x0, y1 - y0), ox = (box - (x1 - x0) * k) / 2 - x0 * k, oy = (box - (y1 - y0) * k) / 2 - y0 * k;
  var s = '<svg viewBox="0 0 ' + box + ' ' + box + '">';
  for (i = 0; i < polys.length; i++) { var def = T.PIECE_MAP[polys[i].id], pts = ''; for (j = 0; j < polys[i].v.length; j++) pts += (polys[i].v[j][0] * k + ox) + ',' + (polys[i].v[j][1] * k + oy) + (j < polys[i].v.length - 1 ? ' ' : ''); s += '<polygon points="' + pts + '" fill="' + def.c1 + '" stroke="#2a3a58" stroke-width="1.6" stroke-linejoin="round"/>'; }
  s += '</svg>'; return s;
}

/* ---------------- 规则 / 顶栏 ---------------- */
function showRules() {
  openDialog('<div class="dg-big">📖</div><h2>怎么玩</h2><ul>' +
    '<li>先点<b>板盒</b>里的小板，它就会跳进拼图区。</li>' +
    '<li>用手指或鼠标<b>拖动</b>板子挪位置，也可以直接点选后用 ◀▲▼▶ 一点点挪。</li>' +
    '<li>方向不对就 <b>⟲左转 / ⟳右转</b> 转 45°，斜斜的<b>平行板</b>还能 <b>🔄翻面</b>。</li>' +
    '<li>照图模式：把七块板都放进<b>虚线影子</b>里，放对会自动"咔哒"吸住。</li>' +
    '<li>卡住了可以求助，但会消耗<b>🎖️独立思考能量</b>；全程不求胜得独立勋章！</li></ul>' +
    '<div class="dg-row"><button class="btn btn-primary" id="rClose">明白啦</button></div>');
  $('rClose').onclick = closeDialog;
}
function syncTop() {
  $('valDone').textContent = D.levelCount(); $('valMedal').textContent = S.medals; $('valCoins').textContent = S.coins;
  $('btnSound').textContent = S.sound ? '🔊' : '🔇'; $('btnSound').classList.toggle('off', !S.sound);
}
function setMode(m) {
  st.mode = m; S.mode = m; D.save();
  var bs = $('modeRow').querySelectorAll('.skin');
  for (var i = 0; i < bs.length; i++) bs[i].classList.toggle('on', bs[i].getAttribute('data-mode') === m);
  renderCards();
}

/* ---------------- 绑定 ---------------- */
function bind() {
  mat.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  $('btnRotL').onclick = function () { rot(-1); }; $('btnRotR').onclick = function () { rot(1); };
  $('btnFlip').onclick = flip; $('btnHome2').onclick = function () { if (st.sel) toTray(st.sel); };
  var nb = document.querySelectorAll('.nbtn');
  for (var i = 0; i < nb.length; i++) nb[i].onclick = function () { nudge(this.getAttribute('data-n')); };
  $('btnThink').onclick = helpThink; $('btnTip').onclick = helpTip; $('btnShow').onclick = helpShow;
  $('btnSeam').onclick = function () { st.seamOn = !st.seamOn; this.textContent = '👁️ 拼法线：' + (st.seamOn ? '开着' : '关掉'); renderFig(); };
  $('btnReset').onclick = function () { startLevel(st.level.id); };
  $('btnRules').onclick = showRules; $('btnBack').onclick = showHome;
  $('btnNext').onclick = function () { goNext(); };
  $('btnWorks').onclick = saveWork;
  $('btnHome').onclick = showHome;
  $('btnLobby').onclick = function () { location.href = '../index.html'; };
  $('btnSound').onclick = function () { S.sound = !S.sound; D.save(); syncTop(); if (S.sound) D.play('tap'); };
  $('overlay').onclick = function (e) { if (e.target === $('overlay')) closeDialog(); };
  var ms = $('modeRow').querySelectorAll('.skin');
  for (var j = 0; j < ms.length; j++) ms[j].onclick = function () { setMode(this.getAttribute('data-mode')); D.play('tap'); };
  $('btnFreeGo').onclick = function () { setMode('free'); startLevel(st.level ? st.level.id : L.LEVELS[0].id); };
  $('btnGallery').onclick = showGallery;
}

/* ---------------- 初始化 ---------------- */
function init() {
  syncTop(); setMode(st.mode); bind(); showHome();
  $('homeNote').textContent = '七块小板子，转一转、翻个面、拖到位，就能变出正方形、小动物和各种图形。拼对越多，🪙 和 🎖️ 越多！';
  if (!S.seenTip) { S.seenTip = 1; D.save(); setTimeout(showRules, 400); }
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
