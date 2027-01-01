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

const DIRS = ["s", "sw", "w", "nw", "n"];
const V = (ppu, w = 460) => ({ w, h: w, ppu, base: 0.27, line: 1.35 });

/** The player's sword and shield have a sheet of their own: with them the first would be too large for some graphics cards. */
const ARMS = ["sword", "bash", "charge"];
const marinePart = (arms) => () => { const m = marine(); return { ...m, anims: Object.fromEntries(Object.entries(m.anims).filter(([k]) => ARMS.includes(k) === arms)) }; };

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
  chest: { make: chest, view: { ...V(136, 420), base: 0.2 } },
  spikes: { make: spikes, dirs: DIRS, view: { ...V(116, 420), base: 0.3 } },
  aegis: { make: aegis, view: { ...V(120, 580), base: 0.26, line: 1.3 } },
  servos: { make: servos, dirs: DIRS, view: { ...V(150, 290), base: 0.3, line: 1.2 } },
  caster: { make: caster, dirs: DIRS, view: V(124) },
};
