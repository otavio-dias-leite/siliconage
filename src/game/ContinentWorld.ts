import * as THREE from 'three';
import {
  CatalogSpriteTexture,
  decorationAsset,
  establishmentAsset,
  makeGroundTexture,
  propAsset,
  structureAsset,
  vehicleAsset,
} from './CatalogSprites';
import {
  BeaconColorTransition,
  beaconPulse,
  beaconSpark,
} from './Beacon';
import { angleForDirection8, direction8FromAngle } from './Direction8';
import {
  BEACON_PALETTE,
  INTERIOR_LIST,
  OVERWORLD_STRUCTURES,
  PLAZA_BEACON,
  REGIONS,
  SEA_LEVEL,
  WORLD_CIRCLE_OBSTACLES,
  WORLD_HALF_SIZE,
  baseTerrainHeightAt,
} from './WorldRegions';
import { WORLD_ZONES } from './WorldZones';
import type { BeaconColorId, LocationId } from './types';
import type { WorldTexturePack } from './WorldTextures';

export interface ContinentWorld {
  root: THREE.Group;
  setBeaconColor: (color: BeaconColorId) => void;
  update: (elapsed: number, dt: number, camera: THREE.Camera, location: LocationId, topDown?: boolean, skyTint?: THREE.Color) => void;
  dispose: () => void;
}

