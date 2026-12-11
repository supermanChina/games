/* =========================================================
   4) 界面与交互
   ========================================================= */
(function () {
'use strict';
var D = window.MZDATA, SV = window.MZS, S = SV.S, E = window.MZE;
var $ = function (id) { return document.getElementById(id); };

/* ---------------- 全局运行状态 ---------------- */
var G = null;
var round = 0;          // 令牌：切关/关弹窗后让残留定时器失效
var cellEls = [];       // 复用：每格一个元素
var manEl = null;

function newGame(opt) {
  opt = opt || {};
  var theme = D.themeOf(opt.theme || S.theme);
  var size = D.sizeOf(opt.size || S.size);
  var seed = opt.seed || ('r' + Date.now() + Math.floor(Math.random() * 1e6));
  var m = E.genMaze(size.cols, size.rows, seed, size.braid);
  var rr = E.rand(seed + '#gems');
  var gems = E.placeGems(m, rr, size.gems, []);
  var sol = E.solve(m, m.start, m.exit);
  if (!sol.found) return newGame({ theme: opt.theme, size: opt.size, seed: seed + 'x', daily: opt.daily });
  return {
    maze: m, theme: theme, size: size, seed: seed, daily: !!opt.daily,
    pos: m.start, steps: 0, undoCnt: 0, helps: 0, goodRun: 0,
    gems: gems, got: {},            // got[idx]=1
    seen: (function () { var s = {}; s[m.start] = 1; return s; })(),
    /* 开局算一次距离图与参考路线，后面都是查表 */
    exitD: E.distMap(m, m.exit),
    par: E.routePar(m, gems),
    hist: [], best: sol.dist, startAt: new Date().getTime(),
    lock: false, ended: false, arrowAt: null, lit: null
  };
}

/* ---------------- 场景配色：写进 CSS 变量 ---------------- */
function applyTheme(th) {
  var r = document.documentElement.style;
  r.setProperty('--wall', th.wall);
  r.setProperty('--wall2', th.wall2);
  r.setProperty('--floorc', th.floor);
  r.setProperty('--edgec', th.edge);
  r.setProperty('--sky', th.sky);
  document.body.style.background = th.sky;
}

/* ---------------- 棋盘 ---------------- */
function buildBoard() {
  var m = G.maze, board = $('board'), i;
  round++;
  cellEls = [];
  board.innerHTML = '';
  board.style.gridTemplateColumns = repeat(m.cols);
  for (i = 0; i < m.cols * m.rows; i++) {
    var c = document.createElement('div');
    c.className = 'cell';
    c.setAttribute('data-i', i);
    var w = m.walls[i];
    if (w.n) c.classList.add('wn');
    if (w.e) c.classList.add('we');
    if (w.s) c.classList.add('ws');
    if (w.w) c.classList.add('ww');
    board.appendChild(c);
    cellEls.push(c);
  }
  /* 起点、出口 */
  addSprite(cellEls[m.start], 'startm', th0().start);
  addSprite(cellEls[m.exit], 'exit', G.theme.exit);
  /* 宝贝 */
  for (i = 0; i < G.gems.length; i++) {
    addSprite(cellEls[G.gems[i]], 'gem', G.theme.gem).setAttribute('data-gem', i);
  }
  /* 小人 */
  manEl = addSprite(cellEls[m.start], 'man', heroIco());
  sizeWalls();
  paint();
}
function th0() { return G.theme; }
function repeat(n) { var s = '', i; for (i = 0; i < n; i++) s += (i ? ' ' : '') + '1fr'; return s; }
function addSprite(cell, cls, txt) {
  var el = document.createElement('span');
  el.className = cls; el.textContent = txt;
  cell.appendChild(el);
  return el;
}
/* 墙粗细跟着格子实际大小走，小屏不会糊成一团 */
function sizeWalls() {
  var board = $('board');
  var cw = board.clientWidth / G.maze.cols;
  if (!cw) return;
  var wt = Math.max(2.6, Math.min(6, cw * 0.12));
  board.style.setProperty('--wt', wt.toFixed(1) + 'px');
}
function heroIco() {
  var h = D.heroMap()[S.hero]; return h ? h.ico : '🧒';
}

/* 每帧刷新：足迹 / 高亮 / 小人位置 / 数值 */
function paint() {
  var m = G.maze, i, show = $('ckTrail') && $('ckTrail').checked;
  for (i = 0; i < cellEls.length; i++) {
    var c = cellEls[i];
    var tr = show && G.seen[i] && i !== m.start;
    toggle(c, 'trail', !!tr);
    toggle(c, 'lit', !!(G.lit && G.lit[i]));
  }
  /* 小人只搬家、不重建：重建会丢掉刚触发的走路动画 */
  if (manEl) {
    var host = cellEls[G.pos];
    if (manEl.parentNode !== host) host.appendChild(manEl);
    if (manEl.textContent !== heroIco()) manEl.textContent = heroIco();
  }
  syncStatus();
}
function toggle(el, cls, on) {
  if (on) { if (!hasClass(el, cls)) el.className += ' ' + cls; }
  else if (hasClass(el, cls)) el.className = el.className.replace(new RegExp('(?:^|\\s)' + cls + '(?!\\S)', 'g'), '');
}
function hasClass(el, c) { return (' ' + el.className + ' ').indexOf(' ' + c + ' ') >= 0; }

/* ---------------- 状态栏 ---------------- */
function syncStatus() {
  var m = G.maze, got = 0, i;
  for (i = 0; i < G.gems.length; i++) if (G.got[G.gems[i]]) got++;
  $('valStep').textContent = G.steps;
  $('valSeen').textContent = countKeys(G.seen);
  $('valHelp').textContent = G.helps;
  $('progLabel').textContent = '宝贝 ' + got + ' / ' + G.gems.length
    + (allGems() ? ' · 出口已开门！' : ' · 捡齐才能开门');
  var total = G.gems.length + 1;
  $('progBar').style.width = Math.round((got + (G.ended ? 1 : 0)) / total * 100) + '%';
  var dots = $('gemDots'); dots.innerHTML = '';
  for (i = 0; i < G.gems.length; i++) {
    var d = document.createElement('i');
    if (G.got[G.gems[i]]) { d.className = 'on'; d.textContent = '✔'; }
    dots.appendChild(d);
  }
  var cap = SV.energyCap();
  $('focusFill').style.width = Math.max(0, Math.min(100, Math.round((S.energy || 0) / cap * 100))) + '%';
  $('phName').textContent = (G.daily ? '🗓️ 每日一迷 · ' + G.theme.name + ' · ' : G.theme.name + ' · ') + G.size.name;
  var best = S.best[G.theme.id + '#' + G.size.id];
  $('phBest').textContent = best ? best : ('约' + (G.par > 0 ? G.par : G.best));
  $('face').textContent = G.ended ? '🥳' : (G.helps ? '🙂' : '😄');
}
function countKeys(o) { var n = 0, k; for (k in o) if (o.hasOwnProperty(k)) n++; return n; }

/* ---------------- 走一步 ---------------- */
function doMove(dir) {
  if (!G || G.lock || G.ended) return;
  var to = E.stepTo(G.maze, G.pos, dir);
  if (to < 0) {                                  // 撞墙
    SV.play('bump');
    pop(manEl, 'bump');
    if (Math.random() < 0.4) sayRandom(['这面是墙，换个方向试试。', '走不通，看看另外几个方向。']);
    return;
  }
  clearArrow();
  var gemHit = -1, i;
  for (i = 0; i < G.gems.length; i++) {
    if (G.gems[i] === to && !G.got[to]) { gemHit = i; break; }
  }
  G.hist.push({ from: G.pos, to: to, gem: gemHit });
  if (G.hist.length > D.MAX_UNDO) G.hist.shift();
  G.pos = to;
  G.steps++;
  G.seen[to] = 1;
  G.undoCnt = 0;

  /* 自己走对了就回一点能量，鼓励少求助 */
  G.goodRun++;
  if (G.goodRun >= D.GOOD_RUN) {
    G.goodRun = 0;
    if (S.energy < SV.energyCap()) {
      SV.addEnergy(D.SELF_GAIN);
      SV.play('coin');
      flash('🎖️ 自己走对了一串，能量 +' + D.SELF_GAIN);
    }
  }

  SV.play('step');
  pop(manEl, 'walk');

  if (gemHit >= 0) {
    G.got[to] = 1;
    S.gemsGot = (S.gemsGot || 0) + 1;
    SV.play('gem', gotCount(G));
    var gemEl = cellEls[to].querySelector('.gem');
    if (gemEl) { gemEl.className = 'gem got'; }
    SV.addEnergy(3);
    if (allGems()) { SV.save(); openExit(); paint(); return; }
    sayRandom(D.CHAT.gem);
    SV.save();
  }
  if (to === G.maze.exit) {
    /* 宝贝没捡齐时出口是锁着的：踩上去不判输也不过关，只提醒还差几个。
       （不能直接"禁止进入出口格"——万一某颗宝贝在出口后面的死角里就永远拿不到了） */
    if (!allGems()) { lockKnock(); paint(); return; }
    win();
    return;
  }

  /* 死胡同提醒：走进去了就说一句 */
  if (E.openSides(G.maze, to) === 1 && to !== G.maze.exit) {
    SV.play('dead');
    sayRandom(D.CHAT.dead);
  } else if (!hasGemsLeft() && exitDist() <= 5) {
    if (Math.random() < 0.5) sayRandom(D.CHAT.near);
  }
  paint();
}
function exitDist() { return G.exitD ? G.exitD[G.pos] : 999; }
function allGems() { return gotCount(G) === G.gems.length; }
/* 敲锁着的出口 */
var lockKnocks = 0;
function lockKnock() {
  SV.play('bump');
  pop(manEl, 'bump');
  lockKnocks++;
  var left = G.gems.length - gotCount(G);
  if (lockKnocks === 1 || lockKnocks % 3 === 0) {
    var t = '出口锁着呢，还差 ' + left + ' 个宝贝 —— 退回去把剩下的找齐再来。';
    flash(t); SV.say(t);
    $('helpNote').textContent = '把宝贝都捡到手，出口的锁就会开。';
  } else {
    flash('还差 ' + left + ' 个宝贝，出口还没开');
  }
}
/* 最后一个宝贝到手 → 出口开门 */
function openExit() {
  var ex = cellEls[G.maze.exit].querySelector('.exit');
  if (ex) { ex.className = 'exit'; pop(ex, 'open'); }
  SV.play('exit');
  sayRandom(D.CHAT.gemAll);
  $('helpNote').textContent = '宝贝齐了，去' + G.theme.exitName + '吧。';
}
function gotCount(g) { var n = 0, i; for (i = 0; i < g.gems.length; i++) if (g.got[g.gems[i]]) n++; return n; }
function pop(el, cls) {
  if (!el) return;
  el.className = el.className.replace(new RegExp('(?:^|\\s)' + cls + '(?!\\S)', 'g'), '');
  void el.offsetWidth;                            // 强制重排，让动画能重放
  el.className += ' ' + cls;
}

/* ---------------- 退上一格 ---------------- */
function undo() {
  if (!G || G.lock || G.ended || !G.hist.length) { SV.play('bump'); return; }
  var last = G.hist.pop();
  G.pos = last.from;
  G.steps = Math.max(0, G.steps - 1);
  G.undoCnt++;
  G.goodRun = 0;
  if (last.gem >= 0) {                            // 那一步捡的宝贝退回去
    delete G.got[last.to];
    S.gemsGot = Math.max(0, (S.gemsGot || 0) - 1);
    var ge = cellEls[last.to].querySelector('.gem');
    if (ge) ge.className = 'gem';
  }
  clearArrow(); G.lit = null;
  SV.play('undo');
  paint();
}

/* ---------------- 求助：三级 ---------------- */
function thinkAloud() {
  if (!G || G.ended) return;
  SV.play('hint');
  sayRandom(D.CHAT.think);
  $('helpNote').textContent = '先看脚下这一格有几个方向能走，把走过的排除掉，剩下的那条就是新路。';
}
function helpDir() {
  if (!G || G.lock || G.ended) return;
  if (cooling('dir')) return;
  if (S.energy < D.COST_DIR) { SV.play('bump'); sayRandom(D.CHAT.lowE); return; }
  var tgt = helpTarget();
  var sol = E.solve(G.maze, G.pos, tgt);
  if (!sol.found) return;
  var dir = E.nextStep(G.maze, sol.path);
  SV.addEnergy(-D.COST_DIR);
  G.helps++; setCd('dir', D.DIR_CD);
  SV.play('hint');
  clearArrow();
  var el = document.createElement('span');
  el.className = 'arrow';
  el.textContent = { n: '▲', e: '▶', s: '▼', w: '◀' }[dir];
  cellEls[G.pos].appendChild(el);
  G.arrowAt = el;
  sayRandom(D.CHAT.dir);
  $('helpNote').textContent = hasGemsLeft()
    ? '箭头指的是去拿最近一个宝贝要先走的方向。'
    : '箭头指的是去出口先走的一步，跟着它走看看。';
  syncStatus(); SV.save();
}
/* 求助该指哪儿：宝贝没捡齐时先去宝贝，齐了才指出口
   （否则出口还锁着就指过去，会把小朋友带坑里） */
function hasGemsLeft() { return gotCount(G) < G.gems.length; }
function helpTarget() {
  if (!hasGemsLeft()) return G.maze.exit;
  var dm = E.distMap(G.maze, G.pos), best = -1, bi = -1, i;
  for (i = 0; i < G.gems.length; i++) {
    var g = G.gems[i];
    if (G.got[g]) continue;
    if (dm[g] >= 0 && (best < 0 || dm[g] < best)) { best = dm[g]; bi = g; }
  }
  return bi >= 0 ? bi : G.maze.exit;
}
function clearArrow() {
  if (G && G.arrowAt && G.arrowAt.parentNode) G.arrowAt.parentNode.removeChild(G.arrowAt);
  if (G) G.arrowAt = null;
}
/* 照亮：从当前位置沿最短路往前点亮若干格 */
function helpView() {
  if (!G || G.lock || G.ended) return;
  if (cooling('view')) return;
  if (S.energy < D.COST_VIEW) { SV.play('bump'); sayRandom(D.CHAT.lowE); return; }
  var tgt = helpTarget();
  var sol = E.solve(G.maze, G.pos, tgt);
  if (!sol.found) return;
  SV.addEnergy(-D.COST_VIEW);
  G.helps++; setCd('view', D.VIEW_CD);
  SV.play('view');
  clearArrow();
  var lit = {}, n = Math.min(sol.path.length - 1, 6), i;
  for (i = 1; i <= n; i++) lit[sol.path[i]] = 1;
  G.lit = lit;
  paint();
  sayRandom(D.CHAT.view);
  $('helpNote').textContent = hasGemsLeft()
    ? '亮出来的这条路通向最近的宝贝，照着走。'
    : '亮出来的这条路通向出口，照着走。';
  syncStatus(); SV.save();
  var my = round;
  setTimeout(function () { if (my === round && G) { G.lit = null; paint(); } }, 6500);
}

/* 冷却 */
var cds = { dir: 0, view: 0 };
function setCd(k, ms) {
  cds[k] = new Date().getTime() + ms;
  var el = $(k === 'dir' ? 'cdDir' : 'cdView');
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

/* ---------------- 过关 ---------------- */
function win() {
  if (!G || G.ended) return;
  G.ended = true;
  round++;                                        // 作废残留定时器
  clearArrow(); G.lit = null;
  var ex = cellEls[G.maze.exit].querySelector('.exit');
  if (ex) ex.className += ' open';
  paint();
  SV.play('exit');
  setTimeout(function () { SV.play('win'); }, 200);

  var gems = gotCount(G);
  var indep = G.helps === 0;
  /* 参考线：贪心拼出的「绕遍所有宝贝再去出口」长度，再多走 25% 以内算路线跑得好 */
  var par = G.par > 0 ? G.par : G.best;
  var tidy = G.steps <= par * 1.25;
  var secs = Math.max(1, Math.round((new Date().getTime() - G.startAt) / 1000));
  var key = G.theme.id + '#' + G.size.id;
  var oldBest = S.best[key];
  var isRec = !oldBest || G.steps < oldBest;
  if (G.daily) isRec = false;                     // 每日一迷不刷普通榜

  if (!G.daily) {
    if (isRec) S.best[key] = G.steps;
    var bt = S.bestTime[key];
    if (!bt || secs < bt) S.bestTime[key] = secs;
  }
  S.wins = (S.wins || 0) + 1;
  S.stepsWalked = (S.stepsWalked || 0) + G.steps;

  var gain = indep ? (tidy ? 9 : 7) : (G.helps <= 2 ? 4 : 2);
  SV.addEnergy(gain);

  var stars = indep ? (tidy ? 3 : 2) : (G.helps <= 2 ? 2 : 1);
  var medal = false;
  if (indep) {
    S.medals = (S.medals || 0) + 1;
    S.streak = (S.streak || 0) + 1;
    if (S.streak > (S.bestStreak || 0)) S.bestStreak = S.streak;
    medal = true;
    setTimeout(function () { SV.play('medal'); }, 520);
  } else {
    S.streak = 0;
  }
  var newDaily = false;
  if (G.daily) newDaily = SV.markDaily(G.seed, G.seed.replace('daily-', ''));

  SV.save();
  rain(stars);
  sayRandom(D.CHAT.win);
  setTimeout(function () { showWin({ stars: stars, gems: gems, tidy: tidy, par: par, indep: indep,
    secs: secs, gain: gain, medal: medal, isRec: isRec, oldBest: oldBest, newDaily: newDaily }); }, 640);
}

function showWin(r) {
  var th = G.theme;
  var rows = [['⏱️ 用时', fmt(r.secs)], ['👟 走了', G.steps + ' 步'],
    ['🧭 参考线', r.par + ' 步'], ['🧩 走过', countKeys(G.seen) + '/' + (G.maze.cols * G.maze.rows) + ' 格'],
    [th.gem + ' 宝贝', r.gems + ' / ' + G.gems.length]];
  var stat = '', i;
  for (i = 0; i < rows.length; i++) {
    stat += '<span>' + rows[i][0] + ' ' + rows[i][1] + '</span>';
  }
  var html = '<button class="dlg-x" id="dlgX">✕</button>'
    + '<h2>' + (G.daily ? '🗓️ 今日迷宫' : th.ico + ' ' + th.name) + '<span>走出来了！</span></h2>'
    + '<div class="dg-big">' + starLine(r.stars) + '</div>'
    + '<div class="dg-score"><span>⚡ 能量 +' + r.gain + '</span>'
      + (r.tidy ? '<span>🧭 路线漂亮</span>' : '')
      + (r.medal ? '<span>🎖️ 独立勋章</span>' : '')
      + (r.isRec ? '<span>🏆 新纪录</span>' : '')
      + (r.newDaily ? '<span>📅 连续 ' + S.dailyStreak + ' 天</span>' : '')
    + '</div>'
    + '<div class="dg-score" style="margin-top:8px">' + stat + '</div>';
  html += '<p>' + (r.indep
    ? pick(D.CHAT.medal)
    : '这次用了 ' + G.helps + ' 次求助，下次试着先自己多看两个路口。') + '</p>';
  if (r.indep && !r.tidy) {
    html += '<p>多走了 ' + Math.max(0, G.steps - r.par) + ' 步——试试先在心里把下一个宝贝在哪看清楚，再动脚。</p>';
  }
  if (r.isRec && r.oldBest) html += '<p>比上次最快少了 ' + (r.oldBest - G.steps) + ' 步，路线越来越会挑了。</p>';
  html += '<p style="color:var(--ink)">' + th.note + '</p>';
  html += '<div class="dg-row">'
    + '<button class="btn btn-primary" id="dlgNext">🔄 换一张图</button>'
    + '<button class="btn btn-green" id="dlgSame">🎯 再来一次</button>'
    + '<button class="btn" id="dlgHome">🏠 回首页</button>'
    + '</div>';
  openDlg(html, function () {
    $('dlgX').onclick = function () { closeDlg(); goHome(); };
    $('dlgNext').onclick = function () { closeDlg(); startGame({ theme: G.theme.id, size: G.size.id }); };
    $('dlgSame').onclick = function () { closeDlg(); startGame({ theme: G.theme.id, size: G.size.id, seed: G.seed }); };
    $('dlgHome').onclick = function () { closeDlg(); goHome(); };
  });
}
function starLine(n) { var s = '', i; for (i = 0; i < 3; i++) s += i < n ? '⭐' : '☆'; return s; }

/* ---------------- 弹窗 / 雨 ---------------- */
function openDlg(html, bind) {
  $('dialog').innerHTML = html;
  $('overlay').classList.add('show');
  bind && bind();
}
function closeDlg() { $('overlay').classList.remove('show'); $('dialog').innerHTML = ''; }
function rain(n) {
  var box = $('rain'), i, pool = ['⭐', '✨', '🎉', '💛', '🍬', th0().gem];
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

/* ---------------- 台词气泡 ---------------- */
var bubTimer = null;
function flash(text) {
  var b = $('bubble');
  b.textContent = text;
  b.classList.add('show');
  if (bubTimer) clearTimeout(bubTimer);
  var my = round;
  bubTimer = setTimeout(function () { if (my === round) b.classList.remove('show'); }, 2400);
}
function sayRandom(list) {
  var t = pick(list);
  flash(t);
  SV.say(t);
}
function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
function fmt(sec) {
  var m = Math.floor(sec / 60), s = sec % 60;
  return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
}

/* ---------------- 计时显示 ---------------- */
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
function renderThemes() {
  var box = $('themeCards'); box.innerHTML = '';
  for (var i = 0; i < D.THEMES.length; i++) {
    (function (th) {
      var b = document.createElement('button');
      b.className = 'dcard' + (th.id === S.theme ? ' on' : '');
      b.innerHTML = '<span class="dc-badge">' + th.tag + '</span>'
        + '<div class="dc-ico">' + th.ico + '</div><h3>' + th.name + '</h3>'
        + '<p>' + th.sub + '</p>'
        + '<span class="dc-grid">' + th.gem + ' 收集 · ' + th.exit + ' 出口</span>';
      b.onclick = function () {
        SV.play('tap'); S.theme = th.id; SV.save();
        applyTheme(th); renderThemes(); renderSizes(); syncHome();
      };
      box.appendChild(b);
    })(D.THEMES[i]);
  }
}
function renderSizes() {
  var box = $('sizeRow'); box.innerHTML = '';
  var ico = { tiny: '🌱', wide: '🌿', deep: '🌳' };
  for (var i = 0; i < D.SIZES.length; i++) {
    (function (sz) {
      var b = document.createElement('button');
      b.className = 'szbtn' + (sz.id === S.size ? ' on' : '');
      b.innerHTML = '<span class="sz-ico">' + ico[sz.id] + '</span>'
        + '<span class="sz-name">' + sz.name + '</span>'
        + '<span class="sz-sub">' + sz.sub + '</span>';
      b.onclick = function () { SV.play('tap'); S.size = sz.id; SV.save(); renderSizes(); syncHome(); };
      box.appendChild(b);
    })(D.SIZES[i]);
  }
}
function renderHeroes() {
  var box = $('heroRow'); box.innerHTML = '';
  var have = SV.levelsCleared();
  for (var i = 0; i < D.HEROES.length; i++) {
    (function (h) {
      var lock = have < h.need;
      var b = document.createElement('button');
      b.className = 'skm' + (h.id === S.hero ? ' on' : '') + (lock ? ' lock' : '');
      b.innerHTML = '<span class="skm-ico">' + h.ico + '</span>'
        + '<span class="skm-name">' + h.name + '</span>'
        + (lock ? '<span class="skm-lock">🔒</span>' : '');
      b.title = lock ? ('再走出 ' + (h.need - have) + ' 张迷宫就能用') : h.note;
      b.onclick = function () {
        if (lock) { SV.play('bump'); flash('多走几张迷宫就能换它啦'); return; }
        SV.play('tap'); S.hero = h.id; SV.save(); renderHeroes();
        if (manEl) manEl.textContent = heroIco();
      };
      box.appendChild(b);
    })(D.HEROES[i]);
  }
}
function renderDaily() {
  var seed = D.dailySeed();
  var done = SV.dailyDone(seed);
  var card = $('btnDaily');
  toggle(card, 'got', done);
  $('dailySub').textContent = done
    ? '今天这张已经走过啦，明天还有一张新的'
    : D.dailyLabel() + ' · 今天所有小朋友拿到的都是同一张图';
  $('dailyFlag').textContent = done ? '✅ 已完成' : '出发';
}
function syncHome() {
  $('valWins').textContent = S.wins || 0;
  $('valMedal').textContent = S.medals || 0;
  $('valGem').textContent = S.gemsGot || 0;
  $('btnSound').className = 'iconbtn' + (S.sound ? '' : ' off');
  $('btnSound').textContent = S.sound ? '🔊' : '🔇';
  var note = '你已经走出 <b>' + (S.wins || 0) + '</b> 张迷宫';
  if (S.bestStreak >= 2) note += '，最长连续 <b>' + S.bestStreak + '</b> 张一次求助都没点。';
  if (S.dailyStreak >= 2) note += ' 每日一迷连续 <b>' + S.dailyStreak + '</b> 天啦。';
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
  round++; stopTimer(); clearArrow();
  G && (G.ended = true);
  show('scHome');
  syncHome(); renderThemes(); renderSizes(); renderHeroes();
}
function startGame(opt) {
  G = newGame(opt);
  round++;
  lockKnocks = 0;
  cds.dir = 0; cds.view = 0;
  $('cdDir').hidden = true; $('cdView').hidden = true;
  applyTheme(G.theme);
  show('scPlay');
  buildBoard();
  $('valTime').textContent = '00:00';
  $('helpNote').textContent = G.theme.note + ' ' + D.CHAT.free;
  $('statusName').textContent = '出发！';
  $('statusSub').textContent = G.theme.name + ' · ' + G.size.name;
  $('face').className = 'face';
  startTimer();
  SV.play('start');
  sayRandom(D.CHAT.start);
  SV.voiceInit();
}

/* =========================================================
   输入：点格子 / 滑动 / 方向键 / 按钮
   ========================================================= */
function onCellClick(i) {
  if (!G || G.lock || G.ended) return;
  var m = G.maze;
  var dc = E.colOf(m, i) - E.colOf(m, G.pos);
  var dr = E.rowOf(m, i) - E.rowOf(m, G.pos);
  if (dc === 0 && dr === 0) return;
  /* 只允许走相邻格；点远处则沿主轴挪一步，孩子点歪也能响应 */
  if (Math.abs(dc) + Math.abs(dr) === 1) {
    doMove(dc === 1 ? 'e' : dc === -1 ? 'w' : dr === 1 ? 's' : 'n');
    return;
  }
  var dir = Math.abs(dc) >= Math.abs(dr) ? (dc > 0 ? 'e' : 'w') : (dr > 0 ? 's' : 'n');
  doMove(dir);
}
/* 滑动 */
var sw = null;
function swipeStart(x, y) { sw = { x: x, y: y, t: new Date().getTime() }; }
function swipeEnd(x, y) {
  if (!sw) return;
  var dx = x - sw.x, dy = y - sw.y;
  sw = null;
  if (Math.abs(dx) < 22 && Math.abs(dy) < 22) return;   // 当点击处理
  if (Math.abs(dx) > Math.abs(dy)) doMove(dx > 0 ? 'e' : 'w');
  else doMove(dy > 0 ? 's' : 'n');
}
function bindBoardInput() {
  var b = $('board');
  b.addEventListener('touchstart', function (ev) {
    var t = ev.changedTouches[0]; swipeStart(t.clientX, t.clientY);
  }, { passive: true });
  b.addEventListener('touchend', function (ev) {
    var t = ev.changedTouches[0], dx = t.clientX - (sw ? sw.x : t.clientX), dy = t.clientY - (sw ? sw.y : t.clientY);
    if (Math.abs(dx) < 22 && Math.abs(dy) < 22) {
      var el = document.elementFromPoint(t.clientX, t.clientY);
      while (el && el !== b && !hasClass(el, 'cell')) el = el.parentNode;
      if (el && hasClass(el, 'cell')) onCellClick(Number(el.getAttribute('data-i')));
    }
    swipeEnd(t.clientX, t.clientY);
  }, { passive: true });
  b.addEventListener('mousedown', function (ev) { swipeStart(ev.clientX, ev.clientY); });
  b.addEventListener('mouseup', function (ev) {
    var dx = ev.clientX - (sw ? sw.x : ev.clientX), dy = ev.clientY - (sw ? sw.y : ev.clientY);
    if (Math.abs(dx) < 22 && Math.abs(dy) < 22) {
      var el = ev.target;
      while (el && el !== b && !hasClass(el, 'cell')) el = el.parentNode;
      if (el && hasClass(el, 'cell')) onCellClick(Number(el.getAttribute('data-i')));
    }
    swipeEnd(ev.clientX, ev.clientY);
  });
}
var KEYMAP = {
  ArrowUp: 'n', ArrowDown: 's', ArrowLeft: 'w', ArrowRight: 'e',
  w: 'n', s: 's', a: 'w', d: 'e', W: 'n', S: 's', A: 'w', D: 'e'
};
function bindKeys() {
  document.addEventListener('keydown', function (ev) {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    var inPlay = hasClass($('scPlay'), 'is-active');
    if (ev.key === 'Escape') {
      if (hasClass($('overlay'), 'show')) { closeDlg(); goHome(); }
      else if (inPlay) goHome();
      return;
    }
    if (!inPlay) return;
    if (KEYMAP[ev.key]) { ev.preventDefault(); doMove(KEYMAP[ev.key]); return; }
    if (ev.key === 'z' || ev.key === 'Z' || ev.key === 'u' || ev.key === 'U') { ev.preventDefault(); undo(); }
  });
}

/* =========================================================
   玩法说明
   ========================================================= */
function showRules() {
  var th = G ? G.theme : D.themeOf(S.theme);
  openDlg(
    '<button class="dlg-x" id="dlgX">✕</button>'
    + '<h2>🧭 怎么走<span>迷宫</span></h2>'
    + '<div class="dg-big">' + th.ico + th.gem + th.exit + '</div>'
    + '<ul>'
    + '<li>从 <b>' + th.start + ' 起点</b>出发，把路上的 <b>' + th.gem + '</b> 全部捡到手，<b>' + th.exit + ' ' + th.exitName + '</b>的锁才会打开，走进去就过关。</li>'
    + '<li>宝贝没齐时踩到出口也不会输，只会提醒你"还差几个"，掉头去补就行。</li>'
    + '<li>一格一格走，<b>有墙的地方过不去</b>；撞墙只会被挡住，不会扣任何东西。</li>'
    + '<li>走错了点 <b>↩ 退上一格</b>，退回去那一步不算数，踩过的足迹会标在图上（可在菜单里关掉）。</li>'
    + '<li>怎么动：<b>屏幕上的方向键</b>、<b>键盘方向键 / WASD</b>、<b>在迷宫里滑一下</b>，或者<b>直接点旁边的格子</b>。</li>'
    + '</ul>'
    + '<h4 style="margin-top:14px;font-size:14px">🆘 卡住的时候</h4>'
    + '<ul>'
    + '<li><b>🤔 再想想</b>：免费，只提示方法，不告诉你答案。</li>'
    + '<li><b>👉 指个方向</b>：消耗能量，在脚下画一个箭头，只指下一步。</li>'
    + '<li><b>🔦 照亮一段路</b>：消耗更多能量，把前面几格亮出来，几秒后消失。</li>'
    + '</ul>'
    + '<p>自己连着走对几格会<b>回一点能量</b>，所以多试不吃亏。一次求助都不点走完整张图，'
    + '能拿 <b>🎖️ 独立勋章</b>，奖励也翻倍。</p>'
    + '<div class="dg-row"><button class="btn btn-primary" id="dlgOk">知道啦</button></div>',
    function () {
      $('dlgX').onclick = closeDlg;
      $('dlgOk').onclick = closeDlg;
    });
}

/* =========================================================
   绑定
   ========================================================= */
function bindUI() {
  var pads = document.querySelectorAll('[data-dir]'), i;
  for (i = 0; i < pads.length; i++) {
    (function (btn) {
      btn.onclick = function () { doMove(btn.getAttribute('data-dir')); };
    })(pads[i]);
  }
  $('btnUndoPad').onclick = undo;
  $('btnUndo').onclick = undo;
  $('btnThink').onclick = thinkAloud;
  $('btnDir').onclick = helpDir;
  $('btnView').onclick = helpView;
  $('btnNew').onclick = function () { closeDlg(); startGame({ theme: G.theme.id, size: G.size.id }); };
  $('btnReplay').onclick = function () { closeDlg(); startGame({ theme: G.theme.id, size: G.size.id, seed: G.seed }); };
  $('btnBack').onclick = goHome;
  $('btnHome').onclick = goHome;
  $('btnLobby').onclick = function () { window.location.href = '../index.html'; };
  $('btnRules').onclick = showRules;
  $('btnRulesHome').onclick = showRules;
  $('btnGo').onclick = function () { startGame({}); };
  $('btnDaily').onclick = function () {
    var seed = D.dailySeed();
    var ti = (new Date().getDate() - 1) % D.THEMES.length;
    startGame({ daily: true, seed: seed, theme: D.THEMES[ti].id, size: 'wide' });
  };
  $('btnVoice').onclick = function () {
    S.voice = !S.voice; SV.save();
    $('btnVoice').textContent = S.voice ? '🗣️ 语音：开着' : '🗣️ 语音：关了';
    if (S.voice) SV.say('语音打开啦'); else SV.stopSay();
  };
  $('btnSound').onclick = function () {
    S.sound = !S.sound; SV.save();
    /* 先摸一下 AudioContext，很多浏览器要求有用户手势才能出声 */
    SV.actx();
    syncHome();
    if (S.sound) SV.play('tap');
  };
  $('ckTrail').onchange = function () { SV.play('tap'); paint(); };
  $('overlay').addEventListener('click', function (ev) { if (ev.target === $('overlay')) { closeDlg(); } });
  bindBoardInput();
  bindKeys();
  var rz = null;
  window.addEventListener('resize', function () {
    if (rz) clearTimeout(rz);
    rz = setTimeout(function () { if (G && hasClass($('scPlay'), 'is-active')) sizeWalls(); }, 200);
  });
}

/* =========================================================
   启动
   ========================================================= */
function boot() {
  applyTheme(D.themeOf(S.theme));
  renderThemes(); renderSizes(); renderHeroes(); syncHome();
  bindUI();
  $('btnVoice').textContent = S.voice ? '🗣️ 语音：开着' : '🗣️ 语音：关了';
  SV.voiceInit();
  if (!S.seenTip) {
    S.seenTip = 1; SV.save();
    setTimeout(showRules, 400);
  }
}
boot();
})();
