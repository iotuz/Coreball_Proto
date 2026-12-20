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
import { emit, on } from '../core/events.js';
import { chance } from '../core/rng.js';
import { run, view } from '../core/state.js';
import { CEILING, W } from './arena.js';
import { freeGemPosition, findGemPosition } from './placement.js';

export function maxHp() {
  return 100 + (run.bonus.maxhp ?? 0);
}

/** Restore health and show the floating "+N" text. */
export function heal(amount) {
  const before = run.hp;
  run.hp = Math.min(maxHp(), run.hp + amount);
  const healed = run.hp - before;
  if (healed > 0)
    run.healingTexts.push({ x: run.origin.x, y: run.origin.y - 14, amount: healed, life: 72 });
  if (amount > healed) emit('overheal', { amount: amount - healed });
  return healed;
}

/** Number of crystals a ball can cut through per shot at a given saw level. */
export function sawPierces(level = perkLevel('saw')) {
  return level > 0 ? 1 + level * 2 : 0;
}

/** Per-run counters for perks (kills, hits, ...), kept in the save. */
const state = (id) => (run.perkState[id] ||= {});

function rotateVelocity(ball, angle) {
  const { vx, vy } = ball;
  ball.vx = vx * Math.cos(angle) - vy * Math.sin(angle);
  ball.vy = vx * Math.sin(angle) + vy * Math.cos(angle);
}

function steerTowardNearest(ball, level) {
  let nearest,
    best = Infinity;
  for (const g of run.gems) {
    if (g.dead || ball.piercedContacts?.has(g)) continue;
    const d = (g.x - ball.x) ** 2 + (g.y - ball.y) ** 2;
    if (d < best) {
      best = d;
      nearest = g;
    }
  }
  if (!nearest || !best) return;
  const dx = nearest.x - ball.x,
    dy = nearest.y - ball.y;
  // Turn gently without changing speed or reversing after a reflection.
  const forward = ball.vx * dx + ball.vy * dy;
  if (forward <= 0) return;
  const angle = Math.atan2(ball.vx * dy - ball.vy * dx, forward);
  // Diminishing returns keep later picks useful while limiting the turn per tick.
  const limit = (0.04 * level) / (level + 4);
  rotateVelocity(ball, Math.max(-limit, Math.min(limit, angle)));
}

function settleFrozen(g) {
  if (freeGemPosition(g.x, g.y, g, g)) return;
  // A descending neighbour or rail may now occupy the frozen crystal's spot.
  for (let offset = 2; offset < W; offset += 2) {
    for (const x of [g.x - offset, g.x + offset]) {
      if (freeGemPosition(x, g.y, g, g)) {
        g.x = x;
        return;
      }
    }
  }
  // On a packed row search upward, never toward the floor.
  const pos = findGemPosition(CEILING, g.y, g);
  if (pos) Object.assign(g, pos);
}

function fireZap(gem, level, storm = false) {
  let target,
    best = Infinity;
  for (const g of run.gems) {
    if (g.dead || g === gem) continue;
    const d = Math.hypot(g.x - gem.x, g.y - gem.y);
    if (d < best) [best, target] = [d, g];
  }
  if (!target || best > 160) return false;

  const speed = 9 / Math.max(1, best);
  run.projectiles.push({
    x: gem.x,
    y: gem.y,
    vx: (target.x - gem.x) * speed,
    vy: (target.y - gem.y) * speed,
    damage: 2 + level * 2,
    life: 30,
    bolt: true,
    storm,
    source: gem,
  });
  return true;
}

