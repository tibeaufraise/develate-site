/* 2. One shot: the scroll plays the film's frames on a canvas.
   What the film is (how many frames, how fast, which words) comes from media/film/film.json; until that file exists the first film is used.
   Frames are fetched coarse to fine as small compressed files, and decoded off the main thread into a bounded window around the frame on
   screen, so drawing never waits for a picture. The frame shown eases towards the scroll, so one flick cannot tear through the film. */
import { $, $$, clamp, lerp, span, onTravel, whenNear, motion } from './core.js'

const FILM_URL = 'media/film/film.json'
const FIRST_FILM = {
  fps: 20, count: 159, dirs: { wide: 'media/film/', tall: '' },
  alt: 'One continuous shot: a runner crosses a lavender track, dives into a pool and swims, rides off on a road bike, and the wheel turns into a ball that lands in a pile of sports gear.',
  captions: [
    { from: 27, to: 46, text: 'Run it.', side: 'right' }, { from: 52, to: 77, text: 'Swim it.' }, { from: 83, to: 105, text: 'Ride it.' },
    { from: 120, to: 143, text: 'Lift it.' }, { from: 147, to: 158, text: 'One app. Every sport.' },
  ],
}
const PLAY_END = 0.93            // share of the scroll that plays the film
const ENDING_AT = 0.66           // when the film names where its ending starts, the scroll up to here plays what comes before it,
                                 // and the rest plays the ending: the name gets room of its own and a quick scroll cannot skip it
const LEAVE = [0.94, 0.995]      // then the last frame sinks into the page's ground, whatever colour it ended on
const FOLLOW_SECS = 0.16         // how quickly the frame shown closes the gap to the scroll
const RATE = [45, 80]            // the fastest the film may run, in frames a second (2.5 times its own speed, kept within these)
const CATCH_UP = 4
const CATCH_UP_ENDING = 2        // but the name and its lines are never rushed
const FETCHES_AT_ONCE = 6
const DECODES_AT_ONCE = 4
const COARSE_EVERY = 8           // every eighth frame is also kept small, for good, to show while its neighbours decode
const COARSE_WIDTH = 400
const MEMORY = 150 * 1024 * 1024 // decoded pictures held at once
const MEMORY_SMALL = 84 * 1024 * 1024
const SMALL_SCREEN = 700
const AHEAD = 0.68               // share of the decoded window that lies in the direction of travel
const MAX_PIXELS = 2560 * 1440
const BAND = [0.96, 0.56]        // a wide picture on a tall screen sits in a band: at most this share of the width, and of the height
const GROUND = '#050507'
const GROUND_CLEAR = 'rgba(5,5,7,0)'
const pad = n => String(n).padStart(3, '0')

/** Reads film.json; anything missing or wrong in it falls back to the first film. */
async function readFilm() {
  try {
    const res = await fetch(FILM_URL, { cache: 'no-cache' })
    if (!res.ok) return FIRST_FILM
    const j = await res.json()
    const count = Math.floor(Number(j.count))
    if (!(count > 1)) return FIRST_FILM
    const captions = (Array.isArray(j.captions) ? j.captions : [])
      .filter(c => c && typeof c.text === 'string' && Number.isFinite(Number(c.from)) && Number.isFinite(Number(c.to)))
      .map(c => ({ from: Number(c.from), to: Number(c.to), text: c.text, side: c.side }))
    const ending = Math.floor(Number(j.ending))
    return { fps: Number(j.fps) > 0 ? Number(j.fps) : 24, count, ending: ending > 0 && ending < count - 1 ? ending : 0, captions, alt: typeof j.alt === 'string' ? j.alt : '', dirs: { wide: 'media/film/wide/', tall: 'media/film/tall/' } }
  } catch (err) {
    return FIRST_FILM
  }
}

/** The order frames are fetched in: every 16th first, then the gaps, halving each pass. */
function fetchOrder(count, finest) {
  const order = [0, count - 1]
  const seen = new Set(order)
  for (let step = 16; step >= finest; step /= 2) {
    for (let n = 0; n < count; n += step) if (!seen.has(n)) { seen.add(n); order.push(n) }
  }
  return order
}

