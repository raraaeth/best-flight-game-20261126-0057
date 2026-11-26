// Missions for GatotKaca Air Rally: three legs plus free flight.
// Leg 1 is a timed island hop, Leg 2 the ring rally, Leg 3 a cargo run where
// the fuel gauge — not the clock — is the enemy. Scoring rewards clean,
// disciplined flying: time, rings, remaining fuel and an undamaged airframe.

export const MISSION_FREE = 'free';
export const MISSION_LEG1 = 'leg1';
export const MISSION_LEG2 = 'leg2';
export const MISSION_LEG3 = 'leg3';

export const MISSIONS = {
  free: {
    id: 'free', banner: 'FREE FLIGHT', title: 'Free Flight over the Archipelago',
    brief: 'Take off, explore the island, and land back on the beach runway.',
    fuel: 1, timeLimit: 0, needsRings: false,
  },
  leg1: {
    id: 'leg1', banner: 'LEG 1 — ISLAND HOP', title: 'Leg 1 · Island Hop Time Trial',
    brief: 'Take off, round the volcano beacon, and land back fast.',
    fuel: 0.9, timeLimit: 240, needsRings: false,
  },
  leg2: {
    id: 'leg2', banner: 'LEG 2 — RING RALLY', title: 'Leg 2 · Ring Rally',
    brief: 'Thread all 15 glowing rings down the river and around the volcano.',
    fuel: 0.95, timeLimit: 360, needsRings: true,
  },
  leg3: {
    id: 'leg3', banner: 'LEG 3 — CARGO RUN', title: 'Leg 3 · Cargo Run',
    brief: 'Carry medicine over the dusk pass to the far beach. Fuel is tight: glide the descents.',
    fuel: 0.55, timeLimit: 420, needsRings: false,
  },
};

export function createMissionState(missionId) {
  const def = MISSIONS[missionId] || MISSIONS.free;
  return {
    def, elapsed: 0, started: false, finished: false, success: false,
    ringsPassed: 0, ringsTotal: 15, score: 0, stars: 0, message: '',
    checkpointReached: false,
  };
}

export function startMission(mission, flight) {
  mission.elapsed = 0;
  mission.started = true;
  mission.finished = false;
  mission.success = false;
  flight.fuel = mission.def.fuel;
  return mission;
}

export function updateMission(mission, flight, dt, ringState) {
  if (!mission.started || mission.finished) return mission;
  if (flight.airborne) mission.elapsed += dt;
  if (ringState) mission.ringsPassed = ringState.passedCount;
  // Leg 1 checkpoint: pass near the volcano summit beacon.
  if (mission.def.id === 'leg1' && !mission.checkpointReached) {
    const d = Math.hypot(flight.x - (-520), flight.z - (-680));
    if (d < 300 && flight.y > 200) mission.checkpointReached = true;
  }
  if (flight.crashed) return finishMission(mission, flight, false, 'Aircraft down. The rally crew will fish you out.');
  if (mission.def.timeLimit > 0 && mission.elapsed > mission.def.timeLimit && flight.airborne) {
    return finishMission(mission, flight, false, 'Out of time. The leg is scored as a miss.');
  }
  if (flight.landed && flight.onGround) {
    if (mission.def.needsRings && mission.ringsPassed < mission.ringsTotal) {
      return finishMission(mission, flight, false, `Landed with ${mission.ringsPassed}/${mission.ringsTotal} rings. The rally needs them all.`);
    }
    if (mission.def.id === 'leg1' && !mission.checkpointReached) {
      return finishMission(mission, flight, false, 'Landed without rounding the volcano beacon.');
    }
    return finishMission(mission, flight, true, 'Clean touchdown. The crowd on the beach approves.');
  }
  return mission;
}

export function finishMission(mission, flight, success, message) {
  mission.finished = true;
  mission.success = success;
  mission.message = message;
  mission.score = scoreMission(mission, flight, success);
  mission.stars = success ? starsForScore(mission.score) : 0;
  return mission;
}

export function scoreMission(mission, flight, success) {
  if (!success) return Math.round(mission.ringsPassed * 40 + Math.max(0, 200 - mission.elapsed));
  let score = 1000;
  score -= Math.round(mission.elapsed * 1.6);
  score += Math.round(flight.fuel * 600);
  score -= Math.round(flight.damage * 500);
  score += mission.ringsPassed * 60;
  if (mission.def.id === 'leg3') score += Math.round(flight.fuel * 500); // cargo pays for saved fuel
  return Math.max(120, score);
}

export function starsForScore(score) {
  if (score >= 1150) return 3;
  if (score >= 800) return 2;
  return 1;
}

export function formatMissionTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}
