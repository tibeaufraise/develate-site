/* 02 Count: the clip with the real joints drawn on it, a rep counter that counts from the pose itself, and the week's numbers. */
import { $, $$, clamp, lerp, span, easeOut, whenNear, whileSeen, wide, motion, gsap } from './core.js'

const POSE_URL = 'media/count-pose.json'
const BONES = [['nose', 'neck'], ['ls', 'rs'], ['ls', 'le'], ['le', 'lw'], ['rs', 're'], ['re', 'rw'], ['neck', 'root'], ['lh', 'rh'], ['lh', 'lk'], ['lk', 'la'], ['rh', 'rk'], ['rk', 'ra']]
const JOINTS = ['nose', 'neck', 'ls', 'rs', 'le', 're', 'lw', 'rw', 'lh', 'rh', 'lk', 'rk', 'la', 'ra']
const TRACKED = 'neck'            // the joint whose height says whether a rep happened
const STAND_BELOW = 0.3           // share of the joint's travel: above the floor of it means standing…
const BENT_ABOVE = 0.7            // …and past this means bent over
const NAME_AFTER_REPS = 2
const SETS = 3
const STILL_FRAME = 15            // the frame shown when nothing moves (standing tall)
const INK = 'rgba(246,244,251,.95)'
const GLOW = 'rgba(255,255,255,.85)'

/* ---------- the week's numbers ---------- */
const CAL_WEEKS = 8
// 1 a gym day, 0.34 another sport, 0 a day off; the last week is still being lived.
const CAL = [1, 0, 0.34, 1, 0, 1, 0, 1, 0.34, 0, 1, 1, 0, 0, 0.34, 1, 0, 1, 0, 1, 0.34, 1, 0, 1, 0.34, 1, 0, 0, 1, 1, 0, 1, 0, 0.34, 1, 1, 0.34, 1, 0, 1, 1, 0, 0.34, 1, 1, 0, 1, 0.34, 0, 1, 0.34, 0, 1, 0, 0, 0]
let numsEls = null
let numsAt = -1

