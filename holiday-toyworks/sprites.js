/* Cozy Soft Pastel 16-bit Pixel Art Engine + Crisp Bitmap Pixel Text */
(function (global) {
  const PALETTE = {
    '.': null,
    'k': '#5c3d30', // warm cocoa outline
    'W': '#fffdf9', // pure cream highlight
    'w': '#f7ebda', // soft cream
    'p': '#edd6b8', // pale oak / parchment
    'u': '#d4a67c', // warm caramel wood
    'd': '#a87853', // cocoa wood shadow
    'b': '#f2c154', // honey brass
    'y': '#fce48d', // buttercup highlight
    'o': '#c98e30', // warm bronze shadow
    'r': '#ea7b8e', // pastel strawberry
    'R': '#f9b3bf', // soft rose highlight
    'm': '#bf5268', // berry shadow
    'g': '#6ec498', // pastel mint
    'G': '#a8e6c6', // mint highlight
    'v': '#46946e', // sage emerald shadow
    't': '#82c7e6', // pastel sky
    'T': '#bae5f7', // ice sky highlight
    'i': '#dbf4fc', // frosted ice tint
    's': '#9db2c4', // soft steel
    'S': '#d5e3ee', // bright steel
    'f': '#f49a6c', // cozy peach flame
    'c': '#fbd3bd', // rosy peach skin
    'l': '#b9a7e0', // soft lavender
  };

  const MATRICES = {
    // --- UI ICONS (14x14 or 16x16) ---
    coin: [
      '....kkkkkk....',
      '..kkyyyyyykk..',
      '.kyyybbbbbyyk.',
      '.kybyyWWyybyk.',
      'kybyyWyyWyybyk',
      'kybyyWyyWyybyk',
      'kybyyyyyyyybyk',
      'kybyyyyyyyybyk',
      'kybyyWyyWyybyk',
      'kybyyWyyWyybyk',
      '.kybyyyyyybyk.',
      '.kybboooobbyk.',
      '..kkooooookk..',
      '....kkkkkk....',
    ],
    rate: [
      '..............',
      '..........kkkk',
      '.........kGGGk',
      '........kGGgGk',
      '.......kGGkGGk',
      '..kk..kGGk..kk',
      '.kGGkkGGk.....',
      '.kGGGGvk......',
      'kGGkkGk.......',
      'kGk..k........',
      'kkkkkkkkkkkkkk',
      'kppppppppppppk',
      'kkkkkkkkkkkkkk',
      '..............',
    ],
    goal: [
      '..............',
      '.........kkkk.',
      '....kkkkkyyyk.',
      '..kkybbkyybyk.',
      '.krrbbbbbbbyk.',
      'krrrrrrrrrrryk',
      'krmmmmmmmmmyyk',
      'kkkkkkkkkkkkkk',
      '..koyykkkoyyk.',
      '.koykkkkkoyk..',
      'kkkkkkkkkkkkkk',
      'kTTTTTTTTTTTTk',
      '..............',
      '..............',
    ],
    clock: [
      '....kkkkkk....',
      '.....kbbk.....',
      '..kkkkyykkkk..',
      '.kbyWWWWWWybk.',
      'kbyWWWkkWWWybk',
      'kbyWWWkkWWWybk',
      'kbyWWWkkkkWybk',
      'kbyWWWWWWWWybk',
      'kbyWWWWWWWWybk',
      '.kbyWWWWWWybk.',
      '..kkkkyykkkk..',
      '....kkkkkk....',
    ],
    soundOn: [
      '.....kk.......',
      '....ksskk.kk..',
      '...ksssyk..kk.',
      '.kkksssyk.k.kk',
      'kbbssssyk.k..k',
      'kbbssssyk.k..k',
      'kbbssssyk.k..k',
      '.kkksssyk.k.kk',
      '...ksssyk..kk.',
      '....ksskk.kk..',
      '.....kk.......',
      '..............',
    ],
    soundOff: [
      '.....kk.......',
      '....ksskk.....',
      '...ksssyk.k..k',
      '.kkksssyk.rk.r',
      'kbbssssyk..rr.',
      'kbbssssyk..rr.',
      'kbbssssyk.rk.r',
      '.kkksssyk.k..k',
      '...ksssyk.....',
      '....ksskk.....',
      '.....kk.......',
      '..............',
    ],
    help: [
      '..kkkkkkkkkk..',
      '.kWWWWWWWWWWk.',
      'kWkkkkWWkkkkWk',
      'kWkbbkkkkbbkWk',
      'kWWWWWkbbkWWWk',
      'kWWWWkbbkWWWWk',
      'kWWWWkbbkWWWWk',
      'kWWWWWWWWWWWWk',
      'kWWWWkbbkWWWWk',
      'kWWWWkbbkWWWWk',
      '.kppppppppppk.',
      '..kkkkkkkkkk..',
    ],
    gear: [
      '....kk..kk....',
      '..kkyykkyykk..',
      '.kbyybbbbyybk.',
      'kbybbkkkkbbybk',
      '.kbbk....kbbk.',
      'kbyk......kybk',
      'kbyk......kybk',
      '.kbbk....kbbk.',
      'kbybbkkkkbbybk',
      '.kbyybbbbyybk.',
      '..kkyykkyykk..',
      '....kk..kk....',
    ],
    questPin: [
      '..kkkkkkkkkk..',
      '.kWWWWWWWWWWk.',
      '.kWppkkkkppWk.',
      '.kWWWWWWWWWWk.',
      '.kWpkkkkkkpWk.',
      '.kWWWWWWWWWWk.',
      '.kWWkkrrkkWWk.',
      '.kWWkrrrrkWWk.',
      '.kWWWkkkkWWWk.',
      '.kppppppppppk.',
      '..kkkkkkkkkk..',
      '..............',
    ],
    stage: [
      '......kk......',
      '....kkrrkk....',
      '..kkrrRRrrkk..',
      '.krrrrrrrrrrk.',
      'kkkkkkkkkkkkkk',
      'kWWWppppppWWWk',
      'kWpTTppppTTpWk',
      'kWpTTppppTTpWk',
      'kWWWppppkkkkWk',
      'kWWWppppkybyWk',
      'kpppppppkdddpk',
      'kkkkkkkkkkkkkk',
    ],
    flame: [
      '......kk......',
      '.....kffk.....',
      '....kfyffk....',
      '...kffyyffk...',
      '..kffyyyyffk..',
      '..kffyyWWyfk..',
      '..kffyyWWyfk..',
      '..kffyyyyffk..',
      '...kffyyffk...',
      '....krrrrk....',
      '....kkkkkk....',
      '..............',
    ],
    pointer: [
      '....kkk.......',
      '...kWWWk......',
      '...kWWWk......',
      '...kWWWkkk....',
      '..kWWWWWWWkk..',
      '.kWWWWWWWWWWk.',
      '.kWWWWWkWWkWWk',
      '.kWWWWWWWWWWWk',
      '..kWWWWWWWWWk.',
      '...kbbbbbbbk..',
      '...kkkkkkkkk..',
      '..............',
    ],
    tabLines: [
      '..............',
      '..kkkkkkkkkk..',
      '.kSSSSSSSSSSk.',
      '.kSbkbSbkbSbk.',
      '.kSSSSSSSSSSk.',
      '..kkkkkkkkkk..',
      '.kgyykggyykgk.',
      'kssssssssssssk',
      'ksSSssSSssSSsk',
      'kkkkkkkkkkkkkk',
      '..............',
      '..............',
    ],
    tabUpgrades: [
      '........kkk...',
      '.......kSSSk..',
      '......kSSkSk..',
      '.....kSSkkk...',
      '....kSSk......',
      '...kbbk.......',
      '..kbyk........',
      '.kbyk.........',
      'kbyk..........',
      'kkk...........',
      '..............',
      '..............',
    ],
    check: [
      '..............',
      '..........kkk.',
      '.........kGGk.',
      '........kGGgk.',
      '..kkk..kGGgk..',
      '.kGGk.kGGgk...',
      '.kGGgkGGgk....',
      '..kGGGGvk.....',
      '...kGGGk......',
      '....kkk.......',
      '..............',
      '..............',
    ],
    lock: [
      '....kkkkkk....',
      '...kSSssSSk...',
      '..kSSk..kSSk..',
      '..kSSk..kSSk..',
      '.kkkkkkkkkkkk.',
      '.kbbbbbbbbbbk.',
      '.kbyyykkyyybk.',
      '.kbyyykkyyybk.',
      '.kbbbbkkbbbbk.',
      '.kboooooooobk.',
      '.kkkkkkkkkkkk.',
      '..............',
    ],
    paint: [
      '.........kkk..',
      '........krrRk.',
      '.......krrrRk.',
      '......kSSSkk..',
      '.....kSSSk....',
      '....kbbbk.....',
      '...kpupk......',
      '..kpupk.......',
      '.kpupk........',
      '.kkkk.........',
      '..............',
      '..............',
    ],
    ribbon: [
      '..kkk....kkk..',
      '.krrRk..kRrrk.',
      '.krRrk..krRrk.',
      '..kkrrkkrrkk..',
      '....kryyrk....',
      '..kkrrrrrrkk..',
      '.krrkrrrrkrrk.',
      '.krk.krrk.krk.',
      '.kk..krrk..kk.',
      '.....kmmk.....',
      '......kk......',
      '..............',
    ],
    crown: [
      '..............',
      '..kk..kk..kk..',
      '.kyykkyykkyyk.',
      '.kyyryyyryyyk.',
      '.kyyyyyyyyyyk.',
      '.kbybTyyTbybk.',
      '.kbbbbbbbbbbk.',
      '.koyyyyyyyyok.',
      '.kkkkkkkkkkkk.',
      '..............',
      '..............',
      '..............',
    ],
    brand: [
      '....kkkkkk....',
      '..kkyyyyyykk..',
      '.krrRRRRRRrrk.',
      '.krryyyyyyrrk.',
      'kggggggggggggk',
      'kggyGGGGGGyggk',
      'kggyGWWWWGyggk',
      'kggyGGGGGGyggk',
      'kggggggggggggk',
      '.krrrrrrrrrrk.',
      '..kkoooooook..',
      '....kkkkkk....',
    ],
    spark: [
      '....kk....',
      '...kyyk...',
      '..kyWWyk..',
      'kkyWWWWykk',
      'kyWWWWWWyk',
      'kkyWWWWykk',
      '..kyWWyk..',
      '...kyyk...',
      '....kk....',
      '..........',
    ],

    // --- SOFT PASTEL TOYS (16x16 shaded) ---
    nutcracker_raw: [
      '.....kkkkkk.....',
      '....kppppppk....',
      '....kppWWppk....',
      '...kkkkkkkkkk...',
      '....kppkkppk....',
      '....kpuuuupk....',
      '.....kppppk.....',
      '...kkpuuuupkk...',
      '..kpupuuuuupuk..',
      '..kpukppppkpuk..',
      '...kk.kppk.kk...',
      '......kppk......',
      '.....kppkppk....',
      '....kdddkdddk...',
      '....kkkkkkkkk...',
      '................',
    ],
    nutcracker_painted: [
      '.....kkkkkk.....',
      '....kggggggk....',
      '....kgGGGGgk....',
      '...kkkkkkkkkk...',
      '....kcckkcck....',
      '....kcrWWcck....',
      '.....kWWWWk.....',
      '...kkrryyrrkk...',
      '..kRRryyyyrruk..',
      '..kcckrrrrkcck..',
      '...kk.kTTk.kk...',
      '......kttk......',
      '.....kttkttk....',
      '....kdddkdddk...',
      '....kkkkkkkkk...',
      '................',
    ],
    nutcracker_wrapped: [
      '....kkk..kkk....',
      '..kkyyykkyyykk..',
      '..krrRRRRRRrrk..',
      '.kgggGyyyyGgggk.',
      '.kgggGyWWyGGGGk.',
      '.kgggGyyyyGgggk.',
      '.krrrrrrrrrrrrk.',
      '.kgggGyyyyGgggk.',
      '.kggggyyyyggggk.',
      '.kggggyyyyggggk.',
      '.kggggyyyyggggk.',
      '.kvvvvoooovvvvk.',
      '..kkkkkkkkkkkk..',
      '................',
      '................',
      '................',
    ],

    train_raw: [
      '...........kk...',
      '..........kppk..',
      '....kkkk..kppk..',
      '...kppppk.kppk..',
      '...kpuWpk.kppk..',
      '...kkkkkkkkppk..',
      '..kpppuuuuuupk..',
      '..kpuWWWWuuuuk..',
      '..kddddddddduk..',
      '.kkkkkkkkkkkkkk.',
      '...kddk..kddk...',
      '...kkkk..kkkk...',
      '................',
      '................',
      '................',
      '................',
    ],
    train_painted: [
      '..........kWWk..',
      '.........kTTTk..',
      '....kkkk..kbbk..',
      '...krrrrk.kbbk..',
      '...krTkrk.kggk..',
      '...kkkkkkkkggk..',
      '..kggGgggggggk..',
      '..kggyyyyggggk..',
      '..krrrrrrrrrrk..',
      '.kkkkkkkkkkkkkk.',
      '...kyyk..kyyk...',
      '...kkkk..kkkk...',
      '................',
      '................',
      '................',
      '................',
    ],
    train_wrapped: [
      '....kkk..kkk....',
      '..kkrrRkkRrrkk..',
      '..kkkkkkkkkkkk..',
      '.kttttbbbbttttk.',
      '.ktttbWWWWbtttk.',
      '.kttttbbbbttttk.',
      '.krrrrrrrrrrrrk.',
      '.kttttbbbbttttk.',
      '.kttttbbbbttttk.',
      '.kttttbbbbttttk.',
      '.kddddddddddddk.',
      '..kkkkkkkkkkkk..',
      '................',
      '................',
      '................',
      '................',
    ],

    snowglobe_raw: [
      '.....kkkkkk.....',
      '...kkSSSSSSkk...',
      '..kSSWWWWWWSSk..',
      '.kSSWWWWWWWWSSk.',
      '.kSWWWWWWWWWWSk.',
      '.kSWWWWWWWWWWSk.',
      '.kSWWWWWWWWWWSk.',
      '..kSSWWWWWWSSk..',
      '...kkSSSSSSkk...',
      '...kppppppppk...',
      '..kpuuuuuuuupk..',
      '..kddddddddduk..',
      '...kkkkkkkkkk...',
      '................',
      '................',
      '................',
    ],
    snowglobe_painted: [
      '.....kkkkkk.....',
      '...kkTTTTTTkk...',
      '..kTTiiWWiiTTk..',
      '.kTTiiGGGGiiTTk.',
      '.kTiGGgWWgGGiTk.',
      '.kTiWWrrrrWWiTk.',
      '.kTiiWWWWWWiiTk.',
      '..kTTiiiiiiTTk..',
      '...kkTTTTTTkk...',
      '...kyyyyyyyyk...',
      '..kbbbbbbbbbbk..',
      '..kboooooooobk..',
      '...kkkkkkkkkk...',
      '................',
      '................',
      '................',
    ],
    snowglobe_wrapped: [
      '....kkk..kkk....',
      '..kkyyykkyyykk..',
      '.krrRRRRRRRRrrk.',
      '.krrryWWWWyrrrk.',
      '.krrrryyyyrrrrk.',
      '.kGGGGGGGGGGGGk.',
      '.krrrryyyyrrrrk.',
      '.krrrryyyyrrrrk.',
      '.krrrryyyyrrrrk.',
      '.kmmmmooooommmk.',
      '..kkkkkkkkkkkk..',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],

    giftbox_raw: [
      '................',
      '................',
      '..kkkkkkkkkkkk..',
      '.kppppppppppppk.',
      '.kpuuuuuuuuuupk.',
      '.kkkkkkkkkkkkkk.',
      '.kppuuuuuuuuppk.',
      '.kpuuuuuuuuuupk.',
      '.kpuuuuuuuuuupk.',
      '.kpuuuuuuuuuupk.',
      '.kddddddddddddk.',
      '.kkkkkkkkkkkkkk.',
      '................',
      '................',
      '................',
      '................',
    ],
    giftbox_painted: [
      '................',
      '................',
      '..kkkkkkkkkkkk..',
      '.kggWggWggWggWk.',
      '.kggWggWggWggWk.',
      '.kkkkkkkkkkkkkk.',
      '.krrWrrWrrWrrWk.',
      '.krrWrrWrrWrrWk.',
      '.kggWggWggWggWk.',
      '.krrWrrWrrWrrWk.',
      '.kmmWmmWmmWmmWk.',
      '.kkkkkkkkkkkkkk.',
      '................',
      '................',
      '................',
      '................',
    ],
    giftbox_wrapped: [
      '....kkk..kkk....',
      '..kkrrRkkRrrkk..',
      '..kkyyyyyyyykk..',
      '.klllllbblllllk.',
      '.kllllbWWbllllk.',
      '.kkkkkkkkkkkkkk.',
      '.krrrrrbbmmmmmk.',
      '.krrrrbWWbmmmmk.',
      '.kbbbbbbbbbbbbk.',
      '.krrrrrbbmmmmmk.',
      '.kmmmmmooommmmk.',
      '.kkkkkkkkkkkkkk.',
      '................',
      '................',
      '................',
      '................',
    ],

    // --- CUTE PASTEL ELF CRAFTERS (14x14, 2 frames) ---
    elfA: [
      '.....kkkk.....',
      '....kggggk....',
      '...kggWWggk...',
      '...krrrrrrk...',
      '...kcckkcck...',
      '..kcrccccrck..',
      '....krrrrk....',
      '...kggggggk...',
      '..kcggggggck..',
      '...kgyyyygk...',
      '....kddkddk...',
      '....kkkkkkk...',
      '..............',
      '..............',
    ],
    elfB: [
      '..............',
      '.....kkkk.....',
      '....kggggk....',
      '...kggWWggk...',
      '...krrrrrrk...',
      '...kcckkcck...',
      '..kcrccccrck..',
      '..kcgrrrrgck..',
      '...kggggggk...',
      '...kgyyyygk...',
      '....kddkddk...',
      '....kkkkkkk...',
      '..............',
      '..............',
    ],
  };

  // Crisp 3x5 pixel bitmap font for canvas numbers & short tags (zero anti-alias blur!)
  const PIXEL_FONT = {
    '0': ['111', '101', '101', '101', '111'],
    '1': ['010', '110', '010', '010', '111'],
    '2': ['111', '001', '111', '100', '111'],
    '3': ['111', '001', '111', '001', '111'],
    '4': ['101', '101', '111', '001', '001'],
    '5': ['111', '100', '111', '001', '111'],
    '6': ['111', '100', '111', '101', '111'],
    '7': ['111', '001', '001', '010', '010'],
    '8': ['111', '101', '111', '101', '111'],
    '9': ['111', '101', '111', '001', '111'],
    'A': ['010', '101', '111', '101', '101'],
    'B': ['110', '101', '110', '101', '110'],
    'C': ['111', '100', '100', '100', '111'],
    'D': ['110', '101', '101', '101', '110'],
    'E': ['111', '100', '110', '100', '111'],
    'F': ['111', '100', '110', '100', '100'],
    'G': ['111', '100', '101', '101', '111'],
    'H': ['101', '101', '111', '101', '101'],
    'I': ['111', '010', '010', '010', '111'],
    'J': ['001', '001', '001', '101', '111'],
    'K': ['101', '101', '110', '101', '101'],
    'L': ['100', '100', '100', '100', '111'],
    'M': ['101', '111', '111', '101', '101'],
    'N': ['111', '101', '101', '101', '101'],
    'O': ['111', '101', '101', '101', '111'],
    'P': ['111', '101', '111', '100', '100'],
    'Q': ['111', '101', '101', '111', '001'],
    'R': ['111', '101', '110', '101', '101'],
    'S': ['111', '100', '111', '001', '111'],
    'T': ['111', '010', '010', '010', '010'],
    'U': ['101', '101', '101', '101', '111'],
    'V': ['101', '101', '101', '101', '010'],
    'W': ['101', '101', '111', '111', '101'],
    'X': ['101', '101', '010', '101', '101'],
    'Y': ['101', '101', '010', '010', '010'],
    'Z': ['111', '001', '010', '100', '111'],
    '+': ['000', '010', '111', '010', '000'],
    '-': ['000', '000', '111', '000', '000'],
    ':': ['000', '010', '000', '010', '000'],
    '.': ['000', '000', '000', '000', '010'],
    ',': ['000', '000', '000', '010', '100'],
    '!': ['010', '010', '010', '000', '010'],
    '/': ['001', '001', '010', '100', '100'],
    '(': ['010', '100', '100', '100', '010'],
    ')': ['010', '001', '001', '001', '010'],
    ' ': ['000', '000', '000', '000', '000'],
  };

  const cache = {};
  const dataUrlCache = {};

  function buildCanvas(name) {
    if (cache[name]) return cache[name];
    const matrix = MATRICES[name];
    if (!matrix) throw new Error('Unknown pixel sprite: ' + name);
    const h = matrix.length;
    const w = matrix[0].length;
    const cvs = document.createElement('canvas');
    cvs.width = w;
    cvs.height = h;
    const ctx = cvs.getContext('2d');
    for (let y = 0; y < h; y++) {
      const row = matrix[y];
      for (let x = 0; x < w; x++) {
        const color = PALETTE[row[x]];
        if (color) {
          ctx.fillStyle = color;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
    cache[name] = cvs;
    return cvs;
  }

  function getDataURL(name) {
    if (!dataUrlCache[name]) {
      dataUrlCache[name] = buildCanvas(name).toDataURL('image/png');
    }
    return dataUrlCache[name];
  }

  function draw(ctx, name, x, y, scale) {
    const s = scale || 1;
    const cvs = buildCanvas(name);
    ctx.drawImage(cvs, Math.round(x), Math.round(y), Math.round(cvs.width * s), Math.round(cvs.height * s));
  }

  function measurePixelText(text, scale) {
    const s = scale || 1;
    if (!text) return 0;
    return text.length * 4 * s - s;
  }

  function drawPixelText(ctx, text, x, y, color, scale, shadowColor, centered) {
    const s = scale || 1;
    const upper = String(text).toUpperCase();
    let startX = Math.round(x);
    if (centered) {
      startX = Math.round(x - measurePixelText(upper, s) / 2);
    }
    const startY = Math.round(y);

    if (shadowColor) {
      ctx.fillStyle = shadowColor;
      drawGlyphPass(ctx, upper, startX + s, startY + s, s);
    }
    ctx.fillStyle = color || '#4a3126';
    drawGlyphPass(ctx, upper, startX, startY, s);
  }

  function drawGlyphPass(ctx, str, ox, oy, s) {
    for (let i = 0; i < str.length; i++) {
      const glyph = PIXEL_FONT[str[i]] || PIXEL_FONT[' '];
      const gx = ox + i * 4 * s;
      for (let r = 0; r < 5; r++) {
        const row = glyph[r];
        for (let c = 0; c < 3; c++) {
          if (row[c] === '1') {
            ctx.fillRect(gx + c * s, oy + r * s, s, s);
          }
        }
      }
    }
  }

  function bindIcon(imgId, spriteName) {
    const el = document.getElementById(imgId);
    if (el) el.src = getDataURL(spriteName);
  }

  global.PixelSprites = {
    PALETTE,
    buildCanvas,
    getDataURL,
    draw,
    drawPixelText,
    measurePixelText,
    bindIcon,
  };
})(window);
