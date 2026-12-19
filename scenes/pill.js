import { smallRenderer } from './small-renderer.js';

export function mountPills() {
  return smallRenderer({
    selector: 'button.glass-pill, a.glass-pill', pill: true,
    install(item, signal) {
      for (const type of ['pointerenter', 'focus']) item.element.addEventListener(type, () => { item.hover = 1; }, { signal });
      for (const type of ['pointerleave', 'blur']) item.element.addEventListener(type, () => { item.hover = item.press = 0; }, { signal });
      item.element.addEventListener('pointerdown', () => { item.press = 1; }, { signal });
      for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, () => { item.press = 0; }, { signal });
      item.element.addEventListener('keydown', event => { if ([' ', 'Enter'].includes(event.key)) item.press = 1; }, { signal });
      item.element.addEventListener('keyup', () => { item.press = 0; }, { signal });
    },
    frame(item) {
      item.intensity = (item.intensity || 0) + ((item.press ? 1 : item.hover * .55) - (item.intensity || 0)) * .18;
      return { intensity: item.intensity };
    },
  });
}
