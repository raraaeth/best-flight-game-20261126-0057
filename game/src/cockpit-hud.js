// Automotive-projector style HUD for GatotKaca Air Rally, after the OBD2
// windshield projectors: big glowing 7-segment LED digits, circular arc
// gauges with tick marks and cyan-green-amber-red zones, and a top row of
// circular icon badges (FUEL / RINGS / TIME / GEAR / FLAPS / CARGO) on dark
// translucent glass. SPD and ALT stay the biggest numbers on screen so the
// frame still reads when shrunk to 768x480.

import { altitudeFeet, headingDegrees, speedKnots } from './flight-model.js';
import { formatMissionTime } from './missions.js';

const ICONS = {
  fuel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 21V6a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v15"/><path d="M2.5 21h13"/><rect x="6.8" y="6.8" width="4.4" height="3.6" rx="0.8"/><path d="M14 9.5l2.6-2.2 2.9 3.4a2 2 0 0 1 .5 1.3v5.2a1.8 1.8 0 0 0 3.6 0V9.8a2 2 0 0 0-.6-1.4l-3.4-3.9"/></svg>',
  rings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="8.2"/><circle cx="12" cy="12" r="3.4"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="12" r="8.6"/><path d="M12 7.4V12l3.2 2"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="12" r="8.4"/><circle cx="12" cy="12" r="2.6"/><path d="M12 3.6v4M12 16.4v4M3.6 12h4M16.4 12h4M6.1 6.1l2.8 2.8M15.1 15.1l2.8 2.8M17.9 6.1l-2.8 2.8M8.9 15.1l-2.8 2.8"/></svg>',
  flaps: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 15.5c5.5-4.8 12-6.4 18-5.6"/><path d="M14.5 11.6l1.8 4.6a2 2 0 0 1-1.2 2.6l-2.3.8"/></svg>',
  cargo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.2l8 4.3v9L12 20.8l-8-4.3v-9z"/><path d="M4 7.5l8 4.3 8-4.3"/><path d="M12 11.8v9"/></svg>',
};

function badge(id, icon, label, valueId) {
  return `<div class="badge" id="${id}"><div class="badge-circle">${icon}</div><div class="badge-label">${label}</div><div class="badge-value" id="${valueId}"></div></div>`;
}