function makePortalMatTexture(label: string, accentHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 128);

  // Glowing 2D doorway welcome mat / rune circle
  const grad = ctx.createRadialGradient(128, 64, 8, 128, 64, 114);
  grad.addColorStop(0, `${accentHex}cc`);
  grad.addColorStop(0.65, `${accentHex}44`);
  grad.addColorStop(1, `${accentHex}00`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(128, 64, 118, 52, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(128, 64, 98, 40, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.font = '800 22px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = '#121016';
  ctx.lineWidth = 6;
  ctx.strokeText(label, 128, 64);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, 128, 64);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * FAROL SILÍCICO — arte padronizada chibi dark fantasy (preto/vermelho,
 * contorno de tinta), desenhada em canvas no mesmo padrão do catálogo.
 * As partes que mudam de cor são desenhadas em branco/cinza e tingidas
 * pelo material com a cor interpolada (BeaconColorTransition): trocar
 * de cor nunca redesenha textura nem vaza geometria.
 */
const BEACON_INK = '#16141d';

function beaconCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  return [c, ctx];
}

function beaconTexture(c: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Pedestal de pedra/metal com placa "FAROL SILÍCICO" (cor fixa). */
function makeBeaconBaseTexture(): THREE.CanvasTexture {
  const [c, ctx] = beaconCanvas(448, 448);
  const cx = 224;
  ctx.strokeStyle = BEACON_INK;
  ctx.lineWidth = 8;

  // Degraus de pedra (3 lances, do chão ao pilar)
  const steps: Array<[number, number, number, string]> = [
    [372, 76, 330, '#3a3648'],
    [330, 66, 272, '#4a465c'],
    [292, 58, 218, '#5b5670'],
  ];
  for (const [y, h, w, fill] of steps) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, y + h);
    ctx.lineTo(cx - w / 2 + 22, y);
    ctx.lineTo(cx + w / 2 - 22, y);
    ctx.lineTo(cx + w / 2, y + h);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // filete vermelho da identidade + rebites de metal
    ctx.fillStyle = '#c42333';
    ctx.fillRect(cx - w / 2 + 26, y + 8, w - 52, 6);
    ctx.fillStyle = '#221f2c';
    for (const dx of [-w / 2 + 44, w / 2 - 44]) {
      ctx.beginPath();
      ctx.arc(cx + dx, y + h - 16, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Pilar central afunilado com contrafortes laterais
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#423e54';
    ctx.beginPath();
    ctx.moveTo(cx + side * 118, 300);
    ctx.lineTo(cx + side * 84, 196);
    ctx.lineTo(cx + side * 58, 196);
    ctx.lineTo(cx + side * 66, 300);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // gema vermelha no topo do contraforte
    ctx.fillStyle = '#e0344a';
    ctx.beginPath();
    ctx.moveTo(cx + side * 71, 168);
    ctx.lineTo(cx + side * 84, 190);
    ctx.lineTo(cx + side * 71, 206);
    ctx.lineTo(cx + side * 58, 190);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  const pillar = ctx.createLinearGradient(cx - 72, 0, cx + 72, 0);
  pillar.addColorStop(0, '#353145');
  pillar.addColorStop(0.5, '#57516e');
  pillar.addColorStop(1, '#2e2a3e');
  ctx.fillStyle = pillar;
  ctx.beginPath();
  ctx.moveTo(cx - 76, 302);
  ctx.lineTo(cx + 76, 302);
  ctx.lineTo(cx + 54, 138);
  ctx.lineTo(cx - 54, 138);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Soquete metálico onde o cristal flutua (garras)
  ctx.fillStyle = '#26222f';
  ctx.beginPath();
  ctx.moveTo(cx - 62, 142);
  ctx.lineTo(cx + 62, 142);
  ctx.lineTo(cx + 40, 108);
  ctx.lineTo(cx - 40, 108);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#c42333';
  ctx.fillRect(cx - 52, 128, 104, 7);
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#332f42';
    ctx.beginPath();
    ctx.moveTo(cx + side * 58, 112);
    ctx.lineTo(cx + side * 30, 58);
    ctx.lineTo(cx + side * 18, 112);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Rachaduras e desgaste da pedra
  ctx.strokeStyle = 'rgba(16,14,22,0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 118, 392);
  ctx.lineTo(cx - 96, 416);
  ctx.lineTo(cx - 104, 436);
  ctx.moveTo(cx + 128, 352);
  ctx.lineTo(cx + 108, 374);
  ctx.stroke();

  // Placa de metal com o nome do farol
  ctx.fillStyle = '#1c1926';
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(cx - 104, 214, 208, 62, 10);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fef3c7';
  ctx.font = '800 27px "JetBrains Mono", monospace';
  ctx.fillText('FAROL', cx, 234);
  ctx.fillStyle = '#fca5a5';
  ctx.font = '800 21px "JetBrains Mono", monospace';
  ctx.fillText('SILÍCICO', cx, 260);

  return beaconTexture(c);
}

/** Circuitos/runas do pedestal em branco (tingidos pela cor do farol). */
function makeBeaconBaseGlowTexture(): THREE.CanvasTexture {
  const [c, ctx] = beaconCanvas(448, 448);
  const cx = 224;
  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = '#ffffff';
  ctx.lineWidth = 5;
  // Traço central do soquete até a placa, com ramificações em ângulo reto
  ctx.beginPath();
  ctx.moveTo(cx, 112);
  ctx.lineTo(cx, 208);
  ctx.moveTo(cx, 150);
  ctx.lineTo(cx - 42, 150);
  ctx.lineTo(cx - 42, 186);
  ctx.moveTo(cx, 168);
  ctx.lineTo(cx + 42, 168);
  ctx.lineTo(cx + 42, 196);
  ctx.moveTo(cx, 286);
  ctx.lineTo(cx, 330);
  ctx.lineTo(cx - 64, 330);
  ctx.moveTo(cx, 312);
  ctx.lineTo(cx + 64, 312);
  ctx.stroke();
  for (const [x, y, r] of [
    [cx, 150, 7], [cx - 42, 192, 6], [cx + 42, 202, 6],
    [cx - 70, 330, 6], [cx + 70, 312, 6], [cx, 286, 6],
  ] as const) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Losango rúnico acima da placa
  ctx.beginPath();
  ctx.moveTo(cx, 176);
  ctx.lineTo(cx + 16, 194);
  ctx.lineTo(cx, 212);
  ctx.lineTo(cx - 16, 194);
  ctx.closePath();
  ctx.stroke();
  return beaconTexture(c);
}

/**
 * Cristal de silício facetado em branco/cinza (tingido pela cor atual):
 * facetas, núcleo brilhante, circuitos internos e lascas laterais.
 */
function makeBeaconCrystalTexture(): THREE.CanvasTexture {
  const [c, ctx] = beaconCanvas(320, 420);
  const cx = 160;
  ctx.strokeStyle = BEACON_INK;
  ctx.lineWidth = 8;

  // Lascas laterais menores, atrás do cristal principal
  const shard = (x: number, y: number, w: number, h: number, shade: string) => {
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.moveTo(x, y - h / 2);
    ctx.lineTo(x + w / 2, y);
    ctx.lineTo(x, y + h / 2);
    ctx.lineTo(x - w / 2, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  };
  shard(52, 300, 74, 190, '#9aa0b4');
  shard(268, 292, 82, 210, '#878da3');

  // Corpo principal: hexágono alongado facetado
  const top: [number, number] = [cx, 16];
  const ur: [number, number] = [242, 148];
  const lr: [number, number] = [208, 302];
  const bot: [number, number] = [cx, 404];
  const ll: [number, number] = [112, 302];
  const ul: [number, number] = [78, 148];
  const facet = (pts: Array<[number, number]>, fill: string) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (const [x, y] of pts.slice(1)) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fill();
  };
  facet([top, ur, lr, bot, ll, ul], '#d7dbe8');
  facet([top, ur, [cx, 210]], '#f4f6fc'); // faceta superior direita (luz)
  facet([top, [cx, 210], ul], '#c3c9da'); // faceta superior esquerda
  facet([[cx, 210], ur, lr], '#aeb5c9');
  facet([[cx, 210], ll, ul], '#98a0b6');
  facet([[cx, 210], lr, bot], '#c9cfdf');
  facet([[cx, 210], bot, ll], '#878fa8');
  // Contorno + arestas das facetas
  ctx.beginPath();
  ctx.moveTo(...top);
  ctx.lineTo(...ur);
  ctx.lineTo(...lr);
  ctx.lineTo(...bot);
  ctx.lineTo(...ll);
  ctx.lineTo(...ul);
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(22,20,29,0.45)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(...top);
  ctx.lineTo(cx, 210);
  ctx.lineTo(...bot);
  ctx.moveTo(...ul);
  ctx.lineTo(cx, 210);
  ctx.lineTo(...ur);
  ctx.moveTo(...ll);
  ctx.lineTo(cx, 210);
  ctx.lineTo(...lr);
  ctx.stroke();

  // Circuitos internos brilhando (branco puro = cor cheia ao tingir)
  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(cx, 74);
  ctx.lineTo(cx, 330);
  ctx.moveTo(cx, 140);
  ctx.lineTo(cx - 44, 184);
  ctx.lineTo(cx - 44, 232);
  ctx.moveTo(cx, 196);
  ctx.lineTo(cx + 46, 240);
  ctx.lineTo(cx + 46, 282);
  ctx.stroke();
  for (const [x, y] of [[cx, 140], [cx - 44, 238], [cx + 46, 288], [cx, 336]] as const) {
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  // Núcleo
  const core = ctx.createRadialGradient(cx, 210, 4, cx, 210, 52);
  core.addColorStop(0, 'rgba(255,255,255,0.95)');
  core.addColorStop(0.55, 'rgba(255,255,255,0.45)');
  core.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(cx, 210, 52, 0, Math.PI * 2);
  ctx.fill();
  // Brilho especular na faceta superior
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.moveTo(cx + 8, 52);
  ctx.lineTo(cx + 44, 128);
  ctx.lineTo(cx + 14, 150);
  ctx.closePath();
  ctx.fill();

  return beaconTexture(c);
}

/** Halo radial suave atrás do cristal (tingido, aditivo). */
function makeBeaconGlowTexture(): THREE.CanvasTexture {
  const [c, ctx] = beaconCanvas(256, 256);
  const grad = ctx.createRadialGradient(128, 128, 6, 128, 128, 126);
  grad.addColorStop(0, 'rgba(255,255,255,0.9)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.42)');
  grad.addColorStop(0.72, 'rgba(255,255,255,0.13)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  return beaconTexture(c);
}

/** Anel de runas/circuitos do chão da praça (tingido, gira devagar). */
function makeBeaconRingTexture(): THREE.CanvasTexture {
  const [c, ctx] = beaconCanvas(512, 512);
  const cx = 256;
  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = '#ffffff';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.arc(cx, cx, 226, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cx, 176, 0, Math.PI * 2);
  ctx.stroke();
  // Arcos de circuito entre os anéis
  ctx.lineWidth = 7;
  for (let i = 0; i < 6; i++) {
    const a0 = (i / 6) * Math.PI * 2 + 0.22;
    ctx.beginPath();
    ctx.arc(cx, cx, 201, a0, a0 + 0.62);
    ctx.stroke();
  }
  // Marcas rúnicas + nós em losango
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const inner = i % 3 === 0 ? 188 : 204;
    ctx.lineWidth = i % 3 === 0 ? 7 : 4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cx + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a) * 218, cx + Math.sin(a) * 218);
    ctx.stroke();
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const x = cx + Math.cos(a) * 201;
    const y = cx + Math.sin(a) * 201;
    ctx.beginPath();
    ctx.moveTo(x, y - 15);
    ctx.lineTo(x + 11, y);
    ctx.lineTo(x, y + 15);
    ctx.lineTo(x - 11, y);
    ctx.closePath();
    ctx.fill();
  }
  return beaconTexture(c);
}

/** Feixe de luz vertical sutil (tingido, aditivo). */
function makeBeaconBeamTexture(): THREE.CanvasTexture {
  const [c, ctx] = beaconCanvas(128, 256);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.32)');
  grad.addColorStop(0.82, 'rgba(255,255,255,0.78)');
  grad.addColorStop(1, 'rgba(255,255,255,0.3)');
  ctx.fillStyle = grad;
  // Bordas horizontais suaves p/ o cilindro não ter costura dura
  ctx.fillRect(0, 0, 128, 256);
  const side = ctx.createLinearGradient(0, 0, 128, 0);
  side.addColorStop(0, 'rgba(0,0,0,1)');
  side.addColorStop(0.25, 'rgba(0,0,0,0)');
  side.addColorStop(0.75, 'rgba(0,0,0,0)');
  side.addColorStop(1, 'rgba(0,0,0,1)');
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = side;
  ctx.fillRect(0, 0, 128, 256);
  return beaconTexture(c);
}

/** Faísca em losango com cruz de brilho (tingida, aditiva). */
function makeBeaconSparkTexture(): THREE.CanvasTexture {
  const [c, ctx] = beaconCanvas(64, 64);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(32, 4);
  ctx.lineTo(40, 24);
  ctx.lineTo(60, 32);
  ctx.lineTo(40, 40);
  ctx.lineTo(32, 60);
  ctx.lineTo(24, 40);
  ctx.lineTo(4, 32);
  ctx.lineTo(24, 24);
  ctx.closePath();
  ctx.fill();
  return beaconTexture(c);
}

function makeInteriorFloorTexture(baseHex: number, isWood: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const col = new THREE.Color(baseHex);
  const r = Math.round(col.r * 255);
  const g = Math.round(col.g * 255);
  const b = Math.round(col.b * 255);

  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fillRect(0, 0, 512, 512);

  if (isWood) {
    // Cozy warm 2D illustrated wood planks
    for (let y = 0; y < 512; y += 64) {
      const shade = (y % 128 === 0 ? 10 : -8);
      ctx.fillStyle = `rgb(${Math.min(255, Math.max(0, r + shade))},${Math.min(255, Math.max(0, g + shade))},${Math.min(255, Math.max(0, b + shade))})`;
      ctx.fillRect(0, y, 512, 60);
      ctx.fillStyle = 'rgba(18, 12, 10, 0.35)';
      ctx.fillRect(0, y + 60, 512, 4);
      const seam = ((y * 3) % 384) + 64;
      ctx.fillRect(seam, y, 4, 60);
    }
  } else {
    // Cozy stone flagstone tiles for Blacksmith & Alchemist
    for (let y = 0; y < 512; y += 64) {
      for (let x = 0; x < 512; x += 64) {
        const offset = (y / 64) % 2 === 0 ? 0 : 32;
        const shade = ((x + y) % 128 === 0 ? 12 : -8);
        ctx.fillStyle = `rgb(${Math.min(255, Math.max(0, r + shade))},${Math.min(255, Math.max(0, g + shade))},${Math.min(255, Math.max(0, b + shade))})`;
        ctx.fillRect((x + offset) % 512 + 2, y + 2, 60, 60);
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  // Floors are seen at grazing angles; three.js clamps this to the GPU maximum.
  tex.anisotropy = 8;
  return tex;
}

function makeInteriorBackdropTexture(
  title: string,
  subtitle: string,
  wallHex: number,
  isVehicle: boolean,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const col = new THREE.Color(wallHex);
  const bg = `#${col.getHexString()}`;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 512);

  // Hand-drawn 2D timber beams & warm arch windows on back wall
  ctx.strokeStyle = '#141016';
  ctx.lineWidth = 8;
  for (let x = 64; x < 1024; x += 220) {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(x, 0, 32, 512);
    ctx.strokeRect(x, 0, 32, 512);
  }

  // Painted windows showing sky/night lanterns
  const winCount = isVehicle ? 4 : 3;
  for (let i = 0; i < winCount; i++) {
    const wx = isVehicle ? 110 + i * 230 : 150 + i * 290;
    const wy = 110;
    const ww = 140;
    const wh = 165;
    const wGrad = ctx.createLinearGradient(wx, wy, wx, wy + wh);
    wGrad.addColorStop(0, isVehicle ? '#38bdf8' : '#fbbf24');
    wGrad.addColorStop(1, isVehicle ? '#1e3a5f' : '#b45309');
    ctx.fillStyle = wGrad;
    ctx.beginPath();
    ctx.roundRect(wx, wy, ww, wh, [60, 60, 8, 8]);
    ctx.fill();
    ctx.strokeStyle = '#161218';
    ctx.lineWidth = 8;
    ctx.stroke();

    // Window crossbars
    ctx.beginPath();
    ctx.moveTo(wx + ww / 2, wy);
    ctx.lineTo(wx + ww / 2, wy + wh);
    ctx.moveTo(wx, wy + wh * 0.52);
    ctx.lineTo(wx + ww, wy + wh * 0.52);
    ctx.stroke();
  }

  // Wooden wainscoting trim along bottom
  ctx.fillStyle = 'rgba(18, 12, 10, 0.45)';
  ctx.fillRect(0, 368, 1024, 144);
  ctx.strokeStyle = '#141016';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(0, 368);
  ctx.lineTo(1024, 368);
  ctx.stroke();

  // Crisp hanging 2D wooden plaque with room title
  ctx.fillStyle = '#241a18';
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(242, 24, 540, 66, 12);
  ctx.fill();
  ctx.stroke();

  ctx.font = '800 24px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fef3c7';
  ctx.fillText(title, 512, 48);
  ctx.font = '600 13px "JetBrains Mono", monospace';
  ctx.fillStyle = '#d6d3d1';
  ctx.fillText(subtitle, 512, 72);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds the Silicon Age 2.5D World following the user's strict artistic rule:
 *   - ONLY THE GROUND IS 3D (terrain mesh, 4 biome ground patches, 360° Infinite Ocean plane,
 *     and 3D interior pocket floor planes + sky dome).
 *   - EVERYTHING ELSE IS HAND-DRAWN 2D SPRITES: Buildings, Vehicles, Oak Trees, Volcanic Spires,
 *     Palm Trees, Plaza Silicon Beacon, Tavern Bar Counter, Doorway Mats, Grass Tufts!
 */
export function buildContinentWorld(textures: WorldTexturePack): ContinentWorld {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  let disposed = false;

  const track = <T extends { dispose: () => void }>(obj: T): T => {
    disposables.push(obj);
    return obj;
  };

  // =========================================================================
  // 1. 3D GROUND ONLY: Sky Dome + 3D Island Continent Terrain + 4 Biome Patches + 360° Infinite Ocean
  // =========================================================================
  const skyGeo = track(new THREE.SphereGeometry(560, 24, 14));
  const skyMat = track(
    new THREE.MeshBasicMaterial({
      map: textures.skyGradient,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    }),
  );
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  root.add(skyMesh);

  const terrainSize = WORLD_HALF_SIZE * 2;
  const terrainGeo = track(new THREE.PlaneGeometry(terrainSize, terrainSize, 104, 104));
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    posAttr.setY(i, baseTerrainHeightAt(x, z));
  }
  terrainGeo.computeVertexNormals();

  const terrainMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.meadowAlbedo,
      bumpMap: textures.meadowBump,
      bumpScale: 0.14,
      roughness: 0.9,
      metalness: 0.0,
    }),
  );
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  root.add(terrainMesh);

  // Subtle paved 2D-painted stone plaza circle right in the center of Pradaria Village
  const plazaGeo = track(new THREE.CircleGeometry(19.5, 42));
  plazaGeo.rotateX(-Math.PI / 2);
  const plazaFloorTex = track(makeGroundTexture('ground.praca', 5, '#9a8f7d'));
  const plazaMat = track(
    new THREE.MeshStandardMaterial({
      map: plazaFloorTex,
      roughness: 0.92,
      transparent: true,
      opacity: 0.88,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  const plazaMesh = new THREE.Mesh(plazaGeo, plazaMat);
  plazaMesh.position.set(0, baseTerrainHeightAt(0, 0) + 0.04, 1.0);
  plazaMesh.receiveShadow = true;
  root.add(plazaMesh);

  // 3 Biome Ground Patches (Magma, Mountains, Beach)
  const addBiomePatch = (
    cx: number,
    cz: number,
    radius: number,
    tex: THREE.CanvasTexture,
    emissiveHex = 0x000000,
    emissiveInt = 0,
  ) => {
    const g = track(new THREE.CircleGeometry(radius, 48));
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const wx = p.getX(i) + cx;
      const wz = p.getZ(i) + cz;
      p.setY(i, baseTerrainHeightAt(wx, wz) + 0.05);
    }
    g.computeVertexNormals();
    const m = track(
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.88,
        emissive: emissiveHex,
        emissiveIntensity: emissiveInt,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    );
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(cx, 0, cz);
    mesh.receiveShadow = true;
    root.add(mesh);
  };

  // Mundo dividido: chão por tipo conforme WorldZones (pedra no campo
  // vulcânico, magma só na caldeira, planalto no topo, areia na praia).
  const pedraTex = track(makeGroundTexture('ground.pedra', 14, '#4a2c26'));
  addBiomePatch(REGIONS.magma.centerX, REGIONS.magma.centerZ, 68, pedraTex, 0x380b04, 0.18);
  addBiomePatch(REGIONS.mountains.centerX, REGIONS.mountains.centerZ, 72, textures.mountainAlbedo);
  addBiomePatch(REGIONS.beach.centerX, REGIONS.beach.centerZ, 66, textures.beachAlbedo);
  const caldeira = WORLD_ZONES.find((z) => z.id === 'caldeira-magma')!;
  addBiomePatch(caldeira.centerX, caldeira.centerZ, caldeira.radius!, textures.magmaAlbedo, 0x7c1d04, 0.55);
  const planalto = WORLD_ZONES.find((z) => z.id === 'planalto-vento')!;
  const planaltoTex = track(makeGroundTexture('ground.planalto', 10, '#8fa3ad'));
  addBiomePatch(planalto.centerX, planalto.centerZ, planalto.radius!, planaltoTex);

  // Caminhos de terra + pontes (retângulos das zonas).
  const terraTex = track(makeGroundTexture('ground.terra', 6, '#8a6a4a'));
  const ponteTex = track(makeGroundTexture('ground.ponte', 4, '#7a5a38'));
  for (const zone of WORLD_ZONES) {
    if (!zone.rect) continue;
    const w = zone.rect.maxX - zone.rect.minX;
    const d = zone.rect.maxZ - zone.rect.minZ;
    const isBridge = zone.groundId === 'ground.ponte';
    const g = track(new THREE.PlaneGeometry(w, d, 1, 8));
    g.rotateX(-Math.PI / 2);
    const cx = (zone.rect.minX + zone.rect.maxX) / 2;
    const cz = (zone.rect.minZ + zone.rect.maxZ) / 2;
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const wx = p.getX(i) + cx;
      const wz = p.getZ(i) + cz;
      p.setY(i, Math.max(baseTerrainHeightAt(wx, wz), SEA_LEVEL) + (isBridge ? 0.55 : 0.06));
    }
    g.computeVertexNormals();
    const m = track(
      new THREE.MeshStandardMaterial({
        map: isBridge ? ponteTex : terraTex,
        roughness: 0.9,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    );
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(cx, 0, cz);
    mesh.receiveShadow = true;
    root.add(mesh);
  }

  // 360° Seamless Infinite Ocean Plane (tile size = 16 world units matching SEA_TREADMILL_STEP!)
  const seaSize = 1024;
  const seaGeo = track(new THREE.PlaneGeometry(seaSize, seaSize, 1, 1));
  seaGeo.rotateX(-Math.PI / 2);
  const oceanWaterTex = track(
    makeGroundTexture('ground.agua', seaSize / 16, '#1d9ece'),
  );
  const seaMat = track(
    new THREE.MeshStandardMaterial({
      map: oceanWaterTex,
      roughness: 0.26,
      metalness: 0.08,
      transparent: true,
      opacity: 0.94,
    }),
  );
  const seaMesh = new THREE.Mesh(seaGeo, seaMat);
  seaMesh.position.set(0, SEA_LEVEL, 0);
  root.add(seaMesh);

  // =========================================================================
  // 2+3. ESTABELECIMENTOS E VEÍCULOS DO CATÁLOGO (8 lados + 8 superiores)
  // =========================================================================
  // Arte nova do manifesto (establishment.*/vehicle.*); os sheets JPG
  // legados de buildings/vehicles/props saíram do caminho de render.
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    }),
  );
  const portalMats: THREE.Mesh[] = [];
  const doorMatGeo = track(new THREE.PlaneGeometry(3.4, 1.8));
  doorMatGeo.rotateX(-Math.PI / 2);

  interface StructureView {
    mesh: THREE.Mesh;
    slot: CatalogSpriteTexture;
    entry: ReturnType<typeof structureAsset>;
    x: number;
    z: number;
    y: number;
    w: number;
    h: number;
  }
  const structureViews: StructureView[] = [];

  for (const st of OVERWORLD_STRUCTURES) {
    const entry = structureAsset(st.id, st.isVehicle);
    const slot = new CatalogSpriteTexture(512);
    track(slot);
    slot.setView(entry, 'S', false);
    const y = baseTerrainHeightAt(st.x, st.z);
    const geo = track(new THREE.PlaneGeometry(st.spriteW, st.spriteH));
    geo.translate(0, st.spriteH * 0.48, 0);
    const mat = track(
      new THREE.MeshBasicMaterial({
        map: slot.texture,
        transparent: true,
        alphaTest: 0.12,
        side: THREE.DoubleSide,
      }),
    );
    const facade = new THREE.Mesh(geo, mat);
    facade.rotation.order = 'YXZ';
    facade.position.set(st.x, y, st.z);
    facade.renderOrder = 2;
    root.add(facade);
    structureViews.push({
      mesh: facade, slot, entry, x: st.x, z: st.z, y, w: st.spriteW, h: st.spriteH,
    });

    const shGeo = track(new THREE.CircleGeometry(st.spriteW * 0.45, 22));
    shGeo.rotateX(-Math.PI / 2);
    const sh = new THREE.Mesh(shGeo, shadowMat);
    sh.scale.set(1, 1, 0.36);
    sh.position.set(st.x, y + 0.04, st.z + 0.25);
    root.add(sh);

    const portalTex = track(
      makePortalMatTexture(st.isVehicle ? '[E] EMBARCAR' : '[E] ENTRAR', st.isVehicle ? '#38bdf8' : '#fbbf24'),
    );
    const pMat = track(
      new THREE.MeshBasicMaterial({ map: portalTex, transparent: true, depthWrite: false }),
    );
    const pMesh = new THREE.Mesh(doorMatGeo, pMat);
    pMesh.position.set(st.doorX, baseTerrainHeightAt(st.doorX, st.doorZ) + 0.08, st.doorZ);
    pMesh.renderOrder = 1;
    root.add(pMesh);
    portalMats.push(pMesh);
  }

  // =========================================================================
  // 4. FAROL SILÍCICO DA PRAÇA — cristal flutuante + pedestal + anel de runas
  // =========================================================================
  // Estado sincronizado continua sendo beaconColor (Engine//api/db);
  // aqui só a apresentação: cor interpolada, pulso, flutuação, faíscas,
  // feixe e luz — tudo criado uma vez e tingido, sem vazar textura.
  const beaconY = baseTerrainHeightAt(PLAZA_BEACON.x, PLAZA_BEACON.z);
  const beaconGroup = new THREE.Group();
  beaconGroup.position.set(PLAZA_BEACON.x, beaconY, PLAZA_BEACON.z);
  root.add(beaconGroup);
  const beaconBillboard = new THREE.Group();
  beaconBillboard.rotation.order = 'YXZ';
  beaconGroup.add(beaconBillboard);

  const beaconTransition = new BeaconColorTransition('cyan');
  const beaconAccent = new THREE.Color(BEACON_PALETTE.cyan.hex);
  const beaconWhite = new THREE.Color(0xffffff);
  // Materiais tingidos pela cor interpolada do farol.
  const beaconTintMats: THREE.MeshBasicMaterial[] = [];
  const tintMat = (mat: THREE.MeshBasicMaterial) => {
    beaconTintMats.push(mat);
    return track(mat);
  };

  // Sombra de contato sob o pedestal
  const beaconShadowGeo = track(new THREE.CircleGeometry(2.0, 24));
  beaconShadowGeo.rotateX(-Math.PI / 2);
  const beaconShadow = new THREE.Mesh(beaconShadowGeo, shadowMat);
  beaconShadow.scale.set(1, 1, 0.48);
  beaconShadow.position.y = 0.05;
  beaconGroup.add(beaconShadow);

  // Anel de runas/circuitos girando no chão da praça
  const beaconRingGeo = track(new THREE.PlaneGeometry(6.4, 6.4));
  beaconRingGeo.rotateX(-Math.PI / 2);
  const beaconRingMat = tintMat(
    new THREE.MeshBasicMaterial({
      map: track(makeBeaconRingTexture()),
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    }),
  );
  const beaconRing = new THREE.Mesh(beaconRingGeo, beaconRingMat);
  beaconRing.position.y = 0.09;
  beaconRing.renderOrder = 1;
  beaconGroup.add(beaconRing);

  // Pedestal (placa "FAROL SILÍCICO") + circuitos tingidos por cima
  const beaconBaseGeo = track(new THREE.PlaneGeometry(3.7, 3.7));
  beaconBaseGeo.translate(0, 1.85, 0);
  const beaconBaseMat = track(
    new THREE.MeshBasicMaterial({
      map: track(makeBeaconBaseTexture()),
      transparent: true,
      alphaTest: 0.06,
      side: THREE.DoubleSide,
    }),
  );
  const beaconBase = new THREE.Mesh(beaconBaseGeo, beaconBaseMat);
  beaconBase.renderOrder = 2;
  beaconBillboard.add(beaconBase);

  const beaconBaseGlowMat = tintMat(
    new THREE.MeshBasicMaterial({
      map: track(makeBeaconBaseGlowTexture()),
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const beaconBaseGlow = new THREE.Mesh(beaconBaseGeo, beaconBaseGlowMat);
  beaconBaseGlow.position.z = 0.02;
  beaconBaseGlow.renderOrder = 3;
  beaconBillboard.add(beaconBaseGlow);

  // Halo de brilho atrás do cristal
  const beaconGlowGeo = track(new THREE.PlaneGeometry(4.8, 4.8));
  const beaconGlowMat = tintMat(
    new THREE.MeshBasicMaterial({
      map: track(makeBeaconGlowTexture()),
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  );
  const beaconGlow = new THREE.Mesh(beaconGlowGeo, beaconGlowMat);
  beaconGlow.position.set(0, 3.62, -0.06);
  beaconGlow.renderOrder = 2;
  beaconBillboard.add(beaconGlow);

  // Cristal facetado flutuante (tingido)
  const beaconCrystalGeo = track(new THREE.PlaneGeometry(1.95, 2.56));
  const beaconCrystalMat = tintMat(
    new THREE.MeshBasicMaterial({
      map: track(makeBeaconCrystalTexture()),
      transparent: true,
      alphaTest: 0.05,
      side: THREE.DoubleSide,
    }),
  );
  const beaconCrystal = new THREE.Mesh(beaconCrystalGeo, beaconCrystalMat);
  beaconCrystal.position.set(0, 3.62, 0);
  beaconCrystal.renderOrder = 4;
  beaconBillboard.add(beaconCrystal);

  // Lascas do catálogo (prop.cristal*) orbitando o cristal principal
  const beaconShardIds = ['prop.cristal', 'prop.cristal-rosa', 'prop.cristal-roxo'];
  const beaconShards = beaconShardIds.map((id, i) => {
    const slot = new CatalogSpriteTexture(256);
    track(slot);
    const entry = decorationAsset(id, i);
    slot.setView(entry, 'S', false);
    const geo = track(new THREE.PlaneGeometry(0.85, 0.85));
    const mat = track(
      new THREE.MeshBasicMaterial({
        map: slot.texture,
        transparent: true,
        alphaTest: 0.1,
        side: THREE.DoubleSide,
      }),
    );
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 4;
    beaconBillboard.add(mesh);
    return { mesh, mat, slot, entry };
  });

  // Feixe de luz sutil subindo do cristal
  const beaconBeamGeo = track(
    new THREE.CylinderGeometry(0.3, 0.85, 9.5, 20, 1, true),
  );
  const beaconBeamMat = tintMat(
    new THREE.MeshBasicMaterial({
      map: track(makeBeaconBeamTexture()),
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  );
  const beaconBeam = new THREE.Mesh(beaconBeamGeo, beaconBeamMat);
  beaconBeam.position.y = 3.62 + 4.4;
  beaconBeam.renderOrder = 3;
  beaconGroup.add(beaconBeam);

  // Faíscas subindo em espiral (instanced, cor+alpha via instanceColor)
  const BEACON_SPARKS = 26;
  const beaconSparkGeo = track(new THREE.PlaneGeometry(1, 1));
  const beaconSparkMat = track(
    new THREE.MeshBasicMaterial({
      map: track(makeBeaconSparkTexture()),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  );
  const beaconSparks = new THREE.InstancedMesh(
    beaconSparkGeo,
    beaconSparkMat,
    BEACON_SPARKS,
  );
  track(beaconSparks);
  beaconSparks.frustumCulled = false;
  beaconSparks.renderOrder = 5;
  beaconGroup.add(beaconSparks);
  const beaconSparkDummy = new THREE.Object3D();
  const beaconSparkColor = new THREE.Color();

  // Luz pontual na cor do farol banhando a praça
  const beaconLight = new THREE.PointLight(BEACON_PALETTE.cyan.num, 26, 16, 2);
  beaconLight.position.y = 3.62;
  beaconGroup.add(beaconLight);

  // =========================================================================
  // 5. PROPS/ÁRVORES/ESTABELECIMENTOS DECORATIVOS DO CATÁLOGO POR REGIÃO
  // =========================================================================
  interface PropView {
    mesh: THREE.Mesh;
    slot: CatalogSpriteTexture;
    entry: ReturnType<typeof propAsset>;
    x: number;
    z: number;
    y: number;
    w: number;
    h: number;
    scale: number;
  }
  const propViews: PropView[] = [];
  const propShadowGeo = track(new THREE.CircleGeometry(1.5, 16));
  propShadowGeo.rotateX(-Math.PI / 2);

  const OBSTACLE_SIZE: Record<string, [number, number]> = {
    oak_tree: [5.6, 6.2],
    spire: [5.2, 6.8],
    palm: [5.4, 6.4],
    decoration: [2.3, 2.3],
    establishment: [9.5, 7.6],
    vehicle: [8.2, 5.6],
  };

  WORLD_CIRCLE_OBSTACLES.forEach((obs, idx) => {
    // Árvores/pedras/props são DECORAÇÃO quebrável (DecorationSystem,
    // duração + grupo); aqui ficam só estabelecimentos/veículos.
    if (obs.kind !== 'establishment' && obs.kind !== 'vehicle') return;
    const entry =
      obs.kind === 'establishment'
        ? establishmentAsset(obs.assetId ?? 'establishment.casa', idx)
        : obs.kind === 'vehicle'
          ? vehicleAsset(obs.assetId ?? 'vehicle.barco', idx)
          : propAsset(obs.propHint ?? obs.kind, idx);
    const slot = new CatalogSpriteTexture(256);
    track(slot);
    slot.setView(entry, 'S', false);
    const [w, h] = OBSTACLE_SIZE[obs.kind] ?? [3, 3];
    const y = baseTerrainHeightAt(obs.x, obs.z);
    const geo = track(new THREE.PlaneGeometry(w, h));
    geo.translate(0, h * 0.48, 0);
    const mat = track(
      new THREE.MeshBasicMaterial({
        map: slot.texture,
        transparent: true,
        alphaTest: 0.14,
        side: THREE.DoubleSide,
      }),
    );
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.order = 'YXZ';
    mesh.position.set(obs.x, y, obs.z);
    const scale = obs.scale; // scale do manifesto é em tiles; tamanho de gameplay fica no obstáculo
    mesh.scale.setScalar(scale);
    mesh.renderOrder = 2;
    root.add(mesh);
    propViews.push({ mesh, slot, entry, x: obs.x, z: obs.z, y, w, h, scale });

    const sh = new THREE.Mesh(propShadowGeo, shadowMat);
    sh.position.set(obs.x, y + 0.04, obs.z);
    sh.scale.setScalar(obs.scale * (obs.kind === 'establishment' ? 2.4 : 1));
    root.add(sh);
  });

  // Swaying 2D Grass Tufts across the Meadow
  const tuftGeo = track(new THREE.PlaneGeometry(0.9, 0.9));
  tuftGeo.translate(0, 0.42, 0);
  const tuftMat = track(
    new THREE.MeshBasicMaterial({
      map: textures.tuftAlpha,
      alphaTest: 0.25,
      transparent: true,
      side: THREE.DoubleSide,
    }),
  );
  const tuftPositions: Array<{ x: number; y: number; z: number; s: number; rot: number }> = [];
  for (let i = 0; i < 160; i++) {
    const ang = (i * 2.39996) % (Math.PI * 2);
    const dist = 20 + Math.sqrt(i / 160) * 56;
    const x = Math.cos(ang) * dist;
    const z = Math.sin(ang) * dist;
    tuftPositions.push({
      x,
      y: baseTerrainHeightAt(x, z),
      z,
      s: 0.72 + (i % 5) * 0.14,
      rot: (i * 0.73) % Math.PI,
    });
  }
  const tuftInst = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftPositions.length);
  const dummy = new THREE.Object3D();
  tuftPositions.forEach((p, idx) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, p.rot, 0);
    dummy.scale.setScalar(p.s);
    dummy.updateMatrix();
    tuftInst.setMatrixAt(idx, dummy.matrix);
  });
  tuftInst.instanceMatrix.needsUpdate = true;
  root.add(tuftInst);

  // =========================================================================
  // 6. SEPARATE TELEPORTING INTERIOR POCKET ROOMS (3D Floor + 2D Painted Walls + 2D Bar Counter + Exit Mat!)
  // =========================================================================
  for (const room of INTERIOR_LIST) {
    const isWood = room.id !== 'blacksmith' && room.id !== 'alchemist';
    const floorTex = track(makeInteriorFloorTexture(room.floorHex, isWood));
    const floorGeo = track(new THREE.PlaneGeometry(room.halfW * 2, room.halfD * 2));
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = track(
      new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: 0.85,
      }),
    );
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.position.set(room.pocketX, 0, room.pocketZ);
    floorMesh.receiveShadow = true;
    root.add(floorMesh);

    // 2D Painted Back Wall Backdrop
    const backWallTex = track(
      makeInteriorBackdropTexture(room.name, room.subtitle, room.wallHex, room.isVehicle),
    );
    const backWallGeo = track(new THREE.PlaneGeometry(room.halfW * 2, 7.6));
    backWallGeo.translate(0, 3.8, 0);
    const backWallMat = track(
      new THREE.MeshBasicMaterial({
        map: backWallTex,
        side: THREE.DoubleSide,
      }),
    );
    const backWall = new THREE.Mesh(backWallGeo, backWallMat);
    backWall.position.set(room.pocketX, 0, room.pocketZ - room.halfD);
    root.add(backWall);

    // Cozy 2D Side Walls (flat painted planes)
    const sideWallGeo = track(new THREE.PlaneGeometry(room.halfD * 2, 7.6));
    sideWallGeo.translate(0, 3.8, 0);
    const sideWallMat = track(
      new THREE.MeshBasicMaterial({
        color: room.wallHex,
        side: THREE.DoubleSide,
      }),
    );
    const leftWall = new THREE.Mesh(sideWallGeo, sideWallMat);
    leftWall.rotation.y = Math.PI / 2;
    leftWall.position.set(room.pocketX - room.halfW, 0, room.pocketZ);
    root.add(leftWall);

    const rightWall = new THREE.Mesh(sideWallGeo, sideWallMat);
    rightWall.rotation.y = -Math.PI / 2;
    rightWall.position.set(room.pocketX + room.halfW, 0, room.pocketZ);
    root.add(rightWall);

    // Bancada de bar e demais mobiliários são decoração quebrável do
    // DecorationSystem (grupo taverna); o colisor da bancada segue em
    // WorldRegions.resolveCollisionsForLocation.

    // Glowing Exit Door Mat (`[E] SAIR` / `[E] DESEMBARCAR`) at south end of the room
    const exitTex = track(
      makePortalMatTexture(room.isVehicle ? '[E] DESEMBARCAR' : '[E] SAIR', '#34d399'),
    );
    const exitMat = track(
      new THREE.MeshBasicMaterial({
        map: exitTex,
        transparent: true,
        depthWrite: false,
      }),
    );
    const exitMesh = new THREE.Mesh(doorMatGeo, exitMat);
    exitMesh.position.set(room.exitDoorX, 0.04, room.exitDoorZ);
    exitMesh.renderOrder = 1;
    root.add(exitMesh);
    portalMats.push(exitMesh);
  }

  const camPos = new THREE.Vector3();

  return {
    root,
    setBeaconColor: (color) => {
      // Ativação local e cor remota passam pelo mesmo caminho: a cor
      // exibida interpola até o alvo no update (sem troca chapada).
      beaconTransition.setTarget(
        BEACON_PALETTE[color] ? color : 'cyan',
      );
    },
    update: (elapsed, dt, camera, location, topDown = false, skyTint) => {
      camera.getWorldPosition(camPos);
      skyMesh.visible = location === 'overworld';
      if (skyTint) skyMat.color.copy(skyTint);
      oceanWaterTex.offset.x = (oceanWaterTex.offset.x + dt * 0.032) % 1;
      oceanWaterTex.offset.y = (oceanWaterTex.offset.y + dt * 0.018) % 1;

      // --- Farol Silícico: cor interpolada + pulso/flutuação/faíscas ---
      beaconAccent.set(beaconTransition.advance(dt));
      for (const mat of beaconTintMats) mat.color.copy(beaconAccent);
      beaconLight.color.copy(beaconAccent);
      const bp = beaconPulse(elapsed);
      const beaconTopDown = topDown && location === 'overworld';
      const bYaw = Math.atan2(
        camPos.x - beaconGroup.position.x,
        camPos.z - beaconGroup.position.z,
      );
      if (beaconTopDown) {
        // Vista superior: conjunto deitado no chão, legível de cima.
        beaconBillboard.rotation.set(-Math.PI / 2, 0, 0);
        beaconBillboard.position.y = 0.1;
      } else {
        beaconBillboard.rotation.set(0, bYaw, 0);
        beaconBillboard.position.y = 0;
      }
      const floatY = beaconTopDown ? 0 : bp.floatY;
      beaconCrystal.position.y = 3.62 + floatY;
      beaconCrystal.scale.setScalar(bp.crystalScale);
      beaconGlow.position.y = 3.62 + floatY;
      beaconGlow.scale.setScalar(bp.glowScale);
      beaconGlowMat.opacity = bp.glowOpacity;
      beaconBeamMat.opacity = bp.beamOpacity;
      beaconBeam.visible = !beaconTopDown;
      beaconLight.intensity = bp.lightIntensity;
      beaconLight.position.y = 3.62 + floatY;
      beaconRing.rotation.y = bp.ringRotation;
      beaconRing.scale.set(bp.ringScale, 1, bp.ringScale);
      // Lascas do catálogo orbitando devagar, cada uma no seu ritmo
      beaconShards.forEach((shard, i) => {
        shard.slot.setView(shard.entry, 'S', beaconTopDown);
        const a = elapsed * 0.45 + (i / beaconShards.length) * Math.PI * 2;
        shard.mesh.position.set(
          Math.cos(a) * 1.45,
          3.15 + Math.sin(elapsed * 1.9 + i * 2.1) * 0.22 + floatY * 0.6,
          Math.sin(a) * 0.35,
        );
        shard.mesh.scale.setScalar(0.9 + Math.sin(elapsed * 2.3 + i * 1.7) * 0.1);
        shard.mat.color.lerpColors(beaconWhite, beaconAccent, 0.4);
      });
      // Faíscas em espiral (escondidas no top-down p/ não poluir)
      beaconSparks.visible = !beaconTopDown;
      if (beaconSparks.visible) {
        for (let i = 0; i < BEACON_SPARKS; i++) {
          const sp = beaconSpark(i, elapsed);
          beaconSparkDummy.position.set(
            Math.cos(sp.angle) * sp.radius,
            sp.height,
            Math.sin(sp.angle) * sp.radius,
          );
          beaconSparkDummy.quaternion.copy(camera.quaternion);
          beaconSparkDummy.scale.setScalar(sp.scale * 1.7);
          beaconSparkDummy.updateMatrix();
          beaconSparks.setMatrixAt(i, beaconSparkDummy.matrix);
          beaconSparkColor.copy(beaconAccent).multiplyScalar(sp.alpha);
          beaconSparks.setColorAt(i, beaconSparkColor);
        }
        beaconSparks.instanceMatrix.needsUpdate = true;
        if (beaconSparks.instanceColor) {
          beaconSparks.instanceColor.needsUpdate = true;
        }
      }

      // 8 lados: variante conforme o setor de onde a câmera olha;
      // 8 superiores: variante topDown deitada no chão.
      const applyView = (
        view: { mesh: THREE.Mesh; slot: CatalogSpriteTexture; entry: unknown; x: number; z: number; y: number; w: number; h: number },
        baseScale: number,
      ) => {
        const viewerAngle = Math.atan2(camPos.x - view.x, camPos.z - view.z);
        const dir = direction8FromAngle(viewerAngle);
        view.slot.setView(view.entry as never, dir, topDown);
        if (topDown) {
          const sy = (view.w / view.h) * baseScale;
          view.mesh.scale.set(baseScale, sy, baseScale);
          view.mesh.position.set(view.x, view.y + 0.07, view.z + 0.48 * view.h * sy);
          view.mesh.rotation.set(-Math.PI / 2, 0, 0);
        } else {
          view.mesh.scale.setScalar(baseScale);
          view.mesh.position.set(view.x, view.y, view.z);
          view.mesh.rotation.set(0, angleForDirection8(dir), 0);
        }
      };
      if (location === 'overworld') {
        for (const view of structureViews) applyView(view, 1);
        for (const view of propViews) applyView(view, view.scale);
      }
      tuftInst.visible = !topDown;

      // Subtle breathing pulse on doorway portal floor mats
      const matPulse = 0.96 + Math.sin(elapsed * 3.8) * 0.05;
      for (const pm of portalMats) {
        pm.scale.set(matPulse, 1, matPulse);
      }

      // Gentle breeze sway on 2D grass tufts
      if (location === 'overworld') {
        for (let i = 0; i < tuftPositions.length; i++) {
          const p = tuftPositions[i];
          const sway = Math.sin(elapsed * 2.1 + p.x * 0.35 + p.z * 0.25) * 0.14;
          dummy.position.set(p.x, p.y, p.z);
          dummy.rotation.set(sway, p.rot, sway * 0.5);
          dummy.scale.setScalar(p.s);
          dummy.updateMatrix();
          tuftInst.setMatrixAt(i, dummy.matrix);
        }
        tuftInst.instanceMatrix.needsUpdate = true;
      }
    },
    dispose: () => {
      disposed = true;
      for (const d of disposables) {
        d.dispose();
      }
    },
  };
}
