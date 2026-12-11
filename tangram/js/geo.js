/* =========================================================
   2) 七巧板几何 + 关卡求解器
   - 标准切法（100×100 方格坐标系）：两块大三角、一块中三角、
     两块小三角、一块方板、一块平行板；面积分别是 4/4/2/1/1/2/2（以小三角为 1）
   - 所有边的方向都是 45° 的整数倍，长度只会是 50 / 25√2 / 100 / 50√2
   - 求解器：给定轮廓，自动找出一套「旋转 45° 整数倍 + 平移」的拼法
   暴露 window.TGEO
   ========================================================= */
(function () {
'use strict';

var SC = 4;          // 造型空间 -> 世界空间（400 见方）的放大倍数
var EPS = 1e-6;

/* ---------------- 七块板的标准形状（局部坐标，25 的倍数） ---------------- */
var PIECES = [
  { id: 'A', name: '大三角', mark: '大', tip: '最大的两块三角，斜边最长', c1: '#ff9fb2', c2: '#ef476f',
    pts: [[0,0],[100,0],[50,50]] },
  { id: 'B', name: '大三角', mark: '大', tip: '和另一块大三角一样大，可以拼成正方形', c1: '#ffd166', c2: '#f4a30b',
    pts: [[0,0],[100,0],[50,50]] },
  { id: 'C', name: '中三角', mark: '中', tip: '不大不小，两条直边一样长', c1: '#9be7c0', c2: '#2fbf7f',
    pts: [[0,0],[50,0],[50,-50]] },
  { id: 'D', name: '小三角', mark: '小', tip: '最小的两块三角，专补尖尖的角', c1: '#bfe0ff', c2: '#4a90e2',
    pts: [[0,0],[50,0],[25,25]] },
  { id: 'E', name: '小三角', mark: '小', tip: '和另一块小三角一样大', c1: '#dcccff', c2: '#8b5cf6',
    pts: [[0,0],[50,0],[25,25]] },
  { id: 'F', name: '方板',   mark: '方', tip: '唯一正方形，四个角都要对齐', c1: '#ffe9a8', c2: '#ffb703',
    pts: [[0,0],[25,-25],[50,0],[25,25]] },
  { id: 'G', name: '平行板', mark: '平', tip: '斜斜的平行四边形，反面朝上也能拼', c1: '#a9ecff', c2: '#06b6a4',
    pts: [[0,0],[0,50],[25,75],[25,25]] }
];
var PIECE_MAP = {};
(function () { for (var i = 0; i < PIECES.length; i++) PIECE_MAP[PIECES[i].id] = PIECES[i]; })();

/* 标准切法（100×100 正方形的七块位置）——面积 2500+2500+1250+625+625+1250+1250 = 10000 */
var CUT = {
  A: [[0,0],[100,0],[50,50]],
  B: [[0,100],[0,0],[50,50]],
  C: [[50,100],[100,100],[100,50]],
  D: [[0,100],[50,100],[25,75]],
  E: [[75,25],[50,50],[75,75]],
  F: [[50,50],[25,75],[50,100],[75,75]],
  G: [[100,0],[75,25],[75,75],[100,50]]
};

/* ---------------- 基础几何 ---------------- */
function area(p) {
  var s = 0;
  for (var i = 0, n = p.length; i < n; i++) {
    var a = p[i], b = p[(i + 1) % n];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s / 2;
}
function centroid(p) {
  var a = area(p), cx = 0, cy = 0;
  if (Math.abs(a) < EPS) {
    for (var i = 0; i < p.length; i++) { cx += p[i][0]; cy += p[i][1]; }
    return [cx / p.length, cy / p.length];
  }
  for (var j = 0, n = p.length; j < n; j++) {
    var u = p[j], v = p[(j + 1) % n];
    var f = u[0] * v[1] - v[0] * u[1];
    cx += (u[0] + v[0]) * f; cy += (u[1] + v[1]) * f;
  }
  return [cx / (6 * a), cy / (6 * a)];
}
/* 每块板的局部顶点（以自身重心为原点）+ 重心 */
var LOCAL = {};
(function () {
  for (var i = 0; i < PIECES.length; i++) {
    var pc = PIECES[i], c = centroid(pc.pts), lv = [];
    for (var k = 0; k < pc.pts.length; k++) lv.push([pc.pts[k][0] - c[0], pc.pts[k][1] - c[1]]);
    LOCAL[pc.id] = { pts: lv };
  }
})();

function rotPt(p, r, f) {
  /* r: 0..7 -> 45° 的整数倍；f: 1 = 翻面（左右镜像） */
  var x = f ? -p[0] : p[0], y = p[1];
  var s = Math.sqrt(0.5);
  for (var i = 0; i < r; i++) { var nx = x * s - y * s, ny = x * s + y * s; x = nx; y = ny; }
  return [x, y];
}
/* 摆位 -> 世界顶点（400 见方坐标系） */
function worldPts(pid, pl) {
  var lv = LOCAL[pid].pts, o = [];
  for (var i = 0; i < lv.length; i++) {
    var q = rotPt(lv[i], pl.r, pl.f || 0);
    o.push([(pl.cx + q[0]) * SC, (pl.cy + q[1]) * SC]);
  }
  return o;
}
function localWorld(pid, r, f) {
  var lv = LOCAL[pid].pts, o = [];
  for (var i = 0; i < lv.length; i++) { var q = rotPt(lv[i], r, f || 0); o.push([q[0] * SC, q[1] * SC]); }
  return o;
}

function sameSet(p, q, tol) {
  if (p.length !== q.length) return false;
  for (var i = 0; i < p.length; i++) {
    var hit = false;
    for (var j = 0; j < q.length; j++) {
      var dx = p[i][0] - q[j][0], dy = p[i][1] - q[j][1];
      if (dx * dx + dy * dy <= tol * tol) { hit = true; break; }
    }
    if (!hit) return false;
  }
  for (var k = 0; k < q.length; k++) {
    var hit2 = false;
    for (var m = 0; m < p.length; m++) {
      var dx2 = q[k][0] - p[m][0], dy2 = q[k][1] - p[m][1];
      if (dx2 * dx2 + dy2 * dy2 <= tol * tol) { hit2 = true; break; }
    }
    if (!hit2) return false;
  }
  return true;
}
/* 这块板的这个摆位，是否正好盖住目标多边形 */
function fitsShape(pid, pl, poly) { return sameSet(worldPts(pid, pl), poly, 0.9); }
/* 目标多边形 -> 可用摆位（r/f/重心） */
function poseFor(pid, poly) {
  var pc = PIECE_MAP[pid], out = [], c = centroid(poly);
  var flips = pc.id === 'G' ? [0, 1] : [0];
  for (var fi = 0; fi < flips.length; fi++) {
    for (var r = 0; r < 8; r++) {
      var lv = LOCAL[pid].pts, ok = true;
      for (var i = 0; i < lv.length && ok; i++) {
        var q = rotPt(lv[i], r, flips[fi]);
        var hit = false;
        for (var j = 0; j < poly.length; j++) {
          var dx = (c[0] + q[0]) * SC - poly[j][0], dy = (c[1] + q[1]) * SC - poly[j][1];
          if (dx * dx + dy * dy <= 0.81) { hit = true; break; }
        }
        if (!hit) ok = false;
      }
      if (ok) out.push({ cx: c[0], cy: c[1], r: r, f: flips[fi] });
    }
  }
  return out;
}

/* ---------------- 点 / 多边形 ---------------- */
function toShape(poly) {   /* 世界 -> 造型空间 */
  var o = []; for (var i = 0; i < poly.length; i++) o.push([poly[i][0] / SC, poly[i][1] / SC]);
  return o;
}
function ptIn(p, poly) {   /* 含边界 */
  var inside = false, n = poly.length;
  for (var i = 0, j = n - 1; i < n; j = i++) {
    var a = poly[i], b = poly[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) &&
        p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  if (inside) return true;
  for (var k = 0; k < n; k++) if (distPtSeg(p, poly[k], poly[(k + 1) % n]) <= 0.02) return true;
  return false;
}
function distPtSeg(p, a, b) {
  var vx = b[0] - a[0], vy = b[1] - a[1], wx = p[0] - a[0], wy = p[1] - a[1];
  var L = vx * vx + vy * vy;
  var t = L < EPS ? 0 : (wx * vx + wy * vy) / L;
  t = t < 0 ? 0 : (t > 1 ? 1 : t);
  var dx = wx - vx * t, dy = wy - vy * t;
  return Math.sqrt(dx * dx + dy * dy);
}
/* 凸多边形是否重叠（SAT，允许贴边） */
function overlap(P, Q, eps) {
  var A = toShape(P), B = toShape(Q);
  eps = eps === undefined ? 0.02 : eps;
  var polys = [A, B];
  for (var s = 0; s < 2; s++) {
    var M = polys[s];
    for (var i = 0; i < M.length; i++) {
      var a = M[i], b = M[(i + 1) % M.length];
      var ax = b[1] - a[1], ay = -(b[0] - a[0]);
      var L = Math.sqrt(ax * ax + ay * ay); if (L < EPS) continue;
      ax /= L; ay /= L;
      var a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
      for (var k = 0; k < A.length; k++) { var d1 = A[k][0] * ax + A[k][1] * ay; if (d1 < a0) a0 = d1; if (d1 > a1) a1 = d1; }
      for (var m = 0; m < B.length; m++) { var d2 = B[m][0] * ax + B[m][1] * ay; if (d2 < b0) b0 = d2; if (d2 > b1) b1 = d2; }
      var lo = Math.max(a0, b0), hi = Math.min(a1, b1);
      if (hi - lo <= eps) return false;
    }
  }
  return true;
}
function bbox(polys) {
  var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (var i = 0; i < polys.length; i++) for (var j = 0; j < polys[i].length; j++) {
    var p = polys[i][j];
    if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0];
    if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1];
  }
  return { x0: x0, y0: y0, x1: x1, y1: y1, w: x1 - x0, h: y1 - y0 };
}

/* ---------------- 求解器 ---------------- */
/* 轮廓的边都在 25 格线上，所以任何严丝合缝的拼法里，每块板的顶点必定
   落在格点上。两个顶点坐标差为 25 的整数倍 <=> 平移后能全部落在格点。 */
function is25(v) { return Math.abs(v / 25 - Math.round(v / 25)) < 1e-6; }
function latticeOK(pts) {
  for (var i = 1; i < pts.length; i++) {
    if (!is25(pts[i][0] - pts[0][0]) || !is25(pts[i][1] - pts[0][1])) return false;
  }
  return true;
}
/* 每个朝向预先算好（造型空间、以重心为原点） */
var ORIENT = {};
(function () {
  for (var i = 0; i < PIECES.length; i++) {
    var id = PIECES[i].id, arr = [];
    /* 只有平行板是非对称的，需要翻面；其余块镜像后等价于某个旋转 */
    var flips = id === 'G' ? [0, 1] : [0];
    for (var fi = 0; fi < flips.length; fi++) for (var r = 0; r < 8; r++) {
      var lv = LOCAL[id].pts, o = [], x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (var k = 0; k < lv.length; k++) {
        var q = rotPt(lv[k], r, flips[fi]);
        o.push(q);
        if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0];
        if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1];
      }
      if (!latticeOK(o)) continue;          /* 转 45° 奇数倍会跳出格点，不可能拼合 */
      /* 统一拉回格点：以首顶点为基准的格点偏移 */
      arr.push({ r: r, f: flips[fi], pts: o, bb: [x0, y0, x1, y1] });
    }
    ORIENT[id] = arr;
  }
})();

