// Glass-style HUD for GatotKaca Air Rally, drawn as crisp DOM over the 3D view.
// Big digital ALT / SPD / HDG readouts, a banking attitude indicator, speed and
// altitude tapes, a compass strip, fuel and damage bars and an objective marker.
// Everything is sized to stay readable when the frame shrinks to 768x480.

import { altitudeFeet, headingDegrees, speedKnots } from './flight-model.js';
import { formatMissionTime } from './missions.js';

export function createHud(root) {
  root.innerHTML = `
    <div id="hud-banner"></div>
    <div id="hud-top-left">
      <div class="hud-label">MISSION</div>
      <div id="hud-mission">FREE FLIGHT</div>
      <div id="hud-timer">00:00</div>
      <div id="hud-rings"></div>
    </div>
    <div id="hud-objective"><div id="hud-objective-arrow">▲</div><div id="hud-objective-dist"></div></div>
    <div id="hud-centre-msg"></div>
    <div id="hud-left" class="hud-panel">
      <div class="hud-label">SPD KT</div><div id="hud-spd" class="hud-big">0</div>
      <div id="hud-tape-spd" class="hud-tape"></div>
      <div class="hud-label">THR</div>
      <div class="hud-bar"><div id="hud-thr-fill"></div></div>
    </div>
    <div id="hud-right" class="hud-panel">
      <div class="hud-label">ALT FT</div><div id="hud-alt" class="hud-big">0</div>
      <div id="hud-tape-alt" class="hud-tape"></div>
      <div class="hud-label">V/S FPM</div><div id="hud-vs" class="hud-mid">0</div>
    </div>
    <div id="hud-bottom">
      <canvas id="hud-attitude" width="150" height="150"></canvas>
      <div id="hud-compass"><div id="hud-compass-strip"></div><div id="hud-hdg">HDG 000°</div></div>
      <div id="hud-gauges">
        <div class="hud-label">FUEL</div>
        <div class="hud-bar fuel"><div id="hud-fuel-fill"></div></div>
        <div id="hud-fuel-text">100%</div>
        <div class="hud-label">HULL</div>
        <div class="hud-bar hull"><div id="hud-hull-fill"></div></div>
        <div id="hud-gear">GEAR DOWN · FLAPS 0</div>
        <div id="hud-warn"></div>
      </div>
    </div>`;
  const el = {};
  for (const id of ['hud-banner','hud-mission','hud-timer','hud-rings','hud-spd','hud-alt','hud-vs','hud-hdg','hud-fuel-fill','hud-fuel-text','hud-hull-fill','hud-thr-fill','hud-gear','hud-warn','hud-tape-spd','hud-tape-alt','hud-compass-strip','hud-objective','hud-objective-dist','hud-objective-arrow','hud-centre-msg']) {
    el[id] = root.querySelector('#' + id);
  }
  el.attitude = root.querySelector('#hud-attitude');
  return { root, el };
}

export function setHudBanner(hud, text) {
  hud.el['hud-banner'].textContent = text;
  hud.el['hud-banner'].style.display = text ? 'block' : 'none';
}

export function setHudCentreMessage(hud, text) {
  hud.el['hud-centre-msg'].textContent = text;
  hud.el['hud-centre-msg'].style.display = text ? 'block' : 'none';
}

