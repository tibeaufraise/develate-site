/* Shared ground for the page modules: smooth scrolling, scroll progress, small maths and word splitting. */
export const root = document.documentElement
export const gsap = window.gsap
export const ScrollTrigger = window.ScrollTrigger
// Without the animation libraries the page falls back to its plain form.
if (root.classList.contains('motion') && !(gsap && ScrollTrigger)) root.classList.replace('motion', 'calm')
export const motion = root.classList.contains('motion')

export const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v))
export const lerp = (a, b, t) => a + (b - a) * t
/** 0 before `a`, 1 after `b`, straight in between. */
export const span = (v, a, b) => clamp((v - a) / (b - a))
export const smooth = t => t * t * (3 - 2 * t)
export const easeOut = t => 1 - Math.pow(1 - t, 3)
export const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
export const $ = (sel, el = document) => el.querySelector(sel)
export const $$ = (sel, el = document) => Array.from(el.querySelectorAll(sel))
export const wide = () => window.matchMedia('(min-width: 900px) and (min-height: 560px)').matches

let lenis = null
export const getLenis = () => lenis

/** Starts smooth scrolling and keeps ScrollTrigger in step with it. */
export function startScroll() {
  if (!motion) return
  gsap.registerPlugin(ScrollTrigger)
  ScrollTrigger.config({ ignoreMobileResize: true })
  if (window.Lenis) {
    lenis = new window.Lenis({ lerp: 0.115, wheelMultiplier: 1, anchors: { offset: 0 }, autoRaf: false })
    lenis.on('scroll', ScrollTrigger.update)
    gsap.ticker.add(time => lenis.raf(time * 1000))
    gsap.ticker.lagSmoothing(0)
  }
  // Sections below can change height when the scenes or fonts arrive: measure again, but not on every frame.
  let timer = 0
  let lastHeight = document.body.scrollHeight
  const again = () => {
    const h = document.body.scrollHeight
    if (Math.abs(h - lastHeight) < 2) return
    lastHeight = h
    clearTimeout(timer)
    timer = setTimeout(() => ScrollTrigger.refresh(), 120)
  }
  if ('ResizeObserver' in window) new ResizeObserver(again).observe(document.body)
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => ScrollTrigger.refresh())
  window.addEventListener('load', () => ScrollTrigger.refresh(), { once: true })
  window.addEventListener('orientationchange', () => setTimeout(() => ScrollTrigger.refresh(), 350))
  const pinQuery = window.matchMedia('(min-width: 900px) and (min-height: 560px)')
  if (pinQuery.addEventListener) pinQuery.addEventListener('change', () => ScrollTrigger.refresh())
}

/** Calls `fn(progress 0..1)` while `el` travels through its sticky scroll: from its top at the top of the screen to its bottom at the bottom. */
export function onTravel(el, fn, opts = {}) {
  return ScrollTrigger.create({
    trigger: el,
    start: opts.start || 'top top',
    end: opts.end || 'bottom bottom',
    onUpdate: self => fn(self.progress, self),
    onRefresh: self => fn(self.progress, self),
  })
}

/** Runs `enter` once when `el` comes near the screen. */
export function whenNear(el, enter, margin = '100% 0px') {
  if (!('IntersectionObserver' in window)) { enter(); return }
  const io = new IntersectionObserver(entries => {
    if (entries.some(e => e.isIntersecting)) { io.disconnect(); enter() }
  }, { rootMargin: margin })
  io.observe(el)
}

/** Tells `fn(true|false)` whenever `el` enters or leaves the screen. */
export function whileSeen(el, fn, threshold = 0.2) {
  if (!('IntersectionObserver' in window)) { fn(true); return }
  new IntersectionObserver(entries => entries.forEach(e => fn(e.isIntersecting)), { threshold }).observe(el)
}

/** Wraps every word under `el` in a span.w and returns the spans in reading order. Markup like <em> is kept. */
export function splitWords(el) {
  const words = []
  const walk = node => {
    Array.from(node.childNodes).forEach(child => {
      if (child.nodeType === 1) { walk(child); return }
      if (child.nodeType !== 3) return
      const parts = child.textContent.split(/([ \t\n\r]+)/)   // not \s: a no-break space keeps its words together
      const frag = document.createDocumentFragment()
      parts.forEach(part => {
        if (!part) return
        if (/^[ \t\n\r]+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return }
        const w = document.createElement('span')
        w.className = 'w'
        w.textContent = part
        words.push(w)
        frag.appendChild(w)
      })
      node.replaceChild(frag, child)
    })
  }
  walk(el)
  return words
}

/** A word (or any small element) arriving: from a little lower, blurred and clear. `t` 0..1. */
export function arrive(el, t) {
  if (el._t === t) return
  el._t = t
  const s = el.style
  if (t <= 0) { s.opacity = '0'; s.transform = 'translate3d(0,.42em,0)'; s.filter = 'none'; return }
  if (t >= 1) { s.opacity = '1'; s.transform = 'none'; s.filter = 'none'; return }
  const e = easeOut(t)
  s.opacity = e.toFixed(3)
  s.transform = `translate3d(0,${((1 - e) * 0.42).toFixed(3)}em,0)`
  s.filter = `blur(${((1 - e) * 9).toFixed(2)}px)`
}

export const two = n => String(n).padStart(2, '0')
export const clock = secs => `${Math.floor(secs / 60)}:${two(Math.floor(secs % 60))}`
