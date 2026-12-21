/* Ball skin art. BALL_ART[id](ctx, x, y, r, t) draws one ball of radius r centred on (x, y) at time t
 * (ms). It is used for the balls in play, the ball waiting at the launcher, and the previews in the
 * ball shop. The classic skin has no entry: it keeps the original orb (render/sprites.js drawOrb).
 *
 * Every skin in meta/skins.js needs an entry here. Keep each one cheap: it runs for every ball,
 * every frame.
 */
import { view } from '../core/state.js';

const TAU = Math.PI * 2;
const white = '#ffffff',
  ice = '#36caff',
  violet = '#b46bff',
  gold = '#ffb342';

// Work in local units (radius 100). Only the cached layers pay for gradients and blur.
function stops(g, colors) {
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}

function disc(c, x, y, radius, color) {
  c.beginPath();
  c.arc(x, y, radius, 0, TAU);
  c.fillStyle = color;
  c.fill();
}

function bloom(c, x, y, radius, color) {
  disc(
    c,
    x,
    y,
    radius,
    stops(c.createRadialGradient(x, y, 0, x, y, radius), [color, color.slice(0, 7) + '00']),
  );
}

function stroke(c, path, color, width) {
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke(path);
}

function spark(c, x, y, r) {
  c.fillStyle = white;
  c.beginPath();
  c.moveTo(x, y - r);
  c.quadraticCurveTo(x, y, x + r * 0.8, y);
  c.quadraticCurveTo(x, y, x, y + r);
  c.quadraticCurveTo(x, y, x - r * 0.8, y);
  c.quadraticCurveTo(x, y, x, y - r);
  c.fill();
}

function orb(c, colors, x = -35, y = -40) {
  disc(c, 0, 0, 100, stops(c.createRadialGradient(x, y, 0, 0, 0, 100), colors));
}

function layer(size, paint, snapshot = false) {
  const side = Math.round(size * 3.6);
  // Flatten complex sprites once so drawing them never replays their paths or gradients.
  const bitmap =
    snapshot &&
    typeof OffscreenCanvas !== 'undefined' &&
    OffscreenCanvas.prototype.transferToImageBitmap;
  const canvas = bitmap ? new OffscreenCanvas(side, side) : document.createElement('canvas');
  if (!bitmap) canvas.width = canvas.height = side;
  const c = canvas.getContext('2d');
  c.translate(canvas.width / 2, canvas.height / 2);
  c.scale(size / 100, size / 100);
  c.lineJoin = c.lineCap = 'round';
  paint(c);
  return bitmap ? canvas.transferToImageBitmap() : canvas;
}

function skin(color, paint, animate, { overlay, rotation } = {}) {
  const cache = new Map();
  return (ctx, x, y, r, t) => {
    const dpr = view.DPR || 1;
    const size = Math.min(64, Math.max(16, Math.ceil((r * dpr) / 8) * 8));
    let sprites = cache.get(size);
    if (!sprites) {
      const base = layer(
        size,
        (c) => {
          bloom(c, 0, 0, 178, color + 'bf');
          c.shadowColor = color;
          c.shadowBlur = Math.min(6 * dpr, size * 0.42);
          disc(c, 0, 0, 97, color);
          c.shadowBlur = 0;
          paint(c);
        },
        !!rotation,
      );
      sprites = { base, accent: overlay && layer(size, overlay) };
      cache.set(size, sprites);
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(r / 100, r / 100);
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';
    ctx.globalCompositeOperation = 'source-over';
    if (rotation) ctx.rotate(rotation(t));
    ctx.drawImage(sprites.base, -180, -180, 360, 360);
    if (animate) {
      ctx.globalCompositeOperation = 'screen';
      animate(ctx, t, sprites.accent);
    }
    ctx.restore();
  };
}

function frost(c) {
  orb(c, [white, '#e1fcff', '#a2eaff', '#55baff', '#e8eef7']);
  c.fillStyle = '#ffffff99';
  c.fill(new Path2D('M-87 -44L-15 -90L-47 -25L10 15Z M10 15L65 -69L93 12Z M-59 70L10 15L28 91Z'));
  c.fillStyle = '#3484d955';
  c.fill(new Path2D('M-87 -44L-59 70L-34 7Z M-15 -90L10 15L35 -51Z M28 91L93 12L49 36Z'));
  stroke(
    c,
    new Path2D('M-87 -44L10 15L65 -69M-59 70L10 15L93 12M-15 -90L10 15L28 91'),
    '#ffffffcc',
    4,
  );
}

function toxic(c) {
  orb(c, ['#deff83', '#83fb29', '#3fe08a', '#008c49', '#32e8a6'], -18, 42);
  bloom(c, 8, 105, 58, '#78ff4399');
  c.fillStyle = '#ffffffc9';
  c.fill(new Path2D('M-78 -29C-63 -83 -4 -97 30 -73Q-41 -67 -78 -29'));
  disc(c, -56, -49, 10, white);
  stroke(c, new Path2D('M59 49Q41 71 8 77'), '#d7ff80', 7);
}

function bubbles(c, t) {
  c.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 4; i++) {
    const u = (t / 2800 + i * 0.27) % 1;
    const x = (i % 2 ? 34 : -32) + 13 * Math.sin(u * 5 + i * 4);
    const y = 65 - 129 * u;
    const r = (i % 2 ? 13 : 19) * Math.sin(Math.PI * u);
    disc(c, x, y, r, '#00673ca6');
    disc(c, x, y + r * 0.17, r * 0.77, '#99ff51');
    disc(c, x - r * 0.28, y - r * 0.39, r * 0.27, white);
  }
}

