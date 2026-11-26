// Terrain for GatotKaca Air Rally: one seeded volcanic island in a teal sea.
// A single height function shapes everything — the mesh, the physics ground
// check and the placement of trees and houses all sample terrainHeightAt, so
// what the pilot sees is exactly what the plane can hit.

import * as THREE from 'three';

export const WORLD_SIZE = 4200;
export const SEA_LEVEL = 0;
export const RUNWAY = { x: 0, zNear: 1020, zFar: 620, width: 34, y: 3.2 };
export const VOLCANO = { x: -520, z: -680, height: 330, radius: 620 };
export const TERRACE_CENTRE = { x: 560, z: 120 };

export function createSeededRandom(seed) {
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function hashNoise(ix, iz) {
  let h = (ix * 374761393 + iz * 668265263) | 0;
  h = (h ^ (h >> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return (((h ^ (h >> 16)) >>> 0) % 10000) / 10000;
}

function smoothNoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hashNoise(ix, iz), b = hashNoise(ix + 1, iz);
  const c = hashNoise(ix, iz + 1), d = hashNoise(ix + 1, iz + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

export function riverCentreX(z) {
  return 180 * Math.sin(z * 0.0016) + 60 * Math.sin(z * 0.005 + 1.3);
}

export function isOnRunway(x, z) {
  return Math.abs(x - RUNWAY.x) <= RUNWAY.width / 2 && z <= RUNWAY.zNear && z >= RUNWAY.zFar;
}

export function terrainHeightAt(x, z) {
  const distCentre = Math.hypot(x * 0.92, z);
  const island = Math.max(0, 1 - Math.pow(distCentre / 1750, 2.4));
  let h = Math.pow(island, 1.35) * 55;
  h += smoothNoise(x * 0.004 + 7, z * 0.004 - 3) * 14 * island;
  h += smoothNoise(x * 0.02, z * 0.02) * 3 * island;
  // Volcano: a broad cone with a crater lip in the north-west.
  const dv = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
  if (dv < VOLCANO.radius) {
    const t = 1 - dv / VOLCANO.radius;
    let cone = Math.pow(t, 1.5) * VOLCANO.height;
    if (dv < 90) cone -= (1 - dv / 90) * 46; // crater dip
    h = Math.max(h, cone + h * 0.15);
  }
  // River valley: carve a winding channel running south to north, and cap the
  // corridor height so the valley floor always stays low and flyable.
  const riverDist = Math.abs(x - riverCentreX(z));
  if (riverDist < 150 && z > -1500 && z < 1500) {
    const carve = (1 - riverDist / 150) * 48;
    h = Math.max(2.2, h - carve);
    h = Math.min(h, 10 + riverDist * 0.32);
  }
  // Terraced rice fields: quantise the slope east of the river into steps.
  const dt = Math.hypot(x - TERRACE_CENTRE.x, z - TERRACE_CENTRE.z);
  if (dt < 430 && h > 6 && h < 120) {
    const stepped = Math.floor(h / 9) * 9 + 2;
    const blend = 1 - Math.max(0, (dt - 330) / 100);
    h = h + (stepped - h) * 0.85 * blend;
  }
  // Flatten the beach runway strip and its shoulders.
  const dxr = Math.abs(x - RUNWAY.x);
  const inStrip = dxr < 90 && z > RUNWAY.zFar - 130 && z < RUNWAY.zNear + 130;
  if (inStrip) {
    const edge = Math.max(0, (dxr - 30) / 60, (RUNWAY.zFar - 130 - z) / -130 * 0, 0);
    const shoulder = Math.min(1, Math.max((dxr - 26) / 64, 0));
    const along = z < RUNWAY.zFar ? Math.min(1, (RUNWAY.zFar - z) / 130) : z > RUNWAY.zNear ? Math.min(1, (z - RUNWAY.zNear) / 130) : 0;
    const f = Math.min(1, Math.max(shoulder, along, edge * 0));
    h = h + (RUNWAY.y - h) * (1 - f * 0.92);
    if (isOnRunway(x, z)) h = RUNWAY.y;
  }
  if (distCentre > 1750) h = Math.min(h, Math.max(-6, 8 - (distCentre - 1750) * 0.05));
  return h;
}

function vertexColour(x, z, h, slope, out) {
  const riverDist = Math.abs(x - riverCentreX(z));
  const dt = Math.hypot(x - TERRACE_CENTRE.x, z - TERRACE_CENTRE.z);
  if (h < 2.4) { out.setRGB(0.93, 0.83, 0.58); return out; } // sand
  if (riverDist < 34 && z > -1500 && z < 1500 && h < 14) { out.setRGB(0.16, 0.55, 0.58); return out; } // river water
  if (dt < 430 && h >= 6 && h < 120) { // terraced paddies alternate greens
    const band = Math.floor(h / 9) % 2;
    if (band === 0) out.setRGB(0.35, 0.68, 0.3); else out.setRGB(0.55, 0.78, 0.32);
    return out;
  }
  if (h > 235) { out.setRGB(0.42, 0.36, 0.34); return out; } // volcanic rock
  if (h > 150) { out.setRGB(0.45, 0.5, 0.3); return out; }
  if (slope > 0.55) { out.setRGB(0.55, 0.48, 0.35); return out; }
  out.setRGB(0.22 + smoothNoise(x * 0.01, z * 0.01) * 0.1, 0.52, 0.24);
  return out;
}

export function buildTerrain(scene, seed) {
  const group = new THREE.Group();
  const segments = 150;
  const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, segments, segments);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colours = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = terrainHeightAt(x, z);
    pos.setY(i, h);
    const slope = Math.abs(terrainHeightAt(x + 14, z) - h) / 14 + Math.abs(terrainHeightAt(x, z + 14) - h) / 14;
    vertexColour(x, z, h, slope, c);
    colours[i * 3] = c.r; colours[i * 3 + 1] = c.g; colours[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }));
  ground.receiveShadow = true;
  group.add(ground);

  // Sea: one huge teal disc at sea level.
  const sea = new THREE.Mesh(
    new THREE.CircleGeometry(6000, 48).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x0e7d8c, roughness: 0.35, metalness: 0.1, transparent: true, opacity: 0.96 }),
  );
  sea.position.y = SEA_LEVEL + 0.4;
  group.add(sea);

  // Turquoise reef shallows: translucent aqua aprons floating just over the
  // sea around the main island and each islet, so the coast reads tropical.
  const reefMat = new THREE.MeshBasicMaterial({ color: 0x2fd4c4, transparent: true, opacity: 0.34, depthWrite: false });
  const reef = new THREE.Mesh(new THREE.CircleGeometry(2080, 40).rotateX(-Math.PI / 2), reefMat);
  reef.scale.set(1.05, 1, 0.97);
  reef.position.y = 0.47;
  group.add(reef);
  const reef2 = new THREE.Mesh(new THREE.CircleGeometry(1830, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x7fe8d8, transparent: true, opacity: 0.3, depthWrite: false }));
  reef2.scale.set(1.05, 1, 0.97);
  reef2.position.y = 0.49;
  group.add(reef2);
  // Pale sand apron peeking out at the waterline.
  const apron = new THREE.Mesh(new THREE.RingGeometry(1560, 1960, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xf0dfa8, transparent: true, opacity: 0.55, depthWrite: false }));
  apron.scale.set(1.05, 1, 0.97);
  apron.position.y = 0.52;
  group.add(apron);

  // Secondary islets so the horizon reads as an archipelago.
  const isletMat = new THREE.MeshStandardMaterial({ color: 0x2e7d46, flatShading: true, roughness: 1 });
  const sandMat = new THREE.MeshStandardMaterial({ color: 0xe8d493, flatShading: true, roughness: 1 });
  const isletSpots = [[2100, -1400, 420, 60], [-2400, -700, 520, 84], [1500, 1900, 380, 44], [-1700, 1700, 460, 66], [2900, 500, 300, 36]];
  for (const [ix, iz, r, hh] of isletSpots) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, hh, 7), isletMat);
    cone.position.set(ix, hh / 2 - 4, iz);
    group.add(cone);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.12, r * 1.2, 3, 7), sandMat);
    ring.position.set(ix, 0.6, iz);
    group.add(ring);
    const isletReef = new THREE.Mesh(new THREE.CircleGeometry(r * 1.55, 24).rotateX(-Math.PI / 2), reefMat);
    isletReef.position.set(ix, 0.47, iz);
    group.add(isletReef);
  }

  buildHarbor(group, seed);
  buildLighthouse(group);

  // Runway: dark strip, white threshold marks, centreline dashes, edge lights.
  const rw = new THREE.Group();
  const strip = new THREE.Mesh(
    new THREE.BoxGeometry(RUNWAY.width, 0.5, RUNWAY.zNear - RUNWAY.zFar),
    new THREE.MeshStandardMaterial({ color: 0x3c4147, roughness: 0.9 }),
  );
  strip.position.set(RUNWAY.x, RUNWAY.y + 0.2, (RUNWAY.zNear + RUNWAY.zFar) / 2);
  strip.receiveShadow = true;
  rw.add(strip);
  const paintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (let z = RUNWAY.zFar + 30; z < RUNWAY.zNear - 20; z += 46) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.56, 20), paintMat);
    dash.position.set(RUNWAY.x, RUNWAY.y + 0.22, z);
    rw.add(dash);
  }
  for (const endZ of [RUNWAY.zFar + 8, RUNWAY.zNear - 8]) {
    for (let k = -2; k <= 2; k++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.56, 12), paintMat);
      bar.position.set(RUNWAY.x + k * 6.4, RUNWAY.y + 0.22, endZ);
      rw.add(bar);
    }
  }
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xffd977 });
  const lightGeo = new THREE.SphereGeometry(0.7, 6, 5);
  for (let z = RUNWAY.zFar; z <= RUNWAY.zNear; z += 50) {
    for (const side of [-1, 1]) {
      const bulb = new THREE.Mesh(lightGeo, lightMat);
      bulb.position.set(RUNWAY.x + side * (RUNWAY.width / 2 + 2.5), RUNWAY.y + 0.9, z);
      rw.add(bulb);
    }
  }
  group.add(rw);

  // Windsock beside the threshold: pole plus an orange-and-white cone.
  const sock = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 10, 6), new THREE.MeshStandardMaterial({ color: 0xd8dde2, flatShading: true }));
  pole.position.y = 5;
  sock.add(pole);
  const sockOrange = new THREE.Mesh(new THREE.ConeGeometry(1.5, 4.6, 8).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe86a1d, flatShading: true }));
  sockOrange.position.set(2.6, 9.4, 0);
  sock.add(sockOrange);
  const sockWhite = new THREE.Mesh(new THREE.ConeGeometry(1.02, 2.2, 8).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xf5f2ea, flatShading: true }));
  sockWhite.position.set(6, 9.4, 0);
  sock.add(sockWhite);
  sock.position.set(RUNWAY.x + 30, RUNWAY.y, RUNWAY.zNear - 26);
  sock.rotation.y = 0.7;
  group.add(sock);

  scatterVegetation(group, seed);
  scene.add(group);
  return group;
}

