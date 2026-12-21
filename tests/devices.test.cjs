/* Phone checks: iPhone (WebKit, Safari's engine) and Android (Chromium) screen presets.
 *
 *   npm run test:devices
 *
 * Per device: the page loads without errors, nothing scrolls sideways or down, every control
 * is on screen, the canvas renders at device resolution, a drag fires a shot, and
 * tapping UPGRADE opens the shop.
 *
 * WebKit needs extra system libraries on Linux (`sudo npx playwright install-deps webkit`).
 * Without them the iPhone presets run in Chromium instead, with a warning, so the layout is
 * still covered; set COREBALL_REQUIRE_WEBKIT=1 to make that a failure instead.
 * Set COREBALL_SCREENSHOT_DIR=some/folder to save one screenshot per device.
 */
const { chromium, webkit, devices } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { serve } = require('./static-server.cjs');

const DEVICES = ['iPhone SE', 'iPhone 13', 'iPhone 15 Pro Max', 'Pixel 7', 'Galaxy S9+'];
const CONTROLS = ['fastforward', 'gray3d', 'soundtest', 'music', 'ballshopbtn', 'reset'];
const GL_ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];

async function launch(type) {
  if (type === 'webkit') {
    try {
      return { browser: await webkit.launch(), engine: 'webkit' };
    } catch (error) {
      if (process.env.COREBALL_REQUIRE_WEBKIT) throw error;
      console.warn(
        'WARN WebKit could not start (missing system libraries?); iPhone presets run in Chromium.\n' +
          '     Fix: sudo npx playwright install-deps webkit',
      );
    }
  }
  return { browser: await chromium.launch({ args: GL_ARGS }), engine: 'chromium' };
}

async function checkDevice(name, url, browsers) {
  const { defaultBrowserType, ...options } = devices[name];
  browsers[defaultBrowserType] ??= await launch(defaultBrowserType);
  const { browser, engine } = browsers[defaultBrowserType];
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await page.goto(url + '?seed=2024');
    await page.evaluate(() => COREBALL_ART_READY);

    const layout = await page.evaluate((ids) => {
      const box = (el) => el.getBoundingClientRect();
      const inside = (r) =>
        r.width > 0 &&
        r.height > 0 &&
        r.left >= 0 &&
        r.top >= 0 &&
        r.right <= innerWidth + 0.5 &&
        r.bottom <= innerHeight + 0.5;
      const game = box(document.getElementById('game'));
      return {
        noSideScroll: document.documentElement.scrollWidth <= innerWidth,
        noVerticalScroll: document.documentElement.scrollHeight <= innerHeight,
        gameVisible: inside(game),
        offscreen: ids.filter((id) => !inside(box(document.getElementById(id)))),
        sharpCanvas: canvas.width >= Math.floor(game.width * Math.min(devicePixelRatio, 4.5)) - 1,
      };
    }, CONTROLS);
    assert.ok(layout.noSideScroll, name + ': page scrolls sideways');
    assert.ok(layout.noVerticalScroll, name + ': page is taller than the screen');
    assert.ok(layout.gameVisible, name + ': game canvas not fully on screen');
    assert.deepEqual(layout.offscreen, [], name + ': controls off screen');
    assert.ok(layout.sharpCanvas, name + ': canvas renders below device resolution');

    // Drag on the arena fires a shot. Real browser input (page.mouse) is used because
    // synthetic PointerEvents can't take pointer capture; the game treats touch and mouse alike.
    await page.evaluate(() => {
      spawnFramesRemaining = 0;
      for (const g of gems) g.emerge = 0;
    });
    const arena = await page.locator('#game').boundingBox();
    await page.mouse.move(arena.x + arena.width * 0.5, arena.y + arena.height * 0.75);
    await page.mouse.down();
    await page.mouse.move(arena.x + arena.width * 0.42, arena.y + arena.height * 0.85, {
      steps: 4,
    });
    await page.mouse.up();
    const fired = await page.evaluate(() => ({
      active,
      balls: balls.length,
      upward: balls[0]?.vy < 0,
    }));
    assert.deepEqual(fired, { active: true, balls: 1, upward: true }, name + ': drag fires a shot');

    // A level-up pops up at once and is closed by tapping a card (touch input).
    await page.evaluate(() => {
      endShot();
      gainXp(xpToNext(level));
    });
    assert.equal(await page.locator('#shop').isHidden(), false, name + ': level-up pops up');
    await page.tap('#levelcards .card');
    assert.equal(await page.locator('#shop').isHidden(), true, name + ': card tap picks it');

    // The ball shop opens from the game-over screen, fits the phone, and closes again.
    await page.evaluate(() => finishGame());
    await page.tap('#openballs');
    const shopBox = await page.locator('#ballshop .modal-panel').boundingBox();
    const screen = devices[name].viewport;
    assert.ok(
      shopBox && shopBox.x >= 0 && shopBox.x + shopBox.width <= screen.width + 1 && shopBox.y >= 0,
      name + ': ball shop fits the screen',
    );
    await page.tap('#closeballs');
    assert.equal(await page.locator('#ballshop').isHidden(), true, name + ': ball shop closes');
    await page.evaluate(() => reset());

    if (process.env.COREBALL_SCREENSHOT_DIR) {
      fs.mkdirSync(process.env.COREBALL_SCREENSHOT_DIR, { recursive: true });
      const file = path.join(
        process.env.COREBALL_SCREENSHOT_DIR,
        name.replace(/\W+/g, '-') + '.png',
      );
      await page.screenshot({ path: file });
    }
    assert.deepEqual(errors, [], name + ': page errors');
    const shown = devices[name].viewport;
    console.log(`PASS ${name} (${engine}, ${shown.width}×${shown.height})`);
  } finally {
    await context.close();
  }
}

(async () => {
  const server = await serve(path.resolve(__dirname, '..'));
  const browsers = {};
  try {
    for (const name of DEVICES) await checkDevice(name, server.url, browsers);
  } finally {
    for (const { browser } of Object.values(browsers)) await browser.close();
    server.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
