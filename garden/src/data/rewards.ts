// Seed packets: every ticked task earns a sealed packet whose contents are
// decided by a deterministic roll on its token, so a packet is always the same
// no matter when or on which device it is opened.

import { FLOWER_COLORS, FLOWER_NAMES, type FlowerSpecies } from './config';

export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';

export const RARITY_NAMES: Record<Rarity, string> = {
  common: 'Common',
  rare: 'Rare',
  epic: 'Epic',
  legendary: 'Legendary',
};

export const RARITY_COLORS: Record<Rarity, string> = {
  common: '#c9c5b8',
  rare: '#7fb3ff',
  epic: '#c58cff',
  legendary: '#f2c14e',
};

/** Colour variants for rare packets. */
export const RARE_COLORS: Record<FlowerSpecies, string> = {
  poppy: '#f3cdb0',
  daisy: '#f3b6cb',
  lavender: '#f1eef8',
  sunflower: '#9a2c1f',
  cornflower: '#e08cb0',
  foxglove: '#f4f1ea',
  tulip: '#7b4fa8',
  moonflower: '#b9d0ff',
  morningGlory: '#e07ab8',
};

export const RARE_NAMES: Record<FlowerSpecies, string> = {
  poppy: 'Peach poppy',
  daisy: 'Blushing daisy',
  lavender: 'White lavender',
  sunflower: 'Velvet sunflower',
  cornflower: 'Pink cornflower',
  foxglove: 'White foxglove',
  tulip: 'Purple tulip',
  moonflower: 'Blue moonflower',
  morningGlory: 'Pink morning glory',
};

export type PacketResult =
  | { kind: 'flower'; species: FlowerSpecies; rarity: Rarity }
  | { kind: 'goldenTree'; rarity: 'legendary' };

/** FNV-1a hash of a string to [0,1). */
function hash01(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

export function rollPacket(token: string, species: FlowerSpecies): PacketResult {
  const r = hash01('packet:' + token);
  if (r < 0.01) {
    // Legendary: half crystal flowers, half golden trees.
    return hash01('legend:' + token) < 0.5 ? { kind: 'goldenTree', rarity: 'legendary' } : { kind: 'flower', species, rarity: 'legendary' };
  }
  if (r < 0.08) return { kind: 'flower', species, rarity: 'epic' };
  if (r < 0.3) return { kind: 'flower', species, rarity: 'rare' };
  return { kind: 'flower', species, rarity: 'common' };
}

export function resultName(res: PacketResult): string {
  if (res.kind === 'goldenTree') return 'Golden tree';
  if (res.rarity === 'rare') return RARE_NAMES[res.species];
  if (res.rarity === 'epic') return `Glowing ${FLOWER_NAMES[res.species].toLowerCase()}`;
  if (res.rarity === 'legendary') return `Crystal ${FLOWER_NAMES[res.species].toLowerCase()}`;
  return FLOWER_NAMES[res.species];
}

export function resultColor(res: PacketResult): string {
  if (res.kind === 'goldenTree') return '#f2c14e';
  if (res.rarity === 'rare') return RARE_COLORS[res.species];
  if (res.rarity === 'legendary') return '#cdefff';
  return FLOWER_COLORS[res.species];
}

export function resultBlurb(res: PacketResult): string {
  switch (res.rarity) {
    case 'common':
      return 'A faithful bloom. Most days look like this, and that is the point.';
    case 'rare':
      return 'A rare colour. About one in five packets.';
    case 'epic':
      return 'It glows softly, and brighter at night. About one in fifteen packets.';
    case 'legendary':
      return res.kind === 'goldenTree'
        ? 'One in two hundred. A tree with leaves of gold. Find it a place of honour.'
        : 'One in two hundred. Crystal petals that catch the light.';
  }
}

/** Stable key for the collection book. */
export function collectionKey(res: PacketResult): string {
  return res.kind === 'goldenTree' ? 'goldenTree' : `${res.species}:${res.rarity}`;
}
