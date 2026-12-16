/* COREBALL engine module (split from the former single-file engine). */
import { emit } from '../core/events.js';
import { run, session, view } from '../core/state.js';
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
  run.balls = [];
  for (let i = 0; i < run.extra; i++) {
    let a = Math.max(
      -Math.PI + MIN_SHOT_ANGLE,
      Math.min(-MIN_SHOT_ANGLE, Math.atan2(dy, dx) + (i - (run.extra - 1) / 2) * 0.025),
    );
    run.balls.push({
      x: run.origin.x,
      y: run.origin.y,
      vx: Math.cos(a) * 5.6,
      vy: Math.sin(a) * 5.6,
      live: true,
      last: 0,
      pierceRemaining: modify('pierces', 0),
      piercedContacts: new Set(),
    });
  }
  run.active = true;
  run.shotFrames = 0;
  session.fastForward = false;
  session.fastNoHitMs = 0;
  session.aim = null;
  emit('shot', { balls: run.balls });
  update();
});

canvas.addEventListener('pointercancel', (e) => {
  if (session.aim && e.pointerId === session.aim.pointerId) session.aim = null;
});

canvas.addEventListener('lostpointercapture', (e) => {
  if (session.aim && e.pointerId === session.aim.pointerId) session.aim = null;
});
