/* npm install && npx playwright install chromium && npm test */
const { chromium } = require('playwright');
const assert = require('node:assert/strict'),
  http = require('node:http'),
  fs = require('node:fs'),
  path = require('node:path');
(async () => {
  const root = path.resolve(__dirname, '..');
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://localhost');
    let file = path.resolve(root, '.' + decodeURIComponent(u.pathname));
    if (!file.startsWith(root + path.sep) && file !== root) {
      res.writeHead(403).end();
      return;
    }
    if (file === root || u.pathname.endsWith('/')) file = path.join(file, 'index.html');
    try {
      res.setHeader(
        'Content-Type',
        file.endsWith('.js')
          ? 'application/javascript'
          : file.endsWith('.html')
            ? 'text/html'
            : file.endsWith('.css')
              ? 'text/css'
              : 'application/octet-stream',
      );
      res.end(fs.readFileSync(file));
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  let browser;
  try {
    browser = await chromium.launch({
      headless: true,
      ...(process.env.COREBALL_CHROMIUM ? { executablePath: process.env.COREBALL_CHROMIUM } : {}),
      args: [
        '--no-sandbox',
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
      ],
    });
    const page = await browser.newPage({
      viewport: { width: 393, height: 852 },
      deviceScaleFactor: 3,
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => {
      const proto = (window.AudioContext || window.webkitAudioContext).prototype;
      const original = proto.createDynamicsCompressor;
      proto.createDynamicsCompressor = function (...args) {
        const node = original.apply(this, args);
        const probe = this.createAnalyser();
        probe.fftSize = 1024;
        node.connect(probe);
        window.audioProbe = probe;
        return node;
      };
    });
    await page.goto('http://127.0.0.1:' + server.address().port);
    await page.evaluate(() => COREBALL_ART_READY);
    const result = await page.evaluate(() => {
      const r = {};
      // Opening wave: 52 one-hit grey crystals (see reset()).
      r.wave1 = gems.length === 52 && gems.every((g) => g.hp === 1 && g.t === 0);
      endShot();
      r.wave2 = wave === 2 && gems.every((g) => g.hp === 1 && g.t === 0);
      reset();
      // Level-ups are spent on damage, ball size or an extra ball.
      const take = (type) => {
        pendingLevels = 1;
        levelOffer = [{ type, rarity: 0 }];
        return chooseUpgrade(0);
      };
      take('damage');
      take('size');
      take('extra');
      levelOffer = [{ type: 'damage', rarity: 4 }];
      r.noPickWithoutLevel = !chooseUpgrade(0) && damage === 2;
      r.upgrades = damage === 2 && size > 5 && extra === 2;
      reset();
      let g = gems[0];
      g.x = 180;
      g.y = 200;
      gems = [g];
      balls = [{ x: 180, y: 205, vx: 0, vy: -5.6, live: true }];
      active = true;
      physics();
      r.collision = cleared === 1;
      for (let i = 0; i < 120; i++) advanceEffects();
      // The crystal's coin flies to the level badge and turns into XP.
      r.loot = xp === 1 && level === 1;
      // XP fills levels with a rising cost; overflow carries over.
      reset();
      gainXp(xpToNext(1) + xpToNext(2) + 5);
      r.leveling = level === 3 && pendingLevels === 2 && xp === 5 && xpToNext(2) > xpToNext(1);
      // Defeating a boss offers 1 of 3 perks; picking one spends the pick.
      reset();
      const boss = { x: 180, y: 200, t: 8, hp: 1, boss: true, bossLevel: 0, dead: false };
      gems = [boss];
      destroy(boss);
      const offer = perkOffer.slice();
      r.bossPerk =
        pendingPerks === 1 &&
        offer.length === 3 &&
        new Set(offer.map((c) => c.id)).size === 3 &&
        offer.every((c) => c.rarity >= 2) &&
        choosePerk(offer[0].id) &&
        superLevels[offer[0].id] === perkLevelsFor(offer[0]) &&
        pendingPerks === 0 &&
        perkOffer === null;
      // Level-up offers: 3 different cards; rarity odds favour common, luck shifts them up.
      reset(5);
      const rarityCounts = [0, 0, 0, 0, 0];
      let distinct = true;
      for (let i = 0; i < 400; i++) {
        const cards = offerUpgrades();
        distinct = distinct && cards.length === 3 && new Set(cards.map((c) => c.type)).size === 3;
        for (const c of cards) rarityCounts[c.rarity]++;
      }
      bonus.luck = 12;
      let lucky = 0;
      for (let i = 0; i < 400; i++) lucky += offerUpgrades().filter((c) => c.rarity >= 3).length;
      const [common, uncommon, rare, epic, legendary] = rarityCounts;
      r.rarityOdds =
        distinct &&
        common > uncommon &&
        uncommon > rare &&
        rare > epic &&
        legendary > 0 &&
        lucky > epic + legendary;
      // Rarer cards are stronger; extra ball never rolls below uncommon.
      reset();
      levelOffer = [{ type: 'damage', rarity: 4 }];
      pendingLevels = 1;
      chooseUpgrade(0);
      r.rarityStrength =
        damage === 1 + UPGRADES.damage.amounts[4] &&
        UPGRADES.damage.amounts.every((a, i, all) => i === 0 || a > all[i - 1]) &&
        Array.from({ length: 50 }, offerUpgrades)
          .flat()
          .every((c) => c.type !== 'extra' || c.rarity >= 1);
      // Card stats feed the rules: armor softens wave damage, descent slows crystals, crits triple.
      reset();
      bonus.armor = 0.5;
      gems = [{ x: 180, y: FLOOR - 15, t: 3, hp: 10, dead: false }];
      endShot();
      r.armor = hp === 95;
      reset();
      bonus.descent = 0.5;
      r.slowDescent = crystalDescent({ t: 0 }) === 10;
      reset();
      bonus.crit = 1;
      const tough = { x: 100, y: 100, t: 3, hp: 10, dead: false };
      gems = [tough];
      hitGem(tough, 2, true);
      r.crit = tough.hp === 4;
      // Bosses arrive every 10 waves.
      reset();
      gems = [];
      wave = 9;
      endShot();
      r.bossEvery10 = wave === 10 && gems.some((g) => g.boss);
      reset();
      const bomb = { x: 100, y: 100, t: 0, hp: 1, bomb: true, dead: false };
      gems = [bomb, { x: 120, y: 100, t: 1, hp: 2, dead: false }];
      destroy(bomb);
      for (let i = 0; i < 30; i++) advanceExplosions();
      r.chain = cleared === 2;
      r.colors = [1, 2, 3, 5, 10, 15, 20, 25].every((hp, t) => jewelTier({ hp }) === t);
      // No sideways scrolling, and the canvas renders at (at least) device resolution.
      r.mobile = document.body.scrollWidth === innerWidth && DPR >= devicePixelRatio;
      // Gem sprites are pre-rendered once at a fixed 128px, not per device or per frame.
      r.compactSprites = COREBALL_JEWELS.flat().every((c) => c.width === 128 && c.height === 128);
      reset();
      const trigger = { x: 100, y: 180, t: 0, hp: 1, bomb: true, dead: false };
      const black = { x: 140, y: 180, t: 7, hp: 25, boss: false, dead: false };
      const gold = { x: 100, y: 230, t: 8, hp: 100, boss: true, dead: false };
      const pink = { x: 80, y: 180, t: 6, hp: 20, boss: false, dead: false };
      gems = [trigger, black, gold, pink];
      destroy(trigger);
      for (let i = 0; i < 90; i++) advanceExplosions();
      r.bombDamage = black.hp === 1 && !black.dead && gold.hp === 76 && !gold.dead && pink.dead;
      r.bombSlow = rings.find((x) => x.explosion).speed === 0.9;
      reset();
      gems = [];
      rails = [];
      balls = [{ x: 180, y: 180, vx: 1, vy: 0, live: true }];
      active = true;
      for (let i = 0; i < 2500; i++) physics();
      r.noNormalTimeout = active && wave === 1;
      shotFrames = 0;
      acc = 0;
      toggleFastForward();
      stepWorld(16.67);
      r.fourTimes = shotFrames === 4;
      for (let i = 0; i < 535; i++) stepWorld(16.67);
      r.noEarlyFastTimeout = active;
      const progress = { x: 180, y: 300, t: 8, hp: 1000, boss: true, dead: false };
      gems = [progress];
      hitGem(progress, 1, true);
      for (let i = 0; i < 539; i++) stepWorld(16.67);
      r.hitRestartsClock = active && wave === 1;
      for (let i = 0; i < 65; i++) stepWorld(16.67);
      r.fastTimeout = !active && wave === 2 && !fastForward;
      reset();
      gems = [];
      rails = [];
      balls = [{ x: 180, y: CEILING + size + 1, vx: 0, vy: -5.6, live: true }];
      active = true;
      physics();
      r.flatCeiling = balls[0].vy > 0 && balls[0].y >= CEILING + size;
      reset();
      const lowRail = { x: 180, y: FLOOR - 4, len: 72, angle: 0.32 };
      const goneRail = { x: 180, y: FLOOR + 20, len: 72, angle: 0.32 };
      r.platformCleanup = railOnBoard(lowRail) && !railOnBoard(goneRail);
      let spawnCountsOk = true;
      let layoutOk = gems.every((g) => clearOfRails(g.x, g.y, g) && g.y - gemRadius(g) >= CEILING),
        counts = [];
      for (let i = 0; i < 20; i++) {
        gems = gems.filter((g) => g.y < FLOOR - 60);
        endShot();
        counts.push(gems.length);
        // Every crystal the wave asks for is actually placed (none dropped by rail avoidance).
        spawnCountsOk = spawnCountsOk && gems.filter((g) => g.emerge > 0).length === spawnCount();
        const bad = gems.filter(
          (g) =>
            !clearOfRails(g.x, g.y, g) ||
            g.y - gemRadius(g) < CEILING ||
            g.y + gemRadius(g) >= FLOOR,
        );
        if (bad.length)
          throw Error(
            'Layout ' +
              JSON.stringify({
                wave,
                bad: bad.map((g) => ({
                  x: g.x,
                  y: g.y,
                  boss: g.boss,
                  dist: rails.map((rail) => distanceToRail(g.x, g.y, rail)),
                })),
                rails,
              }),
          );
        layoutOk =
          layoutOk &&
          gems.every(
            (g) =>
              clearOfRails(g.x, g.y, g) &&
              g.y - gemRadius(g) >= CEILING &&
              g.y + gemRadius(g) < FLOOR,
          );
        for (let j = 0; j < 18; j++) advanceEffects();
      }
      r.railClearanceAndVisibility = layoutOk;
      r.waveSpawnCount = spawnCountsOk;
      r.goldSpawns = gems.some((g) => g.boss);
      r.spawnAnimationEnds = spawnFramesRemaining === 0 && gems.every((g) => !g.emerge);
      // Seeded runs: the same seed replays the same opening and waves; another seed differs.
      const snapshot = (seed) => {
        reset(seed);
        const frames = [];
        for (let i = 0; i < 6; i++) {
          frames.push(JSON.stringify([gems.map((g) => [g.x, g.y, g.t, g.hp, !!g.bomb]), rails]));
          gems = gems.filter((g) => g.y < FLOOR - 60);
          endShot();
        }
        return frames.join('|');
      };
      r.seededRuns = snapshot(1234) === snapshot(1234) && snapshot(1234) !== snapshot(999);
      reset(42);
      r.seedKept = seed === 42;
      // V15 level cards
      reset(123);
      const takeCard = (type, i = 4) => UPGRADES[type].apply(UPGRADES[type].amounts[i]);
      takeCard('maxhp');
      r.maxHpCard = hp === 150 && !UPGRADES.heal.available() && healingTexts[0].amount === 50;
      hp = 120;
      takeCard('secondwind');
      awardDestroyed({ x: 100, y: 100, t: 8, boss: true });
      r.secondWindCard = hp === 150 && healingTexts.at(-1).amount === 30;
      reset(123);
      takeCard('reroll', 0);
      gainXp(45);
      const originalOffer = levelOffer;
      document.querySelector('#reroll').click();
      r.rerollCard =
        shopOpen &&
        pendingLevels === 1 &&
        levelOffer !== originalOffer &&
        levelOffer.length === 3 &&
        document.querySelector('#reroll').hidden &&
        !rerollUpgrades();
      reset(123);
      takeCard('aim');
      r.longSightCard = aimLength() === 224;
      for (let i = 0; i < 3; i++) takeCard('lucky');
      seedRng(7);
      launchVolley(0, -1);
      // Ball speed is not a card (the 4× button covers it): balls always launch at 5.6.
      r.noSpeedCard = !('speed' in UPGRADES) && Math.abs(balls[0].vy + 5.6) < 0.01;
      r.luckyCard = bonus.lucky === 0.4 && balls.length === 2;
      reset(123);
      takeCard('bounce');
      takeCard('first');
      rails = [];
      gems = [];
      launchVolley(-1, -0.1);
      const striker = balls[0];
      striker.x = 5;
      physics();
      r.bounceCard = striker.bounceDamage === 1;
      const victim = { x: 120, y: 200, t: 2, hp: 20 };
      hitGem(victim, 1, true, striker);
      hitGem(victim, 1, true, striker);
      r.firstCard = victim.hp === 12;
      takeCard('execute');
      hitGem(victim, 8, true);
      r.executeCard = !victim.dead;
      hitGem(victim, 1, true);
      r.executeCard &&= victim.dead;
      reset(123);
      takeCard('bombdmg');
      gems = [{ x: 100, y: 100, t: 1, hp: 50 }];
      detonate(gems[0]);
      advanceExplosions();
      r.bombPowerCard = gems[0].hp === 2;
      reset(123);
      takeCard('thorns');
      const low = { x: 100, y: FLOOR - 10, t: 0, hp: 15 },
        high = { x: 120, y: 120, t: 0, hp: 15 };
      gems = [low, high];
      endShot();
      r.thornsCard = low.dead && hp === 100 && high.hp === 15;
      // Perks act through hooks/modifiers.
      reset();
      superLevels.saw = 1;
      r.sawPerk = currentBallRadius() === size * 1.65 && modify('pierces', 0) === 3;
      reset();
      superLevels.regen = 3;
      hp = 50;
      gems = [];
      endShot();
      r.regenPerk = hp === 53 && healingTexts.length === 1 && healingTexts[0].amount === 3;
      reset();
      superLevels.guns = 2;
      gems = [];
      rails = [];
      balls = [{ x: 180, y: 300, vx: 0, vy: -0.1, live: true }];
      active = true;
      for (let i = 0; i < 60; i++) physics();
      r.gunsPerk = projectiles.length === 4 && projectiles.every((p) => p.damage === 2);
      // New boss perks.
      reset();
      superLevels.slayer = 1;
      const big = { x: 180, y: 200, t: 8, hp: 100, boss: true, bossLevel: 0, dead: false };
      const small = { x: 60, y: 200, t: 0, hp: 100, dead: false };
      gems = [big, small];
      hitGem(big, 10);
      hitGem(small, 10);
      r.slayerPerk = big.hp === 84 && small.hp === 89;
      reset();
      superLevels.shield = 1;
      hp = 100;
      gems = [{ x: 180, y: FLOOR, t: 0, hp: 10, dead: false }];
      endShot();
      r.shieldPerk = hp === 96;
      reset();
      superLevels.vampire = 1;
      hp = 50;
      gems = Array.from({ length: 10 }, (_, i) => ({
        x: 20 + i * 30,
        y: 200,
        t: 0,
        hp: 1,
        dead: false,
      }));
      for (const g of [...gems]) destroy(g);
      r.vampirePerk = hp === 52;
      reset();
      superLevels.chain = 1;
      active = true;
      emit('shot', { balls: [] });
      const first = { x: 100, y: 200, t: 0, hp: 1, dead: false };
      const near = { x: 140, y: 200, t: 0, hp: 50, dead: false };
      gems = [first, near];
      destroy(first);
      for (let i = 0; i < 12; i++) advanceProjectiles();
      r.chainPerk = near.hp === 46 && perkState.chain.left === 5;
      reset();
      superLevels.core = 1;
      const anvil = { x: 180, y: 200, t: 0, hp: 500, dead: false };
      const side = { x: 200, y: 200, t: 0, hp: 50, dead: false };
      gems = [anvil, side];
      for (let i = 0; i < 6; i++) hitGem(anvil, 1, true);
      const blast = rings.find((ring) => ring.explosion);
      for (let i = 0; i < 40; i++) advanceExplosions();
      r.blastCore = !!blast && blast.damage === 10 && side.hp === 40 && anvil.hp === 494;
      // V15 boss perks: each new perk can stack all three reward rarities.
      reset(15);
      const additions = ['splitter', 'homing', 'frost', 'well', 'phoenix', 'twin'];
      const offered = new Set();
      for (let i = 0; i < 100; i++) for (const card of offerPerks()) offered.add(card.id);
      r.perkPool = additions.every((id) => offered.has(id));
      for (const id of additions) {
        for (const rarity of [2, 3, 4]) {
          pendingPerks = 1;
          perkOffer = [{ id, rarity }];
          choosePerk(id);
        }
        r.perkPool &&= superLevels[id] === 6;
      }
      reset(15);
      superLevels.splitter = 1;
      superLevels.saw = 1;
      rails = [];
      gems = [{ x: 180, y: 200, t: 0, hp: 1 }];
      launchVolley(0, -1);
      balls[0].y = 210;
      seedRng(7);
      physics();
      r.splitterPerk =
        balls.length === 2 &&
        balls[0].vx * balls[1].vx < 0 &&
        balls.every((b) => b.pierceRemaining === 2 && b.hasHit) &&
        balls[0].piercedContacts !== balls[1].piercedContacts;
      balls[0].live = false;
      physics();
      r.splitterPerk &&= active;
      superLevels.splitter = 10;
      for (let i = 0; i < 35; i++) hitGem({ x: 10, y: 110, t: 0, hp: 1 }, 1, true, balls[1]);
      r.splitterPerk &&= balls.filter((b) => b.live).length === 30;
      reset(15);
      superLevels.homing = 2;
      gems = [
        { x: 80, y: 100 },
        { x: 220, y: 170 },
      ];
      rails = [];
      launchVolley(0, -1);
      balls[0].y = 250;
      physics();
      r.homingPerk = balls[0].vx > 0 && Math.abs(Math.hypot(balls[0].vx, balls[0].vy) - 5.6) < 1e-8;
      reset(15);
      superLevels.frost = 1;
      rails = [{ x: 50, y: 165, len: 45, angle: 0 }];
      const row = Array.from({ length: 5 }, (_, i) => ({ x: 50 + i * 55, y: 200, t: 2, hp: 5 }));
      gems = [...row, { x: 160, y: 170, t: 0, hp: 1 }];
      launchVolley(0, -1);
      for (const g of row) hitGem(g, 1, true);
      r.frostPerk = row.filter((g) => g.frozen).length === 4;
      endShot();
      r.frostPerk &&=
        row[4].y === 220 &&
        row.slice(0, 4).every((g) => g.y === 200 && !g.frozen && freeGemPosition(g.x, g.y, g, g)) &&
        perkState.frost.count === 0;
      reset(15);
      superLevels.well = 2;
      rails = [{ x: 180, y: 250, len: 60, angle: 0 }];
      gems = [
        { x: 180, y: 275 },
        { x: 180, y: 305 },
        { x: 30, y: 320 },
      ];
      launchVolley(0, -1);
      r.wellPerk =
        gems.every((g) => freeGemPosition(g.x, g.y, g, g)) &&
        gems[0].y === 270 &&
        Math.abs(Math.hypot(gems[2].x - 30, gems[2].y - 320) - 12) < 1e-8;
      reset(15);
      superLevels.phoenix = 2;
      r.phoenixPerk = true;
      for (let i = 1; i <= 3; i++) {
        gems = [{ x: 100, y: FLOOR, t: 1, hp: 150 }];
        endShot();
        r.phoenixPerk &&=
          i <= 2
            ? hp === 30 && !ended && perkState.phoenix.used === i && shake > 0
            : hp === 0 && ended;
      }
      reset(15);
      superLevels.twin = 2;
      origin.x = 80;
      gems = [];
      rails = [];
      launchVolley(0.6, -0.8);
      r.twinPerk = balls.length === 3 && balls.slice(1).every((b) => b.x === 280 && b.vx < 0);
      balls[0].live = false;
      physics();
      r.twinPerk &&= active;
      for (const b of balls) b.live = false;
      physics();
      r.twinPerk &&= !active && wave === 2;
      // Synergies unlock in either order and never repeat on a stacked pick.
      function offerOne(id) {
        const levelCard = id === 'blast';
        if (levelCard) {
          pendingLevels = 1;
          levelOffer = [{ type: id, rarity: 2 }];
        } else {
          pendingPerks = 1;
          perkOffer = [{ id, rarity: 2 }];
        }
        promptChoice();
        const hint = document.querySelector(
          levelCard ? '#levelcards .synergy-tag' : '#perkcards .synergy-tag',
        );
        if (levelCard) chooseUpgrade(0);
        else choosePerk(id);
        return !!hint;
      }
      r.synergyOffers = SYNERGIES.length === 5;
      for (const pair of SYNERGIES)
        for (const [a, b] of [pair.needs, [...pair.needs].reverse()]) {
          reset(15);
          const unlocks = [];
          const unsubscribe = on('synergy', (s) => unlocks.push(s.id));
          const firstHint = offerOne(a),
            nextHint = offerOne(b),
            againHint = offerOne(b);
          const banner = document.querySelector('#synergy');
          r.synergyOffers &&=
            !firstHint &&
            nextHint &&
            !againHint &&
            unlocks.length === 1 &&
            unlocks[0] === pair.id &&
            !banner.hidden &&
            banner.textContent === 'SYNERGY: ' + pair.name;
          unsubscribe();
        }
      reset(15);
      superLevels.saw = superLevels.chain = 1;
      rails = [];
      gems = [
        { x: 180, y: 200, t: 2, hp: 3 },
        { x: 235, y: 200, t: 3, hp: 5 },
      ];
      launchVolley(0, -1);
      perkState.chain.left = 0;
      balls[0].y = 210;
      physics();
      r.stormSaw = projectiles.length === 1 && projectiles[0].storm;
      for (let i = 0; i < 8; i++) advanceProjectiles();
      r.stormSaw &&= gems[0].hp === 2 && gems[1].hp === 1;
      for (const enabled of [false, true]) {
        reset(15);
        superLevels.core = 1;
        if (enabled) UPGRADES.blast.apply(0.1);
        gems = [
          { x: 100, y: 180, t: 1, hp: 100 },
          { x: 118, y: 180, t: 0, hp: 1, bomb: true },
        ];
        for (let i = 0; i < 6; i++) hitGem(gems[0], 1, true);
        for (let i = 0; i < 6; i++) advanceExplosions();
        r.chainReaction =
          (r.chainReaction ?? true) &&
          !!gems[1].dead === enabled &&
          rings.filter((v) => v.explosion).length === (enabled ? 2 : 1);
      }
      reset(15);
      superLevels.vampire = superLevels.shield = 1;
      hp = 98;
      heal(5);
      heal(2);
      r.bloodShield = hp === 100 && perkState.bloodShield.stored === 5;
      for (let i = 0; i < 2; i++) {
        gems = [{ x: 100, y: FLOOR, t: 1, hp: 12 }];
        endShot();
        r.bloodShield &&= hp === (i === 0 ? 99 : 93) && perkState.bloodShield.stored === 0;
      }
      reset(15);
      superLevels.guns = superLevels.homing = 1;
      gems = [{ x: 260, y: 225, t: 0, hp: 1 }];
      emit('ballTick', { ball: { x: 180, y: 200, vx: 0, vy: -5, gunFrames: 59 } });
      projectiles.push({ x: 180, y: 200, vx: 9, vy: 0, bolt: true, life: 30 });
      advanceProjectiles();
      r.smartRounds =
        projectiles[0].vy > 0 &&
        Math.abs(Math.hypot(projectiles[0].vx, projectiles[0].vy) - 7) < 1e-8 &&
        projectiles[4].vy === 0;
      reset(15);
      active = true;
      superLevels.slayer = superLevels.frost = 1;
      const icy = { x: 100, y: 100, t: 3, hp: 100 };
      hitGem(icy, 20, true);
      r.shatter = icy.hp === 78 && icy.frozen;
      hitGem(icy, 20, true);
      r.shatter &&= icy.hp === 45;
      // Picks pop up at once, pause the game and can't be closed; level-ups come first.
      reset();
      gems = [];
      balls = [{ x: 180, y: 300, vx: 0, vy: -3, live: true }];
      active = true;
      gainXp(xpToNext(1));
      const boss2 = { x: 180, y: 200, t: 8, hp: 1, boss: true, bossLevel: 0, dead: false };
      gems = [boss2];
      destroy(boss2);
      const y0 = balls[0].y;
      physics();
      const levelFirst =
        !document.getElementById('shop').hidden &&
        document.getElementById('supershop').hidden &&
        shopOpen &&
        balls[0].y === y0 &&
        !document.getElementById('closeshop') &&
        !document.getElementById('closesuper');
      document.querySelector('#levelcards .card').click();
      const perkNext =
        document.getElementById('shop').hidden && !document.getElementById('supershop').hidden;
      document.querySelector('#perkcards .card').click();
      r.popups =
        levelFirst &&
        perkNext &&
        document.getElementById('supershop').hidden &&
        !shopOpen &&
        pendingLevels === 0 &&
        pendingPerks === 0;
      // Boss types: the first boss is plain; spawner, armored, splitter and shielded fight differently.
      reset(77);
      const mkBoss = (bossType, extra = {}) => ({
        x: 180,
        y: 200,
        t: 8,
        hp: 100,
        maxHp: 100,
        scale: 1,
        bossLevel: 1,
        bossType,
        boss: true,
        dead: false,
        cd: 0,
        ...extra,
      });
      const types = new Set();
      for (let i = 0; i < 200; i++) types.add(rollBossType(2));
      r.bossTypeRoll = rollBossType(1) === 'plain' && types.size === Object.keys(BOSS_TYPES).length;
      const armored = mkBoss('armored');
      gems = [armored];
      emit('shot', { balls: [] });
      hitGem(armored, 10);
      const blocked = armored.hp === 100 && !armored.armored && rings.some((x) => x.armorBlock);
      hitGem(armored, 10);
      r.armoredBoss = blocked && armored.hp === 90;
      const shielded = mkBoss('shielded');
      gems = [shielded];
      hitGem(shielded, 10, true, { x: 180, y: 260, vx: 0, vy: -3 });
      hitGem(shielded, 10, true, { x: 180, y: 140, vx: 0, vy: 3 });
      r.shieldedBoss = shielded.hp === 100 - 5 - 10;
      const spawner = mkBoss('spawner', { spawnWave: 10 });
      gems = [spawner];
      emit('waveStart', { wave: 11 });
      r.spawnerBoss =
        gems.length === 3 &&
        gems.slice(1).every((g) => !g.boss && Math.hypot(g.x - spawner.x, g.y - spawner.y) < 110);
      reset(78);
      const splitter = mkBoss('splitter', { maxHp: 120, hp: 1 });
      gems = [splitter];
      destroy(splitter);
      const parts = gems.filter((g) => g.mini && !g.dead);
      const noPickYet = pendingPerks === 0 && parts.length === 3 && parts.every((g) => g.hp === 30);
      destroy(parts[0]);
      destroy(parts[1]);
      const stillNone = pendingPerks === 0;
      destroy(parts[2]);
      r.splitterBoss = noPickYet && stillNone && pendingPerks === 1;
      reset(79);
      for (let w = 10; w <= 10; w++) wave = w;
      spawnBoss();
      r.firstBossPlain = gems.find((g) => g.boss).bossType === 'plain';
      // Ball shop: a run's score becomes cores once; skins are bought with cores and equipped.
      resetWallet();
      reset(91);
      scoreTotal = 1234;
      finishGame();
      const paid = wallet.cores === coresForRun(1234) && coresEarned === 123;
      finishGame(); // ending again (e.g. resuming an ended run) must not pay twice
      r.coresOnce = paid && wallet.cores === 123;
      const frostPrice = SKINS.find((x) => x.id === 'frost').price;
      const tooPoor = !buySkin('golden') && !owns('golden') && wallet.cores === 123;
      wallet.cores = frostPrice + 5;
      const bought =
        buySkin('frost') && owns('frost') && wallet.equipped === 'frost' && wallet.cores === 5;
      const twice = !buySkin('frost') && wallet.cores === 5;
      const equipBack = equipSkin('classic') && wallet.equipped === 'classic' && !equipSkin('void');
      const stored = JSON.parse(localStorage.getItem('coreball-wallet'));
      r.skinShop =
        tooPoor &&
        bought &&
        twice &&
        equipBack &&
        stored.owned.includes('frost') &&
        stored.cores === 5;
      r.skinArt = SKINS.every((x) => x.id === 'classic' || typeof BALL_ART[x.id] === 'function');
      document.getElementById('ballshopbtn').click();
      const shopCards = document.querySelectorAll('#ballcards .card').length;
      document.getElementById('closeballs').click();
      r.ballShopUi = shopCards === SKINS.length && document.getElementById('ballshop').hidden;
      resetWallet();
      reset();
      // Events: game code announces destruction; listeners can unsubscribe.
      reset();
      let destroyed = 0;
      const stop = on('destroy', () => destroyed++);
      const target = { x: 100, y: 100, t: 0, hp: 1, dead: false };
      gems = [target];
      destroy(target);
      stop();
      destroy({ x: 120, y: 100, t: 0, hp: 1, dead: false });
      r.events = destroyed === 1;
      reset();
      return r;
    });

    for (const [name, passed] of Object.entries(result)) assert.equal(passed, true, name);
    console.log('PASS rules', Object.keys(result).join(', '));
    const box = await page.locator('#game').boundingBox();
    if (process.env.COREBALL_SCREENSHOT) {
      await page.screenshot({ path: process.env.COREBALL_SCREENSHOT, fullPage: true });
      await page.evaluate(() => endShot());
      await page.waitForTimeout(450);
      await page.screenshot({
        path: process.env.COREBALL_SCREENSHOT.replace('.png', '-wave2.png'),
        fullPage: true,
      });
      await page.evaluate(() => reset());
    }

    const blocked = await page.evaluate(() => {
      reset();
      endShot();
      const b = canvas.getBoundingClientRect(),
        options = {
          bubbles: true,
          isPrimary: true,
          pointerId: 1,
          clientX: b.x + b.width / 2,
          clientY: b.y + b.height * 0.8,
        };
      canvas.dispatchEvent(new PointerEvent('pointerdown', options));
      canvas.dispatchEvent(new PointerEvent('pointerup', options));
      return !active && aim === null;
    });
    assert.equal(blocked, true, 'emergence blocks early launch');
    await page.evaluate(() => {
      reset();
      gems = [];
      rails = [];
      balls = [{ x: 180, y: 180, vx: 1, vy: 0, live: true }];
      active = true;
      update();
    });
    await page.locator('#fastforward').click();
    assert.equal(await page.locator('#fastforward').getAttribute('aria-pressed'), 'true');
    await page.locator('#fastforward').click();
    assert.equal(await page.locator('#fastforward').getAttribute('aria-pressed'), 'false');

    for (const [edge, ox, dragX] of [
      ['left', 15, -40],
      ['right', 345, 40],
    ]) {
      await page.evaluate((x) => {
        reset();
        gems = [];
        rails = [];
        gemLayerDirty = true;
        origin = { x, y: 451 };
      }, ox);
      const sx = box.x + (180 * box.width) / 360,
        sy = box.y + (390 * box.height) / 485;
      await page.mouse.move(sx, sy);
      await page.mouse.down();
      await page.mouse.move(sx + (dragX * box.width) / 360, sy + (40 * box.height) / 485);
      const prediction = await page.evaluate(() => shotDirection(aim));
      await page.mouse.up();
      const shot = await page.evaluate(() => ({ active, vx: balls[0]?.vx, vy: balls[0]?.vy }));
      assert.equal(shot.active, true, edge + ' launch');
      assert.ok(Math.abs(shot.vx / 5.6 - prediction.dx) < 0.001, edge + ' preview matches shot');
      assert.ok(shot.vy < 0, edge + ' shoots upward');
      assert.ok(edge === 'left' ? shot.vx > 0 : shot.vx < 0, edge + ' can drag from screen centre');
    }
    await page.evaluate(() => {
      reset();
      gems = [];
      rails = [];
      gemLayerDirty = true;
    });
    await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.8);
    await page.mouse.down();
    await page.dispatchEvent('#game', 'pointercancel', { pointerId: 1, isPrimary: true });
    await page.mouse.up();
    assert.equal(await page.evaluate(() => active), false, 'cancel does not launch');
    await page.locator('#soundtest').click();
    await page.waitForFunction(() => window.COREBALL_AUDIO.diagnostics().ready, { timeout: 10000 });
    // The sound test plays hit → crystal → upgrade → super upgrade → bomb over ~9.3 s.
    const previewKinds = ['hit', 'crystal', 'upgrade', 'superupgrade', 'bomb'];
    await page
      .waitForFunction(
        (kinds) => kinds.every((k) => COREBALL_AUDIO.diagnostics().counts[k] > 0),
        previewKinds,
        { timeout: 15000 },
      )
      .catch(() => {});
    const diagnostics = await page.evaluate(() => COREBALL_AUDIO.diagnostics());
    assert.equal(diagnostics.state, 'running');
    assert.equal(diagnostics.lastError, '');
    for (const kind of previewKinds)
      assert.ok(diagnostics.counts[kind] > 0, kind + ' sample actually scheduled');
    // Check energy at the real output graph, rather than only inspecting play counters.
    const energy = await page.evaluate(async () => {
      sound('upgrade');
      let peak = 0;
      const data = new Float32Array(window.audioProbe.fftSize);
      for (let i = 0; i < 15; i++) {
        await new Promise((r) => setTimeout(r, 20));
        window.audioProbe.getFloatTimeDomainData(data);
        for (const x of data) peak = Math.max(peak, Math.abs(x));
      }
      return peak;
    });
    assert.ok(energy > 0.001, 'audible nonzero signal reaches master output');
    const recovered = await page.evaluate(async () => {
      let testContext;
      /* Find context through the analyser, then force an interruption. */ testContext =
        window.audioProbe.context;
      await testContext.suspend();
      // A sound requested while suspended plays exactly once: either through the
      // HTMLAudio fallback right away, or from the queue once the context resumes.
      const played = () => {
        const d = COREBALL_AUDIO.diagnostics();
        return (d.counts.upgrade || 0) + (d.fallbackCounts.upgrade || 0);
      };
      const before = played();
      sound('upgrade');
      await COREBALL_AUDIO.unlock();
      await new Promise((r) => setTimeout(r, 100));
      return { state: testContext.state, before, after: played() };
    });
    assert.equal(recovered.state, 'running');
    assert.equal(recovered.after, recovered.before + 1, 'first sound survives asynchronous resume');
    console.log(
      'PASS edge dragging, prediction, pointer cancellation, 3 decoded samples, nonzero audio output, resume recovery',
    );
    console.log('Audio output peak', energy.toFixed(3));
    const retryPage = await browser.newPage();
    let rejectAudio = true;
    await retryPage.route('**/assets/audio/upgrade.wav', (route) => {
      if (rejectAudio) {
        return route.fulfill({ status: 503, body: 'temporarily unavailable' });
      }
      return route.continue();
    });
    await retryPage.goto('http://127.0.0.1:' + server.address().port);
    await retryPage.locator('#soundtest').click();
    await retryPage.waitForFunction(() => COREBALL_AUDIO.diagnostics().lastError !== '');
    rejectAudio = false;
    await retryPage.locator('#soundtest').click();
    await retryPage.waitForFunction(() => {
      const d = COREBALL_AUDIO.diagnostics();
      return d.ready && d.lastError === '' && d.loaded.includes('upgrade');
    });
    assert.equal(
      await retryPage.locator('#soundtest').getAttribute('data-audio-state'),
      'ready',
      'failed sample can be retried',
    );
    await retryPage.close();
    console.log('PASS recovery after failed audio download');

    for (const [name, passed] of Object.entries(result)) assert.equal(passed, true, name);
    assert.deepEqual(errors, []);
    console.log('PASS', Object.keys(result).join(', '));
  } finally {
    if (browser) await browser.close();
    server.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
