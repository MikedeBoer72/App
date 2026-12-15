// Garden items earned by the 12-week challenge: beehives (weekly KZBB target),
// birdhouses (weekly urgent-callback target) and the stone circle that gains
// a standing stone for every strength step, with a monument when it is done.

import * as THREE from 'three';
import { mulberry32 } from './noise';
import { glowMaterials, warmMaterials } from './props';
import { rockMesh } from './rocks';
import { glowTexture, woodTexture } from './textures';

const shadow = <T extends THREE.Object3D>(o: T) => {
  o.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) c.castShadow = c.receiveShadow = true;
  });
  return o;
};

/** A straw skep on a stump, with a few bees. */
export function buildBeehive(seed: number): { group: THREE.Group; update: (t: number) => void } {
  const rnd = mulberry32(seed);
  const g = new THREE.Group();
  const stump = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.38, 0.42, 14),
    new THREE.MeshStandardMaterial({ color: '#6b5238', roughness: 0.95 }),
  );
  stump.position.y = 0.21;
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.02, 14), new THREE.MeshStandardMaterial({ color: '#b39a72', roughness: 0.9 }));
  top.position.y = 0.43;
  // lathe profile with ripples: coiled straw
  const pts: THREE.Vector2[] = [];
  const H = 0.62;
  for (let i = 0; i <= 40; i++) {
    const y = (i / 40) * H;
    const dome = Math.sqrt(Math.max(0, 1 - Math.pow(y / H, 2.2)));
    const ripple = 0.018 * Math.cos((i / 40) * Math.PI * 14);
    pts.push(new THREE.Vector2(Math.max(0.001, 0.36 * dome + ripple * dome), y));
  }
  const skep = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), new THREE.MeshStandardMaterial({ color: '#c9a35a', roughness: 0.9 }));
  skep.position.y = 0.44;
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.055, 12), new THREE.MeshBasicMaterial({ color: '#1d150c' }));
  hole.position.set(0, 0.5, 0.352);
  g.add(stump, top, skep, hole);
  shadow(g);

  const beeMat = new THREE.MeshBasicMaterial({ color: '#2a2210' });
  const wingMat = new THREE.MeshBasicMaterial({ color: '#f1d36a' });
  const bees = Array.from({ length: 4 }, () => {
    const b = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 4), wingMat);
    body.scale.set(1, 0.8, 1.5);
    const stripe = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 4), beeMat);
    stripe.position.z = -0.02;
    b.add(body, stripe);
    g.add(b);
    return { b, r: 0.5 + rnd() * 0.5, h: 0.6 + rnd() * 0.5, sp: 0.8 + rnd() * 0.9, ph: rnd() * 6.28 };
  });
  const update = (t: number) => {
    for (const x of bees) {
      const a = t * x.sp + x.ph;
      x.b.position.set(Math.cos(a) * x.r, x.h + Math.sin(a * 2.3) * 0.12, Math.sin(a * 1.3) * x.r);
      x.b.rotation.y = -a;
    }
  };
  update(0);
  return { group: g, update };
}

/** A small wooden birdhouse on a post. */
export function buildBirdhouse(seed: number): THREE.Group {
  const rnd = mulberry32(seed);
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ map: woodTexture(), color: '#a98763', roughness: 0.85 });
  const roofCols = ['#5d6b4a', '#7a3b2e', '#3f5566', '#6b5a3e'];
  const roofMat = new THREE.MeshStandardMaterial({ color: roofCols[Math.floor(rnd() * roofCols.length)], roughness: 0.8 });
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.35, 0.09), wood);
  post.position.y = 0.675;
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.3), wood);
  box.position.y = 1.5;
  // gable ends
  const tri = new THREE.Shape([new THREE.Vector2(-0.16, 0), new THREE.Vector2(0.16, 0), new THREE.Vector2(0, 0.15)]);
  const gable = new THREE.ShapeGeometry(tri);
  for (const z of [0.151, -0.151]) {
    const m = new THREE.Mesh(gable, wood);
    m.position.set(0, 1.67, z);
    if (z < 0) m.rotation.y = Math.PI;
    g.add(m);
  }
  for (const s of [-1, 1]) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.025, 0.4), roofMat);
    r.position.set(s * 0.095, 1.745, 0);
    r.rotation.z = -s * 0.76;
    g.add(r);
  }
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.045, 14), new THREE.MeshBasicMaterial({ color: '#1a120b' }));
  hole.position.set(0, 1.54, 0.152);
  const perch = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.08, 6), wood);
  perch.rotation.x = Math.PI / 2;
  perch.position.set(0, 1.46, 0.19);
  g.add(post, box, hole, perch);
  return shadow(g);
}

