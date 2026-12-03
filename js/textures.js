import {
  CanvasTexture,
  SRGBColorSpace,
  NoColorSpace,
  RepeatWrapping,
  LinearFilter,
  LinearMipmapLinearFilter
} from "three";

/* ------------------------------------------------------------------ */
/*  Small deterministic helpers                                        */
/* ------------------------------------------------------------------ */

function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeRandom(seed) {
  const random = mulberry32(seed);
  return {
    next: random,
    range: (min, max) => min + random() * (max - min),
    int: (min, max) => Math.floor(min + random() * (max - min + 1)),
    pick: (items) => items[Math.floor(random() * items.length)]
  };
}

function canvas2d(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  return { canvas, ctx };
}

function canvasTexture(canvas, {
  repeat = [1, 1],
  srgb = true,
  anisotropy = 8,
  minFilter = LinearMipmapLinearFilter
} = {}) {
  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(repeat[0], repeat[1]);
  texture.anisotropy = anisotropy;
  texture.minFilter = minFilter;
  texture.magFilter = LinearFilter;
  texture.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function rgba(hex, alpha) {
  const n = parseInt(hex.replace("#", ""), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function softBlob(ctx, x, y, rx, ry, color, alpha) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, 1);
  gradient.addColorStop(0, rgba(color, alpha));
  gradient.addColorStop(0.55, rgba(color, alpha * 0.58));
  gradient.addColorStop(1, rgba(color, 0));
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rx, ry);
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/*  Painted plaster / painted clapboard                                */
/* ------------------------------------------------------------------ */

function buildPlasterTexture(anisotropy) {
  const { canvas, ctx } = canvas2d(768, 768);
  const r = makeRandom(7);
  ctx.fillStyle = "#e3dac9";
  ctx.fillRect(0, 0, 768, 768);

  // Broad, clouded lime-wash variation.
  for (let i = 0; i < 54; i++) {
    softBlob(
      ctx,
      r.range(-80, 848),
      r.range(-80, 848),
      r.range(80, 260),
      r.range(60, 220),
      r.pick(["#f2eadc", "#d5c7b2", "#b9ab96", "#f7f0e4", "#cbbca6"]),
      r.range(0.03, 0.11)
    );
  }

  // Fine lime grain.
  for (let i = 0; i < 6200; i++) {
    ctx.fillStyle = rgba(r.pick(["#a99983", "#faf4e9", "#88796a"]), r.range(0.015, 0.085));
    const x = r.range(0, 768);
    const y = r.range(0, 768);
    ctx.fillRect(x, y, r.range(0.6, 2.3), r.range(0.6, 2.4));
  }

  // Very quiet horizontal board joints, painted over.
  for (let y = 96; y < 768; y += 128) {
    ctx.strokeStyle = "rgba(113, 96, 77, 0.1)";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (let x = 0; x <= 768; x += 18) {
      ctx.lineTo(x, y + Math.sin(x * 0.011 + y) * 1.2);
    }
    ctx.stroke();
    ctx.strokeStyle = "rgba(255, 249, 236, 0.18)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, y + 2.2);
    ctx.lineTo(768, y + 2.2);
    ctx.stroke();
  }

  return canvasTexture(canvas, { anisotropy, repeat: [1, 1] });
}

/* ------------------------------------------------------------------ */
/*  Woods                                                              */
/* ------------------------------------------------------------------ */

function paintWoodBase(ctx, width, height, base, dark, light) {
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, width, height);
  const r = makeRandom(19);
  for (let i = 0; i < 85; i++) {
    const y = r.range(0, height);
    const alpha = r.range(0.025, 0.13);
    ctx.strokeStyle = rgba(r.pick([dark, light, base]), alpha);
    ctx.lineWidth = r.range(0.4, 2.2);
    ctx.beginPath();
    const wave = r.range(2, 9);
    const freq = r.range(0.007, 0.025);
    for (let x = -10; x <= width + 10; x += 8) {
      ctx.lineTo(x, y + Math.sin(x * freq + i) * wave);
    }
    ctx.stroke();
  }
  // Knots.
  for (let i = 0; i < 6; i++) {
    const x = r.range(10, width - 10);
    const y = r.range(10, height - 10);
    ctx.strokeStyle = rgba(dark, r.range(0.08, 0.2));
    ctx.lineWidth = 1;
    for (let k = 0; k < 4; k++) {
      ctx.beginPath();
      ctx.ellipse(x, y, 4 + k * 3.2, 2 + k * 1.65, r.range(-0.12, 0.12), 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function buildTimberTexture(anisotropy) {
  const { canvas, ctx } = canvas2d(512, 512);
  paintWoodBase(ctx, 512, 512, "#4e3b2c", "#231912", "#8b6c50");
  const r = makeRandom(44);
  for (let i = 0; i < 1800; i++) {
    ctx.fillStyle = rgba(r.pick(["#1e1510", "#967354", "#664a37"]), r.range(0.02, 0.11));
    ctx.fillRect(r.range(0, 512), r.range(0, 512), r.range(0.4, 2), r.range(0.6, 4));
  }
  return canvasTexture(canvas, { anisotropy, repeat: [1, 2.4] });
}

function buildDeckTexture(anisotropy) {
  const { canvas, ctx } = canvas2d(1024, 640);
  const r = makeRandom(81);
  ctx.fillStyle = "#554b40";
  ctx.fillRect(0, 0, 1024, 640);
  const rows = 7;
  const rowH = 640 / rows;

  for (let row = 0; row < rows; row++) {
    const y = row * rowH;
    const tone = r.pick(["#91816c", "#877760", "#9b8a72", "#81725e", "#a08d72", "#8c7d66"]);
    ctx.fillStyle = tone;
    ctx.fillRect(0, y + 2, 1024, rowH - 5);

    const seed = 100 + row * 13;
    const rr = makeRandom(seed);
    // Board end seams.
    const seams = [];
    let cursor = rr.range(80, 360);
    while (cursor < 980) {
      seams.push(cursor);
      cursor += rr.range(260, 520);
    }

    // Grain along the board.
    for (let i = 0; i < 48; i++) {
      const gy = y + rr.range(5, rowH - 6);
      const alpha = rr.range(0.025, 0.12);
      ctx.strokeStyle = rgba(rr.pick(["#4f4235", "#c2ad90", "#6d5a48"]), alpha);
      ctx.lineWidth = rr.range(0.5, 1.8);
      ctx.beginPath();
      const wave = rr.range(0.5, 2.6);
      const freq = rr.range(0.005, 0.018);
      for (let x = -10; x <= 1034; x += 9) {
        ctx.lineTo(x, gy + Math.sin(x * freq + row) * wave);
      }
      ctx.stroke();
    }

    // Nails and end grain.
    for (const sx of seams) {
      ctx.fillStyle = "rgba(42, 33, 25, 0.5)";
      ctx.fillRect(sx - 1, y + 3, 2, rowH - 7);
      ctx.fillStyle = "rgba(29, 23, 18, 0.55)";
      ctx.beginPath();
      ctx.arc(sx + rr.range(16, 36), y + rowH * 0.5, 1.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(sx - rr.range(16, 36), y + rowH * 0.5, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Gaps.
    ctx.fillStyle = "rgba(34, 27, 22, 0.72)";
    ctx.fillRect(0, y, 1024, 2.3);
    ctx.fillStyle = "rgba(244, 230, 209, 0.08)";
    ctx.fillRect(0, y + 2.7, 1024, 1);
  }

  // Sun-bleached scuffs and salt bloom.
  for (let i = 0; i < 24; i++) {
    softBlob(ctx, r.range(0, 1024), r.range(0, 640), r.range(30, 160), r.range(10, 46), "#e4d8c3", r.range(0.02, 0.06));
  }

  return canvasTexture(canvas, { anisotropy, repeat: [1, 1] });
}

/* ------------------------------------------------------------------ */
/*  Roof tiles                                                         */
/* ------------------------------------------------------------------ */

function buildShingleTexture(anisotropy) {
  const { canvas, ctx } = canvas2d(1024, 1024);
  const r = makeRandom(202);
  ctx.fillStyle = "#1b2422";
  ctx.fillRect(0, 0, 1024, 1024);

  const rowH = 74;
  for (let row = -1; row < 16; row++) {
    const y = row * rowH;
    const offset = (row % 2 === 0 ? 0 : -62) + 61;
    const toneShift = r.range(-10, 10);
    for (let x = -180; x < 1150; x += r.range(92, 142)) {
      const w = r.range(94, 138);
      const h = rowH + 8;
      const value = r.int(48, 78) + toneShift;
      const green = value + r.int(-2, 16);
      const blue = value + r.int(0, 9);
      ctx.fillStyle = `rgb(${value}, ${green}, ${blue})`;
      roundRect(ctx, x + offset, y - 3, w - 5, h, 3);
      ctx.fill();

      // Top light and lower shadow.
      const lift = ctx.createLinearGradient(0, y, 0, y + h);
      lift.addColorStop(0, "rgba(226, 231, 219, 0.14)");
      lift.addColorStop(0.12, "rgba(226, 231, 219, 0.03)");
      lift.addColorStop(0.74, "rgba(0, 0, 0, 0.05)");
      lift.addColorStop(1, "rgba(0, 0, 0, 0.35)");
      ctx.fillStyle = lift;
      roundRect(ctx, x + offset, y - 3, w - 5, h, 3);
      ctx.fill();

      // Weathering.
      for (let k = 0; k < 3; k++) {
        ctx.strokeStyle = `rgba(11, 17, 16, ${r.range(0.05, 0.16)})`;
        ctx.lineWidth = r.range(0.5, 1.2);
        ctx.beginPath();
        const sx = x + offset + r.range(5, w - 10);
        const sy = y + r.range(5, h - 10);
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + r.range(-8, 8), sy + r.range(4, 18));
        ctx.stroke();
      }
      if (r.next() > 0.86) {
        softBlob(ctx, x + offset + w * 0.5, y + r.range(8, 34), r.range(10, 30), r.range(4, 13), "#7b8661", r.range(0.06, 0.18));
      }
    }
    // Deep seam under every course.
    ctx.fillStyle = "rgba(4, 9, 9, 0.5)";
    ctx.fillRect(0, y + rowH - 4, 1024, 4);
  }

  // Patina bloom.
  for (let i = 0; i < 30; i++) {
    softBlob(ctx, r.range(0, 1024), r.range(0, 1024), r.range(25, 130), r.range(15, 50), r.pick(["#9ca487", "#788b7e", "#b3b49a"]), r.range(0.018, 0.055));
  }

  return canvasTexture(canvas, { anisotropy, repeat: [2, 2] });
}

/* ------------------------------------------------------------------ */
/*  Stone                                                              */
/* ------------------------------------------------------------------ */

function buildTileTexture(anisotropy) {
  const { canvas, ctx } = canvas2d(1024, 1024);
  const r = makeRandom(233);
  ctx.fillStyle = "#242f31";
  ctx.fillRect(0, 0, 1024, 1024);

  // Rows of half-round clay tiles running down the slope. The texture is
  // mapped across the roof width so each column reads as a separate barrel.
  const column = 58;
  const course = 82;
  for (let row = -1; row < 14; row++) {
    for (let col = -1; col < 20; col++) {
      const x = col * column;
      const y = row * course + (col % 2 === 0 ? 0 : 10);
      const tone = r.int(44, 62);
      const grad = ctx.createLinearGradient(x, 0, x + column, 0);
      grad.addColorStop(0, `rgb(${tone - 16}, ${tone - 6}, ${tone - 3})`);
      grad.addColorStop(0.2, `rgb(${tone + 6}, ${tone + 15}, ${tone + 15})`);
      grad.addColorStop(0.47, `rgb(${tone + 17}, ${tone + 27}, ${tone + 25})`);
      grad.addColorStop(0.74, `rgb(${tone - 2}, ${tone + 10}, ${tone + 9})`);
      grad.addColorStop(1, `rgb(${tone - 14}, ${tone - 4}, ${tone - 2})`);
      ctx.fillStyle = grad;
      ctx.fillRect(x + 3, y + 5, column - 6, course - 9);

      // A lifted drip edge at the bottom of every tile.
      ctx.fillStyle = "rgba(205, 222, 214, 0.3)";
      ctx.fillRect(x + 7, y + course - 13, column - 14, 4);
      ctx.fillStyle = "rgba(1, 7, 8, 0.62)";
      ctx.fillRect(x + 1, y + course - 5, column - 2, 7);
    }
    ctx.fillStyle = "rgba(1, 5, 6, 0.55)";
    ctx.fillRect(0, row * course + course - 2, 1024, 4);
  }

  // Chalky sea-air bloom and moss in the channels.
  for (let i = 0; i < 28; i++) {
    softBlob(
      ctx,
      r.range(0, 1024),
      r.range(0, 1024),
      r.range(9, 48),
      r.range(5, 24),
      r.pick(["#99a7a1", "#b7bfb2", "#556155", "#77837a"]),
      r.range(0.015, 0.06)
    );
  }
  for (let i = 0; i < 2500; i++) {
    ctx.fillStyle = rgba(r.pick(["#0d1715", "#d2d7c5", "#798577"]), r.range(0.02, 0.08));
    ctx.fillRect(r.range(0, 1024), r.range(0, 1024), r.range(0.5, 2), r.range(0.5, 2));
  }

  return canvasTexture(canvas, { anisotropy, repeat: [1, 1] });
}

function buildWaterfallTexture(anisotropy) {
  const { canvas, ctx } = canvas2d(256, 1024);
  const r = makeRandom(244);
  ctx.clearRect(0, 0, 256, 1024);
  // A milky sheet of water, then brighter ribbons running through it.
  ctx.fillStyle = "rgba(205, 240, 235, 0.4)";
  ctx.fillRect(0, 0, 256, 1024);
  for (let i = 0; i < 150; i++) {
    const x = r.range(12, 244);
    const len = r.range(60, 360);
    const y = r.range(-120, 1024);
    const alpha = r.range(0.1, 0.4);
    const grad = ctx.createLinearGradient(0, y, 0, y + len);
    grad.addColorStop(0, "rgba(232, 250, 246, 0)");
    grad.addColorStop(0.24, `rgba(225, 248, 243, ${alpha})`);
    grad.addColorStop(0.7, `rgba(250, 255, 253, ${Math.min(0.65, alpha * 1.55)})`);
    grad.addColorStop(1, "rgba(239, 251, 245, 0)");
    ctx.strokeStyle = grad;
    ctx.lineWidth = r.range(1.4, 8.5);
    ctx.beginPath();
    for (let k = 0; k <= len; k += 18) {
      ctx.lineTo(x + Math.sin((y + k) * 0.035 + i) * r.range(0.8, 5.5), y + k);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 100; i++) {
    const x = r.range(16, 240);
    const len = r.range(80, 300);
    const y = r.range(-80, 1024);
    const alpha = r.range(0.28, 0.7);
    const grad = ctx.createLinearGradient(0, y, 0, y + len);
    grad.addColorStop(0, "rgba(255,255,255,0)");
    grad.addColorStop(0.4, `rgba(250, 255, 253, ${alpha})`);
    grad.addColorStop(0.8, `rgba(255,255,255, ${alpha * 0.75})`);
    grad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.strokeStyle = grad;
    ctx.lineWidth = r.range(0.6, 2.6);
    ctx.beginPath();
    for (let k = 0; k <= len; k += 16) {
      ctx.lineTo(x + Math.sin((y + k) * 0.048 + i * 1.7) * r.range(0.6, 4.2), y + k);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 70; i++) {
    softBlob(ctx, r.range(24, 232), r.range(0, 1024), r.range(5, 26), r.range(20, 100), "#f2fdf9", r.range(0.08, 0.24));
  }
  const fade = ctx.createLinearGradient(0, 0, 256, 0);
  fade.addColorStop(0, "rgba(0,0,0,0)");
  fade.addColorStop(0.16, "rgba(0,0,0,1)");
  fade.addColorStop(0.84, "rgba(0,0,0,1)");
  fade.addColorStop(1, "rgba(0,0,0,0)");
  ctx.globalCompositeOperation = "destination-in";
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 256, 1024);
  ctx.globalCompositeOperation = "source-over";
  return canvasTexture(canvas, { anisotropy, repeat: [1, 1] });
}

function buildPlaqueTexture(anisotropy) {
  const { canvas, ctx } = canvas2d(512, 224);
  ctx.fillStyle = "#233a37";
  ctx.fillRect(0, 0, 512, 224);
  const r = makeRandom(255);
  for (let i = 0; i < 38; i++) {
    ctx.strokeStyle = rgba(r.pick(["#142321", "#4e6b63"]), r.range(0.04, 0.15));
    ctx.lineWidth = r.range(0.5, 1.7);
    ctx.beginPath();
    ctx.moveTo(0, r.range(0, 224));
    ctx.bezierCurveTo(140, r.range(0, 224), 380, r.range(0, 224), 512, r.range(0, 224));
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(197, 158, 96, 0.65)";
  ctx.lineWidth = 3;
  ctx.strokeRect(16, 16, 480, 192);
  ctx.strokeStyle = "rgba(8, 16, 15, 0.85)";
  ctx.lineWidth = 2;
  ctx.strokeRect(23, 23, 466, 178);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(235, 211, 159, 0.94)";
  const family = "'STKaiti', 'KaiTi', 'KaiTi_GB2312', 'Songti SC', Georgia, serif";
  ctx.font = `500 92px ${family}`;
  ctx.fillText("听 潮", 256, 100);
  ctx.fillStyle = "rgba(218, 190, 139, 0.66)";
  ctx.font = "500 21px Georgia, serif";
  ctx.letterSpacing = "7px";
  ctx.fillText("SALT & CEDAR", 260, 169);
  ctx.letterSpacing = "0px";

  // Small seal.
  ctx.fillStyle = "rgba(145, 55, 38, 0.86)";
  ctx.fillRect(432, 160, 42, 42);
  ctx.strokeStyle = "rgba(236, 208, 163, 0.66)";
  ctx.lineWidth = 2;
  ctx.strokeRect(436, 164, 34, 34);

  return canvasTexture(canvas, { anisotropy, repeat: [1, 1] });
}

function buildStoneTexture(anisotropy) {
  const { canvas, ctx } = canvas2d(1024, 1024);
  const r = makeRandom(311);
  ctx.fillStyle = "#4a443b";
  ctx.fillRect(0, 0, 1024, 1024);

  // Mortar grit.
  for (let i = 0; i < 9000; i++) {
    ctx.fillStyle = rgba(r.pick(["#29251f", "#a89e8c", "#71695b"]), r.range(0.02, 0.09));
    ctx.fillRect(r.range(0, 1024), r.range(0, 1024), r.range(1, 3), r.range(1, 3));
  }

  let y = -20;
  let row = 0;
  while (y < 1050) {
    const h = r.range(78, 130);
    let x = row % 2 === 0 ? -r.range(20, 90) : -r.range(90, 170);
    while (x < 1100) {
      const w = r.range(100, 190);
      const pad = r.range(4, 8);
      const stones = ["#7d766a", "#8b8274", "#6c675d", "#958c7c", "#7e7668", "#625f55"];
      const base = r.pick(stones);
      ctx.save();
      ctx.beginPath();
      // Slightly irregular, hand-laid stone.
      const x0 = x + pad;
      const y0 = y + pad;
      const x1 = x + w - pad;
      const y1 = y + h - pad;
      ctx.moveTo(x0 + r.range(-3, 5), y0 + r.range(2, 8));
      ctx.lineTo(x1 - r.range(2, 8), y0 + r.range(-2, 6));
      ctx.lineTo(x1 + r.range(-2, 4), y1 - r.range(2, 8));
      ctx.lineTo(x0 + r.range(0, 8), y1 + r.range(-4, 3));
      ctx.closePath();
      ctx.fillStyle = base;
      ctx.fill();
      ctx.clip();
      const grad = ctx.createLinearGradient(x0, y0, x1, y1 + 10);
      grad.addColorStop(0, "rgba(255, 248, 231, 0.17)");
      grad.addColorStop(0.35, "rgba(255, 248, 231, 0.015)");
      grad.addColorStop(1, "rgba(9, 7, 5, 0.31)");
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, w, h);
      for (let k = 0; k < 9; k++) {
        softBlob(ctx, r.range(x, x + w), r.range(y, y + h), r.range(8, 42), r.range(4, 21), r.pick(["#dad0bb", "#3d3932", "#a1937e"]), r.range(0.02, 0.075));
      }
      if (r.next() > 0.77) {
        softBlob(ctx, r.range(x, x + w), r.range(y, y + h), r.range(8, 30), r.range(5, 18), "#707a51", r.range(0.07, 0.2));
      }
      ctx.restore();
      x += w + r.range(3, 6);
    }
    y += h + r.range(3, 7);
    row++;
  }

  // Salt-and-soot atmosphere.
  for (let i = 0; i < 18; i++) {
    softBlob(ctx, r.range(0, 1024), r.range(0, 1024), r.range(60, 260), r.range(30, 150), r.pick(["#d5c8b2", "#2e2a23"]), r.range(0.02, 0.06));
  }

  return canvasTexture(canvas, { anisotropy, repeat: [2, 2] });
}

function buildRockTexture(anisotropy) {
  const { canvas, ctx } = canvas2d(1024, 1024);
  const r = makeRandom(417);
  ctx.fillStyle = "#5c5b53";
  ctx.fillRect(0, 0, 1024, 1024);

  // Sedimentary bands.
  for (let band = 0; band < 22; band++) {
    const y = r.range(-50, 1074);
    const h = r.range(18, 82);
    ctx.fillStyle = rgba(r.pick(["#7c796c", "#47463f", "#626158", "#898474", "#3c3c37"]), r.range(0.09, 0.25));
    ctx.beginPath();
    ctx.moveTo(-20, y);
    for (let x = -20; x <= 1050; x += 20) {
      ctx.lineTo(x, y + Math.sin(x * r.range(0.003, 0.012) + band) * r.range(4, 16));
    }
    for (let x = 1050; x >= -20; x -= 20) {
      ctx.lineTo(x, y + h + Math.sin(x * 0.006 + band * 2) * r.range(3, 13));
    }
    ctx.closePath();
    ctx.fill();
  }

  // Fractures.
  for (let i = 0; i < 45; i++) {
    ctx.strokeStyle = rgba(r.pick(["#1c1d1b", "#a19c8c", "#33352f"]), r.range(0.1, 0.32));
    ctx.lineWidth = r.range(0.6, 2.3);
    ctx.beginPath();
    let x = r.range(0, 1024);
    let y = r.range(0, 1024);
    ctx.moveTo(x, y);
    for (let k = 0; k < r.int(3, 8); k++) {
      x += r.range(-80, 80);
      y += r.range(-45, 45);
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Coarse mineral grit and lichen.
  for (let i = 0; i < 10000; i++) {
    ctx.fillStyle = rgba(r.pick(["#c2bbaa", "#242520", "#858072"]), r.range(0.015, 0.07));
    ctx.fillRect(r.range(0, 1024), r.range(0, 1024), r.range(0.5, 2.5), r.range(0.5, 2.5));
  }
  for (let i = 0; i < 30; i++) {
    softBlob(ctx, r.range(0, 1024), r.range(0, 1024), r.range(8, 70), r.range(4, 30), r.pick(["#708156", "#88936a", "#a7a17b"]), r.range(0.03, 0.12));
  }

  return canvasTexture(canvas, { anisotropy, repeat: [3, 2.2] });
}

/* ------------------------------------------------------------------ */
/*  Ground / moss                                                      */
/* ------------------------------------------------------------------ */

function buildGroundTexture(anisotropy) {
  const { canvas, ctx } = canvas2d(1024, 1024);
  const r = makeRandom(509);
  ctx.fillStyle = "#5d6748";
  ctx.fillRect(0, 0, 1024, 1024);

  for (let i = 0; i < 70; i++) {
    softBlob(ctx, r.range(-100, 1124), r.range(-100, 1124), r.range(80, 330), r.range(60, 240), r.pick(["#727b52", "#4b573c", "#8a855f", "#9d9172", "#6b7350", "#3f4b37"]), r.range(0.07, 0.22));
  }
  // Painterly grass and heather strokes.
  for (let i = 0; i < 10000; i++) {
    const x = r.range(0, 1024);
    const y = r.range(0, 1024);
    const len = r.range(3, 20);
    const angle = r.range(-1.3, -0.55);
    ctx.strokeStyle = rgba(r.pick(["#919a69", "#b3a77c", "#4c5a3b", "#6f7952", "#c6b78e", "#8a7c5d"]), r.range(0.05, 0.28));
    ctx.lineWidth = r.range(0.4, 1.3);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    ctx.stroke();
  }

  // Heather flower flecks.
  for (let i = 0; i < 210; i++) {
    ctx.fillStyle = rgba(r.pick(["#d8c5b7", "#b9a3b8", "#cfb69b"]), r.range(0.13, 0.3));
    ctx.beginPath();
    ctx.arc(r.range(0, 1024), r.range(0, 1024), r.range(0.6, 1.8), 0, Math.PI * 2);
    ctx.fill();
  }

  return canvasTexture(canvas, { anisotropy, repeat: [2.2, 2.2] });
}

/* ------------------------------------------------------------------ */
/*  Beach sand                                                         */
/* ------------------------------------------------------------------ */

function buildSandTexture(anisotropy) {
  const { canvas, ctx } = canvas2d(1024, 1024);
  const r = makeRandom(613);
  ctx.fillStyle = "#c9b693";
  ctx.fillRect(0, 0, 1024, 1024);

  // Broad damp patches and dry high ground.
  for (let i = 0; i < 46; i++) {
    softBlob(
      ctx,
      r.range(-90, 1114),
      r.range(-90, 1114),
      r.range(50, 260),
      r.range(30, 150),
      r.pick(["#d8c7a7", "#b7a184", "#a38e72", "#e0d0b1", "#9a876d"]),
      r.range(0.04, 0.14)
    );
  }

  // Wind ripples.
  for (let i = 0; i < 44; i++) {
    const y = r.range(0, 1024);
    const amp = r.range(1.5, 6);
    const freq = r.range(0.006, 0.02);
    ctx.strokeStyle = rgba(r.pick(["#8f7b60", "#e6d8ba", "#a89374"]), r.range(0.05, 0.16));
    ctx.lineWidth = r.range(0.7, 2.4);
    ctx.beginPath();
    for (let x = -20; x <= 1044; x += 12) {
      const py = y + Math.sin(x * freq + i) * amp + Math.sin(x * 0.002 + i * 2.1) * 9;
      if (x === -20) ctx.moveTo(x, py);
      else ctx.lineTo(x, py);
    }
    ctx.stroke();
  }

  // Coarse shell and mineral grit.
  for (let i = 0; i < 12000; i++) {
    ctx.fillStyle = rgba(r.pick(["#7b6955", "#f1e4c9", "#b19a79", "#665746"]), r.range(0.03, 0.14));
    const x = r.range(0, 1024);
    const y = r.range(0, 1024);
    const w = r.range(0.5, 2.1);
    ctx.fillRect(x, y, w, w * r.range(0.6, 1.5));
  }

  // Tiny shell fragments catching the light.
  for (let i = 0; i < 220; i++) {
    ctx.fillStyle = rgba(r.pick(["#fff4dd", "#e8d2bd", "#d8b9a2"]), r.range(0.12, 0.32));
    ctx.beginPath();
    ctx.ellipse(r.range(0, 1024), r.range(0, 1024), r.range(1.1, 3.2), r.range(0.7, 2.1), r.range(0, 3.2), 0, Math.PI * 2);
    ctx.fill();
  }

  return canvasTexture(canvas, { anisotropy, repeat: [3.4, 2.6] });
}

/* ------------------------------------------------------------------ */
/*  Interior, fabrics, signs                                           */
/* ------------------------------------------------------------------ */

function buildRoomTexture(anisotropy) {
  const { canvas, ctx } = canvas2d(512, 512);
  const r = makeRandom(610);

  const wall = ctx.createLinearGradient(0, 0, 0, 512);
  wall.addColorStop(0, "#2a1d16");
  wall.addColorStop(0.6, "#553b2a");
  wall.addColorStop(1, "#34231a");
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, 512, 512);

  // Warm lamp bloom on the back wall.
  const glow = ctx.createRadialGradient(175, 260, 8, 175, 260, 270);
  glow.addColorStop(0, "rgba(255, 210, 137, 0.88)");
  glow.addColorStop(0.13, "rgba(255, 178, 99, 0.46)");
  glow.addColorStop(0.52, "rgba(194, 108, 63, 0.11)");
  glow.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 512, 512);

  // Warm wainscot line.
  ctx.fillStyle = "rgba(39, 27, 20, 0.72)";
  ctx.fillRect(0, 366, 512, 146);
  ctx.fillStyle = "rgba(220, 175, 118, 0.1)";
  ctx.fillRect(0, 363, 512, 3);

  // Little framed painting.
  ctx.fillStyle = "rgba(26, 20, 17, 0.78)";
  ctx.fillRect(68, 112, 132, 108);
  ctx.fillStyle = "rgba(256, 204, 145, 0.2)";
  ctx.fillRect(74, 118, 120, 96);
  ctx.fillStyle = "rgba(48, 75, 68, 0.8)";
  ctx.beginPath();
  ctx.moveTo(74, 190);
  ctx.lineTo(108, 144);
  ctx.lineTo(138, 180);
  ctx.lineTo(158, 152);
  ctx.lineTo(194, 190);
  ctx.lineTo(194, 214);
  ctx.lineTo(74, 214);
  ctx.closePath();
  ctx.fill();

  // Table with lamp.
  ctx.fillStyle = "rgba(37, 24, 17, 0.82)";
  ctx.fillRect(360, 314, 122, 12);
  ctx.fillRect(378, 325, 9, 76);
  ctx.fillRect(456, 325, 9, 76);
  ctx.fillStyle = "rgba(64, 43, 29, 0.8)";
  ctx.beginPath();
  ctx.ellipse(417, 395, 44, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  // Lamp shade, body and pool of light.
  ctx.fillStyle = "rgba(255, 205, 138, 0.72)";
  ctx.beginPath();
  ctx.moveTo(393, 260);
  ctx.lineTo(447, 260);
  ctx.lineTo(466, 305);
  ctx.lineTo(370, 305);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(25, 18, 14, 0.88)";
  ctx.fillRect(416, 305, 5, 20);
  ctx.fillRect(400, 325, 38, 5);
  const warmPool = ctx.createRadialGradient(420, 272, 2, 420, 272, 230);
  warmPool.addColorStop(0, "rgba(255, 230, 171, 0.36)");
  warmPool.addColorStop(1, "rgba(255, 192, 110, 0)");
  ctx.fillStyle = warmPool;
  ctx.fillRect(0, 0, 512, 512);

  // Curtains at the edges.
  for (const x of [0, 456]) {
    const curtain = ctx.createLinearGradient(x, 0, x + 56, 0);
    curtain.addColorStop(0, "rgba(48, 34, 25, 0.92)");
    curtain.addColorStop(0.5, "rgba(99, 71, 51, 0.68)");
    curtain.addColorStop(1, "rgba(48, 34, 25, 0)");
    ctx.fillStyle = curtain;
    ctx.fillRect(x, 0, 56, 512);
    ctx.strokeStyle = "rgba(37, 24, 18, 0.32)";
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(x + i * 8, 0);
      ctx.bezierCurveTo(x + 4 + i * 8, 180, x + 18 + i * 8, 350, x + 8 + i * 8, 512);
      ctx.stroke();
    }
  }

  // Charming clutter: books, mug, plant silhouette.
  ctx.fillStyle = "rgba(41, 27, 18, 0.9)";
  for (let i = 0; i < 5; i++) {
    ctx.fillRect(86 + i * 6, 299 - i * 3, 5, 47 + i * 3);
  }
  ctx.fillStyle = "rgba(84, 78, 47, 0.8)";
  for (let i = 0; i < 7; i++) {
    const x = 300 + i * 6;
    ctx.beginPath();
    ctx.ellipse(x, 198 - Math.sin(i * 1.5) * 24, 19, 6, r.range(-0.7, 0.7), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "rgba(40, 28, 21, 0.92)";
  ctx.fillRect(298, 236, 38, 23);

  // Soft vignette so the window never reads as a flat picture.
  const vignette = ctx.createRadialGradient(256, 240, 110, 256, 240, 340);
  vignette.addColorStop(0, "rgba(0,0,0,0)");
  vignette.addColorStop(1, "rgba(0, 0, 0, 0.48)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, 512, 512);

  return canvasTexture(canvas, { anisotropy, repeat: [1, 1] });
}

function buildLinenTexture(anisotropy) {
  const { canvas, ctx } = canvas2d(256, 256);
  const r = makeRandom(702);
  ctx.fillStyle = "#c8c2ac";
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 256; i += 3) {
    ctx.strokeStyle = rgba(r.pick(["#e0dac8", "#a9a48e"]), r.range(0.08, 0.2));
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, i + r.range(-0.7, 0.7));
    ctx.lineTo(256, i + r.range(-0.7, 0.7));
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + r.range(-0.7, 0.7), 0);
    ctx.lineTo(i + r.range(-0.7, 0.7), 256);
    ctx.stroke();
  }
  for (let i = 0; i < 200; i++) {
    ctx.fillStyle = rgba("#6d6654", r.range(0.02, 0.06));
    ctx.fillRect(r.range(0, 256), r.range(0, 256), 1, 1);
  }
  return canvasTexture(canvas, { anisotropy, repeat: [2, 2] });
}

function buildSignTexture(anisotropy) {
  const { canvas, ctx } = canvas2d(768, 256);
  const r = makeRandom(804);
  ctx.fillStyle = "#57412f";
  ctx.fillRect(0, 0, 768, 256);
  paintWoodBase(ctx, 768, 256, "#57412f", "#24180f", "#8b6a4d");
  for (let i = 0; i < 55; i++) {
    ctx.strokeStyle = rgba(r.pick(["#301f14", "#a27e58"]), r.range(0.03, 0.13));
    ctx.lineWidth = r.range(0.5, 2);
    ctx.beginPath();
    ctx.moveTo(0, r.range(0, 256));
    ctx.bezierCurveTo(180, r.range(0, 256), 440, r.range(0, 256), 768, r.range(0, 256));
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(225, 194, 148, 0.4)";
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, 732, 220);
  ctx.strokeStyle = "rgba(37, 24, 15, 0.6)";
  ctx.lineWidth = 2;
  ctx.strokeRect(26, 26, 716, 204);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(242, 220, 181, 0.93)";
  ctx.font = "italic 300 58px Georgia, 'Times New Roman', serif";
  ctx.fillText("Wren's Rest", 384, 121);
  ctx.font = "500 17px Georgia, serif";
  ctx.letterSpacing = "8px";
  ctx.fillStyle = "rgba(228, 198, 154, 0.63)";
  ctx.fillText("A QUIET PLACE", 392, 190);
  ctx.letterSpacing = "0px";

  return canvasTexture(canvas, { anisotropy, repeat: [1, 1] });
}

function buildPathSignTexture(anisotropy) {
  const { canvas, ctx } = canvas2d(512, 256);
  ctx.fillStyle = "#5d4934";
  ctx.fillRect(0, 0, 512, 256);
  paintWoodBase(ctx, 512, 256, "#5d4934", "#261b12", "#967756");
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(240, 220, 184, 0.86)";
  ctx.font = "500 34px Georgia, serif";
  ctx.letterSpacing = "3px";
  ctx.fillText("THE COVE", 256, 104);
  ctx.fillStyle = "rgba(240, 220, 184, 0.52)";
  ctx.font = "300 28px Georgia, serif";
  ctx.fillText("↓  200 m", 256, 160);
  ctx.letterSpacing = "0px";
  return canvasTexture(canvas, { anisotropy, repeat: [1, 1] });
}

/* ------------------------------------------------------------------ */
/*  Atmosphere sprites                                                 */
/* ------------------------------------------------------------------ */

function buildCloudTexture(seed, anisotropy) {
  const { canvas, ctx } = canvas2d(512, 256);
  const r = makeRandom(seed);
  ctx.clearRect(0, 0, 512, 256);

  // Cloud is built from many soft lobes, weighted toward the centre.
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < 82; i++) {
    const cx = 256 + (r.next() + r.next() + r.next() - 1.5) * 125;
    const cy = 150 + (r.next() + r.next() + r.next() - 1.5) * 28 + Math.abs(cx - 256) * 0.16;
    const radius = r.range(20, 90);
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    g.addColorStop(0, `rgba(255, 249, 239, ${r.range(0.035, 0.09)})`);
    g.addColorStop(0.55, `rgba(255, 243, 224, ${r.range(0.014, 0.04)})`);
    g.addColorStop(1, "rgba(255, 240, 222, 0)");
    ctx.fillStyle = g;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(r.range(1.3, 2.8), r.range(0.5, 1.1));
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.globalCompositeOperation = "source-over";

  // Fade the lower edge and both ends so sprites melt into the sky.
  const edge = ctx.createLinearGradient(0, 0, 512, 0);
  edge.addColorStop(0, "rgba(0,0,0,0)");
  edge.addColorStop(0.18, "rgba(0,0,0,1)");
  edge.addColorStop(0.82, "rgba(0,0,0,1)");
  edge.addColorStop(1, "rgba(0,0,0,0)");
  ctx.globalCompositeOperation = "destination-in";
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, 512, 256);
  const vertical = ctx.createLinearGradient(0, 20, 0, 256);
  vertical.addColorStop(0, "rgba(0,0,0,0.86)");
  vertical.addColorStop(0.6, "rgba(0,0,0,0.8)");
  vertical.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = vertical;
  ctx.fillRect(0, 0, 512, 256);
  ctx.globalCompositeOperation = "source-over";

  return canvasTexture(canvas, { anisotropy, repeat: [1, 1] });
}

function buildSmokeTexture(anisotropy) {
  const { canvas, ctx } = canvas2d(256, 256);
  const r = makeRandom(902);
  ctx.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 36; i++) {
    const x = 128 + r.range(-35, 35);
    const y = 128 + r.range(-45, 35);
    softBlob(ctx, x, y, r.range(14, 62), r.range(14, 62), "#d3d0c7", r.range(0.03, 0.11));
  }
  const edge = ctx.createRadialGradient(128, 128, 30, 128, 128, 128);
  edge.addColorStop(0, "rgba(0,0,0,1)");
  edge.addColorStop(0.6, "rgba(0,0,0,0.8)");
  edge.addColorStop(1, "rgba(0,0,0,0)");
  ctx.globalCompositeOperation = "destination-in";
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, 256, 256);
  ctx.globalCompositeOperation = "source-over";
  return canvasTexture(canvas, { anisotropy, repeat: [1, 1] });
}

function buildGlowTexture(anisotropy) {
  const { canvas, ctx } = canvas2d(128, 128);
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.12, "rgba(255,249,230,0.95)");
  g.addColorStop(0.32, "rgba(255,221,161,0.38)");
  g.addColorStop(0.68, "rgba(255,198,130,0.08)");
  g.addColorStop(1, "rgba(255,190,120,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return canvasTexture(canvas, { anisotropy, repeat: [1, 1] });
}

function buildFoamTexture(anisotropy) {
  const { canvas, ctx } = canvas2d(512, 256);
  const r = makeRandom(1103);
  ctx.clearRect(0, 0, 512, 256);
  for (let i = 0; i < 62; i++) {
    const x = r.range(20, 492);
    const y = r.range(80, 200);
    const len = r.range(14, 110);
    const alpha = r.range(0.04, 0.24);
    ctx.strokeStyle = `rgba(249, 248, 238, ${alpha})`;
    ctx.lineWidth = r.range(0.7, 4.2);
    ctx.beginPath();
    const wave = r.range(2, 13);
    for (let k = 0; k < len; k += 5) {
      ctx.lineTo(x + k, y + Math.sin(k * r.range(0.04, 0.13) + i) * wave);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 24; i++) {
    softBlob(ctx, r.range(10, 502), r.range(70, 210), r.range(12, 55), r.range(4, 17), "#f7f4e9", r.range(0.05, 0.16));
  }
  const fade = ctx.createLinearGradient(0, 0, 0, 256);
  fade.addColorStop(0, "rgba(0,0,0,0)");
  fade.addColorStop(0.3, "rgba(0,0,0,0.9)");
  fade.addColorStop(0.7, "rgba(0,0,0,0.9)");
  fade.addColorStop(1, "rgba(0,0,0,0)");
  ctx.globalCompositeOperation = "destination-in";
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 512, 256);
  ctx.globalCompositeOperation = "source-over";
  return canvasTexture(canvas, { anisotropy, repeat: [1, 1] });
}

function buildFlameTexture(anisotropy) {
  const { canvas, ctx } = canvas2d(128, 256);
  const r = makeRandom(1210);
  ctx.clearRect(0, 0, 128, 256);

  const outer = ctx.createLinearGradient(0, 256, 0, 30);
  outer.addColorStop(0, "rgba(255, 89, 26, 0)");
  outer.addColorStop(0.16, "rgba(255, 112, 34, 0.42)");
  outer.addColorStop(0.52, "rgba(255, 169, 63, 0.82)");
  outer.addColorStop(0.8, "rgba(255, 218, 134, 0.75)");
  outer.addColorStop(1, "rgba(255, 239, 195, 0)");
  ctx.fillStyle = outer;
  ctx.beginPath();
  ctx.moveTo(64, 12);
  ctx.bezierCurveTo(98, 76, 122, 128, 102, 181);
  ctx.bezierCurveTo(92, 211, 76, 236, 64, 250);
  ctx.bezierCurveTo(52, 236, 36, 211, 26, 181);
  ctx.bezierCurveTo(6, 128, 30, 76, 64, 12);
  ctx.fill();

  const inner = ctx.createLinearGradient(0, 256, 0, 80);
  inner.addColorStop(0, "rgba(255, 243, 203, 0)");
  inner.addColorStop(0.25, "rgba(255, 231, 172, 0.7)");
  inner.addColorStop(0.7, "rgba(255, 249, 226, 0.9)");
  inner.addColorStop(1, "rgba(255, 249, 226, 0)");
  ctx.fillStyle = inner;
  ctx.beginPath();
  ctx.moveTo(64, 74);
  ctx.bezierCurveTo(84, 120, 91, 162, 80, 205);
  ctx.bezierCurveTo(74, 225, 68, 238, 64, 245);
  ctx.bezierCurveTo(60, 238, 54, 225, 48, 205);
  ctx.bezierCurveTo(37, 162, 44, 120, 64, 74);
  ctx.fill();

  for (let i = 0; i < 9; i++) {
    softBlob(ctx, 64 + r.range(-38, 38), r.range(120, 235), r.range(3, 9), r.range(8, 23), r.pick(["#ffd37e", "#ff8e3a"]), r.range(0.1, 0.26));
  }

  return canvasTexture(canvas, { anisotropy, repeat: [1, 1] });
}

function buildStarTexture(anisotropy) {
  const { canvas, ctx } = canvas2d(64, 64);
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.22, "rgba(230,242,255,0.9)");
  g.addColorStop(0.55, "rgba(180,210,255,0.2)");
  g.addColorStop(1, "rgba(160,200,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return canvasTexture(canvas, { anisotropy, repeat: [1, 1] });
}

/* ------------------------------------------------------------------ */
/*  Public factory                                                     */
/* ------------------------------------------------------------------ */

export function buildTextures(renderer) {
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const textures = {
    plaster: buildPlasterTexture(anisotropy),
    timber: buildTimberTexture(anisotropy),
    deck: buildDeckTexture(anisotropy),
    shingle: buildShingleTexture(anisotropy),
    tile: buildTileTexture(anisotropy),
    waterfall: buildWaterfallTexture(anisotropy),
    plaque: buildPlaqueTexture(anisotropy),
    stone: buildStoneTexture(anisotropy),
    rock: buildRockTexture(anisotropy),
    ground: buildGroundTexture(anisotropy),
    sand: buildSandTexture(anisotropy),
    room: buildRoomTexture(anisotropy),
    linen: buildLinenTexture(anisotropy),
    sign: buildSignTexture(anisotropy),
    pathSign: buildPathSignTexture(anisotropy),
    smoke: buildSmokeTexture(anisotropy),
    glow: buildGlowTexture(anisotropy),
    foam: buildFoamTexture(anisotropy),
    flame: buildFlameTexture(anisotropy),
    star: buildStarTexture(anisotropy),
    clouds: [
      buildCloudTexture(131, anisotropy),
      buildCloudTexture(267, anisotropy),
      buildCloudTexture(941, anisotropy)
    ]
  };
  return textures;
}

export function cloneTexture(texture, repeatX = 1, repeatY = 1, srgb = true) {
  const t = texture.clone();
  t.wrapS = RepeatWrapping;
  t.wrapT = RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  t.needsUpdate = true;
  return t;
}