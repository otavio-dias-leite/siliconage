import * as THREE from 'three';

export interface PixelTextureSet {
  stoneBrick: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  cobble: THREE.CanvasTexture;
  cobbleBump: THREE.CanvasTexture;
  crimsonCarpet: THREE.CanvasTexture;
  crimsonBanner: THREE.CanvasTexture;
  stainedGlass: THREE.CanvasTexture;
  bookshelf: THREE.CanvasTexture;
  siliconMetal: THREE.CanvasTexture;
  bloodMoon: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function makePixelCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
  maxAniso = 4,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestMipmapLinearFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

// Deterministic pseudo-random for consistent crisp pixel art
function hash2d(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

export function createPixelTextures(maxAniso: number): PixelTextureSet {
  // 1. Gothic Dark Stone Bricks (64x64 pixel art)
  const [stoneC, sCtx] = makePixelCanvas(64, 64);
  const [stoneBC, sbCtx] = makePixelCanvas(64, 64);
  sCtx.fillStyle = '#181421';
  sCtx.fillRect(0, 0, 64, 64);
  sbCtx.fillStyle = '#202020';
  sbCtx.fillRect(0, 0, 64, 64);

  const brickPalette = ['#2d253b', '#362d47', '#262033', '#3e3352', '#312942'];
  for (let row = 0; row < 8; row++) {
    const offset = (row % 2) * 8;
    for (let col = -1; col < 5; col++) {
      const bx = col * 16 + offset;
      const by = row * 8;
      const shade = brickPalette[Math.floor(hash2d(col + 10, row + 5) * brickPalette.length)];
      sCtx.fillStyle = shade;
      sCtx.fillRect(bx + 1, by + 1, 14, 6);
      // Top highlight pixel edge
      sCtx.fillStyle = '#4f4266';
      sCtx.fillRect(bx + 1, by + 1, 14, 1);
      // Bottom dark bevel
      sCtx.fillStyle = '#1d1729';
      sCtx.fillRect(bx + 1, by + 6, 14, 1);

      sbCtx.fillStyle = '#c8c8c8';
      sbCtx.fillRect(bx + 1, by + 1, 14, 6);
      sbCtx.fillStyle = '#ffffff';
      sbCtx.fillRect(bx + 1, by + 1, 14, 1);

      // Occasional cyan silicon vein pixel inside stone
      if (hash2d(col * 3, row * 7) > 0.91) {
        sCtx.fillStyle = '#22d3ee';
        sCtx.fillRect(bx + 5, by + 3, 3, 1);
      }
    }
  }
  const stoneBrick = finalizeTexture(stoneC, true, 1, 1, maxAniso);
  const stoneBump = finalizeTexture(stoneBC, false, 1, 1, maxAniso);

  // 2. Wet Obsidian Cobblestone (64x64)
  const [cobC, cCtx] = makePixelCanvas(64, 64);
  const [cobBC, cbCtx] = makePixelCanvas(64, 64);
  cCtx.fillStyle = '#120e1a';
  cCtx.fillRect(0, 0, 64, 64);
  cbCtx.fillStyle = '#181818';
  cbCtx.fillRect(0, 0, 64, 64);

  const cobColors = ['#29223a', '#322947', '#231c33', '#3a3052', '#2b243f'];
  for (let gy = 0; gy < 8; gy++) {
    for (let gx = 0; gx < 8; gx++) {
      const px = gx * 8 + ((gy % 2) * 3);
      const py = gy * 8;
      const col = cobColors[Math.floor(hash2d(gx, gy) * cobColors.length)];
      cCtx.fillStyle = col;
      cCtx.fillRect((px + 1) % 64, py + 1, 6, 6);
      cCtx.fillStyle = '#4e4169';
      cCtx.fillRect((px + 1) % 64, py + 1, 5, 1);

      cbCtx.fillStyle = '#d0d0d0';
      cbCtx.fillRect((px + 1) % 64, py + 1, 6, 6);
    }
  }
  const cobble = finalizeTexture(cobC, true, 1, 1, maxAniso);
  const cobbleBump = finalizeTexture(cobBC, false, 1, 1, maxAniso);

  // 3. Royal Crimson Carpet with Gold Gothic Trim (64x64)
  const [carpC, cpCtx] = makePixelCanvas(64, 64);
  cpCtx.fillStyle = '#6f1021';
  cpCtx.fillRect(0, 0, 64, 64);
  // Woven pixel noise
  for (let y = 0; y < 64; y += 2) {
    for (let x = 0; x < 64; x += 2) {
      if (hash2d(x, y) > 0.55) {
        cpCtx.fillStyle = '#85162a';
        cpCtx.fillRect(x, y, 2, 2);
      }
    }
  }
  // Gold embroidered borders
  cpCtx.fillStyle = '#d4a13c';
  cpCtx.fillRect(3, 0, 3, 64);
  cpCtx.fillRect(58, 0, 3, 64);
  cpCtx.fillStyle = '#996a1c';
  cpCtx.fillRect(8, 0, 1, 64);
  cpCtx.fillRect(55, 0, 1, 64);
  // Central gothic diamond motif
  cpCtx.fillStyle = '#a82238';
  for (let d = 0; d < 12; d++) {
    cpCtx.fillRect(32 - d, 16 + d, d * 2, 1);
    cpCtx.fillRect(32 - d, 40 - d, d * 2, 1);
  }
  const crimsonCarpet = finalizeTexture(carpC, true, 1, 6, maxAniso);

  // 4. Crimson Banner with Silicon Cross Sigil (32x64)
  const [banC, bCtx] = makePixelCanvas(32, 64);
  bCtx.fillStyle = '#7c1224';
  bCtx.fillRect(0, 0, 32, 64);
  bCtx.fillStyle = '#570a18';
  bCtx.fillRect(0, 0, 3, 64);
  bCtx.fillRect(29, 0, 3, 64);
  // Gold-dark silicon cross & astrolabe ring (matching reference banners)
  bCtx.fillStyle = '#e0a958';
  bCtx.fillRect(15, 10, 2, 38);
  bCtx.fillRect(8, 22, 16, 2);
  bCtx.fillRect(11, 16, 10, 1);
  bCtx.fillRect(11, 30, 10, 1);
  bCtx.fillStyle = '#1b070e';
  bCtx.fillRect(14, 21, 4, 4);
  // Tattered hem
  bCtx.fillStyle = '#29070d';
  bCtx.fillRect(0, 60, 32, 4);
  const crimsonBanner = finalizeTexture(banC, true, 1, 1, maxAniso);

  // 5. Gothic Cathedral Stained Glass Cross Window (64x128)
  const [sgC, sgCtx] = makePixelCanvas(64, 128);
  const grad = sgCtx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, '#3b1566');
  grad.addColorStop(0.5, '#7c1a54');
  grad.addColorStop(1, '#26104a');
  sgCtx.fillStyle = grad;
  sgCtx.fillRect(0, 0, 64, 128);
  // Pixel mosaic panes
  for (let y = 0; y < 128; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      sgCtx.fillStyle = hash2d(x, y) > 0.5 ? 'rgba(139, 92, 246, 0.35)' : 'rgba(225, 29, 72, 0.25)';
      sgCtx.fillRect(x + 1, y + 1, 6, 6);
    }
  }
  // Glowing Crimson Cross centerpiece (matching screenshot 3!)
  sgCtx.fillStyle = '#ff2a55';
  sgCtx.fillRect(29, 16, 6, 86);
  sgCtx.fillRect(14, 42, 36, 6);
  sgCtx.fillStyle = '#ff8fa3';
  sgCtx.fillRect(31, 20, 2, 76);
  sgCtx.fillRect(18, 44, 28, 2);
  // Iron mullion bars
  sgCtx.fillStyle = '#120c1c';
  sgCtx.fillRect(0, 0, 4, 128);
  sgCtx.fillRect(60, 0, 4, 128);
  sgCtx.fillRect(0, 0, 64, 4);
  sgCtx.fillRect(0, 124, 64, 4);
  const stainedGlass = finalizeTexture(sgC, true, 1, 1, maxAniso);

