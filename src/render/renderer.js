/* COREBALL engine module (split from the former single-file engine). */
import { run, session, view } from '../core/state.js';
import { CEILING, W } from '../game/arena.js';
import { gemRadius, jewelTier } from '../game/gems.js';
import { canvas, ctx } from './canvas.js';
import { drawBossBurst } from './boss-effects.js';
import { bombAura, drawLivingGem, gemLayer, greyUses3D, rebuildGemLayer } from './gem-layer.js';
import { drawBomb, drawGoldBoss, drawPushMark } from './gem-sprites.js';
import { image } from './images.js';
import { renderLoot } from './loot.js';
import { drawOrb, railTexture } from './sprites.js';
import { drawProjectiles, drawSuperCrystal } from './super.js';
import { aimLength, shotDirection } from '../input/aim.js';

export const perfMode = new URLSearchParams(location.search).has('perf');

view.perfOutput = null;
view.frameSamples = [];
view.cpuSamples = [];
session.lastSample = 0;
session.lastRender = 0;

if (perfMode) {
  view.perfOutput = document.createElement('output');
  view.perfOutput.id = 'performance';
  view.perfOutput.style =
    'display:block;position:fixed;bottom:4px;left:4px;z-index:99;background:#000c;color:#bff;padding:5px;font:11px monospace;pointer-events:none';
  document.body.append(view.perfOutput);
}

export const stormStars = Array.from({ length: 42 }, (_, i) => ({
  x: ((i * 83 + 37) % 356) + 2,
  y: 58 + ((i * 47) % 350),
  r: 0.24 + (i % 4) * 0.18,
  p: i * 0.73,
}));

