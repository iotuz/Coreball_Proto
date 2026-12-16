/* COREBALL engine module (split from the former single-file engine). */
import { rand } from '../core/rng.js';
import { run, view } from '../core/state.js';
import { CEILING, W } from './arena.js';
import { gemRadius } from './gems.js';

// Retire rails only once the whole platform has left the playable board.  V13
// compared against FLOOR - 64, so a still-visible rail vanished prematurely.
export function railOnBoard(r) {
  return r.y - (Math.abs(Math.sin(r.angle)) * r.len) / 2 - 6 < view.FLOOR;
}

// Kept as a compatibility alias for the wave-resume and placement call sites.
export function railAboveLaunchZone(r) {
  return railOnBoard(r);
}

export function distanceToRail(x, y, rail) {
  const ux = Math.cos(rail.angle),
    uy = Math.sin(rail.angle);
  const along = Math.max(
    -rail.len / 2,
    Math.min(rail.len / 2, (x - rail.x) * ux + (y - rail.y) * uy),
  );
  return Math.hypot(x - rail.x - along * ux, y - rail.y - along * uy);
}

export function clearOfRails(x, y, g) {
  return run.rails.every((r) => distanceToRail(x, y, r) >= gemRadius(g) + 9);
}

export function freeGemPosition(x, y, g, ignore = null) {
  const radius = gemRadius(g);
  return (
    x >= radius + 2 &&
    x <= W - radius - 2 &&
    y >= CEILING + radius + 2 &&
    y <= view.FLOOR - radius - 2 &&
    clearOfRails(x, y, g) &&
    run.gems.every(
      (other) =>
        other === ignore ||
        other.dead ||
        Math.hypot(other.x - x, other.y - y) >= gemRadius(other) + radius + 2,
    )
  );
}

export function findGemPosition(lo, hi, g) {
  lo = Math.max(lo, CEILING + gemRadius(g) + 2);
  hi = Math.min(hi, view.FLOOR - gemRadius(g) - 2);
  for (let k = 0; k < 500; k++) {
    const x = rand(gemRadius(g) + 2, W - gemRadius(g) - 2),
      y = rand(lo, hi);
    if (freeGemPosition(x, y, g)) return { x, y };
  }
  for (let y = lo; y <= hi; y += 3)
    for (let x = gemRadius(g) + 2; x <= W - gemRadius(g) - 2; x += 3)
      if (freeGemPosition(x, y, g)) return { x, y };
  return null;
}

export function findRailSafePosition(lo, hi, g) {
  lo = Math.max(lo, CEILING + gemRadius(g) + 2);
  hi = Math.min(hi, view.FLOOR - gemRadius(g) - 2);
  let best = null,
    bestClearance = -Infinity;
  for (let k = 0; k < 400; k++) {
    const x = rand(gemRadius(g) + 2, W - gemRadius(g) - 2),
      y = rand(lo, hi);
    if (!clearOfRails(x, y, g)) continue;
    let clearance = Infinity;
    for (const other of run.gems)
      if (!other.dead)
        clearance = Math.min(
          clearance,
          Math.hypot(other.x - x, other.y - y) - gemRadius(g) - gemRadius(other),
        );
    if (clearance > bestClearance) {
      bestClearance = clearance;
      best = { x, y };
    }
  }
  return best;
}
