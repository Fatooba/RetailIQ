// Code-drawn Pixel Art Engine for MachinToy Inc.
// Renders crisp 12x12 / 14x14 pixel matrices into cached offscreen canvases.

(function () {
  const PALETTE = {
    ".": null,
    K: "#121020", // Dark outline
    W: "#fff8e7", // Cream white
    S: "#ffd6a5", // Skin / warm beige
    Y: "#ffd447", // Bright yellow / gold
    O: "#ff924c", // Orange
    R: "#ff4d6d", // Red / pink-red
    P: "#ff70a6", // Pink
    M: "#c77dff", // Purple
    B: "#4cc9f0", // Sky blue
    D: "#3a86ff", // Deep blue
    G: "#5ce67e", // Bright green
    E: "#2ec4b6", // Teal
    N: "#8d5b4c", // Brown / wood
    L: "#c68b59", // Light wood / tan
    A: "#adb5bd", // Silver / light gray
    Z: "#495057", // Dark gray
  };

  const SPRITE_GRIDS = {
    // --- Factory 1: Classic Toy Workshop ---
    duck: [
      "....KKKK....",
      "...KYYYYK...",
      "..KYKYYYYK..",
      "..KYYYYYYOOK",
      "...KYYYYKKK.",
      "..KYYYYYYK..",
      ".KYYYYYYYYK.",
      "KYYWYYYYYYYK",
      "KYYYYYYYYYYK",
      ".KYYYYYYYYK.",
      "..KKKKKKKK..",
      "....K..K....",
    ],
    blocks: [
      "....KKKKK...",
      "...KRRRRRK..",
      "...KRWRWRK..",
      "...KRRRRRK..",
      ".KKKKK.KKKK.",
      "KBBBBKKGGGGK",
      "KBWWBK.KGGWK",
      "KBWBKK.KGGGK",
      "KBBBBKKGGGGK",
      "KKKKKKKKKKKK",
      "............",
      "............",
    ],
    train: [
      "..KKK.......",
      ".KZZZK.KKKK.",
      "..KZK..KRRK.",
      ".KKKKKKKRRK.",
      "KRRRRRRKWWK.",
      "KRBBRRRKKKK.",
      "KRRRRRRRRRRK",
      "KYYYYYYYYYYK",
      ".KKK.KKK.KK.",
      ".KZK.KZK.KZ.",
      ".KKK.KKK.KK.",
      "............",
    ],

    // --- Factory 2: Plush & Cuddle Plant ---
    bear: [
      ".KKK....KKK.",
      "KNLNK..KNLNK",
      "KNNNNNNNNNNK",
      "KNNKNNNNKNNK",
      "KNNNNLLNNNNK",
      ".KNNKKKKNNK.",
      "..KNNRRNNK..",
      ".KNNNNNNNNK.",
      ".KNKLLLLKNK.",
      "..KNNNNNNK..",
      "..KKK..KKK..",
      "..KNK..KNK..",
    ],
    bunny: [
      "..KK....KK..",
      ".KWWK..KWWK.",
      ".KWPK..KWPK.",
      ".KWWK..KWWK.",
      "..KWWWWWWK..",
      ".KWWKWWKWWK.",
      ".KWWWPPWWWK.",
      "..KWWWWWWK..",
      "..KWWPPWWK..",
      ".KWWWWWWWWK.",
      "..KKK..KKK..",
      "............",
    ],
    dino: [
      "....KKKKKK..",
      "...KGGGGGGK.",
      "..KGGKGGGGK.",
      "..KGGGGGGGK.",
      ".KOGGGKKKK..",
      "KOGGGGGGGK..",
      ".KOGGGYGGGK.",
      "..KGGYYGGGK.",
      "..KGGGGGGK..",
      "...KGGKGGK..",
      "...KKK.KKK..",
      "............",
    ],

    // --- Factory 3: RC & Tech Lab ---
    rccar: [
      "........K...",
      ".......KAK..",
      "....KKKKAK..",
      "...KBBBBBBK.",
      "..KBWWBWWBBK",
      ".KRRRRRRRRRK",
      "KRRRRYYRRRRK",
      "KKKKKKKKKKKK",
      ".KZK....KZK.",
      "KZAZK..KZAZK",
      ".KZK....KZK.",
      "............",
    ],
    drone: [
      "KKKK....KKKK",
      ".KK......KK.",
      "..K..KK..K..",
      "..KKKBBKKK..",
      "...KZZZZK...",
      "..KZZBBZZK..",
      "...KZZZZK...",
      "..KK....KK..",
      ".K........K.",
      "............",
      "............",
      "............",
    ],
    console: [
      "..KKKKKKKK..",
      ".KMMMMMMMMK.",
      ".KMKKKKKKMK.",
      ".KMKBBBBKMK.",
      ".KMKBGGBKMK.",
      ".KMKKKKKKMK.",
      ".KMKYMMRMK..",
      ".KMKYYMORMK.",
      ".KMMKMMMMMK.",
      ".KMMMMMMMMK.",
      "..KKKKKKKK..",
      "............",
    ],

    // --- Factory 4: Galactic Robo-Factory ---
    robot: [
      ".....KK.....",
      ".....KY.....",
      "...KKKKKK...",
      "..KAAAAAAK..",
      "..KAKBBKAK..",
      "..KAAAAAAK..",
      ".KKKRRRRKKK.",
      "KAAKRRRRKAAK",
      "KAAKAAAAKAAK",
      ".KK.KAAK.KK.",
      "....KAAK....",
      "...KK..KK...",
    ],
    rocket: [
      ".....KK.....",
      "....KRRK....",
      "...KRRRRK...",
      "...KWWWWK...",
      "..KWWBBWWK..",
      "..KWWBBWWK..",
      "..KWWWWWWK..",
      ".KRKWWWWKRK.",
      "KRRKWWWWKRRK",
      "KK.KKKKKK.KK",
      "....KOOK....",
      "....KYYK....",
    ],
    ufo: [
      "....KKKK....",
      "...KBBBBK...",
      "..KBBWWBBK..",
      ".KKKKKKKKKK.",
      "KAAAAAAAAAAK",
      "KAYAYAYAYAYK",
      "KZZZZZZZZZZK",
      ".KKKKKKKKKK.",
      "...KGGGGK...",
      "....KGGK....",
      "............",
      "............",
    ],

    // --- Workers ---
    machinist: [
      "...KKKKKK...",
      "..KYYYYYYK..",
      ".KYYYYYYYYK.",
      "..KSSSSSSK..",
      "..KSKSSKSK..",
      "..KSSSSSSK..",
      "..KDDDDDDK..",
      ".KSDDDDDDSK.",
      "..KDDDDDDK..",
      "..KZZ..ZZK..",
      "..KZZ..ZZK..",
      "..KKK..KKK..",
    ],
    painter: [
      "...KKKKKK...",
      "..KPPPPPPK..",
      "..KPPPPPPK..",
      "..KSSSSSSK..",
      "..KSKSSKSK..",
      "..KSSSSSSK..",
      "..KWWWWWWK..",
      ".KSWWRBWWOK.",
      "..KWWWWWWK..",
      "..KDD..DDK..",
      "..KZZ..ZZK..",
      "..KKK..KKK..",
    ],
    packer: [
      "...KKKKKK...",
      "..KOOOOOOK..",
      "..KOOOOOOK..",
      "..KSSSSSSK..",
      "..KSKSSKSK..",
      "..KSSSSSSK..",
      "..KGGGGGGK..",
      ".KSGGGGGGSK.",
      "..KGGGGGGK..",
      "..KNN..NNK..",
      "..KZZ..ZZK..",
      "..KKK..KKK..",
    ],
    inspector: [
      "...KKKKKK...",
      "..KBBBBBBK..",
      ".KBBBBBBBBK.",
      "..KSSSSSSK..",
      "..KBBSSBBK..",
      "..KSSSSSSK..",
      "..KZZZZZZK..",
      ".KSZZYYZZSK.",
      "..KZZZZZZK..",
      "..KZZ..ZZK..",
      "..KKK..KKK..",
      "............",
    ],

    // --- Props & Collectibles ---
    coin: [
      "...KKKKKK...",
      "..KYYYYYYK..",
      ".KYYWYYYYYK.",
      ".KYYWYYOYYK.",
      ".KYYWYYOYYK.",
      ".KYYWYYOYYK.",
      ".KYYYYOOYYK.",
      "..KYYYYYYK..",
      "...KKKKKK...",
      "............",
      "............",
      "............",
    ],
    crate: [
      ".KKKKKKKKKK.",
      "KLLLLLLLLLLK",
      "KLNNNNNNNNLK",
      "KLNYYYYYYNLK",
      "KLNYKYYKYNLK",
      "KLNYYYYYYNLK",
      "KLNYKYYKYNLK",
      "KLNYYYYYYNLK",
      "KLNNNNNNNNLK",
      "KLLLLLLLLLLK",
      ".KKKKKKKKKK.",
      "............",
    ],
    box: [
      "..KKKKKKKK..",
      ".KLLLLLLLLK.",
      "KLLRRRRRRLLK",
      "KLLRWWWWRLK.",
      "KKKKKKKKKKKK",
      "KLLLRRRRLLLK",
      "KLLLRRRRLLLK",
      "KLLLRRRRLLLK",
      "KLLLRRRRLLLK",
      ".KKKKKKKKKK.",
      "............",
      "............",
    ],
  };

  const cache = {};
  const dataUrlCache = {};

  function buildSpriteCanvas(key) {
    if (cache[key]) return cache[key];
    const grid = SPRITE_GRIDS[key];
    if (!grid) return null;

    const h = grid.length;
    const w = grid[0].length;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");

    for (let y = 0; y < h; y++) {
      const row = grid[y];
      for (let x = 0; x < w; x++) {
        const ch = row[x];
        const color = PALETTE[ch];
        if (color) {
          ctx.fillStyle = color;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
    cache[key] = c;
    return c;
  }

  function drawSprite(ctx, key, x, y, scale = 3, flipX = false) {
    const sprite = buildSpriteCanvas(key);
    if (!sprite) return;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (flipX) {
      ctx.translate(x + sprite.width * scale, y);
      ctx.scale(-1, 1);
      ctx.drawImage(sprite, 0, 0, sprite.width * scale, sprite.height * scale);
    } else {
      ctx.drawImage(sprite, x, y, sprite.width * scale, sprite.height * scale);
    }
    ctx.restore();
  }

  function getSpriteDataURL(key, scale = 4) {
    const cacheKey = `${key}_${scale}`;
    if (dataUrlCache[cacheKey]) return dataUrlCache[cacheKey];
    const sprite = buildSpriteCanvas(key);
    if (!sprite) return "";
    const out = document.createElement("canvas");
    out.width = sprite.width * scale;
    out.height = sprite.height * scale;
    const ctx = out.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sprite, 0, 0, out.width, out.height);
    const url = out.toDataURL();
    dataUrlCache[cacheKey] = url;
    return url;
  }

  window.PixelSprites = {
    drawSprite,
    getSpriteDataURL,
  };
})();
