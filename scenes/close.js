import * as THREE from 'three';
import { veil } from './veil.js';
import { studio, glassMaterial, dispersionShell, disposeTree } from './studio.js';

// The glass of round one (clear tubes, bright rim, prism light bent through them), drawn by
// both small shared renderers: the three bars of the mark, or one pill behind a button.
const TILT_X = .3, TILT_Y = -.3;
// White text (#f6f4fb) on anything at or below this luminance keeps 4.5:1 or better.
const PILL_LUMINANCE = .15;
const HALF_WIDTH = 3, HALF_HEIGHT = 2.58, RADIUS = .66, LENGTHS = [6, 3.4, 4.7];
export function createGlass({ renderer, pill = false }) {
  const scene = new THREE.Scene();
  // A button is never empty glass: the moving light is added to a dark floor with lavender in it,
  // tinted glass like the mark's middle bar, never a painted purple.
  scene.background = new THREE.Color(pill ? '#211b4d' : '#000000');
  const camera = new THREE.OrthographicCamera(-HALF_WIDTH, HALF_WIDTH, HALF_HEIGHT, -HALF_HEIGHT, .1, 40);
  camera.position.z = 12;
  const disposeStudio = studio(renderer, scene), moving = veil();
  const mark = new THREE.Group(); mark.rotation.order = 'YXZ'; scene.add(mark);
  const shellMaterial = dispersionShell();
  const lengths = pill ? [6] : LENGTHS;
  lengths.forEach((length, index) => {
    const geometry = new THREE.CapsuleGeometry(RADIUS, length - RADIUS * 2, 24, 64);
    geometry.rotateZ(Math.PI / 2);
    const tinted = index === 1 || pill;
    const outer = new THREE.Mesh(geometry, glassMaterial({
      thickness: pill ? 1.1 : .28, dispersion: 3, roughness: .02, ior: pill ? 1.42 : 1.3, envMapIntensity: pill ? 0 : .3, clearcoat: pill ? 0 : .35, specularIntensity: pill ? 0 : 1,
      attenuationColor: new THREE.Color(pill ? '#b7abf5' : tinted ? '#b7abf5' : '#eef0ff'), attenuationDistance: pill ? 2.4 : tinted ? 3.2 : 12,
    }));
    const shell = new THREE.Mesh(geometry, shellMaterial);
    shell.scale.setScalar(1.008); shell.renderOrder = 2;
    const bar = new THREE.Group(); bar.add(outer, shell); mark.add(bar);
  });
  // Light behind the bars: on plain black, glass has nothing to bend and turns to grey plastic.
  // Opaque, or the glass would not see it.
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(16, 9), new THREE.MeshBasicMaterial({ color: '#000000', depthWrite: false, blending: pill ? THREE.AdditiveBlending : THREE.NormalBlending }));
  glow.position.z = -2.6; glow.renderOrder = -1; scene.add(glow);
  const type = renderer.extensions.has('EXT_color_buffer_float') ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const picture = new THREE.WebGLRenderTarget(1, 1, { type, samples: 4 });
  const screen = new THREE.Scene(), screenCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  // Project the same round ends as the photo clip, independent of mesh tessellation and tilt.
  const bars = LENGTHS.map(length => new THREE.Vector3(0, 0, length / 2 - RADIUS));
  const extent = new THREE.Vector2();
  const composite = new THREE.ShaderMaterial({
    uniforms: {
      picture: { value: picture.texture }, brightness: { value: 1 }, around: { value: 0 },
      bars: { value: bars }, extent: { value: extent }, pillAspect: { value: 0 },
    },
    vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `
      uniform sampler2D picture;
      uniform float brightness, around, pillAspect;
      uniform vec3 bars[3];
      uniform vec2 extent;
      varying vec2 vUv;
      const float radius = ${RADIUS};
      float capsule(vec2 p, vec3 bar) {
        vec2 d = abs(p - bar.xy);
        return length(vec2(max(0., d.x - bar.z), d.y)) - radius;
      }
      void main(){
        vec2 uv = vUv;
        if (pillAspect > 0.) {
          // Stretch only the straight span. Sample just inside the glass at the
          // perimeter so CSS can clip it once, including fractional device pixels.
          float x = (vUv.x - .5) * pillAspect;
          float span = max(.001, (pillAspect - 1.) * .5);
          float cap = max(0., abs(x) - span);
          float dx = min(1., abs(x) / span) * (extent.x - radius) + cap * 2. * radius;
          uv = .5 + vec2(sign(x) * dx, (vUv.y - .5) * 2. * radius) * .95 / (2. * extent);
        }
        gl_FragColor = vec4(texture2D(picture, uv).rgb * brightness, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        if (pillAspect > 0.) {
          vec3 lin = pow(gl_FragColor.rgb, vec3(2.2));
          float luma = dot(lin, vec3(.2126,.7152,.0722));
          float rim = smoothstep(.3,.46,abs(vUv.y-.5));
          lin *= min(1., mix(${PILL_LUMINANCE}, .42, rim) / max(luma,.0001));
          gl_FragColor.rgb = pow(lin, vec3(1./2.2));
          return;
        }

        vec2 p = (vUv * 2. - 1.) * extent;
        float outer = min(capsule(p, bars[0]), capsule(p, bars[2]));
        float middle = capsule(p, bars[1]);
        float d = min(outer, middle);
        float coverage = 1. - smoothstep(-.65, .65, d / max(fwidth(d), .00001));

        // The bars show the glass itself: what it bends, its rim and its highlights. The
        // outer two are clear; the middle one is the same glass with lavender in it, like
        // tinted glass, never paint.
        vec3 seen = gl_FragColor.rgb;
        float light = dot(seen, vec3(.25,.5,.25));
        // Clear glass has no colour of its own: only a breath of the light's violet stays.
        vec3 clear = mix(vec3(light), seen, .22 + .5 * around);
        // Thin light inside reads as see-through; the rim and the highlights keep their strength.
        clear *= mix(.62 + .38 * around, 1., smoothstep(.3, .75, light));
        vec3 lavender = vec3(171.,159.,242.) / 255.;
        vec3 tinted = mix(seen, light * lavender * 1.3, .7) * mix(.8, 1., smoothstep(.3, .75, light)) + lavender * .03;
        // Highlights stay white on both.
        tinted = mix(tinted, seen, smoothstep(.7, 1., light));
        vec3 glass = middle < outer ? tinted : clear;
        vec2 fade = smoothstep(vec2(0.),vec2(.3,.36),vUv) * smoothstep(vec2(0.),vec2(.3,.36),1.-vUv);
        gl_FragColor.rgb = mix(gl_FragColor.rgb * around * fade.x * fade.y, glass, coverage);
      }`,
  });
  screen.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), composite));
  let bufferWidth = 0, bufferHeight = 0;
  return {
    setAwake(on) { moving?.awake(on); },
    // `bleedX/Y`: how far the canvas reaches past the mark's own box, as a share of that box.
    draw({ width, height, time = 0, progress = 1, x = 0, y = 0, intensity = 0, bleedX = 0, bleedY = 0, around = 0 }) {
      if (width !== bufferWidth || height !== bufferHeight) {
        renderer.setSize(width, height, false); picture.setSize(width, height);
        bufferWidth = width; bufferHeight = height;
      }
      const halfWidth = HALF_WIDTH * (1 + bleedX * 2), halfHeight = pill ? RADIUS : HALF_HEIGHT * (1 + bleedY * 2);
      extent.set(halfWidth, halfHeight);
      composite.uniforms.pillAspect.value = pill ? width / height : 0;
      camera.left = -halfWidth; camera.right = halfWidth; camera.top = halfHeight; camera.bottom = -halfHeight;
      camera.updateProjectionMatrix();
      // Seen a little from above and from the side, as in round one, but level: no roll.
      const tiltX = pill ? 0 : TILT_X + y * .06, tiltY = pill ? 0 : TILT_Y + x * .08;
      mark.rotation.set(tiltX, tiltY, 0);
      // Undo the foreshortening and the shear, so the bars keep the logo's lengths and left edge.
      if (!pill) mark.scale.x = 1 / Math.cos(tiltY);
      mark.children.forEach((bar, i) => {
        const apart = pill ? 0 : 1 - progress;
        const up = pill ? 0 : (1 - i) * (1.92 + apart * .45);
        const cx = -HALF_WIDTH + lengths[i] / 2 + apart * (i === 1 ? .65 : -.45);
        bars[i].x = cx; bars[i].y = up;
        bar.position.set(cx - up * Math.tan(tiltX) * Math.sin(tiltY), up / Math.cos(tiltX), 0);
      });
      const light = moving?.read();
      if (light && glow.material.map !== light) { glow.material.map = light; glow.material.color.set(pill ? '#cbc2ee' : '#7a6c94'); glow.material.needsUpdate = true; }
      // The veil's bright band always crosses the glass, whatever the size of the view.
      const cover = Math.max(halfWidth * 2 / 16, halfHeight * 2 / 9) * (pill ? 1.2 : 1.12);
      glow.scale.set(cover * (pill ? 1 : 1.25), cover * (pill ? 1.7 : around ? 1.25 : 3.6), 1);
      glow.position.y = pill ? Math.sin(time * .35) * halfHeight * .25 : around ? -.2 : -1.5 + Math.sin(time * .16) * .9;
      shellMaterial.uniforms.uTime.value = time;
      shellMaterial.uniforms.uStrength.value = .4 + intensity * .25;
      renderer.setRenderTarget(picture); renderer.render(scene, camera);
      composite.uniforms.around.value = around;
      composite.uniforms.brightness.value = pill ? .8 + intensity * .75 : .32 + progress * .68;
      renderer.setRenderTarget(null); renderer.render(screen, screenCamera);
    },
    dispose() {
      moving?.dispose(); picture.dispose();
      disposeTree(screen); disposeTree(scene); disposeStudio();
    },
  };
}
