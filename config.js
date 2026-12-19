/* Waitlist API base URL; the page appends /start and /verify.
   Keep '' in git: clearly marked preview, no email is sent, example codes only.
   Local testing: 'http://127.0.0.1:8787' (run node backend/dev-server.mjs).
   Production: the ingress Worker URL from backend/README.md. Never put secrets here.
   The index.html owner must allow that origin in CSP connect-src. */
window.DEVELATE = { waitlistEndpoint: '' }
