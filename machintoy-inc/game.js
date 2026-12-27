// MachinToy Inc. — Core Game Engine, Rendering, Saves & Prestige

(function () {
  const SAVE_KEY = "machintoy_inc_save_v1";
  const CANVAS_W = 960;
  const CANVAS_H = 540;
  const BELT_Y = 355;

  const { FACTORIES, MACHINES, WORKERS } = window.GameData;
  const { drawSprite, getSpriteDataURL } = window.PixelSprites;
  const AudioFX = window.RetroAudio;

  // --- Formatting Helpers ---
  function formatMoney(n) {
    if (!isFinite(n)) return "$0";
    if (n < 1000) return "$" + Math.floor(n).toLocaleString();
    const suffixes = ["", "K", "M", "B", "T", "Qa", "Qi"];
    const tier = Math.min(
      suffixes.length - 1,
      Math.floor(Math.log10(Math.abs(n)) / 3)
    );
    const scaled = n / Math.pow(1000, tier);
    return "$" + scaled.toFixed(scaled >= 100 ? 0 : scaled >= 10 ? 1 : 2) + suffixes[tier];
  }

  function formatCount(n) {
    if (n < 1000) return Math.floor(n).toLocaleString();
    const suffixes = ["", "K", "M", "B", "T"];
    const tier = Math.min(suffixes.length - 1, Math.floor(Math.log10(n) / 3));
    return (n / Math.pow(1000, tier)).toFixed(1) + suffixes[tier];
  }

  // --- Initial State ---
  function createFreshFactoryState(factoryDef) {
    const toys = {};
    factoryDef.toys.forEach((t, idx) => {
      toys[t.id] = { unlocked: idx === 0, level: 1 };
    });
    return {
      unlocked: factoryDef.unlockCost === 0,
      activeToyId: factoryDef.toys[0].id,
      toys,
      machines: { spawner: 1, painter: 1, packer: 1 },
      workers: { machinist: 0, painter: 0, packer: 0, inspector: 0 },
    };
  }

  function createInitialState() {
    const factories = {};
    FACTORIES.forEach((f) => {
      factories[f.id] = createFreshFactoryState(f);
    });
    return {
      cash: 50,
      lifetimeCash: 50,
      toysSold: 0,
      goldenGears: 0,
      currentFactoryId: "classic",
      factories,
      muted: false,
      lastSavedAt: Date.now(),
    };
  }

  let state = createInitialState();
  let activeTab = "toys";
  let overdriveTimer = 0; // seconds remaining
  let clickBoostTimer = 0; // short burst from clicking machines
  let spawnProgress = 0;
  let beltOffset = 0;
  let animTime = 0;

  // Visual entities on the active factory canvas
  const beltItems = [];
  const floatingTexts = [];
  const collectibles = []; // falling coins & mystery crates
  const particles = [];
  let collectibleCooldown = 6;
  let machineBounces = { spawner: 0, painter: 0, packer: 0 };

  // --- DOM Elements ---
  const canvas = document.getElementById("factory-canvas");
  const ctx = canvas.getContext("2d");
  const elCash = document.getElementById("stat-cash");
  const elCps = document.getElementById("stat-cps");
  const elSold = document.getElementById("stat-sold");
  const elGears = document.getElementById("stat-gears");
  const elSubtitle = document.getElementById("factory-subtitle");
  const elFactoryTabs = document.getElementById("factory-tabs");
  const elTabContent = document.getElementById("tab-content");
  const elActiveToyName = document.getElementById("active-toy-name");
  const elActiveToyValue = document.getElementById("active-toy-value");
  const elActiveToySpeed = document.getElementById("active-toy-speed");
  const elFactoryTier = document.getElementById("factory-tier");
  const elLineOutput = document.getElementById("line-output");
  const elBtnBoost = document.getElementById("btn-boost");
  const elBoostTimer = document.getElementById("boost-timer");
  const elBtnSound = document.getElementById("btn-sound");
  const elBtnSave = document.getElementById("btn-save");
  const elToast = document.getElementById("floating-toast");
  const elModalOverlay = document.getElementById("modal-overlay");
  const elModalTitle = document.getElementById("modal-title");
  const elModalBody = document.getElementById("modal-body");
  const elModalActions = document.getElementById("modal-actions");

  // --- Economy Calculations ---
  function getPrestigeMultiplier() {
    return 1 + state.goldenGears * 0.25;
  }

  function getPendingGears() {
    // 1 Golden Gear per $50,000 lifetime cash (square-root scaling for balanced prestige)
    const total = Math.floor(Math.sqrt(state.lifetimeCash / 50000));
    return Math.max(0, total - state.goldenGears);
  }

  function getFactoryMetrics(factoryId) {
    const fDef = FACTORIES.find((f) => f.id === factoryId);
    const fState = state.factories[factoryId];
    const toyDef = fDef.toys.find((t) => t.id === fState.activeToyId) || fDef.toys[0];
    const toyState = fState.toys[toyDef.id];

    const mSpawner = fState.machines.spawner;
    const mPainter = fState.machines.painter;
    const mPacker = fState.machines.packer;

    const wMach = fState.workers.machinist;
    const wPaint = fState.workers.painter;
    const wPack = fState.workers.packer;
    const wInsp = fState.workers.inspector;

    const boostMult = overdriveTimer > 0 ? 2.2 : clickBoostTimer > 0 ? 1.5 : 1.0;

    const spawnRate =
      (0.55 + (mSpawner - 1) * 0.1) * (1 + wMach * 0.15) * boostMult; // toys per sec
    const beltSpeed =
      (95 + (mPacker - 1) * 14) * (1 + wPack * 0.15) * boostMult; // px per sec

    const toyValue =
      toyDef.baseValue *
      Math.pow(1.28, toyState.level - 1) *
      (1 + (mPainter - 1) * 0.25) *
      (1 + wPaint * 0.2) *
      fDef.multiplier *
      getPrestigeMultiplier();

    const critChance = Math.min(0.65, wInsp * 0.08);
    const avgValue = toyValue * (1 + critChance * 2); // 3x crit adds +2x on crit

    return {
      fDef,
      fState,
      toyDef,
      toyState,
      spawnRate,
      beltSpeed,
      toyValue,
      critChance,
      avgValue,
      cps: spawnRate * avgValue,
    };
  }

  function getTotalCps() {
    let total = 0;
    FACTORIES.forEach((f) => {
      if (state.factories[f.id].unlocked) {
        total += getFactoryMetrics(f.id).cps;
      }
    });
    return total;
  }

  function getMachineCost(mDef, lvl) {
    return Math.floor(mDef.baseCost * Math.pow(mDef.costGrowth, lvl - 1));
  }

  function getWorkerCost(wDef, count) {
    return Math.floor(wDef.baseCost * Math.pow(wDef.costGrowth, count));
  }

  function getToyUpgradeCost(tDef, lvl) {
    return Math.floor(tDef.upgradeBaseCost * Math.pow(1.42, lvl - 1));
  }

  // --- Toast & Modal ---
  let toastTimeout = null;
  function showToast(msg) {
    elToast.textContent = msg;
    elToast.classList.remove("hidden");
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => elToast.classList.add("hidden"), 2200);
  }

  function openModal(title, bodyHtml, buttons) {
    elModalTitle.textContent = title;
    elModalBody.innerHTML = bodyHtml;
    elModalActions.innerHTML = "";
    buttons.forEach((b) => {
      const btn = document.createElement("button");
      btn.className = `pixel-btn ${b.cls || ""}`;
      btn.textContent = b.label;
      btn.onclick = () => {
        elModalOverlay.classList.add("hidden");
        if (b.onClick) b.onClick();
      };
      elModalActions.appendChild(btn);
    });
    elModalOverlay.classList.remove("hidden");
  }

  // --- Actions ---
  function addCash(amount) {
    state.cash += amount;
    state.lifetimeCash += amount;
  }

  function triggerOverdrive() {
    if (overdriveTimer > 0) return;
    overdriveTimer = 15;
    AudioFX.playCrate();
    showToast("⚡ OVERDRIVE! 2.2x Speed for 15s!");
    updateHUD();
  }

  function switchFactory(factoryId) {
    if (!state.factories[factoryId].unlocked) return;
    state.currentFactoryId = factoryId;
    beltItems.length = 0;
    collectibles.length = 0;
    floatingTexts.length = 0;
    AudioFX.playClick();
    renderFactoryTabs();
    renderPanel();
    updateHUD();
  }

  function unlockFactory(factoryId) {
    const fDef = FACTORIES.find((f) => f.id === factoryId);
    const fState = state.factories[factoryId];
    if (fState.unlocked || state.cash < fDef.unlockCost) return;
    state.cash -= fDef.unlockCost;
    fState.unlocked = true;
    AudioFX.playPrestige();
    showToast(`🏭 Unlocked ${fDef.name}!`);
    switchFactory(factoryId);
  }

  function selectOrUnlockToy(toyId) {
    const fDef = FACTORIES.find((f) => f.id === state.currentFactoryId);
    const fState = state.factories[state.currentFactoryId];
    const tDef = fDef.toys.find((t) => t.id === toyId);
    const tState = fState.toys[toyId];

    if (!tState.unlocked) {
      if (state.cash < tDef.unlockCost) return;
      state.cash -= tDef.unlockCost;
      tState.unlocked = true;
      fState.activeToyId = toyId;
      AudioFX.playUpgrade();
      showToast(`🧸 Launched ${tDef.name}!`);
    } else {
      fState.activeToyId = toyId;
      AudioFX.playClick();
    }
    renderPanel();
    updateHUD();
  }

  function upgradeToy(toyId) {
    const fDef = FACTORIES.find((f) => f.id === state.currentFactoryId);
    const fState = state.factories[state.currentFactoryId];
    const tDef = fDef.toys.find((t) => t.id === toyId);
    const tState = fState.toys[toyId];
    const cost = getToyUpgradeCost(tDef, tState.level);
    if (state.cash < cost) return;
    state.cash -= cost;
    tState.level += 1;
    AudioFX.playUpgrade();
    renderPanel();
    updateHUD();
  }

  function upgradeMachine(machineId) {
    const mDef = MACHINES.find((m) => m.id === machineId);
    const fState = state.factories[state.currentFactoryId];
    const lvl = fState.machines[machineId];
    const cost = getMachineCost(mDef, lvl);
    if (state.cash < cost) return;
    state.cash -= cost;
    fState.machines[machineId] += 1;
    machineBounces[machineId] = 1;
    AudioFX.playUpgrade();
    renderPanel();
    updateHUD();
  }

  function hireWorker(workerId) {
    const wDef = WORKERS.find((w) => w.id === workerId);
    const fState = state.factories[state.currentFactoryId];
    const count = fState.workers[workerId];
    const cost = getWorkerCost(wDef, count);
    if (state.cash < cost) return;
    state.cash -= cost;
    fState.workers[workerId] += 1;
    AudioFX.playUpgrade();
    showToast(`👷 Hired ${wDef.name}!`);
    renderPanel();
    updateHUD();
  }

  function performPrestige() {
    const gain = getPendingGears();
    if (gain <= 0) return;
    const newGears = state.goldenGears + gain;
    const muted = state.muted;
    state = createInitialState();
    state.goldenGears = newGears;
    state.muted = muted;
    beltItems.length = 0;
    collectibles.length = 0;
    floatingTexts.length = 0;
    AudioFX.playPrestige();
    saveGame();
    renderFactoryTabs();
    renderPanel();
    updateHUD();
    showToast(`⚙ Prestiged! +${gain} Golden Gears!`);
  }

  // --- UI Rendering ---
  function renderFactoryTabs() {
    elFactoryTabs.innerHTML = "";
    FACTORIES.forEach((f) => {
      const fState = state.factories[f.id];
      const btn = document.createElement("button");
      btn.className = `factory-tab ${f.id === state.currentFactoryId ? "active" : ""} ${
        !fState.unlocked ? "locked" : ""
      }`;
      btn.textContent = fState.unlocked ? f.shortName : `🔒 ${f.shortName}`;
      btn.onclick = () => {
        if (fState.unlocked) {
          switchFactory(f.id);
        } else {
          activeTab = "factories";
          document.querySelectorAll(".panel-tab").forEach((t) => {
            t.classList.toggle("active", t.dataset.tab === "factories");
          });
          renderPanel();
        }
      };
      elFactoryTabs.appendChild(btn);
    });
  }

  function renderPanel() {
    const metrics = getFactoryMetrics(state.currentFactoryId);
    const { fDef, fState } = metrics;
    elTabContent.innerHTML = "";

    if (activeTab === "toys") {
      const intro = document.createElement("div");
      intro.className = "section-intro";
      intro.textContent =
        "Launch new toys and upgrade their quality! Only one toy line runs per factory—switch anytime.";
      elTabContent.appendChild(intro);

      fDef.toys.forEach((t) => {
        const tState = fState.toys[t.id];
        const isActive = fState.activeToyId === t.id && tState.unlocked;
        const upgCost = getToyUpgradeCost(t, tState.level);

        const card = document.createElement("div");
        card.className = `item-card ${isActive ? "active-card" : ""}`;
        card.innerHTML = `
          <div class="item-left">
            <img class="sprite-preview" src="${getSpriteDataURL(t.sprite, 4)}" alt="${t.name}" />
            <div class="item-info">
              <h3>${t.name} ${tState.unlocked ? `(Lv.${tState.level})` : ""}</h3>
              <p>${t.desc}</p>
              <div class="item-meta">
                <span class="mini-badge green">Base: ${formatMoney(
                  t.baseValue * Math.pow(1.28, tState.level - 1) * fDef.multiplier
                )}</span>
                ${isActive ? '<span class="mini-badge gold">★ PRODUCING</span>' : ""}
              </div>
            </div>
          </div>
          <div class="item-actions"></div>
        `;
        const actions = card.querySelector(".item-actions");

        if (!tState.unlocked) {
          const btnUnlock = document.createElement("button");
          btnUnlock.className = "pixel-btn btn-pink";
          btnUnlock.textContent = `Launch ${formatMoney(t.unlockCost)}`;
          btnUnlock.disabled = state.cash < t.unlockCost;
          btnUnlock.onclick = () => selectOrUnlockToy(t.id);
          actions.appendChild(btnUnlock);
        } else {
          if (!isActive) {
            const btnUse = document.createElement("button");
            btnUse.className = "pixel-btn btn-blue";
            btnUse.textContent = "Produce";
            btnUse.onclick = () => selectOrUnlockToy(t.id);
            actions.appendChild(btnUse);
          }
          const btnUpg = document.createElement("button");
          btnUpg.className = "pixel-btn btn-green";
          btnUpg.textContent = `Upgrade ${formatMoney(upgCost)}`;
          btnUpg.disabled = state.cash < upgCost;
          btnUpg.onclick = () => upgradeToy(t.id);
          actions.appendChild(btnUpg);
        }
        elTabContent.appendChild(card);
      });
    } else if (activeTab === "machines") {
      const intro = document.createElement("div");
      intro.className = "section-intro";
      intro.textContent =
        "Upgrade your 3 assembly machines! You can also click machines directly on the factory floor for a speed burst.";
      elTabContent.appendChild(intro);

      MACHINES.forEach((m) => {
        const lvl = fState.machines[m.id];
        const cost = getMachineCost(m, lvl);
        const card = document.createElement("div");
        card.className = "item-card";
        card.innerHTML = `
          <div class="item-left">
            <div class="sprite-preview" style="display:grid;place-items:center;font-size:22px;color:${m.color}">⚙</div>
            <div class="item-info">
              <h3>${m.name} (Lv.${lvl})</h3>
              <p>${m.desc}</p>
              <div class="item-meta">
                <span class="mini-badge">${m.effectText(lvl)}</span>
              </div>
            </div>
          </div>
          <div class="item-actions">
            <button class="pixel-btn btn-green" ${
              state.cash < cost ? "disabled" : ""
            }>Upgrade ${formatMoney(cost)}</button>
          </div>
        `;
        card.querySelector("button").onclick = () => upgradeMachine(m.id);
        elTabContent.appendChild(card);
      });
    } else if (activeTab === "workers") {
      const intro = document.createElement("div");
      intro.className = "section-intro";
      intro.textContent =
        "Hire pixel-art workers! They appear on your factory floor and permanently boost this factory.";
      elTabContent.appendChild(intro);

      WORKERS.forEach((w) => {
        const count = fState.workers[w.id];
        const cost = getWorkerCost(w, count);
        const card = document.createElement("div");
        card.className = "item-card";
        card.innerHTML = `
          <div class="item-left">
            <img class="sprite-preview" src="${getSpriteDataURL(w.sprite, 4)}" alt="${w.name}" />
            <div class="item-info">
              <h3>${w.name} (${count} hired)</h3>
              <p>${w.desc}</p>
            </div>
          </div>
          <div class="item-actions">
            <button class="pixel-btn btn-accent" ${
              state.cash < cost ? "disabled" : ""
            }>Hire ${formatMoney(cost)}</button>
          </div>
        `;
        card.querySelector("button").onclick = () => hireWorker(w.id);
        elTabContent.appendChild(card);
      });
    } else if (activeTab === "factories") {
      const pending = getPendingGears();
      const prestigeCard = document.createElement("div");
      prestigeCard.className = "item-card active-card";
      prestigeCard.innerHTML = `
        <div class="item-left">
          <div class="sprite-preview" style="display:grid;place-items:center;font-size:24px;color:#ffd447">⚙</div>
          <div class="item-info">
            <h3>Sell Company (Prestige)</h3>
            <p>Reset cash &amp; factories to claim <strong>+${pending} Golden Gears</strong> (+25% global value each). Next gear at $50K+ lifetime.</p>
            <div class="item-meta">
              <span class="mini-badge gold">Current: ${state.goldenGears} Gears (${getPrestigeMultiplier().toFixed(2)}x)</span>
            </div>
          </div>
        </div>
        <div class="item-actions">
          <button class="pixel-btn btn-pink" ${pending <= 0 ? "disabled" : ""}>Claim +${pending} ⚙</button>
        </div>
      `;
      prestigeCard.querySelector("button").onclick = () => {
        openModal(
          "Sell MachinToy Inc.?",
          `You will reset your factories and cash to claim <strong>+${pending} Golden Gears</strong>, giving a permanent <strong>${(
            1 +
            (state.goldenGears + pending) * 0.25
          ).toFixed(2)}x</strong> multiplier!`,
          [
            { label: "Cancel", cls: "btn-secondary" },
            { label: "Sell & Prestige!", cls: "btn-pink", onClick: performPrestige },
          ]
        );
      };
      elTabContent.appendChild(prestigeCard);

      FACTORIES.forEach((f) => {
        const fState = state.factories[f.id];
        const isCurrent = f.id === state.currentFactoryId;
        const card = document.createElement("div");
        card.className = `item-card ${isCurrent ? "active-card" : ""}`;
        card.innerHTML = `
          <div class="item-left">
            <div class="sprite-preview" style="display:grid;place-items:center;font-size:20px;background:${f.theme.wallTop}">🏭</div>
            <div class="item-info">
              <h3>${f.name}</h3>
              <p>Factory Multiplier: <strong>${f.multiplier}x</strong> toy value.</p>
              <div class="item-meta">
                <span class="mini-badge ${fState.unlocked ? "green" : "pink"}">${
                  fState.unlocked ? "OPERATING" : "LOCKED"
                }</span>
              </div>
            </div>
          </div>
          <div class="item-actions"></div>
        `;
        const actions = card.querySelector(".item-actions");
        if (!fState.unlocked) {
          const btn = document.createElement("button");
          btn.className = "pixel-btn btn-pink";
          btn.textContent = `Buy ${formatMoney(f.unlockCost)}`;
          btn.disabled = state.cash < f.unlockCost;
          btn.onclick = () => unlockFactory(f.id);
          actions.appendChild(btn);
        } else if (!isCurrent) {
          const btn = document.createElement("button");
          btn.className = "pixel-btn btn-blue";
          btn.textContent = "Visit";
          btn.onclick = () => switchFactory(f.id);
          actions.appendChild(btn);
        }
        elTabContent.appendChild(card);
      });
    }
  }

  function updateHUD() {
    const metrics = getFactoryMetrics(state.currentFactoryId);
    const totalCps = getTotalCps();

    elCash.textContent = formatMoney(state.cash);
    elCps.textContent = formatMoney(totalCps) + "/s";
    elSold.textContent = formatCount(state.toysSold);
    elGears.textContent = `${state.goldenGears} (${getPrestigeMultiplier().toFixed(2)}x)`;
    elSubtitle.textContent = metrics.fDef.name;

    elActiveToyName.textContent = metrics.toyDef.name;
    elActiveToyValue.textContent = `${formatMoney(metrics.avgValue)} / toy`;
    elActiveToySpeed.textContent = `${metrics.spawnRate.toFixed(1)}/s`;
    const tier =
      metrics.fState.machines.spawner +
      metrics.fState.machines.painter +
      metrics.fState.machines.packer -
      2;
    elFactoryTier.textContent = `Lv. ${tier}`;
    elLineOutput.textContent = `${Math.round(metrics.spawnRate * 60)} toys/min`;

    if (overdriveTimer > 0) {
      elBtnBoost.disabled = true;
      elBoostTimer.textContent = `(${Math.ceil(overdriveTimer)}s)`;
    } else {
      elBtnBoost.disabled = false;
      elBoostTimer.textContent = "";
    }

    elBtnSound.textContent = state.muted ? "🔇" : "🔊";

    // Refresh affordability of visible buttons without full DOM rebuild
    const btns = elTabContent.querySelectorAll("button");
    // Only do lightweight refresh if modal is closed
    if (btns.length > 0 && elModalOverlay.classList.contains("hidden")) {
      // Re-render only when affordability changes? Keeping it simple: update disabled states via periodic light refresh
    }
  }

  // --- Canvas Pixel Art Rendering ---
  function drawFactoryBackground(theme) {
    // Wall gradient bands (pixel-art stepped look)
    ctx.fillStyle = theme.wallTop;
    ctx.fillRect(0, 0, CANVAS_W, 180);
    ctx.fillStyle = theme.wallBottom;
    ctx.fillRect(0, 180, CANVAS_W, 200);

    // Wall trim stripe
    ctx.fillStyle = "#121020";
    ctx.fillRect(0, 376, CANVAS_W, 4);

    // Factory floor
    ctx.fillStyle = theme.floor;
    ctx.fillRect(0, 380, CANVAS_W, CANVAS_H - 380);
    ctx.fillStyle = theme.floorTrim;
    ctx.fillRect(0, 380, CANVAS_W, 10);

    // Floor tiles
    ctx.fillStyle = "rgba(18, 16, 32, 0.16)";
    for (let x = 0; x < CANVAS_W; x += 64) {
      ctx.fillRect(x, 390, 4, CANVAS_H - 390);
    }

    // Windows
    const winXs = [90, 340, 590];
    winXs.forEach((wx) => {
      ctx.fillStyle = "#121020";
      ctx.fillRect(wx - 4, 52, 108, 88);
      ctx.fillStyle = theme.windowGlow;
      ctx.fillRect(wx, 56, 100, 80);
      // Window panes
      ctx.fillStyle = "#121020";
      ctx.fillRect(wx + 48, 56, 4, 80);
      ctx.fillRect(wx, 94, 100, 4);
    });

    // Toyland bunting flags
    const flagColors = [theme.banner, "#ffd447", "#5ce67e", "#4cc9f0"];
    for (let i = 0; i < 16; i++) {
      const fx = 20 + i * 58;
      ctx.fillStyle = "#121020";
      ctx.fillRect(fx, 14, 44, 4);
      ctx.fillStyle = flagColors[i % flagColors.length];
      ctx.beginPath();
      ctx.moveTo(fx + 4, 18);
      ctx.lineTo(fx + 40, 18);
      ctx.lineTo(fx + 22, 40);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawConveyorBelt() {
    // Support legs
    ctx.fillStyle = "#2b2744";
    [120, 320, 520, 720].forEach((lx) => {
      ctx.fillRect(lx, BELT_Y + 28, 16, 42);
      ctx.strokeStyle = "#121020";
      ctx.lineWidth = 3;
      ctx.strokeRect(lx, BELT_Y + 28, 16, 42);
    });

    // Belt frame
    ctx.fillStyle = "#121020";
    ctx.fillRect(70, BELT_Y, 760, 32);
    ctx.fillStyle = "#495057";
    ctx.fillRect(74, BELT_Y + 4, 752, 24);

    // Animated belt treads
    ctx.fillStyle = "#adb5bd";
    const step = 28;
    const shift = Math.floor(beltOffset) % step;
    for (let x = 80 + shift; x < 816; x += step) {
      ctx.fillRect(x, BELT_Y + 6, 8, 6);
    }

    // Rollers
    for (let rx = 92; rx <= 808; rx += 64) {
      ctx.fillStyle = "#ffd447";
      ctx.fillRect(rx - 6, BELT_Y + 14, 12, 12);
      ctx.fillStyle = "#121020";
      ctx.fillRect(rx - 2, BELT_Y + 18, 4, 4);
    }
  }

  function drawMachine(mDef, lvl, bounce) {
    const mx = mDef.x;
    const by = BELT_Y - 120 - bounce * 8;

    // Overhead pipe
    ctx.fillStyle = "#495057";
    ctx.fillRect(mx + 26, 0, 28, by);
    ctx.strokeStyle = "#121020";
    ctx.lineWidth = 3;
    ctx.strokeRect(mx + 26, 0, 28, by);

    // Machine body
    ctx.fillStyle = mDef.color;
    ctx.fillRect(mx - 10, by, 100, 92);
    ctx.strokeStyle = "#121020";
    ctx.lineWidth = 4;
    ctx.strokeRect(mx - 10, by, 100, 92);

    // Machine screen / gauge
    ctx.fillStyle = "#121020";
    ctx.fillRect(mx + 4, by + 14, 72, 34);
    ctx.fillStyle = overdriveTimer > 0 ? "#ffd447" : "#5ce67e";
    ctx.fillRect(mx + 8, by + 18, 64, 26);

    // Level label on machine
    ctx.fillStyle = "#121020";
    ctx.font = "bold 14px Courier New";
    ctx.textAlign = "center";
    ctx.fillText(`LV.${lvl}`, mx + 40, by + 36);

    // Nozzle / press
    const pulse = Math.sin(animTime * 8) * 3;
    ctx.fillStyle = "#adb5bd";
    ctx.fillRect(mx + 20, by + 92, 40, 18 + pulse);
    ctx.strokeRect(mx + 20, by + 92, 40, 18 + pulse);

    // Nameplate
    ctx.fillStyle = "#fff8e7";
    ctx.font = "bold 12px Courier New";
    ctx.fillText(mDef.name.toUpperCase(), mx + 40, by - 8);
  }

  function drawShippingDock() {
    // Pixel-art shipping truck / chute at right end of belt
    const dx = 825;
    const dy = BELT_Y - 58;
    ctx.fillStyle = "#ff4d6d";
    ctx.fillRect(dx, dy, 118, 92);
    ctx.strokeStyle = "#121020";
    ctx.lineWidth = 4;
    ctx.strokeRect(dx, dy, 118, 92);

    ctx.fillStyle = "#ffd447";
    ctx.fillRect(dx + 12, dy + 14, 94, 24);
    ctx.fillStyle = "#121020";
    ctx.font = "bold 13px Courier New";
    ctx.textAlign = "center";
    ctx.fillText("SELL DOCK", dx + 59, dy + 31);

    // Wheels
    [dx + 22, dx + 82].forEach((wx) => {
      ctx.fillStyle = "#121020";
      ctx.fillRect(wx, dy + 86, 24, 24);
      ctx.fillStyle = "#adb5bd";
      ctx.fillRect(wx + 6, dy + 92, 12, 12);
    });
  }

  function drawWorkers(fState) {
    const spots = [
      { id: "machinist", x: 110 },
      { id: "painter", x: 380 },
      { id: "packer", x: 650 },
      { id: "inspector", x: 775 },
    ];
    spots.forEach((s, idx) => {
      const count = fState.workers[s.id];
      const shown = Math.min(3, count);
      for (let i = 0; i < shown; i++) {
        const bob = Math.abs(Math.sin(animTime * 5 + idx + i)) * 5;
        drawSprite(ctx, s.id, s.x + i * 28, BELT_Y + 36 - bob, 3.2);
      }
      if (count > 3) {
        ctx.fillStyle = "#ffd447";
        ctx.font = "bold 12px Courier New";
        ctx.textAlign = "left";
        ctx.fillText(`+${count - 3}`, s.x + 86, BELT_Y + 62);
      }
    });
  }

  // --- Simulation Loop ---
  let lastTime = performance.now();
  let saveTimer = 0;
  let uiRefreshTimer = 0;

  function tick(now) {
    const dt = Math.min(0.1, (now - lastTime) / 1000);
    lastTime = now;
    animTime += dt;

    if (overdriveTimer > 0) overdriveTimer = Math.max(0, overdriveTimer - dt);
    if (clickBoostTimer > 0) clickBoostTimer = Math.max(0, clickBoostTimer - dt);

    Object.keys(machineBounces).forEach((k) => {
      machineBounces[k] = Math.max(0, machineBounces[k] - dt * 5);
    });

    // Passive income for background unlocked factories
    FACTORIES.forEach((f) => {
      if (f.id !== state.currentFactoryId && state.factories[f.id].unlocked) {
        const m = getFactoryMetrics(f.id);
        addCash(m.cps * dt);
        state.toysSold += m.spawnRate * dt;
      }
    });

    // Active factory visual simulation
    const metrics = getFactoryMetrics(state.currentFactoryId);
    beltOffset += metrics.beltSpeed * dt;
    spawnProgress += metrics.spawnRate * dt;

    while (spawnProgress >= 1) {
      spawnProgress -= 1;
      if (beltItems.length < 28) {
        beltItems.push({
          x: 168,
          sprite: metrics.toyDef.sprite,
          painted: false,
          packed: false,
          isCrit: Math.random() < metrics.critChance,
        });
      } else {
        // Still award cash if belt is saturated
        const mult = Math.random() < metrics.critChance ? 3 : 1;
        addCash(metrics.toyValue * mult);
        state.toysSold += 1;
      }
    }

    // Move items on conveyor belt
    for (let i = beltItems.length - 1; i >= 0; i--) {
      const item = beltItems[i];
      item.x += metrics.beltSpeed * dt;

      if (!item.painted && item.x >= 445) {
        item.painted = true;
        spawnParticles(460, BELT_Y - 12, "#ff5d8f", 4);
      }
      if (!item.packed && item.x >= 715) {
        item.packed = true;
        spawnParticles(730, BELT_Y - 12, "#5ce67e", 4);
      }

      if (item.x >= 835) {
        const mult = item.isCrit ? 3 : 1;
        const earned = metrics.toyValue * mult;
        addCash(earned);
        state.toysSold += 1;
        AudioFX.playSell();
        floatingTexts.push({
          x: 865,
          y: BELT_Y - 68,
          text: item.isCrit ? `★ ${formatMoney(earned)}!` : `+${formatMoney(earned)}`,
          color: item.isCrit ? "#ffd447" : "#5ce67e",
          life: 1.1,
        });
        beltItems.splice(i, 1);
      }
    }

    // Collectibles (falling coins & mystery crates)
    collectibleCooldown -= dt;
    if (collectibleCooldown <= 0) {
      collectibleCooldown = 9 + Math.random() * 8;
      const isCrate = Math.random() < 0.3;
      collectibles.push({
        type: isCrate ? "crate" : "coin",
        x: 120 + Math.random() * 680,
        y: -36,
        vy: 55 + Math.random() * 25,
      });
    }

    for (let i = collectibles.length - 1; i >= 0; i--) {
      const c = collectibles[i];
      c.y += c.vy * dt;
      if (c.y > CANVAS_H + 40) collectibles.splice(i, 1);
    }

    // Floating texts & particles
    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const ft = floatingTexts[i];
      ft.y -= 34 * dt;
      ft.life -= dt;
      if (ft.life <= 0) floatingTexts.splice(i, 1);
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    // Render scene
    renderCanvas(metrics);

    // Periodic UI & Save
    uiRefreshTimer += dt;
    if (uiRefreshTimer >= 0.25) {
      uiRefreshTimer = 0;
      updateHUD();
      refreshButtonStates();
    }

    saveTimer += dt;
    if (saveTimer >= 5) {
      saveTimer = 0;
      saveGame();
    }

    requestAnimationFrame(tick);
  }

  function spawnParticles(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 90,
        vy: -30 - Math.random() * 60,
        color,
        life: 0.45,
      });
    }
  }

  function renderCanvas(metrics) {
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    drawFactoryBackground(metrics.fDef.theme);
    drawConveyorBelt();

    // Draw items on belt
    beltItems.forEach((item) => {
      const spriteKey = item.packed ? "box" : item.sprite;
      drawSprite(ctx, spriteKey, item.x, BELT_Y - 36, 3);
      if (item.isCrit) {
        ctx.fillStyle = "#ffd447";
        ctx.font = "bold 12px Courier New";
        ctx.textAlign = "center";
        ctx.fillText("★", item.x + 18, BELT_Y - 40);
      }
    });

    // Machines
    MACHINES.forEach((m) => {
      drawMachine(m, metrics.fState.machines[m.id], machineBounces[m.id]);
    });

    drawShippingDock();
    drawWorkers(metrics.fState);

    // Collectibles
    collectibles.forEach((c) => {
      drawSprite(ctx, c.type, c.x, c.y, 3.5);
    });

    // Particles
    particles.forEach((p) => {
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, 5, 5);
    });

    // Floating texts
    floatingTexts.forEach((ft) => {
      ctx.globalAlpha = Math.max(0, Math.min(1, ft.life));
      ctx.fillStyle = "#121020";
      ctx.font = "bold 15px Courier New";
      ctx.textAlign = "center";
      ctx.fillText(ft.text, ft.x + 2, ft.y + 2);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.globalAlpha = 1;
    });
  }

  function refreshButtonStates() {
    // Re-render panel cleanly if user is idle? Better: update disabled states by re-rendering only when needed,
    // or keep simple by checking affordability on buttons isn't stale:
    // Let's do a lightweight re-render every 0.5s only if no button is hovered? No, re-rendering on 0.25s could drop clicks.
    // Instead, we only update disabled attributes on existing buttons!
    const metrics = getFactoryMetrics(state.currentFactoryId);
    const { fDef, fState } = metrics;
    const cards = elTabContent.querySelectorAll(".item-card");

    if (activeTab === "toys") {
      fDef.toys.forEach((t, idx) => {
        const card = cards[idx];
        if (!card) return;
        const tState = fState.toys[t.id];
        const btns = card.querySelectorAll("button");
        if (!tState.unlocked && btns[0]) {
          btns[0].disabled = state.cash < t.unlockCost;
        } else if (tState.unlocked) {
          const upgBtn = btns[btns.length - 1];
          if (upgBtn) upgBtn.disabled = state.cash < getToyUpgradeCost(t, tState.level);
        }
      });
    } else if (activeTab === "machines") {
      MACHINES.forEach((m, idx) => {
        const card = cards[idx];
        if (!card) return;
        const btn = card.querySelector("button");
        if (btn) btn.disabled = state.cash < getMachineCost(m, fState.machines[m.id]);
      });
    } else if (activeTab === "workers") {
      WORKERS.forEach((w, idx) => {
        const card = cards[idx];
        if (!card) return;
        const btn = card.querySelector("button");
        if (btn) btn.disabled = state.cash < getWorkerCost(w, fState.workers[w.id]);
      });
    }
  }

  // --- Canvas Interaction ---
  canvas.addEventListener("click", (e) => {
    const rect = canvas.getBoundingClientRect();
    const cx = ((e.clientX - rect.left) / rect.width) * CANVAS_W;
    const cy = ((e.clientY - rect.top) / rect.height) * CANVAS_H;

    // Check collectibles first
    for (let i = collectibles.length - 1; i >= 0; i--) {
      const c = collectibles[i];
      if (cx >= c.x - 10 && cx <= c.x + 52 && cy >= c.y - 10 && cy <= c.y + 52) {
        collectibles.splice(i, 1);
        const totalCps = Math.max(15, getTotalCps());
        if (c.type === "coin") {
          const bonus = totalCps * 12;
          addCash(bonus);
          AudioFX.playCoin();
          floatingTexts.push({
            x: cx,
            y: cy,
            text: `+${formatMoney(bonus)}!`,
            color: "#ffd447",
            life: 1.2,
          });
        } else {
          const bonus = totalCps * 25;
          addCash(bonus);
          overdriveTimer = Math.max(overdriveTimer, 10);
          AudioFX.playCrate();
          showToast(`📦 Mystery Crate! +${formatMoney(bonus)} & 10s Overdrive!`);
        }
        updateHUD();
        return;
      }
    }

    // Check machine clicks for speed boost
    let hitMachine = false;
    MACHINES.forEach((m) => {
      if (cx >= m.x - 15 && cx <= m.x + 95 && cy >= BELT_Y - 130 && cy <= BELT_Y) {
        machineBounces[m.id] = 1;
        hitMachine = true;
      }
    });

    if (hitMachine) {
      clickBoostTimer = 1.6;
      spawnProgress += 0.35;
      AudioFX.playClick();
      spawnParticles(cx, cy, "#ffd447", 6);
    }
  });

  // --- Save / Load / Offline ---
  function saveGame() {
    state.lastSavedAt = Date.now();
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch (e) {
      // Ignore storage quota errors
    }
  }

  function loadGame() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.factories) {
        state = { ...createInitialState(), ...parsed };
        AudioFX.setMuted(state.muted);

        const elapsedSec = Math.min(
          8 * 3600,
          Math.max(0, (Date.now() - (state.lastSavedAt || Date.now())) / 1000)
        );
        if (elapsedSec > 15) {
          const earned = getTotalCps() * elapsedSec * 0.65;
          if (earned > 1) {
            addCash(earned);
            openModal(
              "Welcome Back, Boss!",
              `While you were away for <strong>${Math.round(
                elapsedSec / 60
              )} min</strong>, your factories kept running and earned <strong>${formatMoney(
                earned
              )}</strong>!`,
              [{ label: "Collect Cash!", cls: "btn-green" }]
            );
          }
        }
      }
    } catch (e) {
      // Fallback to fresh state
    }
  }

  // --- Event Listeners ---
  document.querySelectorAll(".panel-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeTab = btn.dataset.tab;
      document.querySelectorAll(".panel-tab").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      AudioFX.playClick();
      renderPanel();
    });
  });

  elBtnBoost.addEventListener("click", triggerOverdrive);
  window.addEventListener("keydown", (e) => {
    if (e.code === "Space" && elModalOverlay.classList.contains("hidden")) {
      e.preventDefault();
      triggerOverdrive();
    }
  });

  elBtnSound.addEventListener("click", () => {
    state.muted = !state.muted;
    AudioFX.setMuted(state.muted);
    updateHUD();
  });

  elBtnSave.addEventListener("click", () => {
    saveGame();
    AudioFX.playClick();
    showToast("💾 Game Saved!");
  });

  window.addEventListener("beforeunload", saveGame);

  // --- Boot ---
  loadGame();
  renderFactoryTabs();
  renderPanel();
  updateHUD();
  requestAnimationFrame(tick);
})();