function format(el, v) {
  const as = el.dataset.as
  if (as === 'hm') { const m = Math.round(v); return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` }
  if (as === 'kg') return `${(Math.round(v * 2) / 2).toFixed(1)} kg`
  return String(Math.round(v))
}

/** Fills the numbers panel: `f` 0 (empty) to 1 (the whole week). */
export function setNums(f) {
  if (!numsEls) return
  const v = Math.round(clamp(f) * 200) / 200
  if (v === numsAt) return
  numsAt = v
  const grow = easeOut(span(v, 0, 0.75))
  numsEls.counts.forEach(el => { el.textContent = format(el, Number(el.dataset.count) * grow) })
  numsEls.bars.forEach((el, i) => el.style.setProperty('--p', easeOut(span(v, i * 0.06, i * 0.06 + 0.5)).toFixed(3)))
  numsEls.cells.forEach((el, i) => el.style.setProperty('--p', span(v, 0.18 + (i / numsEls.cells.length) * 0.62, 0.24 + (i / numsEls.cells.length) * 0.62).toFixed(2)))
}

function initNums() {
  const nums = $('[data-nums]')
  if (!nums) return
  const cal = $('[data-cal]', nums)
  for (let i = 0; i < CAL_WEEKS * 7; i++) {
    const cell = document.createElement('i')
    cell.style.setProperty('--o', String(CAL[i % CAL.length]))
    cal.appendChild(cell)
  }
  numsEls = { counts: $$('[data-count]', nums), bars: $$('[data-bars] i', nums), cells: $$('i', cal) }
  if (!motion) { setNums(1); return }
  setNums(0)
  // Where the chapter is not pinned, the panel fills by itself the first time it is seen.
  let played = false
  whileSeen(nums, seen => {
    if (!seen || played || wide()) return
    played = true
    const state = { f: 0 }
    gsap.to(state, { f: 1, duration: 2.2, ease: 'none', onUpdate: () => setNums(state.f) })
  }, 0.35)
}

/* ---------- the clip, the joints and the counter ---------- */
function initClip() {
  const box = $('[data-cnt]')
  const video = $('[data-cnt-video]')
  const canvas = $('[data-cnt-pose]')
  if (!box || !video || !canvas) return
  const ctx = canvas.getContext('2d')
  const repsEl = $('[data-cnt-reps]', box)
  const names = $$('[data-cnt-name] span', box)
  const setChip = $('[data-cnt-set]', box)
  const rows = $$('[data-cnt-sets] li')
  let pose = null
  let lo = 0
  let hi = 1
  let reps = 0
  let set = 1                   // the list opens with one set already done
  let bent = false
  let lastT = 0
  let seen = false
  let ready = false
  let loop = 0                  // the one pending frame callback, 0 when none
  let scale = 1

  const showReps = n => {
    if (repsEl.textContent === String(n)) return
    repsEl.textContent = String(n)
    repsEl.classList.remove('is-tick'); void repsEl.offsetWidth; repsEl.classList.add('is-tick')
  }
  const showName = known => names.forEach((el, i) => el.classList.toggle('is-on', (i === 1) === known))

  function jointsAt(t) {
    const n = pose.frames.length
    const at = ((t * pose.fps) % n + n) % n
    const a = pose.frames[Math.floor(at)]
    const b = pose.frames[(Math.floor(at) + 1) % n]
    const k = at - Math.floor(at)
    const out = {}
    for (const j of JOINTS) {
      if (a[j] && b[j]) out[j] = [lerp(a[j][0], b[j][0], k), lerp(a[j][1], b[j][1], k)]
      else if (a[j]) out[j] = a[j]
    }
    if (a.root) out.root = b.root ? [lerp(a.root[0], b.root[0], k), lerp(a.root[1], b.root[1], k)] : a.root
    return out
  }

  function draw(t) {
    const w = canvas.width
    const h = canvas.height
    ctx.clearRect(0, 0, w, h)
    if (!pose) return null
    const j = jointsAt(t)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.shadowColor = GLOW
    ctx.shadowBlur = 7 * scale
    ctx.strokeStyle = INK
    ctx.lineWidth = 1.35 * scale
    ctx.beginPath()
    for (const [a, b] of BONES) {
      if (!j[a] || !j[b]) continue
      ctx.moveTo(j[a][0] * w, j[a][1] * h)
      ctx.lineTo(j[b][0] * w, j[b][1] * h)
    }
    ctx.stroke()
    ctx.fillStyle = '#fff'
    ctx.shadowBlur = 9 * scale
    for (const name of JOINTS) {
      if (!j[name]) continue
      ctx.beginPath()
      ctx.arc(j[name][0] * w, j[name][1] * h, (name === 'nose' ? 3.4 : 2.5) * scale, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.shadowBlur = 0
    return j
  }

  function landSet() {
    if (set < SETS) rows[set].classList.add('is-in')
    set++
    if (set >= SETS) {
      // Three sets shown: after a breath, start the list again.
      setTimeout(() => { rows.forEach((r, i) => r.classList.toggle('is-in', i === 0)); set = 1; setChip.textContent = 'Set 2'; showName(false) }, 2600)
    } else setChip.textContent = `Set ${set + 1}`
  }

  function count(t, j) {
    if (t < lastT - 1) {           // the clip started over: the set is done
      if (reps > 0) landSet()
      reps = 0; bent = false
      showReps(0)
    }
    lastT = t
    const y = j && j[TRACKED] ? j[TRACKED][1] : null
    if (y === null) return
    if (y > hi) bent = true
    else if (y < lo && bent) {
      bent = false
      reps++
      showReps(reps)
      if (reps >= NAME_AFTER_REPS) showName(true)
    }
  }

  function size() {
    const r = canvas.getBoundingClientRect()
    if (!r.width) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5)
    scale = dpr * Math.max(0.8, r.width / 260)
    canvas.width = Math.round(r.width * dpr)
    canvas.height = Math.round(r.height * dpr)
    if (pose && (video.paused || !motion)) draw(motion ? video.currentTime : STILL_FRAME / pose.fps)
  }

  const hasFrameCallback = 'requestVideoFrameCallback' in HTMLVideoElement.prototype
  const arm = () => { loop = hasFrameCallback ? video.requestVideoFrameCallback(step) : requestAnimationFrame(step) }
  const disarm = () => {
    if (!loop) return
    if (hasFrameCallback) video.cancelVideoFrameCallback(loop); else cancelAnimationFrame(loop)
    loop = 0
  }
  function step(now, meta) {
    loop = 0
    const t = meta && typeof meta.mediaTime === 'number' ? meta.mediaTime : video.currentTime
    count(t, draw(t))
    if (seen && !video.paused) arm()
  }
  const run = () => { disarm(); arm() }

  function play() {
    if (!ready || !seen || !motion) return
    const going = video.play()
    if (going && going.catch) going.catch(() => {})
  }
  video.addEventListener('playing', run)
  video.addEventListener('pause', disarm)

  whenNear(box, () => {
    fetch(POSE_URL).then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status))))).then(data => {
      if (!data || !Array.isArray(data.frames) || !data.frames.length || !data.fps) return
      pose = data
      const ys = data.frames.map(f => (f[TRACKED] ? f[TRACKED][1] : null)).filter(v => v !== null)
      const top = Math.min(...ys)
      const bottom = Math.max(...ys)
      lo = top + (bottom - top) * STAND_BELOW
      hi = top + (bottom - top) * BENT_ABOVE
      size()
      if (!motion) { draw(STILL_FRAME / pose.fps); repsEl.textContent = '5'; showName(true); return }
    }).catch(() => { /* no joints: the clip still plays and the counter stays at 0 */ })
    if (!motion) return
    video.src = video.dataset.src
    ready = true
    play()
  }, '150% 0px')

  whileSeen(video, on => {
    seen = on
    if (on) play(); else if (!video.paused) video.pause()
  }, 0.25)
  document.addEventListener('visibilitychange', () => { if (document.hidden) video.pause(); else play() })
  if ('ResizeObserver' in window) new ResizeObserver(size).observe(canvas)
  else window.addEventListener('resize', size)
  if (motion) { rows[0].classList.add('is-in'); setChip.textContent = 'Set 2' } else { showName(true); setChip.textContent = 'Set 3' }
}

export function initCount() {
  initNums()
  initClip()
}
