import { mount } from './content.js';
import { mountMarks } from './mark.js';
import { mountPills } from './pill.js';

const sheet = document.createElement('link');
sheet.rel = 'stylesheet'; sheet.href = new URL('./scenes.css', import.meta.url).href;
const stylesReady = new Promise(resolve => {
  if (Array.from(document.styleSheets || []).some(style => style.href === sheet.href)) {
    resolve(); return;
  }
  sheet.addEventListener('load', resolve, { once: true });
  sheet.addEventListener('error', resolve, { once: true });
  document.head.append(sheet);
});
const preference = matchMedia('(prefers-reduced-motion: reduce)');
const dprLimit = () => innerWidth < 650 || (Math.min(innerWidth, innerHeight) < 650 && matchMedia('(pointer: coarse)').matches) ? 1.5 : 2;
const pageEvents = new AbortController();
document.querySelectorAll('[data-scene="close"]').forEach(section => mount(section, pageEvents.signal));
const disposeMarks = mountMarks(), disposePills = mountPills();
const entries = [...document.querySelectorAll('[data-scene]')]
  .filter(section => ['ring', 'glass'].includes(section.dataset.scene))
  .map(section => ({ section, stage: mount(section, pageEvents.signal), runtime: null, failed: false,
    losses: 0, elapsed: 0, frames: 0, samples: [], lastFrame: 0, dirty: true,
    dpr: Math.min(devicePixelRatio || 1, dprLimit()) }));
let raf = 0, stopped = false, busy = false, queued = false, nearObserver;
let visibilityObserver, resizeObserver;
const constructors = {
  ring: () => import('./ring.js'), glass: () => import('./glass.js'),
};

function metrics(entry) {
  const rect = entry.section.getBoundingClientRect();
  const visible = rect.bottom > 0 && rect.top < innerHeight && rect.width > 0 && rect.height > 0;
  const distance = Math.max(0, rect.top - innerHeight, -rect.bottom);
  return { rect, visible, distance, center: Math.abs((rect.top + rect.bottom) / 2 - innerHeight / 2) };
}
function state(entry, value) { entry.section.dataset.sceneState = value; }

function release(entry, lose = true) {
  const runtime = entry.runtime;
  if (!runtime) return;
  entry.runtime = null;
  runtime.controller.abort();
  runtime.canvas.removeEventListener('webglcontextlost', runtime.onLost);
  runtime.scene?.dispose();
  runtime.renderer.dispose();
  if (lose) runtime.renderer.forceContextLoss();
  runtime.canvas.remove();
  entry.section.dataset.rendered = 'false';
  entry.lastFrame = 0; entry.samples.length = 0;
  state(entry, entry.failed ? 'fallback' : 'idle');
}

function size(entry) {
  const runtime = entry.runtime;
  if (!runtime?.scene) return;
  const width = entry.stage.clientWidth, height = entry.stage.clientHeight;
  if (!width || !height) return;
  entry.dpr = Math.min(entry.dpr, dprLimit(), devicePixelRatio || 1);
  runtime.renderer.setPixelRatio(entry.dpr);
  runtime.renderer.setSize(width, height, false);
  runtime.scene.resize(width, height, entry.dpr);
  entry.section.dataset.sceneDpr = String(entry.dpr);
  entry.dirty = true;
}

function draw(entry, now, still = false) {
  const runtime = entry.runtime;
  if (!runtime?.scene || document.hidden) return;
  const { rect, visible } = metrics(entry);
  if (!visible && !still) { entry.lastFrame = 0; return; }
  const delta = entry.lastFrame ? now - entry.lastFrame : 16.67;
  const dt = still || preference.matches ? 0 : Math.min(delta / 1000, .05);
  entry.lastFrame = now; entry.elapsed += dt;
  const progress = Math.max(0, Math.min(1, (innerHeight - rect.top) / (innerHeight + rect.height)));
  try {
    runtime.scene.update(dt, entry.elapsed, progress);
    entry.section.dataset.rendered = 'true';
    entry.frames++; entry.section.dataset.sceneFrames = String(entry.frames);
    entry.dirty = false;
    state(entry, preference.matches ? 'still' : visible ? 'running' : 'paused');
  } catch (error) {
    entry.failed = true; entry.section.dataset.sceneError = error.message;
    release(entry); return;
  }
  if (dt && entry.frames > 20 && delta < 250) {
    entry.samples.push(delta);
    if (entry.samples.length === 60) {
      const average = entry.samples.reduce((sum, value) => sum + value, 0) / 60;
      if (average > 22 && entry.dpr > .75) { entry.dpr = Math.max(.75, entry.dpr - .25); size(entry); }
      entry.samples.length = 0;
    }
  }
}

