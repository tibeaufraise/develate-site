/* Waitlist API base URL; the page appends /start and /verify. Never put secrets here.
   On the real site it is the Cloudflare guard from backend/README.md, which only answers develate.app.
   Anywhere else (this computer, previews) it stays '': a clearly marked preview, no email is sent, example codes only.
   Local testing against the dev server: set '' below to 'http://127.0.0.1:8787' (node backend/dev-server.mjs). */
window.DEVELATE = {
  waitlistEndpoint: ['develate.app', 'www.develate.app'].includes(location.hostname)
    ? 'https://develate-waitlist.develate.workers.dev'
    : '',
}
