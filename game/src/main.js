// GatotKaca Air Rally — boot, game loop, menus and input.
// A golden-hour archipelago rally in a low-poly prop plane: take off from the
// beach runway, hop the island, thread the rings, run the cargo leg home.

import * as THREE from 'three';
import { buildTerrain, terrainHeightAt, RUNWAY, VOLCANO } from './terrain.js';
import { buildAircraft, updateAircraftVisual } from './aircraft.js';
import { buildWeather, updateWeather } from './weather.js';
import { createFlightState, placeOnRunway, stepFlight } from './flight-model.js';
import { buildRingCourse, createRings, updateRings, nextRingPoint } from './rings.js';
import { MISSIONS, createMissionState, startMission, updateMission } from './missions.js';
import { createHud, updateHud, setHudBanner, setHudCentreMessage } from './cockpit-hud.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 1;

const canvas = document.getElementById('gl');
const hudRoot = document.getElementById('hud');
const titleEl = document.getElementById('title-screen');
const pauseEl = document.getElementById('pause-screen');
const resultEl = document.getElementById('result-screen');
const resultText = document.getElementById('result-text');
const statusEl = document.getElementById('status');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 16 / 10, 0.5, 9000);

function skyModeFor(name, missionId) {
  // Each staged shot gets its own light: morning takeoff, bright midday
  // rings, dusk cargo pass, golden final approach — one anime palette family.
  if (name === 'takeoff') return 'morning';
  if (name === 'rings') return 'midday';
  if (name === 'pass') return 'dusk';
  if (name === 'landing') return 'golden';
  if (missionId === 'leg1') return 'morning';
  if (missionId === 'leg2') return 'midday';
  if (missionId === 'leg3') return 'dusk';
  return 'golden';
}

let skyMode = skyModeFor(shotName, 'free');
let weather = buildWeather(scene, seed, skyMode);
buildTerrain(scene, seed);
const plane = buildAircraft();
scene.add(plane);
const ringState = createRings(scene, buildRingCourse());
ringState.group.visible = false;

const flight = createFlightState();
placeOnRunway(flight, RUNWAY);
let mission = createMissionState('free');
const hud = createHud(hudRoot);
const audio = createAudio();

function groundAt(x, z) { return terrainHeightAt(x, z); }

function resizeRenderer() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resizeRenderer);
resizeRenderer();

// Wingtip contrails: short fading line trails kept from recent tip positions.
const TRAIL_LEN = 42;
const trailGeoL = new THREE.BufferGeometry();
const trailGeoR = new THREE.BufferGeometry();
trailGeoL.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL_LEN * 3), 3));
trailGeoR.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL_LEN * 3), 3));
const trailMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 });
const trailL = new THREE.Line(trailGeoL, trailMat);
const trailR = new THREE.Line(trailGeoR, trailMat);
trailL.frustumCulled = false; trailR.frustumCulled = false;
scene.add(trailL, trailR);
const tipHistoryL = [], tipHistoryR = [];

function updateContrails() {
  const tipL = new THREE.Vector3(-7.3, 0.6, -0.4).applyMatrix4(plane.matrixWorld);
  const tipR = new THREE.Vector3(7.3, 0.6, -0.4).applyMatrix4(plane.matrixWorld);
  tipHistoryL.unshift(tipL); tipHistoryR.unshift(tipR);
  if (tipHistoryL.length > TRAIL_LEN) tipHistoryL.pop();
  if (tipHistoryR.length > TRAIL_LEN) tipHistoryR.pop();
  const show = flight.airborne && Math.abs(flight.roll) > 0.4;
  trailL.visible = trailR.visible = show;
  if (!show) return;
  for (const [hist, geo] of [[tipHistoryL, trailGeoL], [tipHistoryR, trailGeoR]]) {
    const arr = geo.attributes.position.array;
    for (let i = 0; i < TRAIL_LEN; i++) {
      const p = hist[Math.min(i, hist.length - 1)] || tipL;
      arr[i * 3] = p.x; arr[i * 3 + 1] = p.y; arr[i * 3 + 2] = p.z;
    }
    geo.attributes.position.needsUpdate = true;
  }
}

