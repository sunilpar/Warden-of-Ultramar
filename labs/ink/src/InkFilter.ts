/**
 * Ink filter (Phaser 4): outline, tone bands, hatching and an optional edge pass.
 *
 * Attach it ONCE to a Layer or camera, not once per sprite: one pass then
 * covers every actor. Colours are premultiplied, so tone work divides by alpha
 * first. Hatching is anchored to world pixels so it does not swim when the
 * camera scrolls.
 */
import Phaser from "phaser";

const NODE = "FilterWardenInk";

const FRAG = `
#pragma phaserTemplate(shaderName)
precision highp float;
uniform sampler2D uMainSampler;
uniform vec2 uResolution;
uniform vec2 uScroll;
uniform vec3 uInk;
uniform float uOutline;
uniform float uBands;
uniform float uHatch;
uniform float uEdge;
varying vec2 outTexCoord;

const vec3 LUMA = vec3(0.299, 0.587, 0.114);

vec4 at(vec2 px) { return texture2D(uMainSampler, outTexCoord + px / uResolution); }
float lumaAt(vec2 px) { return dot(at(px).rgb, LUMA); }

void main ()
{
    vec4 src = at(vec2(0.0));
    vec3 rgb = src.a > 0.0 ? src.rgb / src.a : vec3(0.0);
    float tone = dot(rgb, LUMA);

    // Tone bands: snap brightness, keep hue. Shadows lean cool, lights warm.
    if (uBands > 0.0) {
        float stepped = (floor(tone * uBands) + 0.5) / uBands;
        vec3 banded = rgb * (stepped / max(tone, 0.04));
        banded *= mix(vec3(0.88, 0.92, 1.12), vec3(1.06, 1.02, 0.94), stepped);
        rgb = mix(rgb, clamp(banded, 0.0, 1.0), 0.65);
    }

    // Hatching: diagonal strokes in the darks, crossed in the deepest darks.
    if (uHatch > 0.0) {
        vec2 world = vec2(outTexCoord.x, 1.0 - outTexCoord.y) * uResolution + uScroll;
        float a = step(0.72, fract((world.x + world.y) / 6.0));
        float b = step(0.72, fract((world.x - world.y) / 6.0));
        float strokes = max(a * step(tone, 0.34), b * step(tone, 0.18));
        rgb = mix(rgb, uInk, strokes * uHatch);
    }

    // Sobel on brightness.
    if (uEdge > 0.0) {
        float tl = lumaAt(vec2(-1.0, 1.0)), t = lumaAt(vec2(0.0, 1.0)), tr = lumaAt(vec2(1.0, 1.0));
        float l = lumaAt(vec2(-1.0, 0.0)), r = lumaAt(vec2(1.0, 0.0));
        float bl = lumaAt(vec2(-1.0, -1.0)), b = lumaAt(vec2(0.0, -1.0)), br = lumaAt(vec2(1.0, -1.0));
        float gx = (tr + 2.0 * r + br) - (tl + 2.0 * l + bl);
        float gy = (tl + 2.0 * t + tr) - (bl + 2.0 * b + br);
        rgb = mix(rgb, uInk, smoothstep(0.55, 1.1, length(vec2(gx, gy))) * uEdge);
    }

    vec4 color = vec4(rgb * src.a, src.a);

    // Outline: ink wherever a neighbour is solid and this pixel is not.
    if (uOutline > 0.0) {
        float d = uOutline * 0.7071;
        float near = max(max(at(vec2(uOutline, 0.0)).a, at(vec2(-uOutline, 0.0)).a),
                         max(at(vec2(0.0, uOutline)).a, at(vec2(0.0, -uOutline)).a));
        near = max(near, max(max(at(vec2(d, d)).a, at(vec2(-d, d)).a),
                             max(at(vec2(d, -d)).a, at(vec2(-d, -d)).a)));
        float ink = smoothstep(0.4, 0.6, near) * (1.0 - src.a);
        color += vec4(uInk * ink, ink);
    }

    gl_FragColor = color;
}
`;

export interface InkOptions {
  /** Outline thickness in screen pixels. 0 = off. */
  outline?: number;
  /** Number of brightness steps. 0 = off. */
  bands?: number;
  /** Hatching strength in dark areas, 0..1. */
  hatch?: number;
  /** Interior edge strength, 0..1. */
  edge?: number;
}

export class Ink extends Phaser.Filters.Controller {
  outline: number;
  bands: number;
  hatch: number;
  edge: number;
  /** Near-black with a blue lean; pure black looks like a hole. */
  color: [number, number, number] = [0.06, 0.05, 0.08];

  constructor(
    camera: Phaser.Cameras.Scene2D.Camera,
    /** The camera that scrolls the world; anchors the hatching. */
    readonly world: Phaser.Cameras.Scene2D.Camera,
    options: InkOptions = {},
  ) {
    super(camera, NODE);
    this.outline = options.outline ?? 0;
    this.bands = options.bands ?? 0;
    this.hatch = options.hatch ?? 0;
    this.edge = options.edge ?? 0;
  }
}

class InkNode extends Phaser.Renderer.WebGL.RenderNodes.BaseFilterShader {
  constructor(manager: Phaser.Renderer.WebGL.RenderNodes.RenderNodeManager) {
    super(NODE, manager, undefined, FRAG);
  }

  setupUniforms(
    controller: Phaser.Filters.Controller,
    context: Phaser.Renderer.WebGL.DrawingContext,
  ): void {
    const ink = controller as Ink;
    const set = (name: string, value: number | number[]) =>
      this.programManager.setUniform(name, value);
    set("uResolution", [context.width, context.height]);
    set("uScroll", [ink.world.scrollX, ink.world.scrollY]);
    set("uInk", ink.color);
    set("uOutline", ink.outline);
    set("uBands", ink.bands);
    set("uHatch", ink.hatch);
    set("uEdge", ink.edge);
  }
}

/** Pass to the game config as `render: { renderNodes }`. */
export const inkRenderNodes = { [NODE]: InkNode };
