import * as THREE from 'three';

// True planar reflection, with the reflected near plane clipped to the water.
// All calculations use world space; the texture projection includes the mesh.
export function createWater(renderer, scene, camera) {
  const target = new THREE.WebGLRenderTarget(1, 1, {
    type: renderer.extensions.has('EXT_color_buffer_float') ? THREE.HalfFloatType : THREE.UnsignedByteType,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
  });
  const mirror = new THREE.PerspectiveCamera();
  const matrix = new THREE.Matrix4();
  const trail = Array.from({ length: 14 }, () => new THREE.Vector3(0, 0, -100));
  const uniforms = {
    uReflection: { value: target.texture }, uProjection: { value: matrix },
    uTime: { value: 0 }, uEye: { value: camera.position }, uTrail: { value: trail },
    // The room's own black as it reaches the screen. Tone mapping takes empty water below it,
    // which drew a horizon line wherever no photograph stood in front.
    uGround: { value: scene.background.clone().convertLinearToSRGB() },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `uniform mat4 uProjection; varying vec4 vReflection; varying vec3 vWorld;
      void main() {
        vec4 world = modelMatrix * vec4(position,1.0); vWorld = world.xyz;
        vReflection = uProjection * vec4(position,1.0);
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `uniform sampler2D uReflection; uniform float uTime;
      uniform vec3 uEye; uniform vec3 uGround; uniform vec3 uTrail[14];
      varying vec4 vReflection; varying vec3 vWorld;
      void main() {
        vec2 p = vWorld.xz;
        // Almost still: very small undulations keep the mirrored photographs clear.
        vec2 gradient = vec2(cos(p.x*2.1+p.y*.6+uTime*.6), sin(p.y*2.7+uTime*.45))*.008;
        float crest = 0.0;
        for(int i=0; i<14; i++) {
          float age = uTime-uTrail[i].z;
          if(age>0.0 && age<2.8) {
            vec2 delta = p-uTrail[i].xy; float distance = length(delta);
            float offset = distance-age*1.8;
            float band = exp(-offset*offset*12.0)*(1.0-age/2.8);
            gradient += delta/max(distance,.001)*sin(offset*13.0)*band*.075;
            crest += max(cos(offset*13.0),0.0)*band;
          }
        }
        vec3 normal = normalize(vec3(-gradient.x,1.0,-gradient.y));
        vec3 view = normalize(uEye-vWorld);
        vec2 uv = vReflection.xy/vReflection.w + normal.xz*.07;
        vec3 reflection = texture2D(uReflection,clamp(uv,.001,.999)).rgb;
        float fresnel = .43+.5*pow(1.0-max(dot(view,normal),0.0),1.6);
        float fade = 1.0-smoothstep(15.0,40.0,length(p));
        vec3 color = mix(vec3(.0015,.0015,.0021),reflection*.82,fresnel*fade);
        color += reflection*crest*.12 + vec3(.018,.015,.03)*crest;
        gl_FragColor = vec4(color,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb = max(gl_FragColor.rgb, uGround);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(150, 150), material);
  mesh.rotation.x = -Math.PI / 2;
  scene.add(mesh);
  const normal = new THREE.Vector3(0, 1, 0);
  const look = new THREE.Vector3(), position = new THREE.Vector3();
  const plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4();
  let head = 0;
  function ripple(x, z, time) { trail[head].set(x, z, time); head = (head + 1) % trail.length; }
  function render(time) {
    uniforms.uTime.value = time;
    scene.updateMatrixWorld(); camera.updateMatrixWorld();
    position.copy(camera.position); position.y *= -1;
    camera.getWorldDirection(look).add(camera.position); look.y *= -1;
    mirror.position.copy(position);
    mirror.up.copy(camera.up).reflect(normal);
    mirror.lookAt(look); mirror.far = camera.far; mirror.near = camera.near;
    mirror.updateMatrixWorld();
    mirror.projectionMatrix.copy(camera.projectionMatrix);
    matrix.set(.5,0,0,.5, 0,.5,0,.5, 0,0,.5,.5, 0,0,0,1);
    matrix.multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse).multiply(mesh.matrixWorld);
    plane.setFromNormalAndCoplanarPoint(normal, mesh.position).applyMatrix4(mirror.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const projection = mirror.projectionMatrix.elements;
    q.set((Math.sign(clip.x)+projection[8])/projection[0],
      (Math.sign(clip.y)+projection[9])/projection[5], -1, (1+projection[10])/projection[14]);
    clip.multiplyScalar(2 / clip.dot(q));
    projection[2] = clip.x; projection[6] = clip.y;
    projection[10] = clip.z + 1 - .001; projection[14] = clip.w;
    mesh.visible = false;
    const previous = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, mirror);
    } finally { renderer.setRenderTarget(previous); mesh.visible = true; }
  }
  return {
    render, ripple,
    resize(width, height, dpr) {
      // Reflection detail follows adaptive DPR, with a bounded offscreen buffer.
      const scale = Math.min(dpr, 1536 / width, 1536 / height);
      target.setSize(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
    },
    dispose() { target.dispose(); },
  };
}
