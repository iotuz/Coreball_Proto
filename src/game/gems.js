/* Crystal rules: size, health, HP colour tier and rewards. */
import { tiers } from './config.js';

export function gemRadius(g) {
  if (g.mini) return 17; // SPLITTER boss parts
  return g.boss ? 25 + Math.min(6, g.bossLevel || 0) * 1.1 : g.super ? 15 : 11;
}

export function bossHealth(level) {
  return [50, 75, 100, 150, 200][level] ?? 200 + (level - 4) * 50;
}

/** Colour tier from current HP, measured against the HP scale the crystal spawned with. */
export function jewelTier(g) {
  const scale = g.scale || 1;
  const tier = tiers.findIndex((h) => g.hp <= h * scale);
  return tier < 0 ? tiers.length - 1 : tier;
}

export function reward(t) {
  return [1, 2, 3, 5, 8, 12, 18, 25, 32, 45][t];
}
