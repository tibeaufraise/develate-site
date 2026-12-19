/* 3. How it works: 01 Film (a phone that changes state), 02 Count (a sideways slide), 03 Post (a sheet that slides over). */
import { $, $$, span, smooth, easeInOut, clock, onTravel, wide, motion, getLenis } from './core.js'
import { setNums } from './count.js'
import { initStickers } from './stickers.js'

const FILM_STATES = [0.34, 0.67]         // where 01 changes from filming to dimmed to waiting
const START_SECS = 17 * 60 + 40
const END_SECS = 37 * 60 + 54
const SLIDE = [0.4, 0.6]                 // 02: the sideways slide
const NUMS_FILL = [0.58, 0.88]           // 02: numbers, bars and calendar fill in
const COVER = [0.36, 0.62]               // 03: the second sheet slides over the first
const AUTO_STICKERS = [['song', 0.76], ['when', 0.88]]

function setTab(tabs, index) {
  tabs.forEach((t, i) => {
    t.classList.toggle('is-on', i === index)
    if (i === index) t.setAttribute('aria-current', 'true'); else t.removeAttribute('aria-current')
  })
}

/** Tabs in a pinned chapter scroll to the part of the chapter that shows their panel. */
function wireTabs(chapter, tabs, stops) {
  tabs.forEach((tab, i) => tab.addEventListener('click', e => {
    if (!wide()) return
    e.preventDefault()
    e.stopPropagation()             // lenis listens for anchor clicks on window and would scroll elsewhere
    const top = chapter.getBoundingClientRect().top + window.scrollY
    const y = top + stops[i] * (chapter.offsetHeight - window.innerHeight)
    const lenis = getLenis()
    if (lenis) lenis.scrollTo(y, { duration: 1.1 }); else window.scrollTo({ top: y, behavior: 'smooth' })
  }))
}

/** The three bars in a chapter's pill fill one after the other: `edges` are the four points of the chapter's scroll between them. */
function chapterBars(ch, edges) {
  const bars = $$('[data-ch-bars] b', ch)
  return p => bars.forEach((b, i) => b.style.setProperty('--p', span(p, edges[i], edges[i + 1]).toFixed(3)))
}

function initFilmChapter() {
  const ch = $('[data-ch1]')
  if (!ch) return
  const wrap = $('[data-rec-wrap]', ch)
  const states = $$('.state', ch)
  const strip = $$('[data-strip] li', ch)
  const bars = strip.map(li => $('b', li))
  const notices = $$('[data-notice]', ch)
  const time = $('[data-rec-time]', ch)
  const dimTime = $('[data-rec-dimtime]', ch)
  const status = $('[data-rec-status]', ch)
  let shown = -1
  let shownSecs = -1
  const pill = chapterBars(ch, [0, FILM_STATES[0], FILM_STATES[1], 0.97])
  onTravel(ch, p => {
    pill(p)
    const s = p < FILM_STATES[0] ? 0 : p < FILM_STATES[1] ? 1 : 2
    if (s !== shown) {
      shown = s
      wrap.dataset.state = String(s)
      states.forEach((el, i) => el.classList.toggle('is-on', i === s))
      strip.forEach((el, i) => el.classList.toggle('is-on', i === s))
      notices.forEach((el, i) => el.classList.toggle('is-on', i === s))
      status.textContent = s === 2 ? 'Waiting' : 'Filming'
    }
    const edges = [0, FILM_STATES[0], FILM_STATES[1], 0.97]
    bars.forEach((b, i) => b.style.setProperty('--p', span(p, edges[i], edges[i + 1]).toFixed(3)))
    // The clock runs while it films and stands still while it waits.
    const secs = Math.round(START_SECS + (END_SECS - START_SECS) * span(p, 0, FILM_STATES[1]))
    if (secs !== shownSecs) { shownSecs = secs; time.textContent = clock(secs); dimTime.textContent = clock(secs) }
  })
}

function initCountChapter() {
  const ch = $('[data-ch2]')
  if (!ch) return
  const track = $('[data-track]', ch)
  const tabs = $$('.tab', ch)
  const panels = $$('.panel', ch)
  wireTabs(ch, tabs, [0.12, 0.8])
  let pinned = null
  const pill = chapterBars(ch, [0.02, SLIDE[0], SLIDE[1], 0.96])
  onTravel(ch, p => {
    pill(p)
    const now = wide()
    if (now !== pinned) {
      pinned = now
      if (!now) { track.style.transform = ''; panels.forEach(el => { el.inert = false }); return }
    }
    if (!now) return
    const t = easeInOut(span(p, SLIDE[0], SLIDE[1]))
    track.style.transform = `translate3d(${(-50 * t).toFixed(3)}%,0,0)`
    setTab(tabs, t > 0.5 ? 1 : 0)
    panels[0].inert = t > 0.98
    panels[1].inert = t < 0.02
    setNums(span(p, NUMS_FILL[0], NUMS_FILL[1]))
  })
}

function initPicker(clip, picker) {
  let touched = false
  const set = (key, on) => {
    const sticker = $(`[data-stk="${key}"]`, clip)
    const button = $(`[data-pick="${key}"]`, picker)
    if (!sticker || !button) return
    sticker.classList.toggle('is-on', on)
    button.setAttribute('aria-pressed', String(on))
  }
  picker.addEventListener('click', e => {
    const button = e.target instanceof Element ? e.target.closest('[data-pick]') : null
    if (!button) return
    touched = true
    set(button.dataset.pick, button.getAttribute('aria-pressed') !== 'true')
  })
  return { set, isTouched: () => touched }
}

function initPostChapter() {
  const ch = $('[data-ch3]')
  if (!ch) return
  const a = $('[data-sheet-a]', ch)
  const b = $('[data-sheet-b]', ch)
  const duo = $('[data-duo]', ch)
  const tabs = $$('.tab', ch)
  const picker = initPicker($('[data-clip]', ch), $('[data-picker]', ch))
  initStickers($('[data-clip]', ch))
  if (!motion) return
  wireTabs(ch, tabs, [0.1, 0.8])
  let pinned = null
  const pill = chapterBars(ch, [0.02, COVER[0], COVER[1], 0.96])
  onTravel(ch, p => {
    pill(p)
    const now = wide()
    if (now !== pinned) {
      pinned = now
      if (!now) {
        a.style.transform = ''; a.style.opacity = ''; b.style.transform = ''
        a.inert = false; b.inert = false
        duo.style.removeProperty('--py')
        return
      }
    }
    if (!now) return
    const t = easeInOut(span(p, COVER[0], COVER[1]))
    b.style.transform = `translate3d(0,${((1 - t) * 104).toFixed(3)}%,0)`
    a.style.transform = `translate3d(0,${(-t * 3).toFixed(3)}%,0) scale(${(1 - t * 0.05).toFixed(4)})`
    a.style.opacity = (1 - smooth(t) * 0.72).toFixed(3)
    a.inert = t > 0.6
    b.inert = t < 0.4
    duo.style.setProperty('--py', `${((span(p, 0, COVER[1]) - 0.5) * 34).toFixed(1)}px`)
    setTab(tabs, t > 0.5 ? 1 : 0)
    if (!picker.isTouched()) AUTO_STICKERS.forEach(([key, at]) => picker.set(key, p > at))
  })
}

export function initHow() {
  if (motion) { initFilmChapter(); initCountChapter() }
  initPostChapter()
}
