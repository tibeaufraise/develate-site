/* Video slots: media/clips.json maps a picture's name to a clip ({"squat": "media/clips/squat.mp4"}). Where a name has one, the clip
   lies over its picture: muted, looped, inline, playing only while it is on screen, and never more than six at once. */
import { motion } from './core.js'

const CLIPS_URL = 'media/clips.json'
const MOST_PLAYING = 6
const SAFE_PATH = /^media\/[\w\-./]+\.(mp4|webm|mov)$/i

let clips = null
const playing = new Set()
const waiting = new Set()
const ready = motion
  ? fetch(CLIPS_URL).then(res => (res.ok ? res.json() : {})).then(json => { clips = json && typeof json === 'object' ? json : {} }).catch(() => { clips = {} })
  : Promise.resolve()

function start(video) {
  if (playing.has(video)) return
  if (playing.size >= MOST_PLAYING) { waiting.add(video); return }
  waiting.delete(video)
  playing.add(video)
  if (!video.src) video.src = video.dataset.src
  const run = video.play()
  if (run && run.catch) run.catch(() => stop(video))      // a browser that refuses to play leaves the picture showing
}

function stop(video) {
  waiting.delete(video)
  if (!playing.delete(video)) return
  video.pause()
  video.classList.remove('is-live')
  const next = waiting.values().next().value
  if (next) start(next)
}

const seen = 'IntersectionObserver' in window
  ? new IntersectionObserver(entries => entries.forEach(e => {
    if (!e.target.isConnected) { stop(e.target); seen.unobserve(e.target); return }
    if (e.isIntersecting) start(e.target); else stop(e.target)
  }), { threshold: 0.35 })
  : null

/** Gives the picture `img` its clip, if clips.json names one for `name`. The picture stays underneath as the poster. */
export function fillSlot(img, name) {
  if (!motion || !seen || !img || !name) return
  ready.then(() => {
    const src = clips && clips[name]
    if (typeof src !== 'string' || !SAFE_PATH.test(src) || src.includes('..') || !img.isConnected) return
    if (img.nextElementSibling && img.nextElementSibling.dataset.slot === name) return
    const video = document.createElement('video')
    video.muted = true; video.loop = true; video.playsInline = true
    video.setAttribute('muted', ''); video.setAttribute('playsinline', '')
    video.preload = 'none'
    video.poster = img.currentSrc || img.src || img.dataset.src || ''
    video.dataset.src = src
    video.dataset.slot = name
    video.className = `${img.className.replace(/\bis-on\b/, '').trim()} slot-video`.trim()
    video.setAttribute('aria-hidden', 'true')
    video.tabIndex = -1
    video.addEventListener('playing', () => video.classList.add('is-live'))
    img.after(video)
    seen.observe(video)
  })
}
