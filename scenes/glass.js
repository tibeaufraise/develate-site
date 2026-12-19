import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { asset } from './content.js';
import { studio, glassMaterial, disposeTree } from './studio.js';

export async function create({ renderer, reduced, signal }) {
  const gltf = await new GLTFLoader().loadAsync(asset('media/models/kettlebell.glb'));
  if (signal.aborted) { disposeTree(gltf.scene); throw new DOMException('Aborted', 'AbortError'); }
  await document.fonts.load('800 100px "Develate Scene Display"');
  await document.fonts.ready;
  if (signal.aborted) { disposeTree(gltf.scene); throw new DOMException('Aborted', 'AbortError'); }
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#050507');
  const camera = new THREE.PerspectiveCamera(34, 1, .1, 70);
  camera.position.set(0, 0, 9);
  const disposeStudio = studio(renderer, scene);
  const material = glassMaterial({ thickness: .62, dispersion: 2.6, ior: 1.34, roughness: .02, envMapIntensity: .5, clearcoat: .55, attenuationDistance: 9 });
  const bell = new THREE.Group();
  const source = gltf.scene;
  const oldMaterials = new Set();
  source.traverse(object => {
    if (!object.isMesh) return;
    // Weld position-only vertices before recomputing normals: UV seams should
    // not become hard ridges in a clear, polished glass surface.
    const original = object.geometry;
    const clean = original.clone();
    clean.deleteAttribute('normal');
    clean.deleteAttribute('uv');
    const smooth = mergeVertices(clean, .0001);
    smooth.computeVertexNormals();
    object.geometry = smooth;
    original.dispose(); clean.dispose();
    [object.material].flat().forEach(value => oldMaterials.add(value));
    object.material = material;
  });
  for (const old of oldMaterials) {
    Object.values(old).forEach(value => { if (value?.isTexture) { value.image?.close?.(); value.dispose(); } });
    old.dispose();
  }
  const box = new THREE.Box3().setFromObject(source);
  const center = box.getCenter(new THREE.Vector3());
  const scale = 3.25 / box.getSize(new THREE.Vector3()).y;
  source.position.copy(center).multiplyScalar(-scale);
  source.scale.setScalar(scale);
  bell.add(source); scene.add(bell);

  const canvas = document.createElement('canvas');
  canvas.width = 2048; canvas.height = 1024;
  const context = canvas.getContext('2d');
  let texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
  plane.position.z = -2.5;
  scene.add(plane);
  let currentCount = 0, narrow = false, spin = .24;

  // The session itself, small, in rows behind the number: the glass always has something to bend.
  const log = ['Bench press  80 kg x 8', 'Back squat  100 kg x 5', 'Pull-up  9 reps', 'Romanian deadlift  90 kg x 8', 'Rest  1:30', 'Overhead press  45 kg x 10', 'Lunge  24 reps', 'Barbell row  70 kg x 8'];
  function rows(width, height) {
    const size = height * (narrow ? .02 : .031), gap = size * 2.05;
    context.save();
    context.font = `800 ${size}px "Develate Scene Display", Archivo, sans-serif`;
    context.textAlign = 'left';
    context.fillStyle = '#3b3747';
    for (let row = 0; row * gap < height * .86; row++) {
      let x = -((row * 211) % 400) * size / 30;
      for (let i = row; x < width; i++) {
        const words = log[i % log.length];
        context.fillText(words, x, gap * (row + .6));
        x += context.measureText(words).width + size * 1.6;
      }
    }
    // Sinks into the ground where the section's own words are.
    const fade = context.createLinearGradient(0, 0, 0, height);
    fade.addColorStop(0, '#050507'); fade.addColorStop(.16, '#05050700'); fade.addColorStop(.46, '#05050700'); fade.addColorStop(.66, '#050507');
    context.fillStyle = fade; context.fillRect(0, 0, width, height);
    context.restore();
  }
  function paint(count) {
    currentCount = count;
    const { width, height } = canvas;
    context.fillStyle = '#050507'; context.fillRect(0, 0, width, height);
    context.textAlign = 'center'; context.textBaseline = 'middle';
    rows(width, height);
    context.fillStyle = '#a9a3b8';
    const lines = narrow ? [String(count), 'REPS'] : [`${count} REPS`];
    let size = height * (narrow ? .24 : .47);
    const font = value => `800 ${value}px "Develate Scene Display", Archivo, sans-serif`;
    context.font = font(size);
    size *= Math.min(1, width * .94 / Math.max(...lines.map(line => context.measureText(line).width)));
    context.font = font(size);
    const middle = height * (narrow ? .37 : .45);
    lines.forEach((line, i) => context.fillText(line, width / 2, middle + (i - (lines.length - 1) / 2) * size * .8));
    texture.needsUpdate = true;
  }
  function resize(width, height) {
    narrow = width / height < .85;
    camera.aspect = width / height;
    camera.fov = narrow ? 40 : 34;
    camera.updateProjectionMatrix();
    const textureWidth = Math.max(1, Math.min(4096, Math.round(1536 * camera.aspect)));
    const textureHeight = Math.round(textureWidth / camera.aspect);
    if (canvas.width !== textureWidth || canvas.height !== textureHeight) {
      // r169 uses immutable texture storage: changed canvas dimensions require
      // a new texture, not an upload into the old allocation.
      texture.dispose(); canvas.width = textureWidth; canvas.height = textureHeight;
      texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      plane.material.map = texture;
    }
    const viewHeight = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 11.5;
    plane.scale.set(viewHeight * camera.aspect, viewHeight, 1);
    bell.scale.setScalar(narrow ? Math.min(.9, camera.aspect * 1.95) : 1);
    bell.position.set(narrow ? .06 : .4, narrow ? .9 : .55, 0);
    paint(currentCount || 12);
  }
  function update(dt, time, progress) {
    const count = reduced ? 12 : Math.max(1, Math.min(12, 1 + Math.floor(progress * 12)));
    if (currentCount !== count) paint(count);
    spin += reduced ? 0 : dt * .09;
    // Limit yaw so the handle stays legible instead of disappearing edge-on.
    bell.rotation.set(.08, reduced ? .3 : .3 + Math.sin(spin) * .23 + (progress - .5) * .65, -.06);
    renderer.render(scene, camera);
  }
  return { resize, update, dispose() { disposeTree(scene); disposeStudio(); } };
}
