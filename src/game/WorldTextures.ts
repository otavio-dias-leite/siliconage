import * as THREE from 'three';
import { makeGroundTexture } from './CatalogSprites';

/**
 * Texturas do mundo dividido: chão por tipo direto do manifesto
 * (ground.grama/magma/pedra/areia) — os tilesets JPG legados de biomas e
 * pradaria saíram do caminho de render. Tufo/flor/sombra/céu são
 * procedurais em canvas (sem asset duplicado).
 */

export interface WorldTexturePack {
  meadowAlbedo: THREE.CanvasTexture;
  meadowBump: THREE.CanvasTexture;
  magmaAlbedo: THREE.CanvasTexture;
  mountainAlbedo: THREE.CanvasTexture;
  beachAlbedo: THREE.CanvasTexture;
  tuftAlpha: THREE.CanvasTexture;
  flowerAlbedo: THREE.CanvasTexture;
  rockAlbedo: THREE.CanvasTexture;
  rockBump: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  skyGradient: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(
  w: number,
  h: number,
): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return [canvas, canvas.getContext('2d')!];
}

function canvasTexture(
  canvas: HTMLCanvasElement,
  repeat?: [number, number],
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function noiseCanvas(base: string, speckA: string, speckB: string): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);
  let seed = 987654321;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let i = 0; i < 700; i++) {
    ctx.fillStyle = rand() > 0.5 ? speckA : speckB;
    ctx.fillRect(rand() * 256, rand() * 256, 2 + rand() * 7, 2 + rand() * 4);
  }
  return canvas;
}

function tuftCanvas(withFlowers: boolean): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(384, 384);
  ctx.clearRect(0, 0, 384, 384);
  ctx.lineCap = 'round';
  let seed = withFlowers ? 424242 : 13579;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let i = 0; i < 46; i++) {
    const x = 60 + rand() * 264;
    const h = 120 + rand() * 190;
    const lean = (rand() - 0.5) * 90;
    ctx.strokeStyle = rand() > 0.4 ? '#3f7d2c' : '#57a047';
    ctx.lineWidth = 7 + rand() * 6;
    ctx.beginPath();
    ctx.moveTo(x, 384);
    ctx.quadraticCurveTo(x + lean * 0.4, 384 - h * 0.6, x + lean, 384 - h);
    ctx.stroke();
    if (withFlowers && rand() > 0.72) {
      ctx.fillStyle = ['#e63946', '#f4d35e', '#ffffff'][i % 3];
      ctx.beginPath();
      ctx.arc(x + lean, 384 - h, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7a1f2b';
      ctx.beginPath();
      ctx.arc(x + lean, 384 - h, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return canvas;
}

export function createWorldTexturePack(maxAnisotropy: number): WorldTexturePack {
  const aniso = Math.min(maxAnisotropy || 4, 8);

  // Chão por tipo (manifesto), com cor de fallback por bioma.
  const meadowAlbedo = makeGroundTexture('ground.grama', 20, '#5c9b3d', aniso);
  const magmaAlbedo = makeGroundTexture('ground.magma', 14, '#3d2420', aniso);
  const mountainAlbedo = makeGroundTexture('ground.pedra', 14, '#7b878c', aniso);
  const beachAlbedo = makeGroundTexture('ground.areia', 14, '#e5cf95', aniso);
  const rockAlbedo = makeGroundTexture('ground.pedra', 2, '#7e8994', aniso);

  const meadowBump = canvasTexture(noiseCanvas('#808080', '#909090', '#707070'), [20, 20]);
  meadowBump.colorSpace = THREE.NoColorSpace;
  const rockBump = canvasTexture(noiseCanvas('#808080', '#959595', '#6a6a6a'), [2, 2]);
  rockBump.colorSpace = THREE.NoColorSpace;

  const tuftAlpha = canvasTexture(tuftCanvas(false));
  const flowerAlbedo = canvasTexture(tuftCanvas(true));

  const [sCanvas, sCtx] = makeCanvas(256, 256);
  const sGrad = sCtx.createRadialGradient(128, 128, 14, 128, 128, 122);
  sGrad.addColorStop(0, 'rgba(16, 28, 14, 0.62)');
  sGrad.addColorStop(0.55, 'rgba(20, 34, 16, 0.34)');
  sGrad.addColorStop(0.84, 'rgba(24, 40, 20, 0.08)');
  sGrad.addColorStop(1, 'rgba(24, 40, 20, 0)');
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 256, 256);
  const contactShadow = canvasTexture(sCanvas);

  // Céu em tons claros neutros: o material tinge com a cor do céu da
  // região (Engine interpola), então magma fica avermelhado, praia
  // clara etc. — sem redesenhar textura por bioma.
  const [skyCanvas, skyCtx] = makeCanvas(256, 512);
  const skyGrad = skyCtx.createLinearGradient(0, 0, 0, 512);
  skyGrad.addColorStop(0.0, '#f4f8fc');
  skyGrad.addColorStop(0.32, '#dde8f2');
  skyGrad.addColorStop(0.52, '#c3d2e0');
  skyGrad.addColorStop(0.64, '#eef0e6');
  skyGrad.addColorStop(1.0, '#a9b39a');
  skyCtx.fillStyle = skyGrad;
  skyCtx.fillRect(0, 0, 256, 512);
  // Sol suave (branco: assume a cor do tingimento)
  const sun = skyCtx.createRadialGradient(178, 118, 4, 178, 118, 74);
  sun.addColorStop(0, 'rgba(255,255,255,0.95)');
  sun.addColorStop(0.35, 'rgba(255,255,255,0.5)');
  sun.addColorStop(1, 'rgba(255,255,255,0)');
  skyCtx.fillStyle = sun;
  skyCtx.fillRect(0, 0, 256, 512);
  const skyGradient = canvasTexture(skyCanvas);

  const all = [
    meadowAlbedo,
    meadowBump,
    magmaAlbedo,
    mountainAlbedo,
    beachAlbedo,
    tuftAlpha,
    flowerAlbedo,
    rockAlbedo,
    rockBump,
    contactShadow,
    skyGradient,
  ];

  return {
    meadowAlbedo,
    meadowBump,
    magmaAlbedo,
    mountainAlbedo,
    beachAlbedo,
    tuftAlpha,
    flowerAlbedo,
    rockAlbedo,
    rockBump,
    contactShadow,
    skyGradient,
    dispose: () => {
      for (const tex of all) tex.dispose();
    },
  };
}
