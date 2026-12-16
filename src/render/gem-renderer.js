/* Fal-generated, individually cut game gemstones. 2D art with a 3D finish. */
(() => {
  'use strict';
  window.COREBALL_USE_FAL_GEMS = true;
  const size = 128;
  const edgeColors = [
    [128, 164, 201],
    [232, 247, 255],
    [57, 255, 183],
    [76, 196, 255],
    [188, 124, 255],
    [255, 193, 92],
    [255, 112, 167],
    [134, 117, 177],
    [208, 222, 240],
    [245, 190, 80],
  ];
  // This order is gameplay language: grey, white, green, blue, purple, orange,
  // red, then black/high-threat variants. Shape varies independently of HP.
  const tierColors = [
    [0.52, 0.59, 0.67],
    [1, 1, 1],
    [0.08, 0.88, 0.58],
    [0.05, 0.59, 1],
    [0.66, 0.24, 1],
    [1, 0.62, 0.13],
    [1, 0.16, 0.47],
    [0.29, 0.25, 0.39],
    [0.07, 0.08, 0.12],
    [0.025, 0.02, 0.04],
  ];
  const names = [
    'white-diamond',
    'sapphire-diamond',
    'amethyst-round',
    'ruby-pear',
    'champagne-round',
    'ice-emerald',
  ];
  const variants = [
    [0, 1, 2, 5],
    [0, 1, 5, 4],
    [1, 5, 0, 2],
    [1, 5, 2, 0],
    [2, 3, 1, 5],
    [4, 3, 2, 0],
    [3, 4, 2, 1],
    [2, 4, 3, 5],
    [0, 1, 2, 5],
    [4, 3, 2, 0],
  ];
  window.COREBALL_GLOWS = edgeColors.map((color) => {
    const c = document.createElement('canvas');
    c.width = c.height = 96;
    const ctx = c.getContext('2d'),
      rgb = color.join(','),
      light = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
    light.addColorStop(0, 'rgba(' + rgb + ',.12)');
    light.addColorStop(0.38, 'rgba(' + rgb + ',.44)');
    light.addColorStop(0.64, 'rgba(' + rgb + ',.22)');
    light.addColorStop(1, 'rgba(' + rgb + ',0)');
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, 96, 96);
    return c;
  });
  window.COREBALL_JEWELS = Array.from({ length: 10 }, () =>
    Array.from({ length: 4 }, () => {
      const c = document.createElement('canvas');
      c.width = c.height = size;
      return c;
    }),
  );
  function load(src) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Could not load ' + src));
      image.src = src;
    });
  }
  function drawContained(ctx, image) {
    const scale = Math.min(112 / image.naturalWidth, 112 / image.naturalHeight),
      w = image.naturalWidth * scale,
      h = image.naturalHeight * scale;
    ctx.drawImage(image, (size - w) / 2, (size - h) / 2, w, h);
  }
  function drawTintedGem(ctx, image, tier) {
    const source = document.createElement('canvas');
    source.width = source.height = size;
    const sourceCtx = source.getContext('2d', { willReadFrequently: true });
    drawContained(sourceCtx, image);
    const pixels = sourceCtx.getImageData(0, 0, size, size),
      out = ctx.createImageData(size, size),
      tone = tierColors[tier];
    for (let i = 0; i < pixels.data.length; i += 4) {
      const alpha = pixels.data[i + 3];
      if (!alpha) continue;
      const light =
        (pixels.data[i] * 0.25 + pixels.data[i + 1] * 0.55 + pixels.data[i + 2] * 0.2) / 255;
      const highlight = Math.pow(Math.max(0, (light - 0.66) / 0.34), 0.72);
      for (let channel = 0; channel < 3; channel++) {
        const coloured = tone[channel] * (0.12 + 0.98 * Math.pow(light, 0.78));
        out.data[i + channel] = Math.round(255 * (coloured * (1 - highlight) + highlight));
      }
      out.data[i + 3] = alpha;
    }
    ctx.putImageData(out, 0, 0);
  }
  window.COREBALL_ART_READY = Promise.all(
    names.map((name) => load('./assets/fal-gems/cutouts/' + name + '.png')),
  )
    .then((images) => {
      for (let tier = 0; tier < window.COREBALL_JEWELS.length; tier++)
        for (let variant = 0; variant < 4; variant++) {
          const canvas = window.COREBALL_JEWELS[tier][variant],
            ctx = canvas.getContext('2d'),
            color = edgeColors[tier];
          const gem = images[variants[tier][variant]];
          ctx.clearRect(0, 0, size, size);
          ctx.save();
          ctx.shadowColor = 'rgb(' + color.join(',') + ')';
          ctx.shadowBlur = 13;
          drawTintedGem(ctx, gem, tier);
          ctx.restore();
          drawTintedGem(ctx, gem, tier);
        }
    })
    .catch((error) => {
      console.error(error);
      throw error;
    });
})();
