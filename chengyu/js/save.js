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
var VO = { ok: false, init: false, voice: null };
function voiceInit() {
  if (VO.init) return; VO.init = true;
  try { VO.ok = !!(window.speechSynthesis && window.SpeechSynthesisUtterance); if (VO.ok) pickVoice(); } catch (e) { VO.ok = false; }
}
function pickVoice() {
  try {
    var vs = speechSynthesis.getVoices() || [];
    for (var i = 0; i < vs.length; i++) {
      var l = (vs[i].lang || '').toLowerCase();
      if (l.indexOf('zh') === 0 || l.indexOf('cmn') === 0 || /chinese|中文|普通话/.test(vs[i].name)) { VO.voice = vs[i]; return; }
    }
  } catch (e) {}
}
function say(text) {
  voiceInit(); if (!VO.ok || !S.voice) return;
  try {
    if (!VO.voice) pickVoice();
    speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(text);
    if (VO.voice) u.voice = VO.voice;
    u.lang = 'zh-CN'; u.rate = 0.92; u.pitch = 1.4; u.volume = 1;
    speechSynthesis.speak(u);
  } catch (e) {}
}
if (window.speechSynthesis && window.speechSynthesis.onvoiceschanged !== undefined) {
  try { window.speechSynthesis.onvoiceschanged = pickVoice; } catch (e) {}
}

window.CYS = {
  S: S, save: save, blank: blank,
  learnedCount: learnedCount, markLearned: markLearned,
  play: play, say: say, actx: actx, voiceInit: voiceInit
};
})();