function wakeTexture() {
  const cv = document.createElement('canvas');
  cv.width = 64; cv.height = 128;
  const ctx = cv.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, 'rgba(255,255,255,0.85)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(28, 0); ctx.lineTo(36, 0); ctx.lineTo(62, 128); ctx.lineTo(2, 128);
  ctx.closePath(); ctx.fill();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const HULL_COLOURS = [0xc93a1e, 0x1d6fb8, 0xe8e3d5, 0x2e8b6e, 0xe8a11d];

function buildBoat(rand, wakeTex) {
  const boat = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: HULL_COLOURS[Math.floor(rand() * HULL_COLOURS.length)], flatShading: true, roughness: 0.7 });
  const hull = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 0.9, 11, 4, 1), hullMat);
  hull.rotation.set(Math.PI / 2, 0, Math.PI / 4);
  hull.scale.set(1, 1, 0.55);
  hull.position.y = 0.9;
  boat.add(hull);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 9, 5), new THREE.MeshStandardMaterial({ color: 0x7a5a38 }));
  mast.position.y = 5.4;
  boat.add(mast);
  const sailShape = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0, 7.6), new THREE.Vector2(4.6, 0.6)]);
  const sail = new THREE.Mesh(new THREE.ShapeGeometry(sailShape), new THREE.MeshBasicMaterial({ color: 0xfffaf0, side: THREE.DoubleSide }));
  sail.position.set(0.25, 1.8, 0);
  boat.add(sail);
  const wake = new THREE.Mesh(new THREE.PlaneGeometry(13, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: wakeTex, transparent: true, opacity: 0.5, depthWrite: false }));
  wake.position.set(0, 0.56, 37);
  boat.add(wake);
  return boat;
}

