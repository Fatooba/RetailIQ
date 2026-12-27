/* Progressive unlocks, cozy workshop pacing, quests, and tutorial data. */
(function (global) {
  const GOAL_COINS = 35000;

  const TOY_LINES = [
    {
      id: 'nutcracker',
      name: 'Nutcracker Bench',
      toyName: 'Wooden Nutcracker',
      description: 'Carve rosy-cheeked pinewood soldiers.',
      unlockCost: 0,
      baseValue: 5,
      craftTime: 2.0,
      crafterBaseCost: 12,
      crafterScale: 1.52,
      maxCrafters: 5,
      beltCost: 35,
      stamperCost: 85,
      stamperMult: 2.4,
      wrapperCost: 220,
      wrapperMult: 2.2,
      overdriveCost: 520,
      overdriveSpeedMult: 1.85,
      accent: '#ea7b8e',
      benchColor: '#d4a67c',
    },
    {
      id: 'train',
      name: 'Clockwork Train',
      toyName: 'Pastel Express Train',
      description: 'Wind-up locomotives puffing cozy steam.',
      unlockCost: 150,
      baseValue: 22,
      craftTime: 2.8,
      crafterBaseCost: 140,
      crafterScale: 1.55,
      maxCrafters: 5,
      beltCost: 240,
      stamperCost: 560,
      stamperMult: 2.4,
      wrapperCost: 1250,
      wrapperMult: 2.2,
      overdriveCost: 2400,
      overdriveSpeedMult: 1.85,
      accent: '#6ec498',
      benchColor: '#a8dec3',
    },
    {
      id: 'snowglobe',
      name: 'Snow Globe Studio',
      toyName: 'Winter Snow Globe',
      description: 'Swirling glass domes with tiny cottages.',
      unlockCost: 1100,
      baseValue: 88,
      craftTime: 3.6,
      crafterBaseCost: 950,
      crafterScale: 1.58,
      maxCrafters: 5,
      beltCost: 1650,
      stamperCost: 3400,
      stamperMult: 2.5,
      wrapperCost: 6600,
      wrapperMult: 2.2,
      overdriveCost: 10500,
      overdriveSpeedMult: 1.85,
      accent: '#82c7e6',
      benchColor: '#bae5f7',
    },
    {
      id: 'giftbox',
      name: 'Royal Gift Carousel',
      toyName: 'Heirloom Gift Box',
      description: 'Golden-trimmed keepsakes with satin bows.',
      unlockCost: 5500,
      baseValue: 340,
      craftTime: 4.4,
      crafterBaseCost: 4800,
      crafterScale: 1.6,
      maxCrafters: 5,
      beltCost: 7200,
      stamperCost: 12000,
      stamperMult: 2.5,
      wrapperCost: 18500,
      wrapperMult: 2.3,
      overdriveCost: 24000,
      overdriveSpeedMult: 1.9,
      accent: '#f2c154',
      benchColor: '#fbd2da',
    },
  ];

  const TECH_UPGRADES = [
    {
      id: 'chisels',
      name: 'Warm Elf Chisels',
      icon: 'tabUpgrades',
      desc: 'Clicking benches gives +50% craft progress and extra Cheer.',
      costs: [45, 190, 750, 2600],
    },
    {
      id: 'cheer',
      name: 'Cozy Hearth Magic',
      icon: 'flame',
      desc: 'Extends Jingle Rush (2x speed) duration and boosts Cheer gain.',
      costs: [120, 520, 2100, 6800],
    },
    {
      id: 'logistics',
      name: 'Satin Sleigh Chutes',
      icon: 'goal',
      desc: 'Faster belts and +25% Gold value for all shipped toys.',
      costs: [240, 950, 3400, 9800],
    },
    {
      id: 'waxseal',
      name: 'Golden Star Seals',
      icon: 'crown',
      desc: '+12% chance per rank for any toy to ship as Golden (3x Gold!).',
      costs: [360, 1500, 5000, 14000],
    },
    {
      id: 'tinsel',
      name: 'Wish Star Catcher',
      icon: 'spark',
      desc: 'Spawns floating Wish Stars more often with bigger Gold bursts.',
      costs: [480, 1900, 6200],
    },
  ];

  const QUESTS = [
    {
      id: 'q_ship_3',
      title: 'First Holiday Shipment',
      desc: 'Carve and sell 3 Wooden Nutcrackers.',
      rewardCoins: 25,
      target: 3,
      getProgress: (s) => s.stats.shippedByLine.nutcracker || 0,
    },
    {
      id: 'q_hire_2',
      title: 'Hire a Helper Elf',
      desc: 'Have 2 Helper Elves working at the Nutcracker Bench.',
      rewardCoins: 40,
      target: 2,
      getProgress: (s) => s.lines.nutcracker.crafters,
    },
    {
      id: 'q_belt_1',
      title: 'Rolling Along',
      desc: 'Install a Conveyor Belt on the Nutcracker Bench.',
      rewardCoins: 75,
      target: 1,
      getProgress: (s) => (s.lines.nutcracker.belt ? 1 : 0),
    },
    {
      id: 'q_paint_10',
      title: 'Pastel Coat of Paint',
      desc: 'Paint 10 toys with an overhead Paint Booth.',
      rewardCoins: 140,
      target: 10,
      getProgress: (s) => s.stats.toysPainted,
    },
    {
      id: 'q_unlock_train',
      title: 'All Aboard!',
      desc: 'Unlock the Clockwork Train workshop bay.',
      rewardCoins: 220,
      target: 1,
      getProgress: (s) => (s.lines.train.unlocked ? 1 : 0),
    },
    {
      id: 'q_wrap_20',
      title: 'Pretty Satin Bows',
      desc: 'Wrap 20 toys using Ribbon Wrapper gates.',
      rewardCoins: 450,
      target: 20,
      getProgress: (s) => s.stats.toysWrapped,
    },
    {
      id: 'q_unlock_globe',
      title: 'Winter Wonderland',
      desc: 'Unlock the Snow Globe Studio.',
      rewardCoins: 1100,
      target: 1,
      getProgress: (s) => (s.lines.snowglobe.unlocked ? 1 : 0),
    },
    {
      id: 'q_ship_120',
      title: 'Busy Holiday Workshop',
      desc: 'Ship 120 total toys across all lines.',
      rewardCoins: 1800,
      target: 120,
      getProgress: (s) => s.stats.totalShipped,
    },
    {
      id: 'q_unlock_gift',
      title: 'The Royal Carousel',
      desc: 'Unlock the Royal Gift Carousel.',
      rewardCoins: 4200,
      target: 1,
      getProgress: (s) => (s.lines.giftbox.unlocked ? 1 : 0),
    },
    {
      id: 'q_golden_12',
      title: 'Starry Keepsakes',
      desc: 'Ship 12 Golden Edition toys (unlock Golden Star Seals in UPGRADES).',
      rewardCoins: 6000,
      target: 12,
      getProgress: (s) => s.stats.goldenShipped,
    },
    {
      id: 'q_all_belts',
      title: 'Cozy Full Automation',
      desc: 'Install Conveyor Belts on all 4 workshop lines.',
      rewardCoins: 8000,
      target: 4,
      getProgress: (s) =>
        TOY_LINES.reduce((acc, l) => acc + (s.lines[l.id].belt ? 1 : 0), 0),
    },
    {
      id: 'q_grand_sleigh',
      title: 'Grand Sleigh Delivery',
      desc: 'Collect 35,000 Gold to launch the Christmas Eve Sleigh.',
      rewardCoins: 0,
      target: GOAL_COINS,
      getProgress: (s) => Math.floor(s.coins),
    },
  ];

  const TUTORIAL_STEPS = [
    {
      id: 'craft',
      title: 'Carve Your First Toy',
      target: 'canvas-bench-0',
      coachLabel: 'CLICK!',
      text: 'Click the Nutcracker Bench on the left twice to carve your first wooden toy.',
      getStatus: (s) => {
        const done =
          s.lines.nutcracker.tray.length > 0 ||
          s.lines.nutcracker.items.length > 0 ||
          s.stats.totalShipped > 0;
        const pct = done ? 1 : Math.min(0.99, s.lines.nutcracker.progress);
        return {
          current: done ? 2 : Math.min(1, Math.floor(pct * 2)),
          max: 2,
          label: done ? 'CARVED!' : Math.min(1, s.stats.manualCranks) + ' / 2 CLICKS',
        };
      },
      isDone: (s) =>
        s.lines.nutcracker.tray.length > 0 ||
        s.lines.nutcracker.items.length > 0 ||
        s.stats.totalShipped > 0,
    },
    {
      id: 'collect',
      title: 'Sell From the Basket',
      target: 'canvas-tray-0',
      coachLabel: 'SELL!',
      text: 'Nice! Click the glowing Gift Basket on the right to ship your Nutcracker for Gold.',
      getStatus: (s) => ({
        current: Math.min(1, s.stats.totalShipped),
        max: 1,
        label: s.stats.totalShipped >= 1 ? 'SOLD!' : s.lines.nutcracker.tray.length + ' READY',
      }),
      isDone: (s) => s.stats.totalShipped >= 1,
    },
    {
      id: 'hire',
      title: 'Hire a Helper Elf',
      target: 'hire-nutcracker',
      coachLabel: '+1 ELF!',
      text: 'Carve & sell toys until you have 18 Gold, then click +1 ELF so an elf crafts with you!',
      getStatus: (s) => {
        const g = Math.min(18, Math.floor(s.coins));
        return {
          current: s.lines.nutcracker.crafters >= 2 ? 18 : g,
          max: 18,
          label: g >= 18 ? 'READY! CLICK +1 ELF' : g + ' / 18 GOLD',
        };
      },
      isDone: (s) => s.lines.nutcracker.crafters >= 2,
    },
    {
      id: 'belt',
      title: 'Automate With Conveyor Belt',
      target: 'belt-nutcracker',
      coachLabel: 'BUY BELT!',
      text: 'Save 35 Gold and install the Conveyor Belt to ship toys to the Sleigh automatically.',
      getStatus: (s) => {
        const g = Math.min(35, Math.floor(s.coins));
        return {
          current: s.lines.nutcracker.belt ? 35 : g,
          max: 35,
          label: g >= 35 ? 'READY! BUY BELT' : g + ' / 35 GOLD',
        };
      },
      isDone: (s) => s.lines.nutcracker.belt,
    },
    {
      id: 'claim_order',
      title: 'Claim Holiday Order',
      target: 'btn-pinned-claim',
      coachLabel: 'CLAIM +25G!',
      text: 'Complete the top Holiday Order (ship 3 Nutcrackers) and click CLAIM for +25 Gold!',
      getStatus: (s) => {
        const shipped = Math.min(3, s.stats.shippedByLine.nutcracker || 0);
        return {
          current: s.claimedQuests.q_ship_3 ? 3 : shipped,
          max: 3,
          label: shipped >= 3 ? 'READY! CLICK CLAIM' : shipped + ' / 3 SHIPPED',
        };
      },
      isDone: (s) => !!s.claimedQuests.q_ship_3,
    },
    {
      id: 'stamper',
      title: 'Install Paint Booth (+30G Bonus)',
      target: 'stamper-nutcracker',
      coachLabel: 'PAINT BOOTH!',
      text: 'Save 85 Gold and install the Paint Booth to paint toys pastel (2.4x value) & finish guide!',
      getStatus: (s) => {
        const g = Math.min(85, Math.floor(s.coins));
        return {
          current: s.lines.nutcracker.stamper ? 85 : g,
          max: 85,
          label: g >= 85 ? 'READY! BUY BOOTH' : g + ' / 85 GOLD',
        };
      },
      isDone: (s) => s.lines.nutcracker.stamper,
    },
  ];

  global.WorkshopData = {
    GOAL_COINS,
    TOY_LINES,
    TECH_UPGRADES,
    QUESTS,
    TUTORIAL_STEPS,
  };
})(window);
