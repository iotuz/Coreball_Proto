/* COREBALL engine module (split from the former single-file engine). */
import { run, session, view } from '../core/state.js';
import { CEILING, W } from '../game/arena.js';
import { launchY } from '../game/balls.js';
import { cols } from '../game/config.js';
import { gemRadius, jewelTier } from '../game/gems.js';
import { railAboveLaunchZone } from '../game/placement.js';
import { resolveRailOverlaps } from '../game/spawning.js';
import { arenaHeight, canvas, ctx, displayScale } from './canvas.js';
import { imgs } from './images.js';
import { $ } from '../ui/dom.js';

view.gemLayerDirty = true;

imgs.bomb.onload = () => (view.gemLayerDirty = true);

export const gemLayer = document.createElement('canvas');

gemLayer.width = canvas.width;

gemLayer.height = canvas.height;

export const gemCtx = gemLayer.getContext('2d');

gemCtx.setTransform(view.DPR, 0, 0, view.DPR, 0, 0);

gemCtx.imageSmoothingEnabled = true;

gemCtx.imageSmoothingQuality = 'high';

export function resizeRenderSurface() {
  const next = displayScale(),
    nextHeight = arenaHeight();
  if (Math.abs(next - view.DPR) < 0.01 && Math.abs(nextHeight - view.H) < 0.1) return;
  const previousFloor = view.FLOOR;
  view.H = nextHeight;
  view.FLOOR = view.H - 24;
  const stretch = (view.FLOOR - CEILING) / (previousFloor - CEILING);
  for (const list of [
    run.gems,
    run.rails,
    run.balls,
    run.shards,
    run.coins,
    run.rings,
    run.projectiles,
  ])
    for (const item of list) item.y = CEILING + (item.y - CEILING) * stretch;
  for (const g of run.gems)
    if (!g.dead)
      g.y = Math.max(CEILING + gemRadius(g) + 2, Math.min(view.FLOOR - gemRadius(g) - 2, g.y));
  if (run.origin) run.origin.y = launchY();
  session.aim = null;
  run.rails = run.rails.filter(railAboveLaunchZone);
  resolveRailOverlaps();
  view.DPR = next;
  canvas.width = Math.round(W * view.DPR);
  canvas.height = Math.round(view.H * view.DPR);
  ctx.setTransform(view.DPR, 0, 0, view.DPR, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  gemLayer.width = canvas.width;
  gemLayer.height = canvas.height;
  gemCtx.setTransform(view.DPR, 0, 0, view.DPR, 0, 0);
  gemCtx.imageSmoothingEnabled = true;
  gemCtx.imageSmoothingQuality = 'high';
  view.gemLayerDirty = true;
}

window.addEventListener('resize', resizeRenderSurface);

if ('ResizeObserver' in window) {
  const renderObserver = new ResizeObserver(resizeRenderSurface);
  renderObserver.observe(canvas);
}

window.COREBALL_ART_READY.then(() => {
  view.gemLayerDirty = true;
  for (const id of ['supericon', 'supermenuicon']) {
    const c = $(id);
    if (!c) continue;
    const icon = c.getContext('2d');
    icon.clearRect(0, 0, 96, 96);
    icon.shadowColor = '#d078ff';
    icon.shadowBlur = 12;
    icon.drawImage(imgs['crystal4-3'], 15, 15, 66, 66);
  }
});

export function greyUses3D(g) {
  return false;
}

export function drawLivingGem(g, t) {
  if (g.dead || g.boss || g.super || g.bomb || g.emerge > 0) return;
  const im = imgs['crystal' + jewelTier(g) + '-' + g.variant];
  if (!im) return;
  const phase = g.phase ?? g.x * 0.13 + g.y * 0.07,
    breath = 1 + Math.sin(t * 0.00135 + phase) * 0.035,
    tilt = Math.sin(t * 0.0007 + phase) * 0.075,
    s = 22 * breath,
    y = g.y + Math.cos(t * 0.00115 + phase) * 0.65;
  ctx.save();
  ctx.translate(g.x, y);
  ctx.rotate(tilt);
  ctx.drawImage(im, -s / 2, -s / 2, s, s);
  if (g.hitFlash > 0) {
    const flash = g.hitFlash / 10;
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = flash * 0.72;
    ctx.strokeStyle = '#fffdf1';
    ctx.shadowColor = cols[jewelTier(g)];
    ctx.shadowBlur = 8;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(-s * 0.26, -s * 0.2);
    ctx.lineTo(0, s * 0.3);
    ctx.lineTo(s * 0.23, -s * 0.28);
    ctx.moveTo(-s * 0.3, s * 0.04);
    ctx.lineTo(s * 0.3, s * 0.04);
    ctx.stroke();
  }
  ctx.restore();
}

export const bombAura = document.createElement('canvas');

bombAura.width = bombAura.height = 128;

export const auraCtx = bombAura.getContext('2d');
export const darkAura = auraCtx.createRadialGradient(64, 64, 12, 64, 64, 64);

darkAura.addColorStop(0, 'rgba(0,0,0,.98)');

darkAura.addColorStop(0.42, 'rgba(0,0,0,.9)');

darkAura.addColorStop(0.72, 'rgba(0,0,0,.55)');

darkAura.addColorStop(1, 'rgba(0,0,0,0)');

auraCtx.fillStyle = darkAura;

auraCtx.fillRect(0, 0, 128, 128);

export function rebuildGemLayer() {
  gemCtx.clearRect(0, 0, W, view.H);
  gemCtx.save();
  gemCtx.globalCompositeOperation = 'screen';
  for (const g of run.gems) {
    if (g.dead || g.boss || g.super || g.bomb || g.emerge > 0) continue;
    const tier = jewelTier(g),
      halo = window.COREBALL_GLOWS?.[tier];
    gemCtx.globalCompositeOperation = tier >= 8 ? 'source-over' : 'screen';
    gemCtx.globalAlpha = greyUses3D(g) ? (tier === 0 ? 0.62 : tier === 1 ? 0.85 : 0.78) : 1;
    if (halo) {
      const radius = tier >= 8 ? 18 : 16;
      gemCtx.drawImage(halo, g.x - radius, g.y - radius, radius * 2, radius * 2);
    }
  }
  gemCtx.restore();
  for (const g of run.gems)
    if (g.bomb && !g.dead && !g.emerge) gemCtx.drawImage(bombAura, g.x - 20, g.y - 20, 40, 40);
  view.gemLayerDirty = false;
}
