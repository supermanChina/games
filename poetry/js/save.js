/* =========================================================
   1) 存档 / 音效 / 语音朗读
   纯本地：localStorage + WebAudio 合成音 + SpeechSynthesis
   ========================================================= */
(function () {
'use strict';
var KEY = 'gs.save.v1';

function blank() {
  return {
    v: 1,
    coins: 0,            // 智慧星星
    sound: true,
    voice: true,
    games: 0,            // 玩过几局
    totalRight: 0,       // 累计答对多少题
    bestScore: 0,        // 单局最高分
    bestStreak: 0,       // 最长连对
    recited: {},         // 已经完整背下来的诗 { key: 1 }
    readCnt: {},         // 读过讲解/大意的诗 { key: 1 }
    grade: 1,            // 上次选的年级
    mode: 'link',        // 上次选的玩法
    goalCount: 10,       // 上次选的目标题数
    timed: true          // 上次是否开计时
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
    d.recited = d.recited || {};
    d.readCnt = d.readCnt || {};
    S = d;
  } catch (e) {}
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
load();

function countObj(o) { var n = 0; for (var k in o) n++; return n; }
/* 会背的诗数 */
function recitedCount() { return countObj(S.recited); }
function markRecited(key) {
  if (!key || S.recited[key]) return false;
  S.recited[key] = 1; save(); return true;
}
/* 读过大意（算“学过”） */
function readCount() { return countObj(S.readCnt); }
function markRead(key) {
  if (!key || S.readCnt[key]) return false;
  S.readCnt[key] = 1; save(); return true;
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

/* ---------------- 语音：浏览器自带中文朗读，读诗给小朋友听 ---------------- */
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
    u.lang = 'zh-CN'; u.rate = 0.86; u.pitch = 1.35; u.volume = 1;
    speechSynthesis.speak(u);
  } catch (e) {}
}
function stopSay() { try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) {} }
if (window.speechSynthesis && window.speechSynthesis.onvoiceschanged !== undefined) {
  try { window.speechSynthesis.onvoiceschanged = pickVoice; } catch (e) {}
}

window.GSS = {
  S: S, save: save, blank: blank,
  recitedCount: recitedCount, markRecited: markRecited,
  readCount: readCount, markRead: markRead,
  play: play, say: say, stopSay: stopSay, actx: actx, voiceInit: voiceInit
};
})();
