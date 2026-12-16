/* Crystal rules: size, health, HP colour tier and rewards. */
import { tiers } from './config.js';

export function gemRadius(g) {
  return g.boss ? 25 + Math.min(6, g.bossLevel || 0) * 1.1 : g.super ? 15 : 11;
}

export function bossHealth(level) {
  return [50, 75, 100, 150, 200][level] ?? 200 + (level - 4) * 50;
}

export function jewelTier(g) {
  return Math.max(
    0,
    tiers.findIndex((h) => g.hp <= h),
  );
}

export function reward(t) {
  return [1, 2, 3, 5, 8, 12, 18, 25, 32, 45][t];
}
