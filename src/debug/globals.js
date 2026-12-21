/* Debug bridge: exposes the engine on window under the names the old single-script engine
 * used as globals, so browser tests and console debugging keep working.
 * Functions/constants are copied; run/session/view fields are live accessors. */
import { run, session, view } from '../core/state.js';
import * as m0 from '../app/loop.js';
import * as m1 from '../app/updates.js';
import * as m2 from '../audio/sfx.js';
import * as m3 from '../core/events.js';
import * as m4 from '../core/rng.js';
import * as m5 from '../core/state.js';
import * as m6 from '../game/arena.js';
import * as m7 from '../game/balls.js';
import * as m8 from '../game/combat.js';
import * as m9 from '../game/config.js';
import * as mboss from '../game/bosses.js';
import * as mdiff from '../game/difficulty.js';
import * as m10 from '../game/effects.js';
import * as m11 from '../game/gems.js';
import * as m12 from '../game/perks.js';
import * as m13 from '../game/physics.js';
import * as m14 from '../game/placement.js';
import * as m15 from '../game/progression.js';
import * as m16 from '../game/run.js';
import * as m17 from '../game/spawning.js';
import * as m18 from '../game/super.js';
import * as m19 from '../input/aim.js';
import * as mbfx from '../render/boss-effects.js';
import * as m20 from '../render/canvas.js';
import * as m21 from '../render/gem-layer.js';
import * as m22 from '../render/gem-sprites.js';
import * as m23 from '../render/images.js';
import * as m24 from '../render/loot.js';
import * as m25 from '../render/renderer.js';
import * as m26 from '../render/sprites.js';
import * as m27 from '../render/super.js';
import * as m28 from '../ui/dom.js';
import * as m29 from '../ui/hud.js';
import * as m30 from '../ui/music-fader.js';
import * as m31 from '../ui/progression.js';
import * as mshop from '../ui/ball-shop.js';
import * as mskins from '../meta/skins.js';
import * as mwallet from '../meta/wallet.js';
import * as mballart from '../render/ball-skins.js';

const failed = [];
for (const mod of [
  m0,
  m1,
  m2,
  m3,
  m4,
  m5,
  m6,
  m7,
  m8,
  m9,
  mboss,
  mdiff,
  m10,
  m11,
  m12,
  m13,
  m14,
  m15,
  m16,
  m17,
  m18,
  m19,
  mbfx,
  m20,
  m21,
  m22,
  m23,
  m24,
  m25,
  m26,
  m27,
  m28,
  m29,
  m30,
  m31,
  mshop,
  mskins,
  mwallet,
  mballart,
])
  for (const [name, value] of Object.entries(mod)) window[name] = value;
for (const group of [run, session, view])
  for (const key of Object.keys(group)) {
    try {
      Object.defineProperty(window, key, {
        configurable: true,
        get: () => group[key],
        set: (v) => (group[key] = v),
      });
    } catch {
      failed.push(key);
    }
  }
window.COREBALL_STATE = { run, session, view };
if (failed.length) console.warn('COREBALL debug bridge could not expose', failed.join(', '));