export const PERKS = {
  splitter: {
    name: 'SPLITTER',
    icon: '🔱',
    description: 'Ball kills can split a ball in two',
    effect: (level) => Math.min(100, 10 * level) + '% chance · up to 30 live balls',
    hooks: {
      destroy({ ball }, level) {
        if (!ball?.live || run.balls.filter((b) => b.live).length >= 30 || !chance(0.1 * level))
          return;
        const copy = { ...ball, piercedContacts: new Set(ball.piercedContacts) };
        rotateVelocity(ball, -0.32);
        rotateVelocity(copy, 0.32);
        run.balls.push(copy);
        run.rings.push({ x: ball.x, y: ball.y, r: 2, life: 13, hit: true, glow: '#36caff' });
      },
    },
  },
  homing: {
    name: 'HOMING',
    icon: '🎯',
    description: 'Balls curve toward nearby crystals',
    effect: (level) => 'Steering strength · ' + level,
    hooks: {
      ballTick({ ball }, level) {
        steerTowardNearest(ball, level);
      },
    },
  },
  frost: {
    name: 'FROST',
    icon: '❄️',
    description: 'Hit crystals skip their next descent',
    effect: (level) => 'Freeze up to ' + 4 * level + ' crystals per wave',
    modifiers: { descent: (distance, level, g) => (g.frozen ? 0 : distance) },
    hooks: {
      hit({ gem }, level) {
        if (!run.active || gem.hp <= 0 || gem.frozen) return;
        const s = state('frost');
        if ((s.count || 0) >= 4 * level) return;
        gem.frozen = true;
        s.count = (s.count || 0) + 1;
      },
      descended() {
        for (const g of run.gems)
          if (g.frozen) {
            settleFrozen(g);
            delete g.frozen;
          }
        state('frost').count = 0;
      },
    },
  },
  well: {
    name: 'GRAVITY WELL',
    icon: '🌀',
    description: 'Pulls crystals toward the upper board',
    effect: (level) => 'Up to ' + 6 * level + ' px at launch',
    hooks: {
      shot(_, level) {
        const x = W / 2,
          y = CEILING + (view.FLOOR - CEILING) * 0.2;
        run.rings.push({ x, y, r: 0, well: true, life: 42 });
        for (const g of run.gems) {
          if (g.dead) continue;
          const dx = x - g.x,
            dy = y - g.y,
            d = Math.hypot(dx, dy);
          for (let step = Math.min(d, 6 * level); step > 0; step -= 1) {
            const nx = g.x + (dx * step) / d,
              ny = g.y + (dy * step) / d;
            if (!freeGemPosition(nx, ny, g, g)) continue;
            g.x = nx;
            g.y = ny;
            break;
          }
        }
        view.gemLayerDirty = true;
      },
    },
  },
  phoenix: {
    name: 'PHOENIX',
    icon: '🔥',
    description: 'Survive lethal floor damage with 30 HP',
    effect: (level) => {
      const remaining = level - (run.perkState.phoenix?.used || 0);
      return remaining + (remaining === 1 ? ' revive left' : ' revives left');
    },
    modifiers: {
      survivingHp(hp, level, { shardsAt }) {
        if (hp > 0) return hp;
        const s = state('phoenix');
        if ((s.used || 0) >= level) return hp;
        s.used = (s.used || 0) + 1;
        run.rings.push({ ...run.origin, r: 6, life: 34, glow: '#ffb342' });
        shardsAt(run.origin.x, run.origin.y, 5, 20);
        view.shake = Math.max(view.shake, 8);
        return 30;
      },
    },
  },
  twin: {
    name: 'TWIN CANNON',
    icon: '🚀',
    description: 'A mirrored cannon fires with you',
    effect: (level) => '+' + level + (level === 1 ? ' ball per shot' : ' balls per shot'),
    hooks: {
      shot({ launch, dx, dy }, level) {
        launch(W - run.origin.x, -dx, dy, level);
      },
    },
  },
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
          run.projectiles.push({
            x: ball.x,
            y: ball.y,
            vx,
            vy,
            damage: level,
            life: 85,
            sidegun: true,
          });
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
        if (fireZap(gem, level)) s.left--;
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
          core: true,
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

function synergyFlash({ x, y }, glow, accent) {
  run.rings.push({ x, y, r: 4, life: 18, hit: true, glow, accent });
}

export const SYNERGIES = [
  {
    id: 'stormSaw',
    needs: ['saw', 'chain'],
    name: 'STORM SAW',
    description: 'Each pierce fires a bonus lightning bolt.',
    hooks: {
      pierce({ gem }) {
        fireZap(gem, perkLevel('chain'), true);
      },
    },
  },
  {
    id: 'chainReaction',
    needs: ['core', 'blast'],
    name: 'CHAIN REACTION',
    description: 'Blast Core detonates bombs.',
    modifiers: { coreIgnitesBomb: () => true },
    hooks: {
      bombIgnited({ gem }) {
        synergyFlash(gem, '#ffb342', '#ff4b82');
      },
    },
  },
  {
    id: 'bloodShield',
    needs: ['vampire', 'shield'],
    name: 'BLOOD SHIELD',
    description: 'Excess healing blocks damage at the next descent.',
    hooks: {
      overheal({ amount }) {
        const bank = state('bloodShield');
        if (!bank.stored) synergyFlash(run.origin, '#ff4b82', '#36caff');
        bank.stored = (bank.stored || 0) + amount;
      },
    },
    modifiers: {
      floorDamage(lost) {
        const bank = state('bloodShield');
        const blocked = Math.min(lost, bank.stored || 0);
        bank.stored = 0;
        if (blocked) synergyFlash(run.origin, '#36caff', '#ff4b82');
        return lost - blocked;
      },
    },
  },
  {
    id: 'smartRounds',
    needs: ['guns', 'homing'],
    name: 'SMART ROUNDS',
    description: 'Sidegun rounds steer toward crystals.',
    hooks: {
      projectileTick({ projectile }) {
        if (!projectile.sidegun) return;
        projectile.smart = true;
        steerTowardNearest(projectile, perkLevel('homing'));
      },
    },
  },
  {
    id: 'shatter',
    needs: ['slayer', 'frost'],
    name: 'SHATTER',
    description: 'Frozen crystals take 50% more damage.',
    modifiers: { hitDamage: (amount, level, gem) => (gem?.frozen ? amount * 1.5 : amount) },
    hooks: {
      hit({ gem, wasFrozen }) {
        if (wasFrozen) synergyFlash(gem, '#36caff', '#b46bff');
      },
    },
  },
];

const owns = (id) => (id === 'blast' ? run.bonus.blast > 0 : perkLevel(id) > 0);
export function completingSynergy(id) {
  if (owns(id)) return;
  return SYNERGIES.find(
    (s) => s.needs.includes(id) && s.needs.every((key) => key === id || owns(key)),
  );
}

// Resolve ownership live so resumed games need no additional activation state.
const effects = [
  ...Object.entries(PERKS).map(([id, effect]) => ({ effect, level: () => perkLevel(id) })),
  ...SYNERGIES.map((effect) => ({ effect, level: () => Number(effect.needs.every(owns)) })),
];

/** Run `value` through every active perk's modifier for `stat`. */
export function modify(stat, value, context) {
  for (const { effect, level } of effects) {
    const modifier = effect.modifiers?.[stat];
    if (!modifier) continue;
    const strength = level();
    if (strength) value = modifier(value, strength, context);
  }
  return value;
}

// Route events to active perks. One subscription per event type, in PERKS order.
const hookedEvents = new Set(effects.flatMap(({ effect }) => Object.keys(effect.hooks || {})));
for (const type of hookedEvents) {
  const listeners = effects.filter(({ effect }) => effect.hooks?.[type]);
  on(type, (payload) => {
    for (const { effect, level } of listeners) {
      const strength = level();
      if (strength) effect.hooks[type](payload, strength);
    }
  });
}
