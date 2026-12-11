/* =========================================================
   1) 存档 / 设置 / 音效 / 语音鼓励
   纯本地：localStorage + WebAudio 合成音 + SpeechSynthesis
   ========================================================= */
(function () {
'use strict';
var KEY = 'tg.save.v1';

function blank() {
  return {
    v: 1, coins: 0, mode: 'puz', sound: true, voice: true,
    done: {},            // 各图通关次数 { levelId: n }
    best: {},            // 各图最佳放板次数 { levelId: n }
    bestTime: {},        // 各图最佳用时 { levelId: sec }
    medals: 0,           // 独立拼图勋章
    streak: 0,           // 连续独立通关
    bestStreak: 0,
    works: [],           // 自由拼作品 [{name, ts, ps}]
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
    S.done = S.done || {}; S.best = S.best || {}; S.bestTime = S.bestTime || {};
    if (!S.works || !(S.works instanceof Array)) S.works = [];
    if (S.works.length > 12) S.works = S.works.slice(0, 12);
    S = d;
  } catch (e) {}
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
load();

function totalDone() {
  var n = 0; for (var k in S.done) n += S.done[k] || 0; return n;
}
function levelCount() {
  var n = 0; for (var k in S.done) if (S.done[k] > 0) n++; return n;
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
  pick:  function () { tone(660, 0.06, 'triangle', 0.10, 0, 880); },
  drop:  function () { tone(420, 0.07, 'triangle', 0.10, 0, 320); },
  back:  function () { tone(300, 0.07, 'triangle', 0.09, 0, 420); },
  turn:  function () { tone(560, 0.05, 'sine', 0.07, 0, 760); },
  snap:  function () { tone(1046, 0.1, 'triangle', 0.14, 0, 1568); },
  bad:   function () { tone(190, 0.14, 'sawtooth', 0.08, 0, 120); },
  hint:  function () { tone(980, 0.1, 'sine', 0.12, 0, 1480); },
  win:   function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.2, 'triangle', 0.16, i * 0.11); }); },
  coin:  function () { [1046, 1568].forEach(function (f, i) { tone(f, 0.12, 'square', 0.09, i * 0.07); }); },
  medal: function () { [659, 880, 1175, 1568, 2093].forEach(function (f, i) { tone(f, 0.16, 'triangle', 0.14, i * 0.09); }); }
};
function play(name) { if (S.sound && SFX[name]) SFX[name](); }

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
    u.lang = 'zh-CN'; u.rate = 0.95; u.pitch = 1.4; u.volume = 1;
    speechSynthesis.speak(u);
  } catch (e) {}
}
if (window.speechSynthesis && window.speechSynthesis.onvoiceschanged !== undefined) {
  try { window.speechSynthesis.onvoiceschanged = pickVoice; } catch (e) {}
}

window.TG = {
  S: S, save: save, blank: blank, totalDone: totalDone, levelCount: levelCount,
  play: play, say: say, actx: actx, voiceInit: voiceInit
};
})();