function buildHarbor(group, seed) {
  const rand = createSeededRandom(seed * 104729 + 5);
  const wakeTex = wakeTexture();
  // Wooden pier reaching into the south bay, fishing boats moored alongside.
  const pierMat = new THREE.MeshStandardMaterial({ color: 0x8a6844, flatShading: true, roughness: 1 });
  const pier = new THREE.Mesh(new THREE.BoxGeometry(7, 1.2, 170), pierMat);
  pier.position.set(250, 1.1, 1795);
  group.add(pier);
  for (let i = 0; i < 6; i++) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 3.4, 5), pierMat);
    post.position.set(250 + (i % 2 ? 3 : -3), 0.2, 1730 + Math.floor(i / 2) * 62);
    group.add(post);
  }
  const moored = [[232, 1760, 0.2], [270, 1835, -0.15]];
  for (const [bx, bz, ry] of moored) {
    const boat = buildBoat(rand, wakeTex);
    boat.position.set(bx, 0.35, bz);
    boat.rotation.y = ry;
    boat.children[boat.children.length - 1].visible = false; // moored: no wake
    group.add(boat);
  }
  // Sailing boats offshore on every side of the island, wakes trailing.
  const sailors = [[350, -2050, 1.2], [-2050, -350, 2.6], [-1250, 1820, -0.7], [560, 2080, 2.2], [2120, 620, -1.9], [-700, -2150, 0.4]];
  for (const [bx, bz, ry] of sailors) {
    const boat = buildBoat(rand, wakeTex);
    boat.position.set(bx, 0.35, bz);
    boat.rotation.y = ry;
    group.add(boat);
  }
}

