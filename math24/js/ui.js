/* =========================================================
   趣味 24 点小达人 · 界面与交互
   玩法：桌上 4 张牌，点两张 + 点一个算法把它们合成一张，
        一路合到剩一张，正好等于 24 就过关。
   引擎（engine.js）负责出题、判定合法、给提示，这里只做界面与状态。
   ========================================================= */
(function () {
'use strict';
var D = window.T24DATA, SV = window.T24S, S = SV.S, E = window.T24;
var $ = function (id) { return document.getElementById(id); };

var GLYPH = { '+': '＋', '-': '－', '*': '×', '/': '÷' };

/* ---------------- 运行状态 ---------------- */
var G = null;
var round = 0;          // 令牌：切题/关弹窗后让残留定时器失效
var cardEls = [];

/* 生成一题。失败（极少见）时换个种子重试 */
function genPuzzle(opt) {
  opt = opt || {};
  var lv = D.levelOf(opt.level || S.level);
  var seed = opt.seed || ('r' + new Date().getTime() + '-' + Math.floor(Math.random() * 1e6));
  var g = E.generate({ seed: seed, lo: lv.lo, hi: lv.hi, count: lv.count,
                       mode: lv.mode, needFrac: lv.needFrac, minMax: lv.minMax, wantWays: false });
  if (!g) return genPuzzle({ level: opt.level, seed: seed + '!' });
  return g;
}

function newGame(opt) {
  opt = opt || {};
  var lv = D.levelOf(opt.level || S.level);
  var g = genPuzzle({ level: lv.id, seed: opt.seed });
  var cards = [], i;
  for (i = 0; i < g.nums.length; i++) cards.push({ f: E.fint(g.nums[i]), id: 'o' + i, fresh: false, hint: false });
  return {
    level: lv, skin: D.skinOf(S.skin), seed: opt.seed || null, daily: !!opt.daily,
    cards: cards, sel: [], merges: 0, helps: 0, undoCnt: 0,
    hist: [], startAt: new Date().getTime(),
    lock: false, ended: false, hintStep: null
  };
}

/* ---------------- 皮肤配色 ---------------- */
function applySkin(sk) {
  var r = document.documentElement.style;
  r.setProperty('--card', sk.card);
  r.setProperty('--cardedge', sk.cardEdge);
  r.setProperty('--accent', sk.accent);
  r.setProperty('--sky', sk.sky);
  document.body.style.background = sk.sky;
}
function suitOf(i) {
  var s = (G ? G.skin : D.skinOf(S.skin)).suit || '';
  var arr = s.length ? s.split('') : ['★'];
  return arr[i % arr.length];
}

/* =========================================================
   牌桌渲染
   ========================================================= */
function renderHand() {
  var host = $('hand'), i;
  host.innerHTML = '';
  cardEls = [];
  for (i = 0; i < G.cards.length; i++) {
    (function (card, idx) {
      var el = document.createElement('div');
      var cls = 'tile';
      if (card.fresh) cls += ' fresh';
      if (card.hint) cls += ' hint';
      if (isSel(card.id)) cls += ' sel';
      el.className = cls;
      el.setAttribute('data-id', card.id);
      el.setAttribute('aria-label', '牌 ' + E.fmt(card.f));
      var disp = E.fmt(card.f);
      var isFrac = card.f.d !== 1;
      el.innerHTML = '<span class="tsuit">' + suitOf(idx) + '</span>'
        + '<span class="tv' + (isFrac ? ' frac' : '') + '">' + disp + '</span>'
        + '<span class="tnum">' + (idx + 1) + '</span>';
      el.onclick = function () { tapCard(card.id); };
      host.appendChild(el);
      cardEls.push(el);
    })(G.cards[i], i);
  }
  syncPickLine();
}
function isSel(id) { return G.sel.indexOf(id) >= 0; }

/* 刷新选择提示 + 运算按钮可用性（不重建牌，保留动画） */
function syncPickLine() {
  var line = $('pickline'), i;
  if (G.sel.length === 0) {
    line.innerHTML = '点 <b>两张牌</b>，再选一个算法';
    setOpsEnabled(false, {});
    return;
  }
  if (G.sel.length === 1) {
    line.innerHTML = '已选 <b>' + selText(0) + '</b>，再点一张';
    setOpsEnabled(false, {});
    return;
  }
  var a = cardById(G.sel[0]), b = cardById(G.sel[1]);
  var legal = E.legalOps(a.f, b.f, G.level.mode);
  line.innerHTML = '<b>' + fmtCard(a) + '</b> 和 <b>' + fmtCard(b) + '</b>，选一个算法：';
  setOpsEnabled(true, legal);
}
function selText(i) { var c = cardById(G.sel[i]); return c ? fmtCard(c) : ''; }
function fmtCard(c) { return E.fmt(c.f); }
function cardById(id) {
  for (var i = 0; i < G.cards.length; i++) if (G.cards[i].id === id) return G.cards[i];
  return null;
}
function setOpsEnabled(on, legal) {
  var btns = document.querySelectorAll('.op'), i;
  for (i = 0; i < btns.length; i++) {
    var op = btns[i].getAttribute('data-op');
    var can = on && !!legal[op];
    btns[i].disabled = !can;
    btns[i].className = 'op ' + opClass(op) + (can && on ? ' ready' : '');
  }
}
function opClass(op) { return op === '+' ? 'plus' : op === '-' ? 'minus' : op === '*' ? 'mul' : 'div'; }

/* =========================================================
   交互：选牌 / 合成
   ========================================================= */
function tapCard(id) {
  if (!G || G.lock || G.ended) return;
  clearHint();
  var at = G.sel.indexOf(id);
  if (at >= 0) { G.sel.splice(at, 1); SV.play('tap'); renderHand(); return; }
  if (G.sel.length >= 2) G.sel = [id];        // 已选两张，重开一张
  else G.sel.push(id);
  SV.play('pick');
  renderHand();
  if (G.sel.length === 2 && Math.random() < 0.5) sayRandom(D.CHAT.pickPair);
}

function doOp(op) {
  if (!G || G.lock || G.ended) return;
  if (G.sel.length < 2) { flash('先点两张牌，再选算法'); shakeOps(); return; }
  var a = cardById(G.sel[0]), b = cardById(G.sel[1]);
  var hit = E.applyOp(a.f, b.f, op, G.level.mode);
  if (!hit) {                                  // 该组合在这个档位下算不出来
    SV.play('bad');
    flash(pick(D.CHAT.illegal)); SV.say(pick(D.CHAT.illegal));
    shakeTwo(G.sel[0], G.sel[1]);
    return;
  }
  /* 存档快照，供悔棋 */
  G.hist.push({ cards: snapshot(), sel: G.sel.slice(), merges: G.merges });
  if (G.hist.length > 200) G.hist.shift();

  var merged = { f: hit.r, id: 'm' + (G.merges + 1) + '_' + new Date().getTime(), fresh: true, hint: false };
  var rest = [], i;
  for (i = 0; i < G.cards.length; i++) {
    if (G.cards[i].id !== a.id && G.cards[i].id !== b.id) { G.cards[i].fresh = false; rest.push(G.cards[i]); }
  }
  rest.push(merged);
  G.cards = rest;
  G.sel = [];
  G.merges++;
  S.totalMerges = (S.totalMerges || 0) + 1;

  SV.play('merge', G.merges);
  renderHand();
  pop(cardEl(merged.id), 'merged');

  /* 剩一张：判定 */
  if (G.cards.length === 1) {
    var v = G.cards[0].f;
    if (v.n === D.TARGET && v.d === 1) { win(); return; }
    /* 到底了却不是 24 */
    loseRound(v);
    return;
  }
  /* 还剩多张，但已经凑不出 24 了 —— 提前提醒，孩子可以退一步 */
  if (!E.pileSolvable(fracsOf(G.cards), G.level.mode, D.TARGET)) {
    SV.play('bad');
    flash(pick(D.CHAT.deadend)); SV.say(pick(D.CHAT.deadend));
    $('statusName').textContent = '这条路走不通';
    $('face').textContent = '😯';
  } else {
    if (Math.random() < 0.4) sayRandom(D.CHAT.merge);
  }
  syncStatus(); SV.save();
}
function fracsOf(cards) { var a = [], i; for (i = 0; i < cards.length; i++) a.push(cards[i].f); return a; }

function loseRound(v) {
  G.ended = true; round++;
  var t = '算到最后是 ' + E.fmt(v) + '，不是 24。换种凑法再来，🔄 换一题或 ↩ 退一步都行。';
  flash(t); SV.say(t);
  $('statusName').textContent = '差一点点，再试';
  $('face').textContent = '🤔';
  SV.play('bad');
  showLose(v);
}

/* =========================================================
   悔棋
   ========================================================= */
function undo() {
  if (!G || G.lock || !G.hist.length) { if (G) SV.play('bad'); return; }
  G.ended = false;
  var st = G.hist.pop();
  G.cards = st.cards;
  G.sel = st.sel.slice();
  G.merges = st.merges;
  G.undoCnt++;
  clearHint();
  SV.play('undo');
  renderHand();
  syncStatus();
  /* 悔棋回到可继续的状态，把“死路/差一点”的标题收回中性提示 */
  $('statusName').textContent = '把四张牌算成 24';
}
function snapshot() {
  var a = [], i;
  for (i = 0; i < G.cards.length; i++) a.push({ f: G.cards[i].f, id: G.cards[i].id, fresh: G.cards[i].fresh, hint: false });
  return a;
}

/* =========================================================
   求助：三级
   ========================================================= */
function thinkAloud() {
  if (!G || G.ended) return;
  SV.play('think');
  sayRandom(D.CHAT.think);
  $('helpNote').textContent = G.level.tip;
  $('face').className = 'face think';
}
function hintStep() {
  if (!G || G.lock || G.ended) return;
  if (cooling('step')) return;
  if (S.energy < D.COST_STEP) { SV.play('bad'); sayRandom(D.CHAT.lowE); return; }
  var hs = E.hintStepF(fracsOf(G.cards), G.level.mode, D.TARGET);
  if (!hs) { flash('这题现在凑不出 24 了，↩ 退一步吧'); SV.play('bad'); return; }
  SV.addEnergy(-D.COST_STEP); G.helps++; setCd('step', D.STEP_CD);
  SV.play('hint');
  highlightHint(hs);
  sayRandom(D.CHAT.step);
  $('helpNote').textContent = '两张亮边的牌，点它们再点会闪的 ' + GLYPH[hs.op] + '，就能合成这一步。';
  syncStatus(); SV.save();
}
/* 找到值等于 hs.x / hs.y 的两张牌，标出来，并让对应算法按钮闪一下 */
function highlightHint(hs) {
  clearHint();
  var ai = -1, bi = -1, i;
  for (i = 0; i < G.cards.length; i++) {
    if (ai < 0 && E.eqF(G.cards[i].f, hs.x)) { ai = i; }
    else if (bi < 0 && E.eqF(G.cards[i].f, hs.y)) { bi = i; }
  }
  if (ai < 0 || bi < 0 || ai === bi) return;
  G.cards[ai].hint = true; G.cards[bi].hint = true;
  G.hintStep = { ai: ai, bi: bi, op: hs.op };
  renderHand();
  var btn = document.querySelector('.op[data-op="' + hs.op + '"]');
  if (btn) { btn.disabled = false; pop(btn, 'need'); }
}
function clearHint() {
  var i;
  if (G) for (i = 0; i < G.cards.length; i++) G.cards[i].hint = false;
  if (G) G.hintStep = null;
}
function hintFull() {
  if (!G || G.lock || G.ended) return;
  if (cooling('full')) return;
  if (S.energy < D.COST_FULL) { SV.play('bad'); sayRandom(D.CHAT.lowE); return; }
  var sol = E.hintAll(fracsOf(G.cards), G.level.mode, D.TARGET);
  if (!sol) { flash('现在剩下的牌凑不出 24 了，↩ 退一步'); SV.play('bad'); return; }
  SV.addEnergy(-D.COST_FULL); G.helps++; setCd('full', D.FULL_CD);
  SV.play('full');
  sayRandom(D.CHAT.full);
  showSolution(sol);
  syncStatus(); SV.save();
}

/* =========================================================
   状态栏
   ========================================================= */
function syncStatus() {
  if (!G) return;
  var total = G.level.count;
  $('valMerge').textContent = G.merges;
  $('valLeft').textContent = G.cards.length;
  $('valHelp').textContent = G.helps;
  $('progLabel').textContent = G.cards.length > 1
    ? ('还有 ' + G.cards.length + ' 张牌，合到 1 张就等于 24')
    : ('只剩 ' + E.fmt(G.cards[0].f) + ' 了');
  $('progBar').style.width = Math.round((total - G.cards.length) / (total - 1) * 100) + '%';
  var cap = SV.energyCap();
  $('focusFill').style.width = Math.max(0, Math.min(100, Math.round((S.energy || 0) / cap * 100))) + '%';
  var dots = $('pileDots'); dots.innerHTML = '';
  for (var i = 0; i < G.cards.length; i++) {
    var d = document.createElement('i');
    d.textContent = E.fmt(G.cards[i].f);
    if (E.eqF(G.cards[i].f, E.fint(D.TARGET))) d.className = 'hit';
    dots.appendChild(d);
  }
  $('phName').textContent = (G.daily ? '🗓️ 每日一题 · ' : '') + G.level.name;
  var bt = S.bestTime[G.level.id];
  $('face').textContent = G.ended ? '🤔' : (G.helps ? '🙂' : '😄');
  $('face').className = 'face' + (G.ended ? '' : (G.helps ? '' : ' happy'));
  renderChips();
}
function renderChips() {
  $('valWins').textContent = S.wins || 0;
  $('valMedal').textContent = S.medals || 0;
  $('valStreak').textContent = S.streak || 0;
}

/* =========================================================
   过关
   ========================================================= */
function win() {
  if (!G || G.ended) return;
  G.ended = true; round++; clearHint();
  var secs = Math.max(1, Math.round((new Date().getTime() - G.startAt) / 1000));
  var indep = G.helps === 0;
  /* 4 张牌到 1 张固定只靠 3 次合成，所以星级只看有没有求助；
     "一气呵成"额外奖励一次都没悔棋的完整思路 */
  var flawless = indep && G.undoCnt === 0;
  var key = G.level.id;
  var oldBest = S.bestTime[key];
  var isRec = !G.daily && (!oldBest || secs < oldBest);
  if (isRec) S.bestTime[key] = secs;
  S.wins = (S.wins || 0) + 1;
  S.solved = (S.solved || 0) + G.merges;
  var gain = indep ? (D.WIN_BASE + D.SELF_GAIN) : (G.helps <= 2 ? 4 : 2);
  SV.addEnergy(gain);
  var stars = indep ? 3 : (G.helps <= 2 ? 2 : 1);
  var medal = false;
  if (indep) {
    S.medals = (S.medals || 0) + 1;
    S.streak = (S.streak || 0) + 1;
    if (S.streak > (S.bestStreak || 0)) S.bestStreak = S.streak;
    medal = true;
    setTimeout(function () { SV.play('medal'); }, 520);
  } else S.streak = 0;
  var newDaily = false;
  if (G.daily) newDaily = SV.markDaily(G.seed, G.seed.replace('daily-', ''));
  SV.save();
  renderHand(); syncStatus();
  rain(stars);
  SV.play('win');
  sayRandom(D.CHAT.win);
  setTimeout(function () {
    showWin({ stars: stars, indep: indep, flawless: flawless, secs: secs, gain: gain,
      medal: medal, isRec: isRec, oldBest: oldBest, newDaily: newDaily });
  }, 620);
}

function showWin(r) {
  var html = '<button class="dlg-x" id="dlgX">✕</button>'
    + '<h2>' + (G.daily ? '🗓️ 今日一题' : G.level.ico + ' ' + G.level.name) + '<span>算出 24！</span></h2>'
    + '<div class="dg-big">' + starLine(r.stars) + '</div>'
    + '<div class="dg-score"><span>⚡ 能量 +' + r.gain + '</span>'
      + (r.flawless ? '<span>🧠 一气呵成</span>' : '')
      + (r.medal ? '<span>🎖️ 独立勋章</span>' : '')
      + (r.isRec ? '<span>🏆 新纪录</span>' : '')
      + (r.newDaily ? '<span>📅 连续 ' + S.dailyStreak + ' 天</span>' : '')
    + '</div>'
    + '<div class="dg-score" style="margin-top:8px">'
      + '<span>⏱️ 用时 ' + fmt(r.secs) + '</span>'
      + '<span>🔀 合成 ' + G.merges + ' 次</span>'
    + '</div>'
    + '<p>' + (r.indep ? pick(D.CHAT.medal)
        : '这次用了 ' + G.helps + ' 次求助，下次先自己想一步试试。') + '</p>';
  if (r.isRec && r.oldBest) html += '<p>比上次快了 ' + (r.oldBest - r.secs) + ' 秒！</p>';
  html += '<div class="dg-row">'
    + '<button class="btn btn-primary" id="dlgNext">🔄 换一题</button>'
    + '<button class="btn btn-green" id="dlgSame">🎯 再来一次</button>'
    + '<button class="btn" id="dlgHome">🏠 回首页</button>'
    + '</div>';
  openDlg(html, function () {
    $('dlgX').onclick = function () { closeDlg(); goHome(); };
    $('dlgNext').onclick = function () { closeDlg(); startGame({ level: G.level.id }); };
    $('dlgSame').onclick = function () { closeDlg(); startGame({ level: G.level.id, seed: G.seed }); };
    $('dlgHome').onclick = function () { closeDlg(); goHome(); };
  });
}
function showLose(v) {
  var html = '<button class="dlg-x" id="dlgX">✕</button>'
    + '<h2>差一点<span>点</span></h2>'
    + '<div class="dg-big">🧮 = ' + E.fmt(v) + '</div>'
    + '<p>最后算成了 <b>' + E.fmt(v) + '</b>，不是 24。别灰心，24 点本来就要试好几种拆法。</p>'
    + '<p>提示：' + G.level.tip + '</p>'
    + '<div class="dg-row">'
    + '<button class="btn btn-green" id="dlgUndo">↩ 退一步重来</button>'
    + '<button class="btn btn-primary" id="dlgNew">🔄 换一题</button>'
    + '<button class="btn" id="dlgHome">🏠 首页</button>'
    + '</div>';
  openDlg(html, function () {
    $('dlgX').onclick = closeDlg;
    $('dlgUndo').onclick = function () { closeDlg(); G.ended = false; undo(); };
    $('dlgNew').onclick = function () { closeDlg(); startGame({ level: G.level.id }); };
    $('dlgHome').onclick = function () { closeDlg(); goHome(); };
  });
}
function showSolution(sol) {
  var lines = solutionLines(sol.steps) || [];
  var lis = '', i;
  for (i = 0; i < lines.length; i++) lis += '<li>' + lines[i] + '</li>';
  var html = '<button class="dlg-x" id="dlgX">✕</button>'
    + '<h2>🔍 看<span>整题</span></h2>'
    + '<p>桌上这几张牌，可以这样一步步算到 24：</p>'
    + '<ul class="sol-list">' + lis + '</ul>'
    + '<p style="color:var(--ink)">合起来就是 <b>' + sol.expr + ' = 24</b></p>'
    + '<p>看懂了就自己点一遍，别照着抄——自己想出来的才记得住。</p>'
    + '<div class="dg-row"><button class="btn btn-primary" id="dlgOk">我看看</button></div>';
  openDlg(html, function () { $('dlgX').onclick = closeDlg; $('dlgOk').onclick = closeDlg; });
}
/* 把引擎给的 steps 变成一条条 "a op b = r" 的可读算式 */
function solutionLines(steps) {
  var items = [], i, lines = [];
  for (i = 0; i < G.cards.length; i++) items.push({ f: G.cards[i].f, label: E.fmt(G.cards[i].f), used: false });
  for (i = 0; i < steps.length; i++) {
    var st = steps[i], ai = -1, bi = -1, k;
    for (k = 0; k < items.length; k++) if (!items[k].used && E.eqF(items[k].f, st.x)) { ai = k; break; }
    for (k = 0; k < items.length; k++) if (k !== ai && !items[k].used && E.eqF(items[k].f, st.y)) { bi = k; break; }
    if (ai < 0 || bi < 0) break;
    lines.push(items[ai].label + ' ' + GLYPH[st.op] + ' ' + items[bi].label + ' = <b>' + E.fmt(st.r) + '</b>');
    items[ai].used = true; items[bi].used = true;
    items.push({ f: st.r, label: E.fmt(st.r), used: false });
  }
  return lines;
}
function starLine(n) { var s = '', i; for (i = 0; i < 3; i++) s += i < n ? '⭐' : '☆'; return s; }

/* =========================================================
   冷却
   ========================================================= */
var cds = { step: 0, full: 0 };
function setCd(k, ms) {
  cds[k] = new Date().getTime() + ms;
  var el = $(k === 'step' ? 'cdStep' : 'cdFull');
  el.hidden = false;
  var my = round;
  var tick = function () {
    if (my !== round) { el.hidden = true; return; }
    var left = Math.ceil((cds[k] - new Date().getTime()) / 1000);
    if (left <= 0) { el.hidden = true; return; }
    el.textContent = left;
    setTimeout(tick, 500);
  };
  tick();
}
function cooling(k) { return new Date().getTime() < cds[k]; }

/* =========================================================
   弹窗 / 雨 / 气泡 / 计时
   ========================================================= */
function openDlg(html, bind) { $('dialog').innerHTML = html; $('overlay').classList.add('show'); bind && bind(); }
function closeDlg() { $('overlay').classList.remove('show'); $('dialog').innerHTML = ''; }
function rain(n) {
  var box = $('rain'), i, pool = ['⭐', '✨', '🎉', '💛', '🧮', '2️⃣', '4️⃣'];
  box.innerHTML = '';
  var cnt = 14 + n * 6;
  for (i = 0; i < cnt; i++) {
    var el = document.createElement('i');
    el.textContent = pool[i % pool.length];
    el.style.left = (Math.random() * 98) + '%';
    el.style.fontSize = (18 + Math.random() * 22) + 'px';
    el.style.animationDuration = (1.5 + Math.random() * 1.6) + 's';
    el.style.animationDelay = (Math.random() * 0.7) + 's';
    box.appendChild(el);
  }
  var my = round;
  setTimeout(function () { if (my === round) box.innerHTML = ''; }, 3600);
}
var bubTimer = null;
function flash(text) {
  var b = $('bubble'); b.textContent = text; b.classList.add('show');
  if (bubTimer) clearTimeout(bubTimer);
  var my = round;
  bubTimer = setTimeout(function () { if (my === round) b.classList.remove('show'); }, 2600);
}
function sayRandom(list) { var t = pick(list); flash(t); SV.say(t); }
function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
function pop(el, cls) {
  if (!el) return;
  el.className = (el.className || '').replace(new RegExp('(?:^|\\s)' + cls + '(?!\\S)', 'g'), '');
  void el.offsetWidth;
  el.className += ' ' + cls;
}
function shakeTwo(ida, idb) {
  var a = cardEl(ida), b = cardEl(idb);
  pop(a, 'shake'); pop(b, 'shake');
}
function shakeOps() {
  var btns = document.querySelectorAll('.op'), i;
  for (i = 0; i < btns.length; i++) pop(btns[i], 'need');
}
function cardEl(id) {
  for (var i = 0; i < cardEls.length; i++) if (cardEls[i].getAttribute('data-id') === id) return cardEls[i];
  return null;
}
function fmt(sec) {
  var m = Math.floor(sec / 60), s = sec % 60;
  return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
}
var tmTimer = null;
function startTimer() {
  stopTimer();
  tmTimer = setInterval(function () {
    if (!G || G.ended) return;
    $('valTime').textContent = fmt(Math.round((new Date().getTime() - G.startAt) / 1000));
  }, 1000);
}
function stopTimer() { if (tmTimer) { clearInterval(tmTimer); tmTimer = null; } }

/* =========================================================
   首页渲染
   ========================================================= */
function renderLevels() {
  var box = $('levelCards'); box.innerHTML = '';
  for (var i = 0; i < D.LEVELS.length; i++) {
    (function (lv) {
      var b = document.createElement('button');
      b.className = 'dcard' + (lv.id === S.level ? ' on' : '');
      b.innerHTML = '<span class="dc-badge">' + lv.tag + '</span>'
        + '<div class="dc-ico">' + lv.ico + '</div><h3>' + lv.name + '</h3>'
        + '<p>' + lv.sub + '</p>'
        + '<span class="dc-grid">' + (lv.mode === 'int' ? '🔢 只用整数' : '➗ 可用分数') + '</span>';
      b.onclick = function () { SV.play('tap'); S.level = lv.id; SV.save(); renderLevels(); syncHome(); };
      box.appendChild(b);
    })(D.LEVELS[i]);
  }
}
function renderSkins() {
  var box = $('skinRow'); box.innerHTML = '';
  for (var i = 0; i < D.SKINS.length; i++) {
    (function (sk) {
      var b = document.createElement('button');
      b.className = 'szbtn' + (sk.id === S.skin ? ' on' : '');
      b.innerHTML = '<span class="sz-ico">' + sk.ico + '</span>'
        + '<span class="sz-name">' + sk.name + '</span>'
        + '<span class="sz-sub">' + sk.suit + '</span>';
      b.onclick = function () {
        SV.play('tap'); S.skin = sk.id; SV.save(); applySkin(sk); renderSkins();
        if (G) { G.skin = sk; renderHand(); }
      };
      box.appendChild(b);
    })(D.SKINS[i]);
  }
}
function renderFaces() {
  var box = $('faceRow'); box.innerHTML = '';
  var have = SV.levelsCleared();
  for (var i = 0; i < D.FACES.length; i++) {
    (function (f) {
      var lock = have < f.need;
      var b = document.createElement('button');
      b.className = 'skm' + (f.id === S.face ? ' on' : '') + (lock ? ' lock' : '');
      b.innerHTML = '<span class="skm-ico">' + f.ico + '</span>'
        + '<span class="skm-name">' + f.name + '</span>'
        + (lock ? '<span class="skm-lock">🔒</span>' : '');
      b.title = lock ? ('再算对 ' + (f.need - have) + ' 题就能换它') : f.note;
      b.onclick = function () {
        if (lock) { SV.play('bad'); flash('多算对几题就能换它啦'); return; }
        SV.play('tap'); S.face = f.id; SV.save(); renderFaces(); syncFace();
      };
      box.appendChild(b);
    })(D.FACES[i]);
  }
}
function faceIco() { var m = D.faceMap(); return (m[S.face] || m.kid).ico; }
function syncFace() { $('face').textContent = faceIco(); }
function renderDaily() {
  var seed = D.dailySeed();
  var done = SV.dailyDone(seed);
  var card = $('btnDaily');
  toggle(card, 'got', done);
  $('dailySub').textContent = done
    ? '今天这道已经算过啦，明天还有一道新的'
    : D.dailyLabel() + ' · 今天所有小朋友拿到的都是同一组数';
  $('dailyFlag').textContent = done ? '✅ 已完成' : '开算';
}
function syncHome() {
  renderChips();
  $('btnSound').className = 'iconbtn' + (S.sound ? '' : ' off');
  $('btnSound').textContent = S.sound ? '🔊' : '🔇';
  var note = '你已经算对 <b>' + (S.wins || 0) + '</b> 道题';
  if (S.bestStreak >= 2) note += '，最长连续 <b>' + S.bestStreak + '</b> 题一次求助都没点。';
  if (S.dailyStreak >= 2) note += ' 每日一题连续 <b>' + S.dailyStreak + '</b> 天啦。';
  $('homeNote').innerHTML = note;
  renderDaily();
}

/* =========================================================
   屏切换 / 开局
   ========================================================= */
function show(id) {
  var list = document.querySelectorAll('.screen'), i;
  for (i = 0; i < list.length; i++) list[i].className = 'screen' + (list[i].id === id ? ' is-active' : '');
}
function goHome() {
  round++; stopTimer(); clearHint();
  if (G) G.ended = true;
  show('scHome');
  applySkin(D.skinOf(S.skin));
  syncHome(); renderLevels(); renderSkins(); renderFaces();
}
function startGame(opt) {
  opt = opt || {};
  G = newGame(opt);
  round++;
  cds.step = 0; cds.full = 0;
  $('cdStep').hidden = true; $('cdFull').hidden = true;
  applySkin(G.skin);
  show('scPlay');
  renderHand(); syncStatus(); syncFace();
  $('valTime').textContent = '00:00';
  $('helpNote').textContent = G.level.tip + ' ' + D.CHAT.free;
  $('statusName').textContent = '把四张牌算成 24';
  $('statusSub').textContent = G.level.name + ' · ' + G.level.sub;
  $('face').className = 'face happy';
  startTimer();
  SV.play('start');
  sayRandom(D.CHAT.start);
  SV.voiceInit();
}

/* =========================================================
   键盘
   ========================================================= */
function bindKeys() {
  document.addEventListener('keydown', function (ev) {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ev.key === 'Escape') {
      if (hasClass($('overlay'), 'show')) { closeDlg(); goHome(); }
      else if (hasClass($('scPlay'), 'is-active')) goHome();
      return;
    }
    if (!G || !hasClass($('scPlay'), 'is-active') || G.ended) return;
    var n = parseInt(ev.key, 10);
    if (n >= 1 && n <= G.cards.length) { ev.preventDefault(); tapCard(G.cards[n - 1].id); return; }
    var opm = { '+': '+', '=': '+', '-': '-', '*': '*', 'x': '*', 'X': '*', '/': '/' };
    if (opm[ev.key]) { ev.preventDefault(); doOp(opm[ev.key]); return; }
    if (ev.key === 'z' || ev.key === 'Z' || ev.key === 'u' || ev.key === 'U') { ev.preventDefault(); undo(); }
  });
}

/* =========================================================
   玩法说明
   ========================================================= */
function showRules() {
  var lv = G ? G.level : D.levelOf(S.level);
  openDlg(
    '<button class="dlg-x" id="dlgX">✕</button>'
    + '<h2>🧮 怎么算<span>24 点</span></h2>'
    + '<div class="dg-big">🃏 ＋ － × ÷ 🎯24</div>'
    + '<ul>'
    + '<li>桌上有 <b>4 张数字牌</b>，你要用 <b>＋ － × ÷</b> 把它们两两合起来，'
      + '每合一次少一张，最后只剩一张，正好等于 <b>24</b> 就赢。</li>'
    + '<li>怎么做：<b>先点两张牌</b>，再点下面的 <b>一个算法</b>，这两张就会变成一张新牌（带着「新」字）。</li>'
    + '<li>规则：<b>不做负数</b>（大的减小的）；'
      + (lv.mode === 'int'
        ? '这一档<b>只允许整除、结果必须是整数</b>，不会出现分数。'
        : '这一档<b>允许除出分数</b>，像 <b>8/3</b> 这样的中间结果是可以的。')
      + '</li>'
    + '<li>选错了点 <b>↩ 退一步</b>，会退回上一次合成前的样子。</li>'
    + '<li>也可以直接用键盘：<b>数字 1~4</b> 选牌，<b>+ - * /</b> 选算法，<b>u</b> 退一步。</li>'
    + '</ul>'
    + '<h4 style="margin-top:14px;font-size:14px">🆘 卡住的时候</h4>'
    + '<ul>'
    + '<li><b>🤔 给个思路</b>：免费，只告诉你方法，不给答案。</li>'
    + '<li><b>👉 教我一步</b>：消耗能量，把该合的两张牌点亮、该用的算法闪一下。</li>'
    + '<li><b>🔍 看整题</b>：消耗更多能量，把剩下的牌怎么一步步算到 24 列给你看。</li>'
    + '</ul>'
    + '<p>一次求助都不点算对一题，能拿 <b>🎖️ 独立勋章</b>，能量奖励也更多。</p>'
    + '<div class="dg-row"><button class="btn btn-primary" id="dlgOk">知道啦</button></div>',
    function () { $('dlgX').onclick = closeDlg; $('dlgOk').onclick = closeDlg; });
}

/* =========================================================
   绑定
   ========================================================= */
function bindUI() {
  var ops = document.querySelectorAll('.op'), i;
  for (i = 0; i < ops.length; i++) {
    (function (btn) { btn.onclick = function () { doOp(btn.getAttribute('data-op')); }; })(ops[i]);
  }
  $('btnUndo').onclick = undo;
  $('btnThink').onclick = thinkAloud;
  $('btnStep').onclick = hintStep;
  $('btnFull').onclick = hintFull;
  $('btnNew').onclick = function () { closeDlg(); startGame({ level: G.level.id }); };
  $('btnReplay').onclick = function () { closeDlg(); startGame({ level: G.level.id, seed: G.seed }); };
  $('btnBack').onclick = goHome;
  $('btnHome').onclick = goHome;
  $('btnLobby').onclick = function () { window.location.href = '../index.html'; };
  $('btnRules').onclick = showRules;
  $('btnRulesHome').onclick = showRules;
  $('btnGo').onclick = function () { startGame({}); };
  $('btnDaily').onclick = function () {
    var seed = D.dailySeed();
    var ti = (new Date().getDate() - 1) % D.LEVELS.length;
    startGame({ daily: true, seed: seed, level: D.LEVELS[ti].id });
  };
  $('btnVoice').onclick = function () {
    S.voice = !S.voice; SV.save();
    $('btnVoice').textContent = S.voice ? '🗣️ 语音：开着' : '🗣️ 语音：关了';
    if (S.voice) SV.say('语音打开啦'); else SV.stopSay();
  };
  $('btnSound').onclick = function () {
    S.sound = !S.sound; SV.save();
    SV.actx();
    syncHome();
    if (S.sound) SV.play('tap');
  };
  $('overlay').addEventListener('click', function (ev) { if (ev.target === $('overlay')) closeDlg(); });
  bindKeys();
}

/* =========================================================
   启动
   ========================================================= */
function toggle(el, cls, on) {
  if (on) { if (!hasClass(el, cls)) el.className += ' ' + cls; }
  else if (hasClass(el, cls)) el.className = el.className.replace(new RegExp('(?:^|\\s)' + cls + '(?!\\S)', 'g'), '');
}
function hasClass(el, c) { return (' ' + (el.className || '') + ' ').indexOf(' ' + c + ' ') >= 0; }

function boot() {
  applySkin(D.skinOf(S.skin));
  renderLevels(); renderSkins(); renderFaces(); syncHome(); syncFace();
  bindUI();
  $('btnVoice').textContent = S.voice ? '🗣️ 语音：开着' : '🗣️ 语音：关了';
  SV.voiceInit();
  if (!S.seenTip) { S.seenTip = 1; SV.save(); setTimeout(showRules, 400); }
}
boot();
})();