export function drawArenaAtmosphere(t) {
  ctx.save();
  const core = ctx.createRadialGradient(180, 205, 8, 180, 205, 230);
  core.addColorStop(0, 'rgba(42,105,187,.14)');
  core.addColorStop(0.42, 'rgba(31,51,125,.075)');
  core.addColorStop(1, 'rgba(4,6,20,0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 42, W, view.H - 42);
  const horizon = ctx.createLinearGradient(0, view.H - 108, 0, view.H - 42);
  horizon.addColorStop(0, 'rgba(0,0,0,0)');
  horizon.addColorStop(0.65, 'rgba(67,42,142,.10)');
  horizon.addColorStop(1, 'rgba(22,10,60,.26)');
  ctx.fillStyle = horizon;
  ctx.fillRect(0, view.H - 110, W, 110);
  ctx.globalCompositeOperation = 'screen';
  for (const star of stormStars) {
    const pulse = 0.18 + 0.35 * Math.max(0, Math.sin(t * 0.0017 + star.p));
    ctx.globalAlpha = pulse;
    ctx.fillStyle = star.p % 2 ? '#9fdcff' : '#e8c4ff';
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 0.48;
  ctx.fillStyle = '#c5e9ff';
  ctx.fillRect(35, view.H - 73, 290, 0.35);
  ctx.restore();
}

view.greyRenderWasReady = null;

function drawFrost(g, t) {
  const radius = gemRadius(g);
  ctx.save();
  ctx.translate(g.x, g.y);
  ctx.globalCompositeOperation = 'screen';
  ctx.shadowColor = '#36caff';
  ctx.shadowBlur = 6 * view.DPR;
  ctx.fillStyle = '#36caff45';
  ctx.strokeStyle = '#adf4ff';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < 6; i++)
    ctx.lineTo(radius * Math.sin((i * Math.PI) / 3), radius * Math.cos((i * Math.PI) / 3));
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#fff';
  for (let i = 0; i < 3; i++) {
    const reach = 2 + 1.5 * Math.sin(t * 0.009 + g.x + i * 2);
    ctx.rotate((2 * Math.PI) / 3);
    ctx.beginPath();
    ctx.moveTo(-reach, radius);
    ctx.lineTo(reach, radius);
    ctx.moveTo(0, radius - reach);
    ctx.lineTo(0, radius + reach);
    ctx.stroke();
  }
  ctx.restore();
}

function drawWell(r) {
  ctx.save();
  ctx.translate(r.x, r.y);
  ctx.globalAlpha = Math.min(1, r.life / 16);
  ctx.rotate(-r.life * 0.14);
  ctx.scale(1, 0.7);
  const core = ctx.createRadialGradient(0, 0, 0, 0, 0, 27);
  core.addColorStop(0, '#090321');
  core.addColorStop(0.6, '#361568');
  core.addColorStop(1, '#b46bff00');
  ctx.fillStyle = core;
  ctx.fillRect(-27, -27, 54, 54);
  ctx.globalCompositeOperation = 'screen';
  ctx.shadowBlur = 9 * view.DPR;
  ctx.shadowColor = '#b46bff';
  for (let i = 0; i < 3; i++) {
    ctx.rotate((2 * Math.PI) / 3);
    ctx.beginPath();
    ctx.arc(5, 0, 16, 0, Math.PI);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#b46bff';
    ctx.stroke();
    ctx.lineWidth = 0.85;
    ctx.strokeStyle = '#fff';
    ctx.stroke();
  }
  ctx.restore();
}

export function render(t) {
  ctx.clearRect(0, 0, W, view.H);
  ctx.save();
  if (view.shake > 0.3)
    ctx.translate(Math.sin(t * 0.11) * view.shake, Math.cos(t * 0.14) * view.shake);
  drawArenaAtmosphere(t);
  for (const r of run.rings) if (r.well) drawWell(r);
  const greySurface = window.COREBALL_GREY3D?.ready
    ? window.COREBALL_GREY3D.render(run.gems, t, W, view.H, canvas.width, canvas.height, CEILING)
    : null;
  const greyReady = !!window.COREBALL_GREY3D?.ready;
  if (greyReady !== view.greyRenderWasReady) {
    view.greyRenderWasReady = greyReady;
    view.gemLayerDirty = true;
  }
  if (view.gemLayerDirty) rebuildGemLayer();
  ctx.drawImage(gemLayer, 0, 0, W, view.H);
  if (greySurface) ctx.drawImage(greySurface, 0, 0, W, view.H);
  for (const r of run.rings) if (r.armorBlock || r.spawnPulse || r.split) drawBossBurst(r, t);
  for (const g of run.gems) drawLivingGem(g, t);
  for (const rail of run.rails) {
    ctx.save();
    ctx.translate(rail.x, rail.y);
    ctx.rotate(rail.angle);
    if (railTexture.complete && railTexture.naturalWidth)
      ctx.drawImage(railTexture, -rail.len / 2, -6, rail.len, 12);
    else {
      ctx.fillStyle = '#8aeaff';
      ctx.fillRect(-rail.len / 2, -3, rail.len, 6);
    }
    ctx.restore();
  }
  for (const g of run.gems) {
    if (g.dead) continue;
    if (g.bomb && greyUses3D(g)) {
      const u = g.emerge > 0 ? 1 - g.emerge / 18 : 1,
        y = g.emerge > 0 ? CEILING + 10 + (g.y - CEILING - 10) * (1 - (1 - u) ** 3) : g.y;
      ctx.save();
      ctx.globalAlpha = Math.min(1, u * 4);
      window.COREBALL_GREY3D.drawSphere(ctx, g.x, y, 7.4, 'bomb', t);
      if (g.pushBomb) drawPushMark(ctx, g.x, y);
      ctx.restore();
    }
    if (g.super) {
      drawSuperCrystal(g, t);
      continue;
    }
    if (g.emerge > 0 && !g.boss && !greyUses3D(g)) {
      const u = 1 - g.emerge / 18,
        eased = 1 - (1 - u) ** 3,
        y = CEILING + 10 + (g.y - CEILING - 10) * eased,
        sz = g.bomb ? 22 : 22;
      ctx.globalAlpha = Math.min(1, u * 4);
      if (g.bomb) ctx.drawImage(bombAura, g.x - 20, y - 20, 40, 40);
      image(
        g.bomb ? 'bomb' : 'crystal' + jewelTier(g) + '-' + g.variant,
        g.x - sz / 2,
        y - sz / 2,
        sz,
        sz,
      );
      if (g.pushBomb) drawPushMark(ctx, g.x, y);
      ctx.globalAlpha = 1;
    }
    if (g.frozen) drawFrost(g, t);
    if (g.boss) {
      drawGoldBoss(g, t);
    } else if (g.hitFlash > 0) {
      ctx.globalAlpha = g.hitFlash / 15;
      ctx.fillStyle = '#effaff';
      ctx.beginPath();
      ctx.arc(g.x, g.y, 7 + g.hitFlash * 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  // Bombs are drawn separately from the cached jewel atlas: a readable metal body,
  // fuse, and warning light stay distinct even in dense bright formations.
  for (const g of run.gems) if (!g.dead && g.bomb && !g.emerge) drawBomb(g, t);
  // Staggered glints keep crystals alive without rebuilding their cached sprite layer.
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < 26 && run.gems.length; i++) {
    const g = run.gems[(i * 47 + Math.floor(t / 2400) * 17) % run.gems.length];
    if (!g || g.dead || g.super || g.bomb || g.emerge > 0) continue;
    const pulse = Math.max(0, Math.sin(t * 0.0045 + g.x * 0.13 + g.y * 0.073));
    if (pulse < 0.82) continue;
    const light = (pulse - 0.82) / 0.18,
      x = g.x - 2,
      y = g.y - 3,
      reach = 2 + light * 3;
    ctx.globalAlpha = light * 0.85;
    ctx.strokeStyle = '#eaf5ff';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(x - reach, y);
    ctx.lineTo(x + reach, y);
    ctx.moveTo(x, y - reach);
    ctx.lineTo(x, y + reach);
    ctx.stroke();
    ctx.globalAlpha = light * 0.35;
    ctx.fillStyle = '#c5dcff';
    ctx.beginPath();
    ctx.arc(x, y, 1.5 + light, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  for (const r of run.rings) {
    if (r.well || r.armorBlock || r.spawnPulse || r.split) continue;
    if (r.glow) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = Math.min(1, r.life / 14);
      ctx.shadowBlur = 10 * view.DPR;
      ctx.shadowColor = ctx.strokeStyle = r.glow;
      ctx.beginPath();
      if (r.thorns) {
        const height = 22 * Math.sin((Math.PI * r.life) / 24);
        for (let x = 0; x < W; x += 15) {
          ctx.moveTo(x, view.FLOOR);
          ctx.lineTo(x + 9, view.FLOOR - height);
          ctx.lineTo(x + 15, view.FLOOR);
        }
      } else ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.lineWidth = 4;
      ctx.stroke();
      if (r.accent) {
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r * 0.72, 0, Math.PI * 2);
        ctx.strokeStyle = ctx.shadowColor = r.accent;
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
      continue;
    }
    if (!r.explosion) {
      ctx.globalAlpha = Math.min(1, r.life / (r.hit ? 10 : 18));
      ctx.strokeStyle = '#d1efff';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
      continue;
    }
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const fade = Math.min(1, r.life / 14);
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
    ctx.globalAlpha = fade * 0.25;
    ctx.strokeStyle = r.push ? '#3496bc' : '#ff4a16';
    ctx.lineWidth = 17;
    ctx.shadowColor = r.push ? '#27c9d5' : '#ff6600';
    ctx.shadowBlur = 22 * view.DPR;
    ctx.stroke();
    ctx.globalAlpha = fade * 0.6;
    ctx.strokeStyle = r.push ? '#56fff0' : '#ff973f';
    ctx.lineWidth = 7;
    ctx.shadowColor = r.push ? '#38ffe7' : '#ff9b36';
    ctx.shadowBlur = 12 * view.DPR;
    ctx.stroke();
    ctx.globalAlpha = fade;
    ctx.strokeStyle = r.push ? '#c3fff5' : '#fff0ad';
    ctx.lineWidth = 2.8;
    ctx.shadowColor = r.push ? '#89fff0' : '#ffd785';
    ctx.shadowBlur = 6 * view.DPR;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#fffdf0';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    const flash = Math.max(0, 1 - r.r / 20);
    if (flash > 0) {
      const burst = ctx.createRadialGradient(r.x, r.y, 0, r.x, r.y, 25);
      burst.addColorStop(0, 'rgba(255,255,230,' + flash * 0.85 + ')');
      burst.addColorStop(0.35, 'rgba(255,165,66,' + flash * 0.5 + ')');
      burst.addColorStop(1, 'rgba(255,80,0,0)');
      ctx.fillStyle = burst;
      ctx.globalAlpha = fade;
      ctx.beginPath();
      ctx.arc(r.x, r.y, 25, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  for (const s of run.shards) {
    ctx.save();
    const fade = Math.min(1, s.life / 10),
      twinkle = 0.7 + 0.3 * Math.sin(s.life * 1.3 + s.angle);
    ctx.globalAlpha = fade * 0.45;
    ctx.strokeStyle = s.c;
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    ctx.moveTo(s.x - s.vx * 1.3, s.y - s.vy * 1.3);
    ctx.lineTo(s.x, s.y);
    ctx.stroke();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle);
    const halo = window.COREBALL_GLOWS?.[s.t];
    ctx.globalAlpha = fade * 0.18;
    if (halo) ctx.drawImage(halo, -s.r * 1.7, -s.r * 1.7, s.r * 3.4, s.r * 3.4);
    ctx.globalAlpha = fade * twinkle;
    ctx.fillStyle = s.c;
    ctx.strokeStyle = '#fff9e9';
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(0, -s.r);
    ctx.lineTo(s.r * 0.65, 0);
    ctx.lineTo(0, s.r);
    ctx.lineTo(-s.r * 0.65, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (s.glint) {
      ctx.globalAlpha = fade * twinkle;
      ctx.fillStyle = '#fffdf3';
      const reach = s.r * 1.7;
      ctx.fillRect(-reach, -0.3, reach * 2, 0.6);
      ctx.fillRect(-0.3, -reach, 0.6, reach * 2);
    }
    ctx.restore();
  }
  ctx.globalAlpha = 1;

  drawProjectiles();
  for (const b of run.balls) {
    if (!b.live) continue;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const charge = Math.min(1, (b.bounceDamage || 0) / 3);
    const length = 4;
    for (let trail = length; trail > 0; trail--) {
      ctx.globalAlpha = 0.13 * (1 - trail / (length + 1));
      ctx.fillStyle = charge ? '#ffb342' : run.superLevels.homing ? '#b46bff' : '#ffb697';
      ctx.beginPath();
      ctx.arc(b.x - b.vx * trail, b.y - b.vy * trail, run.size * (1 - trail / (length + 2)), 0, 7);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (run.superLevels.homing) {
      ctx.shadowBlur = 8 * view.DPR;
      ctx.shadowColor = ctx.fillStyle = '#b46bff';
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.arc(b.x, b.y, run.size + 2, 0, Math.PI * 2);
      ctx.fill();
    }
    if (charge) {
      ctx.shadowBlur = (5 + 10 * charge) * view.DPR;
      ctx.shadowColor = ctx.strokeStyle = '#ffb342';
      ctx.globalAlpha = 0.35 + 0.65 * charge;
      ctx.lineWidth = 1 + 2 * charge;
      ctx.beginPath();
      ctx.arc(b.x, b.y, run.size + 1, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    drawOrb(b.x, b.y, run.size, (b.pierceRemaining || 0) > 0);
  }
  if (!run.active) {
    if (run.superLevels.twin) drawOrb(W - run.origin.x, run.origin.y, run.size);
    drawOrb(run.origin.x, run.origin.y, run.size);
    if (session.aim) {
      const { dx, dy } = shotDirection(session.aim);
      ctx.setLineDash([2, 6]);
      ctx.strokeStyle = '#ffe4cc';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(run.origin.x, run.origin.y);
      ctx.lineTo(run.origin.x + dx * aimLength(), run.origin.y + dy * aimLength());
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  for (const heal of run.healingTexts) {
    const u = 1 - heal.life / 72;
    ctx.save();
    ctx.globalAlpha = Math.min(1, heal.life / 22);
    ctx.textAlign = 'center';
    ctx.font = '850 ' + (22 + u * 3) + 'px system-ui';
    ctx.shadowColor = '#28ff83';
    ctx.shadowBlur = 12 * view.DPR;
    ctx.strokeStyle = '#063a20';
    ctx.lineWidth = 3;
    ctx.strokeText('+' + heal.amount, heal.x, heal.y - u * 39);
    ctx.fillStyle = '#b7ffcf';
    ctx.fillText('+' + heal.amount, heal.x, heal.y - u * 39);
    ctx.shadowBlur = 0;
    for (let n = 0; n < 4; n++) {
      ctx.globalAlpha = (heal.life / 72) * 0.5;
      ctx.fillStyle = '#a5ffcb';
      ctx.beginPath();
      ctx.arc(
        heal.x + Math.sin(n * 2 + u * 5) * (4 + u * 9),
        heal.y - u * 38 - n * 3,
        0.7,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
  renderLoot();
}
