// A single reversible clock. The stages overlap, so the opening is one motion and not six
// stops, but they always begin and end in this order: a later stage is never ahead of an earlier one.
export const DURATION = 3.9;
export const ease = value => { const t = Math.max(0, Math.min(1, value)); return t * t * (3 - 2 * t); };
const STAGES = { centre: [0, .9], grow: [.55, 1.55], fold: [1.2, 2.25], moving: [2, 2.6], slide: [2.1, 3], panel: [2.8, DURATION] };
export function phases(time) {
  return Object.fromEntries(Object.entries(STAGES).map(([name, [from, to]]) => [name, ease((time - from) / (to - from))]));
}
export function motionClock() {
  let value = 0, direction = 0, selected = null, pending = null;
  return {
    open(index) {
      if (selected !== null) { if (selected !== index) { pending = index; direction = -1; } }
      else { selected = index; direction = 1; }
    },
    close() { pending = null; direction = -1; },
    step(dt) {
      value = Math.max(0, Math.min(DURATION, value + direction * dt));
      let ended = false, next = null;
      if (value === 0 && direction < 0) { ended = true; selected = null; direction = 0; next = pending; pending = null; }
      if (value === DURATION) direction = 0;
      return { value, selected, ended, next, direction, ...phases(value) };
    },
    get selected() { return selected; },
  };
}