function tick(now) {
  raf = 0;
  if (stopped || document.hidden || preference.matches) return;
  let running = false;
  for (const entry of entries) {
    if (!entry.runtime?.scene) continue;
    if (metrics(entry).visible) { draw(entry, now); running ||= !!entry.runtime; }
    else { entry.lastFrame = 0; state(entry, 'paused'); }
  }
  if (running) raf = requestAnimationFrame(tick);
}
function wake() {
  if (stopped || document.hidden) return;
  if (preference.matches) {
    entries.forEach(entry => { if (entry.dirty && entry.runtime?.scene) draw(entry, performance.now(), true); });
  } else if (!raf && entries.some(entry => entry.runtime?.scene && metrics(entry).visible)) {
    raf = requestAnimationFrame(tick);
  }
}

async function start(entry) {
  state(entry, 'loading');
  // Slot allocation is serialized by reconcile, including asynchronous assets.
  const [{ WebGLRenderer, SRGBColorSpace, ACESFilmicToneMapping }, module] = await Promise.all([
    import('three'), constructors[entry.section.dataset.scene](), stylesReady,
  ]);
  if (stopped || document.hidden || metrics(entry).distance > innerHeight) { state(entry, 'idle'); return; }
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'low-power' });
  // Probe directly to avoid Three's console error when WebGL2 is unavailable.
  if (!context) { entry.failed = true; state(entry, 'fallback'); return; }
  let renderer;
  try { renderer = new WebGLRenderer({ canvas, context, antialias: true, alpha: false }); }
  catch (error) { context.getExtension('WEBGL_lose_context')?.loseContext(); throw error; }
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const controller = new AbortController();
  const onLost = event => {
    event.preventDefault();
    entry.losses++;
    // Recreate on a fresh canvas once; repeated loss stays on the still artwork.
    entry.failed = entry.losses > 1;
    release(entry, false); requestReconcile();
  };
  canvas.addEventListener('webglcontextlost', onLost);
  const runtime = { canvas, renderer, controller, onLost, scene: null };
  entry.runtime = runtime;
  entry.stage.append(canvas);
  let result;
  try {
    result = await module.create({ renderer, section: entry.section, reduced: preference.matches, signal: controller.signal });
    if (entry.runtime !== runtime || controller.signal.aborted) { result.dispose(); return; }
    runtime.scene = result;
    size(entry);
    draw(entry, performance.now(), true);
  } catch (error) {
    if (controller.signal.aborted) return;
    entry.failed = true; entry.section.dataset.sceneError = error.message;
    release(entry);
  }
}

async function reconcile() {
  if (busy || stopped) return;
  busy = true;
  try {
    while (queued && !stopped) {
      queued = false;
      if (document.hidden) {
        cancelAnimationFrame(raf); raf = 0;
        entries.forEach(entry => { entry.lastFrame = 0; if (entry.runtime) state(entry, 'paused'); });
        continue;
      }
      const wanted = entries.filter(entry => !entry.failed && metrics(entry).distance <= innerHeight)
        .sort((a, b) => {
          const x = metrics(a), y = metrics(b);
          return Number(y.visible) - Number(x.visible) || x.distance - y.distance || x.center - y.center;
        }).slice(0, 2);
      entries.filter(entry => entry.runtime && !wanted.includes(entry)).forEach(entry => release(entry));
      for (const entry of wanted) {
        if (stopped || document.hidden) break;
        if (!entry.runtime) {
          try { await start(entry); }
          catch (error) { entry.failed = true; entry.section.dataset.sceneError = error.message; release(entry); state(entry, 'fallback'); }
        }
      }
      wake();
    }
  } finally { busy = false; }
}
function requestReconcile() { queued = true; void reconcile(); }
function observeNear() {
  nearObserver?.disconnect();
  nearObserver = new IntersectionObserver(requestReconcile, { rootMargin: `${innerHeight}px 0px` });
  entries.forEach(entry => nearObserver.observe(entry.section));
}

visibilityObserver = new IntersectionObserver(requestReconcile, { threshold: [0, .01, .25, .5, .75, 1] });
resizeObserver = new ResizeObserver(items => {
  items.forEach(({ target }) => { const entry = entries.find(item => item.section === target); if (entry) size(entry); });
  requestReconcile();
});
entries.forEach(entry => { visibilityObserver.observe(entry.section); resizeObserver.observe(entry.section); });
observeNear();
document.addEventListener('visibilitychange', requestReconcile, { signal: pageEvents.signal });
window.addEventListener('resize', () => { observeNear(); requestReconcile(); }, { signal: pageEvents.signal, passive: true });
preference.addEventListener('change', () => {
  cancelAnimationFrame(raf); raf = 0;
  entries.forEach(entry => { release(entry); entry.dirty = true; });
  requestReconcile();
}, { signal: pageEvents.signal });
// BFCache pages must resume; a permanent navigation can release all resources.
window.addEventListener('pagehide', event => {
  cancelAnimationFrame(raf); raf = 0;
  if (!event.persisted) disposeScenes();
}, { signal: pageEvents.signal });
window.addEventListener('pageshow', requestReconcile, { signal: pageEvents.signal });

export function disposeScenes() {
  disposeMarks(); disposePills();
  stopped = true; cancelAnimationFrame(raf); raf = 0;
  pageEvents.abort(); nearObserver?.disconnect(); visibilityObserver.disconnect(); resizeObserver.disconnect();
  entries.forEach(entry => release(entry));
}
