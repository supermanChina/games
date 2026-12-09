/* =========================================================
   5) 卡通头像（内联 SVG，零外链/零图片文件）
   为「三国人物版」每个方块画一个 chibi 头像，汉字变小放角落。
   纯手绘矢量：可随屏幕高清缩放、离线可用、体积小。
   暴露 window.HRDF：face(key) -> svg 字符串
   ========================================================= */
(function () {
'use strict';
var INK = '#1d2a44';

/* 每个角色的配色与五官开关 */
var CFG = {
  caocao: {      // 曹操：头戴金色国王皇冠 + 短须，眯眼奸雄相
    skin: '#ffd9b0', armor: '#2b2b44', armor2: '#3a3a5c', trim: '#e0b23c',
    hat: 'crown', hatCol: '#f4c430', bandCol: '#e0a92a', gem: '#d1362f', plume: null,
    brow: 'normal', eye: 'narrow', mouth: 'smirk',
    beard: 'goatee', beardCol: '#221a12'
  },
  guanyu: {      // 关羽：红脸绿巾 + 长髾，丹凤眼，手执青龙偃月刀
    skin: '#e8a074', armor: '#1f7a4d', armor2: '#2b9a63', trim: '#e0b23c',
    hat: 'band', hatCol: '#177a48', plume: null, weapon: 'blade',
    brow: 'thick', eye: 'phoenix', mouth: 'line',
    beard: 'long', beardCol: '#1a1410'
  },
  zhangfei: {    // 张飞：深色脸 + 络腮胡，圆眼怒眉，手执丈八蛇矛
    skin: '#c99a72', armor: '#4a3b2a', armor2: '#5c4a34', trim: '#c0392b',
    hat: 'band', hatCol: '#b0392b', plume: null, weapon: 'serpent',
    brow: 'angry', eye: 'round', mouth: 'opengrin',
    beard: 'bushy', beardCol: '#181208'
  },
  zhaoyun: {     // 赵云：银白盔 + 单颗红绒球，白净年轻，手持龙胆亮银剑
    skin: '#ffe6c4', armor: '#cfe0f2', armor2: '#eef4fb', trim: '#8fb4dd',
    hat: 'helmet', hatCol: '#d6e6f5', bandCol: '#8fb4dd', plume: '#e0483c',
    plumeStyle: 'ball', weapon: 'sword',
    brow: 'normal', eye: 'normal', mouth: 'smile',
    beard: 'none', beardCol: '#000'
  },
  machao: {      // 马超（锦马超）：狮盔 + 两根雉翎 + 金色兽面抹额，手持红缨枪
    skin: '#ffdbb4', armor: '#4f6896', armor2: '#6d86b6', trim: '#f0b429',
    hat: 'helmet', hatCol: '#3b4d70', bandCol: '#f0b429', plume: '#f4f7fb',
    plumeStyle: 'feather', weapon: 'spear',
    brow: 'sharp', eye: 'normal', mouth: 'confident',
    beard: 'none', beardCol: '#000'
  },
  huangzhong: {  // 黄忠：老将，白发白眉长白髾，背弓拿箭
    skin: '#f0cfb0', armor: '#9a8f7a', armor2: '#b3a88f', trim: '#d9a441',
    hat: 'helmet', hatCol: '#aeb4b8', bandCol: '#d9a441', plume: '#f2f2f2', weapon: 'bow',
    brow: 'white', eye: 'narrow', mouth: 'line',
    beard: 'long', beardCol: '#f2f2f2'
  },
  bing: {        // 小兵：褐色软帽 + 红绒球，憨厚圆脸
    skin: '#ffd9b0', armor: '#8b5e34', armor2: '#a5733f', trim: '#c0392b',
    hat: 'cap', hatCol: '#8b5e34', plume: '#d1362f',
    brow: 'thin', eye: 'dot', mouth: 'smile',
    beard: 'none', beardCol: '#000'
  }
};

/* ---------- 通用部件 ---------- */
function armor(c) {
  return '<path d="M16 100 Q18 76 50 76 Q82 76 84 100 Z" fill="' + c.armor +
    '" stroke="' + INK + '" stroke-width="3.2" stroke-linejoin="round"/>' +
    '<path d="M30 76 Q50 84 70 76 L70 82 Q50 90 30 82 Z" fill="' + c.armor2 +
    '" stroke="' + INK + '" stroke-width="2" opacity=".85"/>';
}
function earsNeck(c) {
  return '<rect x="43" y="60" width="14" height="16" rx="5" fill="' + shade(c.skin,-14) +
    '" stroke="' + INK + '" stroke-width="2.6"/>' +
    '<ellipse cx="25" cy="49" rx="4.6" ry="7" fill="' + c.skin + '" stroke="' + INK + '" stroke-width="2.6"/>' +
    '<ellipse cx="75" cy="49" rx="4.6" ry="7" fill="' + c.skin + '" stroke="' + INK + '" stroke-width="2.6"/>';
}
function head(c) {
  return '<ellipse cx="50" cy="46" rx="25" ry="25.5" fill="' + c.skin +
    '" stroke="' + INK + '" stroke-width="3.4"/>';
}
function cheeks(c) {
  if (c.beard !== 'none') return '';
  return '<circle cx="34" cy="55" r="4.4" fill="#ff9aa8" opacity=".55"/>' +
    '<circle cx="66" cy="55" r="4.4" fill="#ff9aa8" opacity=".55"/>';
}

/* ---------- 头饰：皇冠 / 盔 / 巾 / 帽 ---------- */
function headwear(c) {
  if (c.hat === 'crown') {
    // 曹操：金色国王皇冠（三尖 + 宝石），下压额带
    var gold = c.hatCol, bd = c.bandCol || c.trim, gem = c.gem || '#d1362f';
    return '<path d="M27 41 L29 15 L39 30 L50 11 L61 30 L71 15 L73 41 Z" fill="' + gold +
      '" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/>' +
      '<path d="M25 38 Q50 32 75 38 L75 45 Q50 39 25 45 Z" fill="' + bd +
      '" stroke="' + INK + '" stroke-width="2.4"/>' +
      '<circle cx="29" cy="14" r="3" fill="' + gem + '" stroke="' + INK + '" stroke-width="1.8"/>' +
      '<circle cx="50" cy="10" r="3.4" fill="' + gem + '" stroke="' + INK + '" stroke-width="1.8"/>' +
      '<circle cx="71" cy="14" r="3" fill="' + gem + '" stroke="' + INK + '" stroke-width="1.8"/>' +
      '<circle cx="50" cy="42" r="2.8" fill="#3aa0ff" stroke="' + INK + '" stroke-width="1.6"/>';
  }
  if (c.hat === 'helmet') {
    var band = c.bandCol || c.trim;
    var base = '<path d="M23 40 Q23 15 50 15 Q77 15 77 40 Z" fill="' + c.hatCol +
      '" stroke="' + INK + '" stroke-width="3.2" stroke-linejoin="round"/>' +
      '<path d="M22 37 Q50 29 78 37 L78 44 Q50 36 22 44 Z" fill="' + band +
      '" stroke="' + INK + '" stroke-width="2.4"/>';
    if (c.plumeStyle === 'feather') {
      // 马超：两根长长的雉鸡翎向后飘扬 + 额前金色兽面抹额
      var fe = function (flip) {
        var s = flip ? -1 : 1, cx = 50 + 16 * s, x1 = cx, y1 = 17,
            cpx = cx + 14 * s, cpy = 2, x2 = cx + 30 * s, y2 = -1;
        return '<path d="M' + x1 + ' ' + y1 + ' Q' + cpx + ' ' + cpy + ' ' + x2 + ' ' + y2 + '" '
          + 'fill="none" stroke="' + INK + '" stroke-width="5.2" stroke-linecap="round"/>'
          + '<path d="M' + x1 + ' ' + y1 + ' Q' + cpx + ' ' + cpy + ' ' + x2 + ' ' + y2 + '" '
          + 'fill="none" stroke="' + c.plume + '" stroke-width="2.6" stroke-linecap="round"/>';
      };
      return base + fe(false) + fe(true) +
        '<circle cx="50" cy="20" r="4" fill="' + c.trim + '" stroke="' + INK + '" stroke-width="2.2"/>' +
        // 兽面：两个小眼睛
        '<circle cx="46.5" cy="40" r="1.7" fill="' + INK + '"/>' +
        '<circle cx="53.5" cy="40" r="1.7" fill="' + INK + '"/>';
    }
    // 赵云（默认 ball）：盔顶红绒球 + 短红缨
    return base +
      '<path d="M46 15 Q50 6 54 15" stroke="' + c.plume + '" stroke-width="3" fill="none" stroke-linecap="round"/>' +
      '<circle cx="50" cy="12" r="5" fill="' + c.plume + '" stroke="' + INK + '" stroke-width="2.4"/>' +
      '<circle cx="50" cy="22" r="2.4" fill="' + c.trim + '" stroke="' + INK + '" stroke-width="1.6"/>';
  }
  if (c.hat === 'band') { // 软巾/头带 + 顶部发髻
    return '<path d="M26 33 Q50 24 74 33 L74 41 Q50 33 26 41 Z" fill="' + c.hatCol +
      '" stroke="' + INK + '" stroke-width="2.8" stroke-linejoin="round"/>' +
      '<path d="M44 25 Q50 18 56 25 Q52 27 50 27 Q48 27 44 25 Z" fill="' + c.hatCol +
      '" stroke="' + INK + '" stroke-width="2.4"/>' +
      '<circle cx="50" cy="34" r="3.4" fill="' + c.trim + '" stroke="' + INK + '" stroke-width="2"/>';
  }
  // cap：小兵软帽 + 绒球
  return '<path d="M27 34 Q27 17 50 17 Q73 17 73 34 Z" fill="' + c.hatCol +
    '" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/>' +
    '<path d="M24 34 Q50 28 76 34 L76 39 Q50 34 24 39 Z" fill="' + shade(c.hatCol,-16) +
    '" stroke="' + INK + '" stroke-width="2.2"/>' +
    '<circle cx="50" cy="16" r="4.6" fill="' + c.plume + '" stroke="' + INK + '" stroke-width="2.2"/>';
}
function plume(c) {
  if (!c.plume || c.hat === 'band') return '';
  return '';
}

/* ---------- 眉毛 ---------- */
function brows(c) {
  var col = c.brow === 'white' ? '#f2f2f2' : '#20160c';
  var w = c.brow === 'thick' || c.brow === 'angry' ? 5 : c.brow === 'thin' ? 2.6 : 3.8;
  if (c.brow === 'angry') {
    return '<path d="M31 40 L46 44" stroke="' + col + '" stroke-width="5.4" stroke-linecap="round"/>' +
      '<path d="M69 40 L54 44" stroke="' + col + '" stroke-width="5.4" stroke-linecap="round"/>';
  }
  if (c.brow === 'white') {
    return '<path d="M32 40 Q38 37 45 40" stroke="' + col + '" stroke-width="5" stroke-linecap="round"/>' +
      '<path d="M55 40 Q62 37 68 40" stroke="' + col + '" stroke-width="5" stroke-linecap="round"/>';
  }
  if (c.brow === 'sharp') { // 马超：英气斜扬剑眉
    return '<path d="M31 44 L46 38" stroke="' + col + '" stroke-width="4.6" stroke-linecap="round"/>' +
      '<path d="M54 38 L69 44" stroke="' + col + '" stroke-width="4.6" stroke-linecap="round"/>';
  }
  return '<path d="M32 40 Q38 37.5 45 40" stroke="' + col + '" stroke-width="' + w + '" stroke-linecap="round"/>' +
    '<path d="M55 40 Q62 37.5 68 40" stroke="' + col + '" stroke-width="' + w + '" stroke-linecap="round"/>';
}

/* ---------- 眼睛 ---------- */
function eyes(c) {
  var e = c.eye;
  if (e === 'narrow') { // 眯眼（奸/老）
    return '<path d="M33 49 Q40 52 47 49" stroke="' + INK + '" stroke-width="3.4" fill="none" stroke-linecap="round"/>' +
      '<path d="M53 49 Q60 52 67 49" stroke="' + INK + '" stroke-width="3.4" fill="none" stroke-linecap="round"/>';
  }
  if (e === 'phoenix') { // 丹凤眼（上挑）
    return '<path d="M33 51 Q40 46 47 50" stroke="' + INK + '" stroke-width="3.4" fill="none" stroke-linecap="round"/>' +
      '<path d="M53 50 Q60 46 67 51" stroke="' + INK + '" stroke-width="3.4" fill="none" stroke-linecap="round"/>' +
      eyeDot(40, 51) + eyeDot(60, 51);
  }
  if (e === 'round') { // 圆瞪眼
    return '<circle cx="40" cy="50" r="6.2" fill="#fff" stroke="' + INK + '" stroke-width="2.6"/>' +
      '<circle cx="60" cy="50" r="6.2" fill="#fff" stroke="' + INK + '" stroke-width="2.6"/>' +
      '<circle cx="40" cy="50.5" r="3.1" fill="' + INK + '"/>' +
      '<circle cx="60" cy="50.5" r="3.1" fill="' + INK + '"/>' +
      glint(42, 48) + glint(62, 48);
  }
  if (e === 'dot') { // 小豆眼（兵）
    return eyeDot(40, 50) + eyeDot(60, 50) + glint(41, 48.5) + glint(61, 48.5);
  }
  // normal
  return '<ellipse cx="40" cy="50" rx="3.6" ry="4.4" fill="' + INK + '"/>' +
    '<ellipse cx="60" cy="50" rx="3.6" ry="4.4" fill="' + INK + '"/>' +
    glint(41.4, 48.2) + glint(61.4, 48.2);
}
function eyeDot(x, y) { return '<circle cx="' + x + '" cy="' + y + '" r="3.2" fill="' + INK + '"/>'; }
function glint(x, y) { return '<circle cx="' + x + '" cy="' + y + '" r="1.1" fill="#fff"/>'; }

/* ---------- 鼻 / 嘴 ---------- */
function nose() {
  return '<path d="M50 53 Q47.5 57 50.5 58.5" stroke="' + INK + '" stroke-width="2.2" fill="none" stroke-linecap="round"/>';
}
function mouth(c) {
  var m = c.mouth;
  if (m === 'smirk') return '<path d="M43 62 Q50 66 58 61" stroke="' + INK + '" stroke-width="2.8" fill="none" stroke-linecap="round"/>';
  if (m === 'line') return '<path d="M44 63 Q50 65 56 63" stroke="' + INK + '" stroke-width="2.6" fill="none" stroke-linecap="round"/>';
  if (m === 'opengrin') return '<path d="M41 60 Q50 69 59 60 Q50 64 41 60 Z" fill="#7a2b34" stroke="' + INK + '" stroke-width="2.2" stroke-linejoin="round"/>';
  if (m === 'confident') return '<path d="M41 62 Q49 65 58 59" stroke="' + INK + '" stroke-width="3" fill="none" stroke-linecap="round"/>';
  return '<path d="M43 61 Q50 66 57 61" stroke="' + INK + '" stroke-width="2.8" fill="none" stroke-linecap="round"/>'; // smile
}

/* ---------- 胡须 ---------- */
function beard(c) {
  if (c.beard === 'none') return '';
  var col = c.beardCol;
  if (c.beard === 'goatee') { // 八字须 + 山羊胡
    return '<path d="M40 59 Q45 62 50 60 Q55 62 60 59" stroke="' + col + '" stroke-width="2.4" fill="none" stroke-linecap="round"/>' +
      '<path d="M45 65 Q50 74 55 65 Q52 70 50 70 Q48 70 45 65 Z" fill="' + col + '" stroke="' + INK + '" stroke-width="1.6"/>';
  }
  if (c.beard === 'long') { // 垂胸长髯
    return '<path d="M30 56 Q28 74 38 86 Q50 92 62 86 Q72 74 70 56 Q64 68 50 69 Q36 68 30 56 Z" fill="' + col +
      '" stroke="' + INK + '" stroke-width="2.4" stroke-linejoin="round"/>' +
      '<path d="M41 58 Q45 61 50 60 Q55 61 59 58" stroke="' + col + '" stroke-width="2.6" fill="none" stroke-linecap="round"/>';
  }
  if (c.beard === 'bushy') { // 络腮胡（炸毛）
    return '<path d="M28 54 Q26 66 34 72 Q42 78 50 78 Q58 78 66 72 Q74 66 72 54 Q64 66 50 66 Q36 66 28 54 Z" fill="' + col +
      '" stroke="' + INK + '" stroke-width="2.4" stroke-linejoin="round"/>' +
      '<path d="M38 57 Q44 60 50 59 Q56 60 62 57" stroke="' + col + '" stroke-width="3" fill="none" stroke-linecap="round"/>';
  }
  return '';
}

/* ---------- 颜色微暗 ---------- */
function shade(hex, amt) {
  var c = hex.replace('#', '');
  if (c.length === 3) c = c[0]+c[0]+c[1]+c[1]+c[2]+c[2];
  var r = clamp(parseInt(c.substr(0,2),16)+amt), g = clamp(parseInt(c.substr(2,2),16)+amt), b = clamp(parseInt(c.substr(4,2),16)+amt);
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}
function clamp(v) { return Math.max(0, Math.min(255, v)); }

/* ---------- 兵器（斜倚右肩，标志身份）---------- */
/* 通用：先描深色粗外轮，再叠亮色内芯，保持卡通贴纸风 */
function shaft(x1, y1, x2, y2, col, w) {
  return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 +
    '" stroke="' + INK + '" stroke-width="' + (w + 2.6) + '" stroke-linecap="round"/>' +
    '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 +
    '" stroke="' + col + '" stroke-width="' + w + '" stroke-linecap="round"/>';
}
function weapon(c) {
  var w = c.weapon;
  if (!w) return '';
  // 兵器统一靠人物右肩外侧，刃头高过头盔，画在最前层，避免被头/盔遮挡
  if (w === 'blade') { // 关羽·青龙偃月刀：长柄 + 月牙大刃（右上）
    return '<g>' + shaft(93, 96, 87, 32, '#8a5a2b', 3.4) +
      // 月牙形阔刃，向上高过头盔
      '<path d="M87 32 Q76 30 72 16 Q71 7 78 4 Q79 16 86 21 Q95 26 92 33 Z" '
      + 'fill="#dfe6ef" stroke="' + INK + '" stroke-width="2.6" stroke-linejoin="round"/>' +
      '<path d="M78 8 Q81 14 85 18" stroke="#8fb4dd" stroke-width="1.8" fill="none" stroke-linecap="round"/>' +
      // 刀柄金环
      '<circle cx="87" cy="34" r="2.6" fill="#f0b429" stroke="' + INK + '" stroke-width="1.6"/></g>';
  }
  if (w === 'serpent') { // 张飞·丈八蛇矛：长柄 + 波浪蛇形矛头（右上）
    return '<g>' + shaft(94, 96, 89, 34, '#6b4a2b', 3.2) +
      // 蛇形矛头：起伏的波浪刃
      '<path d="M89 34 Q84 30 86 23 Q88 17 84 11 Q82 6 87 3 Q92 9 90 16 Q88 22 92 28 Q94 32 89 34 Z" '
      + 'fill="#dfe6ef" stroke="' + INK + '" stroke-width="2.4" stroke-linejoin="round"/>' +
      '<path d="M86 7 Q89 14 87 21 Q86 27 89 31" stroke="#8fb4dd" stroke-width="1.5" fill="none" stroke-linecap="round"/>' +
      '<circle cx="89" cy="35" r="2.2" fill="#f0b429" stroke="' + INK + '" stroke-width="1.5"/></g>';
  }
  if (w === 'sword') { // 赵云·龙胆亮银剑：细长剑身 + 金护手 + 红缨（贴右肩外侧）
    return '<g>' + shaft(91, 94, 88, 40, '#e9f1fa', 3) +
      // 剑尖
      '<path d="M88 40 L84 30 L88 21 L92 30 Z" fill="#f4f8fc" stroke="' + INK + '" stroke-width="2" stroke-linejoin="round"/>' +
      // 护手
      '<path d="M82 45 L94 40" stroke="#f0b429" stroke-width="3.6" stroke-linecap="round"/>' +
      '<path d="M82 45 L94 40" stroke="' + INK + '" stroke-width="1.2" stroke-linecap="round" opacity=".6"/>' +
      // 剑首红缨
      '<circle cx="91" cy="94" r="2.8" fill="#e0483c" stroke="' + INK + '" stroke-width="1.6"/></g>';
  }
  if (w === 'spear') { // 马超·红缨枪：长枪杆 + 菱形枪头 + 枪头下红缨（右上高过头盔）
    return '<g>' + shaft(94, 96, 90, 26, '#cfd6e2', 3.2) +
      // 枪头（菱形尖）
      '<path d="M90 26 L86 15 L90 5 L94 15 Z" fill="#eef3fa" stroke="' + INK + '" stroke-width="2.2" stroke-linejoin="round"/>' +
      // 红缨（枪头下几束）
      '<path d="M90 28 Q85 32 83 39 M90 28 Q90 35 89 42 M90 28 Q95 32 97 38" '
      + 'stroke="#e0483c" stroke-width="2.6" fill="none" stroke-linecap="round"/>' +
      '<circle cx="90" cy="27" r="2.2" fill="#b0392b" stroke="' + INK + '" stroke-width="1.4"/></g>';
  }
  if (w === 'bow') { // 黄忠·弓箭：弯弓 + 弓弦 + 斜搭一箭（贴右侧）
    return '<g>' +
      // 弓臂（拉开的 C 形）
      '<path d="M83 20 Q99 52 83 84" fill="none" stroke="' + INK + '" stroke-width="5" stroke-linecap="round"/>' +
      '<path d="M83 20 Q99 52 83 84" fill="none" stroke="#8a5a2b" stroke-width="2.8" stroke-linecap="round"/>' +
      // 弓弦
      '<line x1="83" y1="20" x2="83" y2="84" stroke="' + INK + '" stroke-width="1.4"/>' +
      '<line x1="83" y1="20" x2="83" y2="84" stroke="#d9d9d9" stroke-width="0.8"/>' +
      // 箭（斜搭，箭头朝左上）
      shaft(96, 66, 78, 44, '#f2f2f2', 1.8) +
      '<path d="M78 44 l-4 -1 2 4 z" fill="#b0392b" stroke="' + INK + '" stroke-width="1.2" stroke-linejoin="round"/>' +
      '</g>';
  }
  return '';
}

/* ---------- 组合出完整头像 ---------- */
function build(c) {
  return '<svg class="face-svg" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" ' +
    'xmlns="http://www.w3.org/2000/svg" role="img">' +
    armor(c) + earsNeck(c) + head(c) + cheeks(c) + headwear(c) +
    brows(c) + eyes(c) + nose() + mouth(c) + beard(c) + plume(c) + weapon(c) +
    '</svg>';
}

function face(key) {
  var c = CFG[key] || CFG.bing;
  return build(c);
}

window.HRDF = { face: face, CFG: CFG };
})();
