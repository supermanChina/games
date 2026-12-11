/* =========================================================
   算 24 · 存档 / 设置 / 音效 / 语音鼓励
   纯本地：localStorage + WebAudio 合成音 + SpeechSynthesis
   语音按合集修复版：只选普通话声音、cancel 后延迟开口、可 stopSay
   ========================================================= */
(function () {
'use strict';
var KEY = 't24.save.v1';

function blank() {
  return {
    v: 1, energy: 40, face: 'kid', skin: 'candy', level: 'sprout',
    sound: true, voice: true,
    wins: 0,             // 算对 24 的题数
    bestSteps: {},       // 各难度最少步数记录 { 'sprout': 3 }（4 张牌恒定，主要看用时）
    bestTime: {},        // 各难度最快用时 { 'sprout': sec }
    daily: {},           // 每日一题完成记录 { '2026-12-11': 1 }
    dailyStreak: 0,      // 连续完成每日一题天数
    dailyLast: '',
    medals: 0,           // 零求助勋章
    streak: 0,           // 连续零求助
    bestStreak: 0,
    solved: 0,           // 累计自己算对的步数（不含提示步）
    totalMerges: 0,      // 累计合成次数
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
    S.bestSteps = S.bestSteps || {}; S.bestTime = S.bestTime || {}; S.daily = S.daily || {};
    S = d;
  } catch (e) {}
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
load();

/* 已算对的题数（用来解锁小老师头像） */
function levelsCleared() { return S.wins || 0; }
function levelCleared(id) { return !!S.bestTime[id]; }
/* 能量上限随进度慢慢涨，鼓励多玩 */
function energyCap() { return 40 + Math.min(40, (S.wins || 0) * 2); }
function addEnergy(n) {
  S.energy = Math.max(0, Math.min(energyCap(), (S.energy || 0) + n));
}
/* 每日一题：今天这道是否已经算过 */
function dailyDone(seed) { return !!S.daily[seed]; }
function markDaily(seed, todayKey) {
  if (S.daily[seed]) return false;
  S.daily[seed] = 1;
  if (S.dailyLast === yesterdayOf(todayKey)) S.dailyStreak = (S.dailyStreak || 0) + 1;
  else S.dailyStreak = 1;
  S.dailyLast = todayKey;
  return true;
}
function yesterdayOf(key) {
  var p = String(key).split('-');
  var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  d.setDate(d.getDate() - 1);
  var m = d.getMonth() + 1, day = d.getDate();
  return d.getFullYear() + '-' + (m < 10 ? '0' + m : m) + '-' + (day < 10 ? '0' + day : day);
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
  tap:    function () { tone(720, 0.05, 'square', 0.05); },
  pick:   function () { tone(560, 0.05, 'triangle', 0.07, 0, 640); },
  merge:  function (n) { var f = 520 + Math.min(n || 0, 6) * 60; tone(f, 0.12, 'triangle', 0.14, 0, f * 1.4); },
  bad:    function () { tone(180, 0.12, 'sawtooth', 0.06, 0, 120); },
  undo:   function () { tone(420, 0.06, 'triangle', 0.08, 0, 300); },
  hint:   function () { tone(980, 0.1, 'sine', 0.12, 0, 1480); },
  full:   function () { [660, 880, 1100].forEach(function (f, i) { tone(f, 0.1, 'sine', 0.1, i * 0.07); }); },
  think:  function () { tone(440, 0.14, 'sine', 0.08, 0, 520); },
  start:  function () { [392, 523, 659].forEach(function (f, i) { tone(f, 0.13, 'triangle', 0.14, i * 0.09); }); },
  coin:   function () { [1046, 1568].forEach(function (f, i) { tone(f, 0.12, 'square', 0.09, i * 0.07); }); },
  near:   function () { tone(760, 0.14, 'triangle', 0.12, 0, 1020); },
  win:    function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.2, 'triangle', 0.16, i * 0.11); }); },
  medal:  function () { [659, 880, 1175, 1568, 2093].forEach(function (f, i) { tone(f, 0.16, 'triangle', 0.14, i * 0.09); }); }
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
  if (v.localService) s += 5;
  if (v['default']) s += 2;
  return s;
}
function pickVoice() {
  try {
    var vs = speechSynthesis.getVoices() || [];
    var best = null, bs = -1;
    for (var i = 0; i < vs.length; i++) { var sc = voiceScore(vs[i]); if (sc > bs) { bs = sc; best = vs[i]; } }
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
      sayTimer = null; if (my !== saySeq) return;
      try {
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

window.T24S = {
  S: S, save: save, blank: blank, play: play, say: say, stopSay: stopSay,
  actx: actx, voiceInit: voiceInit,
  levelsCleared: levelsCleared, levelCleared: levelCleared,
  energyCap: energyCap, addEnergy: addEnergy,
  dailyDone: dailyDone, markDaily: markDaily
};
})();
