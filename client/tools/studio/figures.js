import { servos } from "./weapons.js";
import { marine } from "./marine.js";
import { big } from "./big.js";
import { aegis } from "./aegis.js";
import { chest } from "./chest.js";
import { TOMB_LIGHT } from "./necrontyr.js";
import { props } from "./props.js";
import { spikes } from "./spikes.js";
import { caster, mechanicus, orck, tau, tyranid } from "./enemies.js";
import { chaos, necron } from "./invaders.js";
import { eden, portal, rome } from "./eden.js";
import { champion, daemon } from "./khorne.js";
import { magos, overlord, stages, vendor } from "./bosses.js";

const DIRS = ["s", "sw", "w", "nw", "n"];
const V = (ppu, w = 460) => ({ w, h: w, ppu, base: 0.27, line: 1.35 });

/** The player's sword and shield have a sheet of their own: with them the first would be too large for some graphics cards. */
const ARMS = ["sword", "bash", "charge"];
const marinePart = (arms) => () => { const m = marine(); return { ...m, anims: Object.fromEntries(Object.entries(m.anims).filter(([k]) => ARMS.includes(k) === arms)) }; };

/** Moves that go in all directions are drawn from the front only: the boss turns to the players for them. Saves a quarter of the sheet. */
const FRONT = { w: "sw", nw: "sw", n: "s" };

/** view: cell in pixels, pixels per unit, line weight, feet height (share of the cell). */
export const FIGURES = {
  player: { make: marinePart(false), dirs: DIRS, view: V(112) },
  player_arms: { make: marinePart(true), dirs: DIRS, view: V(112, 560) },
  orck: { make: orck, dirs: DIRS, view: V(128) },
  tyranid: { make: tyranid, dirs: DIRS, view: V(112) },
  tau: { make: tau, dirs: DIRS, view: V(120) },
  mechanicus: { make: mechanicus, dirs: DIRS, view: V(120) },
  chaos: { make: chaos, dirs: DIRS, view: V(112, 580) },
  necron: { make: necron, dirs: DIRS, view: V(118) },
  big: { make: big, light: { monolith: TOMB_LIGHT }, view: { ...V(100, 1040), base: 0.24, line: 1.6 } },
  props: { make: props, light: { pylon: TOMB_LIGHT, tomb: TOMB_LIGHT, shard: TOMB_LIGHT }, view: { ...V(112, 640), base: 0.22, line: 1.5 } },
  eden: { make: eden, view: { ...V(112, 640), base: 0.22, line: 1.5 } },
  rome: { make: rome, view: { ...V(84, 960), base: 0.24, line: 1.5 } },
  portal: { make: portal, view: { ...V(84, 860), base: 0.2, line: 1.5 } },
  chest: { make: chest, view: { ...V(136, 420), base: 0.2 } },
  bosschest: { make: () => chest(true), view: { ...V(136, 620), base: 0.2 } },
  spikes: { make: spikes, dirs: DIRS, view: { ...V(116, 420), base: 0.3 } },
  aegis: { make: aegis, view: { ...V(120, 580), base: 0.26, line: 1.3 } },
  servos: { make: servos, dirs: DIRS, view: { ...V(150, 290), base: 0.3, line: 1.2 } },
  magos: { make: magos, dirs: DIRS, share: { pulse: FRONT, phase: FRONT, die: FRONT }, view: { ...V(72, 760), base: 0.29, line: 1.3 } },
  overlord: { make: overlord, dirs: DIRS, share: { pulse: FRONT, servo: FRONT, phase: FRONT, die: FRONT }, view: { ...V(72, 760), base: 0.27, line: 1.3 } },
  // The world boss: as a man, and on a sheet of its own as a daemon
  bloodsworn: { make: champion, dirs: DIRS, share: { enter: FRONT, phase: FRONT, blade_pulse: FRONT }, view: { ...V(66, 704), base: 0.28, line: 1.3 } },
  bloodsworn_demon: { make: daemon, dirs: DIRS, share: { demon_slam: FRONT, demon_pulse: FRONT, demon_phase: FRONT, demon_die: FRONT }, view: { ...V(56, 736), base: 0.33, line: 1.3 } },
  vendor: { make: vendor, dirs: DIRS, view: V(124, 420) },
  // From almost straight above, like the ground itself
  stages: { make: stages, view: { w: 800, h: 800, ppu: 80, base: 0.5, pitch: 1.34, line: 1.5 } },
  caster: { make: caster, dirs: DIRS, view: V(124) },
};
