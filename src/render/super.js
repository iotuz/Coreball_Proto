/* COREBALL engine module (split from the former single-file engine). */
import { run, view } from '../core/state.js';
import { powerColor } from '../game/super.js';
import { ctx } from './canvas.js';
import { imgs } from './images.js';

export function drawProjectiles() {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.globalCompositeOperation = 'screen';
  for (const p of run.projectiles) {
    const color = p.storm ? '#36caff' : p.smart ? '#b46bff' : powerColor(p.damage);
    ctx.beginPath();
    ctx.moveTo(p.x - p.vx * 1.9, p.y - p.vy * 1.9);
    ctx.lineTo(p.x, p.y);
    ctx.globalAlpha = 0.45;
    ctx.shadowColor = color;
    ctx.shadowBlur = 10 * view.DPR;
    ctx.strokeStyle = color;
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 4 * view.DPR;
    if (p.smart || p.storm) ctx.strokeStyle = powerColor(p.storm ? run.superLevels.saw : p.damage);
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#f4fcff';
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }
  ctx.restore();
}

export function drawSaw(x, y, r, charged = true) {
  ctx.save();
  ctx.globalAlpha = charged ? 1 : 0.25;
  ctx.translate(x, y);
  ctx.rotate(run.shotFrames * 0.12);
  ctx.shadowColor = powerColor(run.superLevels.saw);
  ctx.shadowBlur = 5;
  ctx.fillStyle = powerColor(run.superLevels.saw);
  ctx.strokeStyle = '#eef4ff';
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  for (let i = 0; i < 48; i++) {
    const a = (i * Math.PI) / 24,
      rr = r * (i % 2 ? 1.3 : 1.65);
    ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawSuperCrystal(g, t) {
  ctx.save();
  ctx.translate(g.x, g.y);
  const pulse = Math.sin(t * 0.006),
    glow = ctx.createRadialGradient(0, 0, 3, 0, 0, 31);
  glow.addColorStop(0, '#fff3ffbb');
  glow.addColorStop(0.4, '#d778ff66');
  glow.addColorStop(1, '#b83cff00');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 31 + pulse * 2, 0, Math.PI * 2);
  ctx.fill();
  const fraction = Math.max(0, Math.min(1, g.hp / (g.maxHp || 15)));
  ctx.strokeStyle = '#d4a0ff25';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 21, 0, Math.PI * 2);
  ctx.stroke();
  if (fraction > 0) {
    ctx.strokeStyle = '#f0caff';
    ctx.shadowColor = '#d069ff';
    ctx.shadowBlur = 8;
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, 21, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * fraction);
    ctx.stroke();
  }
  ctx.shadowColor = '#dc90ff';
  ctx.shadowBlur = 12 + pulse * 3;
  const drawn3D = window.COREBALL_GREY3D?.drawCrystal(ctx, { ...g, variant: 3 }, t, 0, 0, 13);
  const gem = imgs['crystal4-3'];
  if (!drawn3D && gem && (gem instanceof HTMLCanvasElement || (gem.complete && gem.naturalWidth)))
    ctx.drawImage(gem, -15, -15, 30, 30);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 8px system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = '#180b32';
  ctx.lineWidth = 2;
  ctx.strokeText(String(Math.max(0, g.hp)), 0, 0);
  ctx.fillText(String(Math.max(0, g.hp)), 0, 0);
  ctx.restore();
}
