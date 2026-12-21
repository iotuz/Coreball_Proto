import { on } from '../core/events.js';
import { view } from '../core/state.js';
import { cols } from '../game/config.js';
import { ctx } from './canvas.js';

const turn = Math.PI * 2;
const [, white, green, blue, purple, gold] = cols;

// Physics emits hit synchronously during the current ball's substeps, before it rebounds.
let currentBall;
const shieldHits = new WeakSet();
on('ballTick', ({ ball }) => (currentBall = ball));
on('hit', ({ gem, fromBall }) => {
  if (gem.bossType !== 'shielded') return;
  if (fromBall && currentBall?.y > gem.y) shieldHits.add(gem);
  else shieldHits.delete(gem);
});

function glow(color, width, blur, core = 0.75) {
  ctx.shadowColor = ctx.strokeStyle = color;
  ctx.shadowBlur = blur * view.DPR;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = white;
  ctx.lineWidth = core;
  ctx.stroke();
}

// Each edge pulls away from the same rotating shell when the armor breaks.
function shell(radius, t, breakage = 0) {
  ctx.rotate(t * 0.00032);
  ctx.beginPath();
  const half = radius / 2;
  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.rotate((turn * i) / 6);
    ctx.translate(0, (-radius * Math.sqrt(3)) / 2 - breakage * (i % 2 ? 31 : 21));
    ctx.rotate(breakage * (i % 2 ? 1.7 : -1.3));
    const length = half * (1 - 0.85 * breakage);
    if (breakage || i === 0) ctx.moveTo(-length, 0);
    ctx.lineTo(length, 0);
    ctx.restore();
  }
  if (!breakage) {
    ctx.closePath();
    ctx.fillStyle = blue + '24';
    ctx.fill();
  }
  glow(blue, 2.4, 7, breakage ? 1 : 0.75);
}

// Fixed branching fractures in local coordinates stay anchored as the boss descends.
const cracks = new Path2D(
  'M0 -25 L-4 -16 L2 -12 L-5 -3 L4 6 L-2 12 L3 17 L0 25 ' +
    'M2 -12 L9 -10 L11 -14 M-4 -16 L-10 -13 ' +
    'M-5 -3 L-12 4 L-16 2 M4 6 L12 4 L17 -3 M-2 12 L-10 10 L-14 15 M3 17 L10 18',
);

export function drawBossOverlay(g, r, t) {
  if (!g.bossType || g.bossType === 'plain') return;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.lineCap = ctx.lineJoin = 'round';
  if (g.bossType === 'spawner') {
    const phase = (t % 1550) / 1550;
    const beat = Math.max(0, Math.sin(phase * turn * 3)) ** 4;
    const pulse = beat * (phase < 0.33 ? 1 : phase < 0.66 ? 0.48 : 0);
    ctx.globalAlpha = 0.48 + 0.34 * pulse;
    ctx.beginPath();
    ctx.arc(0, 0, r + 2 + pulse * 2, 0, turn);
    glow(green, 4 + pulse * 2, 10 + pulse * 5);
  } else if (g.bossType === 'armored' && g.armored) {
    shell(r + 9, t);
  } else if (g.bossType === 'splitter') {
    const scale = r / 27;
    ctx.scale(g.x % 7 < 3 ? -scale : scale, scale);
    // A violet seam keeps the light distinct against the bright gold facets.
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = ctx.shadowColor = purple;
    ctx.shadowBlur = 6 * view.DPR;
    ctx.lineWidth = 3.6;
    ctx.stroke(cracks);
    ctx.globalCompositeOperation = 'screen';
    ctx.lineWidth = 0.85;
    ctx.strokeStyle = white;
    ctx.stroke(cracks);
  } else if (g.bossType === 'shielded') {
    const flash =
      g.hitFlash && shieldHits.has(g)
        ? (g.hitFlash / 10) * (0.6 + 0.4 * Math.cos(g.hitFlash * 1.6))
        : 0;
    const edge = r + 6;
    ctx.beginPath();
    ctx.arc(0, 0, edge, 0, Math.PI);
    const dome = ctx.createLinearGradient(0, 0, 0, edge);
    dome.addColorStop(0, gold + '00');
    dome.addColorStop(1, gold + '80');
    ctx.fillStyle = dome;
    ctx.fill();
    glow(gold, 4 + flash * 5, 9 + flash * 8, 1 + flash * 3);
  }
  ctx.restore();
}

export function drawBossBurst(r, t) {
  ctx.save();
  ctx.translate(r.x, r.y);
  ctx.globalCompositeOperation = 'screen';
  ctx.lineCap = ctx.lineJoin = 'round';
  if (r.armorBlock) {
    // Non-explosion rings grow by three units per tick.
    const age = 18 - r.life;
    ctx.globalAlpha = Math.min(1, r.life / 12);
    shell(r.r - age * 3 + 9, t, Math.max(0, (age - 3) / 15));
    if (age <= 3) {
      ctx.strokeStyle = ctx.fillStyle = white;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.globalAlpha = 0.32;
      ctx.fill();
    }
  } else {
    const p = 1 - r.life / (r.split ? 30 : 24);
    ctx.globalAlpha = Math.min(1, (1 - p) * 1.6);
    if (r.spawnPulse) {
      ctx.beginPath();
      ctx.arc(0, 0, r.r, 0, turn);
      glow(r.glow, 2.8, 8);
    }
    const count = r.split ? 12 : 7;
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      ctx.rotate(turn / count);
      const tip = r.r * (1 + 0.17 * Math.sin(i * 4 + 1));
      const size = (r.split ? 16 : 5) * (1 - p);
      ctx.moveTo(tip, 0);
      if (r.split) ctx.lineTo(tip - size * 0.7, size * 0.16);
      ctx.lineTo(tip - size, 0);
      if (r.split) ctx.closePath();
    }
    glow(r.glow, 2.6, 6);
  }
  ctx.restore();
}
