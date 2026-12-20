/* COREBALL engine module (split from the former single-file engine). */
import { emit } from '../core/events.js';
import { run, session, view } from '../core/state.js';
import { chance } from '../core/rng.js';
import { W } from '../game/arena.js';
import { modify } from '../game/perks.js';
import { unlockAudio } from '../audio/sfx.js';
import { canvas } from '../render/canvas.js';
import { update } from '../ui/hud.js';

export function coord(e) {
  const r = canvas.getBoundingClientRect();
  return { x: ((e.clientX - r.left) * W) / r.width, y: ((e.clientY - r.top) * view.H) / r.height };
}

export function aimPoint(p) {
  return { x: run.origin.x + p.x - session.aim.startX, y: run.origin.y + p.y - session.aim.startY };
}

export const MIN_SHOT_ANGLE = (2 * Math.PI) / 180;

export function shotDirection(p) {
  let dx = run.origin.x - p.x,
    dy = run.origin.y - p.y;
  if (Math.hypot(dx, dy) < 10) {
    dx = 0;
    dy = -1;
  }
  let mag = Math.hypot(dx, dy);
  dx /= mag;
  dy /= mag;
  if (dy > -Math.sin(MIN_SHOT_ANGLE)) {
    dx = (dx < 0 ? -1 : 1) * Math.cos(MIN_SHOT_ANGLE);
    dy = -Math.sin(MIN_SHOT_ANGLE);
  }
  return { dx, dy };
}

canvas.addEventListener('pointerdown', (e) => {
  unlockAudio();
  if (
    run.active ||
    run.ended ||
    session.superPaused ||
    session.shopOpen ||
    run.spawnFramesRemaining > 0 ||
    session.aim ||
    !e.isPrimary
  )
    return;
  const p = coord(e);
  canvas.setPointerCapture(e.pointerId);
  session.aim = {
    x: run.origin.x,
    y: run.origin.y,
    startX: p.x,
    startY: p.y,
    pointerId: e.pointerId,
  };
});

canvas.addEventListener('pointermove', (e) => {
  if (!session.aim || e.pointerId !== session.aim.pointerId) return;
  const p = aimPoint(coord(e));
  session.aim.x = p.x;
  session.aim.y = p.y;
});

canvas.addEventListener('pointerup', (e) => {
  if (!session.aim || run.active || run.ended || e.pointerId !== session.aim.pointerId) return;
  const p = aimPoint(coord(e)),
    { dx, dy } = shotDirection(p);
  launchVolley(dx, dy);
});

export function aimLength() {
  return 140 * (1 + run.bonus.aim);
}

export function launchVolley(dx, dy) {
  const lucky = run.bonus.lucky > 0 && chance(run.bonus.lucky);
  const count = run.extra * (lucky ? 2 : 1);

  if (lucky) run.rings.push({ ...run.origin, r: 3, life: 20, glow: '#32e8a6' });
  run.balls = [];
  launch(run.origin.x, dx, dy, count);
  run.active = true;
  run.shotFrames = 0;
  session.fastForward = false;
  session.fastNoHitMs = 0;
  session.aim = null;
  emit('shot', { balls: run.balls, dx, dy, launch });
  update();
}

function launch(x, dx, dy, count) {
  const speed = 5.6; // the 4× button in the corner is the only speed-up
  for (let i = 0; i < count; i++) {
    let a = Math.max(
      -Math.PI + MIN_SHOT_ANGLE,
      Math.min(-MIN_SHOT_ANGLE, Math.atan2(dy, dx) + (i - (count - 1) / 2) * 0.025),
    );
    run.balls.push({
      x,
      y: run.origin.y,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      live: true,
      last: 0,
      pierceRemaining: modify('pierces', 0),
      piercedContacts: new Set(),
    });
  }
}

canvas.addEventListener('pointercancel', (e) => {
  if (session.aim && e.pointerId === session.aim.pointerId) session.aim = null;
});

canvas.addEventListener('lostpointercapture', (e) => {
  if (session.aim && e.pointerId === session.aim.pointerId) session.aim = null;
});
