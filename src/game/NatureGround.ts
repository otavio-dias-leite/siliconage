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
const TILE_M = 7.5; // tamanho de cada tile no mundo (m)
const GRID = 29; // tiles por lado (campo de ~217 m, jogável até r=90)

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

  const base = ctx.createLinearGradient(0, 0, 0, S);
  base.addColorStop(0, '#5f9e47');
  base.addColorStop(0.5, '#5a9844');
  base.addColorStop(1, '#5f9e47');
  ctx.fillStyle = base;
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
      g.addColorStop(0, light ? 'rgba(146,196,96,0.15)' : 'rgba(50,94,38,0.15)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(wx, wy, r, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // Folhinhas finas e densas (textura de grama, sem blocos/confete).
  const bladeColors = ['#6cb051', '#4f8c3d', '#7cbc5c', '#477f36', '#8ac768', '#5da047'];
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
  tex.anisotropy = Math.min(8, anisotropy || 1);
  return tex;
}

/** Grade de tiles do campo, UVs apontando p/ o atlas autotile 3x3. */
function makeFieldGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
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
      indices.push(v, v + 2, v + 1, v, v + 3, v + 2);
      v += 4;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

export interface NatureGround {
  root: THREE.Group;
  dispose: () => void;
}

/**
 * Campo plano até o horizonte: grade autotile 3x3 de grama sobre um disco
 * distante na cor do horizonte (some no fog). Céu fica por conta do
 * background/fog da cena.
 */
export function createNatureGround(anisotropy: number): NatureGround {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const atlas = makeGrassAutotileAtlas(anisotropy);
  const fieldGeo = makeFieldGeometry();
  const fieldMat = new THREE.MeshStandardMaterial({
    map: atlas,
    roughness: 1,
    metalness: 0,
  });
  const field = new THREE.Mesh(fieldGeo, fieldMat);
  field.receiveShadow = true;
  root.add(field);
  disposables.push(atlas, fieldGeo, fieldMat);

  const farGeo = new THREE.CircleGeometry(640, 48);
  farGeo.rotateX(-Math.PI / 2);
  const farMat = new THREE.MeshBasicMaterial({ color: 0x9fd3a8 });
  const far = new THREE.Mesh(farGeo, farMat);
  far.position.y = -0.08;
  root.add(far);
  disposables.push(farGeo, farMat);

  return {
    root,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

/** Céu/horizonte do campo: azul claro que casa com o fog. */
export const NATURE_SKY_HEX = 0xaadcf2;
export const NATURE_FOG_HEX = 0xc4e6f2;
