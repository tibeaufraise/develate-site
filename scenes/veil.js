// Moving prism light (GetLayers "Light Veils", in our colours), as a texture the glass bends.
// Its engine, prism-flow.js, is generated code and stays as it came: it owns one hidden canvas,
// shared by every glass renderer on the page.
import * as THREE from 'three';
import { mountPrismFlow } from './prism-flow.js';

const SETTINGS = {"aspectRatio":1.777778,"background":[0.0196,0.0196,0.0275],"durationSeconds":60,"maxPixelRatio":0.6,"pace":0.4,"params":{"balanceX":0,"balanceY":0,"bend":48,"chromaSplit":28,"cornerRadius":12,"curve":"line","curveDepth":0,"customColors":[[0.67,0.62,0.95],[0.42,0.33,0.96],[0.93,0.9,1],[0.36,0.5,0.95]],"effectArea":"core","form":"flow","formRotate":0,"formRound":35,"formSize":50,"formSpin":0,"frameShape":"rect","glow":42,"grainAmount":42,"grainDistortion":50,"grainEnabled":false,"grainDrift":35,"grainScale":78,"grainSoftness":30,"height":50,"inset":0,"lens":{"angle":2,"bias":1,"count":35,"dispersion":0,"dispersionColor":0.46,"dispersionShift":0.11,"enabled":false,"focusCenter":0.8,"focusEdges":1,"grainMixer":0,"grainOverlay":0,"imageX":0,"imageY":0,"lensBulge":0,"lensCircle":0,"noise":0,"noiseFrequency":0.25,"noiseOffset":0,"perspective":0.1,"spread":0.97,"swirl":-0.14},"lightTravel":80,"masks":[],"masksEnabled":true,"mode":"ripple","phase":31,"pointer":{"color":35,"enabled":false,"glow":25,"grain":50,"pull":40,"reach":35,"smoothing":45},"position":50,"refraction":42,"saturation":86,"secondaryMotion":38,"shading":0,"softness":62,"spectrum":"custom","speed":3,"spread":70,"surfaceGrain":true,"wobble":42},"pauseOffscreen":false,"respectReducedMotion":true,"startSeconds":23.2246};

// The engine has no option to keep its picture after showing it, and a cleared one reads as
// black. The option is added while it makes its canvas, so its own code stays untouched.
function keepingPictures(make) {
  const own = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, options) {
    return own.call(this, type, String(type).startsWith('webgl') ? { ...options, preserveDrawingBuffer: true } : options);
  };
  try { return make(); } finally { HTMLCanvasElement.prototype.getContext = own; }
}

let shared = null;
function source() {
  if (shared) { shared.users++; return shared; }
  const box = document.createElement('div');
  box.setAttribute('aria-hidden', 'true'); box.className = 'dv-veil-source';
  // On screen but unseen: the engine sizes itself from this box (1100 x 620 at .6 of a pixel).
  box.style.cssText = 'position:fixed;left:0;top:0;width:1100px;height:619px;visibility:hidden;pointer-events:none;z-index:-1;contain:strict';
  document.body.append(box);
  const player = keepingPictures(() => mountPrismFlow(box, SETTINGS));
  const canvas = box.querySelector('canvas');
  if (!canvas) { player.destroy(); box.remove(); return null; }
  shared = { box, player, canvas, users: 1, awake: new Set() };
  return shared;
}

/** One reader per glass renderer. `read()` gives the newest picture, or null before the first. */
export function veil() {
  const from = source();
  if (!from) return null;
  const key = {};
  let texture = null, width = 0, height = 0;
  return {
    read() {
      const { canvas } = from;
      if (canvas.width < 2 || canvas.height < 2) return null;
      // A new texture when the size changed: three's storage is fixed.
      if (!texture || canvas.width !== width || canvas.height !== height) {
        texture?.dispose();
        ({ width, height } = canvas);
        texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.generateMipmaps = false; texture.minFilter = THREE.LinearFilter;
      }
      texture.needsUpdate = true;
      return texture;
    },
    /** The engine runs only while some glass is being drawn. */
    awake(on) {
      if (on) from.awake.add(key); else from.awake.delete(key);
      from.player.setPaused(!from.awake.size);
    },
    dispose() {
      texture?.dispose(); from.awake.delete(key);
      if (--from.users > 0) { from.player.setPaused(!from.awake.size); return; }
      from.player.destroy(); from.box.remove(); shared = null;
    },
  };
}