export function createHud(root) {
  root.innerHTML = `
    <div id="hud-banner"></div>
    <div id="hud-mission-chip"></div>
    <div id="hud-badges">
      ${badge('badge-fuel', ICONS.fuel, 'FUEL', 'hud-fuel-text')}
      ${badge('badge-rings', ICONS.rings, 'RINGS', 'hud-rings')}
      ${badge('badge-time', ICONS.clock, 'TIME', 'hud-timer')}
      ${badge('badge-gear', ICONS.gear, 'GEAR', 'hud-gear')}
      ${badge('badge-flaps', ICONS.flaps, 'FLAPS', 'hud-flaps')}
      ${badge('badge-cargo', ICONS.cargo, 'CARGO', 'hud-cargo')}
    </div>
    <div id="hud-objective"><div id="hud-objective-arrow">▲</div><div id="hud-objective-dist"></div></div>
    <div id="hud-centre-msg"></div>
    <div id="hud-left" class="hud-panel"><canvas id="hud-gauge-spd" width="216" height="218"></canvas></div>
    <div id="hud-right" class="hud-panel"><canvas id="hud-gauge-alt" width="216" height="218"></canvas></div>
    <div id="hud-bottom">
      <canvas id="hud-attitude" width="150" height="150"></canvas>
      <div id="hud-compass-wrap">
        <canvas id="hud-compass" width="264" height="96"></canvas>
        <div id="hud-warn"></div>
      </div>
      <div id="hud-gauges">
        <div class="hud-label">THR</div>
        <div class="hud-bar seg"><div id="hud-thr-fill"></div></div>
        <div class="hud-label">HULL</div>
        <div class="hud-bar seg"><div id="hud-hull-fill"></div></div>
        <div class="hud-label">FUEL</div>
        <div class="hud-bar seg fuel"><div id="hud-fuel-fill"></div></div>
      </div>
    </div>
    <div id="hud-radar" class="hud-side">
      <canvas id="hud-radar-scope" width="168" height="168"></canvas>
      <div class="hud-side-title">RADAR · RNG 1.2 KM</div>
    </div>
    <div id="hud-stores" class="hud-side">
      <div class="hud-side-title">STORES — PATROL FIT</div>
      <div class="store-row"><span class="store-name">TRN RDS 20MM</span><span class="store-count">×240</span></div>
      <div class="store-row"><span class="store-name">FLARES</span><span class="store-count">×24</span></div>
      <div class="store-row"><span class="store-name">SMOKE MK</span><span class="store-count">×12</span></div>
      <div class="store-row"><span class="store-name">PYLONS</span><span class="store-count">2 FIT</span></div>
      <div id="hud-stores-status"><span class="store-led"></span><span id="hud-stores-status-text">STATUS · SAFE — TRAINING</span></div>
    </div>`;
  const el = {};
  for (const id of ['hud-banner', 'hud-mission-chip', 'hud-timer', 'hud-rings', 'hud-fuel-fill', 'hud-fuel-text', 'hud-hull-fill', 'hud-thr-fill', 'hud-gear', 'hud-flaps', 'hud-cargo', 'badge-cargo', 'hud-warn', 'hud-objective', 'hud-objective-dist', 'hud-objective-arrow', 'hud-centre-msg', 'hud-stores-status-text']) {
    el[id] = root.querySelector('#' + id);
  }
  el.attitude = root.querySelector('#hud-attitude');
  el.gaugeSpd = root.querySelector('#hud-gauge-spd');
  el.gaugeAlt = root.querySelector('#hud-gauge-alt');
  el.compass = root.querySelector('#hud-compass');
  el.radar = root.querySelector('#hud-radar-scope');
  el.storeRows = [...root.querySelectorAll('.store-row')];
  return { root, el, storesSel: -1 };
}

export function setHudBanner(hud, text) {
  hud.el['hud-banner'].textContent = text;
  hud.el['hud-banner'].style.display = text ? 'block' : 'none';
}

export function setHudCentreMessage(hud, text) {
  hud.el['hud-centre-msg'].textContent = text;
  hud.el['hud-centre-msg'].style.display = text ? 'block' : 'none';
}

// ---- 7-segment LED digits -------------------------------------------------
const SEGMENTS = {
  '0': [1, 1, 1, 1, 1, 1, 0], '1': [0, 1, 1, 0, 0, 0, 0], '2': [1, 1, 0, 1, 1, 0, 1],
  '3': [1, 1, 1, 1, 0, 0, 1], '4': [0, 1, 1, 0, 0, 1, 1], '5': [1, 0, 1, 1, 0, 1, 1],
  '6': [1, 0, 1, 1, 1, 1, 1], '7': [1, 1, 1, 0, 0, 0, 0], '8': [1, 1, 1, 1, 1, 1, 1],
  '9': [1, 1, 1, 1, 0, 1, 1], '-': [0, 0, 0, 0, 0, 0, 1], ' ': [0, 0, 0, 0, 0, 0, 0],
};

function drawSegDigit(ctx, ch, x, y, w, h, color) {
  const segs = SEGMENTS[ch] || SEGMENTS[' '];
  const t = Math.max(2, w * 0.16);
  const hw = w - t, hh = (h - t) / 2;
  const rects = [
    [x + t / 2, y, hw, t], [x + w - t, y + t / 2, t, hh], [x + w - t, y + t + hh, t, hh],
    [x + t / 2, y + h - t, hw, t], [x, y + t + hh, t, hh], [x, y + t / 2, t, hh],
    [x + t / 2, y + hh, hw, t],
  ];
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = 7;
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = color;
    ctx.globalAlpha = segs[i] ? 0.96 : 0.07;
    const [rx, ry, rw, rh] = rects[i];
    ctx.fillRect(rx, ry, rw, rh);
  }
  ctx.restore();
}

