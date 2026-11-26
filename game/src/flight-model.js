// Arcade-sim flight model for GatotKaca Air Rally.
// Throttle drives speed, lift grows with speed, bank turns the nose, and a
// slow wing stalls. Forgiving enough to enjoy, honest enough that throttle
// and turn discipline matter — exactly what the missions score.

export const MAX_SPEED = 92; // metres per second at full throttle
export const STALL_SPEED = 21;
export const TAKEOFF_SPEED = 30;
export const CRUISE_BURN = 0.055; // fuel fraction per second at full throttle

export function createFlightState() {
  return {
    x: 0, y: 0, z: 0,
    heading: 0, // radians, 0 = north (-Z), clockwise from above
    pitch: 0, roll: 0,
    speed: 0, verticalSpeed: 0,
    throttle: 0, fuel: 1, damage: 0,
    onGround: true, airborne: false, crashed: false, landed: false,
    gearDown: true, flaps: 0, stalling: false, groundEffect: 0,
    elapsed: 0,
  };
}

export function placeOnRunway(state, runway) {
  state.x = runway.x;
  state.z = runway.zNear - 36;
  state.y = runway.y + 1.6;
  state.heading = 0; state.pitch = 0; state.roll = 0;
  state.speed = 0; state.verticalSpeed = 0; state.throttle = 0;
  state.onGround = true; state.airborne = false;
  state.crashed = false; state.landed = false;
  state.gearDown = true; state.flaps = 0; state.elapsed = 0;
  return state;
}

export function headingDegrees(state) {
  const deg = (state.heading * 180 / Math.PI) % 360;
  return (deg + 360) % 360;
}

export function speedKnots(state) {
  return state.speed * 1.944;
}

export function altitudeFeet(state, groundY) {
  return Math.max(0, (state.y - groundY)) * 3.281;
}

// input: { pitch: -1..1 (positive = nose up), roll: -1..1, throttleDelta, throttleSet }
export function stepFlight(state, input, dt, groundAt) {
  if (state.crashed) return state;
  state.justLifted = false;
  state.elapsed += dt;

  if (typeof input.throttleSet === 'number') state.throttle = clamp01(input.throttleSet);
  if (input.throttleDelta) state.throttle = clamp01(state.throttle + input.throttleDelta * dt * 0.55);
  if (input.toggleGear) state.gearDown = !state.gearDown;
  if (typeof input.flaps === 'number') state.flaps = input.flaps;

  // Roll and pitch ease toward the stick, so the plane feels weighty, not twitchy.
  const rollRate = state.onGround ? 1.2 : 2.4;
  state.roll += ((input.roll || 0) * 1.05 - state.roll) * Math.min(1, rollRate * dt);
  const pitchTarget = (input.pitch || 0) * 0.42;
  state.pitch += (pitchTarget - state.pitch) * Math.min(1, 2.0 * dt);
  if (state.onGround) {
    // On the roll the nose stays planted until rotation speed, then it may rise.
    const maxGroundPitch = state.speed >= TAKEOFF_SPEED - 4 ? 0.3 : 0.015;
    state.pitch = Math.min(Math.max(state.pitch, 0), maxGroundPitch);
  }

  // Bank-to-turn: yaw rate grows with bank and with speed discipline.
  const turnAuthority = clamp(state.speed / 46, 0, 1);
  state.heading += Math.sin(state.roll) * 0.85 * turnAuthority * dt * (state.onGround ? 0.25 : 1);

  // Speed: engine thrust against drag, plus gravity along the flight path.
  const targetSpeed = state.throttle * MAX_SPEED;
  const accel = (targetSpeed - state.speed) * (state.onGround ? 0.32 : 0.22);
  state.speed += (accel - Math.sin(state.pitch) * 9.5 * (state.onGround ? 0 : 1)) * dt;
  if (state.onGround && state.throttle < 0.05 && state.speed > 0) state.speed = Math.max(0, state.speed - 14 * dt);
  state.speed = Math.max(0, state.speed);

  // Lift and stall.
  const groundY = groundAt(state.x, state.z);
  const heightAboveGround = state.y - groundY;
  state.groundEffect = heightAboveGround < 9 && state.airborne ? Math.max(0, 1 - heightAboveGround / 9) * 0.25 : 0;
  const liftSpeed = state.speed * (1 + state.groundEffect) * (1 + state.flaps * 0.12);
  state.stalling = state.airborne && liftSpeed < STALL_SPEED;
  let climb = Math.sin(state.pitch) * state.speed * 0.72;
  if (state.stalling) climb -= (STALL_SPEED - liftSpeed) * 0.85;
  if (state.onGround) climb = 0;

  // Liftoff: enough speed and a gentle nose-up leaves the runway.
  if (state.onGround && state.speed >= TAKEOFF_SPEED && state.pitch > 0.045) {
    state.onGround = false; state.airborne = true;
    state.justLifted = true;
    state.verticalSpeed = 2.5;
  }
  if (state.airborne) {
    state.verticalSpeed = climb;
    state.y += climb * dt;
  }

  const fx = -Math.sin(state.heading), fz = -Math.cos(state.heading);
  state.x += fx * state.speed * dt;
  state.z += fz * state.speed * dt;

  // Fuel burns with throttle; an empty tank means a gliding plane.
  state.fuel = Math.max(0, state.fuel - state.throttle * CRUISE_BURN * dt * 0.32);
  if (state.fuel <= 0) state.throttle = Math.min(state.throttle, 0.12);

  // Ground contact: runway landings, terrain strikes and water ditches.
  // Only a descending plane touches down — a climbing one that has just
  // lifted off sits exactly at floor height for a frame and must not land again.
  const newGround = groundAt(state.x, state.z);
  const floorY = newGround + 1.6;
  if (state.airborne && !state.justLifted && state.y <= floorY && state.verticalSpeed < 0.5) {
    state.y = floorY;
    const sink = -state.verticalSpeed;
    const onRunway = Math.abs(state.x) <= 17 && state.z <= 1020 && state.z >= 620;
    if (onRunway && sink < 7 && state.speed < 64 && Math.abs(state.roll) < 0.35) {
      state.onGround = true; state.airborne = false; state.landed = true;
      state.damage = Math.min(1, state.damage + Math.max(0, sink - 3.5) * 0.03);
    } else if (sink < 2.2 && newGround < 2.5 && state.speed < 30) {
      state.onGround = true; state.airborne = false; state.landed = true; // gentle beach / water-edge settle
    } else {
      state.crashed = true;
      state.damage = 1;
    }
    state.verticalSpeed = 0;
  }
  if (state.onGround) {
    state.y = groundAt(state.x, state.z) + 1.6;
    if (state.speed < 2 && state.throttle < 0.05) state.speed = 0;
  }
  // World bounds: turn the pilot back over the archipelago.
  const r = Math.hypot(state.x, state.z);
  if (r > 3400) {
    state.x *= 3400 / r; state.z *= 3400 / r;
  }
  if (state.y > 900) { state.y = 900; state.verticalSpeed = Math.min(0, state.verticalSpeed); }
  return state;
}

function clamp01(v) { return Math.min(1, Math.max(0, v)); }
function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
