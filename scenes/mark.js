import { smallRenderer } from './small-renderer.js';

// Mirrored in scenes.css ([data-close-mark] .dv-mark-canvas).
const CLOSE_BLEED_X = .9, CLOSE_BLEED_Y = .4;

export function mountMarks() {
  return smallRenderer({
    selector: '[data-scene="mark"]',
    install(item, signal) {
      const still = document.createElement('span'); still.className = 'dv-mark-still'; still.setAttribute('aria-hidden', 'true');
      still.innerHTML = '<i></i><i></i><i></i>'; item.element.append(still);
      item.element.addEventListener('pointermove', event => {
        const rect = item.element.getBoundingClientRect();
        item.x = (event.clientX - rect.left) / rect.width * 2 - 1;
        item.y = (event.clientY - rect.top) / rect.height * 2 - 1;
      }, { signal, passive: true });
      item.element.addEventListener('pointerleave', () => { item.x = item.y = 0; }, { signal });
      return () => still.remove();
    },
    frame(item, rect) {
      const supplied = Number.parseFloat(getComputedStyle(item.element).getPropertyValue('--mark-in'));
      const progress = item.element.hasAttribute('data-close-mark') ? (innerHeight - rect.top) / (innerHeight * .55) : supplied;
      const close = item.element.hasAttribute('data-close-mark');
      // In the closing section the light is seen around the bars too; elsewhere only inside them.
      return { progress: Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 1)), x: item.x, y: item.y,
        ...(close ? { bleedX: CLOSE_BLEED_X, bleedY: CLOSE_BLEED_Y, around: 1 } : {}) };
    },
  });
}