function shiftPoly(pts, dx, dy) {
  var o = []; for (var i = 0; i < pts.length; i++) o.push([pts[i][0] + dx, pts[i][1] + dy]);
  return o;
}
/* 两块凸多边形的边是否交叉（用于严格判断「没有探出轮廓」） */
function segsInt(p1, p2, q1, q2) {
  function cr(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
  var d1 = cr(q1, q2, p1), d2 = cr(q1, q2, p2), d3 = cr(p1, p2, q1), d4 = cr(p1, p2, q2);
  return ((d1 > EPS && d2 < -EPS) || (d1 < -EPS && d2 > EPS)) &&
         ((d3 > EPS && d4 < -EPS) || (d3 < -EPS && d4 > EPS));
}
function inOutline(poly, out) {
  var i, j;
  for (i = 0; i < poly.length; i++) if (!ptIn(poly[i], out)) return false;
  for (i = 0; i < poly.length; i++) {
    var a1 = poly[i], a2 = poly[(i + 1) % poly.length];
    for (j = 0; j < out.length; j++) {
      if (segsInt(a1, a2, out[j], out[(j + 1) % out.length])) return false;
    }
  }
  return true;
}
/* 单元点：每个 25×25 方格沿中心分成四个小三角，取其质心。
   这些点离开所有格线（x=25k / y=25k / x±y=25k）至少 4.17，
   而七巧板每一条边都在格线上，所以「点是否在板内」的判定绝对不会骑墙。
   面积 10000 的轮廓恰好包含 64 个单元点。 */
var CELL = 156.25;          /* 一个小三角面积 = 625/4 */
function sampleGrid(out) {
  var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, i;
  for (i = 0; i < out.length; i++) {
    if (out[i][0] < x0) x0 = out[i][0]; if (out[i][0] > x1) x1 = out[i][0];
    if (out[i][1] < y0) y0 = out[i][1]; if (out[i][1] > y1) y1 = out[i][1];
  }
  x0 = Math.floor(x0 / 25) * 25; y0 = Math.floor(y0 / 25) * 25;
  var pts = [], off = 25 / 3, cx, cy;
  for (var gy = y0; gy < y1; gy += 25) for (var gx = x0; gx < x1; gx += 25) {
    cx = gx + 12.5; cy = gy + 12.5;
    pts.push([cx, cy - off]); pts.push([cx + off, cy]);
    pts.push([cx, cy + off]); pts.push([cx - off, cy]);
  }
  var keep = [];
  for (i = 0; i < pts.length; i++) if (strictIn(pts[i], out)) keep.push(pts[i]);
  keep.sort(function (a, b) { return a[1] - b[1] || a[0] - b[0]; });
  return keep;
}
/* 严格内部（离开边界 0.5 以上） */
function strictIn(p, poly) {
  var n = poly.length;
  for (var k = 0; k < n; k++) if (distPtSeg(p, poly[k], poly[(k + 1) % n]) <= 0.5) return false;
  return ptIn(p, poly);
}

/* 轮廓（造型空间）-> 摆位表 [{pid, cx, cy, r, f}]；失败返回 null
   精确覆盖：七块板面积和恰等于轮廓面积，故只要每块板完整落入轮廓、
   且它们盖住的单元集合互不相交并盖满全部单元，就是合法拼法。 */
function solve(outline, budget) {
  var total = Math.abs(area(outline));
  if (Math.abs(total - 10000) > 2) return null;
  var cells = sampleGrid(outline);
  var NC = cells.length;
  if (Math.abs(NC * CELL - total) > 1) return null;

  var base = [];
  for (var i = 0; i < outline.length; i++) base.push([outline[i][0], outline[i][1]]);

  var placed = [], used = {}, tries = 0, MAX = budget || 400000;
  var NEED = { A: 16, B: 16, C: 8, D: 4, E: 4, F: 8, G: 8 };
  var ORDER = ['A', 'B', 'C', 'F', 'G', 'D', 'E'];   /* 先大后小，剪枝快 */
  var cover = [], nCov = 0;                          /* 单元 -> 已被盖住 */
  for (i = 0; i < NC; i++) cover.push(0);

  function marks(poly) {   /* poly 盖住的单元下标 */
    var m = [];
    for (var q = 0; q < NC; q++) if (ptIn(cells[q], poly)) m.push(q);
    return m;
  }
  /* 锚点：只用落在 25 格点上的顶点，再加边上的格点分点（七巧板存在
     T 型接缝，一条边上可能出现另一块的顶点） */
  var FRAC = [0.25, 1 / 3, 0.5, 2 / 3, 0.75];
  function addPts(list, seen, poly) {
    var n = poly.length;
    for (var i = 0; i < n; i++) {
      var a = poly[i], b = poly[(i + 1) % n];
      var pts = [a, b];
      for (var f = 0; f < FRAC.length; f++)
        pts.push([a[0] + (b[0] - a[0]) * FRAC[f], a[1] + (b[1] - a[1]) * FRAC[f]]);
      for (var k = 0; k < pts.length; k++) {
        if (!is25(pts[k][0]) || !is25(pts[k][1])) continue;   /* 板顶点必在格点 */
        var key = pts[k][0].toFixed(2) + '_' + pts[k][1].toFixed(2);
        if (!seen[key]) { seen[key] = 1; list.push(pts[k]); }
      }
    }
  }

  function dfs() {
    if (nCov === NC) return placed.length === 7;
    if (placed.length === 7) return false;
    if (++tries > MAX) return false;

    var t = -1;
    for (var i = 0; i < NC; i++) if (!cover[i]) { t = i; break; }
    var tp = cells[t];

    var seen = {}, anchors = [];
    addPts(anchors, seen, outline);
    for (var q = 0; q < placed.length; q++) addPts(anchors, seen, placed[q].poly);

    for (var pi = 0; pi < ORDER.length; pi++) {
      var id = ORDER[pi];
      if (used[id]) continue;
      var ors = ORIENT[id];
      var tried = {};
      for (var oi = 0; oi < ors.length; oi++) {
        var o = ors[oi];
        for (var ai = 0; ai < anchors.length; ai++) {
          var an = anchors[ai];
          for (var vi = 0; vi < o.pts.length; vi++) {
            if (++tries > MAX) return false;
            var dx = an[0] - o.pts[vi][0], dy = an[1] - o.pts[vi][1];
            /* 同一个摆位可能被多个锚点重复生成 */
            var pk = dx.toFixed(2) + '_' + dy.toFixed(2);
            if (tried[pk]) continue;
            tried[pk] = 1;
            if (tp[0] < o.bb[0] + dx - 1 || tp[0] > o.bb[2] + dx + 1 ||
                tp[1] < o.bb[1] + dy - 1 || tp[1] > o.bb[3] + dy + 1) continue;
            var poly = shiftPoly(o.pts, dx, dy);
            if (!ptIn(tp, poly)) continue;
            if (!inOutline(poly, outline)) continue;
            var mk = marks(poly);
            if (mk.length !== NEED[id]) continue;      /* 完整落在轮廓内时必然成立 */
            var bad = false;
            for (var z = 0; z < mk.length; z++) if (cover[mk[z]]) { bad = true; break; }
            if (!bad) for (z = 0; z < placed.length; z++) if (overlap(poly, placed[z].poly)) { bad = true; break; }
            if (bad) continue;
            for (z = 0; z < mk.length; z++) cover[mk[z]] = 1;
            nCov += mk.length;
            used[id] = 1;
            var c = centroid(poly);
            placed.push({ pid: id, poly: poly, cx: c[0], cy: c[1], r: o.r, f: o.f, mk: mk });
            if (dfs()) return true;
            placed.pop(); delete used[id];
            nCov -= mk.length;
            for (z = 0; z < mk.length; z++) cover[mk[z]] = 0;
          }
        }
      }
    }
    return false;
  }

  if (!dfs()) return null;
  var res = [];
  for (var z = 0; z < placed.length; z++) {
    var P = placed[z];
    res.push({ pid: P.pid, cx: P.cx, cy: P.cy, r: P.r, f: P.f });
  }
  return res;
}

window.TGEO = {
  SC: SC, PIECES: PIECES, CUT: CUT, LOCAL: LOCAL, ORIENT: ORIENT,
  area: area, centroid: centroid, rotPt: rotPt,
  worldPts: worldPts, localWorld: localWorld,
  sameSet: sameSet, fitsShape: fitsShape, poseFor: poseFor,
  ptIn: ptIn, overlap: overlap, bbox: bbox, toShape: toShape, solve: solve,
  inOutline: inOutline, shiftPoly: shiftPoly, segsInt: segsInt, PIECE_MAP: PIECE_MAP,
  strictIn: strictIn, sampleGrid: sampleGrid, distPtSeg: distPtSeg, is25: is25, latticeOK: latticeOK
};
})();
