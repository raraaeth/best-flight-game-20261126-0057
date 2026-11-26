// Glowing target rings for GatotKaca Air Rally: a slalom course down the river
// valley and around the volcano. Only the next ring burns bright; flying
// through its centre scores, and the HUD counter tells the story at a glance.

import * as THREE from 'three';
import { riverCentreX, terrainHeightAt } from './terrain.js';

export const RING_COUNT = 15;

export function buildRingCourse() {
  // Every ring floats at least 26 m above the terrain beneath it, so the whole
  // course is genuinely flyable end to end.
  const points = [];
  for (let i = 0; i < 9; i++) {
    const z = 420 - i * 210;
    const x = riverCentreX(z) + (i % 2 === 0 ? 26 : -26);
    points.push({ x, y: Math.max(74 + (i % 3) * 22, terrainHeightAt(x, z) + 27), z });
  }
  const volcanoLeg = [
    { x: -260, y: 150, z: -760 },
    { x: -520, y: 235, z: -1020 },
    { x: -820, y: 190, z: -760 },
    { x: -700, y: 130, z: -380 },
    { x: -300, y: 105, z: -120 },
    { x: 60, y: 88, z: 190 },
  ];
  for (const p of volcanoLeg) points.push({ x: p.x, y: Math.max(p.y, terrainHeightAt(p.x, p.z) + 30), z: p.z });
  return points;
}

export function createRings(scene, course) {
  const group = new THREE.Group();
  const rings = course.map((p, i) => {
    const isNext = i === 0;
    const mat = new THREE.MeshBasicMaterial({ color: isNext ? 0xffcf3f : 0x2ee6c8, transparent: true, opacity: isNext ? 1 : 0.55, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(17, 1.7, 8, 28), mat);
    mesh.position.set(p.x, p.y, p.z);
    // Face each ring toward the previous point so the course reads as a path.
    const prev = course[Math.max(0, i - 1)];
    mesh.lookAt(prev.x, prev.y, prev.z);
    if (i === 0) mesh.lookAt(p.x, p.y + 40, p.z + 300);
    const inner = new THREE.Mesh(new THREE.CircleGeometry(15.4, 28), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false }));
    inner.position.copy(mesh.position);
    inner.quaternion.copy(mesh.quaternion);
    // Soft bloom halo, lit only on the next ring so the target glows.
    const halo = new THREE.Mesh(new THREE.TorusGeometry(17, 4.2, 8, 28), new THREE.MeshBasicMaterial({ color: 0xffcf3f, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
    halo.position.copy(mesh.position);
    halo.quaternion.copy(mesh.quaternion);
    group.add(mesh, inner, halo);
    return { point: p, mesh, inner, halo, passed: false };
  });
  scene.add(group);
  return { group, rings, nextIndex: 0, passedCount: 0 };
}

export function updateRings(ringState, planePos, elapsed) {
  let justPassed = false;
  for (let i = 0; i < ringState.rings.length; i++) {
    const ring = ringState.rings[i];
    if (ring.passed) { ring.mesh.visible = false; ring.inner.visible = false; ring.halo.visible = false; continue; }
    const isNext = i === ringState.nextIndex;
    ring.mesh.material.color.setHex(isNext ? 0xffcf3f : 0x2ee6c8);
    ring.mesh.material.opacity = isNext ? 0.92 + Math.sin(elapsed * 5) * 0.08 : 0.5;
    ring.halo.visible = isNext;
    if (isNext) ring.halo.material.opacity = 0.13 + Math.sin(elapsed * 5) * 0.04;
    const scale = isNext ? 1 + Math.sin(elapsed * 3) * 0.03 : 1;
    ring.mesh.scale.setScalar(scale);
  }
  const next = ringState.rings[ringState.nextIndex];
  if (next) {
    const d = Math.hypot(planePos.x - next.point.x, planePos.y - next.point.y, planePos.z - next.point.z);
    if (d < 19) {
      next.passed = true;
      ringState.passedCount++;
      ringState.nextIndex++;
      justPassed = true;
    }
  }
  return justPassed;
}

export function nextRingPoint(ringState) {
  const next = ringState.rings[ringState.nextIndex];
  return next ? next.point : null;
}