export function drawSegText(ctx, text, cx, y, digitH, color) {
  const digitW = digitH * 0.58;
  const colonW = digitH * 0.24;
  let total = 0;
  for (const ch of text) total += (ch === ':' ? colonW : digitW) + digitH * 0.14;
  let x = cx - total / 2;
  for (const ch of text) {
    if (ch === ':') {
      ctx.save();
      ctx.fillStyle = color; ctx.shadowColor = color; ctx.shadowBlur = 7;
      const r = digitH * 0.07;
      ctx.beginPath(); ctx.arc(x + colonW / 2, y + digitH * 0.32, r, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x + colonW / 2, y + digitH * 0.68, r, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      x += colonW + digitH * 0.14;
    } else {
      drawSegDigit(ctx, ch, x, y, digitW, digitH, color);
      x += digitW + digitH * 0.14;
    }
  }
}

// ---- Arc gauge -------------------------------------------------------------
function zoneColor(f) {
  if (f < 0.5) return '#22d3ee';
  if (f < 0.7) return '#39e75f';
  if (f < 0.85) return '#ffb02e';
  return '#ff5147';
}

function drawArcGauge(canvas, value, max, label, unit, digits, color) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const cx = w / 2, cy = 74, R = 60;
  const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
  const frac = Math.max(0, Math.min(1, value / max));
  // Zone arc: segmented coloured ticks around the dial.
  const ticks = 40;
  for (let i = 0; i <= ticks; i++) {
    const f = i / ticks;
    const a = a0 + (a1 - a0) * f;
    const on = f <= frac;
    ctx.strokeStyle = zoneColor(f);
    ctx.globalAlpha = on ? 1 : 0.28;
    ctx.lineWidth = f % 0.25 < 0.001 ? 5 : 3.4;
    const r1 = R - (f % 0.25 < 0.001 ? 15 : 10), r2 = R;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // Progress arc + needle.
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.shadowColor = color; ctx.shadowBlur = 8;
  ctx.beginPath(); ctx.arc(cx, cy, R - 18, a0, a0 + (a1 - a0) * frac); ctx.stroke();
  ctx.shadowBlur = 0;
  const na = a0 + (a1 - a0) * frac;
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(na) * 10, cy - Math.sin(na) * 10);
  ctx.lineTo(cx + Math.cos(na) * (R - 20), cy + Math.sin(na) * (R - 20));
  ctx.stroke();
  ctx.fillStyle = '#e8fbff';
  ctx.beginPath(); ctx.arc(cx, cy, 5.5, 0, Math.PI * 2); ctx.fill();
  // Big LED digits BELOW the dial (narrower when four digits wide), labels under.
  drawSegText(ctx, digits, cx, 142, digits.length > 3 ? 31 : 40, color);
  ctx.fillStyle = '#bfe3f2';
  ctx.font = '700 12.5px "Avenir Next","Segoe UI",system-ui,sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, cx, 198);
  ctx.fillStyle = color;
  ctx.font = '700 11px "Avenir Next","Segoe UI",system-ui,sans-serif';
  ctx.fillText(unit, cx, 213);
}

