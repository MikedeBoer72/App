// The character you see in third person. Five original looks, built from
// simple shapes and animated with a walk cycle.

import * as THREE from 'three';

export type SkinId = 'gardener' | 'captain' | 'monk' | 'knight' | 'king';

export const SKINS: { id: SkinId; name: string; blurb: string; colors: string[] }[] = [
  { id: 'gardener', name: 'The Gardener', blurb: 'Hoodie, cap, ready for a quiet walk.', colors: ['#5f6f4a', '#33415c', '#d8b48c'] },
  { id: 'captain', name: 'Storm Captain', blurb: 'Long coat, tricorn, feather. Owns every sea.', colors: ['#1f2b4d', '#c99a3a', '#b3261e'] },
  { id: 'monk', name: 'Thunder Monk', blurb: 'Spiked hair, headband, crackling aura.', colors: ['#16191f', '#c1272d', '#59d5ff'] },
  { id: 'knight', name: 'Shadow Knight', blurb: 'Black armour and a sword taller than him.', colors: ['#25262b', '#7d4cff', '#6b6e78'] },
  { id: 'king', name: 'Gym King', blurb: 'Shoulders wider than the doorway. Jawline of stone.', colors: ['#f2f2f2', '#c9a13a', '#c68f62'] },
];

const mat = (color: string, o: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...o });

function mesh(geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) {
  const me = new THREE.Mesh(geo, m);
  me.position.set(x, y, z);
  me.castShadow = true;
  return me;
}

/** A limb hanging from a pivot: rotate the pivot to swing it. */
function limb(len: number, r: number, m: THREE.Material, r2 = r) {
  const pivot = new THREE.Group();
  const geo = new THREE.CapsuleGeometry(1, 1, 4, 10);
  const upper = mesh(geo, m, 0, -len * 0.25, 0);
  upper.scale.set(r, len * 0.25, r);
  const lower = mesh(geo, m, 0, -len * 0.72, 0);
  lower.scale.set(r2, len * 0.25, r2);
  pivot.add(upper, lower);
  return { pivot, upper, lower };
}

export interface Avatar {
  group: THREE.Group;
  /** phase: walk-cycle angle; amount: 0 standing … 1 walking */
  update: (t: number, phase: number, amount: number) => void;
}

