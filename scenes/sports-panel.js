import { sports, asset } from './content.js';
import { sessionContent } from './sessions.js';

const panels = new WeakMap();
export function sportsPanel(section) { return panels.get(section); }
export function mountSportsPanel(section, signal) {
  const id = `${section.id}-session-title`;
  const panel = document.createElement('div');
  panel.className = 'dv-session'; panel.hidden = true; panel.inert = true;
  panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-labelledby', id);
  panel.innerHTML = `<button class="dv-session-close" type="button" aria-label="Close sample session">Close <span aria-hidden="true">×</span></button>
    <div class="dv-session-body" data-lenis-prevent><header data-arrive><p>Sample session</p><h3 id="${id}"></h3></header><div data-session-content></div>
    <label class="dv-sport-switch" data-arrive>Try another sport<select aria-label="Try another sport">${sports.map(([, name], i) => `<option value="${i}">${name}</option>`).join('')}</select></label></div>`;
  section.append(panel);
  const body = panel.querySelector('.dv-session-body');
  let returnFocus, openIndex = -1, focused = false;
  const dispatch = (type, detail) => section.dispatchEvent(new CustomEvent(type, { detail }));
  panel.querySelector('button').addEventListener('click', () => dispatch('sportclose'), { signal });
  panel.querySelector('select').addEventListener('change', event => dispatch('sportopen', Number(event.target.value)), { signal });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && openIndex >= 0) { event.preventDefault(); dispatch('sportclose'); }
  }, { signal });
  const fallbackImage = document.createElement('img'); fallbackImage.className = 'dv-session-still'; fallbackImage.alt = '';
  fallbackImage.hidden = true; section.append(fallbackImage);
  const api = {
    begin(index) {
      if (!returnFocus) returnFocus = section.contains(document.activeElement) ? document.activeElement : section;
      openIndex = index; focused = false; panel.hidden = false; panel.inert = false;
      panel.querySelector('h3').textContent = sports[index][1];
      panel.querySelector('[data-session-content]').innerHTML = sessionContent(sports[index][1]);
      body.scrollTop = 0;
      panel.querySelector('select').value = String(index);
      panel.querySelectorAll('[data-arrive]').forEach((element, i) => { element.dataset.step = i; });
      section.dataset.session = 'opening';
      section.querySelector('.dv-ring-focus').inert = true;
    },
    progress(value, ready = false) {
      if (ready && focused) return;
      panel.style.setProperty('--session-in', value);
      panel.querySelectorAll('[data-arrive]').forEach((element, i) => {
        const amount = Math.max(0, Math.min(1, value * 1.55 - i * .09));
        element.style.opacity = amount; element.style.transform = amount === 1 ? 'none' : `translateY(${(1 - amount) * 18}px)`;
      });
      // Keep the scrollport hit-testable as soon as its contents appear.
      body.inert = value === 0;
      if (ready && !focused) { panel.querySelector('button').focus({ preventScroll: true }); focused = true; section.dataset.session = 'open'; }
    },
    end(restore = true, reset = false) {
      panel.hidden = true; panel.inert = true; fallbackImage.hidden = true; openIndex = -1;
      delete section.dataset.session;
      section.querySelector('.dv-ring-focus').inert = false;
      if (reset) returnFocus = null;
      if (restore) { if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true }); returnFocus = null; }
    },
    fallback(index) {
      api.begin(index); fallbackImage.src = asset(`media/wall/${sports[index][0]}.webp`);
      fallbackImage.hidden = false; api.progress(1, true);
    },
  };
  section.addEventListener('sportopen', event => {
    if (section.dataset.rendered !== 'true') api.fallback(event.detail);
  }, { signal });
  section.addEventListener('sportclose', () => {
    if (section.dataset.rendered !== 'true') api.end();
  }, { signal });
  panels.set(section, api);
  return api;
}
