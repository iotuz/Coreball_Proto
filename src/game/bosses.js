/* Boss types. Every boss (each BOSS_EVERY-th wave) gets a `bossType`, rolled with the seeded RNG.
 * The first boss is always plain. Types change how the boss fights, not when it appears:
 *
 *   plain     as before
 *   spawner   every wave, adds 2 small crystals next to itself
 *   armored   ignores the first hit of every shot (g.armored is true while the shield is up)
 *   splitter  on death splits into 3 mini-bosses (g.mini) with 25% HP each; only the last one
 *             killed grants the perk pick
 *   shielded  ball hits from below the boss's centre deal half damage
 *
 * Fields the renderer can use: g.bossType, g.armored, g.mini, g.family. Effects are pushed to
 * run.rings with a flag (armorBlock, spawnPulse, split) so render/ can draw them.
 */
import { on } from '../core/events.js';
import { fxRand, random, ri } from '../core/rng.js';
import { run, view } from '../core/state.js';
import { CEILING, W } from './arena.js';
import { tiers } from './config.js';
import { crystalScale, scaledHp } from './difficulty.js';
import { gemRadius } from './gems.js';
import { freeGemPosition } from './placement.js';

export const BOSS_TYPES = {
  plain: { name: 'CRYSTAL GIANT', hp: 1 },
  spawner: { name: 'SPAWNER', hp: 0.9 },
  armored: { name: 'ARMORED', hp: 1 },
  splitter: { name: 'SPLITTER', hp: 0.8 },
  shielded: { name: 'SHIELDED', hp: 0.8 },
};

/** Boss number n (1 = the wave-10 boss) gets a type; the first one is always plain. */
export function rollBossType(bossNumber) {
  if (bossNumber <= 1) return 'plain';
  const ids = Object.keys(BOSS_TYPES);
  return ids[Math.floor(random() * ids.length)];
}

export const bossName = (g) => BOSS_TYPES[g.bossType]?.name || BOSS_TYPES.plain.name;

/** ARMORED: swallow the hit if the shield is up. Returns true when the hit was blocked. */
export function armorBlocks(g) {
  if (!g.armored) return false;
  g.armored = false;
  g.hitFlash = 10;
  run.rings.push({ x: g.x, y: g.y, r: gemRadius(g), life: 18, armorBlock: true, glow: '#36caff' });
  view.gemLayerDirty = true;
  return true;
}

/** SHIELDED: ball hits from below the centre are halved. */
export function shieldFactor(g, ball) {
  return g.bossType === 'shielded' && ball && ball.y > g.y ? 0.5 : 1;
}

/**
 * Called when a boss dies. A SPLITTER breaks into three mini-bosses; the perk pick is only
 * granted once no part of the boss is left. Returns true when the pick should be granted.
 */
export function bossDefeated(g) {
  if (g.bossType === 'splitter' && !g.mini) {
    const family = g.family || 'b' + run.wave + '-' + Math.round(g.x);
    let placed = 0;
    for (let i = 0; i < 3; i++) {
      const mini = {
        t: 8,
        hp: Math.max(1, Math.round(g.maxHp * 0.25)),
        maxHp: Math.max(1, Math.round(g.maxHp * 0.25)),
        scale: g.scale,
        bossLevel: g.bossLevel,
        bossType: 'splitter',
        mini: true,
        family,
        bomb: false,
        dead: false,
        cd: 6,
        boss: true,
      };
      const pos = placeNear(g.x, g.y, mini, (i * Math.PI * 2) / 3 - Math.PI / 2);
      if (!pos) continue;
      Object.assign(mini, pos);
      run.gems.push(mini);
      placed++;
    }
    if (placed) {
      run.rings.push({ x: g.x, y: g.y, r: 6, life: 30, split: true, glow: '#b46bff' });
      view.gemLayerDirty = true;
      return false;
    }
  }
  if (g.mini) return !run.gems.some((o) => o !== g && !o.dead && o.mini && o.family === g.family);
  return true;
}

/** A free spot around (x, y), trying directions starting at `angle`, or null. */
function placeNear(x, y, g, angle = 0) {
  const r = gemRadius(g);
  for (let dist = r + 14; dist <= r + 70; dist += 6)
    for (let k = 0; k < 12; k++) {
      const a = angle + (k * Math.PI) / 6,
        px = x + Math.cos(a) * dist,
        py = y + Math.sin(a) * dist;
      if (px < r || px > W - r || py < CEILING + r + 2 || py > view.FLOOR - r - 70) continue;
      if (freeGemPosition(px, py, g)) return { x: px, y: py };
    }
  return null;
}

// ARMORED: the shield comes back at the start of every shot.
on('shot', () => {
  for (const g of run.gems) if (g.boss && !g.dead && g.bossType === 'armored') g.armored = true;
});

// SPAWNER: two small crystals next to it every wave (not on the wave it appears).
on('waveStart', ({ wave }) => {
  for (const boss of run.gems.filter((g) => g.boss && !g.dead && g.bossType === 'spawner')) {
    if (boss.spawnWave === wave) continue;
    const scale = crystalScale();
    let made = 0;
    for (let i = 0; i < 2; i++) {
      const t = ri(0, Math.min(3, Math.floor(wave / 15)));
      const g = {
        t,
        variant: ri(0, 4),
        hp: scaledHp(tiers[t], scale),
        maxHp: scaledHp(tiers[t], scale),
        scale,
        bomb: false,
        dead: false,
        cd: 0,
        boss: false,
        emerge: 18,
        phase: fxRand(0, Math.PI * 2),
      };
      const pos = placeNear(boss.x, boss.y, g, random() * Math.PI * 2);
      if (!pos) continue;
      Object.assign(g, pos);
      run.gems.push(g);
      made++;
    }
    if (made) {
      run.spawnFramesRemaining = Math.max(run.spawnFramesRemaining, 18);
      run.rings.push({
        x: boss.x,
        y: boss.y,
        r: gemRadius(boss),
        life: 24,
        spawnPulse: true,
        glow: '#32e8a6',
      });
      view.gemLayerDirty = true;
    }
  }
});
