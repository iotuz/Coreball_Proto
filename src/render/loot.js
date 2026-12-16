/* COREBALL engine module (split from the former single-file engine). */
import { run, view } from '../core/state.js';
import { W } from '../game/arena.js';
import { canvas } from './canvas.js';
import { $ } from '../ui/dom.js';

export const lootCanvas = $('lootfx');
export const lootCtx = lootCanvas.getContext('2d');

view.lootLayout = null;
view.lootWidth = 0;
view.lootHeight = 0;
view.lootDpr = 0;
view.walletFlash = 0;

export function syncLootLayout() {
  const board = canvas.getBoundingClientRect(),
    wallet = $('level').parentElement.getBoundingClientRect();
  if (!board.width || !board.height) return;
  view.lootLayout = {
    left: board.left,
    top: board.top,
    sx: board.width / W,
    sy: board.height / view.H,
    tx: wallet.left + wallet.width / 2,
    ty: wallet.top + wallet.height / 2,
  };
  const dpr = Math.min(3, window.devicePixelRatio || 1),
    width = window.innerWidth,
    height = window.innerHeight;
  if (width !== view.lootWidth || height !== view.lootHeight || dpr !== view.lootDpr) {
    view.lootWidth = width;
    view.lootHeight = height;
    view.lootDpr = dpr;
    lootCanvas.width = Math.round(width * dpr);
    lootCanvas.height = Math.round(height * dpr);
    lootCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
}

export const goldLoot = document.createElement('canvas');

goldLoot.width = goldLoot.height = 96;

export const goldCtx = goldLoot.getContext('2d');
export const goldHalo = goldCtx.createRadialGradient(48, 48, 2, 48, 48, 45);

goldHalo.addColorStop(0, 'rgba(255,236,139,.9)');

goldHalo.addColorStop(0.3, 'rgba(255,184,32,.55)');

goldHalo.addColorStop(1, 'rgba(255,141,0,0)');

goldCtx.fillStyle = goldHalo;

goldCtx.fillRect(0, 0, 96, 96);

export const goldFill = goldCtx.createLinearGradient(30, 22, 62, 72);

goldFill.addColorStop(0, '#fffbd1');

goldFill.addColorStop(0.3, '#ffe17b');

goldFill.addColorStop(0.55, '#ffba24');

goldFill.addColorStop(1, '#c67a00');

goldCtx.fillStyle = goldFill;

goldCtx.strokeStyle = '#fff3b2';

goldCtx.lineWidth = 2;

goldCtx.beginPath();

goldCtx.moveTo(48, 22);

goldCtx.lineTo(64, 43);

goldCtx.lineTo(48, 74);

goldCtx.lineTo(32, 43);

goldCtx.closePath();

goldCtx.fill();

goldCtx.stroke();

goldCtx.strokeStyle = '#fff9ce';

goldCtx.beginPath();

goldCtx.moveTo(48, 22);

goldCtx.lineTo(48, 74);

goldCtx.moveTo(32, 43);

goldCtx.lineTo(64, 43);

goldCtx.stroke();

export function renderLoot() {
  syncLootLayout();
  lootCtx.clearRect(0, 0, view.lootWidth, view.lootHeight);
  if (!view.lootLayout) return;
  const q = view.lootLayout;
  lootCtx.save();
  lootCtx.globalCompositeOperation = 'screen';
  for (const c of run.coins) {
    const x = q.left + c.x * q.sx,
      y = q.top + c.y * q.sy;
    if (c.px !== undefined) {
      const px = q.left + c.px * q.sx,
        py = q.top + c.py * q.sy;
      lootCtx.strokeStyle = '#ffd75c';
      lootCtx.globalAlpha = 0.6;
      lootCtx.lineWidth = 2;
      lootCtx.beginPath();
      lootCtx.moveTo(px, py);
      lootCtx.lineTo(x, y);
      lootCtx.stroke();
    }
    lootCtx.globalAlpha = 1;
    lootCtx.drawImage(goldLoot, x - 12, y - 12, 24, 24);
  }
  if (view.walletFlash > 0) {
    lootCtx.globalAlpha = view.walletFlash / 12;
    lootCtx.drawImage(goldLoot, q.tx - 24, q.ty - 24, 48, 48);
    view.walletFlash--;
  }
  lootCtx.restore();
}
