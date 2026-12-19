/* 1. Hero: the session card that changes, and the pull-back that makes it one card on a wall of sessions. */
import { $, $$, clamp, lerp, span, smooth, easeInOut, splitWords, arrive, onTravel, motion } from './core.js'
import { fillSlot } from './clips.js'

const PIC = 'media/wall/'
const HERO = [
  { pic: 'squat', sport: 'Gym', time: '37:54', when: 'Tuesday, 6:02 am', alt: 'A woman squats under a loaded barbell in a dim gym, filmed by her phone' },
  { pic: 'track', sport: 'Running', time: '26:24', when: 'Wednesday, 5:48 am', alt: 'A runner on a track under a dark blue morning sky' },
  { pic: 'swim', sport: 'Swimming', time: '33:28', when: 'Thursday, 7:15 pm', alt: 'A swimmer mid-stroke in an indoor pool' },
  { pic: 'boxing', sport: 'Boxing', time: '48:10', when: 'Friday, 8:31 pm', alt: 'A boxer in red gloves works a heavy bag' },
  { pic: 'swing', sport: 'Kettlebells', time: '21:40', when: 'Saturday, 6:40 am', alt: 'A woman swings a kettlebell on a rooftop at sunrise' },
]
const WALL = [
  ['bench', 'Gym'], ['deadlift', 'Gym'], ['trainer', 'Cycling'], ['climb', 'Climbing'], ['spotting', 'Gym'], ['pullup', 'Calisthenics'],
  ['yoga', 'Yoga'], ['football', 'Football'], ['row', 'Rowing'], ['court', 'Basketball'], ['rest', 'Gym'], ['ridge', 'Trail run'],
  ['press', 'Gym'], ['pushup', 'At home'], ['tennis', 'Tennis'], ['lake', 'Open water'], ['crew', 'Running'], ['row60', 'Gym'],
  ['ropes', 'Gym'], ['curl-mirror', 'Gym'], ['stairs', 'Stairs'], ['mtb', 'Mountain bike'], ['dance', 'Dance'], ['judo', 'Judo'],
  ['pulldown', 'Gym'], ['walkin', 'Gym'], ['lunge', 'Gym'], ['curl', 'Gym'],
]
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const CYCLE_MS = 3800
const ZOOM_END = 0.5           // share of the scroll spent pulling back
const GONE = [0.004, 0.07]     // the headline and its words leave
const GATHER = [0.5, 0.64]     // the wall's cards gather into the three bars of the mark
const MARK_IN = [GATHER[1], 0.69]  // the glass mark fades in over them
const LIT_UNDER_GLASS = 0.5    // how bright the gathered cards stay behind the glass
const DRIFT = [-1.1, 0.8, -0.6, 1.2, -0.9, 0.7, -1.2, 1, -0.7, 1.1, -0.8, 0.9, -1]
const STAGGER = [0.62, 0.18, 0.8, 0.36, 0.05, 0.5, 0.9, 0.28, 0.7, 0.12, 0.44, 0.84, 0.56]
// The mark: three bars, left aligned, in a box of 600 by 516.
const MARK = { w: 600, h: 516, bar: 132, bars: [[0, 600], [192, 340], [384, 470]] }
const CARD_LAP = 0.9           // cards in a bar overlap a little, so no ground shows between them

/** A made-up but steady session label for wall card number `k`. */
function label(k) {
  const mins = 18 + ((k * 37) % 41)
  const secs = (k * 23) % 60
  const long = k % 9 === 4
  const time = long ? `1:${String(mins % 30).padStart(2, '0')}:${String(secs).padStart(2, '0')}` : `${mins}:${String(secs).padStart(2, '0')}`
  const early = k % 3 !== 1
  const hour = early ? 5 + (k % 3) : 6 + (k % 4)
  return { time, when: `${DAYS[(k * 3) % 7]}, ${hour}:${String((k * 17) % 60).padStart(2, '0')} ${early ? 'am' : 'pm'}` }
}

