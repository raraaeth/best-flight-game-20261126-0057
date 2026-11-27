// The GatotKaca Air Rally hero aircraft: an original low-poly prop plane.
// White fuselage with a deep red-orange cheatline, matching tail, dark accents
// and contrasting wing tips — the same livery from every angle, built from
// shaped geometry so its silhouette reads large in the chase view.

import * as THREE from 'three';

// Procedural canvas textures keep the detail cheap: one panel-and-rivet skin
// for the white paint, small decal sheets for the squadron markings, and
// radial-gradient sprites for every glow (nav lights, exhaust, tail strobe).
function makePanelTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#f7f3ea';
  g.fillRect(0, 0, 512, 512);
  // Faint tonal patches so the paint is not perfectly flat.
  g.fillStyle = 'rgba(120,110,90,0.05)';
  g.fillRect(0, 0, 512, 128);
  g.fillRect(0, 300, 512, 90);
  // Panel lines: on the lathe fuselage the canvas x runs around the body and
  // y along it, so these read as longitudinal seams and circumferential joints;
  // on the wing boxes they read as a plain panel grid.
  g.strokeStyle = 'rgba(35,39,46,0.34)';
  g.lineWidth = 2;
  const vLines = [70, 180, 305, 425];
  const hLines = [95, 215, 345, 450];
  for (const x of vLines) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); }
  for (const y of hLines) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); }
  // Rivet rows dotted along both sides of every panel line.
  g.fillStyle = 'rgba(35,39,46,0.55)';
  for (const x of vLines) {
    for (let y = 8; y < 512; y += 17) {
      g.beginPath(); g.arc(x - 6, y, 1.7, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(x + 6, y, 1.7, 0, Math.PI * 2); g.fill();
    }
  }
  for (const y of hLines) {
    for (let x = 8; x < 512; x += 17) {
      g.beginPath(); g.arc(x, y - 6, 1.7, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(x, y + 6, 1.7, 0, Math.PI * 2); g.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function makeDecalTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Red-white roundel in the squadron's colours.
function drawRoundel(g, w, h) {
  const cx = w / 2, cy = h / 2, r = Math.min(w, h) / 2 - 4;
  g.fillStyle = '#c93a1e';
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#f7f3ea';
  g.beginPath(); g.arc(cx, cy, r * 0.64, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#c93a1e';
  g.beginPath(); g.arc(cx, cy, r * 0.32, 0, Math.PI * 2); g.fill();
}

// Fin sheet: Indonesian red-over-white fin flash, tail code and squadron name.
function drawFinDecal(g, w, h) {
  g.fillStyle = '#c93a1e';
  g.fillRect(28, 18, 200, 26);
  g.fillStyle = '#f7f3ea';
  g.fillRect(28, 44, 200, 26);
  g.strokeStyle = 'rgba(35,39,46,0.6)';
  g.lineWidth = 3;
  g.strokeRect(28, 18, 200, 52);
  g.fillStyle = '#23272e';
  g.font = '800 74px "Avenir Next","Segoe UI",system-ui,sans-serif';
  g.textAlign = 'center';
  g.fillText('GK-01', w / 2, 152);
  g.fillStyle = '#c93a1e';
  g.font = '800 30px "Avenir Next","Segoe UI",system-ui,sans-serif';
  g.fillText('GATOTKACA', w / 2, 196);
  g.fillStyle = '#23272e';
  g.font = '700 22px "Avenir Next","Segoe UI",system-ui,sans-serif';
  g.fillText('AIR RALLY SQN', w / 2, 228);
}

// Nose art: the squadron name in red italic along the forward fuselage.
function drawNoseArt(g, w, h) {
  g.fillStyle = '#c93a1e';
  g.font = 'italic 800 62px "Avenir Next","Segoe UI",system-ui,sans-serif';
  g.textAlign = 'center';
  g.fillText('GatotKaca', w / 2, 66);
  g.fillStyle = '#23272e';
  g.font = '700 24px "Avenir Next","Segoe UI",system-ui,sans-serif';
  g.fillText('· AIR RALLY ·', w / 2, 102);
}

// Soft radial glow sprite texture in one colour.
function makeGlowTexture(rgb) {
  return makeDecalTexture(128, 128, (g) => {
    const grad = g.createRadialGradient(64, 64, 2, 64, 64, 62);
    grad.addColorStop(0, `rgba(${rgb},0.95)`);
    grad.addColorStop(0.35, `rgba(${rgb},0.42)`);
    grad.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  });
}

function glowSprite(rgb, scale) {
  const mat = new THREE.SpriteMaterial({ map: makeGlowTexture(rgb), transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.setScalar(scale);
  return sprite;
}

// Prop blur: a radial-gradient disc — near-clear at the hub, a faint blade
// smear mid-disc and a brighter tip arc — instead of one flat dark circle.
function makePropDiscTexture() {
  return makeDecalTexture(256, 256, (g) => {
    g.translate(128, 128);
    const grad = g.createRadialGradient(0, 0, 6, 0, 0, 128);
    grad.addColorStop(0, 'rgba(46,36,28,0)');
    grad.addColorStop(0.14, 'rgba(46,36,28,0.10)');
    grad.addColorStop(0.55, 'rgba(46,36,28,0.16)');
    grad.addColorStop(0.85, 'rgba(52,40,30,0.20)');
    grad.addColorStop(0.955, 'rgba(216,204,186,0.5)');
    grad.addColorStop(1, 'rgba(216,204,186,0)');
    g.fillStyle = grad;
    g.beginPath(); g.arc(0, 0, 128, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(30,24,20,0.13)';
    g.lineWidth = 30;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      g.beginPath(); g.arc(0, 0, 76, a, a + 0.85); g.stroke();
    }
  });
}

export function buildAircraft() {
  const group = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xffffff, map: makePanelTexture(), flatShading: true, roughness: 0.55 });
  const red = new THREE.MeshStandardMaterial({ color: 0xc93a1e, flatShading: true, roughness: 0.5 });
  const orange = new THREE.MeshStandardMaterial({ color: 0xe86a1d, flatShading: true, roughness: 0.5 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x23272e, flatShading: true, roughness: 0.7 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x1d4e5e, roughness: 0.15, metalness: 0.55 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x9aa2ab, flatShading: true, roughness: 0.4, metalness: 0.5 });

  // Rounded fuselage from a lathe profile: tapered nose, full cabin, tail cone.
  const profile = [];
  const stations = [
    [0.02, -5.4], [0.55, -5.1], [0.95, -4.4], [1.2, -3.2], [1.32, -1.6],
    [1.38, 0.2], [1.3, 1.8], [1.05, 3.4], [0.72, 5.0], [0.4, 6.4], [0.14, 7.4],
  ];
  for (const [r, y] of stations) profile.push(new THREE.Vector2(r, y));
  const fuselage = new THREE.Mesh(new THREE.LatheGeometry(profile, 12), white);
  fuselage.rotation.x = Math.PI / 2; // lathe axis becomes the fuselage axis (nose toward -Z)
  fuselage.castShadow = true;
  group.add(fuselage);

  // Cheatline: a deep red stripe band wrapped along both sides of the fuselage.
  for (const side of [-1, 1]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.52, 8.6), red);
    stripe.position.set(side * 1.24, 0.08, -0.4);
    stripe.rotation.y = side * 0.045;
    group.add(stripe);
    const stripeTail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.4, 3.2), orange);
    stripeTail.position.set(side * 0.78, 0.16, 4.6);
    stripeTail.rotation.y = side * 0.1;
    group.add(stripeTail);
  }
  // Panel suggestion: thin dark seams across the fuselage.
  for (const z of [-3.4, -0.6, 2.2]) {
    const seam = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.035, 5, 18), dark);
    seam.position.z = z;
    seam.scale.set(1, 1, 0.4);
    group.add(seam);
  }

  // Engine cowling and spinner.
  const cowl = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.18, 1.1, 12).rotateX(Math.PI / 2), red);
  cowl.position.z = -5.2;
  group.add(cowl);
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.1, 10).rotateX(-Math.PI / 2), orange);
  spinner.position.z = -6.2;
  group.add(spinner);

  // Spinning propeller plus a translucent blur disc for speed shots.
  const prop = new THREE.Group();
  const bladeMat = dark;
  for (const a of [0, Math.PI / 2]) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.34, 4.6, 0.08), bladeMat);
    blade.rotation.z = a;
    prop.add(blade);
  }
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), metal);
  prop.add(hub);
  prop.position.z = -5.85;
  group.add(prop);
  const blurDisc = new THREE.Mesh(
    new THREE.CircleGeometry(2.35, 32),
    new THREE.MeshBasicMaterial({ map: makePropDiscTexture(), transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
  );
  blurDisc.position.z = -5.88;
  group.add(blurDisc);

  // Exhaust stubs low on both sides of the cowling, each with a soft orange
  // glow at its tip that the visual update drives with the throttle.
  const exhaustGlows = [];
  for (const side of [-1, 1]) {
    const stub = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.75, 7).rotateX(0.65), dark);
    stub.position.set(side * 0.92, -0.52, -4.72);
    group.add(stub);
    const glow = glowSprite('255,122,26', 0.95);
    glow.position.set(side * 0.98, -0.62, -4.44);
    group.add(glow);
    exhaustGlows.push(glow.material);
  }

  // Tinted-glass canopy over the cabin.
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(1.06, 10, 8), glass);
  canopy.scale.set(0.92, 0.72, 1.7);
  canopy.position.set(0, 1.02, -0.7);
  group.add(canopy);
  const canopyFrame = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.5, 2.6), dark);
  canopyFrame.position.set(0, 1.32, -0.7);
  group.add(canopyFrame);
  // Canopy framing: side rails plus front and rear hoops over the glass, and
  // a translucent glare streak where the sun catches the front-top pane.
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 2.9), dark);
    rail.position.set(side * 0.84, 1.3, -0.7);
    group.add(rail);
  }
  for (const [hz, hr] of [[-1.82, 0.99], [0.42, 0.9]]) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(hr, 0.05, 6, 16, Math.PI), dark);
    hoop.scale.set(0.95, 0.76, 1);
    hoop.position.set(0, 1.04, hz);
    group.add(hoop);
  }
  const glare = new THREE.Mesh(
    new THREE.PlaneGeometry(0.62, 1.15),
    new THREE.MeshBasicMaterial({ color: 0xdff6ff, transparent: true, opacity: 0.26, depthWrite: false, side: THREE.DoubleSide }),
  );
  glare.position.set(0.3, 1.66, -1.28);
  glare.rotation.set(-0.85, 0.15, 0.45);
  group.add(glare);

  // Nose art on both sides of the forward fuselage.
  const noseTex = makeDecalTexture(512, 128, drawNoseArt);
  for (const side of [-1, 1]) {
    const art = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 0.52),
      new THREE.MeshBasicMaterial({ map: noseTex, transparent: true, depthWrite: false }),
    );
    art.position.set(side * 1.19, 0.32, -3.35);
    art.rotation.y = side * Math.PI / 2;
    group.add(art);
  }

  // Antenna mast behind the canopy with a wire running back to the fin top,
  // and a pitot tube under the port wing's leading edge.
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.85, 6), dark);
  mast.position.set(0, 1.62, 1.35);
  group.add(mast);
  const wire = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 2.02, 1.35), new THREE.Vector3(0, 2.72, 6.25)]),
    new THREE.LineBasicMaterial({ color: 0x23272e, transparent: true, opacity: 0.75 }),
  );
  group.add(wire);
  const pitot = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.15, 6).rotateX(Math.PI / 2), metal);
  pitot.position.set(-3.1, 0.26, -1.92);
  group.add(pitot);

  // Main wing with slight dihedral, red tips, squadron roundels on top and
  // nav lights (port red, starboard green) with glow sprites so they read
  // from the chase camera and in the staged screenshots.
  const wingGroup = new THREE.Group();
  const roundelTex = makeDecalTexture(256, 256, drawRoundel);
  const navGlows = [];
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.22, 1.9), white);
    wing.position.set(side * 3.6, 0.42, -0.5);
    wing.rotation.z = side * 0.07; // dihedral
    wing.castShadow = true;
    wingGroup.add(wing);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.26, 1.94), red);
    tip.position.set(side * 6.85, 0.42 + Math.sin(0.07) * 3.2 * side * side, -0.5);
    tip.rotation.z = side * 0.07;
    wingGroup.add(tip);
    const roundel = new THREE.Mesh(
      new THREE.CircleGeometry(0.78, 24),
      new THREE.MeshBasicMaterial({ map: roundelTex, transparent: true, depthWrite: false }),
    );
    roundel.rotation.x = -Math.PI / 2;
    // Child of the wing itself, so it sits flush on the top skin and follows
    // the dihedral exactly instead of floating or clipping at its edges.
    roundel.position.set(side * 0.95, 0.125, 0);
    wing.add(roundel);
    const nav = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 8, 6),
      new THREE.MeshBasicMaterial({ color: side < 0 ? 0xff2a1a : 0x2aff5a }),
    );
    nav.position.set(side * 7.45, 0.62, -0.5);
    wingGroup.add(nav);
    const navGlow = glowSprite(side < 0 ? '255,42,26' : '42,255,90', 1.25);
    navGlow.position.copy(nav.position);
    wingGroup.add(navGlow);
    navGlows.push(navGlow.material);
    const aileron = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.55), dark);
    aileron.position.set(side * 4.4, 0.44, 0.62);
    aileron.rotation.z = side * 0.07;
    wingGroup.add(aileron);
  }
  group.add(wingGroup);

  // Tail: horizontal stabilizer and a tall red vertical fin with orange rudder.
  const stab = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.18, 1.25), white);
  stab.position.set(0, 0.42, 6.35);
  group.add(stab);
  for (const side of [-1, 1]) {
    const stabTip = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.2, 1.28), red);
    stabTip.position.set(side * 2.45, 0.42, 6.35);
    group.add(stabTip);
  }
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.5, 1.7), red);
  fin.position.set(0, 1.55, 6.3);
  group.add(fin);
  const rudder = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.1, 0.8), orange);
  rudder.position.set(0, 1.45, 7.25);
  group.add(rudder);
  // Fin flash, tail code and squadron name on both sides of the fin.
  const finTex = makeDecalTexture(256, 256, drawFinDecal);
  for (const side of [-1, 1]) {
    const decal = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 1.5),
      new THREE.MeshBasicMaterial({ map: finTex, transparent: true, depthWrite: false }),
    );
    decal.position.set(side * 0.115, 1.62, 6.32);
    decal.rotation.y = side * Math.PI / 2;
    group.add(decal);
  }
  // White tail light on the rudder's trailing edge, with a strobing glow.
  const tailLight = new THREE.Mesh(
    new THREE.SphereGeometry(0.15, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
  );
  tailLight.position.set(0, 1.5, 7.68);
  group.add(tailLight);
  const tailGlow = glowSprite('255,255,255', 0.85);
  tailGlow.position.copy(tailLight.position);
  group.add(tailGlow);

  // Landing gear: nose wheel plus two mains, retracts as one group.
  const gear = new THREE.Group();
  const legGeo = new THREE.CylinderGeometry(0.09, 0.09, 1.25, 6);
  const wheelGeo = new THREE.CylinderGeometry(0.52, 0.52, 0.34, 10).rotateZ(Math.PI / 2);
  for (const [lx, lz, s] of [[0, -3.9, 0.8], [-1.55, 0.1, 1], [1.55, 0.1, 1]]) {
    const leg = new THREE.Mesh(legGeo, metal);
    leg.position.set(lx, -1.05, lz);
    gear.add(leg);
    const wheel = new THREE.Mesh(wheelGeo, dark);
    wheel.scale.setScalar(s);
    wheel.position.set(lx, -1.68, lz);
    gear.add(wheel);
  }
  group.add(gear);

  // Soft blob shadow that follows the plane over the ground.
  const blob = new THREE.Mesh(
    new THREE.CircleGeometry(5.6, 18).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x06222a, transparent: true, opacity: 0.3, depthWrite: false }),
  );
  blob.name = 'blobShadow';
  group.add(blob);

  group.userData.prop = prop;
  group.userData.blurDisc = blurDisc;
  group.userData.gear = gear;
  group.userData.blob = blob;
  group.userData.exhaustGlows = exhaustGlows;
  group.userData.navGlows = navGlows;
  group.userData.tailGlow = tailGlow.material;
  group.userData.pulse = 0;
  return group;
}