  // 6. Arcane Library Bookshelf (64x64)
  const [bkC, bkCtx] = makePixelCanvas(64, 64);
  bkCtx.fillStyle = '#201828';
  bkCtx.fillRect(0, 0, 64, 64);
  const bookColors = ['#5c1b2c', '#1e3a5f', '#3b2459', '#1b4d5c', '#4a3525', '#0ea5e9'];
  for (let shelf = 0; shelf < 4; shelf++) {
    const sy = shelf * 16;
    bkCtx.fillStyle = '#33253d';
    bkCtx.fillRect(0, sy + 13, 64, 3);
    let bx = 2;
    while (bx < 60) {
      const bw = 3 + Math.floor(hash2d(bx, shelf) * 3);
      const bh = 8 + Math.floor(hash2d(bx + 7, shelf) * 4);
      const isGlowing = hash2d(bx * 2, shelf * 5) > 0.84;
      bkCtx.fillStyle = isGlowing ? '#22d3ee' : bookColors[Math.floor(hash2d(bx, shelf + 3) * (bookColors.length - 1))];
      bkCtx.fillRect(bx, sy + 13 - bh, bw, bh);
      bx += bw + 1;
    }
  }
  const bookshelf = finalizeTexture(bkC, true, 1, 1, maxAniso);

