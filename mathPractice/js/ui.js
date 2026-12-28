/* =========================================================
   3) 游戏逻辑：选年级 + 选难度 + 选单元 → 五种玩法闯关
      （选一选 / 判一判 / 排一排 / 分一分 / 填一填）
      → 分级求助 → 答完点拨 → 通关复盘 → 我的练习本
   对外暴露 window.MPUI
   ========================================================= */
(function () {
'use strict';

var D = window.MPDATA, SV = window.MPS, S = SV.S;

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
var KNAME = { choice: '选一选', judge: '判一判', sort: '排一排', classify: '分一分', fill: '填一填' };
var KICON = { choice: '👇', judge: '⚖️', sort: '🔢', classify: '🧺', fill: '✏️' };
var LVICON = { 1: '🌱', 2: '🌿', 3: '🌸' };
var LVNAME = { 0: '混合', 1: '轻松', 2: '稳进', 3: '挑战' };

/* =========================================================
   首页：年级 + 难度 + 目标 + 单元选择
   ========================================================= */
var TIMES = [
  { v: 180, t: '3 分钟', s: '快速练' },
  { v: 300, t: '5 分钟', s: '刚刚好' },
  { v: 480, t: '8 分钟', s: '不赶时间' },
  { v: 600, t: '10 分钟', s: '慢慢练' }
];
var LVES = [
  { v: 0, t: '🎲 混合', s: '三种都要' },
  { v: 1, t: '🌱 轻松', s: '基础题' },
  { v: 2, t: '🌿 稳进', s: '中等题' },
  { v: 3, t: '🌸 挑战', s: '思维题' }
];
var UNUMS = [
  { v: 0, t: '🎲 随机', s: '自动 2 个' },
  { v: 1, t: '1 个', s: '短一点' },
  { v: 2, t: '2 个', s: '推荐' },
  { v: 3, t: '3 个', s: '多一点' },
  { v: 5, t: '全部', s: '5 个单元' }
];
var goalGrade = (S.goalGrade && D.gradeById(S.goalGrade)) ? S.goalGrade : 'g1';
var goalLv = (S.goalLv === 0 || S.goalLv === 1 || S.goalLv === 2 || S.goalLv === 3) ? S.goalLv : 1;
var goalUnits = (S.goalUnits === 0 || (S.goalUnits >= 1 && S.goalUnits <= 5)) ? S.goalUnits : 2;
var goalTime = S.goalTime || 300;
var picked = {}, pickedN = 0;   // 本年级里挑中的单元 id

function gradeObj() { return D.gradeById(goalGrade); }

function buildOpts(box, list, cur, onPick) {
  var el = $(box);
  el.innerHTML = '';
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
function toMap(arr) { var m = {}; for (var i = 0; i < arr.length; i++) m[arr[i]] = 1; return m; }
function pickedIds() {
  if (goalUnits === 0) return [];
  var ids = [];
  for (var k in picked) ids.push(k);
  return ids;
}
function chosenUnits() {
  var g = gradeObj(), ids = pickedIds();
  if (ids.length) {
    var map = toMap(ids), out = [];
    for (var i = 0; i < g.units.length; i++) if (map[g.units[i].id]) out.push(g.units[i]);
    return out;
  }
  if (goalUnits === 0) return D.shuffle(g.units).slice(0, Math.min(2, g.units.length));
  return D.shuffle(g.units).slice(0, Math.min(goalUnits, g.units.length));
}
function estCount(units) {
  var n = 0;
  for (var i = 0; i < units.length; i++) n += D.unitQCount(units[i], goalLv);
  return n;
}
function syncGoalTip() {
  var us = chosenUnits(), min = Math.ceil(goalTime / 60);
  var names = [];
  for (var i = 0; i < us.length; i++) names.push(us[i].name);
  $('goalTip').innerHTML = '年级 <b>' + esc(gradeObj().name) + '</b> · 难度 <b>' + LVNAME[goalLv]
    + '</b>，这一局练 <b>' + us.length + '</b> 个单元、约 <b>' + estCount(us) + '</b> 道题，限时 <b>'
    + min + ' 分钟</b>。<br />每答完一题都有“为什么”，集满整个队列拿奖牌 🎖️，剩下的时间冲更多星星！';
  S.goalGrade = goalGrade; S.goalLv = goalLv; S.goalUnits = goalUnits; S.goalTime = goalTime; SV.save();
}

function renderGrades() {
  var box = $('grades');
  box.innerHTML = '';
  for (var i = 0; i < D.GRADES.length; i++) {
    (function (g) {
      var doneN = 0;
      for (var u = 0; u < g.units.length; u++) {
        var uid = g.units[u].id, hit = 0;
        for (var l = 0; l <= 3; l++) if (S.unitDone[uid + '-' + l]) { hit = 1; break; }
        if (hit) doneN++;
      }
      var b = document.createElement('button');
      b.className = 'gchip' + (goalGrade === g.id ? ' on' : '');
      b.innerHTML = '<span class="gc-icon">' + g.icon + '</span>'
        + '<span class="gc-name">' + esc(g.name) + '</span>'
        + '<span class="gc-sub">' + g.units.length + ' 单元 · 已闯 ' + doneN + '/' + g.units.length + '</span>';
      b.addEventListener('click', function () {
        SV.play('tap');
        goalGrade = g.id; picked = {}; pickedN = 0;
        renderGrades(); renderUnits(); syncGoalTip();
      });
      box.appendChild(b);
    })(D.GRADES[i]);
  }
}
function renderUnits() {
  var g = gradeObj(), box = $('units');
  box.innerHTML = '';
  for (var i = 0; i < g.units.length; i++) {
    (function (u) {
      var stars = S.unitStars[u.id] || 0;
      var cnt = D.unitQCount(u, goalLv);
      var b = document.createElement('button');
      b.className = 'wcard' + (picked[u.id] ? ' on' : '');
      b.innerHTML = '<span class="w-grad">' + esc(g.name) + '</span>'
        + '<span class="w-icon">' + u.icon + '</span>'
        + '<span class="w-name">' + esc(u.name) + '</span>'
        + '<span class="w-sub">' + esc(u.sub) + ' · ' + cnt + ' 题</span>'
        + '<span class="w-best">' + (stars ? '攒了 ' + stars + ' 星' : '还没练过') + '</span>';
      b.addEventListener('click', function () {
        SV.play('tap');
        if (goalUnits === 0) { noteHome('🎲 “随机”会自动从这个年级挑 2 个单元。想自己挑，把上面的数量改成 1 / 2 / 3 / 全部。'); return; }
        if (picked[u.id]) { delete picked[u.id]; pickedN--; }
        else if (pickedN >= goalUnits) { noteHome('⚠️ 这一局最多选 ' + goalUnits + ' 个，先点掉一个再换。'); return; }
        else { picked[u.id] = 1; pickedN++; }
        renderUnits(); syncGoalTip();
        if (pickedN < goalUnits && goalUnits > 0) noteHome('已选 ' + pickedN + ' 个，再挑 ' + (goalUnits - pickedN) + ' 个就出发。');
      });
      box.appendChild(b);
    })(g.units[i]);
  }
  $('pickCount').innerHTML = goalUnits === 0
    ? '🎲 随机模式：出发时从这个年级自动挑 <b>2</b> 个单元'
    : '已选 <b>' + pickedN + '</b> / ' + goalUnits + ' 个单元' + (pickedN ? '，点卡片可换' : '，点下面卡片挑选');
}
function noteHome(t) { $('pickCount').innerHTML = t; }

function syncHome() {
  $('valCoins').textContent = S.coins;
  $('valLearned').textContent = SV.learnedCount();
  $('stBest').textContent = S.bestStars;
  $('stTotal').textContent = S.totalRight;
  $('stMedal').textContent = S.medals;
  $('stLearn').textContent = SV.learnedCount();
  var note = '题目对应北师大版小学数学课本（1~6 年级），共 ' + D.GRADES.length
    + ' 个年级、' + D.unitCount() + ' 个单元、' + D.qCount() + ' 道趣味练习。每个单元都有 🌱轻松 / 🌿稳进 / 🌸挑战 三档难度。';
  if (S.bestStreak >= 3) note += ' 你现在是连续 ' + S.streak + ' 局零求助的数学小达人！';
  $('homeNote').textContent = note;
}

/* =========================================================
   对局状态
   ========================================================= */
var G = null;
function newRound() {
  return {
    q: [], i: 0, seen: {}, upot: {}, unitIds: [],
    right: 0, helps: 0, tipUses: 0, showUses: 0, mistakes: 0,
    combo: 0, bestCombo: 0, pot: 0, focus: 100,
    remain: goalTime, limit: goalTime, need: 0,
    medalDone: false, timer: null, alive: false,
    tipShown: false, cur: null, locked: false, qWrong: 0,
    selPiece: null, cool: { tip: 0, show: 0 },
    lv: goalLv, gName: gradeObj().name, gIcon: gradeObj().icon
  };
}
function buildQueue() {
  var us = chosenUnits(), q = [];
  for (var wi = 0; wi < us.length; wi++) {
    var pool = [];
    for (var qi = 0; qi < us[wi].qs.length; qi++) {
      var it = us[wi].qs[qi];
      if (it.qid && it.k && (!goalLv || it.lv === goalLv)) pool.push(it);
    }
    pool = D.shuffle(pool);
    if (pool.length) G.unitIds.push(us[wi].id);
    for (var k = 0; k < pool.length; k++) q.push(pool[k]);
  }
  return q;
}

/* 已答完的题数：G.i 是当前题下标，locked 表示当前题刚答完（点拨态） */
function answered() { return G.locked ? Math.min(G.i + 1, G.need) : G.i; }

/* ---------------- 渲染：数值面板 + 单元进度 ---------------- */
function renderMeters() {
  $('valTime').textContent = fmt(G.remain);
  $('mTime').className = G.remain <= 20 ? 'warn' : '';
  $('valProg').textContent = Math.min(G.i + 1, G.need) + '/' + G.need;
  $('valHelp').textContent = G.helps;
  $('valStars').textContent = G.pot;
  $('valLv').textContent = LVICON[G.lv] ? LVICON[G.lv] : '🎲';
  $('face').textContent = G.helps === 0 ? '🦸' : (G.focus > 55 ? '🤓' : (G.focus > 25 ? '🙂' : '😅'));

  var done = answered();
  var pct = Math.min(100, Math.round(done / G.need * 100));
  $('progBar').style.width = pct + '%';
  $('progBar').parentNode.classList.toggle('overs', done >= G.need);
  $('progLabel').innerHTML = G.medalDone
    ? '全部闯完 🎉 正在冲更多星星！'
    : '还剩 <b>' + (G.need - done) + '</b> 道题，剩下 ' + fmt(G.remain) + '。';
  $('focusFill').style.width = Math.max(0, Math.min(100, G.focus)) + '%';

  $('statusName').textContent = G.medalDone ? '数学达人冲刺！' : '练习进行中';
  $('statusSub').textContent = '答对 ' + G.right + ' 题 · 星星 +' + G.pot
    + (G.mistakes ? ' · 试错 ' + G.mistakes + ' 次（不扣分）' : ' · 一次都没试错');
  $('valCoins').textContent = S.coins;
  $('valLearned').textContent = SV.learnedCount();
}
function renderHead() {
  var u = D.unitById(G.cur.uid), dots = '';
  for (var i = 0; i < u.qs.length; i++) {
    var r = G.seen[u.qs[i].qid];
    var cls = r ? 'done' : (i === G.cur.qIdx ? 'cur' : '');
    dots += '<i class="' + cls + '"></i>';
  }
  $('wDots').innerHTML = dots;
  $('wIcon').textContent = u.icon;
  $('wName').textContent = u.name;
  $('wSub').textContent = u.sub + ' · ' + G.gName;
  $('kTag').textContent = KICON[G.cur.k] + ' ' + KNAME[G.cur.k] + ' · ' + (LVICON[G.cur.lv] || '');
  $('kTag').style.background = u.tone;
  $('qBig').textContent = G.cur.big || '🧮';
  $('qText').innerHTML = esc(G.cur.q).replace(/\n/g, '<br />');
}
function note(t) { $('helpNote').innerHTML = t || ''; }

/* =========================================================
   答完点拨 + 下一题
   ========================================================= */
function firstClean() { return G.qWrong === 0 && !G.tipShown; }

function finishQ(perfect) {
  if (G.locked) return;
  G.locked = true;
  pauseTimer();
  var q = G.cur;
  G.seen[q.qid] = { done: true, perfect: !!perfect, help: G.tipShown ? 'tip' : (G.qWrong > 0 ? 'try' : '') };
  var got;
  if (perfect) {
    G.right++; G.combo++; if (G.combo > G.bestCombo) G.bestCombo = G.combo;
    got = 3 + Math.min(G.combo - 1, 4);
    G.focus = Math.min(100, G.focus + 6);
    SV.play('great', G.combo);
  } else {
    G.combo = 0; got = 1;
    SV.play('good');
  }
  G.pot += got; G.upot[q.uid] = (G.upot[q.uid] || 0) + got;

  var c = q.card;
  $('mech').innerHTML = '<div class="why-box">'
    + '<span class="wb-tag">' + (perfect ? '🎉 答对啦！' : '✔ 完成啦！') + '</span>'
    + '<div class="wb-t">💡 ' + esc(q.why) + '</div>'
    + '<div class="wb-life">🏡 <b>生活里：</b>' + esc(c.life) + '</div>'
    + '<div class="sort-tips">⭐ 本题 +' + got + ' 星' + (perfect ? '（一次就答对，连击 ' + G.combo + '）' : '（用了帮助或试了几次，星星少一点）') + '</div>'
    + '</div>'
    + '<div class="next-row">'
    + '<button class="btn btn-blue" id="btnCard">🔖 看解题卡</button>'
    + '<button class="btn btn-green" id="btnNext">' + (G.i >= G.need - 1 ? '🏁 看复盘' : '▶ 下一题') + '</button>'
    + '</div>';
  $('btnCard').addEventListener('click', function () { SV.play('tap'); openCard(G.i, 'why'); });
  $('btnNext').addEventListener('click', function () { SV.play('tap'); nextQ(); });
  renderMeters();
  if (perfect) SV.say(pick(['答对了，你真棒！', '数学小达人就是你！', '答对啦，继续闯！']));
  else SV.say('完成啦，记住这个方法。');
  note('🔖 「' + esc(c.t) + '」已放进练习本，随时能翻。');
}
function nextQ() {
  if (!G || !G.alive) return;
  G.i++;
  if (G.i >= G.need) { endRound('done'); return; }
  G.cur = G.q[G.i]; G.tipShown = false; G.locked = false; G.qWrong = 0; G.selPiece = null; G._fill = '';
  renderHead(); renderStage();
  note('第 ' + (G.i + 1) + ' / ' + G.need + ' 题 · ' + KNAME[G.cur.k] + '，加油！');
  resumeTimer();
}

/* =========================================================
   五种玩法渲染（都往 #mech 里画）
   ========================================================= */
function renderStage() {
  var q = G.cur;
  if (q.k === 'choice') renderChoice(q);
  else if (q.k === 'judge') renderJudge(q);
  else if (q.k === 'sort') renderSort(q);
  else if (q.k === 'classify') renderClassify(q);
  else renderFill(q);
}

/* --- 玩法1：选一选 --- */
function renderChoice(q) {
  var opts = D.shuffle(q.opts);
  var h = '<div class="opt-btns">';
  for (var i = 0; i < opts.length; i++) {
    h += '<button class="pick" data-i="' + i + '"><span class="p-e">' + (opts[i].e || '🔘') + '</span>'
      + '<span class="p-t">' + esc(opts[i].t) + '</span></button>';
  }
  h += '</div>';
  $('mech').innerHTML = h;
  var btns = $('mech').querySelectorAll('.pick');
  for (var j = 0; j < btns.length; j++) {
    (function (el, o) {
      el.addEventListener('click', function () {
        if (G.locked) return;
        if (o.ok) { el.classList.add('right'); lockAll(); finishQ(firstClean()); }
        else { wrongTap(el); }
      });
    })(btns[j], opts[j]);
  }
  G._choice = opts;
}
function lockAll() {
  var pk = $('mech').querySelectorAll('.pick');
  for (var i = 0; i < pk.length; i++) pk[i].style.pointerEvents = 'none';
}

/* --- 玩法2：判一判 --- */
function renderJudge(q) {
  $('mech').innerHTML = '<div class="judge-btns">'
    + '<button class="jbtn yes" data-v="1">🙂 是对的<small>这个说法正确</small></button>'
    + '<button class="jbtn no" data-v="0">🙅 不对<small>这个说法错了</small></button>'
    + '</div>';
  var btns = $('mech').querySelectorAll('.jbtn');
  for (var i = 0; i < btns.length; i++) {
    (function (el) {
      el.addEventListener('click', function () {
        if (G.locked) return;
        var v = parseInt(el.getAttribute('data-v'), 10) ? 1 : 0;
        if (v === (q.a ? 1 : 0)) { el.classList.add('right'); lockJudge(); finishQ(firstClean()); }
        else { wrongTap(el); }
      });
    })(btns[i]);
  }
}
function lockJudge() {
  var jb = $('mech').querySelectorAll('.jbtn');
  for (var i = 0; i < jb.length; i++) jb[i].style.pointerEvents = 'none';
}

/* --- 玩法3：排一排 --- */
function renderSort(q) {
  var pool = D.shuffleDiff(q.items);
  G._sort = { pool: pool, placed: [] };
  var h = '<div class="sort-slot" id="sortSlot"><span class="slot-hint">按正确顺序，下面的方块会一个一个跳到这里</span></div>'
    + '<div class="sort-pool" id="sortPool"></div>'
    + '<div class="sort-tips" id="sortTip">👉 想一想第一个应该是谁，点它。</div>';
  $('mech').innerHTML = h;
  drawSortPool();
}
function drawSortPool() {
  var st = G._sort, box = $('sortPool');
  box.innerHTML = '';
  for (var i = 0; i < st.pool.length; i++) {
    (function (it, idx) {
      var isPlaced = st.placed.indexOf(it) >= 0;
      var b = document.createElement('button');
      b.className = 'tok' + (isPlaced ? ' placed' : '');
      b.innerHTML = '<span class="tok-e">' + (it.e || '🔢') + '</span>' + esc(it.t);
      if (isPlaced) { b.style.pointerEvents = 'none'; b.setAttribute('aria-hidden', 'true'); b.setAttribute('tabindex', '-1'); }
      else b.addEventListener('click', function () { onSortPick(it, idx, b); });
      box.appendChild(b);
    })(st.pool[i], i);
  }
  var slot = $('sortSlot');
  var sp = '';
  for (var j = 0; j < st.placed.length; j++) {
    sp += '<span class="tok"><span class="ord">' + (j + 1) + '</span><span class="tok-e">'
      + (st.placed[j].e || '🔢') + '</span>' + esc(st.placed[j].t) + '</span>';
  }
  slot.innerHTML = sp || '<span class="slot-hint">按正确顺序，下面的方块会一个一个跳到这里</span>';
}
function onSortPick(it, idx, el) {
  if (G.locked) return;
  var st = G._sort, want = G.cur.items[st.placed.length];
  if (it === want) {
    st.placed.push(it);
    SV.play('good');
    drawSortPool();
    $('sortTip').innerHTML = '✔ 排好 ' + st.placed.length + ' 个，继续下一个。';
    if (st.placed.length >= st.pool.length) { finishQ(firstClean()); }
  } else {
    wrongTap(el, 'sort');
  }
}

/* --- 玩法4：分一分 --- */
function renderClassify(q) {
  G._cls = { placed: 0, sel: null };
  var h = '<div class="class-zone">';
  for (var i = 0; i < q.bins.length; i++) {
    h += '<div class="bin" data-key="' + q.bins[i].key + '">'
      + '<div class="bin-head"><span class="be">' + q.bins[i].e + '</span>' + esc(q.bins[i].t) + '</div>'
      + '<div class="bin-body" id="bin-' + q.bins[i].key + '"><span class="bh">放到这里</span></div></div>';
  }
  h += '</div><div class="pieces" id="pieces"></div>'
    + '<div class="sort-tips" id="clsTip">👉 先点一个物品，再点它应该去的“家”。</div>';
  $('mech').innerHTML = h;
  drawPieces();
  var bins = $('mech').querySelectorAll('.bin');
  for (var j = 0; j < bins.length; j++) {
    (function (el) {
      el.addEventListener('click', function () { onBinTap(el.getAttribute('data-key'), el); });
    })(bins[j]);
  }
}
function drawPieces() {
  var box = $('pieces'); if (!box) return;
  box.innerHTML = '';
  var pieces = G.cur.pieces;
  for (var i = 0; i < pieces.length; i++) {
    if (pieces[i]._done) continue;
    (function (pc, idx) {
      var b = document.createElement('button');
      b.className = 'piece' + (G._cls.sel === idx ? ' sel' : '');
      b.innerHTML = '<span class="pc-e">' + pc.e + '</span>' + esc(pc.t);
      b.addEventListener('click', function () {
        if (G.locked) return;
        SV.play('tap');
        G._cls.sel = (G._cls.sel === idx) ? null : idx;
        drawPieces();
      });
      box.appendChild(b);
      pieces[idx]._el = b;
    })(pieces[i], i);
  }
}
function onBinTap(key, binEl) {
  if (G.locked || G._cls.sel === null) return;
  var pieces = G.cur.pieces, pc = pieces[G._cls.sel];
  if (pc.bin === key) {
    pc._done = 1;
    binEl.classList.add('on'); setTimeout(function () { binEl.classList.remove('on'); }, 260);
    var body = $('bin-' + key);
    var hint = body.querySelector('.bh'); if (hint) hint.parentNode.removeChild(hint);
    var tag = document.createElement('span');
    tag.className = 'piece placed good';
    tag.innerHTML = '<span class="pc-e">' + pc.e + '</span>' + esc(pc.t);
    body.appendChild(tag);
    G._cls.sel = null; G._cls.placed++;
    SV.play('good');
    drawPieces();
    $('clsTip').innerHTML = '✔ 送对了 ' + G._cls.placed + ' 个，继续。';
    if (G._cls.placed >= G.cur.pieces.length) finishQ(firstClean());
  } else {
    wrongTap(binEl, 'bin');
  }
}

/* --- 玩法5：填一填（数学专属，数字键盘口算） --- */
var FILL_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del'];
function renderFill(q) {
  G._fill = '';
  var h = '<div class="eq-box">' + esc(q.q).replace(/\n/g, '<br />') + '</div>'
    + '<div class="fill-disp" id="fillDisp"><span class="fd-val" id="fillVal">∅</span></div>'
    + '<div class="numpad" id="numpad">';
  for (var i = 0; i < FILL_KEYS.length; i++) {
    var kk = FILL_KEYS[i];
    var label = kk === 'del' ? '⌫' : kk;
    h += '<button class="nkey' + (kk === '.' ? ' dot' : '') + (kk === 'del' ? ' del' : '') + '" data-k="' + kk + '">' + label + '</button>';
  }
  h += '</div>'
    + '<div class="fill-sub"><button class="btn btn-green" id="fillOk">✔ 提交答案</button></div>'
    + '<div class="sort-tips" id="fillTip">👉 用键盘输入得数，再点“提交答案”。电脑也能直接打字、回车确认。</div>';
  $('mech').innerHTML = h;
  var pad = $('numpad');
  var keys = pad.querySelectorAll('.nkey');
  for (var j = 0; j < keys.length; j++) {
    (function (el) {
      el.addEventListener('click', function () { onFillKey(el.getAttribute('data-k')); });
    })(keys[j]);
  }
  $('fillOk').addEventListener('click', function () { checkFill(); });
}
function onFillKey(k) {
  if (G.locked) return;
  var cur = G._fill || '';
  SV.play('tap');
  if (k === 'del') { cur = cur.slice(0, cur.length - 1); }
  else if (k === '.') { if (cur.indexOf('.') < 0 && cur.length < 12) cur += '.'; }
  else { if (cur.replace('.', '').length < 10) cur += k; }
  G._fill = cur;
  drawFillDisp();
}
function drawFillDisp() {
  var v = $('fillVal');
  if (!v) return;
  v.textContent = (G._fill && G._fill.length) ? G._fill : '∅';
  var dp = $('fillDisp');
  if (dp) dp.classList.toggle('typing', !!(G._fill && G._fill.length));
}
function checkFill() {
  if (G.locked) return;
  var q = G.cur, val = (G._fill || '').trim();
  if (val === '' || val === '.' || val === '-') { $('fillTip').innerHTML = '🤔 先输入一个数再提交哦。'; return; }
  var num = parseFloat(val);
  if (!isNaN(num) && Math.abs(num - q.ans) < 1e-9) {
    var dp = $('fillDisp'); if (dp) dp.classList.add('right');
    finishQ(firstClean());
  } else {
    G.qWrong++; G.mistakes++; G.combo = 0; G.focus = Math.max(0, G.focus - 3);
    SV.play('bad');
    var dp2 = $('fillDisp');
    if (dp2) { dp2.classList.add('wrong'); setTimeout(function () { dp2.classList.remove('wrong'); }, 420); }
    $('fillTip').innerHTML = '🤔 不太对，再算一遍——<b>' + esc(q.tip) + '</b>';
    renderMeters();
  }
}

/* --- 试错反馈（choice/judge/sort/classify 共用） --- */
function wrongTap(el, kind) {
  G.qWrong++; G.mistakes++; G.combo = 0;
  G.focus = Math.max(0, G.focus - 3);
  SV.play('bad');
  el.classList.add(kind === 'sort' ? 'bad' : 'wrong');
  if (kind === 'bin') el.classList.add('on');
  setTimeout(function () { el.classList.remove('wrong'); el.classList.remove('bad'); el.classList.remove('on'); }, 400);
  if (kind === 'sort') $('sortTip').innerHTML = '🤔 这个不是接下来那一个，读读线索再挑。';
  else if (kind === 'bin') $('clsTip').innerHTML = '🤔 这个好像不该住这儿，先点物品再挑对的“家”。';
  else note('🤔 再看看题目，换一个试试——错了没关系。');
  renderMeters();
}

/* =========================================================
   分级求助
   ========================================================= */
function tickCool() {
  [['tip', 'cdTip', 'btnTip'], ['show', 'cdShow', 'btnShow']].forEach(function (c) {
    var cd = $(c[1]), btn = $(c[2]);
    if (G.cool[c[0]] > 0) {
      G.cool[c[0]]--;
      cd.hidden = false; cd.textContent = G.cool[c[0]];
      btn.disabled = true;
    } else if (!cd.hidden) { cd.hidden = true; btn.disabled = false; }
  });
}
function useThink() {
  if (!G || !G.alive || G.locked) return;
  SV.play('hint');
  G.focus = Math.min(100, G.focus + 3);
  note('💭 线索：<b>' + esc(G.cur.tip) + '</b>');
  renderMeters();
  SV.say(G.cur.tip);
}
function useTip() {
  if (!G || !G.alive || G.locked || G.cool.tip > 0) return;
  G.tipUses++; G.helps++;
  G.pot = Math.max(0, G.pot - 1);
  G.focus = Math.max(0, G.focus - 8);
  G.cool.tip = 8; G.tipShown = true;
  SV.play('hint');
  var q = G.cur;
  if (q.k === 'choice') {
    var pk = $('mech').querySelectorAll('.pick');
    var removed = 0;
    for (var i = 0; i < pk.length && removed < 1; i++) {
      var o = G._choice[i];
      if (!o.ok && !pk[i].classList.contains('dim')) { pk[i].classList.add('dim'); pk[i].style.pointerEvents = 'none'; removed++; }
    }
    note('🔍 帮你去掉了一个不可能的。线索：<b>' + esc(q.tip) + '</b>');
  } else if (q.k === 'fill') {
    var lead = String(q.ans).charAt(0);
    if ($('fillTip')) $('fillTip').innerHTML = '🔍 答案的第一位是 <b>' + lead + '</b>。线索：' + esc(q.tip);
    note('🔍 先给了个头的数字，剩下的自己算。线索：' + esc(q.tip));
  } else if (q.k === 'judge') {
    note('🔍 听线索：<b>' + esc(q.tip) + '</b>');
  } else if (q.k === 'sort') {
    var want = q.items[G._sort.placed.length];
    $('sortTip').innerHTML = '🔍 下一个应该是 <b>' + (want.e || '') + ' ' + esc(want.t) + '</b>。线索：' + esc(q.tip);
    note('🔍 帮你点出下一个，线索：' + esc(q.tip));
  } else {
    var left = null;
    for (var p = 0; p < q.pieces.length; p++) if (!q.pieces[p]._done) { left = q.pieces[p]; break; }
    if (left) {
      var binName = '';
      for (var bi = 0; bi < q.bins.length; bi++) if (q.bins[bi].key === left.bin) binName = q.bins[bi].t;
      $('clsTip').innerHTML = '🔍 <b>' + left.e + ' ' + esc(left.t) + '</b> 应该去「' + esc(binName) + '」。';
      note('🔍 示范了一个物品的家。线索：' + esc(q.tip));
    } else note('🔍 线索：' + esc(q.tip));
  }
  renderMeters();
}
function useShow() {
  if (!G || !G.alive || G.locked || G.cool.show > 0) return;
  G.showUses++; G.helps++;
  G.pot = Math.max(0, G.pot - 2);
  G.focus = Math.max(0, G.focus - 15);
  G.cool.show = 15; G.tipShown = true;
  SV.play('jump');
  var q = G.cur;
  if (q.k === 'choice') {
    var pk = $('mech').querySelectorAll('.pick');
    for (var i = 0; i < pk.length; i++) if (G._choice[i].ok) { pk[i].classList.add('right'); }
    lockAll();
    finishQ(false);
  } else if (q.k === 'fill') {
    G._fill = String(q.ans);
    drawFillDisp();
    var dp = $('fillDisp'); if (dp) dp.classList.add('right');
    finishQ(false);
  } else if (q.k === 'judge') {
    var jb = $('mech').querySelectorAll('.jbtn');
    for (var j = 0; j < jb.length; j++) {
      var v = parseInt(jb[j].getAttribute('data-v'), 10) ? 1 : 0;
      if (v === (q.a ? 1 : 0)) jb[j].classList.add('right');
    }
    lockJudge();
    finishQ(false);
  } else if (q.k === 'sort') {
    G._sort.placed = q.items.slice();
    drawSortPool();
    finishQ(false);
  } else {
    for (var p = 0; p < q.pieces.length; p++) {
      var pc = q.pieces[p];
      if (pc._done) continue;
      pc._done = 1;
      var body = $('bin-' + pc.bin);
      if (body) {
        var hint = body.querySelector('.bh'); if (hint) hint.parentNode.removeChild(hint);
        var tag = document.createElement('span');
        tag.className = 'piece placed';
        tag.innerHTML = '<span class="pc-e">' + pc.e + '</span>' + esc(pc.t);
        body.appendChild(tag);
      }
    }
    G._cls.placed = q.pieces.length;
    drawPieces();
    finishQ(false);
  }
  renderMeters();
}

/* =========================================================
   开新局 / 计时 / 结算
   ========================================================= */
function startRound() {
  stopTimer();
  G = newRound();
  var q = buildQueue();
  if (!q.length) { noteHome('这个年级的这个难度还没有题目，换个难度或单元试试。'); return; }
  G.q = q; G.need = q.length; G.cur = q[0]; G._fill = '';
  coolReset();
  $('btnTip').disabled = false; $('btnShow').disabled = false;
  // 清掉上一局给 pieces 打的标记
  for (var i = 0; i < D.ALL.length; i++) { if (D.ALL[i].pieces) for (var p = 0; p < D.ALL[i].pieces.length; p++) delete D.ALL[i].pieces[p]._done; }
  show('scPlay');
  renderHead(); renderStage(); renderMeters();
  note('出发！第 1 / ' + G.need + ' 题 · ' + KNAME[G.cur.k]);
  SV.play('start');
  SV.say(G.gName + '练习开始，第一题，' + G.cur.q);
  G.alive = true;
  resumeTimer();
}
function coolReset() { if (G) { G.cool.tip = 0; G.cool.show = 0; } }
function resumeTimer() {
  if (!G || !G.alive || G.timer || G.remain <= 0) return;
  G.timer = setInterval(onTick, 1000);
}
function pauseTimer() { if (G && G.timer) { clearInterval(G.timer); G.timer = null; } }
function onTick() {
  if (!G || !G.alive) return;
  G.remain--;
  tickCool();
  if (G.remain <= 5 && G.remain > 0) SV.play('tick');
  if (G.remain <= 0) { G.remain = 0; renderMeters(); endRound('time'); return; }
  renderMeters();
}
function stopTimer() { pauseTimer(); if (G) G.alive = false; }

function endRound(why) {
  stopTimer(); SV.stopSay();
  var done = (G.i >= G.need);
  var bonus = (done ? 6 : 0) + (G.helps === 0 && G.right >= Math.ceil(G.need * 0.6) ? 5 : 0);
  var earned = G.pot + bonus;
  S.coins += earned; S.games++; S.totalRight += G.right;
  if (earned > S.bestStars) S.bestStars = earned;
  var firstClear = 0;
  if (done) {
    S.medals++;
    for (var ui = 0; ui < G.unitIds.length; ui++) { if (SV.markUnitDone(G.unitIds[ui], G.lv)) firstClear++; }
    if (G.helps === 0) { S.streak++; if (S.streak > S.bestStreak) S.bestStreak = S.streak; }
  }
  if (G.helps > 0 && done) S.streak = 0;
  for (var uid in G.upot) SV.unitBest(uid, G.upot[uid]);
  SV.save();

  var title, line;
  if (done && G.helps === 0) { title = '🏆 独立小学霸！'; line = '零求助闯完全部 ' + G.need + ' 道题，太厉害了。'; }
  else if (done) { title = '🎖️ 练习完成！'; line = '闯完 ' + G.need + ' 道题，答对 ' + G.right + ' 道。'; }
  else if (why === 'manual') { title = '🏁 这次练到这儿！'; line = '做到第 ' + Math.min(G.i + 1, G.need) + ' 题，答对 ' + G.right + ' 道。看看复盘，把方法再过一遍。'; }
  else { title = '⏱️ 时间到！'; line = '做到第 ' + Math.min(G.i + 1, G.need) + ' 题，答对 ' + G.right + ' 道，下次一定能做更多。'; }
  if (firstClear > 0) line += '<br />🆕 有 <b>' + firstClear + '</b> 个单元首次通关！';

  SV.play('win'); rain(done ? 70 : 32);
  SV.say(title.replace(/[^\u4e00-\u9fff0-9 ]/g, '') + ' 答对了' + G.right + '道题。');

  openDlg(title, line + '<br />本局 <b>' + earned + '</b> 星（答题 ' + G.pot + ' + 奖励 ' + bonus + '）。下面点每张解题卡，再看一遍方法 👇',
    reviewHTML() + '<div class="dlg-btns">'
      + '<button class="btn btn-green" id="rvAgain">🔄 再练一次</button>'
      + '<button class="btn btn-blue" id="rvBook">📗 我的练习本</button>'
      + '<button class="btn" id="rvHome">🏠 首页</button>'
      + '</div>', true);
  $('rvAgain').addEventListener('click', function () { closeDlg(); startRound(); });
  $('rvBook').addEventListener('click', function () { closeDlg(); toBook(); });
  $('rvHome').addEventListener('click', function () { closeDlg(); toHome(); });
  bindReview();
  syncHome(); renderUnits(); renderGrades();
}
function toHome() { stopTimer(); show('scHome'); syncHome(); renderUnits(); syncGoalTip(); }

/* ---------------- 复盘：本局解题卡 ---------------- */
function reviewHTML() {
  var h = '<div class="rv-sum">'
    + '<span>🧮 闯关 <b>' + Math.min(G.i + (G.locked ? 0 : 1), G.need) + '</b>/' + G.need + '</span>'
    + '<span>✅ 答对 <b>' + G.right + '</b></span>'
    + '<span>⏱️ 用时 <b>' + fmt(G.limit - G.remain) + '</b></span>'
    + '<span>💡 求助 <b>' + G.helps + '</b></span>'
    + '<span>🔥 最高连击 <b>' + G.bestCombo + '</b></span>'
    + '<span>🎚️ 难度 <b>' + LVNAME[G.lv] + '</b></span>'
    + '</div><div class="rv-grid">';
  for (var i = 0; i < G.q.length; i++) {
    var q = G.q[i], r = G.seen[q.qid];
    h += '<button class="rv-item' + (r ? '' : ' miss') + '" data-i="' + i + '">'
      + '<span class="r-icon">' + (q.card.icon || q.big || '🧮') + '</span>'
      + '<span class="r-t">' + esc(q.card.t) + '</span>'
      + '<span class="r-f">' + (r ? (r.perfect ? '答对 ✓' : '完成') : '没来得及') + '</span>'
      + '</button>';
  }
  h += '</div>';
  return h;
}
function bindReview() {
  var items = document.querySelectorAll('#dialog .rv-item');
  for (var i = 0; i < items.length; i++) {
    (function (el) {
      el.addEventListener('click', function () { SV.play('tap'); openCard(parseInt(el.getAttribute('data-i'), 10), 'review'); });
    })(items[i]);
  }
}

/* =========================================================
   解题卡详情（对局内 / 复盘 / 练习本 共用）
   ========================================================= */
var cardView = { list: null, idx: 0, from: '' };
function openCard(idx, from) {
  var list = (from === 'book') ? cardView.bookList : (G ? G.q : null);
  if (!list) return;
  var q = list[idx];
  if (!q) return;
  cardView.list = list; cardView.idx = idx; cardView.from = from;
  var isNew = SV.markLearned(q.qid); if (isNew) { S.coins += 2; SV.save(); SV.play('coin'); }
  $('valCoins').textContent = S.coins; $('valLearned').textContent = SV.learnedCount();
  var c = q.card, u = D.unitById(q.uid), g = D.gradeById(q.gid);
  var h = '<div class="kd-top"><span class="kd-icon">' + (c.icon || q.big || '🧮') + '</span>'
    + '<div><div class="kd-title">' + esc(c.t) + '</div>'
    + '<span class="kd-tag">' + g.icon + ' ' + esc(g.name) + ' · ' + esc(u.name) + ' · ' + KNAME[q.k] + '</span></div></div>'
    + '<div class="blk why"><h5>📝 题目</h5><p>' + esc(q.q).replace(/\n/g, '<br />')
    + (q.k === 'fill' ? '<br /><b>答案：' + esc(q.ans) + '</b>' : '') + '</p></div>'
    + '<div class="blk fact"><h5>🧠 方法</h5><p>' + esc(c.fact) + '</p></div>'
    + '<div class="blk why"><h5>💡 这题为什么</h5><p>' + esc(q.why) + '</p></div>'
    + '<div class="blk life"><h5>🏡 生活里</h5><p>' + esc(c.life) + '</p></div>'
    + '<div class="help-note" id="dlgVoiceHint" hidden></div>'
    + '<div class="dlg-btns">'
    + '<button class="btn btn-blue" id="cdSay">🔊 读给我听</button>';
  if (from === 'review' || from === 'book') {
    h += '<button class="btn" id="cdPrev"' + (idx <= 0 ? ' disabled' : '') + '>⬅️ 上一张</button>'
      + '<button class="btn" id="cdNext"' + (idx >= list.length - 1 ? ' disabled' : '') + '>下一张 ➡️</button>';
  }
  if (from === 'why') h += '<button class="btn" id="cdBack">🔙 回到点拨</button>';
  if (from === 'review') h += '<button class="btn" id="cdBackRv">🔙 回到复盘</button>';
  h += '<button class="btn btn-brand" id="cdClose">关闭</button></div>';
  openDlg('📗 解题卡', isNew ? '第一次看，奖励 2 星 🪙' : '再看一遍，记牢一点', h, false);
  voiceHintShown = false;
  SV.say(c.t + '。' + c.fact);

  $('cdSay').addEventListener('click', function () {
    SV.say(c.t + '。' + c.fact + '。' + c.life);
    showVoiceHint();
  });
  setTimeout(showVoiceHint, 500);
  var pv = $('cdPrev'); if (pv) pv.addEventListener('click', function () { if (idx > 0) openCard(idx - 1, from); });
  var nx = $('cdNext'); if (nx) nx.addEventListener('click', function () { if (idx < list.length - 1) openCard(idx + 1, from); });
  var bk = $('cdBack'); if (bk) bk.addEventListener('click', function () { closeDlg(); });
  var br = $('cdBackRv'); if (br) br.addEventListener('click', function () { openReview(); });
  var cl = $('cdClose');
  cl.addEventListener('click', function () {
    closeDlg();
    if (from === 'book') renderBook();
    else if (from === 'review') openReview();
  });
}
var voiceHintShown = false;
function showVoiceHint() {
  var box = $('dlgVoiceHint');
  if (!box) return;
  var st = SV.voiceStatus();
  if (st === 'ready' || st === 'unsupported') { box.hidden = true; return; }
  if (voiceHintShown) return;
  voiceHintShown = true;
  box.innerHTML = '⚠️ 这台设备没安装“中文（普通话）”语音，暂时听不到朗读。'
    + '家长可在系统“设置 → 时间和语言 → 语音”里添加中文语音，或改用 Edge/Chrome 再试。';
  box.hidden = false;
}

function openReview() {
  if (!G) { toHome(); return; }
  openDlg('🔁 这一局的复盘', '按顺序排好了，点一张就能再看方法 👇',
    reviewHTML() + '<div class="dlg-btns">'
      + '<button class="btn btn-green" id="rvAgain">🔄 再练一次</button>'
      + '<button class="btn btn-blue" id="rvBook">📗 我的练习本</button>'
      + '<button class="btn" id="rvHome">🏠 首页</button></div>', false);
  $('rvAgain').addEventListener('click', function () { closeDlg(); startRound(); });
  $('rvBook').addEventListener('click', function () { closeDlg(); toBook(); });
  $('rvHome').addEventListener('click', function () { closeDlg(); toHome(); });
  bindReview();
}

/* =========================================================
   我的练习本（全部解题卡，按年级筛选）
   ========================================================= */
var bookFilter = '';   // '' = 全部, 否则年级 id
function toBook() { show('scBook'); renderBook(); }
function renderBook() {
  var bar = $('gfilter');
  bar.innerHTML = '';
  var mkBtn = function (label, id) {
    var b = document.createElement('button');
    b.className = 'wf' + (bookFilter === id ? ' on' : '');
    b.textContent = label;
    b.addEventListener('click', function () { SV.play('tap'); bookFilter = id; renderBook(); });
    bar.appendChild(b);
  };
  mkBtn('全部', '');
  for (var i = 0; i < D.GRADES.length; i++) mkBtn(D.GRADES[i].icon + ' ' + D.GRADES[i].name, D.GRADES[i].id);
  var list = [];
  for (var k = 0; k < D.ALL.length; k++) if (!bookFilter || D.ALL[k].gid === bookFilter) list.push(D.ALL[k]);
  cardView.bookList = list;
  var box = $('bookList');
  box.innerHTML = '';
  var grid = document.createElement('div');
  grid.className = 'kc-grid';
  for (var m = 0; m < list.length; m++) {
    (function (q, idx) {
      var done = !!S.learned[q.qid];
      var u = D.unitById(q.uid);
      var b = document.createElement('button');
      b.className = 'kc-item' + (done ? ' done' : '');
      b.innerHTML = '<span class="kc-icon">' + (q.card.icon || q.big || '🧮') + '</span>'
        + '<span class="kc-t">' + esc(q.card.t) + '</span>'
        + '<span class="kc-k">' + esc(D.gradeById(q.gid).name + ' · ' + u.name) + '</span>';
      b.addEventListener('click', function () { SV.play('tap'); openCard(idx, 'book'); });
      grid.appendChild(b);
    })(list[m], m);
  }
  box.appendChild(grid);
  $('bookLearned').textContent = SV.learnedCount();
  $('bookTotal').textContent = D.qCount();
}

/* =========================================================
   弹层基础
   ========================================================= */
function openDlg(title, sub, body, block) {
  if (block && G && G.alive && !G.locked) pauseTimer();
  var d = $('dialog');
  d.innerHTML = '<button class="dlg-x" id="dlgX">✕</button>'
    + '<div class="dlg-title">' + title + '</div>'
    + (sub ? '<div class="dlg-sub">' + sub + '</div>' : '')
    + body;
  $('overlay').classList.add('on');
  $('dlgX').addEventListener('click', function () { closeDlg(); afterDlg(); });
  d.scrollTop = 0;
}
function closeDlg() { SV.stopSay(); $('overlay').classList.remove('on'); $('dialog').innerHTML = ''; }
function afterDlg() {
  if (G && G.alive && !G.locked) resumeTimer();
}

function showRules() {
  openDlg('📜 怎么玩', '一分钟看会', '<ol class="rules">'
    + '<li>先选 <b>年级</b>（1~6）和 <b>难度</b>：🌱 轻松 / 🌿 稳进 / 🌸 挑战，也可以 <b>🎲 混合</b>。</li>'
    + '<li>再挑这个年级里的 <b>1~5 个单元</b>出发（也可以随机）。</li>'
    + '<li>每道题是一种小互动：<b>选一选、判一判、排一排、分一分、填一填</b>（填一填用数字键盘打答案）。</li>'
    + '<li>答对一次就亮，<b>连击</b>和星星越多；答错<b>不扣分</b>，再试就好。</li>'
    + '<li>想不出来逐级求助：<b>我再想想（免费）→ 给个线索 → 帮我看一个</b>，能自己想出来最棒。</li>'
    + '<li>每题答完都有“为什么”和一张解题卡；全部闯完进复盘，方法都收在 <b>我的练习本</b> 里。</li>'
    + '</ol><div class="blk life"><h5>🌟 小提醒</h5><p>每天练一个单元，从 🌱 轻松开始，把同类型题练熟了再上 🌿、🌸。算错了别灰心，看看方法下次就会。</p></div>', true);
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
    if (i % 4 === 0) { s.textContent = pick(['🎉', '⭐', '🧮', '🏅']); s.style.fontSize = '20px'; s.style.background = 'transparent'; }
    box.appendChild(s);
  }
  setTimeout(function () { box.classList.remove('on'); box.innerHTML = ''; }, 3600);
}

/* =========================================================
   绑定
   ========================================================= */
function bind(id, fn) { var el = $(id); if (el) el.addEventListener('click', fn); }

buildOpts('rowTime', TIMES, goalTime, function (v) { goalTime = v; syncGoalTip(); });
buildOpts('rowLv', LVES, goalLv, function (v) { goalLv = v; renderUnits(); syncGoalTip(); });
buildOpts('rowUnits', UNUMS, goalUnits, function (v) {
  goalUnits = v;
  if (v === 0) { picked = {}; pickedN = 0; }
  else if (pickedN > v) { var ids = pickedIds(); for (var i = v; i < ids.length; i++) delete picked[ids[i]]; pickedN = v; }
  renderUnits(); syncGoalTip();
});
renderGrades(); renderUnits(); syncGoalTip(); syncHome();

bind('btnStart', function () { SV.play('tap'); startRound(); });
bind('btnBook', function () { SV.play('tap'); toBook(); });
bind('bookBack', function () { SV.play('tap'); toHome(); });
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
bind('btnRules', showRules);
bind('btnStop', function () {
  if (!G || !G.alive) { toHome(); return; }
  pauseTimer();
  openDlg('🏁 现在就结束这一局？', '还剩 ' + fmt(G.remain) + '，已做 ' + answered() + ' 题',
    '<div class="dlg-btns"><button class="btn btn-brand" id="okStop">看复盘</button>'
    + '<button class="btn btn-green" id="noStop">再练一会儿</button></div>', false);
  $('okStop').addEventListener('click', function () { closeDlg(); endRound('manual'); });
  $('noStop').addEventListener('click', function () { closeDlg(); if (G && G.alive && !G.locked) resumeTimer(); });
});
bind('btnBack', function () { SV.play('tap'); toHome(); });

$('overlay').addEventListener('click', function (ev) { if (ev.target === this) { closeDlg(); afterDlg(); } });
document.addEventListener('keydown', function (ev) {
  if (ev.key === 'Escape') { closeDlg(); afterDlg(); return; }
  // 填一填支持电脑键盘
  if (G && G.alive && !G.locked && G.cur && G.cur.k === 'fill') {
    if (ev.key >= '0' && ev.key <= '9') { onFillKey(ev.key); ev.preventDefault(); }
    else if (ev.key === '.') { onFillKey('.'); ev.preventDefault(); }
    else if (ev.key === 'Backspace') { onFillKey('del'); ev.preventDefault(); }
    else if (ev.key === 'Enter') { checkFill(); ev.preventDefault(); }
  }
});

/* 首次点击解锁 WebAudio + 语音 */
function unlockAudio() {
  SV.actx(); SV.voiceInit(); SV.warmUp();
  document.removeEventListener('pointerdown', unlockAudio, true);
  document.removeEventListener('touchstart', unlockAudio, true);
}
document.addEventListener('pointerdown', unlockAudio, true);
document.addEventListener('touchstart', unlockAudio, true);

window.MPUI = { startRound: startRound, endRound: endRound, openCard: openCard, getG: function () { return G; } };
})();
