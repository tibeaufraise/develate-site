import { mountSportsPanel } from './sports-panel.js';
export const sports = [
  ['squat', 'Gym'], ['track', 'Running'], ['swim', 'Swimming'],
  ['trainer', 'Cycling'], ['boxing', 'Boxing'], ['climb', 'Climbing'],
  ['yoga', 'Yoga'], ['football', 'Football'], ['court', 'Basketball'],
  ['tennis', 'Tennis'], ['row', 'Rowing'], ['dance', 'Dance'],
  ['judo', 'Martial arts'], ['ridge', 'Trail running'],
];
export const asset = path => new URL(`../${path}`, import.meta.url).href;
const local = path => new URL(path, import.meta.url).href;
const arrow = '<span aria-hidden="true">↗</span>';
const button = `<button class="dv-button glass-pill" type="button" data-waitlist>Join the waitlist ${arrow}</button>`;
const mark = '<span class="dv-mark" aria-hidden="true"><i></i><i></i><i></i></span>';

export function mount(section, signal) {
  const type = section.dataset.scene;
  section.classList.add('dv-scene', `dv-${type}`);
  section.setAttribute('aria-labelledby', `${section.id}-heading`);
  const art = type === 'ring' ? `<div class="dv-photo-ring">${[13, 1, 0, 2, 3].map(i =>
    `<div class="dv-photo-pair" data-photo-sport="${i}"><img src="${asset(`media/wall/${sports[i][0]}.webp`)}" alt="" loading="lazy"><img src="${asset(`media/wall/${sports[i][0]}.webp`)}" alt="" loading="lazy"></div>`).join('')}</div>` :
    `<img class="dv-poster" src="${local(`${type}-still.svg`)}" alt="" loading="lazy">`;
  const stage = `<div class="dv-stage" aria-hidden="true"><div class="dv-fallback">${art}</div></div>`;
  if (type === 'ring') {
    section.innerHTML = `${stage}<div class="dv-ring-shade"></div>
      <header class="dv-ring-heading"><h2 id="${section.id}-heading">Pick your sport.</h2><p>A few of the thirty-odd, all in one app.</p></header>
      <div class="dv-ring-focus"><p class="dv-sport-number"><span data-sport-index>01</span><span> / 14</span></p>
        <button class="dv-open-sport" type="button" data-open-sport aria-label="Open Gym sample session"><span class="dv-sport-name" data-sport-name>Gym</span><span aria-hidden="true">↗</span></button>
        <div class="dv-dots" aria-label="Choose a sport">${sports.map(([, name], i) =>
          `<button type="button" data-sport="${i}" aria-label="Show ${name}" aria-pressed="${i === 0}"><i></i></button>`).join('')}</div>
        <p class="dv-drag-hint">Drag to look around <span aria-hidden="true">↔</span></p>
      </div><p class="dv-sr-only" data-sport-announcement role="status" aria-live="polite"></p>`;
    mountSportsPanel(section, signal);
    // The section, rather than the decorative canvas, is the keyboard target.
    section.tabIndex = 0;
    section.setAttribute('role', 'group');
    section.setAttribute('aria-labelledby', `${section.id}-heading`);
    section.setAttribute('aria-roledescription', 'carousel');
    section.setAttribute('aria-describedby', 'dv-ring-instructions');
    section.insertAdjacentHTML('beforeend', '<p id="dv-ring-instructions" class="dv-sr-only">Use left and right arrow keys to turn the sport cards. Press Enter to open the selected sample session. Escape closes it. Swipe horizontally to turn, or vertically to scroll.</p>');
    function fallbackSelect(index) {
      if (section.dataset.rendered === 'true') return;
      const selected = ((index % sports.length) + sports.length) % sports.length;
      section.querySelector('[data-sport-name]').textContent = sports[selected][1];
      section.querySelector('[data-sport-index]').textContent = String(selected + 1).padStart(2, '0');
      section.querySelector('[data-sport-announcement]').textContent = sports[selected][1];
      section.querySelectorAll('[data-sport]').forEach((dot, i) => dot.setAttribute('aria-pressed', String(i === selected)));
      section.querySelectorAll('.dv-photo-pair').forEach((pair, i) => {
        const photoIndex = (selected + i - 2 + sports.length) % sports.length;
        pair.dataset.photoSport = photoIndex;
        const file = sports[photoIndex][0];
        pair.querySelectorAll('img').forEach(img => { img.src = asset(`media/wall/${file}.webp`); });
      });
    }
    section.addEventListener('click', event => {
      const photo = event.target.closest('[data-photo-sport]');
      if (photo && section.dataset.rendered !== 'true') section.dispatchEvent(new CustomEvent('sportopen', { detail: Number(photo.dataset.photoSport) }));
      const dot = event.target.closest('[data-sport]');
      if (event.target.closest('[data-open-sport]')) section.dispatchEvent(new CustomEvent('sportopen', { detail: Number(section.querySelector('[data-sport-index]').textContent) - 1 }));
      if (dot) {
        fallbackSelect(Number(dot.dataset.sport));
        section.dispatchEvent(new CustomEvent('sportopen', { detail: Number(dot.dataset.sport) }));
      }
    }, { signal });
    section.addEventListener('keydown', event => {
      if (section.dataset.rendered === 'true' || section.dataset.session) return;
      if (event.key === 'Enter' && event.target === section) { event.preventDefault(); section.dispatchEvent(new CustomEvent('sportopen', { detail: Number(section.querySelector('[data-sport-index]').textContent) - 1 })); return; }
      if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      const current = Number(section.querySelector('[data-sport-index]').textContent) - 1;
      fallbackSelect(current + (event.key === 'ArrowRight' ? 1 : -1));
    }, { signal });
  } else if (type === 'glass') {
    section.innerHTML = `${stage}<div class="dv-glass-copy"><div><h2 id="${section.id}-heading">See straight<br>through the work.</h2>
        <p>Every rep, rest and split of a session, laid open.</p></div>${button}</div>
      <span class="dv-sr-only">A clear glass kettlebell bends the words 12 REPS behind it.</span>`;
  } else {
    section.innerHTML = `<div class="dv-close-identity"><div data-scene="mark" data-close-mark aria-hidden="true"></div><span>Develate</span></div><div class="dv-close-call">
      <h2 id="${section.id}-heading">Let it <em>show.</em></h2><p>Be there for the first session.</p>${button}</div>
      <footer class="dv-footer"><div class="dv-footer-top"><div><a class="dv-brand" href="#top">${mark}<span>Develate</span></a>
      <p>Films your training. Counts it. Shows it.</p></div>
      <nav aria-label="Footer"><a href="#film">Film</a><a href="#how">How it works</a><a href="#features">Features</a><a href="#sports">Sports</a><a href="#questions">Questions</a></nav></div>
      <nav class="dv-legal" aria-label="Legal"><a href="/legal/terms/">Terms</a><a href="/legal/privacy/">Privacy</a><a href="/legal/cookies/">Cookies</a><a href="/legal/acceptable-use/">Community rules</a><a href="/legal/copyright/">Copyright</a><a href="/legal/young-people/">Young people</a><a href="/legal/accessibility/">Accessibility</a><a href="/legal/privacy/#california">Do Not Sell or Share</a><a href="/legal/mentions-legales/" lang="fr">Mentions légales</a><a href="/legal/">All legal pages</a></nav>
      <div class="dv-footer-bottom"><span>© 2026 Develate</span><span>Coming to iPhone</span></div></footer>`;
  }
  return section.querySelector('.dv-stage');
}