// Input: arrows / WASD steer, Shift & Ctrl work the throttle, G gear, F flaps.
const keys = new Set();
let gearQueued = false, flapQueued = false;
window.addEventListener('keydown', (e) => {
  audio.ensureStarted();
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.code === 'KeyG' && !keys.has('KeyG')) gearQueued = true;
  if (e.code === 'KeyF' && !keys.has('KeyF')) flapQueued = true;
  keys.add(e.code);
  handleMenuKeys(e.code);
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
canvas.addEventListener('pointerdown', () => audio.ensureStarted());

function readInput() {
  const input = { pitch: 0, roll: 0, throttleDelta: 0 };
  if (keys.has('ArrowDown') || keys.has('KeyS')) input.pitch += 1;
  if (keys.has('ArrowUp') || keys.has('KeyW')) input.pitch -= 1;
  if (keys.has('ArrowLeft') || keys.has('KeyA')) input.roll -= 1;
  if (keys.has('ArrowRight') || keys.has('KeyD')) input.roll += 1;
  if (keys.has('ShiftLeft') || keys.has('ShiftRight')) input.throttleDelta += 1;
  if (keys.has('ControlLeft') || keys.has('ControlRight')) input.throttleDelta -= 1;
  if (gearQueued) { input.toggleGear = true; gearQueued = false; }
  if (flapQueued) { flight.flaps = flight.flaps >= 1 ? 0 : flight.flaps + 0.5; flapQueued = false; }
  input.flaps = flight.flaps;
  return input;
}

// Screens: title, playing, paused, result.
let screen = 'title';
let resultShown = false;
let camPos = new THREE.Vector3(30, 14, 900);
let elapsed = 0;

function beginMission(id) {
  mission = startMission(createMissionState(id), flight);
  placeOnRunway(flight, RUNWAY);
  flight.fuel = MISSIONS[id].fuel;
  ringState.group.visible = id === 'leg2';
  if (id === 'leg2') {
    for (const r of ringState.rings) r.passed = false;
    ringState.rings.forEach((r) => { r.mesh.visible = true; r.inner.visible = true; });
    ringState.nextIndex = 0; ringState.passedCount = 0;
  }
  setHudBanner(hud, MISSIONS[id].banner);
  setHudCentreMessage(hud, '');
  screen = 'playing';
  resultShown = false;
  titleEl.style.display = 'none';
  resultEl.style.display = 'none';
  pauseEl.style.display = 'none';
  statusEl.textContent = `${MISSIONS[id].title}. ${MISSIONS[id].brief}`;
}

function showResult() {
  resultShown = true;
  screen = 'result';
  const stars = '★'.repeat(mission.stars) + '☆'.repeat(3 - mission.stars);
  resultText.innerHTML = `<strong>${mission.success ? 'LEG COMPLETE' : 'LEG FAILED'}</strong><br>${mission.message}<br>Score ${mission.score} · ${stars}<br>Time ${mission.elapsed.toFixed(1)}s · Fuel ${Math.round(flight.fuel * 100)}% · Rings ${mission.ringsPassed}/${mission.ringsTotal}<br><span class="small">Press Enter for the menu · R to fly this leg again</span>`;
  resultEl.style.display = 'flex';
  audio.playChime(mission.success ? 'success' : 'fail');
}

function showTitle() {
  screen = 'title';
  titleEl.style.display = 'flex';
  resultEl.style.display = 'none';
  pauseEl.style.display = 'none';
  placeOnRunway(flight, RUNWAY);
  mission = createMissionState('free');
  setHudBanner(hud, '');
}

function handleMenuKeys(code) {
  if (code === 'KeyP') {
    if (screen === 'playing') { screen = 'paused'; pauseEl.style.display = 'flex'; }
    else if (screen === 'paused') { screen = 'playing'; pauseEl.style.display = 'none'; }
  }
  if (code === 'KeyR' && (screen === 'playing' || screen === 'result')) beginMission(mission.def.id);
  if (code === 'Enter') {
    if (screen === 'title') beginMission('leg1');
    else if (screen === 'result') showTitle();
  }
  if (screen === 'title') {
    if (code === 'Digit1') beginMission('leg1');
    if (code === 'Digit2') beginMission('leg2');
    if (code === 'Digit3') beginMission('leg3');
    if (code === 'Digit0') beginMission('free');
  }
}
for (const btn of document.querySelectorAll('[data-mission]')) {
  btn.addEventListener('click', () => { audio.ensureStarted(); beginMission(btn.getAttribute('data-mission')); });
}

function objectivePoint() {
  if (mission.def.needsRings) return nextRingPoint(ringState);
  if (mission.def.id === 'leg1' && !mission.checkpointReached) return { x: -520, y: 330, z: -680 };
  if (mission.def.id === 'leg3') return { x: 900, y: 90, z: -1250 };
  return { x: RUNWAY.x, y: RUNWAY.y + 4, z: (RUNWAY.zNear + RUNWAY.zFar) / 2 };
}

// Radar contacts for the HUD scope: the volcano as a terrain return, the
// ring course while it is on show, otherwise the current objective point.
function radarTargets() {
  const targets = [{ x: VOLCANO.x, z: VOLCANO.z, kind: 'terrain' }];
  if (ringState.group.visible) {
    ringState.rings.forEach((r, i) => {
      if (!r.passed) targets.push({ x: r.point.x, z: r.point.z, kind: i === ringState.nextIndex ? 'next' : 'ring' });
    });
  } else {
    const o = objectivePoint();
    if (o) targets.push({ x: o.x, z: o.z, kind: 'objective' });
  }
  return targets;
}

const camTarget = new THREE.Vector3();
const desired = new THREE.Vector3();
const lookPoint = new THREE.Vector3();

// Closer chase framing for the staged screenshots: at the gameplay distance
// (21 m back) the plane reads small and the runway shrinks away, so the
// takeoff and landing shots sit nearer and lower.
const SHOT_CAM = {
  takeoff: { back: 20, up: 5.5, look: 22, side: 4.5 },
  rings: { back: 21, up: 7.2, look: 26, side: -5.5 },
  pass: { back: 20.5, up: 6, look: 26, side: -6.5 },
  landing: { back: 17, up: 5, look: 18, side: 4 },
};
const GAME_CAM = { back: 21, up: 7.2, look: 26, side: 0 };

function updateCamera(dt) {
  const back = new THREE.Vector3(Math.sin(flight.heading), 0, Math.cos(flight.heading));
  if (screen === 'title' && !shotName) {
    const a = elapsed * 0.14;
    desired.set(flight.x + Math.sin(a) * 26, flight.y + 8, flight.z + Math.cos(a) * 26);
    camPos.lerp(desired, Math.min(1, dt * 2.2));
    camera.position.copy(camPos);
    camera.lookAt(flight.x, flight.y + 1.5, flight.z);
    camera.fov = 55;
  } else {
    const cam = SHOT_CAM[shotName] || GAME_CAM;
    const right = new THREE.Vector3(back.z, 0, -back.x);
    desired.copy(plane.position).addScaledVector(back, cam.back).addScaledVector(right, cam.side || 0).add(new THREE.Vector3(0, cam.up, 0));
    // Staged shots snap the camera: the smoothed follow lags ~19 m behind a
    // fast plane, which shrank the aircraft in the earlier screenshots.
    camPos.lerp(desired, shotName ? 1 : Math.min(1, dt * (flight.onGround ? 7 : 3.6)));
    camera.position.copy(camPos);
    lookPoint.copy(plane.position).addScaledVector(back, -cam.look);
    lookPoint.y += 2.2;
    camTarget.lerp(lookPoint, shotName ? 1 : Math.min(1, dt * 6));
    camera.lookAt(camTarget);
    camera.fov = 60 + Math.min(16, flight.speed * 0.17);
  }
  camera.updateProjectionMatrix();
  // Keep the sun shadow frustum centred near the plane.
  const sun = weather.userData.sunLight;
  if (sun) {
    sun.position.set(plane.position.x - 500, plane.position.y + 420, plane.position.z - 680);
    sun.target.position.copy(plane.position);
    sun.target.updateMatrixWorld();
  }
}

let last = performance.now();
let shotFrames = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
  last = now;
  elapsed += dt;
  if (screen === 'playing') {
    const input = readInput();
    stepFlight(flight, input, dt, groundAt);
    if (ringState.group.visible) {
      if (updateRings(ringState, flight, elapsed)) audio.playChime('ring');
    }
    updateMission(mission, flight, dt, ringState);
    audio.updateAudio(flight);
    if (mission.finished && !resultShown && !shotName) showResult();
  }
  updateAircraftVisual(plane, flight, dt, groundAt(flight.x, flight.z));
  plane.updateMatrixWorld();
  updateContrails();
  updateWeather(weather, elapsed);
  updateCamera(dt);
  updateHud(hud, flight, groundAt(flight.x, flight.z), mission, objectivePoint(), radarTargets());
  renderer.render(scene, camera);
  if (shotName) {
    shotFrames++;
    if (shotFrames >= 3) window.__shotReady = true;
  }
}

