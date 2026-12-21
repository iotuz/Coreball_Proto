/* COREBALL engine module (split from the former single-file engine). */
import { chance, rand, random, ri } from '../core/rng.js';
import { run, view } from '../core/state.js';
import { CEILING, W } from './arena.js';
import { tiers } from './config.js';
import { crystalScale, scaledHp } from './difficulty.js';
import { BOSS_TYPES, rollBossType } from './bosses.js';
import { bossHealth, gemRadius } from './gems.js';
import {
  clearOfRails,
  distanceToRail,
  findGemPosition,
  findRailSafePosition,
  freeGemPosition,
  railOnBoard,
} from './placement.js';
import { BOSS_EVERY } from './progression.js';

export function highTierLimit(t) {
  const first = t === 8 ? 70 : 80;
  return run.wave < first ? 0 : Math.min(8, 1 + Math.floor((run.wave - first + 5) / 10));
}

export function waveWeights() {
  const stops = [
    [38, [38, 23, 17, 11, 7, 4, 2, 1, 0, 0]],
    [50, [32, 22, 18, 12, 9, 5, 3, 2.5, 0, 0]],
    [60, [26, 21, 18, 14, 10, 6, 4, 3.5, 0, 0]],
    [70, [20, 19, 18, 15, 12, 8, 5, 4.5, 0.6, 0]],
    [80, [16, 16, 17, 15, 14, 10, 7, 6, 1.2, 0.5]],
    [100, [10, 12, 14, 15, 16, 13, 10, 9, 5, 3]],
    [130, [6, 8, 10, 13, 16, 16, 14, 12, 9, 6]],
  ];
  if (run.wave < 38) return [38, 23, 17, 11, 7, 4, 2, 0, 0, 0];
  for (let i = 1; i < stops.length; i++)
    if (run.wave <= stops[i][0]) {
      const [from, a] = stops[i - 1],
        [to, b] = stops[i],
        u = (run.wave - from) / (to - from);
      return a.map((n, k) => n + (b[k] - n) * u);
    }
  return stops[stops.length - 1][1];
}

export function pickTier() {
  if (run.wave <= 2) return 0;
  const unlocks = [1, 3, 5, 8, 18, 26, 35, 45, 70, 80],
    weights = waveWeights(),
    eligible = unlocks.map(
      (first, t) =>
        run.wave >= first &&
        (t < 8 ||
          run.gems.filter((g) => !g.dead && !g.boss && !g.super && g.t === t).length <
            highTierLimit(t)),
    );
  let total = 0;
  for (let t = 0; t < tiers.length; t++) if (eligible[t]) total += weights[t];
  let roll = random() * total;
  for (let t = 0; t < tiers.length; t++)
    if (eligible[t]) {
      roll -= weights[t];
      if (roll <= 0) return t;
    }
  return 0;
}

export function isBreatherWave() {
  return run.wave >= 5 && run.wave % 5 === 0;
}

export function spawnCount() {
  const base =
    run.wave <= 25
      ? 8 + Math.floor(run.wave * 0.32)
      : run.wave < 40
        ? 16 + Math.floor((run.wave - 25) * 0.35)
        : run.wave <= 60
          ? 21
          : Math.min(28, 21 + Math.floor((run.wave - 60) / 8));
  return isBreatherWave() ? Math.round(base * 0.72) : base;
}

export function crystalDescent(g) {
  const base = g.boss ? 14 : run.wave <= 20 ? 20 : run.wave <= 40 ? 24 : 26;
  return base * (1 - run.bonus.descent); // SLOW DESCENT cards
}

export function addGems(n, lo, hi, emerging = false) {
  const opening = run.wave === 1;
  const scale = crystalScale(); // tougher every wave and as the build grows (game/difficulty.js)
  let added = 0;
  for (let i = 0; i < n; i++) {
    const intro = run.wave === 70 ? 8 : run.wave === 80 ? 9 : -1,
      t =
        i === 0 &&
        intro >= 0 &&
        !run.gems.some((g) => !g.dead && !g.boss && !g.super && g.t === intro)
          ? intro
          : pickTier(),
      pushBomb = run.wave >= 10 && chance(0.0025 * (1 + run.bonus.bombs)),
      g = {
        t,
        variant: ri(0, 4),
        hp: scaledHp(tiers[t], scale),
        maxHp: scaledHp(tiers[t], scale),
        scale,
        bomb: pushBomb || chance(0.007 * (1 + run.bonus.bombs)),
        pushBomb,
        dead: false,
        cd: 0,
        boss: false,
        emerge: emerging ? 18 : 0,
        phase: rand(0, Math.PI * 2),
      };
    const pos =
      findGemPosition(lo, hi, g) ||
      findGemPosition(lo, opening ? hi : Math.min(hi + 45, view.FLOOR - 12), g) ||
      findRailSafePosition(lo, opening ? hi : hi + 45, g) ||
      findRailSafePosition(lo, opening ? hi : view.FLOOR - 12, g);
    if (!pos) break;
    Object.assign(g, pos);
    run.gems.push(g);
    added++;
  }
  if (emerging && added) run.spawnFramesRemaining = 18;
  view.gemLayerDirty = true;
  return added;
}