/** One set of frames: fetches the files, keeps a few decoded around `aim`, hands back the nearest decoded one. */
function frameStore(dir, count, budget, onReady) {
  const files = new Array(count).fill(null)
  const full = new Array(count).fill(null)
  const coarse = new Array(count).fill(null)
  const busy = new Set()
  const finest = navigator.connection && navigator.connection.saveData ? 2 : 1
  const order = fetchOrder(count, finest)
  let next = 0
  let fetching = 0
  let dead = false
  let started = false
  let room = 24               // how many whole pictures fit in memory; known once the first has been measured
  let aim = 0
  let dir1 = 1

  function fetchMore() {
    while (!dead && fetching < FETCHES_AT_ONCE && next < order.length) {
      const n = order[next++]
      fetching++
      fetch(`${dir}f-${pad(n)}.webp`)
        .then(res => (res.ok ? res.blob() : Promise.reject(new Error(String(res.status)))))
        .then(blob => {
          if (dead) return
          files[n] = blob
          if (n % COARSE_EVERY === 0 || n === count - 1) {
            createImageBitmap(blob, { resizeWidth: COARSE_WIDTH, resizeQuality: 'low' })
              .then(bmp => { if (dead) { bmp.close(); return } coarse[n] = bmp; onReady(n) })
              .catch(() => {})
          }
          decodeMore()
        })
        .catch(() => {})                        // a frame that will not load is skipped: its neighbour is shown instead
        .finally(() => { fetching--; fetchMore() })
    }
  }

  const windowOf = () => {
    const ahead = Math.round(room * AHEAD)
    const lo = dir1 > 0 ? aim - (room - ahead) : aim - ahead
    return [Math.max(0, lo), Math.min(count - 1, lo + room)]
  }

  function decodeMore() {
    if (dead) return
    const [lo, hi] = windowOf()
    // Let go of what is far away first, so the total never passes the budget.
    for (let n = 0; n < count; n++) if (full[n] && (n < lo - 2 || n > hi + 2)) { full[n].close(); full[n] = null }
    for (let d = 0; d <= room && busy.size < DECODES_AT_ONCE; d++) {
      for (const n of d ? [aim + d * dir1, aim - d * dir1] : [aim]) {
        if (n < lo || n > hi || full[n] || busy.has(n) || !files[n] || busy.size >= DECODES_AT_ONCE) continue
        busy.add(n)
        createImageBitmap(files[n])
          .then(bmp => {
            busy.delete(n)
            const [a, b] = windowOf()
            if (dead || n < a - 2 || n > b + 2) { bmp.close(); return }
            full[n] = bmp
            room = clamp(Math.floor(budget / (bmp.width * bmp.height * 4)) - 2, 8, 64)
            onReady(n)
          })
          .catch(() => { busy.delete(n) })
          .finally(decodeMore)
      }
    }
  }

  return {
    start() { if (!started) { started = true; fetchMore() } },
    /** Tells the store which frame is on screen and which way the film is running. */
    aimAt(n, direction) {
      const to = clamp(Math.round(n), 0, count - 1)
      if (direction) dir1 = direction > 0 ? 1 : -1
      if (to === aim && !direction) return
      aim = to
      decodeMore()
    },
    /** The decoded picture nearest to frame `n`: a whole one if it is close, else a small one, else nothing yet. */
    nearest(n) {
      const at = clamp(Math.round(n), 0, count - 1)
      for (let d = 0; d < count; d++) {
        for (const k of d ? [at - d, at + d] : [at]) {
          if (k < 0 || k >= count) continue
          if (full[k]) return { pic: full[k], n: k }
          if (coarse[k]) return { pic: coarse[k], n: k }
        }
      }
      return null
    },
    stop() {
      dead = true
      for (let n = 0; n < count; n++) { if (full[n]) full[n].close(); if (coarse[n]) coarse[n].close(); full[n] = coarse[n] = files[n] = null }
    },
  }
}

function buildCaptions(holder, film) {
  holder.textContent = ''
  return film.captions.map(c => {
    const p = document.createElement('p')
    p.className = `cap cap-${c.side === 'right' ? 'r' : 'l'}`
    const inner = document.createElement('span')
    inner.textContent = c.text
    p.appendChild(inner)
    holder.appendChild(p)
    return { el: p, from: c.from, to: c.to, state: '' }
  })
}

/** The plain page: one still for each caption, taken from the middle of its stretch of film. */
function buildStills(holder, film) {
  const dir = film.dirs.wide
  film.captions.forEach(c => {
    const fig = document.createElement('figure')
    const img = new Image()
    img.loading = 'lazy'; img.decoding = 'async'; img.alt = ''
    img.width = 1280; img.height = 720
    img.src = `${dir}f-${pad(clamp(Math.round((c.from + c.to) / 2), 0, film.count - 1))}.webp`
    const cap = document.createElement('figcaption')
    cap.textContent = c.text
    fig.append(img, cap)
    holder.appendChild(fig)
  })
}

