/* Difficulty: how tough new crystals are.
 *
 * Crystal HP = base tier HP × crystalScale(), where
 *   waveScale()  rises steadily every wave, and
 *   buildPower() estimates how hard the current build hits compared with a fresh run.
 * HP follows only part of the build's strength (POWER_SHARE), so upgrades always pay off,
 * but a strong build can no longer clear the whole board every shot.
 *
 * Damage that doesn't come from the ball itself (bombs, sidegun shots, chain lightning,
 * blasts, thorns) grows with waveScale() too, so those perks stay useful late in a run.
 * Every value here is derived from `run`, so seeded runs stay reproducible.
 */
import { run } from '../core/state.js';

/** Growth of crystal toughness per wave (compounding). */
export const WAVE_GROWTH = 1.03;
/** Share of the build's strength that crystal HP follows (0 = none, 1 = all of it). */
export const POWER_SHARE = 0.5;

export const waveScale = (wave = run.wave) => WAVE_GROWTH ** Math.max(0, wave - 1);

/** Expected damage of one shot relative to a fresh run (1 at the start). */
export function buildPower() {
  const b = run.bonus;
  const perkLevels = Object.values(run.superLevels).reduce((sum, n) => sum + n, 0);
  return (
    run.damage *
    run.extra *
    (1 + (b.lucky || 0)) * // LUCKY SHOT doubles some volleys
    (1 + 2 * (b.crit || 0)) * // CRITICAL HITS: ×3 on a share of hits
    (1 + 0.35 * (b.first || 0)) * // FIRST STRIKE: one boosted hit per ball
    (1 + 0.5 * (b.bounce || 0)) * // RICOCHET: about two wall bounces per hit
    (1 + 1.5 * (b.execute || 0)) * // EXECUTIONER skips the last part of a crystal's HP
    Math.sqrt(run.size / 5) * // bigger balls hit more often
    (1 + 0.12 * perkLevels) // boss perks
  );
}

/** How much of the wave growth floor damage follows (0 = none, 1 = all of it). */
export const FLOOR_SHARE = 0.5;

/**
 * Damage a crystal does when it reaches the floor: its remaining share of the *base* tier HP,
 * growing gently with the wave. Using the scaled HP here made one tough crystal at the floor
 * cost 40+ HP from wave ~35 on, which turned the descent into a sudden wall.
 */
export function floorDamage(g) {
  const base = Math.max(0, g.hp) / (g.scale || 1);
  return base * waveScale() ** FLOOR_SHARE;
}

/** HP multiplier for crystals spawned now. */
export const crystalScale = () => waveScale() * Math.max(1, buildPower()) ** POWER_SHARE;

/** Toughness-scaled HP: always a whole number of at least 1. */
export const scaledHp = (base, scale = crystalScale()) => Math.max(1, Math.round(base * scale));
