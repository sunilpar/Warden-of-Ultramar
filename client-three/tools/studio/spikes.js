import * as THREE from "three";
import { ball, mat, node, plate, put } from "./kit.js";

/**
 * What a slam tears out of the ground: slanted blades of rock, leaning the way the blow travels (+Z).
 *   rise_*   burst out, overshoot, settle
 *   fall_*   crack and sink back
 * a and b are the usual clusters; big is the last one, at the end of the slam.
 */
const rand = (s) => { const x = Math.sin(s * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/** A chipped blade: a leaning column of broken facets that ends in an off-centre point. Its foot is at 0. */
function blade(r, h, seed) {
  const sides = 5;
  const rings = [[0, 1], [0.3, 0.92], [0.62, 0.62], [0.84, 0.32]];
  const at = (i, j) => {
    const [y, k] = rings[i];
    const a = ((j % sides) / sides) * Math.PI * 2 + seed + i * 0.16;
    const w = r * k * (0.82 + 0.36 * rand(seed * 7 + i * 13 + (j % sides) * 3.1));
    return [Math.cos(a) * w, y * h + (i ? (rand(seed * 3 + i * 5 + (j % sides)) - 0.5) * h * 0.09 : 0), Math.sin(a) * w * 0.72];
  };
  const tip = [r * 0.12 * (rand(seed) - 0.5), h, r * 0.2];
  const v = [];
  for (let j = 0; j < sides; j++) {
    for (let i = 0; i < rings.length - 1; i++) v.push(...at(i, j), ...at(i + 1, j), ...at(i, j + 1), ...at(i, j + 1), ...at(i + 1, j), ...at(i + 1, j + 1));
    v.push(...at(3, j), ...tip, ...at(3, j + 1));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}

/** The glowing tear in the floor: a jagged star, flat on the ground. */
function torn(r, seed) {
  const pts = Array.from({ length: 18 }, (_, i) => {
    const a = (i / 18) * Math.PI * 2;
    const k = r * (i % 2 ? 0.5 + 0.12 * rand(i + seed) : 0.82 + 0.42 * rand(i * 3 + seed));
    return [Math.cos(a) * k, Math.sin(a) * k * 0.75];
  });
  return plate(pts, 0.03, 0).rotateX(-Math.PI / 2);
}

/** [x, z, radius, height, lean forward, lean sideways] */
const CLUSTERS = {
  a: [[0.02, 0.0, 0.17, 1.22, 0.72, 0.06], [-0.27, -0.1, 0.13, 0.86, 0.6, 0.3], [0.27, 0.08, 0.12, 0.76, 0.86, -0.28], [-0.12, 0.26, 0.085, 0.46, 1.0, 0.2], [0.15, -0.24, 0.09, 0.55, 0.5, -0.12]],
  b: [[-0.13, 0.04, 0.16, 1.08, 0.8, 0.16], [0.18, -0.08, 0.15, 1.0, 0.62, -0.2], [0.36, 0.14, 0.09, 0.52, 0.94, -0.4], [-0.36, -0.06, 0.1, 0.6, 0.66, 0.42], [0.04, 0.3, 0.08, 0.42, 1.06, -0.04]],
  big: [[0, 0, 0.26, 1.95, 0.6, 0.02], [-0.36, -0.06, 0.18, 1.35, 0.56, 0.3], [0.37, 0.0, 0.18, 1.26, 0.66, -0.3], [-0.2, 0.3, 0.13, 0.84, 0.92, 0.16], [0.2, 0.32, 0.12, 0.76, 0.98, -0.2], [-0.58, 0.12, 0.11, 0.66, 0.74, 0.56], [0.6, 0.1, 0.11, 0.62, 0.78, -0.56], [0.08, -0.32, 0.13, 0.9, 0.38, 0.05]],
};

export function spikes() {
  const M = {
    rock: [mat("#c9b79a", "#a08c74", { id: 10, grain: 0.9 }), mat("#b8a489", "#8e7a66", { id: 11, grain: 0.9 }), mat("#d8c8aa", "#b09a7e", { id: 12, grain: 0.9 })],
    dirt: mat("#6d5a55", "#4e3f42", { id: 5 }), dirt2: mat("#8a7466", "#675449", { id: 6 }),
    hot: mat("#ffb02e", "#ff6a14", { id: 30, emit: 1, grain: 1.6 }),
  };
  const root = node(null);
  const sets = Object.entries(CLUSTERS).map(([name, list], n) => {
    const g = node(root);
    const wide = name === "big" ? 0.72 : 0.46;
    // The torn floor: a glowing crack with slabs tipped up around it
    const glow = put(g, torn(wide, n), M.hot, [0, 0.0, 0]);
    const slabs = Array.from({ length: name === "big" ? 12 : 8 }, (_, i, all = name === "big" ? 12 : 8) => {
      // Uneven on purpose: evenly laid stones look like a camp fire
      const a = ((i + 0.7 * rand(i * 2.3 + n)) / all) * Math.PI * 2 + n;
      const s = 0.07 + 0.16 * rand(i * 1.9 + n * 9) ** 1.6;
      const far = wide * (0.72 + 0.5 * rand(i * 5.1 + n * 3));
      const slab = node(g, [Math.cos(a) * far, 0, Math.sin(a) * far * 0.72], [0, -a + Math.PI / 2 + (rand(i + n * 4) - 0.5) * 1.3, 0]);
      const m = put(slab, plate([[-s, 0], [-s * 0.6, s * 0.95], [s * 0.3, s * 1.15], [s, s * 0.4], [s * 0.8, 0]], 0.09, 0.015), i % 2 ? M.dirt : M.dirt2, [0, -0.02, 0], [0.75, 0, 0]);
      return { slab, m };
    });
    const blades = list.map(([x, z, r, h, fwd, side], i) => {
      const b = node(g, [x, -0.05, z], [fwd, 0, side]);
      put(b, blade(r * 1.25, h * 1.12, i * 1.7 + n * 4.3 + 1), M.rock[i % 3]);
      // A seam of heat running up the front of the larger ones
      if (h > 0.7) put(b, plate([[-0.012, 0.1], [0.03, h * 0.2], [-0.005, h * 0.33], [0.022, h * 0.52], [-0.012, h * 0.36], [0.0, h * 0.22], [-0.045, 0.12]], 0.02, 0), M.hot, [r * 0.1, 0, r * 0.66], [-0.1, 0, 0]);
      return { b, late: i * 0.07, fwd };
    });
    return { name, g, glow, slabs, blades };
  });

  const pose = (name, t, sinking) => {
    for (const s of sets) {
      s.g.visible = s.name === name;
      if (!s.g.visible) continue;
      for (const { b, late, fwd } of s.blades) {
        let k;
        if (sinking) k = 1 - Math.max(0, (t - late * 0.6) / (1 - late * 0.6)) ** 1.5 * 0.93;
        else {
          const u = Math.min(1, Math.max(0, (t * 1.35 - late) / 0.55));
          k = u < 0.55 ? 0.3 + 1.6 * u : u < 0.8 ? 1.18 - (u - 0.55) * 0.9 : 0.955 + (u - 0.8) * 0.225;
        }
        // Thin and long on the way out, blunt once it stands
        b.scale.set(0.45 + 0.55 * Math.min(1, k), Math.max(0.05, k), 0.45 + 0.55 * Math.min(1, k));
        b.rotation.x = fwd + (sinking ? t * 0.22 : (1 - Math.min(1, k)) * -0.35);
      }
      const open = sinking ? 1 - t * 0.75 : Math.min(1, 0.55 + t * 1.2);
      s.glow.scale.setScalar(sinking ? Math.max(0.05, 1 - t * 1.1) : open);
      for (const { m, slab } of s.slabs) {
        m.rotation.x = 1.45 - 0.75 * open;
        slab.position.y = sinking ? -0.04 * t : Math.sin(Math.min(1, t * 1.2) * Math.PI) * 0.16;
        slab.scale.setScalar(sinking ? 1 - 0.45 * t : 1);
      }
    }
  };
  return {
    root,
    anims: Object.fromEntries(sets.flatMap(({ name }) => [
      [`rise_${name}`, [6, (_, i) => pose(name, i / 5, false)]],
      [`fall_${name}`, [4, (_, i) => pose(name, (i + 1) / 4.6, true)]],
    ])),
  };
}
