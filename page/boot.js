/* Runs before first paint: decides whether the scroll film or the plain page is shown. */
(function () {
  var root = document.documentElement
  var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  // A very low window (a phone on its side, or a large zoom) cannot hold the pinned scenes whole.
  var low = window.innerHeight < 460 && window.innerWidth > window.innerHeight
  root.classList.add(calm || low ? 'calm' : 'motion')
})()