// ---- Compass ---------------------------------------------------------------
function drawCompass(canvas, hdg) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const dirs = [[0, 'N'], [45, 'NE'], [90, 'E'], [135, 'SE'], [180, 'S'], [225, 'SW'], [270, 'W'], [315, 'NW']];
  const pxPerDeg = 2.1, cx = w / 2;
  ctx.font = '700 15px "Avenir Next","Segoe UI",system-ui,sans-serif';
  ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 5) {
    const deg = ((Math.round(hdg + d) % 360) + 360) % 360;
    const x = cx + d * pxPerDeg;
    const major = deg % 45 === 0;
    ctx.strokeStyle = major ? '#3dffd9' : 'rgba(160,220,240,0.5)';
    ctx.lineWidth = major ? 2.4 : 1.4;
    ctx.beginPath(); ctx.moveTo(x, 6); ctx.lineTo(x, major ? 20 : 14); ctx.stroke();
    if (major) {
      const label = dirs.find(([dd]) => dd === deg);
      ctx.fillStyle = '#bfe3f2';
      if (label) ctx.fillText(label[1], x, 38);
    }
  }
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath(); ctx.moveTo(cx - 6, 0); ctx.lineTo(cx + 6, 0); ctx.lineTo(cx, 9); ctx.fill();
  drawSegText(ctx, String(Math.round(hdg)).padStart(3, '0'), cx, 45, 30, '#3dffd9');
  ctx.fillStyle = '#bfe3f2';
  ctx.font = '700 10px "Avenir Next","Segoe UI",system-ui,sans-serif';
  ctx.fillText('HDG °', cx, 92);
}

// ---- Radar scope -------------------------------------------------------------
// Heading-up phosphor scope in the same segmented-glow language as the arc
// gauges: dashed range rings, a rotating sweep, and blips that stay lit
// briefly after the sweep passes them. Targets are world points tagged with a
// kind: 'next' (gold), 'ring' (cyan), 'objective' (white) or 'terrain' (amber).
const RADAR_RANGE = 1200; // metres shown at the bezel

