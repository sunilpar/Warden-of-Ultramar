import { circleOverlapsSolid, type CircleGrid } from "@client/maps/movement";

/** Width of one square of the search, world units. */
const CELL = 26;
const BODY = 10;

/** Flood the ground around a point, walls and all. The answer tells how far one walks to a place, or Infinity. */
export function walkFrom(x: number, y: number, range: number, grid: CircleGrid): (tx: number, ty: number) => number {
  const r = Math.ceil(range / CELL);
  const n = r * 2 + 1;
  const far = new Float32Array(n * n).fill(Infinity);
  const queue = [r * n + r];
  far[queue[0]] = 0;
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q];
    const [cx, cy] = [i % n, Math.floor(i / n)];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [nx, ny] = [cx + dx, cy + dy];
      const j = ny * n + nx;
      if (nx < 0 || ny < 0 || nx >= n || ny >= n || far[j] < Infinity) continue;
      if (circleOverlapsSolid(x + (nx - r) * CELL, y + (ny - r) * CELL, BODY, grid)) continue;
      far[j] = far[i] + CELL;
      queue.push(j);
    }
  }
  return (tx, ty) => {
    const [cx, cy] = [Math.round((tx - x) / CELL) + r, Math.round((ty - y) / CELL) + r];
    let best = Infinity;
    // Loot can lie close to a wall, where the square itself is blocked
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const [i, k] = [cx + a, cy + b];
      if (i >= 0 && k >= 0 && i < n && k < n) best = Math.min(best, far[k * n + i]);
    }
    return best;
  };
}