export function updateAircraftVisual(plane, state, dt, groundY) {
  plane.position.set(state.x, state.y, state.z);
  plane.rotation.set(0, 0, 0);
  plane.rotateY(state.heading); // model nose (-Z) then matches the physics forward vector
  plane.rotateX(state.pitch * 0.9);
  plane.rotateZ(-state.roll);
  const prop = plane.userData.prop;
  if (prop) prop.rotation.z += dt * (4 + state.throttle * 55);
  // The gradient texture carries the disc's falloff; opacity scales it with
  // engine speed so the disc fades in as the prop spins up.
  if (plane.userData.blurDisc) plane.userData.blurDisc.material.opacity = 0.3 + state.throttle * 0.7;
  // Exhaust glow breathes with the throttle; nav glows pulse gently and the
  // tail light strobes on a slow double-beat.
  plane.userData.pulse = (plane.userData.pulse || 0) + dt;
  const pulse = plane.userData.pulse;
  if (plane.userData.exhaustGlows) {
    const glow = 0.18 + state.throttle * 0.62;
    for (const m of plane.userData.exhaustGlows) m.opacity = glow;
  }
  if (plane.userData.navGlows) {
    const glow = 0.68 + 0.26 * Math.sin(pulse * 4);
    for (const m of plane.userData.navGlows) m.opacity = glow;
  }
  if (plane.userData.tailGlow) {
    const cycle = pulse % 1.3;
    plane.userData.tailGlow.opacity = cycle < 0.07 || (cycle > 0.22 && cycle < 0.29) ? 0.95 : 0.1;
  }
  if (plane.userData.gear) plane.userData.gear.visible = state.gearDown;
  const blob = plane.userData.blob;
  if (blob) {
    const h = Math.max(0, state.y - groundY);
    // The blob is a child of the plane, so offset it down to ground level.
    blob.position.set(0, -h + 0.3, 0);
    const fade = Math.max(0, 1 - h / 130);
    blob.material.opacity = 0.3 * fade;
    const s = 1 + h * 0.004;
    blob.scale.set(s, 1, s);
  }
}