function buildLighthouse(group) {
  // Red-and-white lighthouse on a rock islet north of the runway, square in
  // the takeoff and landing sightlines.
  const g = new THREE.Group();
  const rock = new THREE.Mesh(new THREE.ConeGeometry(46, 22, 7), new THREE.MeshStandardMaterial({ color: 0x5a5f66, flatShading: true, roughness: 1 }));
  rock.position.y = 4;
  g.add(rock);
  const white = new THREE.MeshStandardMaterial({ color: 0xf5f2ea, flatShading: true });
  const red = new THREE.MeshStandardMaterial({ color: 0xc93a1e, flatShading: true });
  const bands = [[7, white], [7, red], [7, white], [7, red]];
  let y = 13;
  for (const [hh, mat] of bands) {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(4.6 - (y - 13) * 0.09, 5 - (y - 13) * 0.09, hh, 10), mat);
    seg.position.y = y + hh / 2;
    g.add(seg);
    y += hh;
  }
  const lampRoom = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.1, 3.6, 8), new THREE.MeshStandardMaterial({ color: 0x23272e, flatShading: true }));
  lampRoom.position.y = y + 1.8;
  g.add(lampRoom);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(1.9, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfff0ae }));
  lamp.position.y = y + 1.8;
  g.add(lamp);
  const halo = new THREE.Mesh(new THREE.SphereGeometry(5.4, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.22, depthWrite: false }));
  halo.position.y = y + 1.8;
  g.add(halo);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(4, 3.2, 8), red);
  cap.position.y = y + 5.2;
  g.add(cap);
  g.position.set(-430, 0, -2080);
  group.add(g);
}