function startCycle(card, isActive) {
  const pics = $('[data-hc-pics]', card)
  const out = { sport: $('[data-hc-sport]', card), time: $('[data-hc-time]', card), when: $('[data-hc-when]', card) }
  let i = 0
  let busy = false
  const next = () => {
    if (busy || !isActive() || document.hidden) return
    busy = true
    const s = HERO[(i + 1) % HERO.length]
    const img = new Image()
    img.width = 760; img.height = 1351; img.alt = s.alt; img.decoding = 'async'
    img.src = `${PIC}${s.pic}.webp`
    const show = () => {
      const old = Array.from(pics.children)
      pics.appendChild(img)
      fillSlot(img, s.pic)
      void img.offsetWidth
      img.classList.add('is-on')
      card.classList.add('is-swapping')
      setTimeout(() => {
        out.sport.textContent = s.sport; out.time.textContent = s.time; out.when.textContent = s.when
        card.classList.remove('is-swapping')
      }, 480)
      setTimeout(() => { old.forEach(o => o.remove()); busy = false }, 1250)
      i = (i + 1) % HERO.length
    }
    const done = img.decode ? img.decode() : new Promise((res, rej) => { img.onload = res; img.onerror = rej })
    done.then(show).catch(() => { busy = false })
  }
  setInterval(next, CYCLE_MS)
}

