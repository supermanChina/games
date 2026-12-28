/* =========================================================
   2) 卡池数据：8 个主题 × 3 个难度
   每条 pair 是一对牌：[正面, 反面]
   - 认物主题（动物/水果/交通/颜色）两张一样，纯练记忆
   - 识字主题（拼音/组词/古诗/英语）两张不同但成对，边配对边学
   全部内联，零外链，file:// 可直接打开。对外暴露 window.MMDATA
   ========================================================= */
(function () {
'use strict';

/* ---------- 主题 ---------- */
var THEMES = [
  {
    id: 'animal', name: '动物乐园', ico: '🐼', kind: 'emoji', tag: '认物',
    note: '两张一样的小动物就是一对',
    pairs: [['🐼','🐼'],['🐯','🐯'],['🦊','🦊'],['🐸','🐸'],['🐵','🐵'],['🦁','🦁'],
            ['🐷','🐷'],['🐰','🐰'],['🐙','🐙'],['🦋','🦋'],['🐝','🐝'],['🦒','🦒']]
  },
  {
    id: 'fruit', name: '水果甜甜', ico: '🍉', kind: 'emoji', tag: '认物',
    note: '水果名字念一遍，更容易记住',
    pairs: [['🍎','🍎'],['🍌','🍌'],['🍇','🍇'],['🍓','🍓'],['🍊','🍊'],['🍉','🍉'],
            ['🍑','🍑'],['🥝','🥝'],['🍍','🍍'],['🥥','🥥'],['🍒','🍒'],['🥭','🥭']]
  },
  {
    id: 'vehicle', name: '出发啦', ico: '🚗', kind: 'emoji', tag: '认物',
    note: '车、船、飞机，找出相同的一对',
    pairs: [['🚗','🚗'],['🚌','🚌'],['🚊','🚊'],['🚲','🚲'],['✈️','✈️'],['🚀','🚀'],
            ['⛵','⛵'],['🚂','🚂'],['🚓','🚓'],['🚑','🚑'],['🚜','🚜'],['🛸','🛸']]
  },
  {
    id: 'color', name: '颜色卡卡', ico: '🌈', kind: 'emoji', tag: '认物',
    note: '心形换颜色，看谁记得住',
    pairs: [['❤️','❤️'],['🧡','🧡'],['💛','💛'],['💚','💚'],['💙','💙'],['💜','💜'],
            ['🖤','🖤'],['🤍','🤍'],['💗','💗'],['⭐','⭐'],['🌙','🌙'],['☀️','☀️']]
  },
  {
    id: 'pinyin', name: '汉字配拼音', ico: '🔤', kind: 'text', tag: '识字',
    note: '一个汉字配它的拼音，是一对',
    pairs: [['春','chūn'],['夏','xià'],['秋','qiū'],['冬','dōng'],['山','shān'],['水','shuǐ'],
            ['火','huǒ'],['木','mù'],['日','rì'],['月','yuè'],['星','xīng'],['风','fēng']]
  },
  {
    id: 'word', name: '汉字配词语', ico: '🔡', kind: 'text', tag: '组词',
    note: '单字配上包含它的词语',
    pairs: [['花','花朵'],['草','青草'],['树','大树'],['江','长江'],['海','大海'],['星','星星'],
            ['风','大风'],['雨','下雨'],['雪','白雪'],['云','白云'],['天','蓝天'],['地','大地']]
  },
  {
    id: 'poem', name: '古诗对对子', ico: '📜', kind: 'text', tag: '背诗',
    note: '上一句配下一句，背诗也变游戏',
    pairs: [['床前明月光','疑是地上霜'],['春眠不觉晓','处处闻啼鸟'],['锄禾日当午','汗滴禾下土'],
            ['白日依山尽','黄河入海流'],['举头望明月','低头思故乡'],['野火烧不尽','春风吹又生'],
            ['千山鸟飞绝','万径人踪灭'],['空山不见人','但闻人语响'],['谁知盘中餐','粒粒皆辛苦'],
            ['意欲捕鸣蝉','忽然闭口立'],['红豆生南国','春来发几枝'],['返景入深林','复照青苔上']]
  },
  {
    id: 'english', name: '英语单词', ico: '🔠', kind: 'text', tag: '英文',
    note: '英文配上中文意思',
    pairs: [['cat','猫'],['dog','狗'],['sun','太阳'],['moon','月亮'],['apple','苹果'],['book','书'],
            ['fish','鱼'],['bird','鸟'],['red','红色'],['blue','蓝色'],['star','星星'],['one','一']]
  }
];

/* ---------- 难度 ---------- */
var SIZES = [
  { id: 'easy', name: '小试身手', pairs: 6,  cols: 4, rows: 3, sub: '12 张牌' },
  { id: 'mid',  name: '有点意思', pairs: 8,  cols: 4, rows: 4, sub: '16 张牌' },
  { id: 'hard', name: '记忆大王', pairs: 10, cols: 5, rows: 4, sub: '20 张牌' }
];

/* =========================================================
   课本年级库：汉字配拼音 / 汉字配词语 / 古诗对对子 三个主题
   从 window.MMHANZI 的人教版 1~6 年级内容取词，可按年级多选
   ========================================================= */
var HZ = window.MMHANZI || null;
var GRADE_SOURCE = HZ ? {
  pinyin: HZ.byGradePin(),
  word: HZ.byGradeWds(),
  poem: HZ.byGradePoem()
} : {};
var GRADE_ICONS = { 1: '🌱', 2: '🌿', 3: '🌻', 4: '🍁', 5: '🏵️', 6: '🎓' };
var GRADE_NAMES = { 1: '一年级', 2: '二年级', 3: '三年级', 4: '四年级', 5: '五年级', 6: '六年级' };

/* 该主题是否走课本年级库 */
function isGraded(themeId) { return !!(GRADE_SOURCE && GRADE_SOURCE[themeId]); }
/* 某主题在某年级集合下可用的对数（按汉字去重） */
function gradeCount(themeId, grades) {
  return gradePairs(themeId, grades).length;
}
/* 汇总所选年级的 pairs（按正面字去重） */
function gradePairs(themeId, grades) {
  var src = GRADE_SOURCE[themeId];
  if (!src) return [];
  var seen = {}, out = [];
  for (var i = 0; i < grades.length; i++) {
    var list = src[grades[i]] || [];
    for (var k = 0; k < list.length; k++) {
      var key = list[k][0];
      if (!seen[key]) { seen[key] = 1; out.push(list[k]); }
    }
  }
  return out;
}

/* ---------- 求助消耗 / 冷却 ---------- */
var COST_HINT = 16;   // 提示一对
var COST_PEEK = 30;   // 全部看一眼
var SELF_GAIN = 4;    // 自己想出来配上，回一点能量
var HINT_CD = 7000;
var PEEK_CD = 14000;

/* ---------- 文案 ---------- */
var CHAT = {
  welcome: ['翻开两张，找一样的一对，慢慢来就好。', '把牌背记住位置，等会儿就能一下子配上。', '配对不难，难的是记住，你试试记三个。'],
  start:   ['开始啦，先记住几张牌的位置。', '翻牌走起，看看你记性多好。'],
  pair:    ['对了！就是这样。', '配上啦，记得真牢。', '看，你能记住的。', '又对一对，越来越顺。'],
  fail:    ['差一点，记住它们的位置。', '没关系，翻过的牌都在你脑子里了。', '再想想，刚才哪里见过它。'],
  near:    ['就剩几对了，收个尾吧。', '快完了，剩下的位置你心里有数。'],
  hint:    ['看，这两张是一对，记住它们隔多远。', '我把一对亮给你看，下次自己找。'],
  peek:    ['全部掀开看一眼，赶紧记位置，三、二、一，盖上。'],
  think:   ['先别急着翻，从左上角开始，在心里把翻开过的牌念一遍。', '一次记住三张就够了，翻得慢一点，记得牢一点。', '把一样的东西放在一起想，比如水果配水果。'],
  win:     ['全配完了，你真的记得住！', '配对完成，脑子里的相册又厚了一页。', '记住这么多张牌，了不起！'],
  medal:   ['这一局一次求助都没用，独立思考最棒了。', '全程自己记住的，这枚勋章是你的。'],
  lowE:    ['能量不够啦，先自己试着配两对。'],
  free:    ['零求助完成，奖励翻倍，记性练得更扎实。']
};

function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

/* 取某主题 + 某难度需要的对数，主题不够就循环补足 */
function needPairs(themeId, sizeId) {
  var th = themeMap()[themeId], sz = sizeMap()[sizeId];
  if (!th || !sz) return 6;
  return Math.min(sz.pairs, th.pairs.length);
}
function themeMap() {
  var m = {}; for (var i = 0; i < THEMES.length; i++) m[THEMES[i].id] = THEMES[i]; return m;
}
function sizeMap() {
  var m = {}; for (var j = 0; j < SIZES.length; j++) m[SIZES[j].id] = SIZES[j]; return m;
}

window.MMDATA = {
  THEMES: THEMES, SIZES: SIZES, CHAT: CHAT,
  COST_HINT: COST_HINT, COST_PEEK: COST_PEEK, SELF_GAIN: SELF_GAIN,
  HINT_CD: HINT_CD, PEEK_CD: PEEK_CD,
  map: themeMap, sizeMap: sizeMap, needPairs: needPairs, pick: pick,
  isGraded: isGraded, gradeCount: gradeCount, gradePairs: gradePairs,
  GRADE_ICONS: GRADE_ICONS, GRADE_NAMES: GRADE_NAMES
};
})();
