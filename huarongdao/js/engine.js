/* =========================================================
   2) 引擎（纯逻辑，无 DOM）：滑块华容道 + 数字华容道
   统一数据结构：
     puzzle = { W, H, winType:'exit'|'order', heroId, goal:{x,y},
                pieces:[{id,x,y,w,h,type,label,goal?}] }
   - winType 'exit'  ：把 hero 方块送到 goal（三国 / 数字版华容道）
   - winType 'order' ：每块回到 goal 位置（数字华容道 n-puzzle）
   暴露 window.HRDENG，可在控制台直接测试。
   ========================================================= */
(function () {
'use strict';

var DIRS = [
  { k: 'up',    dx: 0,  dy: -1 },
  { k: 'down',  dx: 0,  dy: 1  },
  { k: 'left',  dx: -1, dy: 0  },
  { k: 'right', dx: 1,  dy: 0  }
];
var OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' };

function rnd() { return Math.random(); }

function clonePz(pz) {
  return {
    W: pz.W, H: pz.H, winType: pz.winType, heroId: pz.heroId,
    goal: pz.goal ? { x: pz.goal.x, y: pz.goal.y } : null,
    pieces: pz.pieces.map(function (p) {
      return { id: p.id, x: p.x, y: p.y, w: p.w, h: p.h, type: p.type,
        label: p.label, goal: p.goal ? { x: p.goal.x, y: p.goal.y } : null };
    })
  };
}
function getPiece(pz, pid) {
  for (var i = 0; i < pz.pieces.length; i++) if (pz.pieces[i].id === pid) return pz.pieces[i];
  return null;
}
function getHero(pz) { return pz.heroId == null ? null : getPiece(pz, pz.heroId); }

/* 占位表：cell -> pieceId 或 -1 */
function occ(pz) {
  var g = new Array(pz.W * pz.H); for (var i = 0; i < g.length; i++) g[i] = -1;
  for (var i = 0; i < pz.pieces.length; i++) {
    var p = pz.pieces[i];
    for (var yy = 0; yy < p.h; yy++) for (var xx = 0; xx < p.w; xx++)
      g[(p.y + yy) * pz.W + (p.x + xx)] = p.id;
  }
  return g;
}
function canMove(pz, p, dir) {
  var g = occ(pz), nx = p.x + dir.dx, ny = p.y + dir.dy;
  if (nx < 0 || ny < 0 || nx + p.w > pz.W || ny + p.h > pz.H) return false;
  for (var yy = 0; yy < p.h; yy++) for (var xx = 0; xx < p.w; xx++) {
    var id = g[(ny + yy) * pz.W + (nx + xx)];
    if (id !== p.id && id !== -1) return false;
  }
  return true;
}
function applyMove(pz, pid, dir) {
  var p = getPiece(pz, pid); if (!p) return;
  var d = typeof dir === 'string' ? dirByKey(dir) : dir;
  p.x += d.dx; p.y += d.dy;
}
function dirByKey(k) { for (var i = 0; i < DIRS.length; i++) if (DIRS[i].k === k) return DIRS[i]; return null; }

function legalMoves(pz) {
  var res = [];
  for (var i = 0; i < pz.pieces.length; i++) {
    var p = pz.pieces[i];
    for (var d = 0; d < DIRS.length; d++) if (canMove(pz, p, DIRS[d])) res.push({ pid: p.id, dir: DIRS[d].k });
  }
  return res;
}

function isWin(pz) {
  if (pz.winType === 'exit') {
    var hp = getHero(pz);
    return !!hp && hp.x === pz.goal.x && hp.y === pz.goal.y;
  }
  for (var i = 0; i < pz.pieces.length; i++) {
    var p = pz.pieces[i]; if (!p.goal) continue;
    if (p.x !== p.goal.x || p.y !== p.goal.y) return false;
  }
  return true;
}

/* 规范化 key：同类型方块（多个 1×1 兵 / 竖将）可互换，缩小搜索空间 */
function key(pz) {
  if (pz.winType === 'order') {
    var g = occ(pz), s = '';
    for (var c = 0; c < g.length; c++) s += (g[c] === -1 ? '.' : g[c]) + ',';
    return s;
  }
  var byType = {};
  for (var i = 0; i < pz.pieces.length; i++) {
    var p = pz.pieces[i];
    (byType[p.type] || (byType[p.type] = [])).push(p.x + ',' + p.y);
  }
  var types = Object.keys(byType).sort(), out = '';
  for (var t = 0; t < types.length; t++) out += types[t] + '[' + byType[types[t]].sort().join(';') + ']';
  return out;
}

/* ---------------- BFS 求解：返回最优 move 数组 [{pid,dir}] 或 null ---------------- */
function solveBFS(start, cap) {
  cap = cap || 160000;
  var s0 = clonePz(start), k0 = key(s0);
  var seen = {}; seen[k0] = { prev: null, move: null, pz: s0 };
  var queue = [k0], head = 0, nodes = 1;
  while (head < queue.length) {
    var ck = queue[head++], node = seen[ck];
    if (isWin(node.pz)) {
      var path = [], c = ck;
      while (seen[c].move) { path.push(seen[c].move); c = seen[c].prev; }
      return path.reverse();
    }
    var moves = legalMoves(node.pz);
    for (var i = 0; i < moves.length; i++) {
      var m = moves[i], np = clonePz(node.pz);
      applyMove(np, m.pid, m.dir);
      var nk = key(np);
      if (seen.hasOwnProperty(nk)) continue;
      seen[nk] = { prev: ck, move: { pid: m.pid, dir: m.dir }, pz: np };
      queue.push(nk); nodes++;
      if (nodes > cap) return null;
    }
  }
  return null;
}

/* ---------------- 启发式：走一步让“离目标更近”（大棋盘 / BFS 失败时兜底） -------- */
function manhattanOrder(pz) {
  var s = 0;
  for (var i = 0; i < pz.pieces.length; i++) {
    var p = pz.pieces[i]; if (!p.goal) continue;
    s += Math.abs(p.x - p.goal.x) + Math.abs(p.y - p.goal.y);
  }
  return s;
}
function heroDist(pz) {
  var hp = getHero(pz); if (!hp) return 0;
  return Math.abs(hp.x - pz.goal.x) + Math.abs(hp.y - pz.goal.y);
}
/* 贪心：找一个使启发值下降最多的合法移动 */
function greedyMove(pz) {
  var moves = legalMoves(pz), best = null;
  var base = pz.winType === 'order' ? manhattanOrder(pz) : heroDist(pz);
  for (var i = 0; i < moves.length; i++) {
    var np = clonePz(pz); applyMove(np, moves[i].pid, moves[i].dir);
    var v = np.winType === 'order' ? manhattanOrder(np) : heroDist(np);
    if (v < base) { base = v; best = moves[i]; }
  }
  return best;
}

/* 一步求助思路：exit 类优先 BFS 首步；order 类（n-puzzle）直接贪心 */
function hintMove(pz, cap) {
  if (pz.winType === 'order') {
    var g0 = greedyMove(pz);
    var ms = legalMoves(pz);
    return g0 ? { move: g0, fromSolution: false, len: null }
              : (ms.length ? { move: ms[0], fromSolution: false, len: null } : null);
  }
  var sol = solveBFS(pz, cap || 120000);
  if (sol && sol.length) return { move: sol[0], fromSolution: true, len: sol.length, full: sol };
  var g = greedyMove(pz);
  if (g) return { move: g, fromSolution: false, len: null };
  var ms = legalMoves(pz);
  return ms.length ? { move: ms[0], fromSolution: false, len: null } : null;
}

/* ---------------- 打乱（保证可解：从可解基态做若干随机步） ---------------- */
function scramble(base, n) {
  var pz = clonePz(base), last = null;
  for (var i = 0; i < n; i++) {
    var moves = legalMoves(pz);
    if (!moves.length) break;
    var opts = moves.filter(function (m) {
      return !(last && m.pid === last.pid && OPPOSITE[m.dir] === last.dir);
    });
    if (!opts.length) opts = moves;
    var m = opts[Math.floor(rnd() * opts.length)];
    applyMove(pz, m.pid, m.dir); last = { pid: m.pid, dir: m.dir };
  }
  return pz;
}

/* ---------------- 解析网格字符串为 puzzle（华容道系） ---------------- */
/* rows: 每行等长字符串；'.'/' '=空；其余字符每块唯一。
   meta.typeOf(ch,w,h) -> 规范类型（用于等价去重）
   meta.labelOf(ch,w,h) -> 显示文字
   heroCh: 作为 hero 的字符；goal: hero 目标 {x,y} */
function parseGrid(rows, meta) {
  var H = rows.length, W = rows[0].length;
  var grid = rows.map(function (r) { return r.split(''); });
  var seen = grid.map(function (r) { return r.map(function () { return false; }); });
  var pieces = [], id = 0;
  for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
    var ch = grid[y][x];
    if (ch === '.' || ch === ' ' || seen[y][x]) continue;
    var w = 1; while (x + w < W && grid[y][x + w] === ch && !seen[y][x + w]) w++;
    var h = 1, grow = true;
    while (grow && y + h < H) {
      for (var k = 0; k < w; k++) {
        if (grid[y + h][x + k] !== ch || seen[y + h][x + k]) { grow = false; break; }
      }
      if (grow) h++;
    }
    for (var yy = 0; yy < h; yy++) for (var xx = 0; xx < w; xx++) seen[y + yy][x + xx] = true;
    pieces.push({ id: id, x: x, y: y, w: w, h: h, type: meta.typeOf(ch, w, h), label: meta.labelOf(ch, w, h) });
    id++;
  }
  var heroId = null;
  for (var i = 0; i < pieces.length; i++) if (pieces[i].type === 'hero') { heroId = pieces[i].id; break; }
  return { W: W, H: H, winType: 'exit', heroId: heroId, goal: meta.goal, pieces: pieces };
}

/* ---------------- 数字华容道（n-puzzle） ---------------- */
function makeNPuzzle(n) {
  var pieces = [], id = 0;
  for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
    var v = y * n + x + 1;
    if (v === n * n) continue;                 // 最后一格为空
    pieces.push({ id: id, x: x, y: y, w: 1, h: 1, type: 'num' + v, label: String(v),
      goal: { x: x, y: y } });
    id++;
  }
  return { W: n, H: n, winType: 'order', heroId: null, goal: null, pieces: pieces, n: n };
}
function progress(pz) {
  if (pz.winType === 'order') {
    var ok = 0;
    for (var i = 0; i < pz.pieces.length; i++) {
      var p = pz.pieces[i]; if (p.goal && p.x === p.goal.x && p.y === p.goal.y) ok++;
    }
    return pz.pieces.length ? ok / pz.pieces.length : 0;
  }
  var hp = getHero(pz); if (!hp) return 0;
  var d = heroDist(pz);
  var maxD = (pz.W - 2) + (pz.H - 2);
  return maxD > 0 ? 1 - Math.min(d, maxD) / maxD : (isWin(pz) ? 1 : 0);
}

window.HRDENG = {
  DIRS: DIRS, clonePz: clonePz, getPiece: getPiece, getHero: getHero, occ: occ,
  canMove: canMove, applyMove: applyMove, legalMoves: legalMoves, isWin: isWin,
  key: key, solveBFS: solveBFS, greedyMove: greedyMove, hintMove: hintMove,
  scramble: scramble, parseGrid: parseGrid, makeNPuzzle: makeNPuzzle,
  progress: progress, heroDist: heroDist, dirByKey: dirByKey
};
})();
