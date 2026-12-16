/* COREBALL engine module (split from the former single-file engine). */
import { view } from '../core/state.js';
import { W } from '../game/arena.js';

export const canvas = document.getElementById('game');
export const ctx = canvas.getContext('2d', { alpha: true });

export function displayScale() {
  const width = canvas.getBoundingClientRect().width || 360;
  return Math.min(4.5, Math.max(1, ((window.devicePixelRatio || 1) * width) / 360));
}

export function arenaHeight() {
  const r = canvas.getBoundingClientRect();
  return r.width && r.height ? (W * r.height) / r.width : 485;
}

view.H = arenaHeight();
view.FLOOR = view.H - 24;

view.DPR = displayScale();

canvas.width = Math.round(360 * view.DPR);

canvas.height = Math.round(view.H * view.DPR);

ctx.setTransform(view.DPR, 0, 0, view.DPR, 0, 0);

ctx.imageSmoothingEnabled = true;

ctx.imageSmoothingQuality = 'high';
