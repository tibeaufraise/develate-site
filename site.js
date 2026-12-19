/* Develate: the page. Each part lives in page/*.js; this file starts them in order and keeps one failure from stopping the rest. */
import { startScroll, root } from './page/core.js'
import { initWaitlist } from './page/waitlist.js'
import { initTop } from './page/top.js'
import { initFilm } from './page/film.js'
import { initHow } from './page/how.js'
import { initCount } from './page/count.js'
import { initMore } from './page/more.js'

function start(name, fn) {
  try { fn() } catch (err) {
    // A part that fails leaves its plain markup in place; say which one for whoever is looking.
    window.reportError ? window.reportError(new Error(`Develate: ${name} did not start: ${err && err.message}`)) : null
  }
}

start('waitlist', initWaitlist)
start('scroll', startScroll)
start('top', initTop)
start('film', initFilm)
start('how', initHow)
start('count', initCount)
start('more', initMore)
root.classList.add('ready')