function drawRadar(canvas, flight, targets) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  const cx = w / 2, cy = h / 2, R = w / 2 - 5;
  ctx.clearRect(0, 0, w, h);
  const bg = ctx.createRadialGradient(cx, cy, 4, cx, cy, R);
  bg.addColorStop(0, 'rgba(9,44,36,0.92)');
  bg.addColorStop(1, 'rgba(3,16,15,0.94)');
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
  // Segmented range rings + cross, like the segmented bars and gauge ticks.
  ctx.save();
  ctx.strokeStyle = 'rgba(61,255,190,0.45)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([7, 5]);
  for (const f of [1 / 3, 2 / 3]) {
    ctx.beginPath(); ctx.arc(cx, cy, R * f, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R); ctx.stroke();
  ctx.setLineDash([]);
  // Bezel with cardinal ticks.
  ctx.strokeStyle = 'rgba(61,255,217,0.85)';
  ctx.lineWidth = 2.2;
  ctx.shadowColor = '#3dffd9'; ctx.shadowBlur = 5;
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
  ctx.shadowBlur = 0;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const major = i % 3 === 0;
    ctx.strokeStyle = major ? '#3dffd9' : 'rgba(61,255,217,0.5)';
    ctx.lineWidth = major ? 2.2 : 1.3;
    ctx.beginPath();
    ctx.moveTo(cx + Math.sin(a) * (R - (major ? 8 : 5)), cy - Math.cos(a) * (R - (major ? 8 : 5)));
    ctx.lineTo(cx + Math.sin(a) * R, cy - Math.cos(a) * R);
    ctx.stroke();
  }
  // Sweep: a bright leading edge with a fading phosphor wedge behind it.
  const sweep = (flight.elapsed * 1.5) % (Math.PI * 2);
  for (let i = 12; i >= 1; i--) {
    const a0 = sweep - i * 0.055, a1 = sweep - (i - 1) * 0.055;
    ctx.fillStyle = `rgba(57,231,140,${0.028 * (13 - i)})`;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, R - 2, a0 - Math.PI / 2, a1 - Math.PI / 2);
    ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(160,255,205,0.95)';
  ctx.lineWidth = 2;
  ctx.shadowColor = '#39e75f'; ctx.shadowBlur = 7;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.sin(sweep) * (R - 2), cy - Math.cos(sweep) * (R - 2));
  ctx.stroke();
  ctx.shadowBlur = 0;
  // Blips, positioned relative to the aircraft heading (scope is heading-up).
  const fx = -Math.sin(flight.heading), fz = -Math.cos(flight.heading);
  const rx = Math.cos(flight.heading), rz = -Math.sin(flight.heading);
  for (const t of targets || []) {
    const dx = t.x - flight.x, dz = t.z - flight.z;
    const fwd = dx * fx + dz * fz, right = dx * rx + dz * rz;
    const dist = Math.hypot(fwd, right);
    const bearing = Math.atan2(right, fwd);
    const dPx = Math.min(dist, RADAR_RANGE) / RADAR_RANGE * (R - 6);
    const bx = cx + Math.sin(bearing) * dPx, by = cy - Math.cos(bearing) * dPx;
    // Phosphor persistence: brightest just after the sweep crosses the blip.
    let delta = (sweep - bearing) % (Math.PI * 2);
    if (delta < 0) delta += Math.PI * 2;
    const persistence = Math.max(0.32, 1 - (delta / (Math.PI * 2)) * 0.75);
    const edge = dist > RADAR_RANGE ? 0.55 : 1;
    ctx.save();
    ctx.globalAlpha = persistence * edge;
    if (t.kind === 'next') {
      ctx.fillStyle = '#ffcf3f'; ctx.shadowColor = '#ffcf3f'; ctx.shadowBlur = 9;
      ctx.beginPath(); ctx.arc(bx, by, 4.4, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#ffcf3f'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(bx, by, 7.6, 0, Math.PI * 2); ctx.stroke();
    } else if (t.kind === 'objective') {
      ctx.fillStyle = '#eafcff'; ctx.shadowColor = '#eafcff'; ctx.shadowBlur = 7;
      ctx.beginPath();
      ctx.moveTo(bx, by - 5); ctx.lineTo(bx + 4.4, by); ctx.lineTo(bx, by + 5); ctx.lineTo(bx - 4.4, by);
      ctx.closePath(); ctx.fill();
    } else if (t.kind === 'terrain') {
      ctx.fillStyle = '#ffb02e'; ctx.shadowColor = '#ffb02e'; ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.moveTo(bx, by - 4.6); ctx.lineTo(bx + 4.2, by + 3.4); ctx.lineTo(bx - 4.2, by + 3.4);
      ctx.closePath(); ctx.fill();
    } else {
      ctx.fillStyle = '#2ee6c8'; ctx.shadowColor = '#2ee6c8'; ctx.shadowBlur = 7;
      ctx.beginPath(); ctx.arc(bx, by, 3.1, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  // Ownship marker at the centre, nose up.
  ctx.fillStyle = '#e8fbff';
  ctx.shadowColor = '#e8fbff'; ctx.shadowBlur = 5;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 6.5); ctx.lineTo(cx + 4.6, cy + 5); ctx.lineTo(cx, cy + 2.4); ctx.lineTo(cx - 4.6, cy + 5);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

// ---- Stores panel --------------------------------------------------------------
// A military stores readout for a patrol-rally fit: training rounds, flares,
// smoke markers and pylons. Nothing here fires — it is a cockpit readout — but
// the selected station cycles like a real stores page sequencing its checks.
const STORE_CYCLE_SECONDS = 2.4;

function updateStores(hud, flight) {
  const rows = hud.el.storeRows;
  if (!rows || !rows.length) return;
  const sel = Math.floor(flight.elapsed / STORE_CYCLE_SECONDS) % rows.length;
  if (sel !== hud.storesSel) {
    hud.storesSel = sel;
    rows.forEach((row, i) => row.classList.toggle('sel', i === sel));
  }
  hud.el['hud-stores-status-text'].textContent = flight.crashed
    ? 'STATUS · —'
    : 'STATUS · SAFE — TRAINING';
}

export function updateHud(hud, flight, groundY, mission, objective, targets) {
  const el = hud.el;
  const spd = Math.round(speedKnots(flight));
  const alt = Math.round(altitudeFeet(flight, groundY));
  const hdg = Math.round(headingDegrees(flight));
  drawArcGauge(el.gaugeSpd, spd, 160, 'SPD', 'KNOTS', String(spd), '#3dff9e');
  drawArcGauge(el.gaugeAlt, alt, 1200, `ALT · V/S ${Math.round(flight.verticalSpeed * 196.85)} FPM`, 'FEET', String(alt), '#39c6ff');
  drawCompass(el.compass, hdg);
  el['hud-mission-chip'].textContent = mission ? mission.def.title.toUpperCase() : 'FREE FLIGHT';
  el['hud-timer'].textContent = mission && mission.started ? formatMissionTime(mission.elapsed) : '00:00';
  el['hud-rings'].textContent = mission && mission.def.needsRings ? `${String(mission.ringsPassed + 1).padStart(2, '0')}/${mission.ringsTotal}` : '—';
  el['hud-fuel-fill'].style.width = `${Math.round(flight.fuel * 100)}%`;
  el['hud-fuel-fill'].style.color = flight.fuel < 0.2 ? '#ff4444' : flight.fuel < 0.4 ? '#ffb02e' : '#39e75f';
  el['hud-fuel-text'].textContent = `${Math.round(flight.fuel * 100)}%`;
  el['hud-fuel-text'].style.color = flight.fuel < 0.2 ? '#ff5147' : '';
  el['hud-hull-fill'].style.width = `${Math.round((1 - flight.damage) * 100)}%`;
  el['hud-thr-fill'].style.width = `${Math.round(flight.throttle * 100)}%`;
  el['hud-gear'].textContent = flight.gearDown ? 'DOWN' : 'UP';
  el['hud-gear'].style.color = flight.gearDown ? '#3dff9e' : '#ffb02e';
  el['hud-flaps'].textContent = String(Math.round(flight.flaps * 20));
  el['badge-cargo'].style.display = mission && mission.def.id === 'leg3' ? '' : 'none';
  el['hud-cargo'].textContent = 'MED';
  el['hud-warn'].textContent = flight.crashed ? 'CRASHED' : flight.stalling ? 'STALL' : flight.fuel <= 0.01 ? 'FUEL EMPTY' : flight.fuel < 0.18 ? 'LOW FUEL' : '';
  drawAttitude(el.attitude, flight);
  drawRadar(el.radar, flight, targets);
  updateStores(hud, flight);
  updateObjectiveMarker(el, flight, objective);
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
  const skyGrad = ctx.createLinearGradient(0, -90, 0, 0);
  skyGrad.addColorStop(0, '#2f9be8'); skyGrad.addColorStop(1, '#7fd0ff');
  ctx.fillStyle = skyGrad; ctx.fillRect(-90, -90 + pitchPx, 180, 90);
  ctx.fillStyle = '#9a6a34'; ctx.fillRect(-90, pitchPx, 180, 90);
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-90, pitchPx); ctx.lineTo(90, pitchPx); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  for (const off of [-30, 30]) { ctx.beginPath(); ctx.moveTo(-22, pitchPx + off * 0.6); ctx.lineTo(22, pitchPx + off * 0.6); ctx.stroke(); }
  ctx.restore();
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 4;
  ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = 6;
  ctx.beginPath(); ctx.moveTo(-34, 0); ctx.lineTo(-10, 0); ctx.lineTo(0, 8); ctx.lineTo(10, 0); ctx.lineTo(34, 0); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = 'rgba(61,255,217,0.85)'; ctx.lineWidth = 3;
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
  box.style.top = objective.y > flight.y + 30 ? '23.5%' : objective.y < flight.y - 30 ? '36%' : '28%';
  el['hud-objective-arrow'].style.transform = `rotate(${rel * 57.3}deg)`;
  el['hud-objective-dist'].textContent = dist > 950 ? `${(dist / 1000).toFixed(1)} km` : `${Math.round(dist)} m`;
}
