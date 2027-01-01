import Phaser from "phaser";

/** Plain versions of the sword, shield and servo effects. The Three client has the painted ones. */
const COLORS = { player: 0x4db8ff, enemy: 0xff4433 } as const;
const colorOf = (faction: string) => COLORS[faction === "enemy" ? "enemy" : "player"];
/** Same half angles as SWORD and BASH in server/src/config/weaponSkills.ts. */
const halfAngle = (skillId: string, level: number) => skillId === "bash" ? 0.8 + 0.03 * (level - 1) : 0.85 + 0.035 * (level - 1);

export function spawnConeVfx(scene: Phaser.Scene, cast: { x: number; y: number; angle: number; range: number; level: number; faction: string; skillId: string }): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x: cast.x, y: cast.y }).setDepth(5);
  const color = colorOf(cast.faction);
  const half = halfAngle(cast.skillId, cast.level);
  const [from, to] = [cast.angle - half, cast.angle + half];
  g.fillStyle(color, 0.25).slice(0, 0, cast.range, from, to).fillPath();
  g.lineStyle(cast.skillId === "bash" ? 12 : 7, color, 1).beginPath().arc(0, 0, cast.range - 5, from, to).strokePath();
  g.lineStyle(2, 0xffffff, 1).beginPath().arc(0, 0, cast.range - 2, from, to).strokePath();
  scene.tweens.add({ targets: g, alpha: 0, duration: 260 });
  return g;
}

/** Lines from a ring around the caster's head to the target, once per volley. */
export function spawnServoVolley(scene: Phaser.Scene, caster: { x: number; y: number }, s: { count: number; tx: number; ty: number; faction: string }): void {
  const g = scene.add.graphics().setDepth(8);
  const color = s.faction === "enemy" ? 0x66ff66 : 0xff6633;
  for (let i = 0; i < s.count; i++) {
    const a = Math.PI * (s.count > 1 ? i / (s.count - 1) : 0.5);
    const [x, y] = [caster.x - Math.cos(a) * 34, caster.y - 22 - Math.sin(a) * 22];
    g.fillStyle(color, 1).fillCircle(x, y, 4);
    g.lineStyle(2, color, 0.9).lineBetween(x, y, s.tx, s.ty);
  }
  scene.tweens.add({ targets: g, alpha: 0, duration: 130, onComplete: () => g.destroy() });
}
