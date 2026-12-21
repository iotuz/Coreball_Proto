/* COREBALL engine module (split from the former single-file engine). */
import { emit } from '../core/events.js';
import { chance, fxRand, fxRi } from '../core/rng.js';
import { run, session, view } from '../core/state.js';
import { CEILING } from './arena.js';
import { cols } from './config.js';
import { waveScale } from './difficulty.js';
import { armorBlocks, bossDefeated, shieldFactor } from './bosses.js';
import { gemRadius, jewelTier, reward } from './gems.js';
import { heal, modify } from './perks.js';
import { freeGemPosition } from './placement.js';
import { grantPerkPick } from './progression.js';
import { sound } from '../audio/sfx.js';

export function shardsAt(x, y, t, count = 9) {
  const color = cols[t],
    burst = count >= 9,
    total = burst ? Math.ceil(count * 1.45) : count;
  for (let i = 0; i < total; i++) {
    const a = fxRand(0, Math.PI * 2),
      v = burst ? fxRand(2.5, 6.5) : fxRand(1, 2.8),
      life = fxRand(18, 34);
    run.shards.push({
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 0.6,
      life,
      max: life,
      c: color,
      t,
      v: fxRi(0, 4),
      angle: fxRand(0, Math.PI * 2),
      spin: fxRand(-0.28, 0.28),
      r: fxRand(0.65, 2.1),
      glint: i % 3 === 0,
    });
  }
  if (run.shards.length > 420) run.shards.splice(0, run.shards.length - 420);
}

export function awardDestroyed(g, ball = null) {
  if (g.dead) return false;
  if (g.super) {
    g.dead = true;
    view.gemLayerDirty = true;
    grantPerkPick(); // super crystals only survive in saves from V14.0
    session.aim = null;
    run.rings.push({ x: g.x, y: g.y, r: 4, life: 35 });
    emit('changed');
    sound('upgrade');
    return true;
  }
  g.dead = true;
  view.gemLayerDirty = true;
  run.cleared++;
  run.rings.push({ x: g.x, y: g.y, r: 2, life: 12, hit: true });
  shardsAt(g.x, g.y, g.boss ? 5 : g.t, g.boss ? 35 : 11);
  const points = g.boss
    ? Math.round((250 + (g.bossLevel || 0) * 50) / (g.mini ? 3 : 1))
    : reward(g.t);
  run.scoreTotal += points;
  run.coins.push({ x: g.x, y: g.y, vx: fxRand(-1, 1), vy: -fxRand(1, 2), v: points, life: 0 });
  // A SPLITTER boss only pays out once its last part is gone (game/bosses.js).
  if (g.boss && bossDefeated(g)) {
    heal(run.bonus.secondwind);
    grantPerkPick();
  }
  emit('destroy', { gem: g, points, ball });
  return true;
}

export function hitGem(g, amount, fromBall = false, ball = null) {
  if (g.dead) return;
  const first = ball && !ball.hasHit && run.bonus.first > 0;
  if (ball) {
    ball.hasHit = true;
    amount += ball.bounceDamage || 0;
    if (first) amount *= 1 + run.bonus.first;
  }
  if (g.bomb) {
    g.hp = 0;
    view.gemLayerDirty = true;
    session.fastNoHitMs = 0;
    destroy(g, ball);
    return;
  }
  // Boss types (game/bosses.js): ARMORED blocks the first hit of a shot, SHIELDED halves hits from below.
  if (g.boss && armorBlocks(g)) {
    if (ball) g.cd = 3;
    session.fastNoHitMs = 0;
    return;
  }
  amount *= shieldFactor(g, ball);
  // Bombs, perk projectiles, blasts and thorns keep up with tougher waves (game/difficulty.js).
  if (!ball) amount *= waveScale();
  amount = Math.max(1, Math.round(modify('hitDamage', amount, g))); // e.g. GIANT SLAYER
  // CRITICAL HITS cards: ball hits sometimes deal triple damage.
  const crit = fromBall && run.bonus.crit > 0 && chance(run.bonus.crit);
  if (crit) {
    amount *= 3;
    run.rings.push({ x: g.x, y: g.y, r: 5, life: 14, hit: true });
  }
  g.maxHp ??= g.hp;
  g.hp -= amount;
  const execute = fromBall && g.hp > 0 && g.hp < g.maxHp * run.bonus.execute;
  if (execute) {
    amount += g.hp;
    g.hp = 0;
    shardsAt(g.x, g.y, 1, 8);
  }
  if (first || execute)
    run.rings.push({ x: g.x, y: g.y, r: 4, life: 16, hit: true, glow: '#ffffff' });
  view.gemLayerDirty = true;
  session.fastNoHitMs = 0;
  g.hitFlash = 10;
  if (fromBall) g.cd = 3;
  emit('hit', { gem: g, amount, fromBall, wasFrozen: !!g.frozen });
  if (g.hp <= 0) destroy(g, ball);
  else {
    window.COREBALL_AUDIO.playRejected();
    shardsAt(g.x, g.y, g.boss ? 5 : jewelTier(g), 3);
    run.rings.push({ x: g.x, y: g.y, r: 3, life: 7, hit: true });
  }
}

export function pushGemUp(g) {
  const target = Math.max(CEILING + gemRadius(g) + 2, g.y - 30),
    oldY = g.y;
  for (const rise of [0, 6, 12])
    for (const offset of [0, -8, 8, -16, 16, -24, 24, -40, 40, -64, 64]) {
      const x = g.x + offset,
        y = Math.max(CEILING + gemRadius(g) + 2, target - rise);
      if (y >= oldY) continue;
      if (freeGemPosition(x, y, g, g)) {
        g.x = x;
        g.y = y;
        g.hitFlash = 8;
        view.gemLayerDirty = true;
        return true;
      }
    }
  return false;
}

export function detonate(g) {
  run.rings.push({
    x: g.x,
    y: g.y,
    r: 3,
    prev: 0,
    max: 74 * (1 + run.bonus.blast), // BIGGER BLASTS cards
    speed: 0.9,
    life: 90,
    explosion: true,
    push: !!g.pushBomb,
    affected: new Set(),
  });
  view.shake = Math.max(view.shake, 6);
  window.COREBALL_AUDIO.playExplosion();
}

export function destroy(g, ball = null) {
  if (!awardDestroyed(g, ball)) return;
  if (g.bomb) detonate(g);
  else window.COREBALL_AUDIO.playTierCrush(g.t);
}

export function advanceExplosions() {
  for (const ring of [...run.rings]) {
    if (!ring.explosion) continue;
    ring.prev = ring.r;
    ring.r = Math.min(ring.max, ring.r + ring.speed);
    ring.life--;
    if (!ring.affected) ring.affected = new Set();
    for (const g of run.gems) {
      if (g.dead || ring.affected.has(g)) continue;
      if (Math.hypot(g.x - ring.x, g.y - ring.y) <= ring.r + gemRadius(g)) {
        ring.affected.add(g);
        if (ring.core && g.bomb) {
          if (!modify('coreIgnitesBomb', false)) continue;
          emit('bombIgnited', { gem: g });
        }
        if (ring.push) pushGemUp(g);
        else hitGem(g, ring.damage ?? 24 * (1 + run.bonus.bombdmg));
      }
    }
  }
}
