import { marine } from "./marine.js";
import { big } from "./big.js";
import { TOMB_LIGHT } from "./necrontyr.js";
import { props } from "./props.js";
import { caster, mechanicus, orck, tau, tyranid } from "./enemies.js";
import { chaos, necron } from "./invaders.js";

const DIRS = ["s", "sw", "w", "nw", "n"];
const V = (ppu, w = 460) => ({ w, h: w, ppu, base: 0.27, line: 1.35 });

/** view: cell in pixels, pixels per unit, line weight, feet height (share of the cell). */
export const FIGURES = {
  player: { make: marine, dirs: DIRS, view: V(112) },
  orck: { make: orck, dirs: DIRS, view: V(128) },
  tyranid: { make: tyranid, dirs: DIRS, view: V(112) },
  tau: { make: tau, dirs: DIRS, view: V(120) },
  mechanicus: { make: mechanicus, dirs: DIRS, view: V(120) },
  chaos: { make: chaos, dirs: DIRS, view: V(112) },
  necron: { make: necron, dirs: DIRS, view: V(118) },
  big: { make: big, light: { monolith: TOMB_LIGHT }, view: { ...V(100, 1040), base: 0.24, line: 1.6 } },
  props: { make: props, light: { pylon: TOMB_LIGHT, tomb: TOMB_LIGHT, shard: TOMB_LIGHT }, view: { ...V(112, 640), base: 0.22, line: 1.5 } },
  caster: { make: caster, dirs: DIRS, view: V(124) },
};