export function updateHud(hud, flight, groundY, mission, objective) {
  const el = hud.el;
  const spd = Math.round(speedKnots(flight));
  const alt = Math.round(altitudeFeet(flight, groundY));
  const hdg = Math.round(headingDegrees(flight));
  el['hud-spd'].textContent = String(spd);
  el['hud-alt'].textContent = String(alt);
  el['hud-vs'].textContent = String(Math.round(flight.verticalSpeed * 196.85));
  el['hud-hdg'].textContent = 'HDG ' + String(hdg).padStart(3, '0') + '°';
  el['hud-mission'].textContent = mission ? mission.def.banner : 'FREE FLIGHT';
  el['hud-timer'].textContent = mission && mission.started ? formatMissionTime(mission.elapsed) : '00:00';
  el['hud-rings'].textContent = mission && mission.def.needsRings ? `RING ${String(Math.min(mission.ringsPassed + 1, mission.ringsTotal)).padStart(2, '0')}/${mission.ringsTotal} · ${mission.ringsPassed} FLOWN` : '';
  el['hud-fuel-fill'].style.width = `${Math.round(flight.fuel * 100)}%`;
  el['hud-fuel-fill'].style.background = flight.fuel < 0.2 ? '#ff4444' : flight.fuel < 0.4 ? '#ffb02e' : '#39d353';
  el['hud-fuel-text'].textContent = `${Math.round(flight.fuel * 100)}%`;
  el['hud-hull-fill'].style.width = `${Math.round((1 - flight.damage) * 100)}%`;
  el['hud-thr-fill'].style.width = `${Math.round(flight.throttle * 100)}%`;
  el['hud-gear'].textContent = `${flight.gearDown ? 'GEAR DOWN' : 'GEAR UP'} · FLAPS ${Math.round(flight.flaps * 20)}`;
  el['hud-warn'].textContent = flight.crashed ? 'CRASHED' : flight.stalling ? 'STALL' : flight.fuel <= 0.01 ? 'FUEL EMPTY' : flight.fuel < 0.18 ? 'LOW FUEL' : '';
  el['hud-tape-spd'].textContent = tapeText(spd, 20);
  el['hud-tape-alt'].textContent = tapeText(alt, 200);
  el['hud-compass-strip'].textContent = compassText(hdg);
  drawAttitude(el.attitude, flight);
  updateObjectiveMarker(el, flight, objective);
}

function tapeText(value, step) {
  const parts = [];
  for (let k = 2; k >= -2; k--) parts.push(String(Math.max(0, Math.round((value + k * step) / step) * step)));
  return parts.join('  ·  ');
}

function compassText(hdg) {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const parts = [];
  for (let k = -2; k <= 2; k++) {
    const d = ((Math.round(hdg / 45) + k) % 8 + 8) % 8;
    parts.push(dirs[d]);
  }
  return parts.join('   ');
}

export function drawAttitude(canvas, flight) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height, cx = w / 2, cy = h / 2;
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, 70, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-flight.roll);
  const pitchPx = Math.max(-52, Math.min(52, flight.pitch * 130));
  ctx.fillStyle = '#3f8fd2'; ctx.fillRect(-90, -90 + pitchPx, 180, 90);
  ctx.fillStyle = '#8a5a2e'; ctx.fillRect(-90, pitchPx, 180, 90);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-90, pitchPx); ctx.lineTo(90, pitchPx); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  for (const off of [-30, 30]) { ctx.beginPath(); ctx.moveTo(-22, pitchPx + off * 0.6); ctx.lineTo(22, pitchPx + off * 0.6); ctx.stroke(); }
  ctx.restore();
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(-34, 0); ctx.lineTo(-10, 0); ctx.lineTo(0, 8); ctx.lineTo(10, 0); ctx.lineTo(34, 0); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, 70, 0, Math.PI * 2); ctx.stroke();
}

function updateObjectiveMarker(el, flight, objective) {
  const box = el['hud-objective'];
  if (!objective) { box.style.display = 'none'; return; }
  const dx = objective.x - flight.x, dz = objective.z - flight.z;
  const dist = Math.hypot(dx, dz);
  const bearing = Math.atan2(-dx, -dz);
  let rel = bearing - flight.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  box.style.display = 'block';
  // Clamp the marker into the central band of the screen: at the old ±38%
  // swing it landed on top of the SPD / ALT instrument panels at the edges.
  const pct = 50 + Math.max(-19, Math.min(19, rel * 32));
  box.style.left = pct + '%';
  box.style.top = objective.y > flight.y + 30 ? '16%' : objective.y < flight.y - 30 ? '30%' : '21%';
  el['hud-objective-arrow'].style.transform = `rotate(${rel * 57.3}deg)`;
  el['hud-objective-dist'].textContent = dist > 950 ? `${(dist / 1000).toFixed(1)} km` : `${Math.round(dist)} m`;
}
