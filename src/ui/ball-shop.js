/* Ball shop: buy and equip ball skins with cores. Opens from the ◆ SHOP button in the bottom row
 * (any time, it pauses the game via session.superPaused) or from the game-over screen. Unlike the
 * level-up and boss-perk screens it can simply be closed; it won't open over one of those.
 */
import { on } from '../core/events.js';
import { run, session } from '../core/state.js';
import { SKINS } from '../meta/skins.js';
import { buySkin, equipSkin, owns, wallet } from '../meta/wallet.js';
import { drawSkin } from '../render/ball-skins.js';
import { playerOrb } from '../render/sprites.js';
import { RARITIES } from '../game/progression.js';
import { $ } from './dom.js';

const PREVIEW = 64; // preview canvas size in CSS px

function previewCanvas(id) {
  const c = document.createElement('canvas');
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  c.width = c.height = PREVIEW * dpr;
  c.style.width = c.style.height = PREVIEW + 'px';
  c.dataset.skin = id;
  c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
  return c;
}

function drawPreview(c, t) {
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, PREVIEW, PREVIEW);
  const r = 15;
  if (!drawSkin(ctx, c.dataset.skin, PREVIEW / 2, PREVIEW / 2, r, t))
    ctx.drawImage(playerOrb, PREVIEW / 2 - r * 2, PREVIEW / 2 - r * 2, r * 4, r * 4);
}

function render() {
  $('corebalance').textContent = wallet.cores;
  const cards = SKINS.map((skin) => {
    const button = document.createElement('button');
    button.type = 'button';
    const owned = owns(skin.id),
      equipped = wallet.equipped === skin.id,
      affordable = wallet.cores >= skin.price;
    button.className =
      'card ball-card rarity-' +
      RARITIES[skin.rarity].id +
      (equipped ? ' equipped' : '') +
      (!owned && !affordable ? ' locked' : '');
    const icon = document.createElement('span');
    icon.className = 'card-icon';
    icon.append(previewCanvas(skin.id));
    const parts = [
      ['card-rarity', RARITIES[skin.rarity].name],
      ['card-name', skin.name],
      ['card-effect', equipped ? '✓ EQUIPPED' : owned ? 'TAP TO EQUIP' : '◆ ' + skin.price],
      ['card-note', skin.blurb],
    ];
    button.append(icon);
    for (const [className, text] of parts) {
      const span = document.createElement('span');
      span.className = className;
      span.textContent = text;
      button.append(span);
    }
    button.onclick = () => {
      if (owned) equipSkin(skin.id);
      else if (buySkin(skin.id)) window.COREBALL_AUDIO?.playUpgrade?.();
    };
    return button;
  });
  $('ballcards').replaceChildren(...cards);
}

// Animate the previews only while the shop is open.
let frame = 0;
function animate(t) {
  if ($('ballshop').hidden) return;
  for (const c of $('ballcards').querySelectorAll('canvas')) drawPreview(c, t);
  frame = requestAnimationFrame(animate);
}

export function openBallShop() {
  if (session.shopOpen) return; // a level-up / boss-perk pick comes first
  session.aim = null;
  session.superPaused = true;
  render();
  $('ballshop').hidden = false;
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(animate);
}

export function closeBallShop() {
  $('ballshop').hidden = true;
  session.superPaused = false;
  cancelAnimationFrame(frame);
}

function showEarned() {
  $('coresearned').textContent =
    '+' + (run.coresEarned || 0) + ' CORES · BALANCE ◆ ' + wallet.cores;
}

$('openballs').onclick = openBallShop;
$('ballshopbtn').onclick = openBallShop;
$('closeballs').onclick = closeBallShop;
on('walletChanged', () => {
  if (!$('ballshop').hidden) render();
  showEarned();
});
on('runEnd', showEarned);
on('runStart', closeBallShop);