function ember(c) {
  orb(c, ['#864339', '#442132', '#1a1025', '#421829', '#ff5a1f']);
  const cracks = new Path2D(
    'M-96 -12L-48 5L-15 -20L19 9L63 -15L95 -8M-15 -20L-7 -61L-33 -93M19 9L6 46L35 91M6 46L-40 57L-60 78M63 -15L52 -51L68 -70',
  );
  stroke(c, cracks, '#ff4014', 16);
  stroke(c, cracks, gold, 7);
  stroke(c, cracks, '#fffada', 3);
  bloom(c, 16, 6, 40, '#ff9b27bc');
}

function flames(c, t) {
  for (let i = -1; i <= 1; i++) {
    const x = i * 48,
      y = -85 + Math.abs(i) * 16;
    const h = 57 + 16 * Math.sin(t * 0.017 + i * 3.9) - Math.abs(i) * 14;
    const tip = x + 14 * Math.sin(t * 0.024 + i);
    c.beginPath();
    c.moveTo(x - 25, y + 9);
    c.bezierCurveTo(x - 28, y - 20, tip + 9, y - h * 0.5, tip, y - h);
    c.bezierCurveTo(tip + 28, y - h * 0.45, x + 32, y - 17, x + 19, y + 10);
    c.fillStyle = '#ff571b';
    c.fill();
    disc(c, x, y - 6, 13, '#ffbf35');
  }
}

function plasma(c) {
  orb(c, [white, white, '#a8faff', ice, '#2442f8', '#3ea6ff'], 0, 0);
  c.globalCompositeOperation = 'screen';
  c.beginPath();
  for (let i = 0; i < 3; i++) {
    c.rotate(TAU / 3);
    c.moveTo(-80, -47);
    c.lineTo(-45, -112);
    c.lineTo(-28, -94);
    c.lineTo(6, -135 - 14 * Math.sin((TAU * i) / 3));
    c.lineTo(23, -106);
    c.lineTo(47, -114);
    c.lineTo(68, -62);
  }
  c.strokeStyle = '#3ea6ff';
  c.lineWidth = 15;
  c.stroke();
  c.strokeStyle = white;
  c.lineWidth = 6;
  c.stroke();
}

function prism(c) {
  orb(c, ['#e8eef7', violet, '#5134ca']);
  const colors = [ice, '#32e8a6', gold, '#ff4b82', violet, '#3e6bff'];
  for (const color of colors) {
    c.fillStyle = color;
    c.fill(new Path2D('M0 -100L50 -86L87 -50L42 -24L0 -49Z'));
    c.fillStyle = '#ffffff88';
    c.fill(new Path2D('M0 -100L50 -86L0 -49Z'));
    c.fillStyle = '#29006073';
    c.fill(new Path2D('M50 -86L87 -50L42 -24Z'));
    stroke(c, new Path2D('M0 -100L0 -49L42 -24'), '#ffffffaa', 3);
    c.rotate(TAU / 6);
  }
  c.fillStyle = '#ffffffaa';
  c.fill(new Path2D('M-42 -24L0 -49L42 -24L-42 24Z'));
}

function rotateAccent(c, t, accent) {
  c.rotate(t * 0.00065);
  c.drawImage(accent, -180, -180, 360, 360);
}

function spectrum(c) {
  const g = c.createConicGradient(0, 0, 0);
  stops(g, ['#ff4b82aa', '#ffb342aa', '#32e8a699', '#36caffaa', '#b46bff99', '#ff4b82aa']);
  disc(c, 0, 0, 98, g);
  bloom(c, 55, -48, 42, white);
  spark(c, 55, -48, 34);
}

