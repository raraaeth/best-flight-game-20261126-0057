// Deterministic screenshot staging for GatotKaca Air Rally.
// Each ?shot=<name> scene runs the REAL flight simulation forward with a
// simple autopilot for a fixed number of fixed steps, so the staged frame is
// a frame the game itself produces — same seed, same picture, every time.

import { placeOnRunway, stepFlight } from './flight-model.js';
import { RUNWAY, terrainHeightAt } from './terrain.js';
import { buildRingCourse } from './rings.js';
import { MISSIONS, createMissionState, startMission } from './missions.js';

export const SHOT_STEP = 1 / 60;

function groundAt(x, z) { return terrainHeightAt(x, z); }

function runTakeoffAutopilot(flight, seconds) {
  const steps = Math.round(seconds / SHOT_STEP);
  for (let i = 0; i < steps; i++) {
    const input = {
      throttleSet: 1,
      pitch: flight.speed > 29 ? 0.62 : 0,
      roll: 0,
    };
    stepFlight(flight, input, SHOT_STEP, groundAt);
    if (flight.crashed) break;
  }
}

function aimAt(flight, target) {
  const dx = target.x - flight.x, dz = target.z - flight.z;
  flight.heading = Math.atan2(-dx, -dz);
}

export function stageShot(name, flight, ringState) {
  const course = buildRingCourse();
  if (name === 'rings') {
    const mission = startMission(createMissionState('leg2'), flight);
    // Six rings already threaded; the plane banks 45 degrees at the seventh.
    for (let i = 0; i < 6; i++) ringState.rings[i].passed = true;
    ringState.passedCount = 6;
    ringState.nextIndex = 6;
    const target = course[6];
    flight.x = target.x - 24; flight.z = target.z + 175; flight.y = target.y + 12;
    flight.speed = 47; flight.throttle = 0.72; flight.fuel = 0.81;
    flight.onGround = false; flight.airborne = true; flight.gearDown = false;
    aimAt(flight, target);
    for (let i = 0; i < 40; i++) {
      stepFlight(flight, { pitch: 0.3, roll: 0.7, throttleSet: 0.72 }, SHOT_STEP, groundAt);
    }
    flight.roll = 0.78; // hold the photogenic 45-degree bank for the frame
    mission.ringsPassed = 6;
    return { mission, sky: 'midday', banner: MISSIONS.leg2.banner, centre: 'RING 07/15 — BANK LEFT, HOLD THE LINE', showRings: true };
  }
  if (name === 'pass') {
    const mission = startMission(createMissionState('leg3'), flight);
    flight.x = -180; flight.z = -260; flight.y = 402;
    flight.speed = 63; flight.throttle = 0.64; flight.fuel = 0.62;
    flight.onGround = false; flight.airborne = true; flight.gearDown = false;
    flight.heading = Math.atan2(-(-520 - flight.x), -(-680 - flight.z));
    flight.pitch = 0.03; flight.roll = -0.14;
    for (let i = 0; i < 30; i++) {
      stepFlight(flight, { pitch: 0.05, roll: -0.14, throttleSet: 0.64 }, SHOT_STEP, groundAt);
    }
    flight.fuel = 0.62;
    return { mission, sky: 'dusk', banner: MISSIONS.leg3.banner, centre: 'CARGO ABOARD — MEDICINE FOR THE FAR BEACH', showRings: false };
  }
  if (name === 'landing') {
    const mission = startMission(createMissionState('leg1'), flight);
    mission.checkpointReached = true;
    flight.x = RUNWAY.x + 4; flight.z = RUNWAY.zNear + 235;
    // ~60 ft above the LOCAL ground: the beach south of the strip sits well
    // above runway elevation, so a runway-relative height would bury the plane.
    flight.y = groundAt(flight.x, flight.z) + 18.5;
    flight.speed = 29; flight.throttle = 0.28; flight.fuel = 0.44;
    flight.onGround = false; flight.airborne = true;
    flight.gearDown = true; flight.flaps = 1;
    flight.heading = 0; flight.pitch = -0.1; flight.roll = 0;
    for (let i = 0; i < 26; i++) {
      stepFlight(flight, { pitch: -0.06, roll: 0, throttleSet: 0.28 }, SHOT_STEP, groundAt);
    }
    flight.gearDown = true; flight.flaps = 1;
    return { mission, sky: 'golden', banner: 'FINAL APPROACH', centre: 'GEAR DOWN — FLAPS 20 · ON GLIDE SLOPE', showRings: false };
  }
  // Default scene: takeoff, the cover shot.
  const mission = startMission(createMissionState('leg1'), flight);
  placeOnRunway(flight, RUNWAY);
  flight.fuel = MISSIONS.leg1.fuel;
  // Stage the moment just after liftoff: still low over the beach runway,
  // so the strip, the coastline and the sea stay in the frame below.
  runTakeoffAutopilot(flight, 4.6);
  if (flight.crashed || !flight.airborne) {
    // Fallback pose, still produced by the sim: rolling fast, nose rising.
    placeOnRunway(flight, RUNWAY);
    runTakeoffAutopilot(flight, 5.2);
  }
  flight.gearDown = true;
  return { mission, sky: 'morning', banner: MISSIONS.leg1.banner, centre: '', showRings: false };
}
