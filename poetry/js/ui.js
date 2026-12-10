/* =========================================================
   3) 游戏逻辑：选年级 → 三种背诗玩法 → 分级求助 → 复盘读诗
   ========================================================= */
(function () {
'use strict';

var D = window.PSDATA, SV = window.GSS, S = SV.S;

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
function noP(s) { return D.noPunct(s); }

/* ---------------- 设置项 ---------------- */
var MODES = [
  { v: 'link',  t: '接下一句', s: '给你上一句，挑出下一句' },
  { v: 'fill',  t: '填诗眼',   s: '句子里缺了字，把它补上' },
  { v: 'order', t: '排句子',   s: '句子打乱了，按顺序排回去' }
];
var GOALS = [
  { v: 6,  t: '6 首',  s: '轻松练' },
  { v: 10, t: '10 题', s: '刚刚好' },
  { v: 16, t: '16 题', s: '有挑战' },
  { v: 24, t: '24 题', s: '小诗仙' }
];
var GCHOICE = [
  { v: 0, t: '全部', s: '1~6 年级' },
  { v: 1, t: '一年级', s: D.countBy(1) + ' 首' },
  { v: 2, t: '二年级', s: D.countBy(2) + ' 首' },
  { v: 3, t: '三年级', s: D.countBy(3) + ' 首' },
  { v: 4, t: '四年级', s: D.countBy(4) + ' 首' },
  { v: 5, t: '五年级', s: D.countBy(5) + ' 首' },
  { v: 6, t: '六年级', s: D.countBy(6) + ' 首' }
];
var LIMIT = 180;   // 限时模式：3 分钟

var setGrade = S.grade || 0, setMode = S.mode || 'link', setGoal = S.goalCount || 10;
/* 存档里的目标题数未必还在现有档位里，对不上就回到默认 10 */
(function () {
  var hit = false;
  for (var i = 0; i < GOALS.length; i++) if (GOALS[i].v === setGoal) hit = true;
  if (!hit) setGoal = 10;
})();

function pool() {
  return setGrade === 0 ? D.LIB.slice() : D.pick({ g: setGrade });
}
function usablePool() {
  var p = pool().filter(function (e) { return e.n >= 2; });
  return p.length ? p : D.LIB.slice();
}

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
function syncSetTip() {
  var n = usablePool().length;
  var md = '接下一句';
  for (var i = 0; i < MODES.length; i++) if (MODES[i].v === setMode) md = MODES[i].t;
  $('setTip').innerHTML = '当前范围里有 <b>' + n + '</b> 首古诗，玩法是 <b>' + md + '</b>，'
    + '目标 <b>' + setGoal + '</b> 题。<br />'
    + '<b>答错不扣分</b>，只断连击；想不起来可以求助，用得越少越厉害。';
  S.grade = setGrade; S.mode = setMode; S.goalCount = setGoal; SV.save();
}

/* ---------------- 首页档案 ---------------- */
function syncHome() {
  $('valCoins').textContent = S.coins;
  $('valRead').textContent = SV.recitedCount();
  $('stBest').textContent = S.bestScore;
  $('stTotal').textContent = S.totalRight;
  $('stRecite').textContent = SV.recitedCount();
  $('stLearn').textContent = SV.readCount();
  var note = '这里的古诗来自人教版（统编版）小学语文 1~6 年级课本，一共 ' + D.size()
    + ' 首，从《咏鹅》到《竹石》都在这。先选一个年级，再挑个玩法开练。';
  if (S.bestStreak >= 5) note += ' 你最长连对过 ' + S.bestStreak + ' 题，手感正热！';
  $('homeNote').textContent = note;
}

/* ---------------- 对局状态 ---------------- */
var G = null;
function newRound() {
  return {
    q: null, done: {}, right: 0, wrong: 0, helps: 0,
    combo: 0, bestCombo: 0, pot: 0, focus: 100,
    used: 0, need: setGoal, timed: S.timed !== false,
    remain: LIMIT, timer: null, alive: false,
    log: [], hintUsed: false, orderState: null, lastTickSound: 0
  };
}

/* ---------------- 出题 ---------------- */
function otherLines(except) {
  var out = [];
  var p = D.LIB;
  for (var i = 0; i < p.length; i++) {
    if (p[i] === except) continue;
    for (var k = 0; k < p[i].ls.length; k++) out.push(p[i].ls[k]);
  }
  return out;
}

function makeLink() {
  var e = pick(usablePool());
  var idx = Math.floor(Math.random() * (e.n - 1));
  var ans = e.ls[idx + 1];
  var opts = [ans], seenL = {};
  seenL[noP(ans)] = 1;
  // 同首的其它句子最容易混淆，先来两条
  var same = [];
  for (var i = 0; i < e.n; i++) if (i !== idx + 1) same.push(e.ls[i]);
  same = shuffle(same);
  for (var a = 0; a < same.length && opts.length < 4; a++) {
    if (seenL[noP(same[a])]) continue;
    seenL[noP(same[a])] = 1; opts.push(same[a]);
  }
  var poolL = shuffle(otherLines(e));
  for (var b = 0; b < poolL.length && opts.length < 4; b++) {
    if (seenL[noP(poolL[b])]) continue;
    seenL[noP(poolL[b])] = 1; opts.push(poolL[b]);
  }
  return {
    e: e, mode: 'link', stem: e.ls[idx], stemLabel: '上一句',
    answer: ans, opts: shuffle(opts),
    tip: '「' + e.t + '」写的是——' + e.say
  };
}

function makeFill() {
  var e = pick(usablePool());
  var li = Math.floor(Math.random() * e.n);
  var line = e.ls[li];
  var idxs = [];
  for (var i = 0; i < line.length; i++) if (!/[，。？！、；：]/.test(line.charAt(i))) idxs.push(i);
  if (idxs.length < 2) return makeLink();
  /* 挖掉的位里不能出现同一个字两次，否则字卡不够选 */
  var sh = shuffle(idxs), holes = [];
  for (var h0 = 0; h0 < sh.length && holes.length < 2; h0++) {
    var ch = line.charAt(sh[h0]), dup = false;
    for (var h1 = 0; h1 < holes.length; h1++) if (line.charAt(holes[h1]) === ch) dup = true;
    if (!dup) holes.push(sh[h0]);
  }
  if (!holes.length) return makeLink();
  holes.sort(function (x, y) { return x - y; });
  var ans = holes.map(function (h) { return line.charAt(h); });
  var blanked = '';
  for (var k = 0; k < line.length; k++) {
    var isH = false;
    for (var h = 0; h < holes.length; h++) if (holes[h] === k) isH = true;
    blanked += isH ? '＿' : line.charAt(k);
  }
  /* 干扰字：从别的诗句里抽不同的字 */
  var poolC = otherLines(e), opts = [], seenC = {};
  for (var x = 0; x < ans.length; x++) seenC[ans[x]] = 1;
  opts = opts.concat(ans);
  var flat = [];
  for (var y = 0; y < poolC.length; y++) flat = flat.concat(noP(poolC[y]).split(''));
  flat = shuffle(flat);
  for (var z = 0; z < flat.length && opts.length < 4; z++) {
    var c = flat[z];
    if (!c || seenC[c]) continue;
    seenC[c] = 1; opts.push(c);
  }
  return {
    e: e, mode: 'fill', stem: blanked, stemLabel: '把缺的字按顺序补上',
    line: line, answer: ans.join(''), answers: ans, opts: shuffle(opts),
    tip: '这首「' + e.t + '」的大意：' + e.say
  };
}

function makeOrder() {
  var cand = usablePool().filter(function (e) { return e.n >= 3 && e.n <= 6; });
  if (!cand.length) cand = usablePool();
  var e = pick(cand);
  return {
    e: e, mode: 'order', stem: e.t + ' · ' + e.au, stemLabel: '按顺序把句子排好',
    answer: e.ls.join(''), shuffled: shuffle(e.ls),
    tip: '「' + e.t + '」写的是——' + e.say
  };
}

function nextQ() {
  G.hintUsed = false;
  G.fillGot = null;
  var q;
  if (setMode === 'fill') q = makeFill();
  else if (setMode === 'order') q = makeOrder();
  else q = makeLink();
  // 同一局尽量不重复同一首
  var tries = 0;
  while (G.done[q.e.key] && tries++ < 12) {
    q = setMode === 'fill' ? makeFill() : (setMode === 'order' ? makeOrder() : makeLink());
  }
  G.q = q;
  G.orderState = q.mode === 'order' ? { picked: [], left: q.shuffled.slice() } : null;
  renderQ();
}

/* ---------------- 渲染题目 ---------------- */
function renderQ() {
  var q = G.q;
  $('qPoem').textContent = q.e.t + ' · ' + q.e.au + '（' + q.e.g + '年级' + q.e.tm + '）';
  $('qLabel').textContent = q.stemLabel;
  $('qStem').textContent = q.mode === 'order' ? '提示：这是整首诗，按背的顺序点亮它们' : q.stem;
  var box = $('opts');
  box.className = 'opts' + (q.mode === 'fill' ? ' char' : '');
  box.innerHTML = '';
  $('qTip').innerHTML = '';
  if (q.mode === 'order') { renderOrder(); return; }

  for (var i = 0; i < q.opts.length; i++) {
    var b = document.createElement('button');
    b.className = 'op' + (q.mode === 'fill' ? ' op-char' : '');
    b.textContent = q.opts[i];
    b.setAttribute('data-i', i);
    (function (val, el) {
      el.addEventListener('click', function () { answer(val, el); });
    })(q.opts[i], b);
    box.appendChild(b);
  }
}

function renderOrder() {
  var st = G.orderState, box = $('opts');
  box.innerHTML = '';
  // 已排好的
  var doneRow = document.createElement('div');
  doneRow.className = 'od-done';
  if (!st.picked.length) {
    doneRow.innerHTML = '<span class="od-hint">👇 先点你觉得是第一句的那行</span>';
  } else {
    for (var i = 0; i < st.picked.length; i++) {
      var d = document.createElement('span');
      d.className = 'od-chip'; d.textContent = st.picked[i];
      doneRow.appendChild(d);
    }
  }
  box.appendChild(doneRow);

  var leftRow = document.createElement('div');
  leftRow.className = 'od-left';
  for (var k = 0; k < st.left.length; k++) {
    var b = document.createElement('button');
    b.className = 'op od-btn'; b.textContent = st.left[k];
    (function (val, el, idx) {
      el.addEventListener('click', function () { orderPick(val, el, idx); });
    })(st.left[k], b, k);
    leftRow.appendChild(b);
  }
  box.appendChild(leftRow);

  var tool = document.createElement('div');
  tool.className = 'od-tool';
  tool.innerHTML = '<button class="btn btn-sm od-undo" id="odUndo"' + (st.picked.length ? '' : ' disabled')
    + '>↩️ 撤掉最后一个</button>';
  box.appendChild(tool);
  var u = $('odUndo');
  if (u) u.addEventListener('click', function () {
    if (!st.picked.length) return;
    var v = st.picked.pop();
    st.left.push(v);
    SV.play('tap'); renderOrder();
  });
}

function orderPick(val, el, idx) {
  var st = G.orderState, q = G.q;
  var want = q.e.ls[st.picked.length];
  st.left.splice(idx, 1);
  if (val === want) {
    st.picked.push(val);
    SV.play('great', st.picked.length);
    if (st.picked.length === q.e.ls.length) { settle(true, 'order'); return; }
    renderOrder();
  } else {
    st.left.push(val);
    settle(false, 'order', want);
  }
}

/* ---------------- 判定 ---------------- */
function answer(val, el) {
  if (!G || !G.alive || !G.q) return;
  var q = G.q, ok;
  if (q.mode === 'fill') {
    // 填诗眼：按顺序点对缺字
    if (!G.fillGot) G.fillGot = [];
    var need = q.answers[G.fillGot.length];
    ok = (val === need);
    if (ok) {
      G.fillGot.push(val);
      el.classList.add('right');
      el.disabled = true;
      if (G.fillGot.length === q.answers.length) { settle(true, 'fill'); return; }
      $('qStem').textContent = fillProgress();
      SV.play('great', G.combo);
      return;
    }
  } else {
    ok = (val === q.answer);
  }
  if (ok) settle(true, q.mode);
  else { el.classList.add('wrong'); setTimeout(function () { el.classList.remove('wrong'); }, 400); settle(false, q.mode); }
}
function fillProgress() {
  /* 把已经填对的字放回原句，剩下的继续空着 */
  var q = G.q, s = q.line, out = '', g = 0, hi = 0;
  for (var k = 0; k < q.stem.length; k++) {
    if (q.stem.charAt(k) === '＿') {
      out += (G.fillGot && G.fillGot[hi]) ? G.fillGot[hi] : '＿';
      hi++;
    } else out += s.charAt(k);
  }
  return out;
}

function settle(ok, kind, want) {
  var q = G.q;
  G.done[q.e.key] = ok ? 1 : (G.done[q.e.key] || 0);
  G.log.push({ e: q.e, mode: q.mode, ok: ok, help: G.hintUsed });

  if (ok) {
    var got = (q.mode === 'order' ? 4 : 3) + Math.min(G.combo, 4);
    if (G.hintUsed) got = 1;
    G.pot += got; G.right++; G.combo++;
    if (G.combo > G.bestCombo) G.bestCombo = G.combo;
    if (G.combo > S.bestStreak) { S.bestStreak = G.combo; }
    G.focus = Math.min(100, G.focus + 6);
    SV.play('great', G.combo);
    note('✔ 对了！+' + got + ' 星。' + fullOf(q.e), 'good');
    if (q.mode === 'order') { SV.markRecited(q.e.key); }
    if (G.combo % 5 === 0) SV.say(pick(['不错呀，已经连对 ' + G.combo + ' 题！', '越背越顺，继续！', '这首你记住啦。']));
    G.used++;
    afterQ();
  } else {
    G.wrong++; G.combo = 0;
    G.focus = Math.max(0, G.focus - 8);
    SV.play('bad');
    var correct = want || q.answer;
    var head = q.mode === 'fill' && !want
      ? '✖ 缺的字是「' + esc(q.answers.join('')) + '」。'
      : '✖ 这一句是「' + esc(correct) + '」。';
    note(head + fullOf(q.e), 'bad');
    G.used++;
    setTimeout(afterQ, 1900);
  }
  renderMeters();
}
function fullOf(e) {
  return '<br />整首：<b>' + esc(e.ls.join(' ')) + '</b><br />大意：' + esc(e.say);
}

function afterQ() {
  G.fillGot = null;
  G.q = null;
  renderMeters();
  if (G.used >= G.need) { endRound('goal'); return; }
  if (G.log.length > 0 && G.right >= G.need) { endRound('goal'); return; }
  setTimeout(nextQ, 900);
}

/* ---------------- 求助 ---------------- */
function useListen() {
  if (!G || !G.alive || !G.q) return;
  SV.play('hint');
  var q = G.q;
  SV.say(q.e.t + '。' + q.e.ls.join(''));
  note('🔊 念给你听了一遍。背诗先读顺，读顺了就容易记住。', 'info');
}
function useHint() {
  if (!G || !G.alive || !G.q) return;
  G.hintUsed = true; G.helps++;
  G.pot = Math.max(0, G.pot - 1);
  G.focus = Math.max(0, G.focus - 6);
  SV.play('hint');
  var q = G.q;
  if (q.mode === 'order') {
    $('qStem').textContent = '第一句的开头是「' + q.e.ls[0].charAt(0) + '」，最后一句收尾是「'
      + q.e.ls[q.e.n - 1].slice(-2) + '」。';
  } else if (q.mode === 'fill') {
    /* 只露第一个缺的字，剩下的自己想 */
    $('qTip').innerHTML = '💡 第一个空填「<b>' + esc(q.answers[0]) + '</b>」。' + esc(q.tip);
  } else {
    // 去掉一个明显不对的选项
    var ops = $('opts').querySelectorAll('.op');
    var killed = 0;
    for (var i = 0; i < ops.length && killed < 2; i++) {
      if (ops[i].textContent !== q.answer && !ops[i].classList.contains('dim')) {
        ops[i].classList.add('dim'); ops[i].disabled = true; killed++;
      }
    }
    $('qTip').innerHTML = '💡 已经帮你去掉两个不对的。' + esc(q.tip);
  }
  note('🔍 用了一次线索，这题的星会少一点，但想起来也算进步。', 'info');
  renderMeters();
}
function useMean() {
  if (!G || !G.alive || !G.q) return;
  var q = G.q;
  G.hintUsed = true; G.helps++;
  G.focus = Math.max(0, G.focus - 10);
  SV.markRead(q.e.key); SV.save();
  SV.play('hint');
  openDlg('📖 先弄懂再背', q.e.t + ' · ' + q.e.au,
    '<div class="poem-box">' + poemHTML(q.e, false) + '</div>'
    + '<div class="blk mean"><h5>💬 这首诗在说什么</h5><p>' + esc(q.e.say) + '</p></div>'
    + '<div class="dlg-btns"><button class="btn btn-blue" id="pmSay">🔊 读给我听</button>'
    + '<button class="btn btn-brand" id="pmOk">看好了，回去背</button></div>', true);
  var s = $('pmSay');
  if (s) s.addEventListener('click', function () { SV.say(q.e.t + '。' + q.e.ls.join('')); });
  var o = $('pmOk');
  if (o) o.addEventListener('click', function () { closeDlg(); resumeTimer(); $('qTip').innerHTML = '💡 ' + esc(q.tip); });
}

/* ---------------- 面板 ---------------- */
function note(html, cls) {
  var el = $('helpNote');
  el.className = 'help-note' + (cls ? ' ' + cls : '');
  el.innerHTML = html || '';
}
function renderMeters() {
  $('valTime').textContent = G.timed ? fmt(G.remain) : fmt(LIMIT - G.remain);
  $('mTime').className = (G.timed && G.remain <= 20) ? 'warn' : '';
  $('valProg').textContent = G.used + '/' + G.need;
  $('valRight').textContent = G.right;
  $('valHelp').textContent = G.helps;
  $('face').textContent = G.helps === 0 ? '🦸' : (G.focus > 55 ? '🤓' : (G.focus > 25 ? '🙂' : '😅'));
  var pct = Math.min(100, Math.round(G.used / G.need * 100));
  $('progBar').style.width = pct + '%';
  $('focusFill').style.width = Math.max(0, Math.min(100, G.focus)) + '%';
  $('comboTag').innerHTML = G.combo >= 2 ? '🔥 连对 ' + G.combo : '';
  $('statusName').textContent = G.combo >= 5 ? '背顺啦！' : '背诗进行中';
  $('statusSub').textContent = '星星 +' + G.pot + '　最长连对 ' + G.bestCombo
    + (G.wrong ? '　点错 ' + G.wrong + ' 次（不扣分）' : '　一次都没点错');
  $('valCoins').textContent = S.coins;
  $('valRead').textContent = SV.recitedCount();
}

/* ---------------- 开局 / 计时 ---------------- */
function startRound() {
  stopTimer();
  G = newRound();
  show('scPlay');
  G.alive = true;
  SV.play('start');
  renderMeters();
  note('🎯 目标 ' + G.need + ' 题。先读题，再挑答案；想不起来就点下面的求助。', 'info');
  nextQ();
  SV.say('开始背诗啦');
  G.timer = setInterval(onTick, 1000);
}
function onTick() {
  if (!G || !G.alive) return;
  if (G.timed) {
    G.remain--;
    if (G.remain <= 5 && G.remain > 0) SV.play('tick');
    if (G.remain <= 0) { G.remain = 0; renderMeters(); endRound('time'); return; }
  } else G.remain++;
  renderMeters();
}
function stopTimer() { if (G && G.timer) { clearInterval(G.timer); G.timer = null; } if (G) G.alive = false; }
function pauseTimer() { if (G && G.timer) { clearInterval(G.timer); G.timer = null; } }
function resumeTimer() {
  if (!G || !G.alive || G.timer) return;
  G.timer = setInterval(onTick, 1000);
}

/* ---------------- 结算 + 复盘 ---------------- */
function endRound(why) {
  stopTimer(); SV.stopSay();
  var done = G.used >= G.need;
  var rate = G.used ? Math.round(G.right / G.used * 100) : 0;
  var bonus = (done ? 6 : 0) + Math.min(G.right, 12) + (G.helps === 0 && G.right >= 5 ? 5 : 0);
  var earned = G.pot + bonus;

  S.coins += earned;
  S.games++;
  S.totalRight += G.right;
  if (G.right > S.bestScore) S.bestScore = G.right;
  SV.save();

  var title, line;
  if (done && rate >= 90) { title = '🏆 小诗仙！'; line = '答对 ' + G.right + '/' + G.used + ' 题，正确率 ' + rate + '%，几乎全对。'; }
  else if (done) { title = '🎖️ 目标达成！'; line = '答对 ' + G.right + ' 题，正确率 ' + rate + '%。'; }
  else if (why === 'manual') { title = '🏁 先收工啦'; line = '这一局答对 ' + G.right + ' 题，下次把目标做完更棒。'; }
  else { title = '⏱️ 时间到'; line = '这一局答对 ' + G.right + ' 题，还差一点就达标，下次一定行。'; }

  SV.play('win'); rain(done ? 70 : 34);
  SV.say(title.replace(/[^\u4e00-\u9fff0-9 ]/g, '') + '，一共答对' + G.right + '题。');
  openDlg(title, line + '<br />本局得 <b>' + earned + '</b> 星（答题 ' + G.pot + ' + 奖励 ' + bonus
    + '）。下面点任意一首，就能看全文和大意 👇', reviewHTML() + btnsHTML(), true);
  bindReviewBtns();
  bindReview();
  syncHome();
}
function btnsHTML() {
  return '<div class="dlg-btns">'
    + '<button class="btn btn-green" id="rvAgain">🔄 再来一局</button>'
    + '<button class="btn" id="rvRead">📖 去读诗</button>'
    + '<button class="btn" id="rvHome">🏠 首页</button></div>';
}
function bindReviewBtns() {
  var a = $('rvAgain'), b = $('rvRead'), c = $('rvHome');
  if (a) a.addEventListener('click', function () { closeDlg(); startRound(); });
  if (b) b.addEventListener('click', function () { closeDlg(); toHome(); toRead(); });
  if (c) c.addEventListener('click', function () { closeDlg(); toHome(); });
}
function reviewHTML() {
  if (!G || !G.log.length) return '<p class="dlg-sub">这一局还没答题呢，回去再试几题。</p>';
  var h = '<div class="rv-sum">'
    + '<span>✅ 答对 <b>' + G.right + '</b> 题</span>'
    + '<span>🔥 最长连对 <b>' + G.bestCombo + '</b></span>'
    + '<span>💡 求助 <b>' + G.helps + '</b> 次</span>'
    + '<span>📖 点诗名看全文</span></div>';
  // 按诗去重
  var seen = {}, list = [];
  for (var i = 0; i < G.log.length; i++) {
    var k = G.log[i].e.key;
    if (seen[k] === undefined) { seen[k] = i; list.push(G.log[i]); }
    else if (G.log[i].ok) list[seen[k]].ok = true;
  }
  h += '<div class="rv-grid">';
  for (var j = 0; j < list.length; j++) {
    var it = list[j], e = it.e;
    h += '<button class="rv-item" data-key="' + esc(e.key) + '">'
      + '<span class="r-n">' + (j + 1) + '</span>'
      + '<span class="r-w">' + esc(e.t) + '</span>'
      + '<span class="r-p">' + esc(e.au) + ' · ' + e.g + '年级' + e.tm + '</span>'
      + '<span class="r-f">' + (it.ok ? '答对了' : '再练练') + (S.recited[e.key] ? ' · 会背' : '') + '</span></button>';
  }
  return h + '</div>';
}
function bindReview() {
  var items = document.querySelectorAll('#dialog .rv-item');
  for (var i = 0; i < items.length; i++) {
    (function (el) {
      el.addEventListener('click', function () {
        SV.play('tap');
        var e = findByKey(el.getAttribute('data-key'));
        if (e) openPoem(e);
      });
    })(items[i]);
  }
}
function findByKey(k) {
  for (var i = 0; i < D.LIB.length; i++) if (D.LIB[i].key === k) return D.LIB[i];
  return null;
}

/* ---------------- 看诗全文弹层 ---------------- */
function poemHTML(e, withSay) {
  var h = '<div class="dw"><span class="dw-word">' + esc(e.t) + '</span>'
    + '<span class="dw-py">' + esc(e.au) + '</span>'
    + '<span class="dw-tag">' + e.g + ' 年级 ' + e.tm + ' 册</span></div>';
  h += '<div class="pverses">';
  for (var i = 0; i < e.ls.length; i++) {
    h += '<div class="pver' + (i % 2 === 1 ? ' b' : '') + '">' + esc(e.ls[i]) + '</div>';
  }
  h += '</div>';
  if (withSay !== false) h += '<div class="blk mean"><h5>💬 这首诗在说什么</h5><p>' + esc(e.say) + '</p></div>';
  return h;
}
function openPoem(e) {
  var isNew = SV.markRead(e.key);
  if (isNew) { S.coins += 2; SV.save(); SV.play('coin'); }
  var can = e.n >= 3;
  openDlg('📜 读一首诗', isNew ? '第一次读它，奖励 2 星 🪙' : '再读一遍，记更牢',
    '<div class="poem-box">' + poemHTML(e, true) + '</div>'
    + '<div class="dlg-btns">'
    + '<button class="btn btn-blue" id="pmSay">🔊 读给我听</button>'
    + '<button class="btn btn-green" id="pmRecite">🧠 我背下来了</button>'
    + '<button class="btn btn-brand" id="pmClose">关闭</button></div>', false);
  SV.say(e.t + '。' + e.au.replace(/^[^·]*·/, '') + '。' + e.ls.join(''));
  var s = $('pmSay'); if (s) s.addEventListener('click', function () { SV.say(e.t + '。' + e.ls.join('')); });
  var r = $('pmRecite');
  if (r) r.addEventListener('click', function () {
    var first = SV.markRecited(e.key);
    if (first) { S.coins += 3; SV.save(); SV.play('medal'); rain(40); }
    this.textContent = first ? '🎖️ 已记入会背清单 +3 星' : '✔ 已经会背啦';
    this.disabled = true;
    syncHome(); renderReadList();
  });
  var c = $('pmClose'); if (c) c.addEventListener('click', function () { closeDlg(); resumeTimer(); });
}

/* ---------------- 读诗屏（按年级浏览） ---------------- */
var readGrade = 0;
function toRead() { show('scRead'); renderReadList(); }
function renderReadList() {
  var box = $('readList');
  if (!box) return;
  var bar = $('readTabs');
  if (bar && !bar.childNodes.length) {
    var opts = [{ v: 0, t: '全部' }].concat([1, 2, 3, 4, 5, 6].map(function (g) { return { v: g, t: g + ' 年级' }; }));
    for (var i = 0; i < opts.length; i++) {
      (function (o) {
        var b = document.createElement('button');
        b.className = 'lb' + (o.v === readGrade ? ' on' : '');
        b.textContent = o.t;
        b.addEventListener('click', function () {
          SV.play('tap');
          var kids = bar.querySelectorAll('.lb');
          for (var k = 0; k < kids.length; k++) kids[k].classList.remove('on');
          b.classList.add('on');
          readGrade = o.v; renderReadList();
        });
        bar.appendChild(b);
      })(opts[i]);
    }
  }
  var list = readGrade === 0 ? D.LIB : D.pick({ g: readGrade });
  var h = '';
  for (var j = 0; j < list.length; j++) {
    var e = list[j];
    h += '<button class="rw-item' + (S.recited[e.key] ? ' done' : '') + '" data-key="' + esc(e.key) + '">'
      + '<span class="rw-w">' + esc(e.t) + '</span>'
      + '<span class="rw-p">' + esc(e.au) + ' · ' + e.g + '年级' + e.tm + '</span>'
      + '<span class="rw-m">' + esc(e.ls[0]) + '</span>'
      + '<span class="rw-f">' + (S.recited[e.key] ? '🎖️ 已会背' : '点开设读') + '</span></button>';
  }
  box.innerHTML = h;
  $('readStat').innerHTML = '课本里共 <b>' + D.size() + '</b> 首，你已会背 <b>' + SV.recitedCount() + '</b> 首。';
  var its = box.querySelectorAll('.rw-item');
  for (var k = 0; k < its.length; k++) {
    (function (el) {
      el.addEventListener('click', function () {
        SV.play('tap');
        var e = findByKey(el.getAttribute('data-key'));
        if (e) openPoem(e);
      });
    })(its[k]);
  }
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
  if (x) x.addEventListener('click', function () { closeDlg(); if (G && G.alive) resumeTimer(); });
  d.scrollTop = 0;
}
function closeDlg() { $('overlay').classList.remove('on'); $('dialog').innerHTML = ''; SV.stopSay(); }

function showRules() {
  openDlg('📜 背诗小达人规则', '一分钟看会', '<ol class="rules">'
    + '<li>古诗都是<b>人教版（统编版）语文 1~6 年级</b>课本里的，先选年级再选玩法。</li>'
    + '<li><b>接下一句</b>：给上一句，从四张卡里挑出下一句。</li>'
    + '<li><b>填诗眼</b>：句子里的字被挖掉了，按顺序把缺的字补回去。</li>'
    + '<li><b>排句子</b>：一首诗的句子打乱了，按背的顺序挨个点，全对就记入「🎖️ 已会背」。</li>'
    + '<li>点错<b>不扣分</b>，只断连对，会立刻把正确的整首念给你听。</li>'
    + '<li>想不起来：先「🔊 听一遍」→「💡 给个线索」→ 最后「📖 看它说什么」。用得越少越棒。</li>'
    + '</ol><div class="blk story"><h5>🌟 小提醒</h5><p>背诗的顺序是：先读顺 → 弄懂大意 → 再背。'
    + '点开「📖 看它说什么」先明白这首诗在讲什么，比硬记快得多。</p></div>', true);
}

function toHome() { stopTimer(); show('scHome'); syncHome(); }

/* ---------------- 彩带 ---------------- */
function rain(n) {
  var box = $('rain');
  box.innerHTML = ''; box.classList.add('on');
  var cols = ['#ff5d73', '#3b82f6', '#22c07a', '#ffb703', '#8b5cf6', '#06b6a4'];
  var emo = ['🎉', '⭐', '📜', '🏅', '🌸'];
  for (var i = 0; i < n; i++) {
    var s = document.createElement('i');
    s.style.left = (Math.random() * 100) + '%';
    s.style.background = cols[i % cols.length];
    s.style.animationDuration = (1.6 + Math.random() * 1.7) + 's';
    s.style.animationDelay = (Math.random() * 0.7) + 's';
    s.style.transform = 'rotate(' + (Math.random() * 360) + 'deg)';
    if (i % 4 === 0) { s.textContent = pick(emo); s.style.fontSize = '20px'; s.style.background = 'transparent'; }
    box.appendChild(s);
  }
  setTimeout(function () { box.classList.remove('on'); box.innerHTML = ''; }, 3600);
}

/* ---------------- 绑定 ---------------- */
function bind(id, fn) { var el = $(id); if (el) el.addEventListener('click', fn); }

buildOpts('rowGrade', GCHOICE, setGrade, function (v) { setGrade = v; syncSetTip(); });
buildOpts('rowMode', MODES, setMode, function (v) { setMode = v; syncSetTip(); });
buildOpts('rowGoal', GOALS, setGoal, function (v) { setGoal = v; syncSetTip(); });
syncSetTip();
syncHome();

bind('btnStart', function () { SV.play('tap'); startRound(); });
bind('btnRead', function () { SV.play('tap'); toRead(); });
bind('readBack', function () { SV.play('tap'); toHome(); });
bind('btnHome', function () { SV.play('tap'); toHome(); });
bind('btnLobby', function () { window.location.href = '../index.html'; });
bind('btnSound', function () {
  S.sound = !S.sound; SV.save();
  var b = $('btnSound'); b.textContent = S.sound ? '🔊' : '🔇';
  b.classList.toggle('off', !S.sound);
  if (S.sound) SV.play('tap'); else SV.stopSay();
});
if (!S.sound) { $('btnSound').textContent = '🔇'; $('btnSound').classList.add('off'); }

bind('btnListen', useListen);
bind('btnHint', useHint);
bind('btnMean', useMean);
bind('btnRules', showRules);
bind('btnNow', function () { if (G && G.q) openPoem(G.q.e); });
bind('btnTimer', function () {
  if (!G) { S.timed = !(S.timed !== false); SV.save(); syncTimerBtn(); return; }
  S.timed = !(S.timed !== false); SV.save(); syncTimerBtn();
  G.timed = S.timed; G.remain = S.timed ? LIMIT : 0; renderMeters();
});
function syncTimerBtn() {
  var b = $('btnTimer');
  if (b) b.textContent = (S.timed !== false) ? '⏳ 限时中' : '🐢 慢慢背';
}
syncTimerBtn();
bind('btnStop', function () {
  if (!G || !G.alive) { toHome(); return; }
  openDlg('🏁 现在就收工？', '已答 ' + G.used + ' 题，答对 ' + G.right + ' 题',
    '<div class="dlg-btns"><button class="btn btn-brand" id="okStop">收工看复盘</button>'
    + '<button class="btn btn-green" id="noStop">再背一会儿</button></div>', false);
  bind('okStop', function () { closeDlg(); endRound('manual'); });
  bind('noStop', function () { closeDlg(); resumeTimer(); });
});
bind('btnBack', function () { SV.play('tap'); toHome(); });

$('overlay').addEventListener('click', function (ev) {
  if (ev.target === this) { closeDlg(); if (G && G.alive) resumeTimer(); }
});
document.addEventListener('keydown', function (ev) {
  if (ev.key === 'Escape') { closeDlg(); if (G && G.alive) resumeTimer(); }
});
/* 首次任何点击里解锁 WebAudio */
function unlockAudio() {
  SV.actx(); SV.voiceInit();
  document.removeEventListener('pointerdown', unlockAudio, true);
  document.removeEventListener('touchstart', unlockAudio, true);
}
document.addEventListener('pointerdown', unlockAudio, true);
document.addEventListener('touchstart', unlockAudio, true);

window.GSUI = { startRound: startRound, endRound: endRound, openPoem: openPoem, getG: function () { return G; } };
})();
