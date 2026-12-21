/* COREBALL engine module (split from the former single-file engine). */
// Self-contained scripts that publish window.COREBALL_* APIs. Order matters.
import './render/gem-renderer.js';
import './render/gem-fallback.js';
import './render/crystals3d.js';
import './audio/audio.js';
// Engine modules, in their original evaluation order.
import './render/images.js';
import './render/canvas.js';
import './ui/dom.js';
import './game/config.js';
import './core/rng.js';
import './game/spawning.js';
import './game/combat.js';
import './audio/sfx.js';
import './game/balls.js';
import './game/physics.js';
import './game/placement.js';
import './game/run.js';
import './ui/hud.js';
import './ui/progression.js';
import './ui/ball-shop.js';
import './app/loop.js';
import './ui/controls.js';
import './ui/music-fader.js';
import './input/aim.js';
import './render/renderer.js';
import './render/gem-layer.js';
import './render/sprites.js';
import './render/loot.js';
import './render/gem-sprites.js';
import './game/effects.js';
import './app/updates.js';
import './game/super.js';
import './render/super.js';
import './game/perks.js';
import './ui/screens.js';
import './debug/globals.js';
import { reset } from './game/run.js';
import { frame } from './app/loop.js';
import { resumeAfterUpdate } from './app/updates.js';

// ?seed=123 replays a specific run (handy for bug reports and daily challenges).
const seedParam = Number(new URLSearchParams(location.search).get('seed'));
reset(seedParam);

resumeAfterUpdate();

requestAnimationFrame(frame);

// Offline support for the installed app (network-first, see sw.js). Skipped on local dev
// servers so a cached copy never hides the code you are editing.
const isLocalDev = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
if ('serviceWorker' in navigator && !isLocalDev) {
  window.addEventListener('load', () =>
    navigator.serviceWorker.register('./sw.js').catch(() => {}),
  );
}
