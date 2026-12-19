// One lazily allocated WebGL canvas per kind; every host owns only a 2D copy.
export function smallRenderer({ selector, install, frame, pill = false }) {
  const items = new Map(), events = new AbortController();
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  let runtime, loading = false, failed = false, stopped = false, raf = 0, last = 0, time = 0;
  const visible = new IntersectionObserver(entries => {
    entries.forEach(entry => { const item = items.get(entry.target); if (item) item.visible = entry.isIntersecting; });
    wake();
  });
  const resize = new ResizeObserver(() => wake());
  function scan() {
    for (const [element, item] of items) if (!element.isConnected) {
      visible.unobserve(element); resize.unobserve(element); item.canvas.remove(); item.cleanup?.(); items.delete(element);
    }
    document.querySelectorAll(selector).forEach(element => {
      if (items.has(element)) return;
      const canvas = document.createElement('canvas'); canvas.setAttribute('aria-hidden', 'true');
      canvas.className = pill ? 'dv-pill-canvas' : 'dv-mark-canvas';
      const context = canvas.getContext('2d');
      if (!context) return;
      const item = { element, canvas, context, visible: false, x: 0, y: 0, hover: 0, press: 0 };
      item.cleanup = install?.(item, events.signal);
      element.append(canvas); items.set(element, item); visible.observe(element); resize.observe(element);
    });
    wake();
  }
  const changes = new MutationObserver(scan);
  changes.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'data-scene'] });
  function release() {
    cancelAnimationFrame(raf); raf = 0; last = 0;
    if (runtime) { runtime.canvas.removeEventListener('webglcontextlost', runtime.onLost); runtime.glass?.dispose(); runtime.renderer.dispose(); runtime.renderer.forceContextLoss(); runtime = null; }
    items.forEach(item => { item.canvas.style.visibility = 'hidden'; });
  }
  async function start() {
    loading = true;
    try {
      const [THREE, { createGlass }] = await Promise.all([import('three'), import('./close.js')]);
      if (stopped || preference.matches || document.hidden) return;
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'low-power' });
      if (!context) { failed = true; return; }
      const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: false, antialias: true });
      renderer.setPixelRatio(1); renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
      const onLost = event => { event.preventDefault(); failed = true; release(); };
      runtime = { renderer, glass: null, canvas, onLost };
      runtime.glass = createGlass({ renderer, pill });
      canvas.addEventListener('webglcontextlost', onLost, { signal: events.signal });
    } catch (error) {
      failed = true; release();
      items.forEach(item => { item.element.dataset.glassError = error.message; });
    } finally { loading = false; wake(); }
  }
  function wake() {
    if (stopped || failed || preference.matches || document.hidden || ![...items.values()].some(item => item.visible)) return;
    if (!runtime) { if (!loading) void start(); return; }
    if (!raf) raf = requestAnimationFrame(tick);
  }
  function tick(now) {
    raf = 0;
    if (document.hidden || stopped || preference.matches) { last = 0; runtime?.glass.setAwake?.(false); return; }
    const current = [...items.values()].filter(item => item.visible && item.element.isConnected);
    if (!current.length) { last = 0; runtime.glass.setAwake?.(false); return; }
    runtime.glass.setAwake?.(true);
    if (last && now - last < 32) { wake(); return; }
    time += last ? Math.min((now - last) / 1000, .08) : 0; last = now;
    try {
      for (const item of current) {
        // Pressing scales the whole button. Keep its texture at the unscaled size.
        const rect = pill && item.element.offsetWidth
          ? { width: item.element.offsetWidth, height: item.element.offsetHeight }
          : item.element.getBoundingClientRect();
        if (!rect.width || !rect.height) continue;
        const values = frame(item, rect), bleedX = values.bleedX || 0, bleedY = values.bleedY || 0;
        const fullWidth = rect.width * (1 + bleedX * 2), fullHeight = rect.height * (1 + bleedY * 2);
        // A mark with light around it is one large picture; everything else stays small.
        const [maxWidth, maxHeight] = pill ? [960, 160] : bleedX ? [2184, 1208] : [1200, 1032];
        const scale = Math.min(devicePixelRatio || 1, 2, maxWidth / fullWidth, maxHeight / fullHeight);
        const width = Math.max(2, Math.round(fullWidth * scale)), height = Math.max(2, Math.round(fullHeight * scale));
        if (item.canvas.width !== width || item.canvas.height !== height) { item.canvas.width = width; item.canvas.height = height; }
        runtime.glass.draw({ width, height, time, ...values });
        item.context.clearRect(0, 0, width, height);
        item.context.drawImage(runtime.canvas, 0, 0, width, height);
        item.canvas.style.visibility = 'visible';
      }
    } catch (error) {
      current.forEach(item => { item.element.dataset.glassError = error.message; });
      failed = true; release(); return;
    }
    wake();
  }
  preference.addEventListener('change', () => { release(); wake(); }, { signal: events.signal });
  document.addEventListener('visibilitychange', () => {
    cancelAnimationFrame(raf); raf = 0; last = 0; wake();
  }, { signal: events.signal });
  scan();
  return () => {
    stopped = true; events.abort(); changes.disconnect(); visible.disconnect(); resize.disconnect(); release();
    items.forEach(item => { item.canvas.remove(); item.cleanup?.(); }); items.clear();
  };
}
