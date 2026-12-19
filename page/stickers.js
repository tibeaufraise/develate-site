/* 03 Post: the stickers on the clip can be dragged to where you want them. They stay inside the clip, settle gently against its
   margins, corners and middle, move with the arrow keys when focused, and keep their place while the page is open. */
import { $, $$, clamp } from './core.js'

const MARGIN = 0.06            // the clip's inner margin, as a share of its width
const SNAP_PX = 16             // closer than this to a margin or the middle, a sticker settles onto it
const KEY_STEP = 8
const KEY_STEP_BIG = 32
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

export function initStickers(clip) {
  if (!clip) return
  const hint = $('[data-clip-hint]', clip)
  const place = new Map()      // sticker -> { x, y } offset from where it was first put, in px

  /** How far a sticker may move from its resting place, in px each way. */
  function room(stk) {
    const p = place.get(stk) || { x: 0, y: 0 }
    const c = clip.getBoundingClientRect()
    const r = stk.getBoundingClientRect()
    const m = c.width * MARGIN * 0.5
    const left = r.left - p.x
    const top = r.top - p.y
    return { minX: c.left + m - left, maxX: c.right - m - (left + r.width), minY: c.top + m - top, maxY: c.bottom - m - (top + r.height), c, r, left, top }
  }

  function put(stk, x, y, snap) {
    const k = room(stk)
    let nx = clamp(x, Math.min(k.minX, 0), Math.max(k.maxX, 0))
    let ny = clamp(y, Math.min(k.minY, 0), Math.max(k.maxY, 0))
    if (snap) {
      const m = k.c.width * MARGIN
      const lines = (lo, hi, size, start) => [lo + m - start, hi - m - size - start, (lo + hi - size) / 2 - start]
      const near = (v, targets) => targets.reduce((best, t) => (Math.abs(t - v) <= Math.min(SNAP_PX, best === v ? SNAP_PX : Math.abs(best - v)) ? t : best), v)
      nx = near(nx, lines(k.c.left, k.c.right, k.r.width, k.left))
      ny = near(ny, lines(k.c.top, k.c.bottom, k.r.height, k.top).slice(0, 2))
    }
    place.set(stk, { x: nx, y: ny })
    stk.style.setProperty('--x', `${nx.toFixed(1)}px`)
    stk.style.setProperty('--y', `${ny.toFixed(1)}px`)
  }

  const placed = () => { clip.classList.add('is-placed'); if (hint) hint.hidden = true }

  $$('[data-stk]', clip).forEach(stk => {
    stk.tabIndex = 0
    stk.setAttribute('role', 'group')
    stk.setAttribute('aria-roledescription', 'sticker you can move')
    stk.setAttribute('aria-keyshortcuts', 'ArrowLeft ArrowRight ArrowUp ArrowDown')
    let drag = null
    stk.addEventListener('pointerdown', e => {
      if (e.button || !stk.classList.contains('is-on')) return
      const p = place.get(stk) || { x: 0, y: 0 }
      drag = { id: e.pointerId, x: e.clientX - p.x, y: e.clientY - p.y }
      stk.setPointerCapture(e.pointerId)
      stk.classList.add('is-drag')
      e.preventDefault()
    })
    stk.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return
      put(stk, e.clientX - drag.x, e.clientY - drag.y, false)
    })
    const drop = e => {
      if (!drag || e.pointerId !== drag.id) return
      drag = null
      stk.classList.remove('is-drag')
      const p = place.get(stk) || { x: 0, y: 0 }
      put(stk, p.x, p.y, true)
      placed()
    }
    stk.addEventListener('pointerup', drop)
    stk.addEventListener('pointercancel', drop)
    stk.addEventListener('keydown', e => {
      const dir = ARROWS[e.key]
      if (!dir || !stk.classList.contains('is-on')) return
      e.preventDefault()
      const p = place.get(stk) || { x: 0, y: 0 }
      const step = e.shiftKey ? KEY_STEP_BIG : KEY_STEP
      put(stk, p.x + dir[0] * step, p.y + dir[1] * step, false)
      placed()
    })
  })

  // A clip that changes size keeps every sticker inside it.
  if ('ResizeObserver' in window) new ResizeObserver(() => place.forEach((p, stk) => { if (stk.classList.contains('is-on')) put(stk, p.x, p.y, false) })).observe(clip)
}