export const CIRCLE_RADIUS = 4;
const LIFT_COLORS = ['#ffb45a', '#9be37a', '#7fc4ff'];

/**
 * Twelve standing stones (3 lifts × 4 steps) round a centre stone. Stones not
 * yet earned are low footings, so you can see what is still to come.
 */
export function buildStoneCircle(seed: number): {
  group: THREE.Group;
  setProgress: (reached: number[], complete: boolean) => void;
  update: (t: number) => void;
} {
  const rnd = mulberry32(seed);
  const g = new THREE.Group();
  const stones: { stone: THREE.Object3D; footing: THREE.Object3D; rune: THREE.Mesh }[][] = [[], [], []];
  for (let step = 0; step < 4; step++) {
    for (let lift = 0; lift < 3; lift++) {
      const i = step * 3 + lift;
      const a = (i / 12) * Math.PI * 2;
      const x = Math.sin(a) * CIRCLE_RADIUS;
      const z = Math.cos(a) * CIRCLE_RADIUS;
      const stone = new THREE.Group();
      const rock = rockMesh(seed * 31 + i * 7, 1, 1, 0.55);
      rock.scale.set(0.42 + rnd() * 0.08, 1.05 + rnd() * 0.3 + step * 0.08, 0.28);
      rock.position.y = 0.95;
      const rune = new THREE.Mesh(
        new THREE.PlaneGeometry(0.16, 0.42),
        new THREE.MeshStandardMaterial({ color: '#111', emissive: LIFT_COLORS[lift], emissiveIntensity: 0.6, transparent: true, opacity: 0.9 }),
      );
      warmMaterials.push(rune.material as THREE.MeshStandardMaterial);
      rune.position.set(0, 1.25, 0.31);
      stone.add(rock, rune);
      stone.position.set(x, 0, z);
      stone.rotation.y = a + Math.PI + (rnd() - 0.5) * 0.2; // face the centre
      const footing = rockMesh(seed * 17 + i, 0.32, 0.35, 0.9);
      footing.position.set(x, 0.02, z);
      g.add(stone, footing);
      stones[lift][step] = { stone, footing, rune };
    }
  }
  const altar = rockMesh(seed + 99, 0.75, 0.38, 0.4);
  altar.position.y = 0.1;
  g.add(altar);

  // the monument: an obelisk with a golden cap and a warm light
  const monument = new THREE.Group();
  const obelisk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.42, 3.2, 4),
    new THREE.MeshStandardMaterial({ color: '#cfc8b8', roughness: 0.7 }),
  );
  obelisk.rotation.y = Math.PI / 4;
  obelisk.position.y = 1.9;
  const cap = new THREE.Mesh(
    new THREE.ConeGeometry(0.3, 0.45, 4),
    new THREE.MeshStandardMaterial({ color: '#e6c15c', emissive: '#7a5200', emissiveIntensity: 0.8, metalness: 0.6, roughness: 0.3 }),
  );
  cap.rotation.y = Math.PI / 4;
  cap.position.y = 3.72;
  const glowMat = new THREE.SpriteMaterial({ map: glowTexture(), color: '#ffd27a', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  glowMaterials.push(glowMat);
  const glow = new THREE.Sprite(glowMat);
  glow.scale.setScalar(3.2);
  glow.position.y = 3.7;
  monument.add(obelisk, cap, glow);
  monument.visible = false;
  g.add(monument);
  shadow(g);

  const setProgress = (reached: number[], complete: boolean) => {
    stones.forEach((list, lift) =>
      list.forEach((s, step) => {
        const on = step < (reached[lift] ?? 0);
        s.stone.visible = on;
        s.footing.visible = !on;
      }),
    );
    monument.visible = complete;
  };
  setProgress([4, 4, 4], false);
  const update = (t: number) => {
    cap.rotation.y = Math.PI / 4 + t * 0.2;
  };
  return { group: g, setProgress, update };
}
