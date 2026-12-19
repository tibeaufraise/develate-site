import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// Dispose shared resources once, including maps imported with the GLB.
export function disposeTree(root) {
  const resources = new Set();
  root.traverse(object => {
    if (object.geometry) resources.add(object.geometry);
    for (const material of [object.material].flat().filter(Boolean)) {
      resources.add(material);
      Object.values(material).forEach(value => { if (value?.isTexture) resources.add(value); });
      Object.values(material.uniforms || {}).forEach(({ value }) => {
        if (value?.isTexture) resources.add(value);
      });
    }
  });
  resources.forEach(resource => {
    if (resource.isTexture) resource.image?.close?.();
    resource.dispose();
  });
}

export function studio(renderer, scene) {
  const room = new RoomEnvironment();
  const panel = (size, position, color, intensity) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshBasicMaterial({ color }));
    mesh.material.color.multiplyScalar(intensity);
    mesh.position.set(...position);
    room.add(mesh);
  };
  panel([.06, 5, 4], [-4, 1, 2], '#b6a9f7', 6);
  panel([.06, 4, 4], [4, 1, 1], '#d6e4ff', 7);
  panel([5, .06, 4], [0, 5, 0], '#ffffff', 8);
  const generator = new THREE.PMREMGenerator(renderer);
  const environment = generator.fromScene(room, .035);
  scene.environment = environment.texture;
  disposeTree(room);
  generator.dispose();
  const key = new THREE.DirectionalLight('#ffffff', 2.2);
  key.position.set(3, 5, 4);
  const rim = new THREE.DirectionalLight('#c5b8ff', 2.6);
  rim.position.set(-4, 1, -2);
  scene.add(key, rim);
  return () => { environment.dispose(); scene.environment = null; };
}

export function glassMaterial(overrides = {}) {
  return new THREE.MeshPhysicalMaterial({
    color: '#ffffff', metalness: 0, roughness: .055,
    transmission: 1, thickness: 1.65, ior: 1.48, dispersion: .7,
    clearcoat: 1, clearcoatRoughness: .08, envMapIntensity: 1.25,
    attenuationColor: new THREE.Color('#e7e1ff'), attenuationDistance: 5,
    specularIntensity: 1, ...overrides,
  });
}

export function dispersionShell() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: { value: 0 }, uStrength: { value: .4 } },
    vertexShader: `varying vec3 vNormal; varying vec3 vWorld;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        vNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `uniform float uTime, uStrength;
      varying vec3 vNormal; varying vec3 vWorld;
      void main() {
        float facing = abs(dot(normalize(cameraPosition-vWorld), normalize(vNormal)));
        float fresnel = pow(1.0-facing, 1.9);
        float phase = vWorld.x*.62 + vWorld.y*.8 + vWorld.z*.4 + uTime*.035;
        vec3 violet = vec3(.48,.32,.94), blue = vec3(.47,.65,1.0);
        vec3 tint = mix(violet, blue, .5+.5*sin(phase*3.0));
        tint = mix(vec3(.9,.88,1.0), tint, fresnel);
        gl_FragColor = vec4(tint, uStrength*(.035+.965*fresnel));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
