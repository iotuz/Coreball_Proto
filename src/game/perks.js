/* Perks: upgrades defined as data + hooks instead of being written into physics.
 *
 * A perk can have
 *   hooks:     { eventName(payload, level) }   reacts to events from core/events.js
 *   modifiers: { statName(value, level) }      adjusts a value whenever it is computed
 * and only takes part while its level (run.superLevels[id]) is above 0.
 *
 * The three super upgrades live here today; the roguelike perk pool will be added the same way.
 */
import { on } from '../core/events.js';
import { run } from '../core/state.js';

/** Restore health (capped at 100) and show the floating "+N" text. */
export function heal(amount) {
  const before = run.hp;
  run.hp = Math.min(100, run.hp + amount);
  const healed = run.hp - before;
  if (healed > 0)
    run.healingTexts.push({ x: run.origin.x, y: run.origin.y - 14, amount: healed, life: 72 });
  return healed;
}

/** Number of crystals a ball can cut through per shot at a given saw level. */
export function sawPierces(level = perkLevel('saw')) {
  return level > 0 ? 1 + level * 2 : 0;
}

export const PERKS = {
  guns: {
    name: 'SIDEGUNS',
    description: 'Four directions · every second',
    hooks: {
      // Every 60 ticks each ball fires four shots that deal `level` damage.
      ballTick({ ball }, level) {
        if ((ball.gunFrames = (ball.gunFrames || 0) + 1) < 60) return;
        ball.gunFrames = 0;
        for (const [vx, vy] of [
          [7, 0],
          [-7, 0],
          [0, 7],
          [0, -7],
        ])
          run.projectiles.push({ x: ball.x, y: ball.y, vx, vy, damage: level, life: 85 });
      },
    },
  },
  saw: {
    name: 'SAW BLADES',
    description: 'Cuts through crystals · resets each shot',
    modifiers: {
      ballRadius: (radius) => radius * 1.65,
      pierces: (count, level) => count + sawPierces(level),
    },
  },
  regen: {
    name: 'HEALTH REGENERATION',
    description: 'Health restored every wave',
    hooks: {
      waveEnd(_, level) {
        heal(level);
      },
    },
  },
};

export const perkLevel = (id) => run.superLevels[id] || 0;

/** Run `value` through every active perk's modifier for `stat`. */
export function modify(stat, value) {
  for (const [id, perk] of Object.entries(PERKS)) {
    const level = perkLevel(id);
    if (level > 0 && perk.modifiers?.[stat]) value = perk.modifiers[stat](value, level);
  }
  return value;
}

// Route events to active perks. One subscription per event type, in PERKS order.
const hookedEvents = new Set(Object.values(PERKS).flatMap((p) => Object.keys(p.hooks || {})));
for (const type of hookedEvents)
  on(type, (payload) => {
    for (const [id, perk] of Object.entries(PERKS)) {
      const level = perkLevel(id);
      if (level > 0 && perk.hooks?.[type]) perk.hooks[type](payload, level);
    }
  });
