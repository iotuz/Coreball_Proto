/* COREBALL engine module (split from the former single-file engine). */
import { emit } from '../core/events.js';
import { run, session, view } from '../core/state.js';
import { CEILING, W } from './arena.js';
import { currentBallRadius, launchY } from './balls.js';
import { advanceExplosions, hitGem } from './combat.js';
import { gemRadius } from './gems.js';
import { perkLevel } from './perks.js';
import { endShot } from './run.js';
import { advanceProjectiles } from './super.js';

export function physics() {
  if (!run.active || run.ended || session.superPaused || session.shopOpen) return;
  run.shotFrames++;
  advanceExplosions();
  advanceProjectiles();
  let live = 0;
  for (const b of run.balls) {
    if (!b.live) continue;
    if (!b.piercedContacts) b.piercedContacts = new Set();
    for (const touched of b.piercedContacts) {
      const radius = currentBallRadius() + gemRadius(touched) + 2;
      if (touched.dead || Math.hypot(b.x - touched.x, b.y - touched.y) > radius)
        b.piercedContacts.delete(touched);
    }
    emit('ballTick', { ball: b }); // e.g. sideguns
    const ballRadius = currentBallRadius();
    for (let sub = 0; sub < 2; sub++) {
      b.x += b.vx * 0.5;
      b.y += b.vy * 0.5;
      if (b.x < ballRadius) {
        b.bounceDamage = (b.bounceDamage || 0) + run.bonus.bounce;
        b.x = ballRadius;
        b.vx = Math.abs(b.vx);
      }
      if (b.x > W - ballRadius) {
        b.bounceDamage = (b.bounceDamage || 0) + run.bonus.bounce;
        b.x = W - ballRadius;
        b.vx = -Math.abs(b.vx);
      }
      if (b.y < CEILING + ballRadius) {
        b.bounceDamage = (b.bounceDamage || 0) + run.bonus.bounce;
        b.y = CEILING + ballRadius;
        b.vy = Math.abs(b.vy);
      }
      if (b.vy > 0 && b.y >= view.FLOOR - ballRadius) {
        b.live = false;
        run.origin = { x: Math.max(15, Math.min(345, b.x)), y: launchY() };
        break;
      }
      for (const rail of run.rails) {
        let ux = Math.cos(rail.angle),
          uy = Math.sin(rail.angle),
          nx = -uy,
          ny = ux,
          ax = rail.x - (ux * rail.len) / 2,
          ay = rail.y - (uy * rail.len) / 2;
        let along = (b.x - ax) * ux + (b.y - ay) * uy;
        let t = Math.max(0, Math.min(rail.len, along));
        let qx = ax + t * ux,
          qy = ay + t * uy;
        let dx = b.x - qx,
          dy = b.y - qy,
          dist = Math.hypot(dx, dy);
        let radius = ballRadius + 3.5;
        if (dist < radius) {
          let nxx = dist > 0.001 ? dx / dist : nx,
            nyy = dist > 0.001 ? dy / dist : ny;
          let dot = b.vx * nxx + b.vy * nyy;
          if (dot < 0) {
            b.vx -= 2 * dot * nxx;
            b.vy -= 2 * dot * nyy;
          }
          b.x = qx + nxx * (radius + 0.7);
          b.y = qy + nyy * (radius + 0.7);
        }
      }
      for (const g of run.gems) {
        if (g.dead || g.cd > 0 || b.piercedContacts.has(g)) continue;
        let dx = b.x - g.x,
          dy = b.y - g.y,
          dist2 = dx * dx + dy * dy;
        if (dist2 > (ballRadius + (g.boss ? gemRadius(g) - 3 : g.super ? 12 : 6.2)) ** 2) continue;
        const piercing = perkLevel('saw') > 0 && (b.pierceRemaining || 0) > 0;
        if (piercing) {
          b.pierceRemaining--;
          b.piercedContacts.add(g);
        }
        hitGem(g, run.damage, true, b);
        if (piercing) {
          emit('pierce', { gem: g, ball: b });
          continue;
        }
        if (!g.dead) {
          let dist = Math.sqrt(dist2) || 1,
            nx = dx / dist,
            ny = dy / dist,
            dot = b.vx * nx + b.vy * ny;
          if (dot < 0) {
            b.vx -= 2 * dot * nx;
            b.vy -= 2 * dot * ny;
            b.x = g.x + nx * (ballRadius + (g.boss ? gemRadius(g) - 2 : g.super ? 13 : 7));
            b.y = g.y + ny * (ballRadius + (g.boss ? gemRadius(g) - 2 : g.super ? 13 : 7));
          }
        }
        break;
      }
    }
    if (b.live) live++;
  }
  for (const g of run.gems) if (g.cd > 0) g.cd--;
  if (
    !live &&
    !run.projectiles.length &&
    !run.rings.some((r) => r.explosion) &&
    !session.superPaused &&
    !session.shopOpen // finish the shot only after the pick
  )
    endShot();
}
