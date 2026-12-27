/* TinselWorks - Cozy Soft Pastel Holiday Toy Factory */
(function (global) {
  const { GOAL_COINS, TOY_LINES, TECH_UPGRADES, QUESTS, TUTORIAL_STEPS } = global.WorkshopData;
  const Sprites = global.PixelSprites;
  const SFX = global.WorkshopAudio;

  const SAVE_KEY = 'tinselworks_save_v2';
  const CANVAS_W = 440;
  const CANVAS_H = 280;

  // Horizontal layout inside 440px workshop canvas
  const BENCH_X = 14;
  const BENCH_W = 94;
  const BELT_START_X = 114;
  const BELT_END_X = 356;
  const STAMPER_X = 204;
  const WRAPPER_X = 288;
  const TRAY_X = 362;
  const TRAY_W = 64;

  let canvas, ctx;
  let state = null;
  let lastFrameTime = performance.now();
  let uiTimer = 0;
  let saveTimer = 0;
  let activeTab = 'lines';
  let laneRects = []; // { idx, y, h, visible }
  let snowflakes = [];
  let particles = [];
  let ripples = [];
  let floatingTexts = [];
  let sparks = [];
  let sparkSpawnTimer = 14;
  let recentCoinSamples = [];
  let displayedCps = 0;
  let lastRevealSig = '';
  let tutorialReplayMode = false;
  let tutorialFinishedBanner = false;

  function createInitialState(mode) {
    const lines = {};
    const shippedByLine = {};
    TOY_LINES.forEach((cfg, idx) => {
      lines[cfg.id] = {
        unlocked: idx === 0,
        crafters: idx === 0 ? 1 : 0,
        belt: false,
        stamper: false,
        wrapper: false,
        overdrive: false,
        progress: 0,
        items: [], // { x, stage, stamped, wrapped, golden, pop }
        tray: [],  // { stage, golden }
        benchBounce: 0,
        stampAnim: 0,
        wrapAnim: 0,
      };
      shippedByLine[cfg.id] = 0;
    });

    const tech = {};
    TECH_UPGRADES.forEach((t) => {
      tech[t.id] = 0;
    });

    const claimedQuests = {};
    QUESTS.forEach((q) => {
      claimedQuests[q.id] = false;
    });

    return {
      mode: mode || 'normal',
      coins: 0,
      totalEarned: 0,
      elapsedSec: 0,
      cheer: 0,      // 0..100
      rushTimer: 0,  // >0 => Jingle Rush 2x active
      won: false,
      tutorialStep: 0,
      tutorialSkipped: false,
      tutorialRewardClaimed: false,
      lines,
      tech,
      claimedQuests,
      stats: {
        totalShipped: 0,
        shippedByLine,
        toysPainted: 0,
        toysWrapped: 0,
        goldenShipped: 0,
        manualCranks: 0,
        sparksCaught: 0,
      },
    };
  }

  function saveState() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.lines || !parsed.tech) return null;
      const fresh = createInitialState(parsed.mode);
      Object.assign(fresh, parsed);
      TOY_LINES.forEach((cfg) => {
        if (!fresh.lines[cfg.id]) fresh.lines[cfg.id] = createInitialState().lines[cfg.id];
        if (fresh.stats.shippedByLine[cfg.id] === undefined) fresh.stats.shippedByLine[cfg.id] = 0;
      });
      TECH_UPGRADES.forEach((t) => {
        if (fresh.tech[t.id] === undefined) fresh.tech[t.id] = 0;
      });
      return fresh;
    } catch (_) {
      return null;
    }
  }

  // --- Economy & Progressive Reveal Helpers ---
  function getCrafterCost(cfg, count) {
    return Math.round(cfg.crafterBaseCost * Math.pow(cfg.crafterScale, count));
  }

  function getLogisticsMult() {
    return 1 + (state.tech.logistics || 0) * 0.25;
  }

  function getRushMultiplier() {
    return state.rushTimer > 0 ? 2 : 1;
  }

  function getGoldenChance() {
    return (state.tech.waxseal || 0) * 0.12;
  }

  function computeItemValue(cfg, stage, isGolden) {
    let val = cfg.baseValue;
    if (stage === 'painted' || stage === 'wrapped') val *= cfg.stamperMult;
    if (stage === 'wrapped') val *= cfg.wrapperMult;
    val *= getLogisticsMult();
    if (isGolden) val *= 3;
    return Math.max(1, Math.round(val));
  }

  function computeLineCraftSpeed(cfg) {
    const ls = state.lines[cfg.id];
    if (!ls.unlocked || ls.crafters <= 0) return 0;
    const baseRate = ls.crafters / cfg.craftTime;
    const overdriveMult = ls.overdrive ? cfg.overdriveSpeedMult : 1;
    const modeBoost = state.mode === 'speedrun' ? 1.25 : 1;
    return baseRate * overdriveMult * getRushMultiplier() * modeBoost;
  }

  function getNextPreviewLineIndex() {
    for (let i = 1; i < TOY_LINES.length; i++) {
      const prev = state.lines[TOY_LINES[i - 1].id];
      const curr = state.lines[TOY_LINES[i].id];
      if (!curr.unlocked) {
        return prev.stamper ? i : -1;
      }
    }
    return -1;
  }

  function computeVisibleCanvasRows() {
    const rows = [];
    TOY_LINES.forEach((cfg, idx) => {
      if (state.lines[cfg.id].unlocked) rows.push({ idx, unlocked: true });
    });
    const nextIdx = getNextPreviewLineIndex();
    if (nextIdx !== -1 && rows.length < 4) {
      rows.push({ idx: nextIdx, unlocked: false });
    }
    return rows;
  }

  function computeLaneRects() {
    const rows = computeVisibleCanvasRows();
    const topY = 52;
    const bottomY = CANVAS_H - 8;
    const availH = bottomY - topY;
    const count = rows.length;
    const gap = count > 1 ? 6 : 0;
    const maxRowH = count === 1 ? 96 : Math.floor((availH - gap * (count - 1)) / count);
    const rowH = Math.min(92, maxRowH);
    const totalH = count * rowH + (count - 1) * gap;
    const startY = topY + Math.floor((availH - totalH) / 2);

    laneRects = rows.map((r, pos) => ({
      idx: r.idx,
      unlocked: r.unlocked,
      y: startY + pos * (rowH + gap),
      h: rowH,
    }));
  }

  function getRevealSignature() {
    const n = state.lines.nutcracker;
    return [
      state.stats.totalShipped > 0 ? 1 : 0,
      n.crafters >= 2 || state.totalEarned >= 22 ? 1 : 0,
      n.belt ? 1 : 0,
      n.stamper ? 1 : 0,
      n.wrapper ? 1 : 0,
      state.lines.train.unlocked ? 1 : 0,
      state.lines.snowglobe.unlocked ? 1 : 0,
      state.lines.giftbox.unlocked ? 1 : 0,
      state.mode,
    ].join('|');
  }

  function checkProgressiveReveal() {
    const sig = getRevealSignature();
    if (sig === lastRevealSig) return;
    lastRevealSig = sig;

    const n = state.lines.nutcracker;
    const soldAny = state.stats.totalShipped > 0;
    const hasBelt = n.belt;
    const hasTechUnlock = n.wrapper || state.lines.train.unlocked;

    document.getElementById('pinned-quest-strip').classList.toggle('hidden', !soldAny);
    document.getElementById('hud-goal-card').classList.toggle('hidden', !hasBelt);
    document.getElementById('tab-btn-quests').classList.toggle('hidden', !hasBelt);
    document.getElementById('tab-btn-upgrades').classList.toggle('hidden', !hasTechUnlock);
    document.getElementById('timer-pill').classList.toggle('hidden', state.mode !== 'speedrun');

    buildLinesTab();
    buildTechTab();
    buildQuestsTab();
  }

  // --- Effects & Actions ---
  function addCoins(amount, worldX, worldY, labelPrefix, color) {
    state.coins += amount;
    state.totalEarned += amount;
    recentCoinSamples.push({ t: performance.now(), amount });
    if (worldX !== undefined && worldY !== undefined) {
      floatingTexts.push({
        x: Math.round(worldX),
        y: Math.round(worldY),
        vy: -20,
        life: 0.9,
        text: (labelPrefix || '+') + formatNum(amount) + 'G',
        color: color || '#4a3126',
      });
    }
  }

  function spawnParticles(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 16 + Math.random() * 44;
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 14,
        size: Math.random() < 0.45 ? 3 : 2,
        color,
        life: 0.38 + Math.random() * 0.32,
      });
    }
  }

  function spawnRipple(x, y, color) {
    ripples.push({ x, y, r: 3, maxR: 18, color: color || '#f2c154', life: 0.32 });
  }

  function getLaneRect(idx) {
    return laneRects.find((r) => r.idx === idx) || { y: 110, h: 90 };
  }

  function shipToy(cfg, stage, isGolden, x, y) {
    const val = computeItemValue(cfg, stage, isGolden);
    state.stats.totalShipped += 1;
    state.stats.shippedByLine[cfg.id] = (state.stats.shippedByLine[cfg.id] || 0) + 1;
    if (isGolden) state.stats.goldenShipped += 1;
    addCoins(val, x - 14, y - 12, '+', isGolden ? '#c78b2a' : '#438f6e');
    spawnParticles(x, y, isGolden ? '#fce48d' : '#a8e6c6', isGolden ? 10 : 5);
    SFX.coin();
    checkProgressiveReveal();
    advanceTutorialIfReady();
  }

  function produceToyOnLine(cfg, idx) {
    const ls = state.lines[cfg.id];
    const rect = getLaneRect(idx);
    const isGolden = Math.random() < getGoldenChance();
    if (ls.belt) {
      if (ls.items.length < 22) {
        ls.items.push({
          x: BELT_START_X,
          stage: 'raw',
          stamped: false,
          wrapped: false,
          golden: isGolden,
          pop: 1,
        });
      } else {
        const finalStage = ls.wrapper ? 'wrapped' : ls.stamper ? 'painted' : 'raw';
        shipToy(cfg, finalStage, isGolden, TRAY_X + 28, rect.y + Math.floor(rect.h * 0.45));
      }
    } else {
      if (ls.tray.length < 16) {
        ls.tray.push({ stage: 'raw', golden: isGolden });
        spawnParticles(TRAY_X + 26, rect.y + Math.floor(rect.h * 0.5), '#edd6b8', 4);
      }
    }
  }

  function addCheer(amount) {
    if (state.rushTimer > 0) return;
    const cheerRank = state.tech.cheer || 0;
    state.cheer = Math.min(100, state.cheer + amount * (1 + cheerRank * 0.25));
    if (state.cheer >= 100) {
      state.cheer = 0;
      state.rushTimer = 10 + cheerRank * 3;
      SFX.quest();
      floatingTexts.push({
        x: CANVAS_W / 2 - 44,
        y: 66,
        vy: -14,
        life: 1.4,
        text: 'JINGLE RUSH 2X!',
        color: '#bf5268',
      });
    }
  }

  function crankLine(idx) {
    const cfg = TOY_LINES[idx];
    const ls = state.lines[cfg.id];
    if (!ls.unlocked) return;
    const rect = getLaneRect(idx);
    const chiselRank = state.tech.chisels || 0;
    const addProg = 0.52 * (1 + chiselRank * 0.5);
    ls.progress += addProg;
    ls.benchBounce = 1;
    state.stats.manualCranks += 1;
    addCheer(14);
    SFX.crank();
    spawnParticles(BENCH_X + 54, rect.y + Math.floor(rect.h * 0.48), '#fce48d', 5);
    spawnRipple(BENCH_X + 47, rect.y + Math.floor(rect.h * 0.5), '#ea7b8e');

    while (ls.progress >= 1) {
      ls.progress -= 1;
      produceToyOnLine(cfg, idx);
    }
    advanceTutorialIfReady();
    updateUI();
  }

  function collectTray(idx) {
    const cfg = TOY_LINES[idx];
    const ls = state.lines[cfg.id];
    if (!ls.unlocked || ls.tray.length === 0) return;
    const rect = getLaneRect(idx);
    const count = ls.tray.length;
    let total = 0;
    let anyGolden = false;
    ls.tray.forEach((item) => {
      total += computeItemValue(cfg, item.stage, item.golden);
      state.stats.totalShipped += 1;
      state.stats.shippedByLine[cfg.id] = (state.stats.shippedByLine[cfg.id] || 0) + 1;
      if (item.golden) {
        state.stats.goldenShipped += 1;
        anyGolden = true;
      }
    });
    ls.tray = [];
    addCoins(total, TRAY_X + 12, rect.y + 18, '+', anyGolden ? '#c78b2a' : '#438f6e');
    spawnParticles(TRAY_X + 30, rect.y + Math.floor(rect.h * 0.5), '#fce48d', Math.min(14, 4 + count * 2));
    spawnRipple(TRAY_X + 32, rect.y + Math.floor(rect.h * 0.5), '#6ec498');
    SFX.coin();
    checkProgressiveReveal();
    advanceTutorialIfReady();
    updateUI();
  }

  // --- Simulation Step ---
  function stepSimulation(dt) {
    state.elapsedSec += dt;

    if (state.rushTimer > 0) {
      state.rushTimer = Math.max(0, state.rushTimer - dt);
    } else {
      state.cheer = Math.max(0, state.cheer - dt * 3.5);
    }

    const beltSpeed =
      (68 + (state.tech.logistics || 0) * 18) *
      getRushMultiplier() *
      (state.mode === 'speedrun' ? 1.2 : 1);

    TOY_LINES.forEach((cfg, idx) => {
      const ls = state.lines[cfg.id];
      if (!ls.unlocked) return;

      ls.benchBounce = Math.max(0, ls.benchBounce - dt * 5.5);
      ls.stampAnim = Math.max(0, ls.stampAnim - dt * 4.5);
      ls.wrapAnim = Math.max(0, ls.wrapAnim - dt * 4.5);

      const rate = computeLineCraftSpeed(cfg);
      if (rate > 0) {
        ls.progress += rate * dt;
        while (ls.progress >= 1) {
          ls.progress -= 1;
          produceToyOnLine(cfg, idx);
        }
      }

      if (ls.belt && ls.items.length > 0) {
        const rect = getLaneRect(idx);
        const beltY = rect.y + Math.floor(rect.h * 0.55);
        const remaining = [];
        for (let i = 0; i < ls.items.length; i++) {
          const item = ls.items[i];
          item.x += beltSpeed * dt;
          item.pop = Math.max(0, (item.pop || 0) - dt * 4);

          if (ls.stamper && !item.stamped && item.x >= STAMPER_X) {
            item.stamped = true;
            item.stage = 'painted';
            item.pop = 1;
            ls.stampAnim = 1;
            state.stats.toysPainted += 1;
            spawnParticles(STAMPER_X + 8, beltY - 6, cfg.accent, 6);
            SFX.stamp();
          }

          if (ls.wrapper && !item.wrapped && item.x >= WRAPPER_X) {
            item.wrapped = true;
            item.stage = 'wrapped';
            item.pop = 1;
            ls.wrapAnim = 1;
            state.stats.toysWrapped += 1;
            spawnParticles(WRAPPER_X + 8, beltY - 6, '#fce48d', 7);
            SFX.wrap();
          }

          if (item.x >= BELT_END_X) {
            shipToy(cfg, item.stage, item.golden, TRAY_X + 26, beltY - 8);
          } else {
            remaining.push(item);
          }
        }
        ls.items = remaining;
      }
    });

    // Window snowflakes
    for (let i = 0; i < snowflakes.length; i++) {
      const s = snowflakes[i];
      s.y += s.vy * dt;
      s.x += Math.sin(state.elapsedSec * 1.4 + s.phase) * 5 * dt;
      if (s.y > 40) {
        s.y = 8;
        s.x = s.homeX + (Math.random() * 42 - 21);
      }
    }

    // Wish Stars (only once player has automated Track 1 belt so early screen stays peaceful)
    if (state.lines.nutcracker.belt) {
      const tinselRank = state.tech.tinsel || 0;
      sparkSpawnTimer -= dt * (1 + tinselRank * 0.45);
      if (sparkSpawnTimer <= 0) {
        sparkSpawnTimer = 11 + Math.random() * 6;
        if (sparks.length < 2) {
          sparks.push({
            x: 130 + Math.random() * 210,
            y: 72 + Math.random() * 170,
            vx: (Math.random() - 0.5) * 18,
            vy: (Math.random() - 0.5) * 12,
            life: 9.0,
          });
        }
      }
    }
    sparks = sparks.filter((sp) => {
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.life -= dt;
      return sp.life > 0;
    });

    particles = particles.filter((p) => {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 80 * dt;
      p.life -= dt;
      return p.life > 0;
    });

    ripples = ripples.filter((rp) => {
      rp.r += 48 * dt;
      rp.life -= dt;
      return rp.life > 0;
    });

    floatingTexts = floatingTexts.filter((ft) => {
      ft.y += ft.vy * dt;
      ft.life -= dt;
      return ft.life > 0;
    });

    advanceTutorialIfReady();

    if (state.mode !== 'endless' && !state.won && state.coins >= GOAL_COINS) {
      state.won = true;
      SFX.victory();
      showVictoryModal();
    }
  }

  function advanceTutorialIfReady() {
    if (state.tutorialSkipped || state.tutorialStep >= TUTORIAL_STEPS.length) return;
    if (tutorialReplayMode) return;
    const step = TUTORIAL_STEPS[state.tutorialStep];
    if (step && step.isDone(state)) {
      state.tutorialStep += 1;
      SFX.click();
      if (state.tutorialStep >= TUTORIAL_STEPS.length) {
        if (!state.tutorialRewardClaimed) {
          state.tutorialRewardClaimed = true;
          addCoins(30, 220, 110, 'BONUS +', '#438f6e');
          spawnParticles(220, 120, '#fce48d', 20);
          SFX.quest();
        }
        tutorialFinishedBanner = true;
      }
      renderTutorialBanner();
      updateTutorialHighlights();
      positionDomCoachPointer();
    }
  }

  // --- Cozy Soft Pastel Workshop Canvas Renderer (440x280) ---
  function initSnow() {
    snowflakes = [];
    [164, 294].forEach((cx) => {
      for (let i = 0; i < 10; i++) {
        snowflakes.push({
          homeX: cx,
          x: cx + (Math.random() * 42 - 21),
          y: 8 + Math.random() * 30,
          vy: 7 + Math.random() * 9,
          phase: Math.random() * 6.28,
        });
      }
    });
  }

  function renderWorkshop() {
    computeLaneRects();

    // 1. Cozy Cream Striped Wallpaper + Honey Oak Wainscoting
    ctx.fillStyle = '#fff5e8';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.fillStyle = '#f8e9d6';
    for (let x = 0; x < CANVAS_W; x += 20) {
      ctx.fillRect(x, 46, 10, CANVAS_H - 46);
    }
    // Lower wooden floor planks
    ctx.fillStyle = '#ebd4b7';
    ctx.fillRect(0, 210, CANVAS_W, CANVAS_H - 210);
    ctx.fillStyle = '#dec09d';
    ctx.fillRect(0, 210, CANVAS_W, 2);

    // 2. Top Cozy Wall Shelf, Fireplace Hearth, Windows & Fairy Lights
    ctx.fillStyle = '#f2dec5';
    ctx.fillRect(0, 0, CANVAS_W, 46);
    ctx.fillStyle = '#b88b68';
    ctx.fillRect(0, 44, CANVAS_W, 3);
    ctx.fillStyle = '#5c3d30';
    ctx.fillRect(0, 47, CANVAS_W, 2);

    // Cozy Pastel Brick Fireplace / Hearth Cheer Gauge (top-left)
    ctx.fillStyle = '#5c3d30';
    ctx.fillRect(10, 6, 114, 36);
    ctx.fillStyle = '#e69b98';
    ctx.fillRect(12, 8, 110, 32);
    ctx.fillStyle = '#5c3d30';
    ctx.fillRect(16, 16, 26, 22);
    ctx.fillStyle = '#f49a6c';
    const flameH = 8 + Math.round(Math.sin(state.elapsedSec * 9) * 2);
    ctx.fillRect(22, 36 - flameH, 14, flameH);
    ctx.fillStyle = '#fce48d';
    ctx.fillRect(25, 36 - Math.max(4, flameH - 3), 8, Math.max(4, flameH - 3));

    Sprites.drawPixelText(ctx, state.rushTimer > 0 ? 'RUSH!' : 'CHEER', 48, 13, '#5c3d30', 1);
    ctx.fillStyle = '#5c3d30';
    ctx.fillRect(48, 22, 68, 9);
    ctx.fillStyle = '#fffaf2';
    ctx.fillRect(49, 23, 66, 7);
    const cheerPct = state.rushTimer > 0 ? 1 : state.cheer / 100;
    ctx.fillStyle = state.rushTimer > 0 ? '#ea7b8e' : '#f2c154';
    ctx.fillRect(49, 23, Math.round(66 * cheerPct), 7);

    // Frosted Pastel Arched Windows
    [138, 268].forEach((wx) => {
      ctx.fillStyle = '#5c3d30';
      ctx.fillRect(wx, 6, 54, 34);
      ctx.fillStyle = '#9aa8d6'; // lavender winter dusk
      ctx.fillRect(wx + 2, 8, 50, 30);
      // Distant pastel pine hills
      ctx.fillStyle = '#bdebd1';
      ctx.fillRect(wx + 2, 29, 50, 9);
      ctx.fillStyle = '#6ec498';
      ctx.fillRect(wx + 10, 22, 6, 8);
      ctx.fillRect(wx + 36, 24, 6, 6);
      // Snowflakes
      ctx.fillStyle = '#fffdf9';
      snowflakes.forEach((s) => {
        if (s.x >= wx + 3 && s.x <= wx + 50 && s.y >= 9 && s.y <= 36) {
          ctx.fillRect(Math.round(s.x), Math.round(s.y), 2, 2);
        }
      });
      // Window crossbars
      ctx.fillStyle = '#fffaf2';
      ctx.fillRect(wx + 26, 8, 2, 30);
      ctx.fillRect(wx + 2, 22, 50, 2);
    });

    // North Pole Sign (top-right)
    ctx.fillStyle = '#5c3d30';
    ctx.fillRect(338, 8, 92, 30);
    ctx.fillStyle = '#fbd2da';
    ctx.fillRect(340, 10, 88, 26);
    Sprites.drawPixelText(ctx, 'TOY SHOP', 384, 15, '#5c3d30', 1, null, true);
    Sprites.drawPixelText(ctx, 'NOEL CO.', 384, 25, '#bf5268', 1, null, true);

    // Twinkling Pastel Fairy Lights across top
    const lightColors = ['#ea7b8e', '#6ec498', '#fce48d', '#82c7e6'];
    const twinkle = Math.floor(state.elapsedSec * 2.5);
    for (let lx = 14; lx < CANVAS_W - 14; lx += 18) {
      const sag = Math.round(Math.sin(lx * 0.16) * 2) + 2;
      ctx.fillStyle = '#6ec498';
      ctx.fillRect(lx, sag, 14, 3);
      const cIdx = (Math.floor(lx / 18) + twinkle) % lightColors.length;
      ctx.fillStyle = lightColors[cIdx];
      ctx.fillRect(lx + 5, sag + 2, 4, 4);
    }

    // Jingle Rush golden glow frame
    if (state.rushTimer > 0) {
      ctx.strokeStyle = Math.floor(state.elapsedSec * 8) % 2 === 0 ? '#f2c154' : '#ea7b8e';
      ctx.lineWidth = 3;
      ctx.strokeRect(3, 50, CANVAS_W - 6, CANVAS_H - 53);
    }

    // 3. Render Visible Workshop Lanes
    const animFrame = Math.floor(state.elapsedSec * 4) % 2;
    const beltShift =
      Math.floor(
        state.elapsedSec *
          (28 + (state.tech.logistics || 0) * 8) *
          getRushMultiplier()
      ) % 12;

    laneRects.forEach((rect) => {
      const idx = rect.idx;
      const y = rect.y;
      const h = rect.h;
      const cfg = TOY_LINES[idx];
      const ls = state.lines[cfg.id];

      // Cozy Woven Rug / Bay Mat
      ctx.fillStyle = '#5c3d30';
      ctx.fillRect(8, y, CANVAS_W - 16, h);
      ctx.fillStyle = ls.unlocked ? '#fffaf2' : '#e6d8c8';
      ctx.fillRect(10, y + 2, CANVAS_W - 20, h - 4);

      if (!ls.unlocked) {
        // Clean, friendly preview bay for the next unlockable line
        ctx.fillStyle = '#d6effc';
        ctx.fillRect(14, y + 6, CANVAS_W - 28, h - 12);
        Sprites.draw(ctx, 'lock', 120, y + Math.floor(h / 2) - 12, 2);
        Sprites.drawPixelText(ctx, cfg.name, 158, y + Math.floor(h / 2) - 10, '#5c3d30', 2);
        const canUnlock = state.coins >= cfg.unlockCost;
        Sprites.drawPixelText(
          ctx,
          (canUnlock ? 'CLICK TO UNLOCK: ' : 'NEEDS ') + formatNum(cfg.unlockCost) + 'G',
          158,
          y + Math.floor(h / 2) + 6,
          canUnlock ? '#438f6e' : '#7d5b4a',
          1
        );
        return;
      }

      // --- Unlocked Lane ---
      const bounce = Math.round(ls.benchBounce * 2);
      const benchTop = y + 8 + bounce;
      const benchH = h - 16;

      // Workbench
      ctx.fillStyle = '#5c3d30';
      ctx.fillRect(BENCH_X, benchTop, BENCH_W, benchH);
      ctx.fillStyle = cfg.benchColor;
      ctx.fillRect(BENCH_X + 2, benchTop + 2, BENCH_W - 4, benchH - 4);
      // Bench wood tabletop lip
      ctx.fillStyle = '#edd6b8';
      ctx.fillRect(BENCH_X + 2, benchTop + benchH - 18, BENCH_W - 4, 6);

      // Helper Elves at Workbench (up to 5)
      const elfSpacing = ls.crafters <= 3 ? 28 : 17;
      for (let e = 0; e < ls.crafters; e++) {
        const ex = BENCH_X + 6 + e * elfSpacing;
        const ey = benchTop + 6;
        const frame = (animFrame + e) % 2 === 0 ? 'elfA' : 'elfB';
        Sprites.draw(ctx, frame, ex, ey, 1.8);
      }

      // Overdrive Flywheel
      if (ls.overdrive) {
        const wx = BENCH_X + BENCH_W - 14;
        const wy = benchTop + 14;
        ctx.fillStyle = '#c98e30';
        ctx.fillRect(wx - 7, wy - 7, 14, 14);
        ctx.fillStyle = '#fce48d';
        const ang = state.elapsedSec * 7;
        ctx.fillRect(wx + Math.round(Math.cos(ang) * 4) - 1, wy + Math.round(Math.sin(ang) * 4) - 1, 3, 3);
        ctx.fillRect(wx - Math.round(Math.cos(ang) * 4) - 1, wy - Math.round(Math.sin(ang) * 4) - 1, 3, 3);
      }

      // Bench Craft Progress Bar
      ctx.fillStyle = '#5c3d30';
      ctx.fillRect(BENCH_X + 6, y + h - 15, BENCH_W - 12, 7);
      ctx.fillStyle = '#fffaf2';
      ctx.fillRect(BENCH_X + 7, y + h - 14, BENCH_W - 14, 5);
      ctx.fillStyle = '#6ec498';
      ctx.fillRect(
        BENCH_X + 7,
        y + h - 14,
        Math.round((BENCH_W - 14) * Math.min(1, ls.progress)),
        5
      );

      // Track Surface (Pastel Conveyor Belt OR Cozy Wood Counter)
      const beltY = y + Math.floor(h * 0.56);
      if (ls.belt) {
        ctx.fillStyle = '#5c3d30';
        ctx.fillRect(BELT_START_X, beltY, BELT_END_X - BELT_START_X, 16);
        ctx.fillStyle = '#9db2c4';
        ctx.fillRect(BELT_START_X + 2, beltY + 2, BELT_END_X - BELT_START_X - 4, 12);
        // Rolling pastel chevrons
        for (let tx = BELT_START_X + beltShift; tx < BELT_END_X - 8; tx += 12) {
          ctx.fillStyle = '#d5e3ee';
          ctx.fillRect(tx, beltY + 3, 3, 10);
          ctx.fillStyle = '#fce48d';
          ctx.fillRect(tx + 5, beltY + 6, 3, 3);
        }
      } else {
        ctx.fillStyle = '#5c3d30';
        ctx.fillRect(BELT_START_X, beltY + 4, BELT_END_X - BELT_START_X, 9);
        ctx.fillStyle = '#d4a67c';
        ctx.fillRect(BELT_START_X + 2, beltY + 6, BELT_END_X - BELT_START_X - 4, 5);
        // Subtle directional pixel dots from bench to basket
        ctx.fillStyle = '#b88b68';
        for (let dx = BELT_START_X + 24; dx < BELT_END_X - 24; dx += 28) {
          ctx.fillRect(dx, beltY - 6, 4, 2);
          ctx.fillRect(dx + 4, beltY - 5, 2, 2);
        }
      }

      // Paint Booth Machine
      if (ls.stamper) {
        const drop = Math.round(ls.stampAnim * 7);
        ctx.fillStyle = '#5c3d30';
        ctx.fillRect(STAMPER_X - 8, y + 6, 30, 16);
        ctx.fillStyle = '#fbd2da';
        ctx.fillRect(STAMPER_X - 6, y + 8, 26, 12);
        ctx.fillStyle = '#9db2c4';
        ctx.fillRect(STAMPER_X + 4, y + 22, 6, 8 + drop);
        ctx.fillStyle = cfg.accent;
        ctx.fillRect(STAMPER_X - 1, y + 28 + drop, 16, 5);
        Sprites.draw(ctx, 'paint', STAMPER_X + 1, y + 8, 1);
      }

      // Ribbon Wrapper Machine
      if (ls.wrapper) {
        const pinch = Math.round(ls.wrapAnim * 5);
        ctx.fillStyle = '#5c3d30';
        ctx.fillRect(WRAPPER_X - 8, y + 6, 30, 16);
        ctx.fillStyle = '#bdebd1';
        ctx.fillRect(WRAPPER_X - 6, y + 8, 26, 12);
        ctx.fillStyle = '#f2c154';
        ctx.fillRect(WRAPPER_X - 2 + pinch, y + 22, 4, 12);
        ctx.fillRect(WRAPPER_X + 12 - pinch, y + 22, 4, 12);
        Sprites.draw(ctx, 'ribbon', WRAPPER_X + 1, y + 8, 1);
      }

      // Moving Toys on Belt with Pop Bounce
      ls.items.forEach((item) => {
        const spriteKey = cfg.id + '_' + item.stage;
        const popScale = 1.45 + (item.pop || 0) * 0.35;
        const bob = Math.sin(item.x * 0.16) * 1.2;
        if (item.golden) {
          ctx.fillStyle = 'rgba(252, 228, 141, 0.55)';
          ctx.fillRect(Math.round(item.x - 11), Math.round(beltY - 21 + bob), 24, 24);
        }
        Sprites.draw(ctx, spriteKey, item.x - 10, beltY - 19 + bob, popScale);
      });

      // Right Side: Gift Basket (Manual) OR Sleigh Chute (Belt)
      if (ls.belt) {
        ctx.fillStyle = '#5c3d30';
        ctx.fillRect(TRAY_X, y + 8, TRAY_W, h - 16);
        ctx.fillStyle = '#fbd2da';
        ctx.fillRect(TRAY_X + 2, y + 10, TRAY_W - 4, h - 20);
        Sprites.draw(ctx, 'goal', TRAY_X + 16, y + Math.floor(h / 2) - 18, 2);
        Sprites.drawPixelText(ctx, 'SLEIGH', TRAY_X + 32, y + h - 20, '#5c3d30', 1, null, true);
      } else {
        const hasToys = ls.tray.length > 0;
        ctx.fillStyle = hasToys && animFrame === 0 ? '#ea7b8e' : '#5c3d30';
        ctx.fillRect(TRAY_X, y + 8, TRAY_W, h - 16);
        ctx.fillStyle = hasToys ? '#fdeaa8' : '#edd6b8';
        ctx.fillRect(TRAY_X + 3, y + 11, TRAY_W - 6, h - 22);

        const showCount = Math.min(4, ls.tray.length);
        for (let t = 0; t < showCount; t++) {
          const tx = TRAY_X + 7 + (t % 2) * 24;
          const ty = y + 14 + Math.floor(t / 2) * 20;
          Sprites.draw(ctx, cfg.id + '_raw', tx, ty, 1.35);
        }

        const labelText = hasToys ? 'SELL ' + ls.tray.length : 'EMPTY';
        Sprites.drawPixelText(
          ctx,
          labelText,
          TRAY_X + 32,
          y + h - 19,
          hasToys ? '#bf5268' : '#7d5b4a',
          1,
          null,
          true
        );
      }

      // First-impression Crisp Action Callouts when player is brand new
      if (idx === 0 && !ls.belt && state.stats.totalShipped < 2) {
        ctx.fillStyle = '#fbd2da';
        ctx.fillRect(BENCH_X + 26, y - 10, 42, 9);
        ctx.strokeStyle = '#5c3d30';
        ctx.lineWidth = 1;
        ctx.strokeRect(BENCH_X + 26, y - 10, 42, 9);
        Sprites.drawPixelText(ctx, 'CARVE!', BENCH_X + 47, y - 8, '#bf5268', 1, null, true);
        if (ls.tray.length > 0) {
          ctx.fillStyle = '#bdebd1';
          ctx.fillRect(TRAY_X + 12, y - 10, 40, 9);
          ctx.strokeRect(TRAY_X + 12, y - 10, 40, 9);
          Sprites.drawPixelText(ctx, 'SELL!', TRAY_X + 32, y - 8, '#438f6e', 1, null, true);
        }
      }
    });

    // 4. Wish Stars
    sparks.forEach((sp) => {
      const pulse = 1.4 + Math.sin(state.elapsedSec * 9) * 0.25;
      Sprites.draw(ctx, 'spark', sp.x - 8, sp.y - 8, pulse);
    });

    // 5. Click Ripples
    ripples.forEach((rp) => {
      ctx.strokeStyle = rp.color;
      ctx.lineWidth = 2;
      ctx.strokeRect(
        Math.round(rp.x - rp.r),
        Math.round(rp.y - rp.r),
        Math.round(rp.r * 2),
        Math.round(rp.r * 2)
      );
    });

    // 6. Particles
    particles.forEach((p) => {
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    });

    // 7. Crisp Pixel Floating Numbers
    floatingTexts.forEach((ft) => {
      Sprites.drawPixelText(ctx, ft.text, ft.x, ft.y, ft.color, 2, '#fffaf2');
    });

    // 8. Canvas Tutorial Pointer (Steps 0 and 1)
    if (!state.tutorialSkipped && state.tutorialStep < TUTORIAL_STEPS.length && laneRects.length > 0) {
      const step = TUTORIAL_STEPS[state.tutorialStep];
      const r0 = getLaneRect(0);
      const bob = Math.round(Math.sin(state.elapsedSec * 6) * 3);
      if (step.target === 'canvas-bench-0') {
        ctx.strokeStyle = '#ea7b8e';
        ctx.lineWidth = 2;
        ctx.strokeRect(BENCH_X - 2, r0.y + 6, BENCH_W + 4, r0.h - 12);
        Sprites.draw(ctx, 'pointer', BENCH_X + 38, r0.y + Math.floor(r0.h * 0.45) + bob, 1.9);
      } else if (step.target === 'canvas-tray-0') {
        ctx.strokeStyle = '#6ec498';
        ctx.lineWidth = 2;
        ctx.strokeRect(TRAY_X - 2, r0.y + 6, TRAY_W + 4, r0.h - 12);
        Sprites.draw(ctx, 'pointer', TRAY_X + 18, r0.y + Math.floor(r0.h * 0.45) + bob, 1.9);
      }
    }
  }

  // --- Canvas Interaction ---
  function handleCanvasClick(evt) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = CANVAS_W / rect.width;
    const scaleY = CANVAS_H / rect.height;
    const mx = (evt.clientX - rect.left) * scaleX;
    const my = (evt.clientY - rect.top) * scaleY;

    // 1. Wish Stars
    for (let i = sparks.length - 1; i >= 0; i--) {
      const sp = sparks[i];
      if (Math.hypot(mx - sp.x, my - sp.y) <= 18) {
        const bonus = Math.max(20, Math.round(displayedCps * (8 + (state.tech.tinsel || 0) * 4)));
        sparks.splice(i, 1);
        state.stats.sparksCaught += 1;
        addCoins(bonus, sp.x - 16, sp.y - 10, '+', '#c78b2a');
        spawnParticles(sp.x, sp.y, '#fce48d', 12);
        SFX.spark();
        updateUI();
        return;
      }
    }

    // 2. Visible Lanes
    for (let i = 0; i < laneRects.length; i++) {
      const r = laneRects[i];
      if (my >= r.y && my <= r.y + r.h) {
        const cfg = TOY_LINES[r.idx];
        const ls = state.lines[cfg.id];
        if (!ls.unlocked) {
          if (state.coins >= cfg.unlockCost) unlockLine(cfg.id);
          else SFX.click();
          return;
        }
        if (mx >= TRAY_X && mx <= TRAY_X + TRAY_W && !ls.belt) {
          collectTray(r.idx);
          return;
        }
        crankLine(r.idx);
        return;
      }
    }
  }

  // --- Purchase Actions ---
  function unlockLine(lineId) {
    const cfg = TOY_LINES.find((l) => l.id === lineId);
    const ls = state.lines[lineId];
    if (!cfg || ls.unlocked || state.coins < cfg.unlockCost) return;
    state.coins -= cfg.unlockCost;
    ls.unlocked = true;
    ls.crafters = 1;
    SFX.buy();
    checkProgressiveReveal();
    buildLinesTab();
    updateUI();
  }

  function buyCrafter(lineId) {
    const cfg = TOY_LINES.find((l) => l.id === lineId);
    const ls = state.lines[lineId];
    if (!cfg || !ls.unlocked || ls.crafters >= cfg.maxCrafters) return;
    const cost = getCrafterCost(cfg, ls.crafters);
    if (state.coins < cost) return;
    state.coins -= cost;
    ls.crafters += 1;
    SFX.buy();
    checkProgressiveReveal();
    advanceTutorialIfReady();
    buildLinesTab();
    updateUI();
  }

  function buyLineFeature(lineId, featureKey, cost) {
    const ls = state.lines[lineId];
    if (!ls || !ls.unlocked || ls[featureKey] || state.coins < cost) return;
    state.coins -= cost;
    ls[featureKey] = true;
    if (featureKey === 'belt' && ls.tray.length > 0) {
      const idx = TOY_LINES.findIndex((l) => l.id === lineId);
      collectTray(idx);
    }
    SFX.buy();
    checkProgressiveReveal();
    advanceTutorialIfReady();
    buildLinesTab();
    updateUI();
  }

  function buyTech(techId) {
    const cfg = TECH_UPGRADES.find((t) => t.id === techId);
    if (!cfg) return;
    const rank = state.tech[techId] || 0;
    if (rank >= cfg.costs.length) return;
    const cost = cfg.costs[rank];
    if (state.coins < cost) return;
    state.coins -= cost;
    state.tech[techId] = rank + 1;
    SFX.buy();
    buildTechTab();
    updateUI();
  }

  function claimQuest(questId) {
    const q = QUESTS.find((item) => item.id === questId);
    if (!q || state.claimedQuests[questId]) return;
    if (q.getProgress(state) < q.target) return;
    state.claimedQuests[questId] = true;
    if (q.rewardCoins > 0) {
      addCoins(q.rewardCoins, 210, 80, '+', '#438f6e');
    }
    SFX.quest();
    checkProgressiveReveal();
    buildQuestsTab();
    updateUI();
  }

  // --- Progressive DOM Builders ---
  function buildLinesTab() {
    const container = document.getElementById('tab-lines');
    container.innerHTML = '';

    // Friendly initial card before first sale
    if (state.stats.totalShipped === 0) {
      const intro = document.createElement('div');
      intro.className = 'starter-hint-card';
      intro.innerHTML = `
        <div class="line-title-wrap">
          <img class="pixel-icon md" src="${Sprites.getDataURL('nutcracker_raw')}" alt="Nutcracker" />
          <div>
            <div class="line-name">Your First Toy</div>
            <div class="line-sub">Click the Nutcracker Bench on the left to carve, then click the Basket to sell!</div>
          </div>
        </div>
      `;
      container.appendChild(intro);
    }

    const nextPreviewIdx = getNextPreviewLineIndex();

    TOY_LINES.forEach((cfg, idx) => {
      const ls = state.lines[cfg.id];
      if (!ls.unlocked && idx !== nextPreviewIdx) return;

      const card = document.createElement('div');
      if (!ls.unlocked) {
        card.className = 'line-card unlock-preview';
        card.innerHTML = `
          <div class="line-card-head">
            <div class="line-title-wrap">
              <img class="pixel-icon md" src="${Sprites.getDataURL(cfg.id + '_painted')}" alt="${cfg.toyName}" />
              <div>
                <div class="line-name">${cfg.name}</div>
                <div class="line-sub">${cfg.description}</div>
              </div>
            </div>
            <button class="pixel-btn primary-btn cost-btn" data-action="unlock" data-line="${cfg.id}">
              UNLOCK ${formatNum(cfg.unlockCost)}G
            </button>
          </div>
        `;
        container.appendChild(card);
        return;
      }

      card.className = 'line-card';
      const previewStage = ls.wrapper ? 'wrapped' : ls.stamper ? 'painted' : 'raw';
      const toyIconUrl = Sprites.getDataURL(cfg.id + '_' + previewStage);
      const unitVal = computeItemValue(cfg, previewStage, false);

      // Determine which upgrades are progressively revealed for this line
      const showCrafter = idx > 0 || state.stats.totalShipped >= 1;
      const showBelt = idx > 0 || ls.crafters >= 2 || state.totalEarned >= 22;
      const showStamper = ls.belt;
      const showWrapper = ls.stamper;
      const showOverdrive = ls.wrapper;

      const rowsHtml = [];
      if (showCrafter) {
        const crafterCost = getCrafterCost(cfg, ls.crafters);
        const maxed = ls.crafters >= cfg.maxCrafters;
        rowsHtml.push(`
          <div class="upgrade-row ${maxed ? 'owned' : ''}">
            <div class="upgrade-left">
              <img class="pixel-icon sm" src="${Sprites.getDataURL('elfA')}" alt="Elf" />
              <div>
                <div class="upgrade-name">Helper Elf (${ls.crafters}/${cfg.maxCrafters})</div>
                <div class="upgrade-desc">Carves toys automatically.</div>
              </div>
            </div>
            <button id="hire-${cfg.id}" class="pixel-btn brass-btn cost-btn"
              data-action="crafter" data-line="${cfg.id}" data-cost="${crafterCost}"
              ${maxed ? 'disabled' : ''}>
              ${maxed ? 'MAX' : '+1 ELF (' + formatNum(crafterCost) + 'G)'}
            </button>
          </div>
        `);
      }

      if (showBelt) {
        rowsHtml.push(`
          <div class="upgrade-row ${ls.belt ? 'owned' : ''}">
            <div class="upgrade-left">
              <img class="pixel-icon sm" src="${Sprites.getDataURL('tabLines')}" alt="Belt" />
              <div>
                <div class="upgrade-name">Conveyor Belt</div>
                <div class="upgrade-desc">Auto-ships toys straight to the Sleigh.</div>
              </div>
            </div>
            <button id="belt-${cfg.id}" class="pixel-btn teal-btn cost-btn"
              data-action="belt" data-line="${cfg.id}" data-cost="${cfg.beltCost}"
              ${ls.belt ? 'disabled' : ''}>
              ${ls.belt ? 'ACTIVE' : formatNum(cfg.beltCost) + 'G'}
            </button>
          </div>
        `);
      }

      if (showStamper) {
        rowsHtml.push(`
          <div class="upgrade-row ${ls.stamper ? 'owned' : ''}">
            <div class="upgrade-left">
              <img class="pixel-icon sm" src="${Sprites.getDataURL('paint')}" alt="Paint" />
              <div>
                <div class="upgrade-name">Paint Booth</div>
                <div class="upgrade-desc">Paints toys (${cfg.stamperMult}x Gold value).</div>
              </div>
            </div>
            <button id="stamper-${cfg.id}" class="pixel-btn berry-btn cost-btn"
              data-action="stamper" data-line="${cfg.id}" data-cost="${cfg.stamperCost}"
              ${ls.stamper ? 'disabled' : ''}>
              ${ls.stamper ? 'ACTIVE' : formatNum(cfg.stamperCost) + 'G'}
            </button>
          </div>
        `);
      }

      if (showWrapper) {
        rowsHtml.push(`
          <div class="upgrade-row ${ls.wrapper ? 'owned' : ''}">
            <div class="upgrade-left">
              <img class="pixel-icon sm" src="${Sprites.getDataURL('ribbon')}" alt="Ribbon" />
              <div>
                <div class="upgrade-name">Ribbon Wrapper</div>
                <div class="upgrade-desc">Adds festive bow (${cfg.wrapperMult}x Gold value).</div>
              </div>
            </div>
            <button id="wrapper-${cfg.id}" class="pixel-btn primary-btn cost-btn"
              data-action="wrapper" data-line="${cfg.id}" data-cost="${cfg.wrapperCost}"
              ${ls.wrapper ? 'disabled' : ''}>
              ${ls.wrapper ? 'ACTIVE' : formatNum(cfg.wrapperCost) + 'G'}
            </button>
          </div>
        `);
      }

      if (showOverdrive) {
        rowsHtml.push(`
          <div class="upgrade-row ${ls.overdrive ? 'owned' : ''}">
            <div class="upgrade-left">
              <img class="pixel-icon sm" src="${Sprites.getDataURL('gear')}" alt="Flywheel" />
              <div>
                <div class="upgrade-name">Steam Flywheel</div>
                <div class="upgrade-desc">Boosts bench speed by ${cfg.overdriveSpeedMult}x.</div>
              </div>
            </div>
            <button class="pixel-btn brass-btn cost-btn"
              data-action="overdrive" data-line="${cfg.id}" data-cost="${cfg.overdriveCost}"
              ${ls.overdrive ? 'disabled' : ''}>
              ${ls.overdrive ? 'ACTIVE' : formatNum(cfg.overdriveCost) + 'G'}
            </button>
          </div>
        `);
      }

      card.innerHTML = `
        <div class="line-card-head">
          <div class="line-title-wrap">
            <img class="pixel-icon md" src="${toyIconUrl}" alt="${cfg.toyName}" />
            <div>
              <div class="line-name">${cfg.name}</div>
              <div class="line-sub">${cfg.toyName}</div>
            </div>
          </div>
          <span class="line-value-pill">${formatNum(unitVal)}G / TOY</span>
        </div>
        ${rowsHtml.length > 0 ? `<div class="upgrade-list">${rowsHtml.join('')}</div>` : ''}
      `;
      container.appendChild(card);
    });

    updateTutorialHighlights();
  }

  function buildTechTab() {
    const container = document.getElementById('tab-upgrades');
    container.innerHTML = '';

    TECH_UPGRADES.forEach((t) => {
      const rank = state.tech[t.id] || 0;
      const maxed = rank >= t.costs.length;
      const cost = maxed ? 0 : t.costs[rank];
      const card = document.createElement('div');
      card.className = 'tech-card';
      card.innerHTML = `
        <div class="line-card-head">
          <div class="line-title-wrap">
            <img class="pixel-icon md" src="${Sprites.getDataURL(t.icon)}" alt="${t.name}" />
            <div>
              <div class="line-name">${t.name}</div>
              <div class="line-sub">${t.desc}</div>
            </div>
          </div>
        </div>
        <div class="upgrade-row">
          <span class="line-sub">Rank ${rank} / ${t.costs.length}</span>
          <button class="pixel-btn brass-btn cost-btn" data-action="tech" data-tech="${t.id}" data-cost="${cost}" ${maxed ? 'disabled' : ''}>
            ${maxed ? 'MAXED' : formatNum(cost) + 'G'}
          </button>
        </div>
      `;
      container.appendChild(card);
    });
  }

  function buildQuestsTab() {
    const container = document.getElementById('tab-quests');
    container.innerHTML = '';

    // Show completed/unclaimed + next 3 upcoming orders so the list stays clean
    let upcomingShown = 0;
    QUESTS.forEach((q) => {
      const claimed = !!state.claimedQuests[q.id];
      const prog = Math.min(q.target, q.getProgress(state));
      const ready = !claimed && prog >= q.target;
      if (!claimed && !ready) {
        if (upcomingShown >= 3) return;
        upcomingShown++;
      }

      const pct = Math.min(100, Math.round((prog / q.target) * 100));
      const card = document.createElement('div');
      card.className = 'quest-card' + (claimed ? ' claimed' : ready ? ' completed' : '');
      card.dataset.questId = q.id;
      card.innerHTML = `
        <div class="quest-head">
          <span class="quest-name">${q.title}</span>
          <span class="quest-reward-tag">
            <img class="pixel-icon xs" src="${Sprites.getDataURL(q.rewardCoins > 0 ? 'coin' : 'crown')}" alt="Reward" />
            <span>${q.rewardCoins > 0 ? '+' + formatNum(q.rewardCoins) + 'G' : 'GOAL'}</span>
          </span>
        </div>
        <div class="quest-desc">${q.desc}</div>
        <div class="quest-bar-row">
          <div class="quest-bar-track">
            <div class="quest-bar-fill" style="width:${pct}%"></div>
          </div>
          <span class="quest-progress-text">${formatNum(prog)} / ${formatNum(q.target)}</span>
          ${
            claimed
              ? `<img class="pixel-icon sm" src="${Sprites.getDataURL('check')}" alt="Claimed" />`
              : `<button class="pixel-btn ${ready ? 'primary-btn' : ''} xs-btn" data-action="claim" data-quest="${q.id}" ${ready ? '' : 'disabled'}>CLAIM</button>`
          }
        </div>
      `;
      container.appendChild(card);
    });
  }

  function updateModalStats() {
    const el = document.getElementById('modal-stats-summary');
    if (!el) return;
    el.innerHTML = `
      <div class="victory-stat-box">
        <span class="stat-label">TOTAL GOLD</span>
        <span class="stat-value">${formatNum(Math.floor(state.totalEarned))}</span>
      </div>
      <div class="victory-stat-box">
        <span class="stat-label">TOYS SHIPPED</span>
        <span class="stat-value">${formatNum(state.stats.totalShipped)}</span>
      </div>
      <div class="victory-stat-box">
        <span class="stat-label">TIME PLAYED</span>
        <span class="stat-value">${formatTime(state.elapsedSec, false)}</span>
      </div>
      <div class="victory-stat-box">
        <span class="stat-label">GOLDEN TOYS</span>
        <span class="stat-value">${formatNum(state.stats.goldenShipped)}</span>
      </div>
    `;
  }

  // --- Fast UI Updates ---
  function updateUI() {
    const now = performance.now();
    recentCoinSamples = recentCoinSamples.filter((s) => now - s.t <= 4000);
    const sum4s = recentCoinSamples.reduce((a, b) => a + b.amount, 0);
    displayedCps = sum4s / 4;

    document.getElementById('stat-coins').textContent = formatNum(Math.floor(state.coins));
    document.getElementById('stat-cps').textContent = displayedCps.toFixed(1);
    document.getElementById('stat-timer').textContent = formatTime(state.elapsedSec, state.mode === 'speedrun');

    const goalPct = state.mode === 'endless' ? 100 : Math.min(100, (state.coins / GOAL_COINS) * 100);
    document.getElementById('goal-bar-fill').style.width = goalPct.toFixed(1) + '%';
    document.getElementById('goal-bar-text').textContent =
      state.mode === 'endless'
        ? 'ENDLESS (' + formatNum(Math.floor(state.coins)) + ')'
        : formatNum(Math.min(GOAL_COINS, Math.floor(state.coins))) + ' / ' + formatNum(GOAL_COINS);

    const cheerPill = document.getElementById('cheer-pill');
    const cheerLabel = document.getElementById('cheer-label');
    if (state.rushTimer > 0) {
      cheerPill.classList.add('fever');
      cheerLabel.textContent = 'JINGLE RUSH 2X (' + Math.ceil(state.rushTimer) + 'S)';
    } else {
      cheerPill.classList.remove('fever');
      cheerLabel.textContent = 'CHEER: ' + Math.round(state.cheer) + '%';
    }

    document.querySelectorAll('[data-cost]').forEach((btn) => {
      const action = btn.dataset.action;
      const cost = Number(btn.dataset.cost);
      if (action === 'crafter') {
        const cfg = TOY_LINES.find((l) => l.id === btn.dataset.line);
        const ls = state.lines[cfg.id];
        btn.disabled = ls.crafters >= cfg.maxCrafters || state.coins < cost;
      } else if (action === 'belt' || action === 'stamper' || action === 'wrapper' || action === 'overdrive') {
        const ls = state.lines[btn.dataset.line];
        btn.disabled = ls[action] || state.coins < cost;
      } else if (action === 'tech') {
        const cfg = TECH_UPGRADES.find((t) => t.id === btn.dataset.tech);
        const rank = state.tech[cfg.id] || 0;
        btn.disabled = rank >= cfg.costs.length || state.coins < cost;
      }
    });

    document.querySelectorAll('[data-action="unlock"]').forEach((btn) => {
      const cfg = TOY_LINES.find((l) => l.id === btn.dataset.line);
      btn.disabled = state.coins < cfg.unlockCost;
    });

    let pinned = null;
    let readyCount = 0;
    QUESTS.forEach((q) => {
      const claimed = !!state.claimedQuests[q.id];
      const prog = Math.min(q.target, q.getProgress(state));
      const ready = !claimed && prog >= q.target;
      if (ready) readyCount++;
      if (!claimed && !pinned) pinned = { q, prog, ready };

      const card = document.querySelector(`.quest-card[data-quest-id="${q.id}"]`);
      if (card) {
        const fill = card.querySelector('.quest-bar-fill');
        const txt = card.querySelector('.quest-progress-text');
        const btn = card.querySelector('button[data-action="claim"]');
        const pct = Math.min(100, Math.round((prog / q.target) * 100));
        if (fill) fill.style.width = pct + '%';
        if (txt) txt.textContent = formatNum(prog) + ' / ' + formatNum(q.target);
        if (btn) {
          btn.disabled = !ready;
          btn.className = 'pixel-btn ' + (ready ? 'primary-btn ' : '') + 'xs-btn';
        }
        card.className = 'quest-card' + (claimed ? ' claimed' : ready ? ' completed' : '');
      }
    });

    document.getElementById('quest-ready-badge').classList.toggle('hidden', readyCount === 0);

    updateTutorialLiveStatus();
    positionDomCoachPointer();

    const claimPinnedBtn = document.getElementById('btn-pinned-claim');
    if (pinned) {
      document.getElementById('pinned-quest-title').textContent = pinned.q.title + ' - ' + pinned.q.desc;
      const pct = Math.min(100, Math.round((pinned.prog / pinned.q.target) * 100));
      document.getElementById('pinned-quest-fill').style.width = pct + '%';
      document.getElementById('pinned-quest-progress').textContent =
        formatNum(pinned.prog) + ' / ' + formatNum(pinned.q.target);
      claimPinnedBtn.classList.toggle('hidden', !pinned.ready || pinned.q.rewardCoins === 0);
      claimPinnedBtn.dataset.questId = pinned.q.id;
    } else {
      document.getElementById('pinned-quest-title').textContent = 'All Holiday Orders Completed!';
      document.getElementById('pinned-quest-fill').style.width = '100%';
      document.getElementById('pinned-quest-progress').textContent = 'DONE';
      claimPinnedBtn.classList.add('hidden');
    }
  }

  function renderTutorialBanner() {
    const banner = document.getElementById('tutorial-banner');
    const nextBtn = document.getElementById('btn-tutorial-next');
    const skipBtn = document.getElementById('btn-skip-tutorial');
    const statusPill = document.getElementById('tutorial-status-text');
    const fill = document.getElementById('tutorial-progress-fill');

    if (tutorialFinishedBanner) {
      banner.classList.remove('hidden');
      document.getElementById('tutorial-step-label').textContent = 'TUTORIAL COMPLETE!';
      document.getElementById('tutorial-text').textContent =
        'You know how to carve, automate, claim orders, and paint toys! Keep expanding toward 35,000 Gold!';
      statusPill.textContent = '+30G BONUS';
      fill.style.width = '100%';
      nextBtn.classList.add('hidden');
      skipBtn.textContent = 'GOT IT';
      return;
    }

    if (state.tutorialSkipped || state.tutorialStep >= TUTORIAL_STEPS.length) {
      banner.classList.add('hidden');
      positionDomCoachPointer();
      return;
    }

    const step = TUTORIAL_STEPS[state.tutorialStep];
    banner.classList.remove('hidden');
    skipBtn.textContent = 'SKIP';
    document.getElementById('tutorial-step-label').textContent =
      'STEP ' + (state.tutorialStep + 1) + ' / ' + TUTORIAL_STEPS.length + ' - ' + step.title.toUpperCase();
    document.getElementById('tutorial-text').textContent = step.text;
    nextBtn.classList.toggle('hidden', !tutorialReplayMode);
    updateTutorialLiveStatus();
  }

  function updateTutorialLiveStatus() {
    if (tutorialFinishedBanner || state.tutorialSkipped || state.tutorialStep >= TUTORIAL_STEPS.length) return;
    const step = TUTORIAL_STEPS[state.tutorialStep];
    const status = step.getStatus ? step.getStatus(state) : { current: 0, max: 1, label: '' };
    const pct = status.max > 0 ? Math.min(100, Math.round((status.current / status.max) * 100)) : 0;
    const fill = document.getElementById('tutorial-progress-fill');
    const pill = document.getElementById('tutorial-status-text');
    if (fill) fill.style.width = pct + '%';
    if (pill) pill.textContent = status.label;
  }

  function updateTutorialHighlights() {
    document.querySelectorAll('.tutorial-highlight').forEach((el) => el.classList.remove('tutorial-highlight'));
    if (tutorialFinishedBanner || state.tutorialSkipped || state.tutorialStep >= TUTORIAL_STEPS.length) {
      positionDomCoachPointer();
      return;
    }
    const step = TUTORIAL_STEPS[state.tutorialStep];
    const targetEl = document.getElementById(step.target);
    if (targetEl) targetEl.classList.add('tutorial-highlight');
    positionDomCoachPointer();
  }

  function positionDomCoachPointer() {
    const coach = document.getElementById('dom-coach-pointer');
    if (!coach) return;
    const modalOpen =
      !document.getElementById('modal-modes').classList.contains('hidden') ||
      !document.getElementById('modal-victory').classList.contains('hidden');

    if (
      modalOpen ||
      tutorialFinishedBanner ||
      state.tutorialSkipped ||
      state.tutorialStep >= TUTORIAL_STEPS.length
    ) {
      coach.classList.add('hidden');
      return;
    }

    const step = TUTORIAL_STEPS[state.tutorialStep];
    if (!step || step.target.startsWith('canvas-')) {
      coach.classList.add('hidden');
      return;
    }

    const targetEl = document.getElementById(step.target);
    if (!targetEl || targetEl.classList.contains('hidden')) {
      coach.classList.add('hidden');
      return;
    }

    const rect = targetEl.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      coach.classList.add('hidden');
      return;
    }

    document.getElementById('dom-coach-label').textContent = step.coachLabel || 'CLICK!';
    coach.classList.remove('hidden');
    const cRect = coach.getBoundingClientRect();
    const left = Math.max(8, Math.round(rect.left - cRect.width - 10));
    const top = Math.max(8, Math.round(rect.top + rect.height / 2 - cRect.height / 2));
    coach.style.left = left + 'px';
    coach.style.top = top + 'px';
  }

  function showVictoryModal() {
    const modal = document.getElementById('modal-victory');
    const grid = document.getElementById('victory-stats');
    grid.innerHTML = `
      <div class="victory-stat-box">
        <span class="stat-label">CLEAR TIME</span>
        <span class="stat-value">${formatTime(state.elapsedSec, true)}</span>
      </div>
      <div class="victory-stat-box">
        <span class="stat-label">TOYS SHIPPED</span>
        <span class="stat-value">${formatNum(state.stats.totalShipped)}</span>
      </div>
      <div class="victory-stat-box">
        <span class="stat-label">TOTAL GOLD</span>
        <span class="stat-value">${formatNum(Math.floor(state.totalEarned))}G</span>
      </div>
      <div class="victory-stat-box">
        <span class="stat-label">GOLDEN TOYS</span>
        <span class="stat-value">${formatNum(state.stats.goldenShipped)}</span>
      </div>
    `;
    modal.classList.remove('hidden');
  }

  function startNewRun(mode) {
    state = createInitialState(mode);
    tutorialReplayMode = false;
    tutorialFinishedBanner = false;
    lastRevealSig = '';
    particles = [];
    ripples = [];
    floatingTexts = [];
    sparks = [];
    recentCoinSamples = [];
    saveState();
    applyModeBadge();
    checkProgressiveReveal();
    renderTutorialBanner();
    updateTutorialHighlights();
    updateUI();
  }

  function applyModeBadge() {
    const el = document.getElementById('mode-badge');
    if (state.mode === 'speedrun') el.textContent = 'CHRISTMAS EVE RUSH';
    else if (state.mode === 'endless') el.textContent = 'ENDLESS NORTH POLE';
    else el.textContent = 'COZY WORKSHOP';
  }

  function formatNum(n) {
    return Math.floor(n).toLocaleString('en-US');
  }

  function formatTime(sec, showTenths) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    const mm = String(m).padStart(2, '0');
    const ss = String(s).padStart(2, '0');
    if (showTenths) return mm + ':' + ss + '.' + Math.floor((sec % 1) * 10);
    return mm + ':' + ss;
  }

  function bindEvents() {
    canvas.addEventListener('click', handleCanvasClick);

    document.querySelectorAll('.dock-tab').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        activeTab = tabBtn.dataset.tab;
        document.querySelectorAll('.dock-tab').forEach((b) => b.classList.remove('active'));
        document.querySelectorAll('.tab-pane').forEach((p) => p.classList.remove('active'));
        tabBtn.classList.add('active');
        document.getElementById('tab-' + activeTab).classList.add('active');
        SFX.click();
      });
    });

    document.querySelector('.dock-body').addEventListener('click', (evt) => {
      const btn = evt.target.closest('button[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      if (action === 'unlock') unlockLine(btn.dataset.line);
      else if (action === 'crafter') buyCrafter(btn.dataset.line);
      else if (action === 'belt') buyLineFeature(btn.dataset.line, 'belt', TOY_LINES.find((l) => l.id === btn.dataset.line).beltCost);
      else if (action === 'stamper') buyLineFeature(btn.dataset.line, 'stamper', TOY_LINES.find((l) => l.id === btn.dataset.line).stamperCost);
      else if (action === 'wrapper') buyLineFeature(btn.dataset.line, 'wrapper', TOY_LINES.find((l) => l.id === btn.dataset.line).wrapperCost);
      else if (action === 'overdrive') buyLineFeature(btn.dataset.line, 'overdrive', TOY_LINES.find((l) => l.id === btn.dataset.line).overdriveCost);
      else if (action === 'tech') buyTech(btn.dataset.tech);
      else if (action === 'claim') claimQuest(btn.dataset.quest);
    });

    document.getElementById('btn-pinned-claim').addEventListener('click', (evt) => {
      const qid = evt.currentTarget.dataset.questId;
      if (qid) claimQuest(qid);
    });

    document.getElementById('btn-sound').addEventListener('click', () => {
      const muted = SFX.toggleMute();
      Sprites.bindIcon('icon-sound', muted ? 'soundOff' : 'soundOn');
    });

    document.getElementById('btn-tutorial').addEventListener('click', () => {
      state.tutorialSkipped = false;
      state.tutorialStep = 0;
      tutorialFinishedBanner = false;
      tutorialReplayMode = TUTORIAL_STEPS[0].isDone(state);
      renderTutorialBanner();
      updateTutorialHighlights();
      SFX.click();
    });

    document.getElementById('btn-tutorial-next').addEventListener('click', () => {
      state.tutorialStep += 1;
      if (state.tutorialStep >= TUTORIAL_STEPS.length) {
        tutorialReplayMode = false;
        tutorialFinishedBanner = false;
        state.tutorialSkipped = true;
      } else {
        tutorialReplayMode = TUTORIAL_STEPS[state.tutorialStep].isDone(state);
      }
      renderTutorialBanner();
      updateTutorialHighlights();
      SFX.click();
    });

    document.getElementById('btn-skip-tutorial').addEventListener('click', () => {
      tutorialFinishedBanner = false;
      tutorialReplayMode = false;
      state.tutorialSkipped = true;
      renderTutorialBanner();
      updateTutorialHighlights();
      SFX.click();
    });

    const modalModes = document.getElementById('modal-modes');
    document.getElementById('btn-modes').addEventListener('click', () => {
      updateModalStats();
      modalModes.classList.remove('hidden');
      SFX.click();
    });
    document.getElementById('btn-close-modes').addEventListener('click', () => {
      modalModes.classList.add('hidden');
      SFX.click();
    });
    document.querySelectorAll('.mode-card-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        modalModes.classList.add('hidden');
        startNewRun(btn.dataset.mode);
        SFX.buy();
      });
    });
    document.getElementById('btn-hard-reset').addEventListener('click', () => {
      localStorage.removeItem(SAVE_KEY);
      modalModes.classList.add('hidden');
      startNewRun(state.mode);
      SFX.click();
    });

    const modalVictory = document.getElementById('modal-victory');
    document.getElementById('btn-continue-endless').addEventListener('click', () => {
      state.mode = 'endless';
      modalVictory.classList.add('hidden');
      applyModeBadge();
      updateUI();
      SFX.click();
    });
    document.getElementById('btn-new-run').addEventListener('click', () => {
      modalVictory.classList.add('hidden');
      updateModalStats();
      modalModes.classList.remove('hidden');
      SFX.click();
    });
  }

  function bindAllStaticIcons() {
    Sprites.bindIcon('icon-brand', 'brand');
    Sprites.bindIcon('icon-coin', 'coin');
    Sprites.bindIcon('icon-rate', 'rate');
    Sprites.bindIcon('icon-goal', 'goal');
    Sprites.bindIcon('icon-clock', 'clock');
    Sprites.bindIcon('icon-sound', 'soundOn');
    Sprites.bindIcon('icon-help', 'help');
    Sprites.bindIcon('icon-gear', 'gear');
    Sprites.bindIcon('icon-quest-pin', 'questPin');
    Sprites.bindIcon('icon-stage', 'stage');
    Sprites.bindIcon('icon-flame', 'flame');
    Sprites.bindIcon('icon-tut-pointer', 'pointer');
    Sprites.bindIcon('icon-dom-coach', 'pointer');
    Sprites.bindIcon('icon-tab-lines', 'tabLines');
    Sprites.bindIcon('icon-tab-quests', 'questPin');
    Sprites.bindIcon('icon-tab-upgrades', 'tabUpgrades');
    Sprites.bindIcon('icon-modal-gear', 'gear');
    Sprites.bindIcon('icon-victory-crown', 'crown');
  }

  function loop(now) {
    const dt = Math.min(0.1, (now - lastFrameTime) / 1000);
    lastFrameTime = now;

    stepSimulation(dt);
    renderWorkshop();

    uiTimer += dt;
    if (uiTimer >= 0.1) {
      uiTimer = 0;
      updateUI();
    }

    saveTimer += dt;
    if (saveTimer >= 5) {
      saveTimer = 0;
      saveState();
    }

    requestAnimationFrame(loop);
  }

  function init() {
    canvas = document.getElementById('workshop-canvas');
    ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;

    bindAllStaticIcons();
    initSnow();

    state = loadState() || createInitialState('normal');
    applyModeBadge();
    checkProgressiveReveal();
    renderTutorialBanner();
    updateTutorialHighlights();
    updateUI();
    bindEvents();

    lastFrameTime = performance.now();
    requestAnimationFrame(loop);
  }

  global.addEventListener('DOMContentLoaded', init);
})(window);