  // 7. Ancient Silicon Circuit Metal (64x64)
  const [siC, siCtx] = makePixelCanvas(64, 64);
  siCtx.fillStyle = '#171a26';
  siCtx.fillRect(0, 0, 64, 64);
  siCtx.fillStyle = '#24293b';
  siCtx.fillRect(2, 2, 60, 60);
  // Glowing cyan silicon traces
  siCtx.fillStyle = '#06b6d4';
  siCtx.fillRect(10, 0, 2, 64);
  siCtx.fillRect(52, 0, 2, 64);
  siCtx.fillRect(10, 20, 44, 2);
  siCtx.fillRect(10, 44, 44, 2);
  siCtx.fillStyle = '#67e8f9';
  siCtx.fillRect(28, 28, 8, 8);
  const siliconMetal = finalizeTexture(siC, true, 1, 1, maxAniso);

  // 8. Pixel Art Blood Moon (64x64)
  const [mC, mCtx] = makePixelCanvas(64, 64);
  mCtx.clearRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const dx = x - 31.5;
      const dy = y - 31.5;
      const dist = Math.hypot(dx, dy);
      if (dist <= 29) {
        const edge = dist / 29;
        const crater = hash2d(Math.floor(x / 4), Math.floor(y / 4));
        if (edge > 0.88) mCtx.fillStyle = '#ff6b7b';
        else if (crater > 0.65) mCtx.fillStyle = '#b91c2e';
        else if (crater > 0.35) mCtx.fillStyle = '#dc263b';
        else mCtx.fillStyle = '#f43f5e';
        mCtx.fillRect(x, y, 1, 1);
      }
    }
  }
  const bloodMoon = finalizeTexture(mC, true, 1, 1, maxAniso);
  bloodMoon.wrapS = THREE.ClampToEdgeWrapping;
  bloodMoon.wrapT = THREE.ClampToEdgeWrapping;

  // 9. Soft Contact Shadow Disc (64x64)
  const [shC, shCtx] = makePixelCanvas(64, 64);
  const shGrad = shCtx.createRadialGradient(32, 32, 4, 32, 32, 30);
  shGrad.addColorStop(0, 'rgba(4, 2, 8, 0.72)');
  shGrad.addColorStop(0.6, 'rgba(4, 2, 8, 0.36)');
  shGrad.addColorStop(1, 'rgba(4, 2, 8, 0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 64, 64);
  const contactShadow = new THREE.CanvasTexture(shC);
  contactShadow.needsUpdate = true;

  const all = [
    stoneBrick,
    stoneBump,
    cobble,
    cobbleBump,
    crimsonCarpet,
    crimsonBanner,
    stainedGlass,
    bookshelf,
    siliconMetal,
    bloodMoon,
    contactShadow,
  ];

  return {
    stoneBrick,
    stoneBump,
    cobble,
    cobbleBump,
    crimsonCarpet,
    crimsonBanner,
    stainedGlass,
    bookshelf,
    siliconMetal,
    bloodMoon,
    contactShadow,
    dispose: () => all.forEach((t) => t.dispose()),
  };
}
