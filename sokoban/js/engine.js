/* =========================================================
   2) 推箱子引擎：解析关卡 → 走一步 → 胜负 / 死锁 → BFS 求解
   纯函数，不碰 DOM，方便离线校验关卡是否真的推得开
   ========================================================= */
(function () {
'use strict';

var DIRS = ['up', 'down', 'left', 'right'];
var DR = { up: -1, down: 1, left: 0, right: 0 };
var DC = { up: 0, down: 0, left: -1, right: 1 };

/* ---------------- 关卡解析 ---------------- */
/* 图例：# 墙   空格 地板   . 目标点   $ 箱子   * 箱子已在目标   @ 小搬运工   + 人站在目标点 */
function parse(rows) {
  var h = rows.length, w = rows[0].length;
  var walls = [], goalSet = {}, goals = [], boxes = [], player = -1;
  for (var r = 0; r < h; r++) {
    var line = rows[r];
    for (var c = 0; c < w; c++) {
      var ch = c < line.length ? line.charAt(c) : '#';
      var idx = r * w + c;
      walls[idx] = (ch === '#');
      if (ch === '.' || ch === '*' || ch === '+') { goalSet[idx] = 1; goals.push(idx); }
      if (ch === '$' || ch === '*') boxes.push(idx);
      if (ch === '@' || ch === '+') player = idx;
    }
  }
  return { w: w, h: h, walls: walls, goals: goals, goalSet: goalSet, boxes: boxes, player: player,
           goalRC: (function () {
             var a = [];
             for (var i = 0; i < goals.length; i++) a.push([rowOf(goals[i], w), colOf(goals[i], w)]);
             return a;
           })() };
}

function rowOf(idx, w) { return Math.floor(idx / w); }
function colOf(idx, w) { return idx % w; }

/* ---------------- 状态 ---------------- */
function newState(lv) {
  return { lv: lv, player: lv.player, boxes: lv.boxes.slice() };
}
function cloneState(st) {
  return { lv: st.lv, player: st.player, boxes: st.boxes.slice() };
}
function boxAt(st, idx) {
  for (var i = 0; i < st.boxes.length; i++) if (st.boxes[i] === idx) return i;
  return -1;
}
function isWall(lv, idx) {
  if (idx < 0 || idx >= lv.w * lv.h) return true;
  return !!lv.walls[idx];
}
function onGoal(lv, idx) { return !!lv.goalSet[idx]; }
function isWin(st) {
  var lv = st.lv;
  for (var i = 0; i < st.boxes.length; i++) if (!onGoal(lv, st.boxes[i])) return false;
  return true;
}

/* 走一步（能推动箱子就推动）
   返回 { ok, push, boxFrom, boxTo }；撞墙/推不动时 ok=false */
function move(st, dir) {
  var lv = st.lv, w = lv.w;
  var p = st.player;
  var nr = rowOf(p, w) + DR[dir], nc = colOf(p, w) + DC[dir];
  if (nr < 0 || nc < 0 || nr >= lv.h || nc >= w) return { ok: false };
  var t = nr * w + nc;
  if (isWall(lv, t)) return { ok: false };
  var bi = boxAt(st, t);
  if (bi >= 0) {
    var br = nr + DR[dir], bc = nc + DC[dir];
    if (br < 0 || bc < 0 || br >= lv.h || bc >= w) return { ok: false };
    var t2 = br * w + bc;
    if (isWall(lv, t2) || boxAt(st, t2) >= 0) return { ok: false };
    st.boxes[bi] = t2;
    st.player = t;
    return { ok: true, push: true, boxFrom: t, boxTo: t2 };
  }
  st.player = t;
  return { ok: true, push: false };
}

/* ---------------- 死锁：箱子卡在墙角 / 贴墙又推不走 ---------------- */
function cornered(lv, idx) {
  var w = lv.w;
  var r = rowOf(idx, w), c = colOf(idx, w);
  var up = isWall(lv, (r - 1) * w + c) || r - 1 < 0;
  var dn = isWall(lv, (r + 1) * w + c) || r + 1 >= lv.h;
  var lf = isWall(lv, r * w + c - 1) || c - 1 < 0;
  var rt = isWall(lv, r * w + c + 1) || c + 1 >= w;
  return (up || dn) && (lf || rt);
}
/* 只判最明显的：卡在角上又不在目标点，怎么推都出不来 */
function stuckBoxes(st) {
  var lv = st.lv, out = [];
  for (var i = 0; i < st.boxes.length; i++) {
    if (!onGoal(lv, st.boxes[i]) && cornered(lv, st.boxes[i])) out.push(st.boxes[i]);
  }
  return out;
}

/* ---------------- 搜索：push-based A* ----------------
   以「推一次箱子」为一层：先算出人能不碰箱子走到的所有格子，
   再试每只箱子的四个方向。状态比逐格 BFS 少得多，
   启发值 = 每只箱子到最近光圈的手数距离之和（可采纳），
   求出来的是推动次数最少的走法，正好用来做「整关怎么走」演示。
   limit 限制展开节点数：手机上宁可不给提示，也不能让界面卡住。 */
function heuristic(lv, boxes) {
  var w = lv.w, s = 0, i, g;
  for (i = 0; i < boxes.length; i++) {
    if (onGoal(lv, boxes[i])) continue;
    var br = rowOf(boxes[i], w), bc = colOf(boxes[i], w), best = -1;
    for (g = 0; g < lv.goalRC.length; g++) {
      var d = Math.abs(lv.goalRC[g][0] - br) + Math.abs(lv.goalRC[g][1] - bc);
      if (best < 0 || d < best) best = d;
    }
    if (best < 0) return -1;
    s += best;
  }
  return s;
}
/* 人不碰箱子能走到的格子（seen）+ 来路（prev）+ 最小的格子号（用来归一化状态） */
function reachable(lv, boxes, start) {
  var w = lv.w, i;
  var boxSet = {};
  for (i = 0; i < boxes.length; i++) boxSet[boxes[i]] = 1;
  var seen = {}, prev = {}, q = [start], head = 0, min = start;
  seen[start] = 1;
  while (head < q.length) {
    var cur = q[head++];
    if (cur < min) min = cur;
    for (var d = 0; d < 4; d++) {
      var dir = DIRS[d];
      var nr = rowOf(cur, w) + DR[dir], nc = colOf(cur, w) + DC[dir];
      if (nr < 0 || nc < 0 || nr >= lv.h || nc >= w) continue;
      var t = nr * w + nc;
      if (lv.walls[t] || boxSet[t] || seen[t]) continue;
      seen[t] = 1; prev[t] = cur; q.push(t);
    }
  }
  return { seen: seen, prev: prev, min: min, boxSet: boxSet };
}
function dirBetween(w, from, to) {
  var fr = rowOf(from, w), fc = colOf(from, w);
  var tr = rowOf(to, w), tc = colOf(to, w);
  if (tr < fr) return 'up';
  if (tr > fr) return 'down';
  if (tc < fc) return 'left';
  return 'right';
}
/* 从 from 走到 to 的方向序列 */
function walkDirs(w, prev, from, to) {
  var out = [], cur = to;
  while (cur !== from && prev[cur] !== undefined) {
    out.push(dirBetween(w, prev[cur], cur));
    cur = prev[cur];
  }
  out.reverse();
  return out;
}
function stateKey(w, boxes, norm, sorted) {
  var s = '#' + norm, i;
  var b = sorted ? boxes : sortNums(boxes);
  for (i = 0; i < b.length; i++) s += ',' + b[i];
  return s;
}
function appendPath(base, extra) {
  var out = base.slice(), i;
  for (i = 0; i < extra.length; i++) out.push(extra[i]);
  return out;
}

function solve(st, opts) {
  opts = opts || {};
  var limit = opts.limit || 30000;
  var maxPush = opts.maxPush || 60;
  var lv = st.lv, w = lv.w, MAXF = 400;
  /* 从「当前局面」起算（提示、演示都可能在中途调用），不是从开局 */
  var root = { b: st.boxes.slice(), man: st.player, g: 0, steps: 0, path: [] };
  var h0 = heuristic(lv, root.b);
  if (h0 < 0) return { found: false, dead: true, nodes: 0 };
  if (h0 === 0) return { found: true, path: [], steps: 0, pushes: 0, nodes: 0 };

  var buckets = [], i;
  for (i = 0; i < MAXF; i++) buckets[i] = [];
  buckets[h0].push(root);

  var seen = {}, nodes = 0, bestPush = maxPush;
  while (true) {
    var pick = -1;
    for (i = 0; i < MAXF; i++) if (buckets[i].length) { pick = i; break; }
    if (pick < 0) return { found: false, nodes: nodes };
    var cur = buckets[pick].pop();
    var rr = reachable(lv, cur.b, cur.man);
    var k = stateKey(w, cur.b, rr.min);
    if (seen[k]) continue;
    seen[k] = 1;
    nodes++;
    if (nodes > limit) return { found: false, timeout: true, nodes: nodes };
    if (cur.g >= bestPush) continue;

    for (var bi = 0; bi < cur.b.length; bi++) {
      for (var di = 0; di < 4; di++) {
        var dir = DIRS[di], bx = cur.b[bi];
        var stand = bx - DR[dir] * w - DC[dir];   // 人得站的那一格
        if (!rr.seen[stand]) continue;
        var to = bx + DR[dir] * w + DC[dir];
        if (to < 0 || to >= w * lv.h) continue;
        if (lv.walls[to] || rr.boxSet[to]) continue;
        /* 推进死角又不在光圈上，这只箱子就报废了，直接剪掉 */
        if (!onGoal(lv, to) && cornered(lv, to)) continue;
        var nb = cur.b.slice(); nb[bi] = to;
        var walk = walkDirs(w, rr.prev, cur.man, stand);
        var npath = appendPath(cur.path, appendPath(walk, [dir]));
        var ng = cur.g + 1;
        if (onGoal(lv, to) && winSet(lv, nb)) {
          return { found: true, path: npath, steps: npath.length, pushes: ng, nodes: nodes };
        }
        if (ng >= bestPush) continue;
        var nh = heuristic(lv, nb);
        if (nh < 0) continue;
        var f = ng + nh;
        if (f >= MAXF) continue;
        if (stateKey(w, nb, rr.min, true) === k) continue;   /* 推了个寂寞，不重复入队 */
        buckets[f].push({ b: nb, man: bx, g: ng, steps: cur.steps + walk.length + 1, path: npath });
      }
    }
  }
}
function winSet(lv, boxes) {
  for (var i = 0; i < boxes.length; i++) if (!onGoal(lv, boxes[i])) return false;
  return true;
}
function indexOf(a, v) { for (var i = 0; i < a.length; i++) if (a[i] === v) return i; return -1; }
function sortNums(a) {
  var out = a.slice(), i, j, t;
  for (i = 1; i < out.length; i++) {
    t = out[i]; j = i - 1;
    while (j >= 0 && out[j] > t) { out[j + 1] = out[j]; j--; }
    out[j + 1] = t;
  }
  return out;
}

window.SKB = {
  DIRS: DIRS, parse: parse, newState: newState, cloneState: cloneState,
  move: move, isWin: isWin, boxAt: boxAt, onGoal: onGoal, isWall: isWall,
  rowOf: rowOf, colOf: colOf, cornered: cornered, stuckBoxes: stuckBoxes,
  solve: solve, heuristic: heuristic, reachable: reachable, walkDirs: walkDirs,
  stateKey: stateKey, dirBetween: dirBetween
};
})();
