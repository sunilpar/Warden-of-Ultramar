import * as THREE from "three";
import { BLEND, shared } from "./glsl";

/** Many quads in one draw call. `names`: how many numbers of each kind a quad has; add() takes them in that order. */
export function batch(names: Record<string, number>, vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>, order: number, most = 220, defines: Record<string, unknown> = {}) {
  const plane = new THREE.PlaneGeometry(1, 1);
  const g = new THREE.InstancedBufferGeometry();
  g.index = plane.index;
  g.setAttribute("position", plane.attributes.position);
  g.setAttribute("uv", plane.attributes.uv);
  const lists = Object.entries(names).map(([name, size]) => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(most * size), size).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute(name, a);
    return a;
  });
  g.instanceCount = 0;
  const material = new THREE.ShaderMaterial({ uniforms: { ...shared, ...uniforms }, defines, vertexShader, fragmentShader, side: THREE.DoubleSide, ...BLEND });
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  let n = 0;
  return {
    mesh,
    begin(): void { n = 0; },
    add(...rows: number[][]): void {
      if (n >= most) return;
      lists.forEach((a, i) => a.array.set(rows[i], n * a.itemSize));
      n++;
    },
    end(): void {
      g.instanceCount = n;
      mesh.visible = n > 0;
      if (n) for (const a of lists) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
    },
    dispose(): void { mesh.removeFromParent(); g.dispose(); material.dispose(); },
  };
}
export type Batch = ReturnType<typeof batch>;