export function relocateGem(g) {
  if (g.boss) return false;
  const maxY = Math.min(view.FLOOR - gemRadius(g) - 64, g.y + 36);
  let found = null;
  for (let radius = 2; radius <= 70 && !found; radius += 2)
    for (let k = 0; k < 24; k++) {
      const angle = (k * Math.PI) / 12,
        x = g.x + Math.cos(angle) * radius,
        y = g.y + Math.sin(angle) * radius;
      if (y <= maxY && freeGemPosition(x, y, g, g)) {
        found = { x, y };
        break;
      }
    }
  if (!found) {
    for (let y = CEILING + gemRadius(g) + 2; y <= maxY && !found; y += 4)
      for (let x = gemRadius(g) + 2; x < W - gemRadius(g) - 2; x += 4)
        if (freeGemPosition(x, y, g, g)) {
          found = { x, y };
          break;
        }
  }
  if (!found) {
    let best = -Infinity;
    for (let y = CEILING + gemRadius(g) + 2; y <= maxY; y += 5)
      for (let x = gemRadius(g) + 2; x < W - gemRadius(g) - 2; x += 5) {
        if (
          !clearOfRails(x, y, g) ||
          run.gems.some(
            (other) =>
              other !== g &&
              !other.dead &&
              other.boss &&
              Math.hypot(other.x - x, other.y - y) < gemRadius(other) + gemRadius(g) + 2,
          )
        )
          continue;
        let clearance = Infinity;
        for (const other of run.gems)
          if (other !== g && !other.dead)
            clearance = Math.min(
              clearance,
              Math.hypot(other.x - x, other.y - y) - gemRadius(other) - gemRadius(g),
            );
        const score = clearance - Math.hypot(x - g.x, y - g.y) * 0.01;
        if (score > best) {
          best = score;
          found = { x, y };
        }
      }
  }
  if (found) Object.assign(g, found);
  return !!found;
}

export function resolveRailOverlaps() {
  // Rails are persistent obstacles: keep them until they have completely left
  // the bottom of the board.  On a new wave, crystals yield their space rather
  // than making a still-visible rail disappear.
  run.rails = run.rails.filter(railOnBoard);
  // Bosses cannot be relocated (and descend slightly slower than rails), so a rail that
  // still overlaps one gives way — the same rule spawnBoss uses.
  run.rails = run.rails.filter((rail) =>
    run.gems.every((g) => !g.boss || g.dead || distanceToRail(g.x, g.y, rail) >= gemRadius(g) + 9),
  );
  for (const rail of run.rails)
    for (const gem of run.gems) {
      if (gem.dead || gem.boss || distanceToRail(gem.x, gem.y, rail) >= gemRadius(gem) + 9)
        continue;
      relocateGem(gem);
    }
  view.gemLayerDirty = true;
}

export function spawnBoss() {
  const bossLevel = Math.max(0, Math.floor(run.wave / BOSS_EVERY) - 1),
    bossType = rollBossType(bossLevel + 1),
    scale = crystalScale(),
    maxHp = scaledHp(bossHealth(bossLevel) * BOSS_TYPES[bossType].hp, scale);
  const g = {
    t: 8,
    hp: maxHp,
    maxHp,
    scale,
    bossLevel,
    bossType,
    spawnWave: run.wave,
    bomb: false,
    dead: false,
    cd: 0,
    boss: true,
  };
  let pos = null;
  for (let y = CEILING + gemRadius(g) + 3; y <= CEILING + 120 && !pos; y += 6) {
    for (let offset = 0; offset <= 150 && !pos; offset += 10) {
      for (const x of [180 - offset, 180 + offset])
        if (freeGemPosition(x, y, g)) {
          pos = { x, y };
          break;
        }
    }
  }
  if (!pos)
    pos = findRailSafePosition(
      CEILING + gemRadius(g) + 3,
      Math.min(CEILING + 110, view.FLOOR - gemRadius(g) - 2),
      g,
    );
  if (!pos) {
    pos = { x: W / 2, y: CEILING + gemRadius(g) + 8 };
    run.rails = run.rails.filter((r) => distanceToRail(pos.x, pos.y, r) >= gemRadius(g) + 9);
  }
  Object.assign(g, pos);
  run.gems.push(g);
  for (const other of run.gems) {
    if (other === g || other.dead) continue;
    if (Math.hypot(other.x - g.x, other.y - g.y) < gemRadius(other) + gemRadius(g) + 2)
      relocateGem(other);
  }
  run.rings.push({ x: g.x, y: g.y, r: 6, life: 35 });
  view.gemLayerDirty = true;
}