function voidCore(c) {
  orb(c, ['#030112', '#030112', '#050014', '#110524', '#48208d', violet], 0, 0);
  disc(c, 0, 0, 86, '#040111');
  stroke(c, new Path2D('M-86 0A86 86 0 0 1 86 0'), '#f2deff', 6);
}

function ring(c) {
  const p = new Path2D('M-89 -27C-240 4 -104 41 0 41S240 4 89 -27');
  stroke(c, p, '#7227ee99', 26);
  stroke(c, p, violet, 12);
  stroke(c, p, white, 4);
  bloom(c, 120, 21, 34, '#ffd7ff');
  spark(c, 120, 21, 21);
}

function galaxy(c) {
  orb(c, ['#531595', '#24105e', '#0f0644', '#3920aa', '#b46bff'], 0, 0);
  c.globalCompositeOperation = 'screen';
  for (const color of ['#ff4b82', '#36caff']) {
    for (let i = 0; i < 55; i++) {
      const u = i / 55,
        a = 4.5 * u;
      bloom(c, 76 * u * Math.cos(a), 76 * u * Math.sin(a), 26 - 10 * u, color + '58');
    }
    c.rotate(Math.PI);
  }
  for (let i = 1; i <= 36; i++) {
    const a = i * 2.4,
      r = 15 + 79 * Math.sqrt(i / 36);
    disc(c, r * Math.cos(a), r * Math.sin(a), i % 4 ? 1.9 : 3.5, white);
  }
  bloom(c, 0, 0, 35, '#ffd1fa');
  spark(c, 0, 0, 28);
  spark(c, -55, -37, 14);
  spark(c, 57, 38, 19);
}

function golden(c) {
  orb(c, ['#fffcd4', '#ffe571', gold, '#ad5106', '#ffe675']);
  const metal = stops(c.createLinearGradient(-25, -85, 25, 90), [
    '#ffb342',
    '#fffab5',
    '#ffc52b',
    '#a34204',
    '#ffb342',
    '#fff394',
  ]);
  disc(c, 0, 0, 89, metal);
  c.fillStyle = '#fff9b782';
  c.fill(new Path2D('M-87 -7Q-33 10 76 -45Q-12 20 -87 15'));
  bloom(c, -45, -52, 46, white);
  disc(c, -45, -52, 12, white);
  spark(c, -45, -52, 44);
  stroke(c, new Path2D('M-79 22Q-60 73 1 82'), '#fff5b9', 5);
}

function shine(c, t) {
  const phase = (t % 3400) / 3400;
  spark(c, -65, -68, 27 + 16 * Math.cos(phase * TAU));
  spark(c, 70, 62, 18 - 10 * Math.cos(phase * TAU));
  if (phase > 0.45) return;
  c.rotate(0.42);
  const x = (phase / 0.45) * 200 - 100;
  const h = Math.sqrt(Math.max(0, 10000 - x * x));
  c.beginPath();
  c.moveTo(x, -h);
  c.quadraticCurveTo(x + h * 0.38, 0, x, h);
  c.quadraticCurveTo(x - h * 0.38, 0, x, -h);
  c.fillStyle = '#fff4a75e';
  c.fill();
  c.fillStyle = '#ffffffb3';
  c.fillRect(x - h * 0.04, -h, h * 0.08, h * 2);
  spark(c, x, -h, 0.36 * h);
}

export const BALL_ART = {
  frost: skin(ice, frost, (c, t) => {
    spark(c, -57, -62, 26 + 13 * Math.sin(t * 0.005));
    spark(c, 76, 23, 20 + 10 * Math.cos(t * 0.006));
    spark(c, -81, 48, 13 + 7 * Math.cos(t * 0.004));
  }),
  toxic: skin('#3fe08a', toxic, bubbles),
  ember: skin('#ff5a1f', ember, flames),
  plasma: skin('#3ea6ff', plasma, null, {
    // Swap the three unequal bolt heights each tick while advancing the arc pattern.
    rotation: (t) => Math.floor(t / 85) * (0.29 + TAU / 3),
  }),
  prism: skin(violet, prism, rotateAccent, { overlay: spectrum }),
  void: skin(violet, voidCore, rotateAccent, { overlay: ring }),
  nebula: skin('#924aff', galaxy, null, { rotation: (t) => t * 0.00048 }),
  golden: skin(gold, golden, shine),
};

/** Draw skin `id`; returns false when it has no art (the caller draws the classic orb). */
export function drawSkin(ctx, id, x, y, r, t = performance.now()) {
  const art = BALL_ART[id];
  if (!art) return false;
  art(ctx, x, y, r, t);
  return true;
}
