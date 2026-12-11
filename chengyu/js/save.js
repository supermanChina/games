/* =========================================================
   1) 存档 / 音效 / 语音鼓励
   纯本地：localStorage + WebAudio 合成音 + SpeechSynthesis
   ========================================================= */
(function () {
'use strict';
var KEY = 'cy.save.v1';

function blank() {
  return {
    v: 1,
    coins: 0,            // 智慧星星
    sound: true,
    voice: true,
    games: 0,            // 玩过几局
    totalLinked: 0,      // 累计接出多少条成语
    bestCount: 0,        // 单局最多接几条
    medals: 0,           // 达标次数
    streak: 0,           // 连续“零求助”通关
    bestStreak: 0,
    learned: {},         // 看过讲解的成语 { 成语: 1 }
    goalTime: 300,       // 上次设置：限时（秒）
    goalCount: 8         // 上次设置：目标条数
  };
}
var S = blank();

function load() {
  try {
    var raw = localStorage.getItem(KEY);
    if (!raw) return;
    var o = JSON.parse(raw);
    if (!o || o.v !== 1) return;
    var d = blank();
    for (var k in d) if (o[k] !== undefined && o[k] !== null) d[k] = o[k];
    d.learned = d.learned || {};
    S = d;
  } catch (e) {}
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
load();

/* 已学过讲解的成语个数 */
function learnedCount() {
  var n = 0; for (var k in S.learned) n++; return n;
}
/* 标记某条成语已学过 */
function markLearned(w) {
  if (!w || S.learned[w]) return false;
  S.learned[w] = 1; save(); return true;
}

/* ---------------- 音效：WebAudio 现场合成，不需要音频文件 ---------------- */
var AC = null;
function actx() {
  if (AC) return AC;
  try { var C = window.AudioContext || window.webkitAudioContext; if (C) AC = new C(); } catch (e) { AC = null; }
  return AC;
}
function tone(freq, dur, type, vol, delay, to) {
  var c = actx(); if (!c) return;
  try {
    if (c.state === 'suspended' && c.resume) c.resume();
    var t0 = c.currentTime + (delay || 0);
    var o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.16, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(c.destination); o.start(t0); o.stop(t0 + dur + 0.02);
  } catch (e) {}
}
var SFX = {
  tap:   function () { tone(680, 0.05, 'square', 0.05); },
  good:  function () { tone(660, 0.09, 'triangle', 0.15, 0, 990); },
  great: function (n) { var f = 660 + Math.min(n, 8) * 60; tone(f, 0.1, 'triangle', 0.15, 0, f * 1.5); },
  bad:   function () { tone(200, 0.16, 'sawtooth', 0.08, 0, 130); },
  hint:  function () { tone(980, 0.1, 'sine', 0.12, 0, 1480); },
  jump:  function () { [520, 700, 880].forEach(function (f, i) { tone(f, 0.08, 'triangle', 0.1, i * 0.06); }); },
  start: function () { [392, 523, 659].forEach(function (f, i) { tone(f, 0.14, 'triangle', 0.15, i * 0.1); }); },
  tick:  function () { tone(1200, 0.04, 'square', 0.05); },
  coin:  function () { [1046, 1568].forEach(function (f, i) { tone(f, 0.12, 'square', 0.09, i * 0.07); }); },
  win:   function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.2, 'triangle', 0.16, i * 0.11); }); },
  medal: function () { [659, 880, 1175, 1568, 2093].forEach(function (f, i) { tone(f, 0.16, 'triangle', 0.14, i * 0.09); }); }
};
function play(name, arg) { if (S.sound && SFX[name]) SFX[name](arg || 0); }

/* ---------------- 语音：浏览器自带中文朗读，关键时刻鼓励 ---------------- */
var VO = { ok: false, init: false, voice: null, score: -1 };
function voiceInit() {
  if (VO.init) return; VO.init = true;
  try { VO.ok = !!(window.speechSynthesis && window.SpeechSynthesisUtterance); if (VO.ok) pickVoice(); } catch (e) { VO.ok = false; }
}
/* 给声音打分：只要普通话（zh-CN / zh-Hans / cmn）。
   系统里常混着 zh-TW、zh-HK（粤语）这类声音，选了它读出来就不是这几个字，
   所以先把粤语排掉，再按“简体普通话 > 其它中文 > 名字里带中文”排序。 */
