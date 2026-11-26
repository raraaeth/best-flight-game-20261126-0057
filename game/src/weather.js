// Weather & sky for GatotKaca Air Rally — a painterly ANIME sky in the
// Ghibli sunset style: pastel gradient bands (powder blue up top, rose pink
// and peach through the middle, cream at the horizon), big sculpted cumulus
// clouds with coral-pink lit tops and lavender-periwinkle shaded undersides
// (banded toon shading baked into vertex colours), a warm sun glow peeking
// from behind a hero cloud bank, pink cirrus streaks, a horizon haze band, a
// sun-glint path on the sea and a few distant birds. Four graded variants:
// morning, midday (brighter blue-pink), golden (the full anime sunset) and
// dusk (deeper violet-pink).

import * as THREE from 'three';
import { createSeededRandom } from './terrain.js';

export const SKY_MODES = {
  morning: {
    stops: [[0, 0xfff3d9], [0.15, 0xffd9ae], [0.34, 0xffb7c9], [0.6, 0xaFC8ec], [1, 0x6fa8dc]],
    sun: 0xffe0b0, sunCore: 0xfff6dd, fog: 0xf3cf9f, fogNear: 800, fogFar: 4800,
    sunPos: [-1250, 820, -1750], ambient: 0xffe7c4, hemiSky: 0xcfe2f2, light: 2.4, glint: 0.34,
    cloudHi: 0xfff3da, cloudMid: 0xffc2d1, cloudBase: 0xa79bd6, cirrus: 0xffc9d9,
  },
  midday: {
    stops: [[0, 0xeaf7ff], [0.15, 0xc4e6f7], [0.36, 0x9fcdf2], [0.62, 0x6db1ec], [1, 0x2f7fd0]],
    sun: 0xfff2cf, sunCore: 0xffffff, fog: 0xcfe4ee, fogNear: 1200, fogFar: 6200,
    sunPos: [-950, 2150, -1450], ambient: 0xf2f6ff, hemiSky: 0xd6ecff, light: 2.9, glint: 0.22,
    cloudHi: 0xffffff, cloudMid: 0xffd9e4, cloudBase: 0x9fbde4, cirrus: 0xffe3ee,
  },
  golden: {
    stops: [[0, 0xffeec9], [0.14, 0xffbe8a], [0.32, 0xff8fab], [0.58, 0xb7a6dd], [1, 0x6fb1e5]],
    sun: 0xffc98a, sunCore: 0xfff3d6, fog: 0xf2ab8d, fogNear: 700, fogFar: 4200,
    sunPos: [-1400, 620, -1900], ambient: 0xffe3c0, hemiSky: 0xbfd9e8, light: 2.5, glint: 0.42,
    cloudHi: 0xffe7bd, cloudMid: 0xff9d9d, cloudBase: 0x9d8fc9, cirrus: 0xffaecb,
  },
  dusk: {
    stops: [[0, 0xffd9a3], [0.14, 0xff9a66], [0.34, 0xe86a9a], [0.6, 0x7a5fa8], [1, 0x353a6e]],
    sun: 0xff9a5c, sunCore: 0xffd9ae, fog: 0xc97a6e, fogNear: 550, fogFar: 3400,
    sunPos: [-1600, 300, -1500], ambient: 0xd9a37e, hemiSky: 0x8d9cc0, light: 2.3, glint: 0.36,
    cloudHi: 0xffc49a, cloudMid: 0xef7d9e, cloudBase: 0x65548f, cirrus: 0xf79ec0,
  },
};

function gradientTexture(draw, w = 256, h = 256) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function radialGlowTexture() {
  return gradientTexture((ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,244,214,0.95)');
    g.addColorStop(0.3, 'rgba(255,196,120,0.4)');
    g.addColorStop(0.65, 'rgba(255,150,110,0.14)');
    g.addColorStop(1, 'rgba(255,140,100,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

function sampleStops(stops, t, out) {
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i][0] || i === stops.length - 1) {
      const [t1, c1] = stops[i - 1];
      const [t2, c2] = stops[i];
      const f = Math.max(0, Math.min(1, (t - t1) / Math.max(0.0001, t2 - t1)));
      out.setHex(c1).lerp(new THREE.Color(c2), f);
      return out;
    }
  }
  return out.setHex(stops[stops.length - 1][1]);
}

