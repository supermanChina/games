/* =========================================================
   3) 关卡配置 / 文案（三种玩法共用引擎）
   - hero : 三国人物版（滑块救曹操）
   - dg   : 数字版（同样的滑块布局，牌面换成数字）
   - slide: 数字华容道（n-puzzle 复原排序）
   暴露 window.HRDC
   ========================================================= */
(function () {
'use strict';
var ENG = window.HRDENG;

/* ---------- 三国人物布局（4×5），每个字母=一个独立方块 ----------
   C=曹操(2×2 hero)  竖将(1×2):Z张飞 Y赵云 M马超 H黄忠
   横将(2×1):G关羽   兵(1×1):p q r s（用不同字母避免相邻被合并） */
/* 已解基态：曹操已在出口位（x=1,y=3），随机打乱后 => 保证可解 */
var BASE_EASY = [
  'ZYMH',
  'ZYMH',
  'GGpq',
  '.CCr',
  '.CCs'
];
/* 基态 B（兵位置不同，生成不重复的题） */
var BASE_ALT = [
  'ZYMH',
  'ZYMH',
  'GGpq',
  'rCC.',
  'sCC.'
];
/* 经典名局「横刀立马」：最优 81 步（固定题，非打乱） */
var CLASSIC_HENG = [
  'ZCCY',
  'ZCCY',
  'GGMH',
  'pqMH',
  'r..s'
];

/* 人物名映射（letter -> {name, type}），type 用于等价方块去重 */
var HERO_INFO = {
  C: { name: '曹操', type: 'hero' },
  Z: { name: '张飞', type: 'v' },
  Y: { name: '赵云', type: 'v' },
  M: { name: '马超', type: 'v' },
  H: { name: '黄忠', type: 'v' },
  G: { name: '关羽', type: 'h' },
  b: { name: '兵',   type: 's' }
};

function shapeType(ch, w, h) {
  if (ch === 'C') return 'hero';
  if (w === 1 && h === 1) return 's';
  if (h > w) return 'v';
  if (w > h) return 'h';
  return 'other';
}
function metaHero() {
  return {
    goal: { x: 1, y: 3 },
    typeOf: function (ch, w, h) { return shapeType(ch, w, h); },
    labelOf: function (ch, w, h) {
      var t = shapeType(ch, w, h);
      if (t === 'hero') return '曹操';
      if (t === 's') return '兵';
      return (HERO_INFO[ch] || {}).name || '将';
    }
  };
}
/* 数字版：同布局，把牌面换成数字（按形状），大小用颜色/位数区分 */
function metaDigit() {
  return {
    goal: { x: 1, y: 3 },
    typeOf: function (ch, w, h) { return shapeType(ch, w, h); },
    labelOf: function (ch, w, h) {
      var t = shapeType(ch, w, h);
      if (t === 'hero') return '1';
      if (t === 'v') return '2';
      if (t === 'h') return '3';
      if (t === 's') return '4';
      return '?';
    }
  };
}

var DIGIT_TIPS = {
  hero: '最大的「1」方块（曹操）',
  v: '竖着的「2」方块',
  h: '横着的「3」方块',
  s: '最小的「4」方块（兵）'
};

/* ---------- 关卡定义：每关返回一个可直接对局 puzzle ---------- */
/* build: ()=>puzzle */
function fromScramble(base, meta, n) {
  var pz = ENG.parseGrid(base.filter(function (r) { return r.length > 0; }), meta);
  return ENG.scramble(pz, n);
}
function fromFixed(rows, meta) {
  return ENG.parseGrid(rows, meta);
}

var LEVELS = {
  hero: [
    { id: 'h_easy', name: '初出茅庐', ico: '🐣', star: '★',   badge: '超简单',
      cls: 'is-easy', grid: '救曹操 · 障碍少',
      tip: '空位多，先把挡路的小兵挪开，让曹操一步步往下走。',
      build: function () { return fromScramble(BASE_EASY, metaHero(), 10); } },

    { id: 'h_mid', name: '过关斩将', ico: '🦊', star: '★★',  badge: '动脑筋',
      cls: 'is-mid', grid: '救曹操 · 中等障碍',
      tip: '先想好曹操要走的路线，再决定把哪个将往哪挪。',
      build: function () { return fromScramble(BASE_ALT, metaHero(), 24); } },

    { id: 'h_hard', name: '横刀立马', ico: '🦁', star: '★★★', badge: '经典名局',
      cls: 'is-cls', grid: '最著名的古阵 · 81 步',
      tip: '这是最有名的「横刀立马」，关羽横在最难缠，多用小兵腾位置。',
      fixed: CLASSIC_HENG,
      build: function () { return fromFixed(CLASSIC_HENG, metaHero()); } },

    { id: 'h_egg', name: '层层设防', ico: '🐉', star: '★★★', badge: '隐藏彩蛋',
      cls: 'is-hard', grid: '更绕的一步棋',
      tip: '彩蛋关！方块互相卡得很死，实在想不出就先看一眼思路再自己走。',
      build: function () { return fromScramble(BASE_ALT, metaHero(), 46); } }
  ],
  dg: [
    { id: 'd_easy', name: '数字小阵', ico: '🐣', star: '★',   badge: '超简单',
      cls: 'is-easy', grid: '把「1」送到出口',
      tip: '数字版和三国版是同一套阵！「1」是曹操，「4」是小兵最灵活。',
      build: function () { return fromScramble(BASE_EASY, metaDigit(), 10); } },

    { id: 'd_mid', name: '数字进阶', ico: '🦊', star: '★★',  badge: '动脑筋',
      cls: 'is-mid', grid: '把「1」送到出口',
      tip: '先挪小块给「1」让路，尽量让大块少走弯路。',
      build: function () { return fromScramble(BASE_ALT, metaDigit(), 24); } },

    { id: 'd_hard', name: '横刀立马·数', ico: '🦁', star: '★★★', badge: '经典名局',
      cls: 'is-cls', grid: '古阵 · 看数字解',
      tip: '和三国版「横刀立马」一模一样，只是把人名换成数字。',
      fixed: CLASSIC_HENG,
      build: function () { return fromFixed(CLASSIC_HENG, metaDigit()); } }
  ],
  slide: [
    { id: 's_easy', name: '数字排队', ico: '🐢', star: '★',   badge: '超简单',
      cls: 'is-easy', grid: '3×3 · 1-8 归位',
      tip: '一行一行来：先把 1、2、3 排好第一行，再排第二行。',
      build: function () { return ENG.scramble(ENG.makeNPuzzle(3), 25); } },

    { id: 's_mid', name: '数字挑战', ico: '🦊', star: '★★',  badge: '动脑筋',
      cls: 'is-mid', grid: '3×3 · 打乱更多',
      tip: '角上的数最难放，先把它送到目标旁边，再想办法挤进去。',
      build: function () { return ENG.scramble(ENG.makeNPuzzle(3), 60); } },

    { id: 's_hard', name: '十六宫格', ico: '🦁', star: '★★★', badge: '大挑战',
      cls: 'is-hard', grid: '4×4 · 1-15 归位',
      tip: '还是从第一行开始，逐行还原；最后一行用“转圈”的办法排。',
      build: function () { return ENG.scramble(ENG.makeNPuzzle(4), 90); } }
  ]
};

/* 皮肤元信息 */
var SKIN = {
  hero:  { label: '三国人物版', goalWord: '曹操', exit: true,  sizeCls: true },
  dg:    { label: '数字版',     goalWord: '数字 1', exit: true, sizeCls: true },
  slide: { label: '数字华容道', goalWord: '所有数字', exit: false, sizeCls: false }
};

/* 方块配色（按 type / 数字） */
function tileColors(t) {
  var map = {
    hero: ['#ffd166', '#ff9f1c'],
    v:    ['#a0e7a0', '#5cc98a'],
    h:    ['#bfe0ff', '#7fb8ff'],
    s:    ['#ffc9de', '#ff9ec4'],
    other:['#e6e6e6', '#cfcfcf']
  };
  return map[t] || map.other;
}
function numColors(v) {
  var hues = [0, 28, 55, 95, 150, 190, 225, 270, 315];
  var h = hues[(v - 1) % hues.length];
  return ['hsl(' + h + ',90%,82%)', 'hsl(' + h + ',80%,66%)', '#2b1a06'];
}

/* ---------------- 文案 ---------------- */
var CHAT = {
  open: ['出发啦！先看看谁挡在曹操前面~', '别急，从出口往上倒着想：曹操要走到哪儿？',
         '拖动方块试试，一格一格挪。'],
  good: ['对啦！道路通畅了一点！', '挪得好，接着想下一步！', '哇，你自己想出来的！'],
  stuckNear: ['快到了！把门口那个小块挪开就行~', '就差几步啦，看看谁能走进空位。'],
  helpThink: ['🧠 记住口诀：先清门口，再挪大块，小兵补位。',
              '🧠 盯住空位——只有贴着空位的方块能移动。',
              '🧠 想反一步：如果曹操要下移，下面两格得先空出来。'],
  helpTip: ['🔍 这一步的窍门：', '🔍 看这里，这样走更顺：'],
  helpShow: ['👀 我帮你挪这一步，下一步自己来哦！'],
  warn:  ['求助会用掉“独立思考能量”，多用用脑子会更棒～',
          '先自己试着走两步，走不通再求助也不迟哦！',
          '连续求助会让勋章飞走啦，慢一点、想一想～'],
  win: ['你独立把曹操救出啦！小英雄真厉害！', '全靠自己通关，太棒了！', '又解开一局，你的思路越来越清晰！'],
  winHelp: ['完成啦！下次少求助一点，就能拿独立勋章哦～']
};
function pick(a) { return a[Math.floor(Math.random() * a.length)]; }

window.HRDC = {
  LEVELS: LEVELS, SKIN: SKIN, DIGIT_TIPS: DIGIT_TIPS,
  tileColors: tileColors, numColors: numColors,
  CHAT: CHAT, pick: pick
};
})();
