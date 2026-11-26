// The GatotKaca Air Rally hero aircraft: an original low-poly prop plane.
// White fuselage with a deep red-orange cheatline, matching tail, dark accents
// and contrasting wing tips — the same livery from every angle, built from
// shaped geometry so its silhouette reads large in the chase view.

import * as THREE from 'three';

export function buildAircraft() {
  const group = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xf7f3ea, flatShading: true, roughness: 0.55 });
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
    new THREE.CircleGeometry(2.35, 24),
    new THREE.MeshBasicMaterial({ color: 0xdfe8ec, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }),
  );
  blurDisc.position.z = -5.88;
  group.add(blurDisc);

  // Tinted-glass canopy over the cabin.
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(1.06, 10, 8), glass);
  canopy.scale.set(0.92, 0.72, 1.7);
  canopy.position.set(0, 1.02, -0.7);
  group.add(canopy);
  const canopyFrame = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.5, 2.6), dark);
  canopyFrame.position.set(0, 1.32, -0.7);
  group.add(canopyFrame);

  // Main wing with slight dihedral, red tips and nav lights.
  const wingGroup = new THREE.Group();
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
    const nav = new THREE.Mesh(
      new THREE.SphereGeometry(0.17, 6, 5),
      new THREE.MeshBasicMaterial({ color: side < 0 ? 0xff2a1a : 0x2aff5a }),
    );
    nav.position.set(side * 7.45, 0.62, -0.5);
    wingGroup.add(nav);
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
  if (plane.userData.blurDisc) plane.userData.blurDisc.material.opacity = 0.05 + state.throttle * 0.14;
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
