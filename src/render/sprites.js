/* COREBALL engine module (split from the former single-file engine). */
import { run } from '../core/state.js';
import { ctx } from './canvas.js';
import { drawSaw } from './super.js';
import { drawSkin } from './ball-skins.js';
import { wallet } from '../meta/wallet.js';

export const railTexture = new Image();

railTexture.src = './assets/rail-v9.svg';

export const orbTexture = new Image();

orbTexture.src = './assets/orb-v9.png';

export const playerOrb = document.createElement('canvas');

playerOrb.width = playerOrb.height = 128;

export const po = playerOrb.getContext('2d');
export const poHalo = po.createRadialGradient(64, 64, 30, 64, 64, 64);

poHalo.addColorStop(0, 'rgba(255,118,85,.38)');

poHalo.addColorStop(0.4, 'rgba(255,118,85,.16)');

poHalo.addColorStop(1, 'rgba(255,118,85,0)');

po.fillStyle = poHalo;

po.fillRect(0, 0, 128, 128);

po.beginPath();

po.arc(64, 64, 34, 0, Math.PI * 2);

po.fillStyle = '#24131b';

po.fill();

export const poBody = po.createRadialGradient(52, 48, 2, 64, 64, 33);

poBody.addColorStop(0, '#ffffff');

poBody.addColorStop(0.48, '#fff9ed');

poBody.addColorStop(0.78, '#ffd7c3');

poBody.addColorStop(1, '#f46d50');

po.fillStyle = poBody;

po.strokeStyle = '#ff956e';

po.lineWidth = 3;

po.beginPath();

po.arc(64, 64, 31, 0, Math.PI * 2);

po.fill();

po.stroke();

po.fillStyle = '#ffffff';

po.beginPath();

po.arc(53, 51, 7, 0, Math.PI * 2);

po.fill();

export function drawOrb(x, y, r, charged = true) {
  if (run.superLevels.saw) drawSaw(x, y, r, charged);
  if (drawSkin(ctx, wallet.equipped, x, y, r)) return; // ball shop skin (render/ball-skins.js)
  if (!window.COREBALL_GREY3D?.drawSphere(ctx, x, y, r, 'ball'))
    ctx.drawImage(playerOrb, x - r * 2, y - r * 2, r * 4, r * 4);
}
