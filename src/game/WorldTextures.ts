import * as THREE from 'three';
import {
  deriveBumpCanvasFromAlbedo,
  loadImageElement,
  sliceCutoutSpriteCell,
  sliceSeamlessTile,
} from './TilesetSlicer';

import meadowTilesetUrl from '../assets/images/meadow_art_tileset_1797622804696.jpg';
import biomesTilesetUrl from '../assets/images/biomes_ground_tileset_1797623978351.jpg';

export const MEADOW_TILESET_URL = meadowTilesetUrl;
export const BIOMES_TILESET_URL = biomesTilesetUrl;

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

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  options: {
    srgb?: boolean;
    repeat?: [number, number];
    clamp?: boolean;
  } = {},
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = options.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = options.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = options.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  if (options.repeat) {
    tex.repeat.set(options.repeat[0], options.repeat[1]);
  }
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Loads & slices our hand-painted 2x2 Biome Ground Tileset (`biomes_ground_tileset`)
 * and 2x2 Meadow Foliage/Rock Tileset (`meadow_art_tileset`) at runtime!
 */
export function createWorldTexturePack(maxAnisotropy: number): WorldTexturePack {
  const aniso = Math.min(maxAnisotropy || 4, 8);
  let disposed = false;

  const [mCanvas, mCtx] = makeCanvas(512, 512);
  mCtx.fillStyle = '#5c9b3d';
  mCtx.fillRect(0, 0, 512, 512);

  const [mbCanvas, mbCtx] = makeCanvas(512, 512);
  mbCtx.fillStyle = '#808080';
  mbCtx.fillRect(0, 0, 512, 512);

  const [magCanvas, magCtx] = makeCanvas(512, 512);
  magCtx.fillStyle = '#3d2420';
  magCtx.fillRect(0, 0, 512, 512);

  const [mntCanvas, mntCtx] = makeCanvas(512, 512);
  mntCtx.fillStyle = '#7b878c';
  mntCtx.fillRect(0, 0, 512, 512);

  const [bchCanvas, bchCtx] = makeCanvas(512, 512);
  bchCtx.fillStyle = '#e5cf95';
  bchCtx.fillRect(0, 0, 512, 512);

  const [tCanvas] = makeCanvas(384, 384);
  const [fCanvas] = makeCanvas(384, 384);

  const [rCanvas, rCtx] = makeCanvas(512, 512);
  rCtx.fillStyle = '#7e8994';
  rCtx.fillRect(0, 0, 512, 512);

  const [rbCanvas, rbCtx] = makeCanvas(512, 512);
  rbCtx.fillStyle = '#808080';
  rbCtx.fillRect(0, 0, 512, 512);

  const [sCanvas, sCtx] = makeCanvas(256, 256);
  const sGrad = sCtx.createRadialGradient(128, 128, 14, 128, 128, 122);
  sGrad.addColorStop(0, 'rgba(16, 28, 14, 0.62)');
  sGrad.addColorStop(0.55, 'rgba(20, 34, 16, 0.34)');
  sGrad.addColorStop(0.84, 'rgba(24, 40, 20, 0.08)');
  sGrad.addColorStop(1, 'rgba(24, 40, 20, 0)');
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 256, 256);

  const [skyCanvas, skyCtx] = makeCanvas(256, 512);
  const skyGrad = skyCtx.createLinearGradient(0, 0, 0, 512);
  skyGrad.addColorStop(0.0, '#468dd4');
  skyGrad.addColorStop(0.32, '#78b8e8');
  skyGrad.addColorStop(0.52, '#bce0f4');
  skyGrad.addColorStop(0.64, '#e6f2ea');
  skyGrad.addColorStop(1.0, '#8ec274');
  skyCtx.fillStyle = skyGrad;
  skyCtx.fillRect(0, 0, 256, 512);

  const meadowAlbedo = configureTexture(mCanvas, aniso, { srgb: true, repeat: [20, 20] });
  const meadowBump = configureTexture(mbCanvas, aniso, { srgb: false, repeat: [20, 20] });
  const magmaAlbedo = configureTexture(magCanvas, aniso, { srgb: true, repeat: [14, 14] });
  const mountainAlbedo = configureTexture(mntCanvas, aniso, { srgb: true, repeat: [14, 14] });
  const beachAlbedo = configureTexture(bchCanvas, aniso, { srgb: true, repeat: [14, 14] });
  const tuftAlpha = configureTexture(tCanvas, aniso, { srgb: true, clamp: true });
  const flowerAlbedo = configureTexture(fCanvas, aniso, { srgb: true, clamp: true });
  const rockAlbedo = configureTexture(rCanvas, aniso, { srgb: true, repeat: [2, 2] });
  const rockBump = configureTexture(rbCanvas, aniso, { srgb: false, repeat: [2, 2] });
  const contactShadow = configureTexture(sCanvas, 1, { srgb: true, clamp: true });
  const skyGradient = configureTexture(skyCanvas, 1, { srgb: true, clamp: true });

  // 1. Slice 4-Biome Ground Tileset (Meadow, Magma, Wind Mountains, Golden Beach)
  loadImageElement(BIOMES_TILESET_URL)
    .then((img) => {
      if (disposed) return;
      const meadow = sliceSeamlessTile(img, 2, 2, 0, 0, 512, 10);
      const meadowB = deriveBumpCanvasFromAlbedo(meadow);
      mCtx.drawImage(meadow, 0, 0);
      mbCtx.drawImage(meadowB, 0, 0);
      meadowAlbedo.needsUpdate = true;
      meadowBump.needsUpdate = true;

      const magma = sliceSeamlessTile(img, 2, 2, 1, 0, 512, 10);
      magCtx.drawImage(magma, 0, 0);
      magmaAlbedo.needsUpdate = true;

      const mountain = sliceSeamlessTile(img, 2, 2, 0, 1, 512, 10);
      mntCtx.drawImage(mountain, 0, 0);
      mountainAlbedo.needsUpdate = true;

      const beach = sliceSeamlessTile(img, 2, 2, 1, 1, 512, 10);
      bchCtx.drawImage(beach, 0, 0);
      beachAlbedo.needsUpdate = true;
    })
    .catch((err) => console.error('Failed to load biomes tileset:', err));

  // 2. Slice Stone + Cutout Foliage Tufts + Cutout Wildflowers
  loadImageElement(MEADOW_TILESET_URL)
    .then((img) => {
      if (disposed) return;
      const rock = sliceSeamlessTile(img, 2, 2, 1, 0, 512, 10);
      const rockB = deriveBumpCanvasFromAlbedo(rock);
      rCtx.drawImage(rock, 0, 0);
      rbCtx.drawImage(rockB, 0, 0);
      rockAlbedo.needsUpdate = true;
      rockBump.needsUpdate = true;

      const tuftCutout = sliceCutoutSpriteCell(img, 2, 2, 0, 1, 384, {
        insetPx: 8,
        whiteThreshold: 232,
        maxChroma: 28,
        clearEnclosedWhite: true,
        baselineRatio: 0.99,
        fillHeightRatio: 0.9,
      });
      const tCtx = tCanvas.getContext('2d')!;
      tCtx.clearRect(0, 0, 384, 384);
      tCtx.drawImage(tuftCutout, 0, 0);
      tuftAlpha.needsUpdate = true;

      const flowerCutout = sliceCutoutSpriteCell(img, 2, 2, 1, 1, 384, {
        insetPx: 8,
        whiteThreshold: 234,
        maxChroma: 26,
        clearEnclosedWhite: false,
        baselineRatio: 0.99,
        fillHeightRatio: 0.92,
      });
      const fCtx = fCanvas.getContext('2d')!;
      fCtx.clearRect(0, 0, 384, 384);
      fCtx.drawImage(flowerCutout, 0, 0);
      flowerAlbedo.needsUpdate = true;
    })
    .catch((err) => console.error('Failed to load meadow foliage tileset:', err));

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
      disposed = true;
      for (const tex of all) tex.dispose();
    },
  };
}
