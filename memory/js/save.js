/* =========================================================
   1) 存档 / 设置 / 音效 / 语音鼓励
   纯本地：localStorage + WebAudio 合成音 + SpeechSynthesis
   ========================================================= */
(function () {
'use strict';
var KEY = 'mm.save.v1';

function blank() {
  return {
    v: 1, coins: 0, theme: 'animal', size: 'easy',
    grades: [1],          // 课本主题选中的年级（可多选）
    sound: true, voice: true,
    cleared: {},         // 各主题×难度通关次数 { 'animal|easy': n }
    best: {},            // 各主题×难度最佳翻牌次数 { 'animal|easy': n }
    bestTime: {},        // 各主题×难度最佳用时 { 'animal|easy': sec }
    medals: 0,           // 零求助通关勋章
    streak: 0,           // 连续零求助
    bestStreak: 0,
    totalPairs: 0,       // 累计配上多少对
    seenTip: 0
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
    d.cleared = d.cleared || {}; d.best = d.best || {}; d.bestTime = d.bestTime || {};
    S = d;
    if (!S.grades || !S.grades.length) S.grades = [1];
  } catch (e) {}
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
load();

function totalDone() {
  var n = 0; for (var k in S.cleared) n += S.cleared[k] || 0; return n;
}

/* ---------------- 音效：WebAudio 现场合成，无需音频文件 ---------------- */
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
  tap:   function () { tone(720, 0.05, 'square', 0.05); },
  turn:  function () { tone(600, 0.06, 'triangle', 0.10, 0, 820); },
  back:  function () { tone(420, 0.07, 'triangle', 0.09, 0, 300); },
  pair:  function (n) { var f = 700 + Math.min(n || 0, 6) * 70; tone(f, 0.1, 'triangle', 0.15, 0, f * 1.5); },
  fail:  function () { tone(220, 0.1, 'sine', 0.06, 0, 180); },
  bad:   function () { tone(200, 0.14, 'sawtooth', 0.07, 0, 130); },
  start: function () { [392, 523, 659].forEach(function (f, i) { tone(f, 0.14, 'triangle', 0.15, i * 0.1); }); },
  hint:  function () { tone(980, 0.1, 'sine', 0.12, 0, 1480); },
  peek:  function () { [880, 1180].forEach(function (f, i) { tone(f, 0.09, 'sine', 0.1, i * 0.08); }); },
  coin:  function () { [1046, 1568].forEach(function (f, i) { tone(f, 0.12, 'square', 0.09, i * 0.07); }); },
  win:   function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.2, 'triangle', 0.16, i * 0.11); }); },
  medal: function () { [659, 880, 1175, 1568, 2093].forEach(function (f, i) { tone(f, 0.16, 'triangle', 0.14, i * 0.09); }); }
};
function play(name, arg) { if (S.sound && SFX[name]) SFX[name](arg || 0); }

/* ---------------- 语音：浏览器自带中文朗读 ---------------- */
var VO = { ok: false, init: false, voice: null, score: -1 };
function voiceInit() {
  if (VO.init) return; VO.init = true;
  try { VO.ok = !!(window.speechSynthesis && window.SpeechSynthesisUtterance); if (VO.ok) pickVoice(); } catch (e) { VO.ok = false; }
}
/* 只要普通话：系统里常混着 zh-HK（粤语）这类声音，选了它读出来就不是这几个字 */
function voiceScore(v) {
  var l = (v.lang || '').toLowerCase().replace(/_/g, '-');
  var n = (v.name || '').toLowerCase();
  if (l.indexOf('zh-hk') === 0 || l.indexOf('zh-mo') === 0 || /yue|cantones|粤语|广东话/.test(n)) return -1;
  var isZh = l.indexOf('zh') === 0 || l.indexOf('cmn') === 0 || /chinese|中文|普通话|mandarin/.test(n);
  if (!isZh) return -1;
  var s = 0;
  if (l === 'zh-cn' || l === 'zh-hans' || l === 'zh-hans-cn' || l === 'cmn-hans-cn') s += 40;
  else if (l.indexOf('zh-hans') === 0 || l.indexOf('cmn') === 0) s += 28;
  else if (l.indexOf('zh') === 0) s += 8;
  if (/huihui|xiaoxiao|yunxi|yunyang|yunjian|kangkang|tingting|lili/.test(n)) s += 12;
  if (/chinese|中文|普通话|mandarin/.test(n)) s += 6;
  if (v.localService) s += 5;      /* 离线也能读：file:// 直接打开时不依赖联网合成音 */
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
    /* 声音表异步加载，后一次可能更全，只往更好的方向换 */
    if (best && bs > VO.score) { VO.voice = best; VO.score = bs; }
  } catch (e) {}
}
var saySeq = 0, sayTimer = null;
function say(text) {
  voiceInit(); if (!VO.ok || !S.voice) return;
  text = String(text == null ? '' : text).replace(/[《》〈〉「」『』“”‘’'"]/g, '').trim();
  if (!text) return;
  var my = ++saySeq;
  if (sayTimer) { clearTimeout(sayTimer); sayTimer = null; }
  try {
    pickVoice();
    var go = function () {
      sayTimer = null;
      if (my !== saySeq) return;
      try {
        /* 正在读时 cancel 紧接着 speak 常念不出新内容，先停下再隔一会儿开口 */
        if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel();
        var u = new SpeechSynthesisUtterance(text);
        if (VO.voice) u.voice = VO.voice;
        u.lang = 'zh-CN'; u.rate = 0.95; u.pitch = 1.4; u.volume = 1;
        speechSynthesis.speak(u);
      } catch (e) {}
    };
    if (speechSynthesis.speaking || speechSynthesis.pending) {
      try { speechSynthesis.cancel(); } catch (e) {}
      sayTimer = setTimeout(go, 120);
    } else go();
  } catch (e) {}
}
function stopSay() {
  saySeq++;
  if (sayTimer) { clearTimeout(sayTimer); sayTimer = null; }
  try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) {}
}
if (window.speechSynthesis && window.speechSynthesis.onvoiceschanged !== undefined) {
  try { window.speechSynthesis.onvoiceschanged = pickVoice; } catch (e) {}
}

window.MM = {
  S: S, save: save, blank: blank, totalDone: totalDone,
  play: play, say: say, stopSay: stopSay, actx: actx, voiceInit: voiceInit
};
})();