function scatterVegetation(group, seed) {
  const rand = createSeededRandom(seed * 7919 + 13);
  // Palm-ish trees: instanced cones over an instanced trunk cylinder.
  const treeCount = 420;
  const canopy = new THREE.InstancedMesh(new THREE.ConeGeometry(5.2, 15, 6), new THREE.MeshStandardMaterial({ color: 0x1f7a3a, flatShading: true, roughness: 1 }), treeCount);
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.7, 1, 7, 5), new THREE.MeshStandardMaterial({ color: 0x7a5a38, flatShading: true }), treeCount);
  const m = new THREE.Matrix4();
  let placed = 0, guard = 0;
  while (placed < treeCount && guard++ < 6000) {
    const x = (rand() - 0.5) * 3400, z = (rand() - 0.5) * 3400;
    const h = terrainHeightAt(x, z);
    if (h < 3 || h > 150 || isOnRunway(x, z) || Math.abs(x - riverCentreX(z)) < 40) continue;
    const s = 0.75 + rand() * 0.8;
    m.makeScale(s, s, s).setPosition(x, h + 3.2 * s, z);
    trunks.setMatrixAt(placed, m);
    m.makeScale(s, s, s).setPosition(x, h + 11 * s, z);
    canopy.setMatrixAt(placed, m);
    placed++;
  }
  canopy.count = placed; trunks.count = placed;
  canopy.castShadow = true;
  group.add(trunks, canopy);

  // Village houses: cream walls and a cheerful mix of coloured roofs, in two
  // clusters — inland of the runway and down by the harbour.
  const houseCount = 44;
  const walls = new THREE.InstancedMesh(new THREE.BoxGeometry(11, 6, 9), new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true }), houseCount);
  const roofs = new THREE.InstancedMesh(new THREE.ConeGeometry(9.4, 4.6, 4), new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true }), houseCount);
  const roofPalette = [0xb4502e, 0xc93a1e, 0x1d7a8c, 0x2e6fb8, 0xe8a11d, 0x7a4a9e, 0x3f9e58].map((hex) => new THREE.Color(hex));
  const wallPalette = [0xf3ead8, 0xf7e3c2, 0xe8f0f2, 0xf2d8d0].map((hex) => new THREE.Color(hex));
  let hp = 0; guard = 0;
  while (hp < houseCount && guard++ < 5000) {
    const harbourSide = hp >= 24;
    const x = harbourSide ? 120 + rand() * 330 : -260 + rand() * 520;
    const z = harbourSide ? 1420 + rand() * 230 : 380 + rand() * 260;
    const h = terrainHeightAt(x, z);
    if (h < 2.6 || h > 26 || isOnRunway(x, z)) continue;
    const rot = rand() * Math.PI;
    m.makeRotationY(rot).setPosition(x, h + 3, z);
    walls.setMatrixAt(hp, m);
    walls.setColorAt(hp, wallPalette[Math.floor(rand() * wallPalette.length)]);
    m.makeRotationY(rot + Math.PI / 4).setPosition(x, h + 8.2, z);
    roofs.setMatrixAt(hp, m);
    roofs.setColorAt(hp, roofPalette[Math.floor(rand() * roofPalette.length)]);
    hp++;
  }
  walls.count = hp; roofs.count = hp;
  group.add(walls, roofs);

  // Palm clusters along the beaches: tilted trunks, broad soft crowns.
  const palmCount = 84;
  const palmTrunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.45, 0.8, 11, 5), new THREE.MeshStandardMaterial({ color: 0x8a6a44, flatShading: true }), palmCount);
  const palmCrowns = new THREE.InstancedMesh(new THREE.SphereGeometry(6.4, 8, 6), new THREE.MeshStandardMaterial({ color: 0x2e9e4f, flatShading: true, roughness: 1 }), palmCount);
  const q = new THREE.Quaternion(), eu = new THREE.Euler(), sc = new THREE.Vector3(), pv = new THREE.Vector3();
  let pp = 0; guard = 0;
  while (pp < palmCount && guard++ < 6000) {
    const a = rand() * Math.PI * 2;
    const r = 1380 + rand() * 330;
    const x = Math.cos(a) * r * 1.05, z = Math.sin(a) * r * 0.97;
    const h = terrainHeightAt(x, z);
    if (h < 2.4 || h > 14 || isOnRunway(x, z)) continue;
    const tilt = (rand() - 0.5) * 0.34, s = 0.8 + rand() * 0.55;
    eu.set(tilt, rand() * Math.PI, tilt * 0.6); q.setFromEuler(eu);
    sc.set(s, s, s); pv.set(x, h + 5 * s, z);
    m.compose(pv, q, sc);
    palmTrunks.setMatrixAt(pp, m);
    pv.set(x + Math.sin(tilt) * 4 * s, h + 10.6 * s, z);
    sc.set(s, s * 0.36, s);
    m.compose(pv, q, sc);
    palmCrowns.setMatrixAt(pp, m);
    pp++;
  }
  palmTrunks.count = pp; palmCrowns.count = pp;
  group.add(palmTrunks, palmCrowns);
}
