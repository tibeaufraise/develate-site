import * as THREE from 'three';
import { asset, sports } from './content.js';
import { createWater } from './water.js';
import { disposeTree } from './studio.js';
import { sportsPanel } from './sports-panel.js';
import { sportVideo } from './sport-video.js';
import { motionClock, DURATION, ease } from './ring-motion.js';

const TAU = Math.PI * 2, RADIUS = 7.6, SLOTS = 28, FOLDING = 5;
// An opened photograph keeps clear of the Close button on a phone, and of the session sheet beside it elsewhere.
const CARD_ASPECT = 1.58 / 2.8, SETTLE_BELOW = .12, CLOSE_CLEARANCE = 70, SHEET_GAP = 28, PHOTO_WIDTH = .39;
const wrap = value => ((value % SLOTS) + SLOTS) % SLOTS;
export async function create({ renderer, section, reduced, signal }) {
  const loaded = await Promise.allSettled(sports.map(([file]) => new THREE.TextureLoader().loadAsync(asset(`media/wall/${file}.webp`))));
  const textures = loaded.filter(result => result.status === 'fulfilled').map(result => result.value);
  if (signal.aborted || textures.length !== sports.length) {
    textures.forEach(texture => texture.dispose()); throw new Error('Sport imagery could not be loaded');
  }
  textures.forEach(texture => {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  });
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#050507');
  const camera = new THREE.PerspectiveCamera(58, 1, .1, 160);
  camera.position.set(0, 2.15, 0); camera.lookAt(0, 1.16, -RADIUS);
  const meshes = [], geometry = new THREE.PlaneGeometry(1.58, 2.8, 24, 1);
  const positions = geometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const angle = positions.getX(i) / RADIUS;
    positions.setX(i, Math.sin(angle) * RADIUS); positions.setZ(i, (1 - Math.cos(angle)) * RADIUS);
  }
  geometry.computeVertexNormals();
  for (let i = 0; i < SLOTS; i++) {
    const material = new THREE.ShaderMaterial({
      uniforms: { uImage: { value: textures[i % sports.length] }, uVideo: { value: textures[i % sports.length] },
        uMix: { value: 0 }, uZoom: { value: 1 }, uFade: { value: 1 }, uShift: { value: new THREE.Vector2() }, uVideoScale: { value: new THREE.Vector2(1, 1) } },
      transparent: true, toneMapped: false,
      vertexShader: `varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
      fragmentShader: `uniform sampler2D uImage,uVideo; uniform float uMix,uZoom,uFade; uniform vec2 uVideoScale,uShift; varying vec2 vUv;
        void main(){
          vec2 p=(vUv-.5)*vec2(1.58/2.8,1.0);
          vec2 q=abs(p)-vec2(.5*1.58/2.8,.5)+.025;
          float distance=min(max(q.x,q.y),0.0)+length(max(q,0.0))-.025;
          float alpha=1.0-smoothstep(-fwidth(distance),fwidth(distance),distance);
          if(alpha<.01) discard;
          vec2 uv=(vUv-.5)/uZoom+.5+uShift;
          vec3 still=texture2D(uImage,uv).rgb;
          vec3 encoded=texture2D(uVideo,(vUv-.5)*uVideoScale+.5).rgb;
          vec3 video=mix(pow(encoded*.9478672986+vec3(.0521327014),vec3(2.4)),
            encoded*.0773993808,vec3(lessThanEqual(encoded,vec3(.04045))));
          gl_FragColor=vec4(mix(still,video,uMix),alpha*uFade);
          #include <colorspace_fragment>
        }`,
    });
    const card = new THREE.Mesh(geometry, material); card.userData.slot = i;
    scene.add(card); meshes.push(card);
  }
  const water = createWater(renderer, scene, camera), panel = sportsPanel(section), clock = motionClock();
  const raycaster = new THREE.Raycaster(), pointer = new THREE.Vector2(9, 9);
  const phone = matchMedia('(max-width:650px)'); // the stylesheet's own breakpoint, so photo and sheet always agree
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
  const dots = [...section.querySelectorAll('[data-sport]')], caption = section.querySelector('[data-sport-name]');
  let rotation = 0, target = null, velocity = 0, dragging = false, pointerId = null;
  let lastX = 0, lastY = 0, startX = 0, startY = 0, lastMove = 0, travel = 0;
  let time = 0, rippleAt = -1, selected = -1, announced = -1, settled = 0;
  let width = 1, height = 1, openSlot = null, startRotation = 0, endRotation = 0, video = null, videoBlend = 0;
  const foreground = new THREE.Vector3(), behind = new THREE.Vector3(), baseQuaternion = new THREE.Quaternion();
  const axis = new THREE.Vector3(0, 1, 0), forward = new THREE.Vector3();
  function captionSync() {
    const index = wrap(Math.round(rotation / TAU * SLOTS)) % sports.length;
    if (index !== selected) {
      selected = index; settled = 0; caption.textContent = sports[index][1];
      section.querySelector('[data-open-sport]').setAttribute('aria-label', `Open ${sports[index][1]} sample session`);
      section.querySelector('[data-sport-index]').textContent = String(index + 1).padStart(2, '0');
      dots.forEach((dot, i) => dot.setAttribute('aria-pressed', String(i === index)));
    }
    if ((reduced || settled > .4) && announced !== index) {
      section.querySelector('[data-sport-announcement]').textContent = sports[index][1]; announced = index;
    }
  }
  function nearest(index) {
    const base = rotation / TAU * SLOTS;
    return index + Math.round((base - index) / sports.length) * sports.length;
  }
  function select(index) {
    target = nearest(index) / SLOTS * TAU; velocity = 0;
    if (reduced) { rotation = target; target = null; render(0, time); }
  }
  function open(index) {
    index = ((index % sports.length) + sports.length) % sports.length;
    if (clock.selected !== null) { clock.open(index); if (reduced) render(DURATION, time); return; }
    const slot = nearest(index); startRotation = rotation; endRotation = slot / SLOTS * TAU;
    openSlot = wrap(slot); target = null; velocity = 0; dragging = false;
    clock.open(index); panel.begin(index); videoBlend = 0;
    if (!reduced) video = sportVideo(sports[index][0], signal);
    if (reduced) render(DURATION, time);
  }
  section.addEventListener('sportselect', event => { if (clock.selected === null) select(event.detail); }, { signal });
  section.addEventListener('sportopen', event => open(event.detail), { signal });
  section.addEventListener('sportclose', () => { clock.close(); if (reduced) render(DURATION, time); }, { signal });
  section.addEventListener('keydown', event => {
    if (clock.selected !== null || event.target.closest('select,input')) return;
    if (['ArrowLeft', 'ArrowRight'].includes(event.key)) {
      event.preventDefault(); select(Math.round((target ?? rotation) / TAU * SLOTS) + (event.key === 'ArrowRight' ? 1 : -1));
    } else if (event.key === 'Enter' && event.target === section) { event.preventDefault(); open(selected); }
  }, { signal });
  function setPointer(event) {
    const rect = section.getBoundingClientRect();
    pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2);
    raycaster.setFromCamera(pointer, camera);
  }
  section.addEventListener('pointerdown', event => {
    if (event.button !== 0 || event.target.closest('button,a,select,.dv-session') || clock.selected !== null) return;
    dragging = true; pointerId = event.pointerId; target = null; velocity = 0; travel = 0;
    startX = lastX = event.clientX; startY = lastY = event.clientY; lastMove = performance.now();
    section.dataset.dragging = 'true'; section.setPointerCapture(event.pointerId);
  }, { signal });
  section.addEventListener('pointermove', event => {
    setPointer(event);
    if (clock.selected !== null || reduced) return;
    if (time - rippleAt > .055 && raycaster.ray.intersectPlane(plane, hit) && hit.length() < 35) {
      water.ripple(hit.x, hit.z, time); rippleAt = time;
    }
    if (!dragging || event.pointerId !== pointerId) return;
    const dx = event.clientX - lastX, now = performance.now();
    travel = Math.max(travel, Math.hypot(event.clientX - startX, event.clientY - startY));
    if (event.pointerType !== 'touch' || Math.abs(event.clientX - startX) >= Math.abs(event.clientY - startY)) {
      const delta = dx * .0048;
      rotation += delta; velocity = THREE.MathUtils.clamp(delta / Math.max(.008, (now - lastMove) / 1000), -2.8, 2.8);
    }
    lastX = event.clientX; lastY = event.clientY; lastMove = now;
  }, { signal, passive: true });
  function end(event) {
    if (event.pointerId !== pointerId) return;
    const click = event.type === 'pointerup' && travel < 8;
    dragging = false; section.dataset.dragging = 'false'; pointerId = null;
    if (section.hasPointerCapture(event.pointerId)) section.releasePointerCapture(event.pointerId);
    if (!click && Math.abs(velocity) < SETTLE_BELOW) { target = Math.round(rotation / TAU * SLOTS) / SLOTS * TAU; velocity = 0; }
    if (click) {
      setPointer(event); scene.updateMatrixWorld(true);
      const card = raycaster.intersectObjects(meshes, false)[0]?.object;
      if (card) open(card.userData.slot % sports.length);
    }
  }
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) section.addEventListener(event, end, { signal });
  section.addEventListener('pointerleave', () => pointer.set(9, 9), { signal });
  const visible = new IntersectionObserver(entries => { if (!entries[0].isIntersecting) video?.pause(); });
  visible.observe(section);
  document.addEventListener('visibilitychange', () => { if (document.hidden) video?.pause(); }, { signal });
  function render(dt, elapsed) {
    time = elapsed; settled += dt;
    const motion = clock.step(dt);
    if (motion.ended) {
      rotation = startRotation; panel.end(motion.next === null);
      if (openSlot !== null) { const u = meshes[openSlot].material.uniforms; u.uVideo.value = u.uImage.value; u.uMix.value = 0; }
      video?.dispose(); video = null; openSlot = null;
      if (motion.next !== null) { open(motion.next); if (reduced) return; }
    }
    if (clock.selected !== null) rotation = THREE.MathUtils.lerp(startRotation, endRotation, motion.centre);
    else if (!reduced && !dragging) {
      if (target !== null) {
        rotation += (target - rotation) * (1 - Math.exp(-dt * 8));
        if (Math.abs(target - rotation) < .0003) { rotation = target; target = null; }
      } else {
        rotation += velocity * dt; velocity *= Math.exp(-dt * 5);
        // A coasting ring comes to rest on a card, never between two.
        if (velocity !== 0 && Math.abs(velocity) < SETTLE_BELOW) { target = Math.round(rotation / TAU * SLOTS) / SLOTS * TAU; velocity = 0; }
      }
    }
    const mobile = phone.matches, viewHeight = 10 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const photoHeight = mobile ? Math.min(height * .5 - CLOSE_CLEARANCE - SHEET_GAP, width * 1.1)
      : Math.min(height * .78, width * PHOTO_WIDTH / CARD_ASPECT);
    const centerX = .5 - (mobile ? 0 : .225) * motion.slide;
    const centerY = THREE.MathUtils.lerp(.51, mobile ? (CLOSE_CLEARANCE + photoHeight / 2) / height : .51, motion.slide);
    foreground.set((centerX * 2 - 1) * viewHeight * camera.aspect / 2, (1 - centerY * 2) * viewHeight / 2, -5)
      .applyQuaternion(camera.quaternion).add(camera.position);
    camera.getWorldDirection(forward); behind.copy(foreground).addScaledVector(forward, .7);
    const enlarged = photoHeight / height * viewHeight / 2.8;
    raycaster.setFromCamera(pointer, camera);
    const hovered = clock.selected === null && !dragging && !reduced ? raycaster.intersectObjects(meshes, false)[0]?.object : null;
    meshes.forEach((card, i) => {
      const angle = i / SLOTS * TAU - rotation;
      card.visible = true; card.position.set(Math.sin(angle) * RADIUS, 1.43, -Math.cos(angle) * RADIUS);
      baseQuaternion.setFromAxisAngle(axis, -angle); card.quaternion.copy(baseQuaternion);
      card.scale.setScalar(card === hovered ? 1.025 : 1);
      // The opened photograph is drawn over the water, whole, with all four corners.
      const lifted = clock.selected !== null && i === openSlot;
      card.renderOrder = lifted ? 10 : 0; card.material.depthTest = !lifted;
      const u = card.material.uniforms; u.uMix.value = 0; u.uZoom.value = 1; u.uFade.value = 1; u.uShift.value.set(0, 0);
      if (clock.selected !== null) {
        if (i === openSlot) {
          card.position.lerp(foreground, motion.grow); card.quaternion.slerp(camera.quaternion, motion.grow);
          card.scale.setScalar(THREE.MathUtils.lerp(1, enlarged, motion.grow));
          // Without a clip the still breathes: a slow push-in that drifts and never stops.
          u.uZoom.value = 1 + motion.moving * (.085 + .045 * Math.sin(time * .31));
          u.uShift.value.set(Math.sin(time * .23) * .014, Math.cos(time * .17) * .012).multiplyScalar(motion.moving);
          const moving = video?.update(motion.moving > 0 && !document.hidden);
          if (moving) {
            videoBlend = Math.min(1, videoBlend + dt / .45);
            u.uVideo.value = moving; u.uMix.value = motion.moving * videoBlend;
            const aspect = moving.image.videoWidth / moving.image.videoHeight, cardAspect = 1.58 / 2.8;
            u.uVideoScale.value.set(Math.min(1, cardAspect / aspect), Math.min(1, aspect / cardAspect));
          }
        } else {
          // Only the cards in view fold; the far side of the ring would fly through the camera.
          const away = Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) / (TAU / SLOTS);
          const fold = away > FOLDING ? 0 : ease(motion.fold * (1 + FOLDING * .16) - (FOLDING - away) * .16);
          card.position.lerp(behind, fold); card.quaternion.slerp(camera.quaternion, fold);
          card.scale.setScalar(THREE.MathUtils.lerp(1, enlarged * .8, fold));
          u.uFade.value = 1 - ease((fold - .8) / .2);
          card.visible = away <= FOLDING ? fold < 1 : motion.fold === 0;
        }
      }
    });
    if (clock.selected !== null) panel.progress(motion.panel, motion.panel === 1);
    captionSync(); water.render(reduced ? 0 : time); renderer.render(scene, camera);
  }
  return {
    resize(w, h, dpr) {
      width = w; height = h; camera.aspect = width / height; camera.fov = width <= 650 ? 62 : 58;
      camera.updateProjectionMatrix(); water.resize(width, height, dpr);
    },
    update: render,
    dispose() {
      section.dataset.dragging = 'false'; visible.disconnect();
      meshes.forEach(card => { card.material.uniforms.uVideo.value = card.material.uniforms.uImage.value; });
      video?.dispose(); panel.end(false, true);
      water.dispose(); disposeTree(scene); textures.forEach(texture => texture.dispose());
    },
  };
}
