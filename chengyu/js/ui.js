/* =========================================================
   3) 游戏逻辑：定目标 → 接龙 → 分级求助 → 复盘学成语
   ========================================================= */
(function () {
'use strict';

var D = window.CYDATA, SV = window.CYS, S = SV.S;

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
function shuffle(arr) {
  var a = arr.slice();
  for (var i = a.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}
function show(id) {
  var list = document.querySelectorAll('.screen');
  for (var i = 0; i < list.length; i++) list[i].classList.toggle('is-active', list[i].id === id);
}

/* ---------------- 目标选项 ---------------- */
var TIMES = [
  { v: 120, t: '2 分钟', s: '快速开战' },
  { v: 180, t: '3 分钟', s: '适合课间' },
  { v: 300, t: '5 分钟', s: '刚刚好' },
  { v: 600, t: '10 分钟', s: '慢慢接' }
];
var COUNTS = [
  { v: 5,  t: '5 条',  s: '先试试' },
  { v: 8,  t: '8 条',  s: '有挑战' },
  { v: 12, t: '12 条', s: '小达人' },
  { v: 16, t: '16 条', s: '成语大王' }
];
var goalTime = S.goalTime || 300, goalCount = S.goalCount || 8;

function buildOpts(box, list, cur, onPick) {
  var el = $(box);
  for (var i = 0; i < list.length; i++) {
    (function (o) {
      var b = document.createElement('button');
      b.className = 'opt' + (o.v === cur ? ' on' : '');
      b.innerHTML = esc(o.t) + '<small>' + esc(o.s) + '</small>';
      b.addEventListener('click', function () {
        SV.play('tap');
        var kids = el.querySelectorAll('.opt');
        for (var k = 0; k < kids.length; k++) kids[k].classList.remove('on');
        b.classList.add('on');
        onPick(o.v);
      });
      el.appendChild(b);
    })(list[i]);
  }
}
function syncGoalTip() {
  var min = Math.ceil(goalTime / 60);
  var pace = (goalCount / min).toFixed(1);
  $('goalTip').innerHTML = '目标：<b>' + goalCount + ' 条</b>，时间 <b>' + min + ' 分钟</b>，'
    + '平均每分钟接 ' + pace + ' 条。<br />'
    + '接满目标会有奖牌 🎖️，<b>时间没到就继续接</b>，接得越多越厉害！';
  S.goalTime = goalTime; S.goalCount = goalCount; SV.save();
}

/* ---------------- 首页档案 ---------------- */
function syncHome() {
  $('valCoins').textContent = S.coins;
  $('valLearned').textContent = SV.learnedCount();
  $('stBest').textContent = S.bestCount;
  $('stTotal').textContent = S.totalLinked;
  $('stMedal').textContent = S.medals;
  $('stLearn').textContent = SV.learnedCount();
  var note = '这里的成语都来自小学语文课本（1~6 年级），一共 ' + D.size() + ' 条。'
    + '接不上没关系，点开复盘里的成语就能看讲解和小故事，看着看着就记住了。';
  if (S.bestStreak >= 3) note += ' 你现在是连续 ' + S.streak + ' 局零求助的独立小英雄！';
  $('homeNote').textContent = note;
}

/* ---------------- 对局状态 ---------------- */
var G = null;
function newRound() {
  return {
    chain: [], log: [], used: {},
    linked: 0, helps: 0, tipUses: 0, showUses: 0, mistakes: 0,
    combo: 0, bestCombo: 0, pot: 0, focus: 100,
    remain: goalTime, limit: goalTime, need: goalCount,
    medalDone: false, timer: null, alive: false,
    cand: [], revealed: null, tipShown: false,
    lastTickSound: 0, thinkReadyAt: 0
  };
}

/* 挑“接得下去”的正确答案，别把小朋友引进死胡同 */
function smartNexts(ch, used) {
  var all = D.findNexts(ch, used), safe = [];
  for (var i = 0; i < all.length; i++) {
    var u2 = {}; for (var k in used) u2[k] = 1;
    u2[all[i].w] = 1;
    if (D.findNexts(all[i].last, u2).length > 0) safe.push(all[i]);
  }
  return safe.length ? safe : all;
}

/* 发牌：最多 2 条能接的 + 3 条接不上的小捣乱 */
function deal() {
  var last = G.chain[G.chain.length - 1];
  var good = smartNexts(last.last, G.used);
  var right = shuffle(good).slice(0, Math.min(2, good.length));
  var wrong = D.decoys(last.last, 3, G.used);
  var pool = right.concat(wrong);
  G.cand = shuffle(pool);
  G.revealed = null; G.tipShown = false;
  renderCands();
  setCur(last);
}

/* ---------------- 渲染：长龙 ---------------- */
function renderChain(fresh) {
  var box = $('chain');
  box.innerHTML = '';
  if (!G.chain.length) {
    box.innerHTML = '<div class="chain-empty">龙还没有影儿呢，点「开始接龙」请出龙头成语。</div>';
    return;
  }
  for (var i = 0; i < G.chain.length; i++) {
    var e = G.chain[i];
    var t = document.createElement('button');
    var isFresh = (fresh && i === G.chain.length - 1);
    t.className = 'tile' + (isFresh ? ' fresh' : ' seen');
    t.innerHTML = '<span class="t-n">' + (i + 1) + '</span>'
      + '<span class="t-w">' + esc(e.w) + '</span>'
      + '<span class="t-p">' + esc(e.py) + '</span>';
    (function (idx) {
      t.addEventListener('click', function () { SV.play('tap'); openDetail(idx, 'play'); });
    })(logIndexOf(e, i));
    box.appendChild(t);
    if (i < G.chain.length - 1) {
      var l = document.createElement('span');
      l.className = 'link'; l.textContent = '🔗';
      box.appendChild(l);
    }
  }
  /* 整条龙完整展示在页面里，接上新条时把最新一节轻轻滚到视野内（block:'nearest' 不会猛跳） */
  if (fresh && box.lastElementChild && box.lastElementChild.scrollIntoView) {
    box.lastElementChild.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}
function logIndexOf(e, pos) {
  // 复盘按整局顺序编号，换龙头后也连着数
  for (var i = G.log.length - 1; i >= 0; i--) if (G.log[i].e.w === e.w) return i;
  return pos;
}

/* ---------------- 渲染：当前要接的字 ---------------- */
function setCur(last) {
  $('curChar').textContent = last.last;
  $('curSound').textContent = last.pyLast;
  var n = D.findNexts(last.last, G.used).length;
  $('curHint').innerHTML = n
    ? '课本里带这个音的成语有 <em>' + n + '</em> 个，先在心里念三遍上一条：「' + esc(last.w) + '」。'
    : '「' + esc(last.w) + '」的尾巴不太好接，我们换条新龙吧。';
  $('valChain').textContent = G.linked;
  $('comboTag').innerHTML = G.combo >= 2 ? '🔥 连击 ' + G.combo : '';
}

/* ---------------- 渲染：候选卡片 ---------------- */
function renderCands() {
  var box = $('cands');
  box.innerHTML = '';
  if (!G.cand.length) {
    box.innerHTML = '<div class="no-cand">这一批里没有能接的，换龙头或者换一批卡片吧。</div>';
    return;
  }
  for (var i = 0; i < G.cand.length; i++) {
    var e = G.cand[i];
    var b = document.createElement('button');
    b.className = 'cand';
    var masked = G.tipShown;
    b.innerHTML = masked
      ? '<span class="c-mask">' + esc(e.first) + '？？？</span><span class="c-p">' + esc(e.w.charAt(1)) + ' 开头后面藏起来啦</span>'
      : '<span class="c-w">' + esc(e.w) + '</span><span class="c-p">' + esc(e.py) + '</span>';
    if (G.revealed === e.w) b.classList.add('right');
    b.setAttribute('data-w', e.w);
    (function (ent, el) {
      el.addEventListener('click', function () { onPick(ent, el); });
    })(e, b);
    box.appendChild(b);
  }
}

/* ---------------- 渲染：数值面板 ---------------- */
function renderMeters() {
  $('valTime').textContent = fmt(G.remain);
  $('mTime').className = G.remain <= 20 ? 'warn' : '';
  $('valProg').textContent = G.linked + '/' + G.need;
  $('valHelp').textContent = G.helps;
  $('face').textContent = G.helps === 0 ? '🦸' : (G.focus > 55 ? '🤓' : (G.focus > 25 ? '🙂' : '😅'));

  var pct = Math.min(100, Math.round(G.linked / G.need * 100));
  var bar = $('progBar');
  bar.style.width = pct + '%';
  bar.parentNode.classList.toggle('overs', G.linked >= G.need);
  $('progLabel').innerHTML = G.linked >= G.need
    ? '目标达成 🎉 已接 ' + G.linked + ' 条，正在冲更多：' + G.linked + ' / ' + (G.need + 4) + '+'
    : '还差 <b>' + (G.need - G.linked) + '</b> 条就达标，剩下 ' + fmt(G.remain) + '。';
  $('focusFill').style.width = Math.max(0, Math.min(100, G.focus)) + '%';

  $('statusName').textContent = G.linked >= G.need ? '超额冲刺中！' : '接龙进行中';
  $('statusSub').textContent = '星星 +' + G.pot + '　连击最高 ' + G.bestCombo
    + (G.mistakes ? '　点错 ' + G.mistakes + ' 次（不扣分）' : '　一次都没点错');
  $('valCoins').textContent = S.coins;
}

function note(html) { $('helpNote').innerHTML = html || ''; }

/* ---------------- 点卡片：对与错 ---------------- */
function onPick(ent, el) {
  if (!G || !G.alive) return;
  var last = G.chain[G.chain.length - 1];
  if (G.used[ent.w] || !D.canFollow(last.last, ent.first)) {
    G.mistakes++;
    G.combo = 0;
    G.focus = Math.max(0, G.focus - 2);
    el.classList.add('wrong');
    setTimeout(function () { el.classList.remove('wrong'); }, 380);
    SV.play('bad');
    note('「' + esc(ent.w) + '」开头是 <b>' + esc(ent.first) + '</b>，接不上「' + esc(last.w)
      + '」的尾巴 <b>' + esc(last.last) + '</b>（读 ' + esc(last.pyLast) + '）。再看看别张卡。');
    renderMeters();
    return;
  }
  linkIn(ent);
}

function linkIn(ent) {
  G.chain.push(ent); G.log.push({ e: ent, help: G.revealed === ent.w ? 'show' : (G.tipShown ? 'tip' : '') });
  G.used[ent.w] = 1;
  G.linked++;
  G.combo++; if (G.combo > G.bestCombo) G.bestCombo = G.combo;

  /* 星数：自己想出来 3 星，连击有加成；用了线索 1 星，直接看了答案 0 星 */
  var got = 3 + Math.min(G.combo - 1, 4);
  if (G.log[G.log.length - 1].help === 'tip') got = 1;
  if (G.log[G.log.length - 1].help === 'show') got = 0;
  G.pot += got;

  SV.play('great', G.combo);
  if (G.linked % 4 === 0) SV.say(pick(['不错呀，已经接住 ' + G.linked + ' 条了！', '越接越顺，继续！', '这个成语会被你记住啦。']));
  if (got >= 3) G.focus = Math.min(100, G.focus + 6);
  note(got >= 4 ? '⚡ 连击 ' + G.combo + '，这条全靠你自己想的，+' + got + ' 星！'
    : (got === 3 ? '✔ 接上了！自己想的，+3 星。' : '✔ 接上了。'));

  /* 达标一次就发奖牌，之后进入超额冲刺 */
  if (!G.medalDone && G.linked >= G.need) {
    G.medalDone = true; G.pot += 8;
    SV.play('medal'); rain(46);
    SV.say('目标完成！你真棒，再接更多试试！');
    note('🎖️ 达标！已接 ' + G.linked + ' 条，附送 8 星。剩下的时间接着冲，越多越好。');
  } else if (G.medalDone && G.linked > 0 && G.linked % 4 === 0) {
    SV.play('coin');
  }

  renderChain(true);
  renderMeters();
  goNext();
}

/* 下一步：还有得接就发牌，接不动就换一条龙 */
function goNext() {
  var last = G.chain[G.chain.length - 1];
  var nxt = smartNexts(last.last, G.used);
  if (!nxt.length) {
    renderCands();
    $('cands').innerHTML = '<div class="no-cand">「' + esc(last.w) + '」的尾巴接不动啦，正在换一条新龙。</div>';
    setTimeout(newHead, 1100);
    return;
  }
  deal();
}

var headUses = 0;
function newHead() {
  if (!G || !G.alive) return;
  headUses++;
  var e = D.randStart();
  var tries = 0;
  while (G.used[e.w] && tries++ < 40) e = D.randStart();
  G.chain = [e]; G.used[e.w] = 1;
  G.log.push({ e: e, help: 'head' });
  G.combo = 0;
  SV.play('start');
  note('🐉 新龙头来了：「' + esc(e.w) + '」。它的意思是——' + esc(e.mean));
  renderChain(true);
  deal();
  renderMeters();
  SV.say('换一条龙，' + e.w);
}

/* ---------------- 逐级求助 ---------------- */
var cool = { tip: 0, show: 0 };
function tickCool() {
  [['tip', 'cdTip', 'btnTip'], ['show', 'cdShow', 'btnShow']].forEach(function (c) {
    var cd = $(c[1]), btn = $(c[2]);
    if (cool[c[0]] > 0) {
      cool[c[0]]--;
      cd.hidden = false; cd.textContent = cool[c[0]];
      btn.disabled = true;
    } else if (!cd.hidden) {
      cd.hidden = true; btn.disabled = false;
    }
  });
}

function useThink() {
  if (!G || !G.alive) return;
  var last = G.chain[G.chain.length - 1];
  SV.play('hint');
  var cands = D.findNexts(last.last, G.used).slice(0, 3).map(function (e) { return e.first; });
  note('🤔 好，先自己想一想。上一条「' + esc(last.w) + '」的意思是：<b>' + esc(last.mean) + '</b>。'
    + '<br />要接的字读 <b>' + esc(last.pyLast) + '</b>，课本里这个音开头的成语有 '
    + cands.map(function (c) { return '<b>' + esc(c) + '</b>'; }).join('、') + ' 等等。');
  G.focus = Math.min(100, G.focus + 3);
  renderMeters();
  SV.say('先想想，上一条是' + last.w);
}

function useTip() {
  if (!G || !G.alive || cool.tip > 0) return;
  var nxt = smartNexts(G.chain[G.chain.length - 1].last, G.used);
  if (!nxt.length) { note('这一步没有线索可用，直接换一批卡片吧。'); return; }
  G.tipUses++; G.helps++;
  G.pot = Math.max(0, G.pot - 1);
  G.focus = Math.max(0, G.focus - 8);
  cool.tip = 8;
  G.tipShown = true;
  SV.play('hint');
  renderCands();
  renderMeters();
  note('🔍 卡片里的字被藏起来一半啦，只留下第一个字。'
    + '读一读：<b>' + nxt.map(function (e) { return esc(e.pyFirst); }).join('　') + '</b>，想想哪个意思跟「' + esc(G.chain[G.chain.length - 1].w) + '」能接上。');
}

function useShow() {
  if (!G || !G.alive || cool.show > 0) return;
  var last = G.chain[G.chain.length - 1];
  var nxt = smartNexts(last.last, G.used);
  if (!nxt.length) { note('这里没有可显示的，换一批卡片吧。'); return; }
  var good = null;
  for (var i = 0; i < G.cand.length; i++) {
    if (!G.used[G.cand[i].w] && D.canFollow(last.last, G.cand[i].first)) { good = G.cand[i]; break; }
  }
  if (!good) { doSwap(); good = null; for (var j = 0; j < G.cand.length; j++) { if (D.canFollow(last.last, G.cand[j].first)) { good = G.cand[j]; break; } } }
  if (!good) good = nxt[0];
  G.showUses++; G.helps++;
  G.pot = Math.max(0, G.pot - 2);
  G.focus = Math.max(0, G.focus - 15);
  G.tipShown = false;
  cool.show = 15;
  G.revealed = good.w;
  SV.play('hint');
  renderCands();
  renderMeters();
  note('👀 绿色那张 <b>' + esc(good.w) + '</b> 就能接上，它的意思是：' + esc(good.mean)
    + '<br />你伸手点它一下，就算你亲手接的（星少一点，但记住了也算收获）。');
}

function doSwap() {
  if (!G || !G.alive) return;
  SV.play('jump');
  deal();
  note('🔄 换了一批卡片，再挑一次。');
}

/* ---------------- 开新局 / 计时 ---------------- */
function startRound() {
  stopTimer();
  G = newRound();
  headUses = 0; cool.tip = 0; cool.show = 0;
  $('btnTip').disabled = false; $('btnShow').disabled = false;
  show('scPlay');
  var e = D.randStart();
  G.chain = [e]; G.used[e.w] = 1; G.log.push({ e: e, help: 'head' });
  renderChain(false);
  deal();
  renderMeters();
  note('🐉 龙头是「' + esc(e.w) + '」（老师给的），从它的尾巴 <b>' + esc(e.last)
    + '</b> 开始接。下面卡片只有一两张接得上，先看仔细再点。');
  SV.play('start');
  SV.say('开始接龙，第一条是' + e.w);
  G.alive = true;
  G.timer = setInterval(onTick, 1000);
}
function onTick() {
  if (!G || !G.alive) return;
  G.remain--;
  tickCool();
  if (G.remain <= 5 && G.remain > 0) SV.play('tick');
  if (G.remain <= 0) { G.remain = 0; renderMeters(); endRound('time'); return; }
  renderMeters();
}
function stopTimer() { if (G && G.timer) { clearInterval(G.timer); G.timer = null; } if (G) G.alive = false; }

/* ---------------- 收龙、结算 ---------------- */
function endRound(why) {
  stopTimer(); SV.stopSay();
  var linked = G.linked, need = G.need, done = linked >= need;
  var over = Math.max(0, linked - need);
  var bonus = (done ? 6 : 0) + Math.min(over, 12) * 2 + (G.helps === 0 && linked >= 3 ? 5 : 0);
  var earned = G.pot + bonus;

  S.coins += earned;
  S.games++;
  S.totalLinked += linked;
  if (linked > S.bestCount) S.bestCount = linked;
  if (done) S.medals++;
  if (G.helps === 0 && linked >= need) { S.streak++; if (S.streak > S.bestStreak) S.bestStreak = S.streak; }
  else if (G.helps > 0) S.streak = 0;
  SV.save();

  var title, line;
  if (done && G.helps === 0) { title = '🏆 完全靠自己！'; line = '零求助接满 ' + linked + ' 条，这是最硬的战绩。'; }
  else if (done) { title = '🎖️ 目标达成！'; line = '接满 ' + need + ' 条，还多接了 ' + over + ' 条。'; }
  else { title = '🐉 龙接了 ' + linked + ' 节'; line = '目标 ' + need + ' 条，差 ' + (need - linked) + ' 条。没关系，看一眼复盘就又记住几个。'; }

  SV.play('win'); rain(done ? 70 : 30);
  SV.say(title.replace(/[^\u4e00-\u9fff0-9 ]/g, '') + '，一共接了' + linked + '条成语。');

  openDlg(title, line + '<br />本局得 <b>' + earned + '</b> 星（答题 ' + G.pot + ' + 奖励 ' + bonus + '）。下面点每个成语就能看讲解和小故事 👇',
    reviewHTML() + '<div class="dlg-btns">'
      + '<button class="btn btn-green" id="rvAgain">🔄 再来一局</button>'
      + '<button class="btn" id="rvHome">🏠 首页</button>'
      + '</div>', true);

  var a = $('rvAgain'), b = $('rvHome');
  if (a) a.addEventListener('click', function () { closeDlg(); startRound(); });
  if (b) b.addEventListener('click', function () { closeDlg(); toHome(); });
  bindReview();
  syncHome();
}

function toHome() { stopTimer(); show('scHome'); syncHome(); }

/* ---------------- 复盘列表 ---------------- */
function reviewHTML() {
  if (!G.log.length) return '<p class="dlg-sub">这一局没接上成语，下次从课本里先挑三个熟悉的开跑。</p>';
  var h = '<div class="rv-sum">'
    + '<span>🐉 接了 <b>' + G.linked + '</b> 条</span>'
    + '<span>⏱️ 用了 <b>' + fmt(G.limit - G.remain) + '</b></span>'
    + '<span>💡 求助 <b>' + G.helps + '</b> 次</span>'
    + '<span>🔥 最高连击 <b>' + G.bestCombo + '</b></span>'
    + '<span>📖 点成语看讲解</span>'
    + '</div><div class="rv-grid">';
  for (var i = 0; i < G.log.length; i++) {
    var e = G.log[i].e, tag = G.log[i].help;
    var how = tag === 'head' ? '龙头' : (tag === 'show' ? '助手提示' : (tag === 'tip' ? '想了+线索' : '自己想'));
    h += '<button class="rv-item" data-i="' + i + '"><span class="r-n">' + (i + 1) + '</span>'
      + '<span class="r-w">' + esc(e.w) + '</span>'
      + '<span class="r-p">' + esc(e.py) + '</span>'
      + '<span class="r-f">' + esc(how) + '</span></button>';
  }
  h += '</div>';
  return h;
}
function bindReview() {
  var items = document.querySelectorAll('#dialog .rv-item');
  for (var i = 0; i < items.length; i++) {
    (function (el) {
      el.addEventListener('click', function () {
        SV.play('tap');
        openDetail(parseInt(el.getAttribute('data-i'), 10), 'review');
      });
    })(items[i]);
  }
}
/* 从成语详情页回到整条龙的复盘 */
function openReview() {
  if (!G) return;
  openDlg('🔁 这一条龙的复盘', '按出场顺序排好了，点一个就能看讲解和小故事 👇',
    reviewHTML() + '<div class="dlg-btns">'
      + '<button class="btn btn-green" id="rvAgain">🔄 再来一局</button>'
      + '<button class="btn" id="rvHome">🏠 首页</button></div>', false);
  var a = $('rvAgain'), b = $('rvHome');
  if (a) a.addEventListener('click', function () { startRound(); });
  if (b) b.addEventListener('click', function () { closeDlg(); toHome(); });
  bindReview();
}

/* ---------------- 成语详情：讲解 + 小故事 ---------------- */
var viewing = -1, viewFrom = '';
function openDetail(idx, from) {
  var ent = G && G.log[idx] ? G.log[idx].e : null;
  if (!ent) return;
  viewing = idx; viewFrom = from;
  var isNew = SV.markLearned(ent.w);
  if (isNew) { S.coins += 2; SV.save(); SV.play('coin'); }
  var h = '<div class="dw"><span class="dw-word">' + esc(ent.w) + '</span>'
    + '<span class="dw-py">' + esc(ent.py) + '</span>'
    + '<span class="dw-tag">第 ' + (idx + 1) + ' 条</span></div>'
    + '<div class="blk mean"><h5>💬 说人话讲解</h5><p>' + esc(ent.mean) + '</p></div>'
    + '<div class="blk story"><h5>📖 成语小故事</h5><p>' + esc(ent.story) + '</p></div>'
    + '<div class="blk use"><h5>🗣️ 想一想，怎么用</h5><p>「' + esc(ent.w) + '」的意思是：'
    + esc(ent.mean) + '<br />回忆一下：今天（或者最近）做过、见过的事里，有没有哪一件能用上它？'
    + '能把它放进自己的话里，才算真的学会了。</p></div>'
    + '<div class="dlg-btns">'
    + '<button class="btn btn-blue" id="dtSay">🔊 读给我听</button>';
  if (viewFrom === 'review') {
    h += '<button class="btn" id="dtPrev"' + (idx <= 0 ? ' disabled' : '') + '>⬅️ 上一条</button>'
      + '<button class="btn" id="dtNext"' + (idx >= G.log.length - 1 ? ' disabled' : '') + '>下一条 ➡️</button>'
      + '<button class="btn" id="dtBack">🔙 回到复盘</button>';
  } else {
    h += '<button class="btn" id="dtOk">👍 记住了</button>';
  }
  h += '<button class="btn btn-brand" id="dtClose">关闭</button></div>';
  openDlg('这个成语叫什么', isNew ? '第一次看它的讲解，奖励 2 星 🪙' : '再看一遍，记牢一点', h, true);
  SV.say(ent.w + '。' + ent.mean);

  var s = $('dtSay');
  if (s) s.addEventListener('click', function () { SV.say(ent.w + '。' + ent.mean + '。' + ent.story); });
  var p = $('dtPrev'); if (p) p.addEventListener('click', function () { openDetail(idx - 1, viewFrom); });
  var n = $('dtNext');
  if (n) n.addEventListener('click', function () { if (viewFrom === 'review') openDetail(idx + 1, viewFrom); });
  var ok = $('dtOk'); if (ok) ok.addEventListener('click', function () { closeDlg(); resumePlay(); });
  var bk = $('dtBack'); if (bk) bk.addEventListener('click', function () { openReview(); });
  var c = $('dtClose'); if (c) c.addEventListener('click', function () { closeDlg(); if (viewFrom === 'play') resumePlay(); });
}
/* 看讲解时暂停计时，看完自动继续 */
function pauseTimer() { if (G && G.timer) { clearInterval(G.timer); G.timer = null; } }
function resumePlay() {
  if (!G || !G.alive || G.timer) return;
  G.timer = setInterval(onTick, 1000);
}

/* ---------------- 弹层基础 ---------------- */
function openDlg(title, sub, body, block) {
  if (block && G && G.alive) pauseTimer();
  var d = $('dialog');
  d.innerHTML = '<button class="dlg-x" id="dlgX">✕</button>'
    + '<div class="dlg-title">' + title + '</div>'
    + (sub ? '<div class="dlg-sub">' + sub + '</div>' : '')
    + body;
  $('overlay').classList.add('on');
  var x = $('dlgX');
  if (x) x.addEventListener('click', function () { closeDlg(); if (G && G.alive) resumePlay(); });
  d.scrollTop = 0;
}
function closeDlg() { SV.stopSay(); $('overlay').classList.remove('on'); $('dialog').innerHTML = ''; }

function showRules() {
  openDlg('📜 成语接龙规则', '一分钟就能看会', '<ol class="rules">'
    + '<li>上一条的<b>最后一个字</b>，就是下一条的<b>第一个字</b>。例子：一心一<b>意</b> → <b>意</b>气风发。</li>'
    + '<li>字不同但<b>读音相同</b>也算接上，比如“发（fā）”接“花（huā）”不行，“风（fēng）”接“丰（fēng）”可以。</li>'
    + '<li>同一条成语一局里<b>不能用两次</b>。</li>'
    + '<li>卡包里掺了接不上的“小捣乱”，点错不扣分，只断连击。</li>'
    + '<li>想不出来：先点「我再想想」→ 再点「给个线索」→ 最后才用「帮我看一个」。用得越少，独立思考能量越满。</li>'
    + '<li>时间到了才结算，中间接满目标拿奖牌，后面接的都算“超额”。</li>'
    + '</ol><div class="blk story"><h5>🌟 小提醒</h5><p>接不上很正常。把复盘里的故事看一遍，下次它自己就跑到你嘴边了。</p></div>', true);
}

/* ---------------- 彩带 ---------------- */
function rain(n) {
  var box = $('rain');
  box.innerHTML = ''; box.classList.add('on');
  var cols = ['#ff5d73', '#3b82f6', '#22c07a', '#ffb703', '#8b5cf6', '#06b6a4'];
  for (var i = 0; i < n; i++) {
    var s = document.createElement('i');
    s.style.left = (Math.random() * 100) + '%';
    s.style.background = cols[i % cols.length];
    s.style.animationDuration = (1.6 + Math.random() * 1.7) + 's';
    s.style.animationDelay = (Math.random() * 0.7) + 's';
    s.style.transform = 'rotate(' + (Math.random() * 360) + 'deg)';
    if (i % 4 === 0) { s.textContent = pick(['🎉', '⭐', '🐉', '🏅']); s.style.fontSize = '20px'; s.style.background = 'transparent'; }
    box.appendChild(s);
  }
  setTimeout(function () { box.classList.remove('on'); box.innerHTML = ''; }, 3600);
}

/* ---------------- 学成语（开局前先认词） ---------------- */
/* 把成语库按“首字拼音（去声调）”从 A 到 Z 排好，同音再按字排 */
var LEARN_SORTED = (function () {
  var arr = D.LIB.slice();
  arr.sort(function (a, b) {
    var pa = D.stripTone(a.pyFirst), pb = D.stripTone(b.pyFirst);
    if (pa !== pb) return pa < pb ? -1 : 1;
    if (a.pyFirst !== b.pyFirst) return a.pyFirst < b.pyFirst ? -1 : 1;
    return a.w < b.w ? -1 : (a.w > b.w ? 1 : 0);
  });
  return arr;
})();
var learnLetter = '';   // 当前字母筛选，'' = 全部
var learnKw = '';       // 当前搜索关键字

function matchKw(e) {
  if (!learnKw) return true;
  var k = learnKw.toLowerCase();
  return e.w.indexOf(learnKw) >= 0 || D.stripTone(e.py).replace(/\s/g, '').indexOf(k) >= 0
    || e.pyFirst.toLowerCase().indexOf(k) >= 0 || D.stripTone(e.pyFirst).indexOf(k) >= 0;
}

function buildLetterBar() {
  var box = $('letterBar');
  box.innerHTML = '';
  // 统计每个首字母有多少条
  var cnt = {}, order = [];
  for (var i = 0; i < LEARN_SORTED.length; i++) {
    var L = D.stripTone(LEARN_SORTED[i].pyFirst).charAt(0).toUpperCase();
    if (cnt[L] === undefined) { cnt[L] = 0; order.push(L); }
    cnt[L]++;
  }
  var all = document.createElement('button');
  all.className = 'lb' + (learnLetter === '' ? ' on' : '');
  all.textContent = '全';
  all.addEventListener('click', function () { SV.play('tap'); learnLetter = ''; refreshLearn(); });
  box.appendChild(all);
  for (var j = 0; j < order.length; j++) {
    (function (L) {
      var b = document.createElement('button');
      b.className = 'lb' + (learnLetter === L ? ' on' : '');
      b.textContent = L;
      b.addEventListener('click', function () {
        SV.play('tap'); learnLetter = L; refreshLearn();
        var list = $('learnList'); if (list) list.scrollTop = 0;
        var g = document.getElementById('lg-' + L);
        if (g && g.scrollIntoView) g.scrollIntoView({ block: 'start' });
      });
      box.appendChild(b);
    })(order[j]);
  }
}

function renderLearn() {
  buildLetterBar();
  var box = $('learnList');
  box.innerHTML = '';
  var shown = 0, group = null, curL = null, frag = document.createDocumentFragment();
  for (var i = 0; i < LEARN_SORTED.length; i++) {
    var e = LEARN_SORTED[i];
    var L = D.stripTone(e.pyFirst).charAt(0).toUpperCase();
    if (learnLetter && L !== learnLetter) continue;
    if (!matchKw(e)) continue;
    // 换字母分组（仅在“全部”且未搜索时显示分组小标题）
    if (!learnLetter && !learnKw && L !== curL) {
      curL = L;
      group = document.createElement('div');
      group.className = 'lg-group'; group.id = 'lg-' + L;
      var h = document.createElement('div');
      h.className = 'lg-letter'; h.textContent = L;
      var grid = document.createElement('div'); grid.className = 'lg-grid';
      group.appendChild(h); group.appendChild(grid);
      frag.appendChild(group);
    }
    var b = document.createElement('button');
    b.className = 'lw-item' + (S.learned[e.w] ? ' done' : '');
    b.innerHTML = '<span class="lw-w">' + esc(e.w) + '</span>'
      + '<span class="lw-p">' + esc(e.py) + '</span>'
      + '<span class="lw-m">' + esc(shortMean(e.mean)) + '</span>';
    (function (ent, idx) {
      b.addEventListener('click', function () { SV.play('tap'); openLearnDetail(ent, idx); });
    })(e, i);
    if (group) group.lastChild.appendChild(b); else frag.appendChild(b);
    shown++;
  }
  box.appendChild(frag);
  if (!shown) {
    box.innerHTML = '<div class="learn-none">没有匹配的成语，换个字或拼音试试。</div>';
  }
  $('learnLearned').textContent = SV.learnedCount();
  $('learnTotal').textContent = D.size();
}
function shortMean(m) { return m.length > 16 ? m.slice(0, 16) + '…' : m; }

function refreshLearn() { renderLearn(); }

function toLearn() { show('scLearn'); renderLearn(); }

/* 学成语详情：复用首页的讲解 / 小故事样式，看完自动记为“已学” */
function openLearnDetail(ent, idx) {
  var isNew = SV.markLearned(ent.w);
  if (isNew) { S.coins += 2; SV.save(); SV.play('coin'); }
  // 接龙小提示：这条的尾巴能接哪些开头
  var nxt = D.findNexts(ent.last, {}).slice(0, 4).map(function (x) { return x.w; });
  var nextTip = nxt.length
    ? '它的尾巴是 <b>' + esc(ent.last) + '</b>，能接：<b>' + esc(nxt.join('、')) + '</b>'
      + (nxt.length > 4 ? ' 等' : '') + '。'
    : '它的尾巴是 <b>' + esc(ent.last) + '</b>，课本里暂时不太好接下去。';
  var h = '<div class="dw"><span class="dw-word">' + esc(ent.w) + '</span>'
    + '<span class="dw-py">' + esc(ent.py) + '</span>'
    + (isNew ? '<span class="dw-tag">刚学会 +2 🪙</span>' : '<span class="dw-tag">已学过</span>') + '</div>'
    + '<div class="blk mean"><h5>💬 说人话讲解</h5><p>' + esc(ent.mean) + '</p></div>'
    + '<div class="blk story"><h5>📖 成语小故事</h5><p>' + esc(ent.story) + '</p></div>'
    + '<div class="blk use"><h5>🔗 接龙小提示</h5><p>' + nextTip
    + '<br />把它读顺、记住意思，等会儿接龙时它就能帮上忙。</p></div>'
    + '<div class="dlg-btns">'
    + '<button class="btn btn-blue" id="ldSay">🔊 读给我听</button>'
    + '<button class="btn" id="ldPrev"' + (idx <= 0 ? ' disabled' : '') + '>⬅️ 上一个</button>'
    + '<button class="btn" id="ldNext"' + (idx >= LEARN_SORTED.length - 1 ? ' disabled' : '') + '>下一个 ➡️</button>'
    + '<button class="btn btn-brand" id="ldClose">关闭</button></div>';
  openDlg('📖 学一个成语', '按 A→Z 排好，看完就能翻下一个', h, false);
  SV.say(ent.w + '。' + ent.mean);

  var s = $('ldSay'); if (s) s.addEventListener('click', function () { SV.say(ent.w + '。' + ent.mean + '。' + ent.story); });
  var p = $('ldPrev'); if (p) p.addEventListener('click', function () { if (idx > 0) openLearnDetail(LEARN_SORTED[idx - 1], idx - 1); });
  var n = $('ldNext'); if (n) n.addEventListener('click', function () { if (idx < LEARN_SORTED.length - 1) openLearnDetail(LEARN_SORTED[idx + 1], idx + 1); });
  var c = $('ldClose'); if (c) c.addEventListener('click', function () { closeDlg(); renderLearn(); });
}

/* ---------------- 绑定 ---------------- */
function bind(id, fn) { var el = $(id); if (el) el.addEventListener('click', fn); }

buildOpts('rowTime', TIMES, goalTime, function (v) { goalTime = v; syncGoalTip(); });
buildOpts('rowCount', COUNTS, goalCount, function (v) { goalCount = v; syncGoalTip(); });
syncGoalTip();
syncHome();

bind('btnStart', function () { SV.play('tap'); startRound(); });
bind('btnLearn', function () { SV.play('tap'); toLearn(); });
bind('learnBack', function () { SV.play('tap'); toHome(); });
if ($('learnSearch')) $('learnSearch').addEventListener('input', function () {
  learnKw = this.value.trim(); renderLearn();
});
bind('btnHome', function () { SV.play('tap'); toHome(); });
bind('btnLobby', function () { window.location.href = '../index.html'; });
bind('btnSound', function () {
  S.sound = !S.sound; SV.save();
  var b = $('btnSound'); b.textContent = S.sound ? '🔊' : '🔇';
  b.classList.toggle('off', !S.sound);
  if (S.sound) SV.play('tap'); else SV.stopSay();
});
if (!S.sound) { $('btnSound').textContent = '🔇'; $('btnSound').classList.add('off'); }

bind('btnThink', useThink);
bind('btnTip', useTip);
bind('btnShow', useShow);
bind('btnSwap', doSwap);
bind('btnRules', showRules);
bind('btnStop', function () {
  if (!G || !G.alive) { toHome(); return; }
  openDlg('🏁 现在就收龙？', '剩下 ' + fmt(G.remain) + '，已接 ' + G.linked + ' 条',
    '<div class="dlg-btns"><button class="btn btn-brand" id="okStop">收龙看复盘</button>'
    + '<button class="btn btn-green" id="noStop">再玩一会儿</button></div>', false);
  bind('okStop', function () { closeDlg(); endRound('manual'); });
  bind('noStop', function () { closeDlg(); resumePlay(); });
});
bind('btnBack', function () { SV.play('tap'); toHome(); });
bind('btnNow', function () {
  if (!G || !G.chain.length) return;
  openDetail(logIndexOf(G.chain[G.chain.length - 1], G.chain.length - 1), 'play');
});

$('overlay').addEventListener('click', function (ev) {
  if (ev.target === this) { closeDlg(); if (G && G.alive) resumePlay(); }
});
document.addEventListener('keydown', function (ev) {
  if (ev.key === 'Escape') { closeDlg(); if (G && G.alive) resumePlay(); }
});
/* 首次任何点击里解锁 WebAudio */
function unlockAudio() {
  SV.actx(); SV.voiceInit();
  document.removeEventListener('pointerdown', unlockAudio, true);
  document.removeEventListener('touchstart', unlockAudio, true);
}
document.addEventListener('pointerdown', unlockAudio, true);
document.addEventListener('touchstart', unlockAudio, true);

window.CYUI = { startRound: startRound, endRound: endRound, openDetail: openDetail, getG: function () { return G; } };
/* 首页卡片上的目标选择也归到主页屏 */
/* @@TAIL2@@ */
})();
