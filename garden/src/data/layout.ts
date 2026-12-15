// Where auto-planted flowers go: a sunflower-seed (phyllotaxis) spiral of
// flowerbeds in front of the house, split by the path, growing outward forever.

import type { Placed } from './store';

const CENTER = { x: 0, z: -1 };
const SPACING = 0.62;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

const LANDMARK_R: Record<string, number> = {
  flower: 0.35, birch: 1.2, oak: 1.6, pine: 1.4, cherry: 1.4, goldenTree: 1.5, bush: 1.3,
  boulder: 1.6, lantern: 0.8, bench: 1.2, pond: 3.4, waterfall: 4.2,
  beehive: 0.55, birdhouse: 0.45, stoneCircle: 5.2,
};

function reserved(x: number, z: number): boolean {
  if (x > -10.5 && x < 10.5 && z > -22.5 && z < -7) return true; // house and yard
  if (Math.abs(x) < 1.1 && z >= -7 && z < 7) return true; // the path to the house
  if (Math.hypot(x - 2.6, z - 5) < 1.6) return true; // start sign
  if (Math.hypot(x, z - 9) < 1.4) return true; // where you start walking
  return false;
}

/** `selfR`: extra room the new item needs beyond a flower's. */
export function findSlot(placed: Placed[], selfR = 0): { x: number; z: number } {
  for (let k = 1; k < 200000; k++) {
    const r = SPACING * Math.sqrt(k);
    const a = k * GOLDEN;
    const x = CENTER.x + Math.cos(a) * r;
    const z = CENTER.z + Math.sin(a) * r;
    if (reserved(x, z)) continue;
    let free = true;
    for (const p of placed) {
      const min = (LANDMARK_R[p.kind] ?? 1) + 0.3 + selfR;
      const dx = p.x - x;
      const dz = p.z - z;
      if (dx * dx + dz * dz < min * min) {
        free = false;
        break;
      }
    }
    if (free) return { x: x + (Math.sin(k * 12.9) * 0.08), z: z + (Math.cos(k * 7.3) * 0.08) };
  }
  return { x: 0, z: 30 };
}
