/* =========================================================
   算 24 · 数据：难度档 / 卡面主题 / 小老师头像 / 数值 / 文案
   牌局本身由 engine.js 现场生成，这里只定"多难、长什么样、怎么说"
   ========================================================= */
(function () {
'use strict';

/* ---------- 三档难度 ----------
   mode='int'  中间结果只能是整数（低年级，不会出现分数）
   mode='frac' 允许分数中间结果（高年级，8/(3-8/3) 这类才解得开）
   needFrac=true 时要求"必须用到分数"，是最烧脑的一档 */
var LEVELS = [
  {
    id: 'sprout', name: '萌芽班', ico: '🌱', tag: '只用整数',
    sub: '四张牌 · 1~9 · 中间不出现分数',
    lo: 1, hi: 9, count: 4, mode: 'int', needFrac: false, minMax: 3,
    tip: '先想想 24 能拆成谁乘谁：3×8、4×6、2×12，照着凑最省力。'
  },
  {
    id: 'grow', name: '生长班', ico: '🌿', tag: '可以有分数',
    sub: '四张牌 · 1~9 · 允许除不尽',
    lo: 1, hi: 9, count: 4, mode: 'frac', needFrac: false, minMax: 3,
    tip: '凑不出整数时，先除出一个分数留着，说不定后面正好用上。'
  },
  {
    id: 'bloom', name: '盛开班', ico: '🌸', tag: '最烧脑',
    sub: '四张牌 · 1~10 · 常常要拐个弯',
    lo: 1, hi: 10, count: 4, mode: 'frac', needFrac: true, minMax: 4,
    tip: '这一档的题常常要"绕一步"：先算出一个分数，再拿它去减或除。'
  }
];

/* ---------- 卡面主题（纯换外观，不影响怎么算） ---------- */
var SKINS = [
  {
    id: 'candy', name: '糖果屋', ico: '🍬',
    sky: 'linear-gradient(180deg,#ffe3ef 0%,#fff3e0 46%,#e7f7ff 100%)',
    card: 'linear-gradient(160deg,#fff 0%,#fff0f6 100%)', cardEdge: '#e0507f',
    accent: '#ff5d73', suit: '🍭🍩🍪🧁'
  },
  {
    id: 'ocean', name: '海底', ico: '🐳',
    sky: 'linear-gradient(180deg,#d5f0ff 0%,#eafaff 46%,#e6f7f2 100%)',
    card: 'linear-gradient(160deg,#fff 0%,#e8f6ff 100%)', cardEdge: '#1f7fb0',
    accent: '#0ea5e9', suit: '🐟🐚🌊⭐'
  },
  {
    id: 'forest', name: '森林', ico: '🌲',
    sky: 'linear-gradient(180deg,#dcf5cf 0%,#f0fde6 46%,#fdf6d8 100%)',
    card: 'linear-gradient(160deg,#fff 0%,#eefbe6 100%)', cardEdge: '#3f7d2b',
    accent: '#22c07a', suit: '🍄🌿🐛🦋'
  },
  {
    id: 'space', name: '太空', ico: '🚀',
    sky: 'linear-gradient(180deg,#e0e9ff 0%,#f1f4ff 46%,#efe6ff 100%)',
    card: 'linear-gradient(160deg,#fff 0%,#eef1ff 100%)', cardEdge: '#4457a6',
    accent: '#8b5cf6', suit: '🛸🪐⭐🚀'
  }
];

/* ---------- 小老师头像：按解题数解锁 ---------- */
var FACES = [
  { id: 'kid',   ico: '🧒', name: '小学徒', need: 0,  note: '一开始就有' },
  { id: 'monkey',ico: '🐵', name: '机灵猴', need: 3,  note: '算对 3 题' },
  { id: 'fox',   ico: '🦊', name: '狐狸算盘', need: 7,  note: '算对 7 题' },
  { id: 'panda', ico: '🐼', name: '熊猫博士', need: 12, note: '算对 12 题' },
  { id: 'owl',   ico: '🦉', name: '猫头鹰老师', need: 18, note: '算对 18 题' },
  { id: 'hero',  ico: '🦸', name: '口算超人', need: 26, note: '算对 26 题' }
];

/* ---------- 求助消耗 / 冷却 / 奖励 ----------
   初始能量 40：要保证"给一步 + 看整题"开局各能用一次（12+22 ≤ 40），
   否则孩子第一次就点不出贵的助手，会误以为游戏坏了 */
var COST_STEP = 12;   // 给一步提示
var COST_FULL = 22;   // 看整题思路
var STEP_CD = 4000;
var FULL_CD = 12000;
var SELF_GAIN = 5;    // 自己算对一整题额外回的能量
var WIN_BASE = 8;     // 通关基础奖励

/* ---------- 文案（每条都是一个意思的多个说法，随机念，不重样） ---------- */
var CHAT = {
  welcome: [
    '四张牌，加加减减乘除，凑成 24 就赢。',
    '别急着按，先在脑子里试一种拆法。',
    '凑不出来也没关系，退一步换个思路。'
  ],
  start:   ['开始啦，先看看这四张牌能凑出什么。', '看看牌，24 能拆成谁乘谁？'],
  pickPair:['选两张牌，再选一个算法，就能把它们合成一张。', '点两张牌，它们会按你选的算法变成一张新牌。'],
  merge:   ['合好了，看看还剩几张。', '这一步成了，离 24 更近了。'],
  illegal: ['这一步算不出来，换两张牌或者换个算法试试。', '这样会算出负数（规则里不让负数），先大减小试试。'],
  deadend: ['这样剩下的牌怎么也凑不出 24 了，退一步再挑一次。', '这条路走不通啦，↩ 退一步换种凑法。'],
  step:    ['提示帮你挑了一张有用的牌，跟着它合成一步。', '亮出来的这一步做完，剩下的还是有解的。'],
  full:    ['整题的思路给你列出来了，照着一步步点就行。', '看，先算这一步，再算下一步，最后正好 24。'],
  think:   [
    '24 的常见拆法：3×8、4×6、2×12，先找一个能凑出的因子。',
    '也可以想加减：比如先算到 20 再加 4，或者算到 25 再减 1。',
    '如果两张大牌一乘就超过 24，多半要先加或减一下再乘。',
    '除法常常能变出分数，把某个数变成它的几分之一，再乘回来。',
    '把最大的两张牌先合，常常能一下子接近 24。'
  ],
  win:     ['算出 24 啦！这一步步都是你自己想的。', '成了！你的口算越来越顺了。', '24！这道拐弯的题都被你拿下了。'],
  medal:   ['一次求助都没点，独立勋章给你！', '全程自己想出来的，这才是真本事。'],
  lowE:    ['能量不够啦，先自己试几步攒一攒。'],
  free:    ['一次求助都不点算对一题，奖励翻倍，还能拿独立勋章。'],
  daily:   ['今天这道题，所有小朋友拿到的都是一样的数字。']
};

/* ---------- 查询 ---------- */
function levelMap() { var m = {}, i; for (i = 0; i < LEVELS.length; i++) m[LEVELS[i].id] = LEVELS[i]; return m; }
function skinMap() { var m = {}, i; for (i = 0; i < SKINS.length; i++) m[SKINS[i].id] = SKINS[i]; return m; }
function faceMap() { var m = {}, i; for (i = 0; i < FACES.length; i++) m[FACES[i].id] = FACES[i]; return m; }
function levelOf(id) { var m = levelMap(); return m[id] || m.sprout; }
function skinOf(id) { var m = skinMap(); return m[id] || m.candy; }

/* 每日一题：用日期当种子，所有人拿到的都是同一组数 */
function dayKey(now) {
  var d = now || new Date();
  var m = d.getMonth() + 1, day = d.getDate();
  return d.getFullYear() + '-' + (m < 10 ? '0' + m : m) + '-' + (day < 10 ? '0' + day : day);
}
function dailySeed(now) { return 'daily-' + dayKey(now); }
function dailyLabel(now) {
  var d = now || new Date();
  return (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日';
}

window.T24DATA = {
  LEVELS: LEVELS, SKINS: SKINS, FACES: FACES, CHAT: CHAT, TARGET: 24,
  COST_STEP: COST_STEP, COST_FULL: COST_FULL, STEP_CD: STEP_CD, FULL_CD: FULL_CD,
  SELF_GAIN: SELF_GAIN, WIN_BASE: WIN_BASE,
  levelMap: levelMap, skinMap: skinMap, faceMap: faceMap, levelOf: levelOf, skinOf: skinOf,
  dayKey: dayKey, dailySeed: dailySeed, dailyLabel: dailyLabel
};
})();
