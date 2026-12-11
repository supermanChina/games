/* =========================================================
   1) 场景 / 难度 / 小探险家 / 文案
   迷宫本身是程序生成的（见 engine.js），这里只定"长什么样、多大、放几颗宝石"
   ========================================================= */
(function () {
'use strict';

/* ---------- 四个探险场景：只换外观和收集物，不影响走法 ---------- */
var THEMES = [
  {
    id: 'forest', name: '绿野森林', ico: '🌲', tag: '最好走',
    sub: '藤蔓和小蘑菇，第一次探险从这里开始',
    wall: '#4d7c2f', wall2: '#6aa03d', floor: '#f6ffe9', edge: '#2f5a1c',
    sky: 'linear-gradient(180deg,#dcf5cf 0%,#f0fde6 45%,#fdf6d8 100%)',
    gem: '🍄', exit: '🏕️', start: '🚩', exitName: '营地',
    note: '走进林子，找到营地！路上顺手采蘑菇。'
  },
  {
    id: 'castle', name: '古堡地道', ico: '🏰', tag: '有点绕',
    sub: '石墙和宝箱，多拐几个弯',
    wall: '#7b6a8f', wall2: '#9b88b0', floor: '#f7f2ea', edge: '#4a3d5c',
    sky: 'linear-gradient(180deg,#e9e2f6 0%,#f6f2fa 45%,#fdeed8 100%)',
    gem: '💎', exit: '👑', start: '🚪', exitName: '王座厅',
    note: '地道里绕来绕去，皇冠在最深处等你。'
  },
  {
    id: 'space', name: '太空迷舱', ico: '🚀', tag: '弯多',
    sub: '飞船通道，路口容易看花眼',
    wall: '#3b5a86', wall2: '#5a7fae', floor: '#eaf3ff', edge: '#1d3355',
    sky: 'linear-gradient(180deg,#dfe9ff 0%,#f0f6ff 45%,#e8f7ff 100%)',
    gem: '⭐', exit: '🛸', start: '🚀', exitName: '逃生舱',
    note: '飞船迷路了，穿过通道去逃生舱！'
  },
  {
    id: 'ice', name: '冰雪洞穴', ico: '❄️', tag: '最复杂',
    sub: '冰壁亮晶晶，最大的迷宫在这儿',
    wall: '#4a9fc4', wall2: '#7cc6e0', floor: '#f0fbff', edge: '#256b8a',
    sky: 'linear-gradient(180deg,#dff2fb 0%,#f0fbff 45%,#e9f4ff 100%)',
    gem: '🧊', exit: '🏔️', start: '⛄', exitName: '雪山口',
    note: '冰洞又深又绕，看清方向再往前走。'
  }
];

/* ---------- 三档迷宫大小 ---------- */
/* 尺寸名字保持中性（不带“森林”这类场景词），否则切到冰雪/太空时会串场景 */
var SIZES = [
  { id: 'tiny',  name: '小小迷宫', cols: 7,  rows: 7,  gems: 3, braid: 0.20, sub: '7×7 · 3 个宝贝' },
  { id: 'wide',  name: '弯弯迷宫', cols: 10, rows: 8,  gems: 4, braid: 0.14, sub: '10×8 · 4 个宝贝' },
  { id: 'deep',  name: '超级迷宫', cols: 14, rows: 11, gems: 5, braid: 0.10, sub: '14×11 · 5 个宝贝' }
];

/* ---------- 小探险家：按通关数解锁 ---------- */
var HEROES = [
  { id: 'kid',  ico: '🧒', name: '小朋友',   need: 0,  note: '一开始就有' },
  { id: 'rab',  ico: '🐰', name: '跳跳兔',   need: 2,  note: '通关 2 次' },
  { id: 'fox',  ico: '🦊', name: '小狐狸',   need: 5,  note: '通关 5 次' },
  { id: 'tiger',ico: '🐯', name: '老虎队长', need: 8,  note: '通关 8 次' },
  { id: 'bear', ico: '🐻', name: '熊探长',   need: 12, note: '通关 12 次' },
  { id: 'hero', ico: '🦸', name: '探险超人', need: 16, note: '通关 16 次' }
];

/* ---------- 求助消耗 / 冷却 ----------
   初始能量 40，要保证"指方向 + 照亮"开局各能用一次（14+20≤ 40），
   否则孩子一上来就把一次照亮用不掉，会误以为游戏坏了 */
var COST_DIR  = 14;   // 指个方向
var COST_VIEW = 20;   // 照亮前方一段路
var SELF_GAIN = 6;    // 自己连续走对回能量
var GOOD_RUN  = 6;    // 连着走对几步就回一次能量
var DIR_CD  = 5000;
var VIEW_CD = 14000;
var MAX_UNDO = 200;   // 足迹能回退多少步

/* ---------- 文案 ---------- */
var CHAT = {
  welcome: ['从一个路口走到另一个路口，总能走出去的。', '迷路了不着急，退回上一个路口重新选。', '把宝贝都捡到，再找到出口，就过关啦。'],
  start:   ['出发啦，先看看左右两边哪边能走。', '开始探险，遇到死路退回来就好。'],
  dead:    ['前面没路了，退回上一个路口看看。', '走进死胡同啦，回头挑另一条路。'],
  gem:     ['捡到宝贝了，继续！', '这个也拿到了，还剩几个。'],
  near:    ['快到出口了，再找找。', '出口不远了，回头看看刚才没走过的路。'],
  dir:     ['箭头指的就是该走的方向，跟着它试一次。', '看小箭头，它指的是离出口最近的一步。'],
  view:    ['亮出来的这条路能走到下一片开阔地，记住它往哪拐。', '我看清了一段路，照着亮的地方走。'],
  think:   ['遇到路口，先记住你是从哪条路来的，走错才好退回来。', '别一条路走到底：每到一个路口，把没走过的都看一眼。', '用手指沿着墙摸过去，摸着墙走总能摸到出口。'],
  win:     ['走出去啦！你的方向感越来越好了。', '到出口了，这条路线是你自己闯出来的。', '探险成功，路是你一步一步试出来的。'],
  gemAll:  ['宝贝全捡到了，一点路都没白走！', '一个不落地全收啦，真仔细。'],
  medal:   ['这次一次求助都没点，独立勋章给你。', '全程自己找到路的，这才是真本事。'],
  lowE:    ['能量不够啦，先自己走几步试试。'],
  free:    ['零求助走出迷宫，奖励翻倍，还能拿独立勋章。']
};

/* ---------- 查询 ---------- */
function themeMap() {
  var m = {}; for (var i = 0; i < THEMES.length; i++) m[THEMES[i].id] = THEMES[i]; return m;
}
function sizeMap() {
  var m = {}; for (var i = 0; i < SIZES.length; i++) m[SIZES[i].id] = SIZES[i]; return m;
}
function heroMap() {
  var m = {}; for (var i = 0; i < HEROES.length; i++) m[HEROES[i].id] = HEROES[i]; return m;
}
function themeOf(id) { var m = themeMap(); return m[id] || m.forest; }
function sizeOf(id) { var m = sizeMap(); return m[id] || m.tiny; }

/* 每日一迷的种子：用日期，所有人拿到的都是同一张图 */
function dailySeed(now) {
  var d = now || new Date();
  var m = d.getMonth() + 1, day = d.getDate();
  return 'daily-' + d.getFullYear() + '-' + (m < 10 ? '0' + m : m) + '-' + (day < 10 ? '0' + day : day);
}
function dailyLabel(now) {
  var d = now || new Date();
  return (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日';
}

window.MZDATA = {
  THEMES: THEMES, SIZES: SIZES, HEROES: HEROES, CHAT: CHAT,
  COST_DIR: COST_DIR, COST_VIEW: COST_VIEW, SELF_GAIN: SELF_GAIN, GOOD_RUN: GOOD_RUN,
  DIR_CD: DIR_CD, VIEW_CD: VIEW_CD, MAX_UNDO: MAX_UNDO,
  themeMap: themeMap, sizeMap: sizeMap, heroMap: heroMap, themeOf: themeOf, sizeOf: sizeOf,
  dailySeed: dailySeed, dailyLabel: dailyLabel
};
})();