export function buildAvatar(id: SkinId): Avatar {
  const g = new THREE.Group();
  const body = new THREE.Group(); // bobs while walking
  g.add(body);

  const skinTone = mat(id === 'king' ? '#c68f62' : '#d8a886', { roughness: 0.6 });
  let shirt = mat('#5f6f4a');
  let pants = mat('#33415c');
  let shoes = mat('#2a2622');
  let shoulderW = 0.2;
  let chest = 0.15;
  const extras: ((t: number) => void)[] = [];

  switch (id) {
    case 'captain':
      shirt = mat('#1f2b4d');
      pants = mat('#2b2420');
      shoes = mat('#141210', { roughness: 0.4 });
      break;
    case 'monk':
      shirt = mat('#16191f');
      pants = mat('#16191f');
      shoes = mat('#3a2b20');
      shoulderW = 0.22;
      break;
    case 'knight':
      shirt = mat('#25262b', { metalness: 0.7, roughness: 0.35 });
      pants = shirt;
      shoes = shirt;
      shoulderW = 0.23;
      chest = 0.17;
      break;
    case 'king':
      shirt = mat('#f2f2f2');
      pants = mat('#2d2f36');
      shoes = mat('#e8e8e8');
      shoulderW = 0.31;
      chest = 0.19;
      break;
  }

  // --- legs ---
  const legL = limb(0.86, 0.075, pants, 0.065);
  const legR = limb(0.86, 0.075, pants, 0.065);
  legL.pivot.position.set(-0.1, 0.9, 0);
  legR.pivot.position.set(0.1, 0.9, 0);
  for (const l of [legL, legR]) {
    const shoe = mesh(new THREE.BoxGeometry(0.11, 0.07, 0.24), shoes, 0, -0.85, 0.04);
    l.pivot.add(shoe);
    body.add(l.pivot);
  }

  // --- torso (V-taper) ---
  const torsoGeo = new THREE.CylinderGeometry(1, 0.78, 1, 10);
  const torso = mesh(torsoGeo, shirt, 0, 1.2, 0);
  torso.scale.set(shoulderW + 0.02, 0.56, chest);
  const hips = mesh(new THREE.CylinderGeometry(1, 1, 1, 10), pants, 0, 0.93, 0);
  hips.scale.set(0.18, 0.12, 0.12);
  body.add(torso, hips);

  // --- arms ---
  const armR = id === 'king' ? 0.085 : 0.06;
  const armL = limb(0.66, armR, id === 'king' || id === 'monk' ? skinTone : shirt, armR * 0.85);
  const armRt = limb(0.66, armR, id === 'king' || id === 'monk' ? skinTone : shirt, armR * 0.85);
  armL.pivot.position.set(-(shoulderW + 0.07), 1.45, 0);
  armRt.pivot.position.set(shoulderW + 0.07, 1.45, 0);
  for (const a of [armL, armRt]) {
    a.pivot.add(mesh(new THREE.SphereGeometry(armR * 0.95, 10, 8), skinTone, 0, -0.66, 0));
    body.add(a.pivot);
  }
  const delt = id === 'king' || id === 'monk' ? skinTone : shirt;
  for (const s of [-1, 1]) {
    const d = mesh(new THREE.SphereGeometry(id === 'king' ? 0.12 : 0.085, 12, 10), delt, s * (shoulderW + 0.05), 1.43, 0);
    d.scale.set(1, 0.9, 1);
    body.add(d);
  }
  armL.pivot.rotation.z = -0.08;
  armRt.pivot.rotation.z = 0.08;

  // --- head ---
  const head = new THREE.Group();
  head.position.set(0, 1.68, 0);
  head.scale.setScalar(1.32);
  body.add(head);
  const neck = mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.14, 8), skinTone, 0, 1.52, 0);
  if (id === 'king') neck.scale.set(1.5, 1, 1.4);
  body.add(neck);
  const skull = mesh(new THREE.SphereGeometry(0.125, 18, 14), skinTone);
  skull.scale.set(1, 1.12, 1.05);
  head.add(skull);
  if (id === 'king') {
    // a jaw you could cut glass with
    const jaw = mesh(new THREE.BoxGeometry(0.2, 0.09, 0.16), skinTone, 0, -0.085, 0.025);
    head.add(jaw);
  }
  const eyeMat = mat('#1b1714', { roughness: 0.3 });
  for (const s of [-1, 1]) {
    head.add(mesh(new THREE.SphereGeometry(0.017, 8, 6), eyeMat, s * 0.045, 0.02, 0.12));
    const brow = mesh(new THREE.BoxGeometry(0.045, 0.01, 0.01), eyeMat, s * 0.046, 0.052, 0.122);
    brow.rotation.z = s * -0.18; // determined look
    head.add(brow);
  }
  head.add(mesh(new THREE.BoxGeometry(0.05, 0.008, 0.01), mat('#7a3d33'), 0, -0.05, 0.128));

  const add = (o: THREE.Object3D, parent: THREE.Object3D = body) => {
    o.traverse((c) => ((c as THREE.Mesh).isMesh ? ((c as THREE.Mesh).castShadow = true) : null));
    parent.add(o);
    return o;
  };

  switch (id) {
    case 'gardener': {
      const hood = mat('#4e5c3c');
      const hd = mesh(new THREE.SphereGeometry(0.13, 12, 8, 0, Math.PI * 2, Math.PI * 0.35, Math.PI * 0.65), hood, 0, 1.5, -0.1);
      hd.scale.set(1.2, 0.8, 0.9);
      add(hd);
      const cap = mesh(new THREE.SphereGeometry(0.135, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat('#b6553a'), 0, 0.03, 0);
      const brim = mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.015, 16, 1, false, -Math.PI / 2, Math.PI), mat('#b6553a'), 0, 0.035, 0.08);
      add(cap, head);
      add(brim, head);
      break;
    }
    case 'captain': {
      const gold = mat('#c99a3a', { metalness: 0.7, roughness: 0.3 });
      // coat tails
      const tails = mesh(new THREE.CylinderGeometry(0.21, 0.3, 0.55, 10, 1, true), mat('#1f2b4d', { side: THREE.DoubleSide }), 0, 0.72, 0);
      add(tails);
      const sash = mesh(new THREE.TorusGeometry(0.2, 0.035, 6, 20), mat('#b3261e'), 0, 0.98, 0);
      sash.rotation.x = Math.PI / 2;
      sash.scale.set(1, 0.75, 1);
      add(sash);
      for (const s of [-1, 1]) add(mesh(new THREE.BoxGeometry(0.1, 0.03, 0.12), gold, s * 0.24, 1.47, 0));
      // tricorn
      const hat = new THREE.Group();
      hat.position.y = 0.1;
      const black = mat('#141414', { side: THREE.DoubleSide });
      const crown = mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.12, 12), black, 0, 0.05, 0);
      hat.add(crown);
      // three upturned brim walls make the tricorn
      for (let i = 0; i < 3; i++) {
        const wall = mesh(new THREE.CylinderGeometry(0.3, 0.27, 0.12, 12, 1, true, -0.62, 1.24), black, 0, 0.04, 0);
        wall.rotation.y = (i / 3) * Math.PI * 2;
        hat.add(wall);
        const t = mesh(new THREE.TorusGeometry(0.3, 0.008, 4, 12, 1.24), gold, 0, 0.1, 0);
        t.rotation.set(Math.PI / 2, 0, (i / 3) * Math.PI * 2 - Math.PI / 2 - 0.62);
        hat.add(t);
      }
      const feather = mesh(new THREE.ConeGeometry(0.04, 0.42, 6), mat('#b3261e'), -0.16, 0.2, -0.06);
      feather.rotation.z = 0.8;
      hat.add(feather);
      // gold buttons down the coat
      for (let i = 0; i < 4; i++) add(mesh(new THREE.SphereGeometry(0.018, 8, 6), gold, 0.06, 1.38 - i * 0.11, 0.155));
      add(hat, head);
      // hair at the back
      add(mesh(new THREE.SphereGeometry(0.12, 10, 8), mat('#2a1b12'), 0, -0.03, -0.05), head).scale.set(1, 0.9, 0.9);
      break;
    }
    case 'monk': {
      const hair = mat('#202838', { roughness: 0.5 });
      const rnd = (i: number) => Math.sin(i * 12.9898) * 0.5 + 0.5;
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const up = 0.35 + rnd(i) * 0.5;
        const spike = mesh(new THREE.ConeGeometry(0.06, 0.3 + rnd(i + 3) * 0.16, 6), hair);
        spike.position.set(Math.sin(a) * 0.08, 0.12, Math.cos(a) * 0.08 - 0.03);
        spike.rotation.set(Math.cos(a) * up, 0, -Math.sin(a) * up);
        add(spike, head);
      }
      add(mesh(new THREE.SphereGeometry(0.128, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hair, 0, 0.02, -0.01), head);
      const band = mesh(new THREE.TorusGeometry(0.128, 0.018, 6, 24), mat('#c1272d'), 0, 0.055, 0);
      band.rotation.x = Math.PI / 2;
      add(band, head);
      const belt = mesh(new THREE.TorusGeometry(0.17, 0.028, 6, 20), mat('#c1272d'), 0, 0.98, 0);
      belt.rotation.x = Math.PI / 2;
      add(belt);
      // wrapped forearms
      for (const a of [armL, armRt]) a.lower.material = mat('#e9e2d0');
      // aura: a soft glowing ring that breathes
      const aura = new THREE.Mesh(
        new THREE.TorusGeometry(0.45, 0.025, 6, 40),
        new THREE.MeshBasicMaterial({ color: '#59d5ff', transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      aura.rotation.x = Math.PI / 2;
      aura.position.y = 0.05;
      g.add(aura);
      extras.push((t) => {
        const k = 1 + Math.sin(t * 3) * 0.08;
        aura.scale.set(k, k, 1);
        (aura.material as THREE.MeshBasicMaterial).opacity = 0.35 + Math.sin(t * 5) * 0.15;
      });
      break;
    }
    case 'knight': {
      const plate = shirt;
      const glow = mat('#7d4cff', { emissive: '#7d4cff', emissiveIntensity: 1.4 });
      const helm = mesh(new THREE.SphereGeometry(0.145, 16, 12), plate);
      helm.scale.set(1, 1.15, 1.1);
      add(helm, head);
      add(mesh(new THREE.BoxGeometry(0.14, 0.02, 0.02), glow, 0, 0.02, 0.15), head);
      add(mesh(new THREE.ConeGeometry(0.03, 0.18, 4), plate, 0, 0.2, 0), head);
      for (const s of [-1, 1]) {
        const pad = mesh(new THREE.SphereGeometry(0.11, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), plate, s * 0.3, 1.43, 0);
        pad.scale.set(1.1, 0.8, 1);
        add(pad);
      }
      // tattered cape
      const cape = mesh(new THREE.PlaneGeometry(0.5, 1.1, 1, 6), mat('#3a1f52', { side: THREE.DoubleSide, roughness: 0.9 }), 0, 0.92, -0.18);
      add(cape);
      extras.push((t) => (cape.rotation.x = 0.12 + Math.sin(t * 2.2) * 0.05));
      // the sword, taller than him, on his back
      const sword = new THREE.Group();
      sword.position.set(0.05, 1.05, -0.2);
      sword.rotation.z = 0.5;
      const blade = mesh(new THREE.BoxGeometry(0.22, 1.55, 0.04), mat('#2b2d33', { metalness: 0.8, roughness: 0.3 }), 0, 0.35, 0);
      const edge = mesh(new THREE.BoxGeometry(0.03, 1.5, 0.045), glow, 0.1, 0.33, 0);
      const guard = mesh(new THREE.BoxGeometry(0.42, 0.06, 0.07), plate, 0, -0.44, 0);
      const grip = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 8), mat('#3b2a1e'), 0, -0.62, 0);
      sword.add(blade, edge, guard, grip);
      add(sword);
      break;
    }
    case 'king': {
      const hair = mat('#2a1d14', { roughness: 0.45 });
      const top = mesh(new THREE.SphereGeometry(0.13, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), hair, 0, 0.035, -0.01);
      top.scale.set(1.02, 1.1, 1.08);
      add(top, head);
      const shades = mesh(new THREE.BoxGeometry(0.2, 0.04, 0.02), mat('#0d0d0d', { metalness: 0.6, roughness: 0.15 }), 0, 0.025, 0.125);
      add(shades, head);
      const chain = mesh(new THREE.TorusGeometry(0.1, 0.012, 6, 24), mat('#d4a93a', { metalness: 0.9, roughness: 0.25 }), 0, 1.42, 0.06);
      chain.rotation.x = 1.25;
      add(chain);
      // traps and pecs
      for (const s of [-1, 1]) {
        add(mesh(new THREE.SphereGeometry(0.09, 10, 8), skinTone, s * 0.13, 1.5, -0.02)).scale.set(1.2, 0.7, 1);
        add(mesh(new THREE.SphereGeometry(0.12, 12, 8), shirt, s * 0.1, 1.31, 0.08)).scale.set(1.15, 0.8, 0.6);
      }
      break;
    }
  }

  const update = (t: number, phase: number, amount: number) => {
    const swing = Math.sin(phase) * 0.6 * amount;
    legL.pivot.rotation.x = swing;
    legR.pivot.rotation.x = -swing;
    armL.pivot.rotation.x = -swing * 0.8;
    armRt.pivot.rotation.x = swing * 0.8;
    body.position.y = Math.abs(Math.cos(phase)) * 0.035 * amount + Math.sin(t * 1.6) * 0.004;
    head.rotation.y = Math.sin(t * 0.4) * 0.15 * (1 - amount);
    for (const e of extras) e(t);
  };
  update(0, 0, 0);
  return { group: g, update };
}
