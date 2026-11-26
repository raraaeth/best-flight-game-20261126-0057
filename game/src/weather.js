// Golden-hour weather for GatotKaca Air Rally: a warm low sun, gradient sky,
// distance fog and soft low-poly clouds. The dusk variant deepens every colour
// for the high mountain-pass leg.

import * as THREE from 'three';
import { createSeededRandom } from './terrain.js';

export const SKY_MODES = {
  golden: {
    top: 0x3a7ca8, horizon: 0xffb36b, sun: 0xffd9a0, fog: 0xf2b183,
    fogNear: 700, fogFar: 4200, sunPos: [-1400, 620, -1900], ambient: 0xffe3c0, hemiSky: 0xbfd9e8,
  },
  dusk: {
    top: 0x2c3a6e, horizon: 0xe86a4a, sun: 0xff9a5c, fog: 0xc97a5e,
    fogNear: 550, fogFar: 3400, sunPos: [-1600, 300, -1500], ambient: 0xd9a37e, hemiSky: 0x8d9cc0,
  },
};

export function buildWeather(scene, seed, modeName) {
  const mode = SKY_MODES[modeName] || SKY_MODES.golden;
  const group = new THREE.Group();

  // Gradient sky dome via vertex colours on a big inverted sphere.
  const skyGeo = new THREE.SphereGeometry(5200, 20, 12);
  const pos = skyGeo.attributes.position;
  const colours = new Float32Array(pos.count * 3);
  const top = new THREE.Color(mode.top), hor = new THREE.Color(mode.horizon), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const t = Math.max(0, Math.min(1, pos.getY(i) / 2400 + 0.32));
    c.copy(hor).lerp(top, Math.pow(t, 0.75));
    colours[i * 3] = c.r; colours[i * 3 + 1] = c.g; colours[i * 3 + 2] = c.b;
  }
  skyGeo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  const sky = new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  group.add(sky);

  // Sun disc with a warm glow sprite-like halo.
  const sun = new THREE.Mesh(new THREE.CircleGeometry(170, 24), new THREE.MeshBasicMaterial({ color: mode.sun, fog: false }));
  sun.position.set(mode.sunPos[0], mode.sunPos[1], mode.sunPos[2]);
  sun.lookAt(0, 120, 0);
  group.add(sun);
  const halo = new THREE.Mesh(new THREE.CircleGeometry(300, 24), new THREE.MeshBasicMaterial({ color: mode.sun, transparent: true, opacity: 0.2, fog: false, depthWrite: false }));
  halo.position.copy(sun.position).multiplyScalar(1.01);
  halo.lookAt(0, 120, 0);
  group.add(halo);
  // Wide outer glow so the low sun blooms over the horizon in still frames.
  const glow = new THREE.Mesh(new THREE.CircleGeometry(560, 24), new THREE.MeshBasicMaterial({ color: mode.sun, transparent: true, opacity: 0.07, fog: false, depthWrite: false }));
  glow.position.copy(sun.position).multiplyScalar(1.02);
  glow.lookAt(0, 120, 0);
  group.add(glow);

  const dir = new THREE.DirectionalLight(mode.sun, 2.5);
  dir.position.set(mode.sunPos[0] * 0.4, mode.sunPos[1], mode.sunPos[2] * 0.4);
  dir.castShadow = true;
  dir.shadow.mapSize.set(2048, 2048);
  dir.shadow.camera.left = -260; dir.shadow.camera.right = 260;
  dir.shadow.camera.top = 260; dir.shadow.camera.bottom = -260;
  dir.shadow.camera.far = 2600;
  group.add(dir);
  group.userData.sunLight = dir;
  const hemi = new THREE.HemisphereLight(mode.hemiSky, 0x3d6b4f, 0.85);
  group.add(hemi);
  const amb = new THREE.AmbientLight(mode.ambient, 0.35);
  group.add(amb);

  scene.fog = new THREE.Fog(mode.fog, mode.fogNear, mode.fogFar);
  scene.background = new THREE.Color(mode.horizon);

  // Clouds: big soft clusters of overlapping flattened spheres. They use
  // UNLIT materials on purpose — a lit low-poly sphere shades its underside
  // grey-brown and reads as a floating rock in a still frame, while a flat
  // white / warm-cream (golden) or pink-orange (dusk) cluster reads
  // unmistakably as a cloud. Fewer clusters, but larger and higher.
  const clouds = new THREE.Group();
  const palette = modeName === 'dusk'
    ? [0xffc4a0, 0xffa87e, 0xffd9bd]
    : [0xffffff, 0xfff7ea, 0xffe9cd];
  const cloudMats = palette.map((colour, i) => new THREE.MeshBasicMaterial({
    color: colour, transparent: true, opacity: 0.96 - i * 0.03,
  }));
  const rand = createSeededRandom(seed * 31 + 7);
  for (let i = 0; i < 15; i++) {
    const cluster = new THREE.Group();
    const puffs = 5 + Math.floor(rand() * 3);
    for (let p = 0; p < puffs; p++) {
      const isCore = p === 0;
      const r = isCore ? 52 + rand() * 34 : 30 + rand() * 40;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 9), cloudMats[Math.floor(rand() * cloudMats.length)]);
      puff.position.set(
        isCore ? 0 : (rand() - 0.5) * 120,
        isCore ? 4 : (rand() - 0.5) * 22,
        isCore ? 0 : (rand() - 0.5) * 56,
      );
      puff.scale.y = 0.38;
      cluster.add(puff);
    }
    const angle = rand() * Math.PI * 2;
    const dist = 600 + rand() * 2200;
    cluster.position.set(Math.cos(angle) * dist, 400 + rand() * 300, Math.sin(angle) * dist);
    clouds.add(cluster);
  }
  group.add(clouds);
  group.userData.clouds = clouds;
  scene.add(group);
  return group;
}

export function updateWeather(weatherGroup, elapsed) {
  const clouds = weatherGroup.userData.clouds;
  if (clouds) clouds.rotation.y = elapsed * 0.0022;
}
