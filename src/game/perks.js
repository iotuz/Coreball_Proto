/* Perks: upgrades defined as data + hooks instead of being written into physics.
 *
 * A perk can have
 *   hooks:     { eventName(payload, level) }   reacts to events from core/events.js
 *   modifiers: { statName(value, level, ctx) } adjusts a value whenever it is computed
 * and only takes part while its level (run.superLevels[id]) is above 0.
 *
 * Bosses offer these as rewards (see game/progression.js). A perk shows `icon` (an emoji) or,
 * for the original three, the SVG `art` template from index.html.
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

/** Per-run counters for perks (kills, hits, ...), kept in the save. */
const state = (id) => (run.perkState[id] ||= {});

export const PERKS = {
  guns: {
    name: 'SIDEGUNS',
    art: 'guns',
    description: 'Four directions · every second',
    effect: (level) => level + ' DMG per shot',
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
    art: 'saw',
    description: 'Cuts through crystals · resets each shot',
    effect: (level) => sawPierces(level) + ' pierces per ball',
    modifiers: {
      ballRadius: (radius) => radius * 1.65,
      pierces: (count, level) => count + sawPierces(level),
    },
  },
  regen: {
    name: 'HEALTH REGENERATION',
    art: 'regen',
    description: 'Health restored every wave',
    effect: (level) => '+' + level + ' HP every wave',
    hooks: {
      waveEnd(_, level) {
        heal(level);
      },
    },
  },
  chain: {
    name: 'CHAIN LIGHTNING',
    icon: '⚡',
    description: 'Broken crystals zap the nearest one',
    effect: (level) => 2 + level * 2 + ' DMG · ' + chainsPerShot(level) + ' zaps per shot',
    hooks: {
      shot(_, level) {
        state('chain').left = chainsPerShot(level);
      },
      destroy({ gem }, level) {
        const s = state('chain');
        if (!run.active || run.ended || !(s.left > 0)) return;
        let target,
          best = Infinity;
        for (const g of run.gems) {
          if (g.dead || g === gem) continue;
          const d = Math.hypot(g.x - gem.x, g.y - gem.y);
          if (d < best) [best, target] = [d, g];
        }
        if (!target || best > 160) return;
        s.left--;
        const speed = 9 / Math.max(1, best);
        run.projectiles.push({
          x: gem.x,
          y: gem.y,
          vx: (target.x - gem.x) * speed,
          vy: (target.y - gem.y) * speed,
          damage: 2 + level * 2,
          life: 30,
          bolt: true,
        });
      },
    },
  },
  core: {
    name: 'BLAST CORE',
    icon: '💥',
    description: 'Every 6th ball hit sets off a blast',
    effect: (level) => 6 + level * 4 + ' DMG blast · radius ' + blastRadius(level),
    hooks: {
      hit({ gem, fromBall }, level) {
        if (!fromBall) return;
        const s = state('core');
        s.hits = (s.hits || 0) + 1;
        if (s.hits < 6) return;
        s.hits = 0;
        run.rings.push({
          x: gem.x,
          y: gem.y,
          r: 3,
          prev: 0,
          max: blastRadius(level),
          speed: 1.6,
          life: 40,
          explosion: true,
          damage: 6 + level * 4,
          affected: new Set([gem]),
        });
      },
    },
  },
  slayer: {
    name: 'GIANT SLAYER',
    icon: '🗡',
    description: 'Hits bosses much harder',
    effect: (level) => '+' + level * 60 + '% vs bosses · +' + level * 10 + '% vs crystals',
    modifiers: {
      hitDamage: (amount, level, gem) => amount * (1 + (gem?.boss ? 0.6 : 0.1) * level),
    },
  },
  shield: {
    name: 'SHIELD',
    icon: '🛡',
    description: 'Blocks floor damage each wave',
    effect: (level) => 'Blocks ' + shieldBlock(level) + ' damage per wave',
    modifiers: {
      floorDamage: (lost, level) => Math.max(0, lost - shieldBlock(level)),
    },
  },
  vampire: {
    name: 'VAMPIRE',
    icon: '🦇',
    description: 'Heals as you break crystals',
    effect: (level) => '+' + level * 2 + ' HP every 10 crystals',
    hooks: {
      destroy({ gem }, level) {
        if (gem.bomb || run.ended) return;
        const s = state('vampire');
        s.kills = (s.kills || 0) + 1;
        if (s.kills < 10) return;
        s.kills = 0;
        heal(level * 2);
      },
    },
  },
};

const chainsPerShot = (level) => 4 + level * 2;
const blastRadius = (level) => 30 + level * 6;
const shieldBlock = (level) => level * 6;

/** Every perk at level 0, for a new run. */
export const freshPerkLevels = () => Object.fromEntries(Object.keys(PERKS).map((id) => [id, 0]));

export const perkLevel = (id) => run.superLevels[id] || 0;

/** Run `value` through every active perk's modifier for `stat`. */
export function modify(stat, value, context) {
  for (const [id, perk] of Object.entries(PERKS)) {
    const level = perkLevel(id);
    if (level > 0 && perk.modifiers?.[stat]) value = perk.modifiers[stat](value, level, context);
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
