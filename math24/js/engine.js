/* =========================================================
   算 24 引擎：出题 / 求解 / 计数 / 提示 / 回放校验
   全部纯函数、不碰 DOM，方便用 cscript 离线验透

   两套运算规则（mode）：
     'int'  整数模式 —— 中间结果必须是整数，除法必须除得尽（低年级友好）
     'frac' 分数模式 —— 允许分数中间结果，8/(3-8/3)=24 这类题才解得开
   两种模式都统一遵守「不出现负数」这一条，出题、提示、玩家能做的操作
   完全共用 stepCands()，所以参考答案一定能被孩子照着亲手做出来。
   ========================================================= */
(function () {
'use strict';

var TARGET = 24;
var LIMIT  = 1000000;   /* 中间值绝对值上限，防止极端分支膨胀 */

/* ---------------- 可复现随机数（同系列一致，支撑"每日一题"）---------------- */
function hashSeed(str) {
  var h = 2166136261, i;
  str = String(str);
  for (i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = (h * 16777619) >>> 0; }
  return h >>> 0;
}
function rand(seed) {
  var s = (typeof seed === 'number' ? seed : hashSeed(seed)) >>> 0;
  if (Math.imul) {
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t = (t ^ (t + Math.imul(t ^ (t >>> 7), t | 61))) >>> 0;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  return function () {   /* 老浏览器无 Math.imul：用 16 位拆分手工乘法 */
    s = (s + 0x6D2B79F5) >>> 0;
    var t = s ^ (s >>> 15);
    t = (((t & 0xffff) * (t | 1)) + ((((t >>> 16) * (t | 1)) << 16) >>> 0)) >>> 0;
    t = (t ^ (t >>> 7)) >>> 0;
    var u = t & 0xffff, v = (t | 61) & 0xffff;
    t = (t ^ (t + (u * v + (((t >>> 16) * v) << 16)))) >>> 0;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------------- 精确分数 ---------------- */
function gcd(a, b) {
  a = a < 0 ? -a : a; b = b < 0 ? -b : b;
  while (b) { var t = a % b; a = b; b = t; }
  return a || 1;
}
/* 归一化：分母恒正、约到最简、符号只放分子 */
function F(n, d) {
  if (d === undefined || d === null) d = 1;
  if (d === 0) return null;
  if (d < 0) { n = -n; d = -d; }
  var g = gcd(n, d);
  return { n: n / g, d: d / g };
}
function fint(n) { return { n: n, d: 1 }; }
function fAdd(a, b) { return F(a.n * b.d + b.n * a.d, a.d * b.d); }
function fSub(a, b) { return F(a.n * b.d - b.n * a.d, a.d * b.d); }
function fMul(a, b) { return F(a.n * b.n, a.d * b.d); }
function fDiv(a, b) { return b.n === 0 ? null : F(a.n * b.d, a.d * b.n); }
function fVal(f) { return f.n / f.d; }
function fNeg(f) { return f.n < 0; }
function fZero(f) { return f.n === 0; }
function fInt(f) { return f.d === 1; }
/* 显示：整数就一个数，分数用 a/b */
function fmt(f) { return f.d === 1 ? String(f.n) : f.n + '/' + f.d; }

/* ---------------- 一步运算（两个操作数能得到的所有合法结果）----------------
   返回 [{op, r, x, y}]，x/y 就是界面上孩子点的那两张牌的顺序，
   所以"引擎能算出的"和"孩子能点出来的"永远一致。 */
function stepCands(a, b, mode) {
  var out = [], seen = {};
  function push(op, r, x, y) {
    if (!r) return;
    if (r.n > LIMIT || r.n < -LIMIT || r.d > LIMIT) return;
    if (mode === 'int' && r.d !== 1) return;   /* 整数模式掐掉分数 */
    if (fNeg(r)) return;                        /* 一律不允许负数 */
    var k = op + '|' + x.n + ',' + x.d + '|' + y.n + ',' + y.d + '|' + r.n + ',' + r.d;
    if (seen[k]) return;
    seen[k] = 1;
    out.push({ op: op, r: r, x: x, y: y });
  }
  push('+', fAdd(a, b), a, b);
  push('-', fSub(a, b), a, b);
  push('-', fSub(b, a), b, a);
  push('*', fMul(a, b), a, b);
  push('/', fDiv(a, b), a, b);
  push('/', fDiv(b, a), b, a);
  return out;
}
var OPS = ['+', '-', '*', '/'];
var OPGlyph = { '+': '+', '-': '-', '*': '×', '/': '÷' };

/* 界面上给定两张牌，哪些运算符此刻可用（用于把不能点的按钮变灰） */
function legalOps(a, b, mode) {
  var c = stepCands(a, b, mode), map = {}, i;
  for (i = 0; i < c.length; i++) map[c[i].op] = 1;
  return map;
}
/* 孩子点了 a、b 再点某个运算符：返回结果分数，不合法返回 null */
function applyOp(a, b, op, mode) {
  var c = stepCands(a, b, mode), i;
  for (i = 0; i < c.length; i++) if (c[i].op === op) return c[i];
  return null;
}

/* ---------------- 求解 / 计数（同一个 dfs，用 wantAll 切换）----------------
   核心吃「分数列表」，所以既能解开局（整数），也能解提示时的残局（可能带分数）。
   从牌堆里任取两张合并，直到剩一张等于 target。
   steps 保持正序：每步的 x/y 就是当时桌上的两张牌，可回放。 */
function dfsSolve(fracs, opts) {
  opts = opts || {};
  var mode = opts.mode || 'frac';
  var target = opts.target || TARGET;
  var wantAll = !!opts.count;
  var cap = opts.cap || 300;
  var memo = {};
  var found = null, total = 0, exprs = [], eseen = {};

  function keyOf(items) {
    var v = [], i;
    for (i = 0; i < items.length; i++) v.push(items[i].f.n + ',' + items[i].f.d);
    v.sort();
    return v.join(';');
  }

  function done(f) { return f.n === target && f.d === 1; }

  function dfs(items, steps) {
    if (items.length === 1) {
      if (!done(items[0].f)) return false;
      total++;
      if (wantAll) {
        /* 只计数不重复表达式：+ × 的交换律会产生成串假解 */
        if (!eseen[items[0].e]) { eseen[items[0].e] = 1; if (exprs.length < cap) exprs.push(strip(items[0].e)); }
        return total < cap;
      }
      if (!found) { found = { steps: steps, expr: strip(items[0].e) }; return true; }
      return false;
    }
    var kk = wantAll ? null : keyOf(items);
    if (!wantAll && memo[kk] === 1) return false;   /* 只缓存"这条路走不通" */
    var i, j;
    for (i = 0; i < items.length; i++) {
      for (j = i + 1; j < items.length; j++) {
        var a = items[i], b = items[j];
        var cands = stepCands(a.f, b.f, mode), c;
        for (c = 0; c < cands.length; c++) {
          var s = cands[c];
          var xe, ye;
          if (eqF(s.x, a.f)) { xe = a.e; ye = b.e; } else { xe = b.e; ye = a.e; }
          var rest = [], k;
          for (k = 0; k < items.length; k++) if (k !== i && k !== j) rest.push(items[k]);
          rest.push({ f: s.r, e: '(' + xe + ' ' + OPGlyph[s.op] + ' ' + ye + ')' });
          if (wantAll) { dfs(rest, steps.concat([s])); if (total >= cap) return false; }
          else if (dfs(rest, steps.concat([s]))) return true;
        }
      }
    }
    if (!wantAll && !found) memo[kk] = 1;
    return false;
  }

  var items = [], q;
  for (q = 0; q < fracs.length; q++) items.push({ f: fracs[q], e: fmt(fracs[q]) });
  dfs(items, []);
  return wantAll ? { total: total, list: exprs } : found;
}
function strip(e) { return e.replace(/^\((.*)\)$/, '$1'); }
function ints(n) {
  var a = [], i;
  for (i = 0; i < n.length; i++) a.push(fint(n[i]));
  return a;
}

function solveSteps(nums, opts) {
  return dfsSolve(ints(nums), opts);
}
function solvable(nums, opts) {
  return dfsSolve(ints(nums), opts) !== null;
}
/* 数一数大概有几种解法（到 cap 就停），用来给题目标"解法多/少" */
function countWays(nums, opts) {
  var o = {}, k;
  for (k in (opts || {})) if (opts.hasOwnProperty(k)) o[k] = opts[k];
  o.count = true;
  var r = dfsSolve(ints(nums), o);
  return { total: r.total, list: r.list };
}

/* ---------------- 提示：挑一步"走完仍然有解"的操作 ----------------
   不是随便给一步，而是保证照着做下去一定能凑成 24，孩子拿到的是真正有用的一步。
   吃当前桌上的分数列表（开局是整数，走几步后可能是分数）。 */
function hintStepF(fracs, mode, target) {
  target = target || TARGET;
  var items = [], i, j;
  for (i = 0; i < fracs.length; i++) items.push(fintOr(fracs[i]));
  if (items.length === 1) return null;
  for (i = 0; i < items.length; i++) {
    for (j = i + 1; j < items.length; j++) {
      var cands = stepCands(items[i], items[j], mode), c;
      for (c = 0; c < cands.length; c++) {
        var s = cands[c], rest = [], k;
        for (k = 0; k < items.length; k++) if (k !== i && k !== j) rest.push(items[k]);
        rest.push(s.r);
        if (rest.length === 1) { if (doneF(rest[0], target)) return s; continue; }
        if (dfsSolve(rest, { mode: mode, target: target }) !== null) return s;
      }
    }
  }
  return null;
}
function hintStep(nums, opts) {
  opts = opts || {};
  var a = [], i;
  for (i = 0; i < nums.length; i++) a.push(fint(nums[i]));
  return hintStepF(a, opts.mode || 'frac', opts.target || TARGET);
}
function fintOr(f) { return f && f.n !== undefined ? f : fint(f); }
function doneF(f, target) { return f.n === target && f.d === 1; }
/* 当前桌上这一堆（可能带分数）还能不能凑成 target，提示"这条路走不通"用 */
function pileSolvable(fracs, mode, target) {
  var a = [], i;
  for (i = 0; i < fracs.length; i++) a.push(fintOr(fracs[i]));
  if (a.length === 1) return doneF(a[0], target || TARGET);
  return dfsSolve(a, { mode: mode || 'frac', target: target || TARGET }) !== null;
}
/* 一次把桌上剩下的数全部算成 target 的完整分步（"看整题"用），无解返回 null */
function hintAll(fracs, mode, target) {
  var a = [], i;
  for (i = 0; i < fracs.length; i++) a.push(fintOr(fracs[i]));
  return dfsSolve(a, { mode: mode || 'frac', target: target || TARGET });
}

/* ---------------- 回放校验：把一串运算重新作用到原始牌上 ----------------
   steps: [{pick:[i,j], op}]（下标针对"当时剩下的牌"）
   返回 { ok, values, reason } —— UI 判定孩子答案是否成立全靠它。 */
function replay(nums, steps, mode, target) {
  target = target || TARGET;
  var pile = [], i;
  for (i = 0; i < nums.length; i++) pile.push({ f: fint(nums[i]), e: String(nums[i]) });
  for (i = 0; i < steps.length; i++) {
    var st = steps[i];
    if (st.pick[0] === st.pick[1]) return { ok: false, reason: 'SAME' };
    if (st.pick[0] < 0 || st.pick[1] < 0 || st.pick[0] >= pile.length || st.pick[1] >= pile.length)
      return { ok: false, reason: 'RANGE' };
    var a = pile[st.pick[0]], b = pile[st.pick[1]];
    var hit = applyOp(a.f, b.f, st.op, mode);
    if (!hit) return { ok: false, reason: 'ILLEGAL' };
    var merged = { f: hit.r, e: '(' + a.e + ' ' + OPGlyph[st.op] + ' ' + b.e + ')' };
    var keep = Math.max(st.pick[0], st.pick[1]), lose = Math.min(st.pick[0], st.pick[1]);
    pile.splice(keep, 1);
    pile.splice(lose, 1);
    pile.push(merged);
  }
  if (pile.length !== 1) return { ok: false, reason: 'LEFT' };
  var last = pile[0].f;
  return { ok: last.n === target && last.d === 1, value: last, expr: pile[0].e.replace(/^\((.*)\)$/, '$1') };
}
/* 把引擎解法转成 replay 能吃的 pick 下标序列（解法里没记下标，按值找回） */
function toPicks(nums, steps, mode) {
  var pile = [], i;
  for (i = 0; i < nums.length; i++) pile.push(fint(nums[i]));
  var out = [];
  for (i = 0; i < steps.length; i++) {
    var s = steps[i], ai = -1, bi = -1, k;
    for (k = 0; k < pile.length; k++) if (ai < 0 && eqF(pile[k], s.x)) ai = k;
      else if (eqF(pile[k], s.y)) bi = k;
    if (ai < 0 || bi < 0) return null;
    out.push({ pick: [ai, bi], op: s.op });
    var keep = Math.max(ai, bi), lose = Math.min(ai, bi);
    pile.splice(keep, 1); pile.splice(lose, 1);
    pile.push(s.r);
  }
  return out;
}
function eqF(a, b) { return a.n === b.n && a.d === b.d; }

/* ---------------- 出题 ----------------
   tier = { lo, hi, count, mode, needFrac, minWays, maxWays } */
function pickHand(lo, hi, n, rr) {
  var a = [], i;
  for (i = 0; i < n; i++) a.push(lo + Math.floor(rr() * (hi - lo + 1)));
  return a;
}
function generate(opts) {
  opts = opts || {};
  var lo = opts.lo || 1, hi = opts.hi || 9, n = opts.count || 4;
  var mode = opts.mode || 'frac', target = opts.target || TARGET;
  var rr = opts.seed !== undefined ? rand(opts.seed) : rand(Math.floor(Math.random() * 4294967295));
  var minWays = opts.minWays || 1;
  var wantWays = opts.wantWays !== false;      /* 关掉计数，出题快很多 */
  var tries = 0;
  while (tries++ < 2000) {
    var nums = pickHand(lo, hi, n, rr);
    if (maxOf(nums) < (opts.minMax || 3)) continue;      /* 全是 1、2 太没劲 */
    /* 高手题：先用最便宜的"整数模式能不能解"过滤，能解的直接跳过 */
    if (opts.needFrac && solvable(nums, { mode: 'int', target: target })) continue;
    var sol = solveSteps(nums, { mode: mode, target: target });
    if (!sol) continue;
    var ways = wantWays ? countWays(nums, { mode: mode, target: target, cap: 40 }).total : 1;
    if (wantWays && (ways < minWays || ways > (opts.maxWays || 999))) continue;
    var picks = toPicks(nums, sol.steps, mode);
    var chk = picks ? replay(nums, picks, mode, target) : { ok: false };
    if (!chk.ok) continue;                                /* 自检：解法必须能回放成立 */
    return {
      nums: nums, steps: sol.steps, expr: sol.expr, picks: picks,
      ways: ways, many: ways >= 40, target: target, mode: mode
    };
  }
  /* 降级重试：参数太苛刻时放宽 needFrac/minWays，保证每日一题永远出得出来 */
  var relax = {}, rk;
  for (rk in opts) if (opts.hasOwnProperty(rk)) relax[rk] = opts[rk];
  relax.needFrac = false; relax.minWays = 1; relax.maxWays = 999; relax.wantWays = false;
  var rr2 = rand(String(opts.seed || 'x') + '#relax');
  var t2 = 0;
  while (t2++ < 1200) {
    var nn = pickHand(lo, hi, n, rr2);
    if (maxOf(nn) < 2) continue;
    var so = solveSteps(nn, { mode: mode, target: target });
    if (!so) continue;
    var pk = toPicks(nn, so.steps, mode);
    if (!pk || !replay(nn, pk, mode, target).ok) continue;
    return { nums: nn, steps: so.steps, expr: so.expr, picks: pk, ways: 1, many: false, target: target, mode: mode };
  }
  return null;
}
function maxOf(a) { var m = 0, i; for (i = 0; i < a.length; i++) if (a[i] > m) m = a[i]; return m; }

window.T24 = {
  TARGET: TARGET, OPS: OPS, OPGlyph: OPGlyph,
  hashSeed: hashSeed, rand: rand,
  F: F, fint: fint, fAdd: fAdd, fSub: fSub, fMul: fMul, fDiv: fDiv,
  fVal: fVal, fInt: fInt, fmt: fmt, eqF: eqF, gcd: gcd,
  stepCands: stepCands, legalOps: legalOps, applyOp: applyOp,
  solveSteps: solveSteps, solvable: solvable, countWays: countWays,
  hintStep: hintStep, hintStepF: hintStepF, pileSolvable: pileSolvable, hintAll: hintAll,
  replay: replay, toPicks: toPicks, generate: generate
};
})();
