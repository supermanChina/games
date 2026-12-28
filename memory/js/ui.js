/* =========================================================
   3) 游戏逻辑：选主题/难度 → 翻牌配对 → 分级求助 → 结算
   ========================================================= */
(function () {
'use strict';

var D = window.MMDATA, S = window.MM.S, M = window.MM;
var CHAT = D.CHAT;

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
function shuffle(a) {
  for (var i = a.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}
function show(id) {
  var list = document.querySelectorAll('.screen');
  for (var i = 0; i < list.length; i++) list[i].classList.toggle('is-active', list[i].id === id);
}

/* ---------------- 对局状态 ---------------- */
var G = null;
var lastHintAt = 0, lastPeekAt = 0;
var round = 0;   /* 每开一局 +1：用来作废上一局残留的 setTimeout 回调 */

function newRound() {
  return {
    theme: S.theme, size: S.size,
    tiles: [], open: [], lock: false,
    moves: 0, helps: 0, pairs: 0, need: 0, doneCount: 0,
    focus: 100, consecHelp: 0, over: false,
    t0: 0, timer: null, elapsed: 0
  };
}
function sizeOf(id) {
  var m = D.sizeMap(); return m[id] || m.easy;
}
function themeOf(id) {
  var m = D.map(); return m[id] || m.animal;
}
/* 某主题当前可用的 pairs：课本主题按选中年级汇总，否则用主题自带 */
function pairsFor(themeId) {
  if (D.isGraded(themeId)) return D.gradePairs(themeId, S.grades || [1]);
  var th = themeOf(themeId); return th ? th.pairs : [];
}

/* =========================================================
   首页：主题卡 + 难度
   ========================================================= */
function renderThemes() {
  var box = $('themeCards'), html = '';
  for (var i = 0; i < D.THEMES.length; i++) {
    var t = D.THEMES[i];
    var key = t.id + '|' + S.size;
    var best = S.best[key];
    html += '<button class="dcard is-' + t.kind + (t.id === S.theme ? ' on' : '') + '" data-theme="' + t.id + '">'
      + '<span class="dc-badge">' + t.tag + '</span>'
      + (best ? '<span class="dc-best">最少 ' + best + ' 步</span>' : '')
      + '<span class="dc-ico">' + t.ico + '</span>'
      + '<h3>' + esc(t.name) + '</h3>'
      + '<p>' + esc(t.note) + '</p>'
      + '<span class="dc-grid">' + (t.kind === 'emoji' ? '看图配对' : '识字配对') + '</span>'
      + '</button>';
  }
  box.innerHTML = html;
  var btns = box.querySelectorAll('.dcard');
  for (var k = 0; k < btns.length; k++) {
    btns[k].addEventListener('click', function () {
      M.play('tap');
      S.theme = this.getAttribute('data-theme'); M.save();
      renderThemes(); renderGrades(); syncHome();
    });
  }
}

/* ---------------- 年级多选（仅课本主题显示） ---------------- */
function renderGrades() {
  var graded = D.isGraded(S.theme);
  $('gradeBox').hidden = !graded;
  $('sizeLabel').textContent = graded ? '③ 再挑个难度' : '② 再挑个难度';
  if (!graded) return;
  var box = $('gradeRow'), html = '';
  var sel = S.grades || [1];
  for (var g = 1; g <= 6; g++) {
    var on = sel.indexOf(g) >= 0;
    var cnt = D.gradeCount(S.theme, [g]);
    html += '<button class="gchip' + (on ? ' on' : '') + '" data-g="' + g + '">'
      + '<span class="gc-ico">' + (D.GRADE_ICONS[g] || '') + '</span>'
      + '<span class="gc-name">' + D.GRADE_NAMES[g] + '</span>'
      + '<span class="gc-cnt">' + cnt + ' 对</span>'
      + '</button>';
  }
  box.innerHTML = html;
  var btns = box.querySelectorAll('.gchip');
  for (var k = 0; k < btns.length; k++) {
    btns[k].addEventListener('click', function () {
      M.play('tap');
      var g = parseInt(this.getAttribute('data-g'), 10);
      var arr = S.grades || [];
      var i = arr.indexOf(g);
      if (i >= 0) { if (arr.length > 1) arr.splice(i, 1); else { M.say('至少选一个年级哦'); return; } }
      else arr.push(g);
      arr.sort(function (a, b) { return a - b; });
      S.grades = arr; M.save();
      renderGrades(); renderThemes(); syncHome();
    });
  }
  syncGradeTip();
}
function syncGradeTip() {
  var n = D.gradeCount(S.theme, S.grades || [1]);
  var z = sizeOf(S.size);
  var tip = '已选 ' + (S.grades || []).length + ' 个年级，共 <b>' + n + '</b> 对可配对。';
  if (n < z.pairs) tip += ' 当前难度需要 ' + z.pairs + ' 对，年级选多一点牌更丰富。';
  else tip += ' 多勾几个年级，牌面会更丰富。';
  $('gradeTip').innerHTML = tip;
}
function renderSizes() {
  var box = $('sizeRow'), html = '';
  for (var i = 0; i < D.SIZES.length; i++) {
    var z = D.SIZES[i];
    html += '<button class="skin' + (z.id === S.size ? ' on' : '') + '" data-size="' + z.id + '">'
      + '<span class="sk-ico">' + ['🌱', '🌟', '🔥'][i] + '</span>' + esc(z.name)
      + '<span class="sk-tag">' + z.sub + ' · ' + z.pairs + ' 对</span></button>';
  }
  box.innerHTML = html;
  var btns = box.querySelectorAll('.skin');
  for (var k = 0; k < btns.length; k++) {
    btns[k].addEventListener('click', function () {
      M.play('tap');
      S.size = this.getAttribute('data-size'); M.save();
      renderSizes(); renderThemes(); syncHome();
    });
  }
}
function syncHome() {
  $('valCoins').textContent = S.coins;
  $('valDone').textContent = M.totalDone();
  $('valMedal').textContent = S.medals;
  var th = themeOf(S.theme), z = sizeOf(S.size);
  var note = '现在选的是「' + th.ico + ' ' + th.name + ' · ' + z.name + '（' + z.sub + '）」。'
    + '配上整对会记进成绩，<b>一次求助都不点</b>通关能拿 🎖️ 独立勋章。';
  if (D.isGraded(S.theme)) note = '课本范围：' + gradeLabel(S.theme) + ' ' + note;
  if (S.streak >= 2) note += ' 你已经连续 ' + S.streak + ' 局零求助啦！';
  $('homeNote').innerHTML = note;
}
/* 年级标签，如「一、三年级」 */
function gradeLabel(themeId) {
  if (!D.isGraded(themeId)) return '';
  var gs = (S.grades || []).slice().sort(function (a, b) { return a - b; });
  var cn = ['一', '二', '三', '四', '五', '六'];
  var names = [];
  for (var i = 0; i < gs.length; i++) names.push(cn[gs[i] - 1] + '年级');
  return names.join('、');
}

/* =========================================================
   开局 / 建盘
   ========================================================= */
function buildDeck() {
  var th = themeOf(G.theme);
  var pool = pairsFor(G.theme);
  var need = Math.min(sizeOf(G.size).pairs, pool.length);
  var idx = [];
  for (var i = 0; i < pool.length; i++) idx.push(i);
  shuffle(idx);
  idx = idx.slice(0, need);
  var tiles = [];
  for (var j = 0; j < idx.length; j++) {
    var p = pool[idx[j]], pi = j;
    tiles.push({ pi: pi, face: p[0], kind: th.kind, done: false, up: false });
    tiles.push({ pi: pi, face: p[1], kind: th.kind, done: false, up: false });
  }
  shuffle(tiles);
  for (var t = 0; t < tiles.length; t++) tiles[t].id = t;
  G.tiles = tiles; G.pairs = idx.length;
  G.need = sizeOf(G.size).pairs;
  /* 按位置分配固定花色给背面（emoji 主题两面同值不受影响） */
}

function renderBoard() {
  var board = $('board'), z = sizeOf(G.size);
  board.style.gridTemplateColumns = 'repeat(' + z.cols + ',1fr)';
  var html = '';
  for (var i = 0; i < G.tiles.length; i++) {
    var t = G.tiles[i];
    var front = t.kind === 'emoji' ? '？' : '翻';
    html += '<button class="card3d" data-id="' + t.id + '" data-kind="' + t.kind + '">'
      + '<span class="inner">'
      +   '<span class="face2 face-front"><span class="q">' + front + '</span></span>'
      +   '<span class="face2 face-back"><span class="val" data-n="' + widthUnits(t.face) + '">' + esc(t.face) + '</span></span>'
      + '</span></button>';
  }
  board.innerHTML = html;
  var els = board.querySelectorAll('.card3d');
  for (var k = 0; k < els.length; k++) {
    els[k].addEventListener('click', function () { onTile(parseInt(this.getAttribute('data-id'), 10)); });
  }
  sizeFonts();
}
/* 根据牌的实际宽度算一个合适字号（存 CSS 变量 --fz） */
function sizeFonts() {
  var board = $('board'), z = sizeOf(G.size);
  var w = board.clientWidth || (Math.min(window.innerWidth * 0.94, 520));
  var cardW = (w - (z.cols - 1) * 8) / z.cols;
  var fz = Math.max(12, Math.min(30, cardW * 0.28));
  board.style.setProperty('--fz', Math.round(fz) + 'px');
  /* 识字主题牌面字数差别大（一个“春”字 vs 一句五言诗），按字数收到能排满一行 */
  var els = board.querySelectorAll('.card3d[data-kind="text"] .face-back .val');
  for (var i = 0; i < els.length; i++) {
    var n = parseFloat(els[i].getAttribute('data-n')) || 1;
    var size = Math.min(fz * 0.82, (cardW - 12) / n);
    els[i].style.fontSize = Math.max(9, Math.round(size)) + 'px';
  }
}
/* 一个字占多宽：汉字算 1，字母／拼音字母算 0.58 */
function widthUnits(txt) {
  var s = String(txt == null ? '' : txt), u = 0;
  for (var i = 0; i < s.length; i++) u += s.charCodeAt(i) > 8200 ? 1 : 0.58;
  return Math.round(u * 100) / 100;
}
function tileEl(id) { return $('board').querySelector('.card3d[data-id="' + id + '"]'); }
function setFlip(t, up) {
  t.up = up;
  var el = tileEl(t.id); if (!el) return;
  el.classList.toggle('up', up);
}

/* 开局先亮一会儿，帮助小朋友记位置（不算求助） */
function preview(ms) {
  var r = round;
  G.lock = true;
  for (var i = 0; i < G.tiles.length; i++) if (!G.tiles[i].done) setFlip(G.tiles[i], true);
  setTimeout(function () {
    if (r !== round || !G) return;          // 已经换局，旧的回调不能再捣乱
    for (var j = 0; j < G.tiles.length; j++) if (!G.tiles[j].done) setFlip(G.tiles[j], false);
    G.lock = false;
  }, ms);
}

function startRound() {
  stopTimer(); M.stopSay();
  round++;
  G = newRound();
  lastHintAt = 0; lastPeekAt = 0;
  buildDeck();
  show('scPlay');
  renderBoard();
  syncPanel();
  var th = themeOf(G.theme), z = sizeOf(G.size);
  $('statusName').textContent = '开始翻牌啦！';
  $('statusSub').textContent = th.name + ' · ' + z.name + (D.isGraded(G.theme) ? ' · ' + gradeLabel(G.theme) : '');
  $('face').textContent = '🧒';
  setTip('记住翻开的牌，把一样的一对找出来');
  M.play('start');
  M.say(pick(CHAT.start));
  G.t0 = Date.now();
  G.timer = setInterval(onTick, 1000);
  preview(1400);
}

/* =========================================================
   翻牌核心
   ========================================================= */
function onTile(id) {
  if (!G || G.over || G.lock) return;
  var t = G.tiles[id];
  if (!t || t.done || t.up) return;
  M.actx();
  setFlip(t, true);
  M.play('turn');
  G.open.push(id);
  if (G.open.length < 2) return;

  /* 翻开第二张，判定 */
  G.lock = true; G.moves++;
  var a = G.tiles[G.open[0]], b = G.tiles[G.open[1]];
  if (a.pi === b.pi) {
    var rk = round;
    setTimeout(function () { if (rk === round && G) matchPair(a, b); }, 260);
  } else {
    M.play('fail');
    var ea = tileEl(a.id), eb = tileEl(b.id);
    var r = round;
    if (ea) ea.classList.add('shake'); if (eb) eb.classList.add('shake');
    setTimeout(function () {
      if (r !== round || !G) return;
      if (ea) ea.classList.remove('shake'); if (eb) eb.classList.remove('shake');
      setFlip(a, false); setFlip(b, false);
      G.open = []; G.lock = false;
      setTip(pick(CHAT.fail));
      if (G.consecHelp > 0) G.consecHelp = Math.max(0, G.consecHelp - 1);
    }, 780);
  }
  syncPanel();
}
function matchPair(a, b) {
  a.done = b.done = true;
  var ea = tileEl(a.id), eb = tileEl(b.id);
  if (ea) { ea.classList.add('done', 'pop'); }
  if (eb) { eb.classList.add('done', 'pop'); }
  G.doneCount++;
  S.totalPairs = (S.totalPairs || 0) + 1;
  G.open = []; G.lock = false;

  /* 靠自己配上回能量（刚才用过求助就不回） */
  if (G.consecHelp === 0) G.focus = Math.min(100, G.focus + D.SELF_GAIN);
  M.play('pair', G.doneCount);
  setTip(pick(CHAT.pair));

  if (G.doneCount >= G.pairs) { win(); }
  else if (G.pairs - G.doneCount <= 2) { setTip(pick(CHAT.near)); }
  syncPanel();
}

/* =========================================================
   分级求助
   ========================================================= */
function thinkAloud() {
  if (!G || G.over) return;
  M.play('hint');
  M.say(pick(CHAT.think));
  setNote('🧠 ' + pick(CHAT.think));
  G.consecHelp = 0;
}
function giveHint() {
  if (!G || G.over || G.lock) return;
  if (!focusReady(lastHintAt, D.HINT_CD, 'cdHint')) return;
  if (G.focus < D.COST_HINT) { lowEnergy(); return; }
  /* 找一对都还没配上的牌 */
  var byPi = {};
  for (var i = 0; i < G.tiles.length; i++) {
    var t = G.tiles[i]; if (t.done) continue;
    if (!byPi[t.pi]) byPi[t.pi] = [];
    byPi[t.pi].push(t);
  }
  var chosen = null;
  for (var k in byPi) if (byPi[k].length === 2) { chosen = byPi[k]; break; }
  if (!chosen) { setNote('没有可提示的啦，继续配完吧～'); return; }
  lastHintAt = Date.now();
  spend(D.COST_HINT); G.helps++; G.consecHelp++;
  M.play('hint');
  G.lock = true;
  /* 闪一下这两张 */
  var e1 = tileEl(chosen[0].id), e2 = tileEl(chosen[1].id);
  var r = round;
  if (e1) e1.classList.add('glint'); if (e2) e2.classList.add('glint');
  setFlip(chosen[0], true); setFlip(chosen[1], true);
  setTip(pick(CHAT.hint));
  M.say(pick(CHAT.hint));
  setTimeout(function () {
    if (r !== round || !G) return;
    if (e1) e1.classList.remove('glint'); if (e2) e2.classList.remove('glint');
    if (!chosen[0].done) setFlip(chosen[0], false);
    if (!chosen[1].done) setFlip(chosen[1], false);
    G.lock = false;
  }, 1100);
  syncPanel(); nudge();
}
function peekAll() {
  if (!G || G.over || G.lock) return;
  if (!focusReady(lastPeekAt, D.PEEK_CD, 'cdPeek')) return;
  if (G.focus < D.COST_PEEK) { lowEnergy(); return; }
  lastPeekAt = Date.now();
  spend(D.COST_PEEK); G.helps++; G.consecHelp++;
  M.play('peek');
  G.lock = true;
  setTip(pick(CHAT.peek));
  M.say(pick(CHAT.peek));
  /* 全掀开 1.6 秒再盖上 */
  var shown = [], r = round;
  for (var i = 0; i < G.tiles.length; i++) {
    var t = G.tiles[i]; if (t.done) continue;
    setFlip(t, true); shown.push(t);
  }
  setTimeout(function () {
    if (r !== round || !G) return;
    for (var j = 0; j < shown.length; j++) if (!shown[j].done) setFlip(shown[j], false);
    G.lock = false;
  }, 1600);
  syncPanel(); nudge();
}

function spend(c) { G.focus = Math.max(0, G.focus - c); }
function lowEnergy() {
  M.play('bad');
  M.say(pick(CHAT.lowE));
  setNote('⚡ 独立思考能量不够啦，先自己配几对试试～');
}
function focusReady(lastAt, cd, elId) {
  var wait = Math.ceil((cd - (Date.now() - lastAt)) / 1000);
  if (wait > 0) {
    M.play('bad');
    M.say('求助冷却中，先自己试 ' + wait + ' 秒～');
    return false;
  }
  return true;
}
function nudge() {
  if (G.consecHelp >= 3) setTimeout(function () { setNote('🙌 求助用多啦，接下来的对试着靠自己记住哦～'); }, 1000);
}

/* =========================================================
   结算
   ========================================================= */
function win() {
  if (G.over) return;
  G.over = true; stopTimer();
  var indep = G.helps === 0;
  var stars = indep ? 3 : (G.helps <= 2 ? 2 : 1);
  var coins = indep ? 6 : 3;

  var key = G.theme + '|' + G.size;
  S.coins += coins;
  S.cleared[key] = (S.cleared[key] || 0) + 1;
  if (!S.best[key] || G.moves < S.best[key]) S.best[key] = G.moves;
  if (!S.bestTime[key] || G.elapsed < S.bestTime[key]) S.bestTime[key] = G.elapsed;
  if (indep) { S.medals++; S.streak++; if (S.streak > S.bestStreak) S.bestStreak = S.streak; }
  else S.streak = 0;
  M.save();

  M.play(indep ? 'medal' : 'win');
  rain(indep ? 60 : 36);
  $('face').textContent = '🤩';
  $('statusName').textContent = '全部配上啦！';
  setTip(pick(CHAT.win));
  M.say(pick(CHAT.win));
  if (indep) setTimeout(function () { M.say(pick(CHAT.medal)); }, 1400);
  syncPanel();

  var title = indep ? '🎖️ 全程靠自己！' : '🎉 配完啦！';
  var line = '用时 <b>' + fmt(G.elapsed) + '</b>，翻了 <b>' + G.moves + '</b> 步，用了 <b>' + G.helps + '</b> 次求助。';
  var body = '<div class="dg-score">'
    + '<span>⭐ ' + stars + ' 星</span>'
    + '<span>⏱️ ' + fmt(G.elapsed) + '</span>'
    + '<span>👣 ' + G.moves + ' 步</span>'
    + '<span>🪙 +' + coins + '</span>'
    + '</div>'
    + '<p>' + line + '</p>'
    + (indep ? '<p>💛 ' + pick(CHAT.free) + '</p>' : '<p>下一次试试少用求助，能量和勋章都会更多哦。</p>')
    + '<div class="dg-row">'
    + '<button class="btn btn-green" id="again">🔄 再来一局</button>'
    + '<button class="btn" id="anew">🎴 换个主题</button>'
    + '<button class="btn" id="aHome">🏠 首页</button>'
    + '</div>';
  openDlg(title, '', body);

  bind('again', function () { closeDlg(); startRound(); });
  bind('anew', function () { closeDlg(); toHome(); });
  bind('aHome', function () { closeDlg(); toHome(); });
}

/* =========================================================
   面板 / 计时
   ========================================================= */
function setTip(text) { $('boardTip').textContent = text; }
function setNote(html) { $('helpNote').innerHTML = html || ''; }
function syncPanel() {
  $('valTime').textContent = fmt(G.elapsed);
  $('valStep').textContent = G.moves;
  $('valHelp').textContent = G.helps;
  var pct = G.pairs ? Math.round(G.doneCount / G.pairs * 100) : 0;
  $('progBar').style.width = pct + '%';
  $('progLabel').textContent = '已经配上 ' + G.doneCount + ' / ' + G.pairs + ' 对';
  $('focusFill').style.width = Math.max(0, Math.min(100, G.focus)) + '%';
  $('valCoins').textContent = S.coins;
  $('valDone').textContent = M.totalDone();
  $('valMedal').textContent = S.medals;
  $('btnHint').disabled = G.focus < D.COST_HINT;
  $('btnPeek').disabled = G.focus < D.COST_PEEK;
  $('face').className = 'face' + (G.helps === 0 ? ' happy' : (G.focus > 55 ? '' : ' think'));
  if (!G.over) $('statusName').textContent = G.helps === 0 ? '全靠你自己，真棒！' : '继续配对，别放弃';
  $('statusSub').textContent = themeOf(G.theme).name + ' · ' + sizeOf(G.size).name
    + (D.isGraded(G.theme) ? ' · ' + gradeLabel(G.theme) : '');
  updateCd('cdHint', lastHintAt, D.HINT_CD);
  updateCd('cdPeek', lastPeekAt, D.PEEK_CD);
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
  updateCd('cdHint', lastHintAt, D.HINT_CD);
  updateCd('cdPeek', lastPeekAt, D.PEEK_CD);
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
  openDlg('📜 怎么玩', '一分钟就会',
    '<ol>'
    + '<li>牌都是<b>扣着</b>的，点一张就翻开，再点一张。</li>'
    + '<li>两张<b>配成一对</b>就留在桌面（认物主题两张一样；识字主题字和它的拼音／意思是一对）。</li>'
    + '<li>配不上会自动盖回去，记住它们刚才在哪。</li>'
    + '<li>把<b>所有对</b>都找出来就赢，翻得越少、越快越厉害。</li>'
    + '<li>想不出来：「💡 提示一对」帮你亮一对，「👀 全部看一眼」掀开记位置——但会消耗 🎖️ 能量。</li>'
    + '<li>一局里<b>一次求助都不点</b>通关，能拿 🎖️ 独立勋章，星星更多。</li>'
    + '</ol>');
}

function rain(n) {
  var box = $('rain');
  box.innerHTML = '';
  var cols = ['#ff5d73', '#3b82f6', '#22c07a', '#ffb703', '#8b5cf6', '#06b6a4'];
  var emo = ['🎉', '⭐', '🃏', '🏅', '💛'];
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

/* =========================================================
   场景切换
   ========================================================= */
function toHome() { stopTimer(); M.stopSay(); show('scHome'); renderThemes(); renderSizes(); renderGrades(); syncHome(); }

/* =========================================================
   绑定 + 启动
   ========================================================= */
function bind(id, fn) { var el = $(id); if (el) el.addEventListener('click', fn); }

bind('btnStart', function () { M.play('tap'); startRound(); });
bind('btnRulesHome', function () { M.play('tap'); showRules(); });
bind('btnRules', function () { M.play('tap'); showRules(); });
bind('btnBack', function () { M.play('tap'); toHome(); });
bind('btnHome', function () { M.play('tap'); toHome(); });
bind('btnLobby', function () { window.location.href = '../index.html'; });
bind('btnReplay', function () { M.play('tap'); startRound(); });
bind('btnThink', thinkAloud);
bind('btnHint', giveHint);
bind('btnPeek', peekAll);

bind('btnSound', function () {
  S.sound = !S.sound; M.save();
  var b = $('btnSound'); b.textContent = S.sound ? '🔊' : '🔇';
  b.classList.toggle('off', !S.sound);
  if (S.sound) M.play('tap'); else M.stopSay();
});
bind('btnVoice', function () {
  S.voice = !S.voice; M.save();
  var b = $('btnVoice'); b.textContent = S.voice ? '🗣️ 语音：开着' : '🗣️ 语音：关了';
  if (S.voice) M.say('语音打开啦'); else M.stopSay();
});

$('overlay').addEventListener('click', function (ev) { if (ev.target === this) closeDlg(); });
document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') closeDlg(); });

/* 首次点击解锁 WebAudio */
function unlockAudio() {
  M.actx(); M.voiceInit();
  document.removeEventListener('pointerdown', unlockAudio, true);
  document.removeEventListener('touchstart', unlockAudio, true);
}
document.addEventListener('pointerdown', unlockAudio, true);
document.addEventListener('touchstart', unlockAudio, true);

/* 窗口尺寸变了重排牌面字号 */
var rzTimer = null;
window.addEventListener('resize', function () {
  if (rzTimer) clearTimeout(rzTimer);
  rzTimer = setTimeout(function () {
    rzTimer = null;
    if (G && !G.over && $('scPlay').classList.contains('is-active')) sizeFonts();
  }, 200);
});

/* ---------------- 初始化 ---------------- */
function init() {
  if (!S.sound) { var sb = $('btnSound'); sb.textContent = '🔇'; sb.classList.add('off'); }
  var vb = $('btnVoice'); if (vb) vb.textContent = S.voice ? '🗣️ 语音：开着' : '🗣️ 语音：关了';
  renderThemes(); renderSizes(); renderGrades(); syncHome();
  show('scHome');
  if (!S.seenTip) { S.seenTip = 1; M.save(); showRules(); }
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();

})();
