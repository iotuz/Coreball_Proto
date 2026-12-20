/* COREBALL engine module (split from the former single-file engine). */
import { emit } from '../core/events.js';
import { run, view } from '../core/state.js';
import { CEILING, W } from './arena.js';
import { hitGem } from './combat.js';
import { cols } from './config.js';
import { gemRadius } from './gems.js';

export function powerColor(level) {
  return cols[Math.min(cols.length - 1, Math.max(0, level - 1))];
}

export function advanceProjectiles() {
  for (const p of run.projectiles) {
    emit('projectileTick', { projectile: p });
    p.x += p.vx;
    p.y += p.vy;
    p.life--;
    if (p.x < 0 || p.x > W || p.y < CEILING || p.y > view.FLOOR) {
      p.life = 0;
      continue;
    }
    for (const g of run.gems) {
      if (g.dead || g === p.source) continue;
      if (Math.hypot(p.x - g.x, p.y - g.y) < gemRadius(g) + 4) {
        hitGem(g, p.damage);
        p.life = 0;
        break;
      }
    }
  }
  run.projectiles = run.projectiles.filter((p) => p.life > 0);
}
