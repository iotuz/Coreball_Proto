/* COREBALL engine module (split from the former single-file engine). */
import { reset } from '../game/run.js';
import { toggleFastForward } from '../app/loop.js';
import { $ } from './dom.js';
import { setupMusicFader } from './music-fader.js';

$('fastforward').onclick = toggleFastForward;

$('soundtest').onclick = () => window.COREBALL_AUDIO.preview();

setupMusicFader();

$('reset').onclick = reset;

$('again').onclick = reset;
