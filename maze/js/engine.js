/* =========================================================
   2) 迷宫引擎：随机生成 → BFS 求解 → 通行判定
   纯函数、不碰 DOM，方便离线校验「一定能走出去」
   ========================================================= */
(function () {
'use strict';

/* ---------------- 可复现随机数 ----------------
   带种子的 mulberry32：同一 seed 必得同一张迷宫，
   「每日一迷」就是靠日期字符串当种子实现的。 */
function hashSeed(str) {
  var h = 2166136261, i;
  str = String(str);
  for (i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = (h * 16777619) >>> 0;
  }
  return h >>> 0;
}
function rand(seed) {
  var s = (typeof seed === 'number' ? seed : hashSeed(seed)) >>> 0;
  /* mulberry32：现代浏览器都有 Math.imul；没有的话退化成普通乘法取模，
     结果序列会不同，但依然是可用的随机数（生成/求解都在同一份代码里，自洽） */
  if (Math.imul) {
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t = (t ^ (t + Math.imul(t ^ (t >>> 7), t | 61))) >>> 0;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  return function () {
    s = (s + 0x6D2B79F5) >>> 0;
    var t = s ^ (s >>> 15);
    t = ((t & 0xffff) * (t | 1) + (((t >>> 16) * (t | 1)) << 16)) >>> 0;
    var u = (s ^ (s >>> 7)) | 0, v = (s ^ (s >>> 7)) | 61;
    t = (t ^ (t + (((u & 0xffff) * (v | 0)) >>> 0))) >>> 0;
    t = t ^ (t >>> 14);
    return (t >>> 0) / 4294967296;
  };
}

/* ---------------- 坐标 ---------------- */
/* 格子编号 = r * cols + c；墙 = {n,e,s,w}，true 表示有墙 */
var DIRS = ['n', 'e', 's', 'w'];
var DELTA = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };
var OPP = { n: 's', s: 'n', e: 'w', w: 'e' };
function idxOf(cols, c, r) { return r * cols + c; }
function colOf(m, i) { return i % m.cols; }
function rowOf(m, i) { return Math.floor(i / m.cols); }

/* ---------------- 生成 ----------------
   迭代版随机深度优先（挖洞法）：保证每张都是「完美迷宫」——
   任意两格之间只有一条路，因此出口一定找得到。 */
function genMaze(cols, rows, seed, braidProb) {
  var n = cols * rows, i;
  var walls = [];
  for (i = 0; i < n; i++) walls.push({ n: true, e: true, s: true, w: true });
  var rr = rand(seed);
  var seen = [];
  for (i = 0; i < n; i++) seen.push(false);

  function neigh(idx) {
    var out = [], c = colOf({ cols: cols }, idx), r = rowOf({ cols: cols }, idx), k, nc, nr;
    for (k = 0; k < 4; k++) {
      var d = DIRS[k];
      nc = c + DELTA[d][0]; nr = r + DELTA[d][1];
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
      out.push([idxOf(cols, nc, nr), d]);
    }
    return out;
  }
  function knock(a, b, d) {
    walls[a][d] = false;
    walls[b][OPP[d]] = false;
  }

  var start = idxOf(cols, 0, 0);
  seen[start] = true;
  var stack = [start];
  while (stack.length) {
    var cur = stack[stack.length - 1];
    var open = [], list = neigh(cur), j;
    for (j = 0; j < list.length; j++) if (!seen[list[j][0]]) open.push(list[j]);
    if (!open.length) { stack.pop(); continue; }
    var pick = open[Math.floor(rr() * open.length)];
    knock(cur, pick[0], pick[1]);
    seen[pick[0]] = true;
    stack.push(pick[0]);
  }

  var maze = { cols: cols, rows: rows, walls: walls, seed: seed };
  /* 打乱几个死胡同，造出环路：小朋友走错也能绕回来，不那么容易卡死 */
  if (braidProb > 0) braid(maze, rr, braidProb);
  maze.start = idxOf(cols, 0, 0);
  maze.exit = idxOf(cols, cols - 1, rows - 1);
  return maze;
}

/* 把死胡同打开一个口（只拆墙不砌墙，连通性不会被破坏） */
function braid(m, rr, prob) {
  var i, order = [];
  for (i = 0; i < m.cols * m.rows; i++) order.push(i);
  for (i = order.length - 1; i > 0; i--) {
    var j = Math.floor(rr() * (i + 1)), t = order[i]; order[i] = order[j]; order[j] = t;
  }
  for (var k = 0; k < order.length; k++) {
    var idx = order[k];
    if (openSides(m, idx) !== 1) continue;          /* 只处理死胡同 */
    if (rr() > prob) continue;
    var c = colOf(m, idx), r = rowOf(m, idx), cand = [];
    for (var d = 0; d < 4; d++) {
      var dir = DIRS[d];
      var nc = c + DELTA[dir][0], nr = r + DELTA[dir][1];
      if (nc < 0 || nr < 0 || nc >= m.cols || nr >= m.rows) continue;
      if (!m.walls[idx][dir]) continue;             /* 只拆现有的墙 */
      cand.push([idxOf(m.cols, nc, nr), dir]);
    }
    if (!cand.length) continue;
    var pk = cand[Math.floor(rr() * cand.length)];
    m.walls[idx][pk[1]] = false;
    m.walls[pk[0]][OPP[pk[1]]] = false;
  }
}
function openSides(m, idx) {
  var n = 0;
  for (var d = 0; d < 4; d++) if (!m.walls[idx][DIRS[d]]) n++;
  return n;
}
/* 能不能从 idx 朝 dir 走一步，返回目标格或 -1 */
function stepTo(m, idx, dir) {
  if (m.walls[idx][dir]) return -1;
  var c = colOf(m, idx) + DELTA[dir][0], r = rowOf(m, idx) + DELTA[dir][1];
  if (c < 0 || r < 0 || c >= m.cols || r >= m.rows) return -1;
  return idxOf(m.cols, c, r);
}

/* ---------------- BFS 求解 ----------------
   必须从「当前所在格」起算（中途求助时人在迷宫里，不在入口）。 */
function solve(m, from, to) {
  var n = m.cols * m.rows, i;
  var prev = [], dist = [], q = [from], head = 0;
  for (i = 0; i < n; i++) { prev.push(-2); dist.push(-1); }
  prev[from] = -1; dist[from] = 0;
  while (head < q.length) {
    var cur = q[head++];
    if (cur === to) break;
    for (var d = 0; d < 4; d++) {
      var nx = stepTo(m, cur, DIRS[d]);
      if (nx < 0 || prev[nx] !== -2) continue;
      prev[nx] = cur; dist[nx] = dist[cur] + 1;
      q.push(nx);
    }
  }
  if (prev[to] === -2) return { found: false, path: [], dist: -1 };
  var path = [], at = to;
  while (at !== -1) { path.push(at); at = prev[at]; }
  path.reverse();
  return { found: true, path: path, dist: dist[to] };
}
/* 从 from 出发的下一步该往哪走（指方向用） */
function nextStep(m, path) {
  if (!path || path.length < 2) return null;
  var a = path[0], b = path[1];
  var c = colOf(m, b) - colOf(m, a), r = rowOf(m, b) - rowOf(m, a);
  if (r === -1) return 'n';
  if (r === 1) return 's';
  if (c === -1) return 'w';
  return 'e';
}

/* ---------------- 全连通检查 ---------------- */
function reachableAll(m, from) {
  var n = m.cols * m.rows, seen = [], q = [from], head = 0, cnt = 0, i;
  for (i = 0; i < n; i++) seen.push(false);
  seen[from] = true;
  while (head < q.length) {
    var cur = q[head++]; cnt++;
    for (var d = 0; d < 4; d++) {
      var nx = stepTo(m, cur, DIRS[d]);
      if (nx < 0 || seen[nx]) continue;
      seen[nx] = true; q.push(nx);
    }
  }
  return cnt === n;
}
/* 墙必须成对：A 的东墙 == B 的西墙 */
function wallsSymmetric(m) {
  for (var r = 0; r < m.rows; r++) for (var c = 0; c < m.cols; c++) {
    var i = idxOf(m.cols, c, r);
    if (c + 1 < m.cols && m.walls[i].e !== m.walls[idxOf(m.cols, c + 1, r)].w) return false;
    if (r + 1 < m.rows && m.walls[i].s !== m.walls[idxOf(m.cols, c, r + 1)].n) return false;
    if (c === 0 && !m.walls[i].w) return false;
    if (r === 0 && !m.walls[i].n) return false;
    if (c === m.cols - 1 && !m.walls[i].e) return false;
    if (r === m.rows - 1 && !m.walls[i].s) return false;
  }
  return true;
}

/* ---------------- 距离图 ----------------
   从某一格出发到所有格子的最短步数（BFS 一层层散开）。
   开局算一次，之后「离出口还有多远」就是 O(1) 查表，不必每走一步重算。 */
function distMap(m, from) {
  var n = m.cols * m.rows, i, d = [];
  for (i = 0; i < n; i++) d.push(-1);
  d[from] = 0;
  var q = [from], head = 0;
  while (head < q.length) {
    var cur = q[head++];
    for (var k = 0; k < 4; k++) {
      var nx = stepTo(m, cur, DIRS[k]);
      if (nx < 0 || d[nx] >= 0) continue;
      d[nx] = d[cur] + 1;
      q.push(nx);
    }
  }
  return d;
}

/* ---------------- 参考路线长度 ----------------
   完美迷宫里「绕遍所有宝贝再去出口」没有便宜的最短路可走，
   但可以用「先去最近的下一个」贪心拼一条，作为给小朋友打分的参考值。
   宝贝最多 5 颗，贪心已经够准。 */
function routePar(m, gems) {
  if (!gems || !gems.length) return distMap(m, m.start)[m.exit];
  var pts = gems.slice(), at = m.start, total = 0, guard = 0;
  while (pts.length && guard++ < 64) {
    var dm = distMap(m, at), best = -1, bi = 0, j;
    for (j = 0; j < pts.length; j++) {
      if (dm[pts[j]] >= 0 && (best < 0 || dm[pts[j]] < best)) { best = dm[pts[j]]; bi = j; }
    }
    if (best < 0) return -1;
    total += best; at = pts[bi]; pts.splice(bi, 1);
  }
  var tail = distMap(m, at);
  if (tail[m.exit] < 0) return -1;
  return total + tail[m.exit];
}

/* ---------------- 宝石摆放 ---------------- */
function placeGems(m, rr, count, exclude) {
  var i, pool = [], out = [];
  var skip = {};
  for (i = 0; i < (exclude || []).length; i++) skip[exclude[i]] = 1;
  for (i = 0; i < m.cols * m.rows; i++) if (!skip[i] && i !== m.start && i !== m.exit) pool.push(i);
  for (i = pool.length - 1; i > 0; i--) {
    var j = Math.floor(rr() * (i + 1)), t = pool[i]; pool[i] = pool[j]; pool[j] = t;
  }
  for (i = 0; i < count && i < pool.length; i++) out.push(pool[i]);
  return out;
}

window.MZE = {
  DIRS: DIRS, DELTA: DELTA, OPP: OPP,
  hashSeed: hashSeed, rand: rand,
  genMaze: genMaze, braid: braid, openSides: openSides, stepTo: stepTo,
  solve: solve, nextStep: nextStep, reachableAll: reachableAll, distMap: distMap,
  routePar: routePar,
  wallsSymmetric: wallsSymmetric, placeGems: placeGems,
  idxOf: idxOf, colOf: colOf, rowOf: rowOf
};
})();