export function buildWeather(scene, seed, modeName) {
  const mode = SKY_MODES[modeName] || SKY_MODES.golden;
  const group = new THREE.Group();
  const sunPos = new THREE.Vector3(...mode.sunPos);
  const sunDir = sunPos.clone(); sunDir.y = 0; sunDir.normalize();

  // Pastel-banded gradient sky dome via vertex colours on an inverted sphere.
  const skyGeo = new THREE.SphereGeometry(5200, 32, 18);
  const pos = skyGeo.attributes.position;
  const colours = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const t = Math.max(0, Math.min(1, pos.getY(i) / 2400 + 0.3));
    sampleStops(mode.stops, Math.pow(t, 0.85), c);
    colours[i * 3] = c.r; colours[i * 3 + 1] = c.g; colours[i * 3 + 2] = c.b;
  }
  skyGeo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  group.add(new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })));

  // Sun: bright core disc plus nested radial-glow sprites (soft bloom). The
  // hero cloud bank sits in front of it, so the glow spills over cloud edges.
  const sun = new THREE.Mesh(new THREE.CircleGeometry(150, 32), new THREE.MeshBasicMaterial({ color: mode.sunCore, fog: false }));
  sun.position.copy(sunPos);
  sun.lookAt(0, 120, 0);
  group.add(sun);
  const glowTex = radialGlowTexture();
  for (const [scale, opacity] of [[680, 0.9], [1650, 0.45]]) {
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }));
    spr.position.copy(sunPos);
    spr.scale.setScalar(scale);
    group.add(spr);
  }

  // Horizon haze band: opaque at the waterline, fading upward, so distant
  // island silhouettes melt into the pastel sky.
  const hazeTex = gradientTexture((ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.72, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(255,255,255,0.85)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }, 64, 256);
  const haze = new THREE.Mesh(
    new THREE.CylinderGeometry(5050, 5050, 780, 32, 1, true),
    new THREE.MeshBasicMaterial({ map: hazeTex, color: mode.fog, transparent: true, side: THREE.DoubleSide, fog: false, depthWrite: false }),
  );
  haze.position.y = 210;
  group.add(haze);

  // Sun-glint path on the sea: an additive gradient streak aimed at the sun.
  const glintTex = gradientTexture((ctx, w, h) => {
    ctx.save();
    ctx.translate(w / 2, h / 2); ctx.scale(1, h / w); ctx.translate(-w / 2, -w / 2);
    const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, w);
    ctx.restore();
  }, 128, 512);
  const glint = new THREE.Mesh(
    new THREE.PlaneGeometry(460, 2700).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: glintTex, color: mode.sun, transparent: true, opacity: mode.glint, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  glint.position.set(sunDir.x * 1750, 0.75, sunDir.z * 1750);
  glint.rotation.y = Math.atan2(sunDir.x, sunDir.z);
  group.add(glint);

  const dir = new THREE.DirectionalLight(mode.sun, mode.light);
  dir.position.set(mode.sunPos[0] * 0.4, mode.sunPos[1], mode.sunPos[2] * 0.4);
  dir.castShadow = true;
  dir.shadow.mapSize.set(2048, 2048);
  dir.shadow.camera.left = -260; dir.shadow.camera.right = 260;
  dir.shadow.camera.top = 260; dir.shadow.camera.bottom = -260;
  dir.shadow.camera.far = 2600;
  group.add(dir);
  group.userData.sunLight = dir;
  group.add(new THREE.HemisphereLight(mode.hemiSky, 0x3d6b4f, 0.85));
  group.add(new THREE.AmbientLight(mode.ambient, 0.35));

  scene.fog = new THREE.Fog(mode.fog, mode.fogNear, mode.fogFar);
  scene.background = new THREE.Color(mode.stops[0][1]);

  const rand = createSeededRandom(seed * 31 + 7);

  // Anime cumulus: clusters of spheres with BANDED toon shading baked into
  // vertex colours — cream highlight on top, coral-pink mid, lavender-
  // periwinkle shadow underneath. Hard bands read painterly, never as rock.
  const hiCol = new THREE.Color(mode.cloudHi), midCol = new THREE.Color(mode.cloudMid), baseCol = new THREE.Color(mode.cloudBase), pc = new THREE.Color();
  function puffGeometry(r, seg = 14) {
    const g = new THREE.SphereGeometry(r, seg, Math.max(8, seg - 4));
    const p = g.attributes.position;
    const cols = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const t = Math.max(0, Math.min(1, p.getY(i) / r * 0.5 + 0.5));
      if (t > 0.72) pc.copy(hiCol);
      else if (t > 0.42) pc.copy(midCol);
      else pc.copy(baseCol);
      cols[i * 3] = pc.r; cols[i * 3 + 1] = pc.g; cols[i * 3 + 2] = pc.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    return g;
  }
  const cloudMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.97 });
  // A cumulus mound: many near-round puffs stacked in rising layers — a wide
  // base row, a mid row, and one or two tower puffs on top. Round puffs are
  // essential: flattened ellipses read as discs/UFOs in a still frame.
  function cloudCluster(scale) {
    const cluster = new THREE.Group();
    const baseR = 30 + rand() * 13;
    const puffs = 10 + Math.floor(rand() * 3);
    for (let p = 0; p < puffs; p++) {
      const f = puffs === 1 ? 0 : p / (puffs - 1);
      const ang = rand() * Math.PI * 2;
      const spread = (1 - f * 0.55) * baseR * 1.45;
      const r = baseR * (0.6 + rand() * 0.45) * (1 - f * 0.22);
      const puff = new THREE.Mesh(puffGeometry(r), cloudMat);
      puff.position.set(
        Math.cos(ang) * spread * (0.55 + rand() * 0.5),
        f * baseR * 1.25 + (rand() - 0.5) * 7,
        Math.sin(ang) * spread * 0.55,
      );
      puff.scale.y = 0.78 + rand() * 0.16;
      cluster.add(puff);
    }
    cluster.scale.setScalar(scale);
    return cluster;
  }
  const clouds = new THREE.Group();
  for (let i = 0; i < 13; i++) {
    const cluster = cloudCluster(0.9 + rand() * 0.7);
    const angle = rand() * Math.PI * 2;
    const dist = 550 + rand() * 2300;
    cluster.position.set(Math.cos(angle) * dist, 360 + rand() * 380, Math.sin(angle) * dist);
    clouds.add(cluster);
  }
  // Hero cloud banks framing the sun: one big sculpted bank directly in
  // front of the sun disc (glow peeks over its top edge), one offset bank.
  const hero = cloudCluster(3.4);
  hero.position.set(sunDir.x * 2150, 410, sunDir.z * 2150);
  clouds.add(hero);
  const heroSide = cloudCluster(1.8);
  const sideAngle = Math.atan2(sunDir.z, sunDir.x) + 0.5;
  heroSide.position.set(Math.cos(sideAngle) * 2650, 540, Math.sin(sideAngle) * 2650);
  clouds.add(heroSide);
  const heroNorth = cloudCluster(1.6);
  const northAngle = Math.atan2(sunDir.z, sunDir.x) - 0.42;
  heroNorth.position.set(Math.cos(northAngle) * 2500, 470, Math.sin(northAngle) * 2500);
  clouds.add(heroNorth);
  group.add(clouds);
  group.userData.clouds = clouds;

  // High cirrus streaks tinted pink: feathered alpha-gradient planes.
  const cirrusTex = gradientTexture((ctx, w, h) => {
    const img = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const fx = Math.sin((x / w) * Math.PI), fy = Math.sin((y / h) * Math.PI);
        const idx = (y * w + x) * 4;
        img.data[idx] = 255; img.data[idx + 1] = 255; img.data[idx + 2] = 255;
        img.data[idx + 3] = Math.max(0, fx * fy) * 200;
      }
    }
    ctx.putImageData(img, 0, 0);
  }, 256, 32);
  const cirrusMat = new THREE.MeshBasicMaterial({ map: cirrusTex, color: mode.cirrus, transparent: true, opacity: 0.42, fog: false, depthWrite: false, side: THREE.DoubleSide });
  for (let i = 0; i < 6; i++) {
    const streak = new THREE.Mesh(new THREE.PlaneGeometry(1500 + rand() * 1300, 90 + rand() * 90), cirrusMat);
    const a = rand() * Math.PI * 2, d = 1400 + rand() * 2200;
    streak.position.set(Math.cos(a) * d, 1050 + rand() * 450, Math.sin(a) * d);
    streak.rotation.set(-Math.PI / 2 + (rand() - 0.5) * 0.24, 0, rand() * Math.PI);
    group.add(streak);
  }

  // Distant birds: tiny dark double-wing shapes wheeling far off.
  const birds = new THREE.Group();
  const birdMat = new THREE.MeshBasicMaterial({ color: 0x2c2438, side: THREE.DoubleSide, fog: false });
  const birdList = [];
  for (let i = 0; i < 7; i++) {
    const bird = new THREE.Group();
    const wingGeoR = new THREE.PlaneGeometry(3.4, 0.9).rotateX(-Math.PI / 2);
    wingGeoR.translate(1.7, 0, 0);
    const wingGeoL = new THREE.PlaneGeometry(3.4, 0.9).rotateX(-Math.PI / 2);
    wingGeoL.translate(-1.7, 0, 0);
    const wl = new THREE.Mesh(wingGeoL, birdMat);
    const wr = new THREE.Mesh(wingGeoR, birdMat);
    bird.add(wl, wr);
    bird.userData = { wl, wr, phase: rand() * Math.PI * 2, r: 500 + rand() * 500, h: 230 + rand() * 160, sp: 0.014 + rand() * 0.01, off: rand() * Math.PI * 2 };
    birds.add(bird);
    birdList.push(bird);
  }
  birds.userData.list = birdList;
  group.add(birds);
  group.userData.birds = birds;

  scene.add(group);
  return group;
}

export function updateWeather(weatherGroup, elapsed) {
  const clouds = weatherGroup.userData.clouds;
  if (clouds) clouds.rotation.y = elapsed * 0.0022;
  const birds = weatherGroup.userData.birds;
  if (birds) {
    for (const bird of birds.userData.list) {
      const u = bird.userData;
      const a = u.off + elapsed * u.sp;
      bird.position.set(Math.cos(a) * u.r - 300, u.h + Math.sin(elapsed * 0.7 + u.phase) * 9, Math.sin(a) * u.r - 500);
      bird.rotation.y = -a;
      const flap = Math.sin(elapsed * 9 + u.phase) * 0.55;
      u.wl.rotation.z = -flap;
      u.wr.rotation.z = flap;
    }
  }
}