function voiceScore(v) {
  var l = (v.lang || '').toLowerCase().replace(/_/g, '-');
  var n = (v.name || '').toLowerCase();
  if (l.indexOf('zh-hk') === 0 || l.indexOf('zh-mo') === 0 || /yue|cantones|粤语|广东话/.test(n)) return -1;
  var isZh = l.indexOf('zh') === 0 || l.indexOf('cmn') === 0 || /chinese|中文|普通话|mandarin/.test(n);
  if (!isZh) return -1;
  var s = 0;
  if (l === 'zh-cn' || l === 'zh-hans' || l === 'zh-hans-cn' || l === 'cmn-hans-cn') s += 40;
  else if (l.indexOf('zh-hans') === 0 || l.indexOf('cmn') === 0) s += 28;
  else if (l.indexOf('zh') === 0) s += 8;                       // zh-TW 之类只做备选
  if (/huihui|xiaoxiao|yunxi|yunyang|yunjian|yunhao|kangkang|tingting|ting-ting|lili|xiaoyi/.test(n)) s += 12;
  if (/chinese|中文|普通话|mandarin/.test(n)) s += 6;
  if (v.localService) s += 5;      // 离线也能读：file:// 直接打开时不依赖联网的合成音
  if (v['default']) s += 2;
  return s;
}
function pickVoice() {
  try {
    var vs = speechSynthesis.getVoices() || [];
    var best = null, bs = -1;
    for (var i = 0; i < vs.length; i++) {
      var s = voiceScore(vs[i]);
      if (s > bs) { bs = s; best = vs[i]; }
    }
    // 声音表是异步加载的，后一次可能更全，所以只往更好的方向换
    if (best && bs > VO.score) { VO.voice = best; VO.score = bs; }
  } catch (e) {}
}
/* 「读给我听」等朗读统一走这里：先把会被念错的标点清理掉，再分成短句 */
function sayClean(t) {
  t = String(t == null ? '' : t);
  t = t.replace(/[《》〈〉「」『』“”‘’'"]/g, '');
  t = t.replace(/[（）()\[\]【】—…·、]/g, '，');
  t = t.replace(/[\r\n\t]+/g, '，');
  t = t.replace(/，+/g, '，');
  t = t.replace(/，(?=[，。！？；：])/g, '');
  t = t.replace(/^[，。！？；：]+/, '');
  t = t.replace(/[\u3000\s]+/g, ' ').replace(/^ | $/g, '');
  return t.replace(/，+$/, '。');
}
/* 长句子分成短句：浏览器读长文本容易中途停下来，分成短句才念得完整 */
function sayChunks(text) {
  var t = sayClean(text);
  if (!t) return [];
  var out = [], cur = '';
  for (var i = 0; i < t.length; i++) {
    var ch = t.charAt(i), code = t.charCodeAt(i);
    cur += ch;
    /* 正好切在 emoji 中间会读乱，所以高代理位不切 */
    if (('。！？；'.indexOf(ch) >= 0 && cur.length >= 10) ||
        (cur.length >= 40 && !(code >= 0xD800 && code <= 0xDBFF))) {
      out.push(cur); cur = '';
    }
  }
  if (cur) out.push(cur);
  return out;
}
var saySeq = 0, sayWatch = null, sayTimer = null;
function stopWatch() { if (sayWatch) { clearInterval(sayWatch); sayWatch = null; } }
function stopTimer() { if (sayTimer) { clearTimeout(sayTimer); sayTimer = null; } }
function say(text) {
  voiceInit(); if (!VO.ok || !S.voice) return;
  var list = sayChunks(text);
  if (!list.length) return;
  var my = ++saySeq;                      // 只认最后一次请求，免得几条成语的话混在一起
  stopTimer(); stopWatch();               // 连得很快时，前一次还没开口的直接作废
  try {
    pickVoice();                           // 声音表异步加载，多试几次才选得到好的
    var start = function () {
      sayTimer = null;
      if (my !== saySeq) return;
      try {
        speechSynthesis.cancel();
        for (var i = 0; i < list.length; i++) {
          var u = new SpeechSynthesisUtterance(list[i]);
          if (VO.voice) u.voice = VO.voice;
          u.lang = 'zh-CN'; u.rate = 0.92; u.pitch = 1.4; u.volume = 1;
          speechSynthesis.speak(u);
        }
        /* Chrome 读长一段会自己默默停下来，定时 push 一下才念得完 */
        sayWatch = setInterval(function () {
          try {
            if (my !== saySeq || (!speechSynthesis.speaking && !speechSynthesis.pending)) stopWatch();
            else speechSynthesis.resume();
          } catch (e) { stopWatch(); }
        }, 6000);
      } catch (e) {}
    };
    /* 正在读的时候 cancel() 紧接着 speak() 常常念不出新内容，
       所以先停下、隔一小会儿再重新开口 */
    if (speechSynthesis.speaking || speechSynthesis.pending) {
      try { speechSynthesis.cancel(); } catch (e) {}
      sayTimer = setTimeout(start, 120);
    } else {
      start();
    }
  } catch (e) {}
}
function stopSay() {
  saySeq++;
  stopTimer(); stopWatch();
  try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) {}
}
if (window.speechSynthesis && window.speechSynthesis.onvoiceschanged !== undefined) {
  try { window.speechSynthesis.onvoiceschanged = pickVoice; } catch (e) {}
}

window.CYS = {
  S: S, save: save, blank: blank,
  learnedCount: learnedCount, markLearned: markLearned,
  play: play, say: say, stopSay: stopSay, actx: actx, voiceInit: voiceInit
};
})();
