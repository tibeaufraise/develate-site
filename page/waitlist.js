/* Self-contained waitlist. Empty endpoint is a visibly labelled, local-only preview. */
import { getLenis } from './core.js'

const EMAIL = /^[^\s@<>\x00-\x1f\x7f]+@[^\s@<>\x00-\x1f\x7f]+\.[^\s@<>\x00-\x1f\x7f]{2,}$/
const ACCESS = /^[A-HJ-NP-Z2-9]{6}$/
const STORAGE = 'develate.waitlist.v2'
const WORDS = {
  bad_email: 'Check your email address and try again.',
  bad_code: 'That code does not match. Check the six digits in your latest email.',
  expired: 'That code has expired. Send a new one below.',
  too_many: 'Too many tries for now. Wait an hour, then send a new code.',
  used_up: 'That access code has already been used 20 times.',
  server: 'We could not complete that. Please try again in a moment.',
}
let installed = false

export function initWaitlist() {
  if (installed) return
  installed = true
  document.querySelectorAll('[data-wl]').forEach(element => element.remove())
  const css = document.createElement('link')
  css.rel = 'stylesheet'; css.href = new URL('./waitlist.css', import.meta.url).href
  document.head.append(css)
  const endpoint = String(window.DEVELATE?.waitlistEndpoint || '').trim().replace(/\/+$/, '')
  const preview = !endpoint
  // On the real site a demo that sends no email would mislead: say so on the buttons instead.
  if (preview && /(^|\.)develate\.app$/.test(location.hostname)) {
    const say = () => document.querySelectorAll('[data-waitlist]').forEach(button => {
      button.textContent = 'Waitlist opens soon'
      button.disabled = true
      button.removeAttribute('data-waitlist')
    })
    say()
    // Sections further down the page add their buttons later.
    new MutationObserver(say).observe(document.body, { childList: true, subtree: true })
    return
  }
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  const dialog = document.createElement('dialog')
  dialog.className = 'dw-dialog'; dialog.dataset.wl = ''; dialog.dataset.lenisPrevent = ''
  dialog.setAttribute('aria-labelledby', 'dw-title')
  dialog.innerHTML = `
    <div class="dw-content">
      <button class="dw-close" type="button" aria-label="Close waitlist">×</button>
      <div class="dw-mark" aria-hidden="true"><i></i><i></i><i></i></div>
      <p class="dw-preview" ${preview ? '' : 'hidden'}>Preview: no email is sent, this code is only an example</p>
      <p class="dw-progress" aria-hidden="true">Your first session starts here <span>1 / 3</span></p>
      <h2 id="dw-title" tabindex="-1">Be there<br>from the start.</h2>
      <section data-step="email">
        <p class="dw-lede">A little ahead of the crowd. Join Develate for early access, and bring your training friends along.</p>
        <form class="dw-form" data-form="email" novalidate>
          <label for="dw-email">Your email</label>
          <input id="dw-email" name="email" type="email" autocomplete="email" inputmode="email" maxlength="254" placeholder="you@example.com" required aria-describedby="dw-error dw-privacy">
          <p class="dw-error" data-error="email"></p>
          <button class="glass-pill dw-submit" type="submit"><span>Join the waitlist</span><span aria-hidden="true">↗</span></button>
        </form>
        <p class="dw-note" id="dw-privacy">We’ll send a confirmation code. Then you’re in. We use your email only for the waitlist and launch news. You must be 13 or older. <a href="/legal/privacy/">Privacy</a> · <a href="/legal/terms/">Terms</a></p>
      </section>
      <section data-step="verify" hidden>
        <p class="dw-lede">${preview ? 'Try any six digits to see what comes next.' : 'We sent six digits to'} <strong class="dw-address"></strong><span class="dw-real-copy">. They work for 15 minutes.</span></p>
        <form class="dw-form" data-form="verify" novalidate>
          <fieldset class="dw-code-field"><legend>Confirmation code</legend><div class="dw-digits">
            ${Array.from({ length: 6 }, (_, i) => `<input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="6" ${i === 0 ? 'autocomplete="one-time-code"' : 'autocomplete="off"'} aria-label="Digit ${i + 1} of 6" aria-describedby="dw-error" required>`).join('')}
          </div></fieldset>
          <p class="dw-error" data-error="verify"></p>
          <button class="glass-pill dw-submit" type="submit"><span>Confirm my email</span><span aria-hidden="true">↗</span></button>
        </form>
        <div class="dw-options"><button class="dw-link" data-resend type="button">Send it again</button><span class="dw-countdown"></span></div>
        <button class="dw-link dw-another" type="button">Use another address</button>
      </section>
      <section data-step="success" hidden>
        <p class="dw-lede">Your early-access code. A place for you, and a few of your people.</p>
        <div class="dw-access" aria-hidden="true">${'<span></span>'.repeat(6)}</div>
        <label class="dw-sr" for="dw-copy-code">Your early-access code</label>
        <input id="dw-copy-code" class="dw-copy-code" type="text" tabindex="-1" readonly aria-label="Your early-access code, select to copy">
        <p class="dw-share-note">Works 20 times. Share it with the people you train with.</p>
        <p class="dw-remaining" hidden></p>
        <button class="glass-pill dw-submit" data-copy type="button"><span>Copy my code</span><span aria-hidden="true">↗</span></button>
        <a class="dw-link dw-share" href="mailto:">Share your code</a>
        <button class="dw-link dw-reset" type="button">Not you? Start again</button>
      </section>
      <p id="dw-status" class="dw-sr" role="status" aria-live="polite" aria-atomic="true"></p>
    </div>`
  document.body.append(dialog)
  const $ = selector => dialog.querySelector(selector)
  const panels = [...dialog.querySelectorAll('[data-step]')]
  const digits = [...dialog.querySelectorAll('.dw-digits input')]
  const emailInput = $('#dw-email'), title = $('#dw-title'), status = $('#dw-status')
  let step = 'email', email = '', finished = null, opener = null, busy = false, resendAt = 0, countdown = 0, controller = null, version = 0
  let resizeAnimation = null

  function announce(message) { status.textContent = message }
  function error(message = '') {
    dialog.querySelectorAll('[data-error]').forEach(element => { element.textContent = ''; element.removeAttribute('id') })
    const field = $(`[data-error="${step}"]`)
    if (field) { field.id = 'dw-error'; field.textContent = message }
    emailInput.removeAttribute('aria-invalid'); digits.forEach(input => input.removeAttribute('aria-invalid'))
    if (message) {
      if (step === 'email') emailInput.setAttribute('aria-invalid', 'true')
      if (step === 'verify') digits.forEach(input => input.setAttribute('aria-invalid', 'true'))
      announce(message)
    }
  }

  function show(next, focus = true) {
    resizeAnimation?.cancel()
    const before = dialog.getBoundingClientRect().height
    step = next
    panels.forEach(panel => { panel.hidden = panel.dataset.step !== next })
    title.innerHTML = next === 'email' ? 'Be there<br>from the start.' : next === 'verify' ? 'Check your<br>inbox.' : 'You’re in.<br>Bring your people.'
    $('.dw-progress span').textContent = `${next === 'email' ? 1 : next === 'verify' ? 2 : 3} / 3`
    dialog.classList.toggle('dw-celebrate', next === 'success')
    error()
    if (dialog.open && !reduced.matches && before && typeof dialog.animate === 'function') {
      const after = dialog.getBoundingClientRect().height
      resizeAnimation = dialog.animate([{ height: `${before}px` }, { height: `${after}px` }], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' })
    }
    if (focus && dialog.open) (next === 'email' ? emailInput : next === 'verify' ? digits[0] : title).focus({ preventScroll: true })
  }

  function setBusy(value) {
    busy = value
    dialog.querySelectorAll('form button, [data-resend]').forEach(button => { button.disabled = value })
    dialog.querySelectorAll('form').forEach(form => form.setAttribute('aria-busy', String(value)))
    emailInput.readOnly = value
    digits.forEach(input => { input.readOnly = value })
    tick()
  }

  function tick() {
    const left = Math.max(0, Math.ceil((resendAt - Date.now()) / 1000))
    $('[data-resend]').disabled = busy || left > 0
    $('.dw-countdown').textContent = left ? `in ${left}s` : ''
  }

  async function post(action, payload) {
    const activeController = new AbortController()
    controller = activeController
    const timer = setTimeout(() => activeController.abort(), 30_000)
    try {
      const response = await fetch(`${endpoint}/${action}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload), signal: activeController.signal, credentials: 'omit', referrerPolicy: 'no-referrer',
      })
      const result = await response.json()
      if (!response.ok || result.ok !== true) throw new Error(WORDS[result.error] || WORDS.server)
      return result
    } catch (cause) {
      throw new Error(cause instanceof Error && Object.values(WORDS).includes(cause.message) ? cause.message : WORDS.server)
    } finally { clearTimeout(timer) }
  }

  function remember() {
    try { localStorage.setItem(STORAGE, JSON.stringify({ endpoint, ...finished })) } catch { /* Private browsing may disable storage. */ }
  }
  function restore() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE) || 'null')
      if (saved?.endpoint === endpoint && ACCESS.test(saved.accessCode) && Number.isInteger(saved.usesLeft) && saved.usesLeft >= 0 && saved.usesLeft <= 20) finished = { accessCode: saved.accessCode, usesLeft: saved.usesLeft }
    } catch { /* A malformed or unavailable cache must not prevent joining. */ }
  }
  function celebrate() {
    const { accessCode, usesLeft } = finished
    $('.dw-access').querySelectorAll('span').forEach((tile, i) => { tile.textContent = accessCode[i] })
    $('[data-copy] span').textContent = 'Copy my code'
    $('#dw-copy-code').value = accessCode
    $('#dw-copy-code').classList.remove('dw-selectable')
    $('.dw-remaining').hidden = usesLeft === 20
    $('.dw-remaining').textContent = `${usesLeft} uses left when this code was last checked.`
    const text = `${preview ? 'Preview only — example code: ' : 'Train with me on Develate. My early-access code is '}${accessCode}. ${location.origin}${location.pathname}`
    $('.dw-share').href = `mailto:?subject=${encodeURIComponent('Train with me on Develate')}&body=${encodeURIComponent(text)}`
    $('.dw-share').dataset.shareText = text
    show('success')
    announce(`${preview ? 'Preview complete.' : 'Your email is confirmed.'} Your access code is ${accessCode.split('').join(' ')}. Works 20 times.`)
  }

  function viewport() {
    const view = window.visualViewport
    dialog.style.setProperty('--dw-vh', `${view?.height || window.innerHeight}px`)
    dialog.style.setProperty('--dw-top', `${view?.offsetTop || 0}px`)
  }
  function open(from) {
    if (dialog.open) return
    opener = from instanceof HTMLElement ? from : document.activeElement
    restore(); viewport()
    if (finished) celebrate(); else show(step, false)
    dialog.showModal(); getLenis()?.stop()
    ;(finished ? title : step === 'verify' ? digits[0] : emailInput).focus({ preventScroll: true })
    tick(); clearInterval(countdown); countdown = setInterval(tick, 1000)
  }
  function close() {
    version++; controller?.abort(); setBusy(false); clearInterval(countdown)
    dialog.close()
  }
  function reset() {
    version++; controller?.abort(); finished = null; email = ''; resendAt = 0
    try { localStorage.removeItem(STORAGE) } catch { /* Storage is optional. */ }
    emailInput.value = ''; digits.forEach(input => { input.value = '' })
    setBusy(false); show('email'); announce('Start again with your email address.')
  }
  dialog.addEventListener('close', () => {
    clearInterval(countdown); getLenis()?.start()
    if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true })
  })
  $('.dw-close').addEventListener('click', close)
  dialog.addEventListener('cancel', event => { event.preventDefault(); close() })
  let outside = false
  const isOutside = event => { const r = dialog.getBoundingClientRect(); return event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom }
  dialog.addEventListener('pointerdown', event => { outside = event.target === dialog && isOutside(event) })
  dialog.addEventListener('click', event => { if (outside && event.target === dialog && isOutside(event)) close(); outside = false })
  dialog.addEventListener('keydown', event => {
    if (event.key !== 'Tab') return
    const elements = [...dialog.querySelectorAll('button:not(:disabled), a[href], input:not(:disabled)')].filter(element => element.getClientRects().length && !element.classList.contains('dw-copy-code'))
    const first = elements[0], last = elements.at(-1)
    if (event.shiftKey && (document.activeElement === first || document.activeElement === title)) { event.preventDefault(); last?.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
  })
  window.visualViewport?.addEventListener('resize', viewport)
  window.visualViewport?.addEventListener('scroll', viewport)
  window.addEventListener('resize', viewport)

  $('[data-form="email"]').addEventListener('submit', async event => {
    event.preventDefault(); if (busy) return
    email = emailInput.value.trim().toLowerCase()
    if (!email || email.length > 254 || !EMAIL.test(email)) { error(WORDS.bad_email); emailInput.focus(); return }
    error(); burst(event.submitter || $('[data-form="email"] .dw-submit'), dialog, reduced.matches)
    setBusy(true); announce(preview ? 'Opening the preview.' : 'Sending your confirmation code.')
    const current = ++version
    try {
      if (!preview) await post('start', { email })
      else await new Promise(resolve => setTimeout(resolve, reduced.matches ? 0 : 200))
      if (current !== version) return
      $('.dw-address').textContent = preview ? '' : email
      $('.dw-real-copy').hidden = preview
      digits.forEach(input => { input.value = '' })
      resendAt = Date.now() + 60_000
      show('verify'); announce(preview ? 'Preview: enter any six digits.' : 'Code sent. Check your inbox and enter the six digits.')
    } catch (cause) { if (current === version) error(cause.message) }
    finally { if (current === version) setBusy(false) }
  })
  emailInput.addEventListener('input', () => error())
  function fillDigits(text, start = 0) {
    const clean = text.replace(/\D/g, '').slice(0, 6)
    if (!clean) return
    const offset = clean.length === 6 ? 0 : start
    for (let i = offset; i < 6; i++) digits[i].value = clean[i - offset] || ''
    digits[Math.min(offset + clean.length, 5)].focus(); error()
  }
  digits.forEach((input, index) => {
    input.addEventListener('focus', () => input.select())
    input.addEventListener('paste', event => { if (busy) return; event.preventDefault(); fillDigits(event.clipboardData?.getData('text') || '', index) })
    input.addEventListener('input', () => {
      if (input.value.length > 1) fillDigits(input.value, index)
      else { input.value = input.value.replace(/\D/g, ''); if (input.value && index < 5) digits[index + 1].focus(); error() }
    })
    input.addEventListener('keydown', event => {
      if (busy) return
      if (event.key === 'Backspace' && !input.value && index > 0) { event.preventDefault(); digits[index - 1].value = ''; digits[index - 1].focus() }
      if (event.key === 'ArrowLeft' && index > 0) { event.preventDefault(); digits[index - 1].focus() }
      if (event.key === 'ArrowRight' && index < 5) { event.preventDefault(); digits[index + 1].focus() }
    })
  })
  $('[data-form="verify"]').addEventListener('submit', async event => {
    event.preventDefault(); if (busy) return
    const code = digits.map(input => input.value).join('')
    if (!/^\d{6}$/.test(code)) { error('Enter all six digits from the email.'); digits.find(input => !input.value)?.focus(); return }
    error(); setBusy(true); announce('Checking your code.')
    const current = ++version
    try {
      const result = preview ? { accessCode: 'K7M2QX', usesLeft: 20 } : await post('verify', { email, code })
      if (current !== version) return
      if (!ACCESS.test(result.accessCode) || !Number.isInteger(result.usesLeft) || result.usesLeft < 0 || result.usesLeft > 20) throw new Error(WORDS.server)
      finished = { accessCode: result.accessCode, usesLeft: result.usesLeft }; remember(); celebrate()
    } catch (cause) { if (current === version) { error(cause.message); digits[0].focus() } }
    finally { if (current === version) setBusy(false) }
  })
  $('[data-resend]').addEventListener('click', async () => {
    if (busy || resendAt > Date.now()) return
    error(); setBusy(true); const current = ++version
    try {
      if (!preview) await post('start', { email })
      if (current !== version) return
      resendAt = Date.now() + 60_000; digits.forEach(input => { input.value = '' }); digits[0].focus()
      announce(preview ? 'Preview: any six digits work.' : 'A new code is on its way. Use the latest email.')
    } catch (cause) { if (current === version) error(cause.message) }
    finally { if (current === version) setBusy(false) }
  })
  $('.dw-another').addEventListener('click', reset)
  $('.dw-reset').addEventListener('click', reset)
  $('[data-copy]').addEventListener('click', async () => {
    if (!finished) return
    try { await navigator.clipboard.writeText(finished.accessCode); announce('Your code is copied.'); $('[data-copy] span').textContent = 'Copied' }
    catch {
      const input = $('#dw-copy-code'); input.classList.add('dw-selectable'); input.focus(); input.select(); input.setSelectionRange(0, input.value.length)
      announce('Copy was blocked. Your code is selected. Use your device’s Copy command.')
    }
  })
  $('.dw-share').addEventListener('click', async event => {
    if (!navigator.share) return
    event.preventDefault()
    try { await navigator.share({ title: 'Develate early access', text: event.currentTarget.dataset.shareText }) }
    catch (cause) { if (cause.name !== 'AbortError') announce('Sharing is unavailable. Copy your code and send it to a friend.') }
  })
  document.addEventListener('click', event => {
    const trigger = event.target instanceof Element ? event.target.closest('[data-waitlist]') : null
    if (trigger) { event.preventDefault(); open(trigger) }
  })
  window.Develate = Object.assign(window.Develate || {}, { openWaitlist: open })
  show('email', false)
}

function burst(button, dialog, reduced) {
  if (reduced) return
  button.animate?.([{ transform: 'scale(1)' }, { transform: 'scale(.94)', offset: .25 }, { transform: 'scale(1.04)', offset: .6 }, { transform: 'scale(1)' }], { duration: 420, easing: 'ease-out' })
  const canvas = document.createElement('canvas'); canvas.className = 'dw-particles'; canvas.setAttribute('aria-hidden', 'true')
  const rect = dialog.getBoundingClientRect(), target = button.getBoundingClientRect(), ratio = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = rect.width * ratio; canvas.height = rect.height * ratio
  dialog.append(canvas)
  const context = canvas.getContext('2d')
  if (!context) { canvas.remove(); return }
  context.scale(ratio, ratio)
  const x = target.left - rect.left + target.width / 2, y = target.top - rect.top + target.height / 2
  const particles = Array.from({ length: 34 }, (_, i) => { const angle = Math.random() * Math.PI * 2; const speed = 45 + Math.random() * 100; return { vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 60, size: 1.5 + Math.random() * 2, color: i % 3 ? '#AB9FF2' : '#F6F4FB' } })
  const started = performance.now()
  function draw(now) {
    const t = Math.min((now - started) / 600, 1)
    context.clearRect(0, 0, rect.width, rect.height)
    particles.forEach(p => { context.globalAlpha = 1 - t; context.fillStyle = p.color; context.beginPath(); context.arc(x + p.vx * t, y + p.vy * t + 60 * t * t, p.size * (1 - t * .5), 0, Math.PI * 2); context.fill() })
    if (t < 1 && dialog.open) requestAnimationFrame(draw); else canvas.remove()
  }
  requestAnimationFrame(draw)
}
