/* COREBALL engine module (split from the former single-file engine). */
import { view } from '../core/state.js';
import { gemRadius } from '../game/gems.js';
import { ctx } from './canvas.js';
import { drawBossOverlay } from './boss-effects.js';

export function drawBomb(g, t) {
  const pulse = 0.5 + 0.5 * Math.sin(t * 0.008 + g.x),
    r = 9;
  ctx.save();
  ctx.translate(g.x, g.y);
  const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, 18);
  halo.addColorStop(0, 'rgba(255,90,38,' + (0.16 + pulse * 0.16) + ')');
  halo.addColorStop(1, 'rgba(255,42,0,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#20140f';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(2, -7);
  ctx.quadraticCurveTo(5, -14, 10, -14);
  ctx.stroke();
  ctx.fillStyle = pulse > 0.7 ? '#fff0a3' : '#ff6b27';
  ctx.shadowColor = '#ff672b';
  ctx.shadowBlur = 5;
  ctx.beginPath();
  ctx.arc(10, -14, 2.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  const body = ctx.createRadialGradient(-3, -4, 1, 0, 0, r);
  body.addColorStop(0, '#8d98a5');
  body.addColorStop(0.22, '#3e4857');
  body.addColorStop(0.72, '#161b25');
  body.addColorStop(1, '#05080d');
  ctx.fillStyle = body;
  ctx.strokeStyle = '#aebdcb';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#d0dbe5';
  ctx.globalAlpha = 0.75;
  ctx.beginPath();
  ctx.arc(-3.1, -3.6, 1.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  if (g.pushBomb) drawPushMark(ctx, 0, 1);
  ctx.restore();
}

export function drawGoldBoss(g, t) {
  const level = g.bossLevel || 0,
    r = gemRadius(g),
    phase = t * 0.0022,
    petals = Math.min(10, 4 + level);
  ctx.save();
  ctx.translate(g.x, g.y);
  const aura = ctx.createRadialGradient(0, 0, r * 0.16, 0, 0, r * (1.65 + level * 0.05));
  aura.addColorStop(0, 'rgba(255,255,218,.72)');
  aura.addColorStop(0.28, 'rgba(255,214,78,' + (0.3 + level * 0.035) + ')');
  aura.addColorStop(1, 'rgba(255,126,0,0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, r * (1.65 + level * 0.05), 0, Math.PI * 2);
  ctx.fill();
  // Tiered crown geometry: facets, orbiting gold shards, then a dark metal halo.
  for (let i = 0; i < petals; i++) {
    const a = (i * Math.PI * 2) / petals + phase * (i % 2 ? 1 : -1) * 0.28,
      inner = r * 0.67,
      outer = r + (level > 2 ? 6 : 3) + Math.sin(phase * 2 + i) * 1.5;
    ctx.save();
    ctx.rotate(a);
    const metal = ctx.createLinearGradient(0, -outer, 0, -inner);
    metal.addColorStop(0, '#fff6b5');
    metal.addColorStop(0.35, '#eab33b');
    metal.addColorStop(1, '#80500c');
    ctx.fillStyle = metal;
    ctx.strokeStyle = '#fff0a2';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(-3, -inner);
    ctx.lineTo(0, -outer);
    ctx.lineTo(3, -inner);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  if (level >= 2) {
    ctx.strokeStyle = '#50320c';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#ffe47a';
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.9, phase, phase + Math.PI * 1.25);
    ctx.stroke();
  }
  const body = ctx.createRadialGradient(-r * 0.28, -r * 0.35, 1, 0, 0, r);
  body.addColorStop(0, '#fffde8');
  body.addColorStop(0.18, '#ffe991');
  body.addColorStop(0.48, '#d88a18');
  body.addColorStop(0.76, '#774008');
  body.addColorStop(1, '#281304');
  ctx.fillStyle = body;
  ctx.strokeStyle = '#fff3ae';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.94);
  ctx.lineTo(r * 0.72, -r * 0.22);
  ctx.lineTo(r * 0.52, r * 0.65);
  ctx.lineTo(0, r * 0.95);
  ctx.lineTo(-r * 0.58, r * 0.58);
  ctx.lineTo(-r * 0.74, -r * 0.22);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.strokeStyle = '#fff8c5';
  ctx.lineWidth = 0.7;
  ctx.globalAlpha = 0.7;
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.9);
  ctx.lineTo(0, r * 0.86);
  ctx.moveTo(-r * 0.7, -r * 0.2);
  ctx.lineTo(r * 0.68, -r * 0.2);
  ctx.moveTo(-r * 0.55, r * 0.58);
  ctx.lineTo(r * 0.52, r * 0.63);
  ctx.stroke();
  ctx.restore();
  for (let i = 0; i < Math.min(4, level + 1); i++) {
    const a = phase * 1.8 + (i * Math.PI * 2) / Math.min(4, level + 1),
      d = r * (1.12 + i * 0.06);
    ctx.fillStyle = '#fff8bd';
    ctx.globalAlpha = 0.65 + 0.25 * Math.sin(phase * 2 + i);
    ctx.beginPath();
    ctx.arc(Math.cos(a) * d, Math.sin(a) * d, 1.15, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  drawBossOverlay(g, r, t);
  ctx.font = '800 13px system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = '#301600';
  ctx.lineWidth = 3;
  ctx.strokeText(String(g.hp), 0, 0);
  ctx.fillStyle = '#fff9d9';
  ctx.fillText(String(g.hp), 0, 0);
  ctx.restore();
}

export function drawPushMark(target, x, y) {
  target.save();
  target.strokeStyle = '#b7fff0';
  target.shadowColor = '#39ebd9';
  target.shadowBlur = 5 * view.DPR;
  target.lineWidth = 1.5;
  target.lineCap = 'round';
  for (const offset of [-3, 2]) {
    target.beginPath();
    target.moveTo(x - 3, y + offset);
    target.lineTo(x, y + offset - 3);
    target.lineTo(x + 3, y + offset);
    target.stroke();
  }
  target.restore();
}
