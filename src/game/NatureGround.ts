import * as THREE from 'three';
import { autotileCell, autotileMask } from './Autotile';

/**
 * Chão de natureza do estágio vazio: campo plano de grama, mais nada.
 *
 * Padrão 3x3 (docs/TILESET_3X3.md): a grama é um autotile 3x3 — atlas com
 * centro, 4 bordas e 4 cantos desenhados proceduralmente em canvas. O
 * campo é uma grade de tiles; cada tile escolhe sua célula pela máscara
 * de vizinhos (Autotile.ts), então a borda do campo emenda suave com o
 * horizonte (fog) sem cunha preta nem corte duro. O tile central emenda
 * consigo mesmo (desenho com wrap) para o miolo do campo ser contínuo.
 */

const TILE_PX = 512; // resolução de cada tile do atlas 3x3
const TILE_M = 15; // tamanho de cada tile no mundo (m)
const GRID = 15; // tiles por lado (campo de ~217 m, jogável até r=90)

function makeRng(seedStart: number) {
  let seed = seedStart;
  return () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
}

/** Desenha a grama de um tile (com wrap p/ emendar) na posição (ox,oy). */
function drawGrassTile(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  rand: () => number,
) {
  const S = TILE_PX;
  ctx.save();
  ctx.beginPath();
  ctx.rect(ox, oy, S, S);
  ctx.clip();
  ctx.translate(ox, oy);

  // Base chapada: gradiente por tile virava faixa repetida no campo.
  ctx.fillStyle = '#5c9a45';
  ctx.fillRect(0, 0, S, S);

  const wrapped = (x: number, y: number, draw: (x: number, y: number) => void) => {
    for (const dx of [-S, 0, S]) {
      for (const dy of [-S, 0, S]) draw(x + dx, y + dy);
    }
  };

  // Manchas suaves de tom em escala grande.
  for (let i = 0; i < 42; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const r = 40 + rand() * 130;
    const light = rand() > 0.5;
    wrapped(x, y, (wx, wy) => {
      const g = ctx.createRadialGradient(wx, wy, 0, wx, wy, r);
      g.addColorStop(0, light ? 'rgba(146,196,96,0.08)' : 'rgba(50,94,38,0.08)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(wx, wy, r, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // Folhinhas finas e densas (textura de grama, sem blocos/confete).
  const bladeColors = ['#65a84e', '#548f42', '#6fb356', '#50883e', '#77ba5f', '#5da047'];
  ctx.lineCap = 'round';
  for (let i = 0; i < 9000; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const color = bladeColors[Math.floor(rand() * bladeColors.length)];
    const h = 4 + rand() * 7;
    const lean = (rand() - 0.5) * 4;
    wrapped(x, y, (wx, wy) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.quadraticCurveTo(wx + lean * 0.4, wy - h * 0.6, wx + lean, wy - h);
      ctx.stroke();
    });
  }

  // Flores minúsculas e raras.
  const flowerColors = ['#fff6d8', '#ffe9a3', '#ffd7e6'];
  for (let i = 0; i < 26; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const color = flowerColors[Math.floor(rand() * flowerColors.length)];
    wrapped(x, y, (wx, wy) => {
      ctx.fillStyle = color;
      for (let p = 0; p < 4; p++) {
        const a = (p / 4) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(wx + Math.cos(a) * 1.6, wy + Math.sin(a) * 1.6, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#f7c948';
      ctx.beginPath();
      ctx.arc(wx, wy, 1.1, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  ctx.restore();
}

/**
 * Atlas autotile 3x3 da grama: centro contínuo; bordas/cantos desbotam
 * para a cor do horizonte na direção de fora, emendando com o fog.
 */
function makeGrassAutotileAtlas(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = TILE_PX * 3;
  c.height = TILE_PX * 3;
  const ctx = c.getContext('2d')!;
  const rand = makeRng(987654321);

  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      drawGrassTile(ctx, col * TILE_PX, row * TILE_PX, rand);
    }
  }

  // Desbota as bordas externas do atlas p/ o horizonte pálido.
  const horizon = '196,230,242'; // = NATURE_FOG_HEX
  const fade = (
    x0: number, y0: number, x1: number, y1: number,
    rx: number, ry: number, rw: number, rh: number,
  ) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, `rgba(${horizon},0.92)`);
    g.addColorStop(1, `rgba(${horizon},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(rx, ry, rw, rh);
  };
  const S = TILE_PX;
  const W = S * 3;
  fade(0, 0, 0, S, 0, 0, W, S); // norte (linha 0)
  fade(0, W, 0, W - S, 0, W - S, W, S); // sul (linha 2)
  fade(0, 0, S, 0, 0, 0, S, W); // oeste (coluna 0)
  fade(W, 0, W - S, 0, W - S, 0, S, W); // leste (coluna 2)

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, anisotropy || 1);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  return tex;
}

/** Grade de tiles do campo, UVs apontando p/ o atlas autotile 3x3. */
function makeFieldGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const uv1: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const half = (GRID * TILE_M) / 2;
  const inset = 1.5 / (TILE_PX * 3); // evita sangria entre células do atlas

  const inField = (gx: number, gz: number) =>
    gx >= 0 && gz >= 0 && gx < GRID && gz < GRID;

  let v = 0;
  for (let gz = 0; gz < GRID; gz++) {
    for (let gx = 0; gx < GRID; gx++) {
      const mask = autotileMask((dx, dz) => inField(gx + dx, gz + dz));
      const { col, row } = autotileCell(mask);
      const x0 = -half + gx * TILE_M;
      const z0 = -half + gz * TILE_M;
      const x1 = x0 + TILE_M;
      const z1 = z0 + TILE_M;
      positions.push(x0, 0, z0, x1, 0, z0, x1, 0, z1, x0, 0, z1);
      for (let i = 0; i < 4; i++) normals.push(0, 1, 0);
      const u0 = col / 3 + inset;
      const u1 = (col + 1) / 3 - inset;
      const vTop = 1 - row / 3 - inset;
      const vBot = 1 - (row + 1) / 3 + inset;
      uvs.push(u0, vTop, u1, vTop, u1, vBot, u0, vBot);
      const fx0 = gx / GRID, fx1 = (gx + 1) / GRID;
      const fz0 = 1 - gz / GRID, fz1 = 1 - (gz + 1) / GRID;
      uv1.push(fx0, fz0, fx1, fz0, fx1, fz1, fx0, fz1);
      indices.push(v, v + 2, v + 1, v, v + 3, v + 2);
      v += 4;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('uv1', new THREE.Float32BufferAttribute(uv1, 2));
  geo.setIndex(indices);
  return geo;
}

export interface NatureGround {
  root: THREE.Group;
  update: (dt: number) => void;
  dispose: () => void;
}
/** Terreno plano: ilha de grama, areia na borda, mar em volta e infinito no horizonte. */
export const ISLAND_RADIUS = 84;
export const SHORE_RADIUS = 92;

function makeWaterTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1d6f9f'; ctx.fillRect(0, 0, 256, 256);
  const rand = makeRng(424242);
  for (let i = 0; i < 260; i++) {
    ctx.strokeStyle = `rgba(${170 + rand() * 60},${225 + rand() * 30},255,${0.12 + rand() * 0.25})`;
    ctx.lineWidth = 1 + rand() * 2;
    const x = rand() * 256, y = rand() * 256, w = 12 + rand() * 42;
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + w / 2, y - 3 - rand() * 4, x + w, y); ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(90, 90);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Campo plano até o horizonte: grade autotile 3x3 de grama sobre um disco
 * distante na cor do horizonte (some no fog). Céu fica por conta do
 * background/fog da cena.
 */
export function createNatureGround(anisotropy: number): NatureGround {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // Mar infinito: plano enorme animado até sumir no fog/horizonte.
  // Dá a impressão de adentrar o mar, mas o limite jogável fica na água rasa.
  const waterTex = makeWaterTexture();
  const waterGeo = new THREE.CircleGeometry(900, 64);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.MeshStandardMaterial({
    map: waterTex, color: 0x9fd8f2, roughness: 0.35, metalness: 0.05,
    transparent: true, opacity: 0.94,
  });
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.position.y = -0.32;
  root.add(water);
  disposables.push(waterTex, waterGeo, waterMat);

  // Areia da margem, entre a grama e a água.
  const sandGeo = new THREE.RingGeometry(ISLAND_RADIUS - 2, SHORE_RADIUS + 6, 72);
  sandGeo.rotateX(-Math.PI / 2);
  const sandMat = new THREE.MeshStandardMaterial({ color: 0xe3cf9e, roughness: 1 });
  const sand = new THREE.Mesh(sandGeo, sandMat);
  sand.position.y = -0.06;
  sand.receiveShadow = true;
  root.add(sand);
  disposables.push(sandGeo, sandMat);

  // Ilha plana de grama (autotile 3x3 recortado em disco).
  const atlas = makeGrassAutotileAtlas(anisotropy);
  const fieldGeo = makeFieldGeometry();
  const fieldMat = new THREE.MeshStandardMaterial({ map: atlas, roughness: 1, metalness: 0 });
  const field = new THREE.Mesh(fieldGeo, fieldMat);
  field.receiveShadow = true;
  // Máscara circular da ilha via alphaMap (sem shader customizado).
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = maskCanvas.height = 512;
  const mctx = maskCanvas.getContext('2d')!;
  mctx.fillStyle = '#000'; mctx.fillRect(0, 0, 512, 512);
  mctx.fillStyle = '#fff';
  mctx.beginPath();
  mctx.arc(256, 256, 256 * (ISLAND_RADIUS / (GRID * TILE_M / 2)), 0, Math.PI * 2);
  mctx.fill();
  const mask = new THREE.CanvasTexture(maskCanvas);
  mask.channel = 1;
  fieldMat.alphaMap = mask;
  fieldMat.transparent = true;
  disposables.push(mask);
  root.add(field);
  disposables.push(atlas, fieldGeo, fieldMat);

  let t = 0;
  return {
    root,
    update: (dt: number) => {
      t += dt;
      waterTex.offset.set((t * 0.008) % 1, (t * 0.005) % 1);
      water.position.y = -0.32 + Math.sin(t * 0.7) * 0.045;
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

/** Céu/horizonte do campo: azul claro que casa com o fog. */
export const NATURE_SKY_HEX = 0xaadcf2;
export const NATURE_FOG_HEX = 0xc4e6f2;
