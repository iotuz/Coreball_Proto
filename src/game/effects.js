/* COREBALL engine module (split from the former single-file engine). */
import { run, view } from '../core/state.js';
import { gainXp } from './progression.js';

export function advanceEffects() {
  for (const heal of run.healingTexts) heal.life--;
  run.healingTexts = run.healingTexts.filter((heal) => heal.life > 0);
  if (run.spawnFramesRemaining > 0) run.spawnFramesRemaining--;
  for (const g of run.gems)
    if (g.emerge > 0) {
      g.emerge--;
      if (g.emerge === 0) view.gemLayerDirty = true;
    }

  if (view.shake > 0) view.shake *= 0.76;
  for (const g of run.gems) if (g.hitFlash > 0) g.hitFlash--;
  for (const r of run.rings)
    if (!r.explosion) {
      r.r += r.hit ? 1.5 : 3;
      r.life--;
    }
  run.rings = run.rings.filter((r) => r.life > 0);
  for (const s of run.shards) {
    s.x += s.vx;
    s.y += s.vy;
    s.vx *= 0.965;
    s.vy = s.vy * 0.965 + 0.045;
    s.angle += s.spin;
    s.life--;
  }
  run.shards = run.shards.filter((s) => s.life > 0);
  for (const c of run.coins) {
    if (!view.lootLayout) continue;
    c.life++;
    c.px = c.x;
    c.py = c.y;
    const q = view.lootLayout,
      tx = (q.tx - q.left) / q.sx,
      ty = (q.ty - q.top) / q.sy,
      dx = tx - c.x,
      dy = ty - c.y,
      distance = Math.hypot(dx * q.sx, dy * q.sy);
    const travel = Math.min(distance, Math.max(4, distance * 0.08)),
      fraction = distance ? travel / distance : 1;
    c.x += dx * fraction;
    c.y += dy * fraction;
    if (distance <= 3) {
      c.x = tx;
      c.y = ty;
      c.dead = true;
      gainXp(c.v);
      view.walletFlash = 12;
    }
  }
  run.coins = run.coins.filter((c) => !c.dead);
}