// Screenshot staging runs the real simulation, then freezes on the staged frame.
if (shotName) {
  const staged = stageShot(shotName, flight, ringState);
  mission = staged.mission;
  ringState.group.visible = staged.showRings;
  if (staged.sky && staged.sky !== skyMode) {
    scene.remove(weather);
    skyMode = staged.sky;
    weather = buildWeather(scene, seed, skyMode);
  }
  screen = 'playing';
  titleEl.style.display = 'none';
  setHudBanner(hud, staged.banner);
  setHudCentreMessage(hud, staged.centre);
  updateAircraftVisual(plane, flight, 0.016, groundAt(flight.x, flight.z));
  plane.updateMatrixWorld();
  // Settle the chase camera directly behind the staged plane.
  const back = new THREE.Vector3(Math.sin(flight.heading), 0, Math.cos(flight.heading));
  const cam = SHOT_CAM[shotName] || GAME_CAM;
  const right = new THREE.Vector3(back.z, 0, -back.x);
  camPos.copy(plane.position).addScaledVector(back, cam.back).addScaledVector(right, cam.side || 0).add(new THREE.Vector3(0, cam.up, 0));
  camTarget.copy(plane.position).addScaledVector(back, -cam.look);
  statusEl.textContent = `GatotKaca Air Rally staged shot: ${shotName}`;
}

requestAnimationFrame(frame);
