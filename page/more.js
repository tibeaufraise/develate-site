/* 4. The line and the rows of names, 5. bento, 6. questions, and the nav bar's backing. */
import { $, $$, span, splitWords, onTravel, whileSeen, clock, motion, ScrollTrigger } from './core.js'
import { fillSlot } from './clips.js'

const ROW_SPEED = 34              // px a second
const LINE_DIM = 0.16             // how faint a word is before it is lit
const REST_FROM = 90              // the rest timer on the bento, in seconds
const REST_TO = 45
const FAQ_MS = 420
const FAQ_EASE = 'cubic-bezier(.22, 1, .36, 1)'

function initLine() {
  const line = $('[data-line]')
  if (!line || !motion) return
  const words = splitWords(line)
  const light = p => words.forEach((w, i) => {
    const t = span(p, i / (words.length + 1.5), (i + 2.5) / (words.length + 1.5))
    w.style.setProperty('--o', (LINE_DIM + (1 - LINE_DIM) * t).toFixed(3))
  })
  light(0)
  onTravel(line, light, { start: 'top 82%', end: 'center 46%' })
}

function initRows() {
  const rows = $('[data-rows]')
  if (!rows || !motion) return
  $$('.row', rows).forEach(row => {
    const items = $$('li', row)
    items.forEach(li => {
      const copy = li.cloneNode(true)
      copy.setAttribute('aria-hidden', 'true')
      row.appendChild(copy)
    })
    const fit = () => row.style.setProperty('--dur', `${Math.max(30, Math.round(row.scrollWidth / 2 / ROW_SPEED))}s`)
    fit()
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit)
  })
  whileSeen(rows, seen => rows.classList.toggle('is-live', seen), 0)
}

function initBento() {
  const bento = $('[data-bento]')
  if (!bento) return
  const stat = $('.bc-stat', bento)
  // Each picture is named by its file: media/wall/crew.webp is "crew" in clips.json.
  $$('.bc-media', bento).forEach(img => fillSlot(img, (img.getAttribute('src') || '').replace(/^.*\/|\.\w+$/g, '')))
  if (!motion) return
  const cards = $$('.bc', bento)
  cards.forEach((c, i) => c.style.setProperty('--i', String(i)))
  bento.classList.add('will-rise')
  let timer = 0
  let secs = REST_FROM
  whileSeen(bento, seen => {
    if (seen) bento.classList.remove('will-rise')
    bento.classList.toggle('is-seen', seen)
    clearInterval(timer)
    if (!seen || !stat) return
    // The rest timer counts down, then the next rest starts shorter and resets.
    timer = setInterval(() => {
      secs = secs <= REST_TO ? REST_FROM : secs - 1
      stat.textContent = clock(secs)
    }, 1000)
  }, 0.12)
}

function initFaq() {
  const list = $('[data-faq]')
  if (!list || !motion || !('animate' in Element.prototype)) return
  $$('details', list).forEach(d => {
    const summary = $('summary', d)
    const ans = $('.ans', d)
    let anim = null
    summary.addEventListener('click', e => {
      e.preventDefault()
      const opening = !d.open || d.classList.contains('is-shut')
      const from = d.open ? ans.getBoundingClientRect().height : 0
      if (anim) anim.cancel()
      if (opening) {
        d.classList.remove('is-shut')
        d.open = true
        d.classList.add('is-open')
        anim = ans.animate([{ height: `${from}px`, opacity: from ? 1 : 0 }, { height: `${ans.scrollHeight}px`, opacity: 1 }], { duration: FAQ_MS, easing: FAQ_EASE })
        anim.onfinish = () => { anim = null; if (ScrollTrigger) ScrollTrigger.refresh() }
      } else {
        d.classList.add('is-shut')
        d.classList.remove('is-open')
        anim = ans.animate([{ height: `${from}px`, opacity: 1 }, { height: '0px', opacity: 0 }], { duration: FAQ_MS * 0.8, easing: FAQ_EASE })
        anim.onfinish = () => { anim = null; d.open = false; d.classList.remove('is-shut'); if (ScrollTrigger) ScrollTrigger.refresh() }
      }
    })
  })
}

/** The nav bar gets a backing once the page is past the two full-screen films. */
function initNav() {
  const nav = $('[data-nav]')
  const how = $('#how')
  if (!nav || !how) return
  if (!motion || !ScrollTrigger) {
    const set = () => nav.classList.toggle('is-solid', window.scrollY > 24)
    window.addEventListener('scroll', set, { passive: true })
    set()
    return
  }
  ScrollTrigger.create({ trigger: how, start: 'top 72px', end: 99999999, onToggle: self => nav.classList.toggle('is-solid', self.isActive) })
}

export function initMore() {
  initLine()
  initRows()
  initBento()
  initFaq()
  initNav()
}
