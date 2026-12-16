/* Seeded random numbers. A run is reproducible from its seed (?seed=123 in the URL).
 *
 * Two independent streams, so purely visual randomness can never change gameplay:
 *   world: spawning, crystal tiers, bombs, rails, placement   → rand / ri / chance
 *   fx:    shard bursts, coin drift                            → fxRand / fxRi
 */

/** mulberry32: tiny, fast 32-bit PRNG with a single integer of state. */
function stream(seed) {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.getState = () => s;
  next.setState = (value) => (s = value >>> 0);
  return next;
}

let seed = 1;
let world = stream(1);
let fx = stream(2);

/** A fresh random seed for a new run (not itself reproducible, by design). */
export function randomSeed() {
  return (Math.random() * 2 ** 31) >>> 0 || 1;
}

/** Restart both streams from a seed. */
export function seedRng(value) {
  seed = value >>> 0;
  world = stream(seed);
  fx = stream(seed ^ 0x9e3779b9);
}

export const currentSeed = () => seed;

/** Snapshot / restore stream positions (used to resume a run across app updates). */
export const rngState = () => ({ seed, world: world.getState(), fx: fx.getState() });
export function restoreRng(saved) {
  if (!saved || !Number.isFinite(saved.world) || !Number.isFinite(saved.fx)) return false;
  seed = saved.seed >>> 0;
  world.setState(saved.world);
  fx.setState(saved.fx);
  return true;
}

/** Gameplay stream. */
export const random = () => world();
export const rand = (a, b) => a + world() * (b - a);
export const ri = (a, b) => Math.floor(rand(a, b));
export const chance = (p) => world() < p;

/** Visual-only stream. */
export const fxRand = (a, b) => a + fx() * (b - a);
export const fxRi = (a, b) => Math.floor(fxRand(a, b));