export function initTop() {
  const stage = $('[data-top-stage]')
  const card = $('[data-hero-card]')
  if (!stage || !card) return
  fillSlot($('img', card), HERO[0].pic)
  if (!motion) return
  const wall = $('[data-wall]', stage)
  const cta = $('[data-hero-cta]', stage)
  const hint = $('[data-scroll-hint]', stage)
  const unveil = $('[data-unveil]', stage)
  const markBox = $('[data-unveil-mark]', unveil)
  const pictures = $('.top-pictures', stage)

  // The words that arrive beside the mark, each with its own slice of the scroll.
  const steps = []
  const add = (el, at, len) => steps.push({ el, at, len })
  const rises = $$('[data-rise]', unveil)
  const groups = $$('[data-words]', unveil).map(splitWords)
  add(rises[0], 0.68, 0.045); add(rises[1], 0.70, 0.04)
  groups[0].forEach((w, n) => add(w, 0.715 + n * 0.007, 0.03))
  add(rises[2], 0.775, 0.03)
  groups.slice(1).flat().forEach((w, n) => add(w, 0.8 + n * 0.012, 0.034))
  steps.forEach(s => arrive(s.el, 0))

  let g = null       // geometry
  let cols = []
  let bars = []      // the cards that become the mark, and where each lands
  let heroSlot = null
  let last = -1
  let loaded = false

  function measure() {
    const vw = stage.clientWidth
    const vh = stage.clientHeight
    const C = vw >= 900 ? 11 : vw >= 600 ? 9 : 7
    const pitch = vw / (C - 0.4)
    const gap = Math.max(4, Math.round(pitch * 0.06))
    const cw = pitch - gap
    const ch = cw * 16 / 9
    const rp = ch + gap
    const R = Math.ceil(vh / rp + 3.8)
    const K = clamp(3 / (window.devicePixelRatio || 1), 1, 2.5)
    const hc = Math.floor(C / 2)
    const p0 = { x: card.offsetLeft, y: card.offsetTop }
    const z0 = card.offsetWidth / cw
    const t1 = { x: (vw - (C * pitch - gap)) / 2, y: -1.5 * rp }
    const hr = Math.round((vh * 0.5 - ch * 0.5 - t1.y) / rp)
    const p1 = { x: t1.x + hc * pitch, y: t1.y + hr * rp }
    // Preserve subpixel placement at both ends of the bars.
    const box = markBox.getBoundingClientRect(), origin = stage.getBoundingClientRect()
    const mark = { x: box.left - origin.left, y: box.top - origin.top, u: box.width / MARK.w }
    return { vw, vh, C, R, K, pitch, gap, cw, ch, rp, hc, hr, p0, p1, t1, z0, mark, key: `${C}|${R}|${Math.round(cw * 10)}|${K}` }
  }

  // One static outline for all the pictures (including the independently moving hero).
  // Compute it on layout only. No per-frame clip or border-radius interpolation.
  function barClip({ x, y, u }) {
    const r = MARK.bar * u / 2
    const arc = `a${r} ${r} 0 0 1 0`
    const path = MARK.bars.map(([top, length]) => {
      const span = (length - MARK.bar) * u
      return `M${x + r} ${y + top * u} h${span} ${arc} ${2 * r} h${-span} ${arc} ${-2 * r} Z`
    }).join(' ')
    return `path("${path}")`
  }

  /** Where every card of the mark lands on the screen: [{x, y}] per bar, left to right. */
  function slots() {
    const u = g.mark.u
    const s = MARK.bar * u / g.ch
    const w = g.cw * s
    return {
      s,
      rows: MARK.bars.map(([top, len]) => {
        const n = Math.max(2, Math.round(len * u / (w * CARD_LAP)))
        const step = (len * u - w) / (n - 1)
        return Array.from({ length: n }, (_, i) => ({ x: g.mark.x + i * step, y: g.mark.y + top * u }))
      }),
    }
  }

  function build() {
    wall.textContent = ''
    wall.style.fontSize = `${(g.cw * g.K / 10).toFixed(3)}px`
    cols = []
    const all = []
    let k = 0
    for (let c = 0; c < g.C; c++) {
      const col = document.createElement('div')
      col.className = 'wcol'
      col.style.left = `${(c * g.pitch * g.K).toFixed(2)}px`
      col.style.width = `${(g.cw * g.K).toFixed(2)}px`
      const off = c === g.hc ? 0 : -STAGGER[c % STAGGER.length] * g.rp
      const drift = c === g.hc ? 0 : DRIFT[c % DRIFT.length]
      for (let r = 0; r < g.R; r++) {
        k++
        if (c === g.hc && r === g.hr) continue
        const [pic, sport] = WALL[(k * 9) % WALL.length]
        const l = label(k)
        const el = document.createElement('div')
        el.className = 'wc'
        el.style.top = `${((r * g.rp + off) * g.K).toFixed(2)}px`
        el.style.height = `${(g.ch * g.K).toFixed(2)}px`
        const img = document.createElement('img')
        img.alt = ''; img.decoding = 'async'; img.width = 300; img.height = 534
        img.dataset.src = `${PIC}s/${pic}.webp`
        img.dataset.pic = pic
        if (loaded) img.src = img.dataset.src
        const cl = document.createElement('div')
        cl.className = 'cl'
        const sp = document.createElement('span'); sp.className = 'cl-sport'
        sp.appendChild(document.createElement('i')); sp.appendChild(document.createTextNode(sport))
        const tm = document.createElement('b'); tm.className = 'cl-time'; tm.textContent = l.time
        const wh = document.createElement('span'); wh.className = 'cl-when'; wh.textContent = l.when
        cl.append(sp, tm, wh)
        el.append(img, cl)
        col.appendChild(el)
        // Where the card rests on the screen once the camera has pulled back, before its column drifts.
        all.push({ el, x: g.t1.x + c * g.pitch, y: g.t1.y + r * g.rp + off, drift })
      }
      wall.appendChild(col)
      cols.push({ el: col, drift })
    }
    if (loaded) $$('img', wall).forEach(img => fillSlot(img, img.dataset.pic))
    pickBars(all)
  }

  /** Chooses the cards nearest the mark for its bars, so they travel the least and never cross. */
  function pickBars(all) {
    const { rows } = slots()
    const need = rows.reduce((n, r) => n + r.length, 0) - 1          // the hero card takes one place itself
    const mid = GATHER[0]
    const cx = g.mark.x + MARK.w * g.mark.u / 2
    const cy = g.mark.y + MARK.h * g.mark.u / 2
    const at = c => ({ c, x: c.x, y: c.y + c.drift * g.rp * mid })
    const hero = { c: null, x: g.p1.x, y: g.p1.y }
    const near = all.map(at).sort((a, b) => Math.hypot(a.x - cx, (a.y - cy) * 0.6) - Math.hypot(b.x - cx, (b.y - cy) * 0.6)).slice(0, need)
    const chosen = near.concat(hero).sort((a, b) => a.y - b.y)
    bars = []
    heroSlot = null
    let from = 0
    rows.forEach((row, bi) => {
      const group = chosen.slice(from, from + row.length).sort((a, b) => a.x - b.x)
      from += row.length
      group.forEach((item, i) => {
        const far = Math.hypot(item.x - row[i].x, item.y - row[i].y) / Math.hypot(g.vw, g.vh)
        const place = { to: row[i], wait: clamp(far * 0.9 + bi * 0.05, 0, 0.4) }
        const el = item.c ? item.c.el : card
        if (!item.c) { heroSlot = place; return }
        el.classList.add('is-bar')
        bars.push({ ...place, el: item.c.el, x: item.c.x, y: item.c.y, drift: item.c.drift })
      })
    })
  }

  function loadWall() {
    if (loaded) return
    loaded = true
    $$('img[data-src]', wall).forEach(img => { img.src = img.dataset.src; fillSlot(img, img.dataset.pic) })
  }

  function render(p) {
    if (!g) return
    last = p
    if (p > 0.002) loadWall()
    // Pull back: the zoom runs evenly in scale, with a soft start and landing.
    const t = span(p, 0, ZOOM_END)
    const e = lerp(t, smooth(t), 0.7)
    const z = Math.exp(Math.log(g.z0) * (1 - e))
    const f = (z - 1) / (g.z0 - 1)
    const px = lerp(g.p1.x, g.p0.x, f)
    const py = lerp(g.p1.y, g.p0.y, f)
    const tx = px - z * g.hc * g.pitch
    const ty = py - z * g.hr * g.rp
    wall.style.transform = `translate3d(${tx.toFixed(2)}px,${ty.toFixed(2)}px,0) scale(${(z / g.K).toFixed(5)})`
    wall.style.opacity = smooth(span(p, 0.01, 0.13)).toFixed(3)
    for (let c = 0; c < cols.length; c++) {
      if (cols[c].drift) cols[c].el.style.transform = `translate3d(0,${(cols[c].drift * g.rp * g.K * p).toFixed(2)}px,0)`
    }

    // Gather: the nearest cards fly into the three bars, the rest of the wall goes dark, the glass arrives over them.
    const gt = span(p, GATHER[0], GATHER[1])
    const { s } = slots()
    const fly = wait => easeInOut(span(gt, wait, wait + 0.6))
    for (let i = 0; i < bars.length; i++) {
      const b = bars[i]
      const k = fly(b.wait)
      if (b.k === k && !k) continue
      b.k = k
      const dx = (b.to.x - b.x) * k * g.K
      const dy = (b.to.y - (b.y + b.drift * g.rp * p)) * k * g.K
      b.el.style.transform = k ? `translate3d(${dx.toFixed(2)}px,${dy.toFixed(2)}px,0) scale(${lerp(1, s, k).toFixed(4)})` : ''
      b.el.style.zIndex = k ? '2' : ''
    }
    const hk = heroSlot ? fly(heroSlot.wait) : 0
    const hx = heroSlot ? lerp(px, heroSlot.to.x, hk) : px
    const hy = heroSlot ? lerp(py, heroSlot.to.y, hk) : py
    // The bars' outline clips the pictures from the frame the last card lands, so no strip is ever square-cornered.
    pictures.classList.toggle('is-gathered', gt > 0 && (!heroSlot || hk === 1) && bars.every(b => b.k === 1))
    card.style.transform = `translate3d(${(hx - g.p0.x).toFixed(2)}px,${(hy - g.p0.y).toFixed(2)}px,0) scale(${(z / g.z0 * lerp(1, s, hk)).toFixed(5)})`
    const markIn = smooth(span(p, MARK_IN[0], MARK_IN[1]))
    const lit = lerp(1, LIT_UNDER_GLASS, markIn)
    wall.style.setProperty('--rest', (1 - smooth(span(gt, 0, 0.62))).toFixed(3))
    wall.style.setProperty('--lab', (1 - span(gt, 0.05, 0.4)).toFixed(3))
    wall.style.setProperty('--lit', lit.toFixed(3))
    card.style.setProperty('--lab', (1 - span(gt, 0.05, 0.4)).toFixed(3))
    card.style.opacity = lit.toFixed(3)
    unveil.style.setProperty('--glass-opacity', markIn.toFixed(3))

    const gone = span(p, GONE[0], GONE[1])
    stage.style.setProperty('--gone', gone.toFixed(3))
    if (cta) { cta.inert = gone > 0.5; cta.style.visibility = gone >= 1 ? 'hidden' : 'visible' }
    if (hint) hint.style.opacity = (1 - span(p, 0, 0.03)).toFixed(3)
    for (let n = 0; n < steps.length; n++) arrive(steps[n].el, span(p, steps[n].at, steps[n].at + steps[n].len))
  }

  function layout() {
    const next = measure()
    const rebuild = !g || next.key !== g.key
    const moved = g && (next.mark.x !== g.mark.x || next.mark.y !== g.mark.y || next.mark.u !== g.mark.u || next.vw !== g.vw || next.vh !== g.vh)
    g = next
    pictures.style.setProperty('--bar-clip', barClip(g.mark))
    if (rebuild || moved) build()
    render(last < 0 ? 0 : last)
  }

  card.style.transformOrigin = '0 0'
  layout()
  let timer = 0
  let seenW = window.innerWidth
  let seenH = window.innerHeight
  window.addEventListener('resize', () => {
    // Phone toolbars sliding in and out change the height a little: not worth a rebuild.
    if (window.innerWidth === seenW && Math.abs(window.innerHeight - seenH) < 130) return
    seenW = window.innerWidth; seenH = window.innerHeight
    clearTimeout(timer)
    timer = setTimeout(layout, 140)
  })
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout)

  onTravel($('#top'), render)
  const idle = window.requestIdleCallback || (fn => setTimeout(fn, 400))
  if (document.readyState === 'complete') idle(loadWall)
  else window.addEventListener('load', () => idle(loadWall), { once: true })
  startCycle(card, () => last < 0.02)
}
