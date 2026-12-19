import * as THREE from 'three';
import { asset } from './content.js';

let manifest;
function clips() {
  manifest ||= fetch(asset('media/clips.json')).then(response => response.ok ? response.json() : {})
    .then(data => data && typeof data === 'object' ? data : {}).catch(() => ({}));
  return manifest;
}
export function sportVideo(file, signal) {
  let video, texture, playing = false, attempted = false, dead = false, failed = false;
  const loaded = clips().then(data => {
    if (signal.aborted || dead || typeof data[file] !== 'string') return;
    const url = new URL(data[file], asset(''));
    if (url.origin !== location.origin) return;
    video = document.createElement('video');
    video.hidden = true; video.setAttribute('aria-hidden', 'true'); document.body.append(video);
    video.muted = true; video.loop = true; video.playsInline = true; video.preload = 'metadata';
    video.addEventListener('error', () => { failed = true; video.pause(); }, { signal });
    video.src = url.href;
  }).catch(() => { failed = true; });
  return {
    update(active) {
      if (!video || failed) return null;
      const otherPlaying = [...document.querySelectorAll('video')].filter(item => item !== video && !item.paused && !item.ended).length;
      active &&= otherPlaying < 6;
      if (active && !playing && !attempted) {
        attempted = true; playing = true;
        void video.play().catch(() => { playing = false; failed = true; });
      } else if (!active && playing) { video.pause(); playing = false; attempted = false; }
      if (active && video.readyState >= 2) {
        if (!texture) { texture = new THREE.VideoTexture(video); texture.colorSpace = THREE.SRGBColorSpace; }
        return texture;
      }
      return null;
    },
    pause() { if (video) video.pause(); playing = false; attempted = false; },
    dispose() { dead = true; video?.pause(); video?.removeAttribute('src'); video?.load(); video?.remove(); texture?.dispose(); },
    loaded,
  };
}