function play(film, section, stage, canvas) {
  const ctx = canvas.getContext('2d', { alpha: false })
  if (!ctx) return
  const caps = buildCaptions($('[data-film-caps]', stage), film)
  if (film.alt) canvas.setAttribute('aria-label', film.alt)
  const small = Math.min(window.innerWidth, window.innerHeight) < SMALL_SCREEN
  const budget = small ? MEMORY_SMALL : MEMORY
  const rate = clamp(film.fps * 2.5, RATE[0], RATE[1])
  const last = film.count - 1
  let store = null
  let setName = ''
  let near = false
  let band = false
  let cw = 0
  let ch = 0
  let target = 0
  let shown = 0
  let drawn = null             // the picture last drawn
  let stale = true
  let running = false
  let then = 0
  let resized = false
  const tally = { exact: 0, near: 0, small: 0 }
  canvas.filmTally = tally

  function draw() {
    stale = false
    const hit = store ? store.nearest(shown) : null
    if (hit && hit.pic === drawn && !resized) return
    resized = false
    // For whoever measures the film: how often the exact frame was ready, a neighbour stood in, or a small one did.
    if (hit) tally[hit.pic.width <= COARSE_WIDTH ? 'small' : hit.n === Math.round(shown) ? 'exact' : 'near']++
    ctx.fillStyle = GROUND
    ctx.fillRect(0, 0, cw, ch)
    drawn = hit ? hit.pic : null
    if (!hit) return
    const pic = hit.pic
    if (band) {
      // A wide picture on a tall screen: a band across it, soft at its top and bottom edges.
      const bh = Math.min(cw * BAND[0], ch * BAND[1])
      const top = Math.round(lerp(ch * 0.24, ch - bh, 0.36))
      const sw = Math.min(pic.width, pic.height * (cw / bh))
      ctx.drawImage(pic, (pic.width - sw) / 2, 0, sw, pic.height, 0, top, cw, bh)
      const fade = (y0, y1) => {
        const gr = ctx.createLinearGradient(0, y0, 0, y1)
        gr.addColorStop(0, GROUND); gr.addColorStop(1, GROUND_CLEAR)
        ctx.fillStyle = gr
        ctx.fillRect(0, Math.min(y0, y1) - 1, cw, Math.abs(y1 - y0) + 2)
      }
      fade(top, top + bh * 0.1)
      fade(top + bh, top + bh * 0.84)
      return
    }
    const scale = Math.max(cw / pic.width, ch / pic.height)
    const dw = pic.width * scale
    const dh = pic.height * scale
    ctx.drawImage(pic, (cw - dw) / 2, (ch - dh) / 2, dw, dh)
  }

  function setCaps() {
    for (const c of caps) {
      const state = shown < c.from ? '' : shown <= c.to ? 'on' : 'out'
      if (state === c.state) continue
      c.state = state
      c.el.classList.toggle('is-on', state === 'on')
      c.el.classList.toggle('is-out', state === 'out')
    }
  }

  function tick(now) {
    const dt = Math.min(now - then, 50) / 1000
    then = now
    const gap = target - shown
    if (Math.abs(gap) < 0.02) {
      shown = target
    } else {
      // More than a second behind the scroll, the film hurries (up to four times), so it is never left unfinished when its section ends.
      const reach = rate * dt * clamp(Math.abs(gap) / rate, 1, film.ending && shown >= film.ending ? CATCH_UP_ENDING : CATCH_UP)
      shown += clamp(gap * (1 - Math.exp(-dt / FOLLOW_SECS)), -reach, reach)
    }
    if (store) store.aimAt(shown, gap > 0.5 ? 1 : gap < -0.5 ? -1 : 0)
    setCaps()
    draw()
    if (shown === target && !stale) { running = false; return }
    requestAnimationFrame(tick)
  }
  function wake() {
    stale = true
    if (running) return
    running = true
    then = performance.now()
    requestAnimationFrame(tick)
  }

  function size() {
    const w = stage.clientWidth
    const h = stage.clientHeight
    if (!w || !h) return
    const want = h > w && film.dirs.tall ? 'tall' : 'wide'
    if (want !== setName) {
      if (store) store.stop()
      setName = want
      drawn = null
      store = frameStore(film.dirs[want], film.count, budget, wake)
      store.aimAt(shown, 0)
      if (near) store.start()
    }
    band = want === 'wide' && w / h < 1.2
    stage.classList.toggle('is-band', band)
    let dpr = Math.min(window.devicePixelRatio || 1, 2)
    if (w * h * dpr * dpr > MAX_PIXELS) dpr = Math.sqrt(MAX_PIXELS / (w * h))
    cw = Math.round(w * dpr)
    ch = Math.round(h * dpr)
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch }
    resized = true
    wake()
  }

  size()
  let timer = 0
  window.addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(size, 120) })
  // The first and last frames at once; the rest when the film is a few screens away.
  whenNear(section, () => { near = true; if (store) store.start() }, '300% 0px')
  const out = $('[data-film-out]', stage)
  let outAt = -1
  onTravel(section, p => {
    target = film.ending
      ? (p <= ENDING_AT ? span(p, 0, ENDING_AT) * film.ending : film.ending + span(p, ENDING_AT, PLAY_END) * (last - film.ending))
      : span(p, 0, PLAY_END) * last
    const leave = Math.round(span(p, LEAVE[0], LEAVE[1]) * 100) / 100
    if (out && leave !== outAt) { outAt = leave; out.style.opacity = String(leave) }
    wake()
  })
}

export function initFilm() {
  const section = $('#film')
  const stage = $('[data-film-stage]')
  const canvas = $('[data-film-canvas]')
  if (!section || !stage || !canvas) return
  readFilm().then(film => {
    if (motion && window.createImageBitmap) { play(film, section, stage, canvas); return }
    $$('figure', stage).forEach(f => f.remove())
    buildStills($('[data-film-stills]', stage), film)
  }).catch(err => { if (window.reportError) window.reportError(err) })
}
