import * as THREE from 'three';
import {
  deriveBumpCanvasFromAlbedo,
  loadImageElement,
  sliceCutoutSpriteCell,
  sliceSeamlessTile,
} from './TilesetSlicer';

export const MEADOW_TILESET_URL = '/src/assets/images/meadow_art_tileset_1797622804696.jpg';

export interface WorldTexturePack {
  grassAlbedo: THREE.CanvasTexture;
  grassBump: THREE.CanvasTexture;
  grassRoughness: THREE.CanvasTexture;
  tuftAlpha: THREE.CanvasTexture;
  flowerAlbedo: THREE.CanvasTexture;
  rockAlbedo: THREE.CanvasTexture;
  rockBump: THREE.CanvasTexture;
  mossAlbedo: THREE.CanvasTexture;
  clearingDecal: THREE.CanvasTexture;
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
 * Loads the hand-painted 2x2 Meadow Art Tileset (`meadow_art_tileset`) and slices all 4 quadrants
 * on the fly into seamless 3D terrain/boulder textures and alpha-cutout 2D grass & wildflower cards:
 *   - Top-Left (0,0): Seamless illustrated meadow grass albedo + derived bump
 *   - Top-Right (1,0): Seamless illustrated mossy granite stone albedo + derived bump
 *   - Bottom-Left (0,1): White-keyed cutout illustrated grass tuft cluster
 *   - Bottom-Right (1,1): Border-flood-fill cutout daisies & golden buttercups (preserves white petals!)
 */
export function createWorldTexturePack(maxAnisotropy: number): WorldTexturePack {
  const aniso = Math.min(maxAnisotropy || 4, 8);
  let disposed = false;

  // Lightweight initial backing canvases (immediately overwritten on the fly once tileset slices complete!)
  const [gCanvas, gCtx] = makeCanvas(512, 512);
  gCtx.fillStyle = '#5c9b3d';
  gCtx.fillRect(0, 0, 512, 512);

  const [gbCanvas, gbCtx] = makeCanvas(512, 512);
  gbCtx.fillStyle = '#808080';
  gbCtx.fillRect(0, 0, 512, 512);

  const [grCanvas, grCtx] = makeCanvas(256, 256);
  grCtx.fillStyle = '#dcdcdc';
  grCtx.fillRect(0, 0, 256, 256);

  const [tCanvas] = makeCanvas(384, 384);
  const [fCanvas] = makeCanvas(384, 384);

  const [rCanvas, rCtx] = makeCanvas(512, 512);
  rCtx.fillStyle = '#7e8994';
  rCtx.fillRect(0, 0, 512, 512);

  const [rbCanvas, rbCtx] = makeCanvas(512, 512);
  rbCtx.fillStyle = '#808080';
  rbCtx.fillRect(0, 0, 512, 512);

  const [mCanvas, mCtx] = makeCanvas(256, 256);
  mCtx.fillStyle = '#5b9a3d';
  mCtx.fillRect(0, 0, 256, 256);

  // Subtle sunlit spawn clearing radial blend (pure alpha gradient, no shapes)
  const [cCanvas, cCtx] = makeCanvas(256, 256);
  const cGrad = cCtx.createRadialGradient(128, 128, 16, 128, 128, 120);
  cGrad.addColorStop(0, 'rgba(182, 164, 114, 0.52)');
  cGrad.addColorStop(0.55, 'rgba(156, 148, 92, 0.28)');
  cGrad.addColorStop(1, 'rgba(122, 148, 72, 0)');
  cCtx.fillStyle = cGrad;
  cCtx.fillRect(0, 0, 256, 256);

  // Soft ground contact shadow disc (pure alpha radial gradient)
  const [sCanvas, sCtx] = makeCanvas(256, 256);
  const sGrad = sCtx.createRadialGradient(128, 128, 14, 128, 128, 122);
  sGrad.addColorStop(0, 'rgba(16, 28, 14, 0.62)');
  sGrad.addColorStop(0.55, 'rgba(20, 34, 16, 0.34)');
  sGrad.addColorStop(0.84, 'rgba(24, 40, 20, 0.08)');
  sGrad.addColorStop(1, 'rgba(24, 40, 20, 0)');
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 256, 256);

  // Luminous storybook sky gradient dome (pure linear atmospheric gradient)
  const [skyCanvas, skyCtx] = makeCanvas(256, 512);
  const skyGrad = skyCtx.createLinearGradient(0, 0, 0, 512);
  skyGrad.addColorStop(0.0, '#468dd4');
  skyGrad.addColorStop(0.32, '#78b8e8');
  skyGrad.addColorStop(0.52, '#bce0f4');
  skyGrad.addColorStop(0.64, '#e6f2ea');
  skyGrad.addColorStop(1.0, '#8ec274');
  skyCtx.fillStyle = skyGrad;
  skyCtx.fillRect(0, 0, 256, 512);

  const grassAlbedo = configureTexture(gCanvas, aniso, { srgb: true, repeat: [22, 22] });
  const grassBump = configureTexture(gbCanvas, aniso, { srgb: false, repeat: [22, 22] });
  const grassRoughness = configureTexture(grCanvas, aniso, { srgb: false, repeat: [22, 22] });
  const tuftAlpha = configureTexture(tCanvas, aniso, { srgb: true, clamp: true });
  const flowerAlbedo = configureTexture(fCanvas, aniso, { srgb: true, clamp: true });
  const rockAlbedo = configureTexture(rCanvas, aniso, { srgb: true, repeat: [2, 2] });
  const rockBump = configureTexture(rbCanvas, aniso, { srgb: false, repeat: [2, 2] });
  const mossAlbedo = configureTexture(mCanvas, aniso, { srgb: true, repeat: [2, 2] });
  const clearingDecal = configureTexture(cCanvas, aniso, { srgb: true, clamp: true });
  const contactShadow = configureTexture(sCanvas, 1, { srgb: true, clamp: true });
  const skyGradient = configureTexture(skyCanvas, 1, { srgb: true, clamp: true });

  // Slice the 2x2 Meadow Art Tileset at runtime and push directly into our Three.js textures!
  loadImageElement(MEADOW_TILESET_URL)
    .then((img) => {
      if (disposed) return;

      // 1. Top-Left (col 0, row 0): Seamless illustrated meadow grass tile + derived bump + moss cap
      const seamlessGrass = sliceSeamlessTile(img, 2, 2, 0, 0, 512, 10);
      const grassBumpCanvas = deriveBumpCanvasFromAlbedo(seamlessGrass);
      gCtx.drawImage(seamlessGrass, 0, 0, 512, 512);
      gbCtx.drawImage(grassBumpCanvas, 0, 0, 512, 512);
      mCtx.drawImage(seamlessGrass, 0, 0, 256, 256);
      grassAlbedo.needsUpdate = true;
      grassBump.needsUpdate = true;
      mossAlbedo.needsUpdate = true;

      // 2. Top-Right (col 1, row 0): Seamless illustrated fantasy granite stone tile + derived bump
      const seamlessRock = sliceSeamlessTile(img, 2, 2, 1, 0, 512, 10);
      const rockBumpCanvas = deriveBumpCanvasFromAlbedo(seamlessRock);
      rCtx.drawImage(seamlessRock, 0, 0, 512, 512);
      rbCtx.drawImage(rockBumpCanvas, 0, 0, 512, 512);
      rockAlbedo.needsUpdate = true;
      rockBump.needsUpdate = true;

      // 3. Bottom-Left (col 0, row 1): Illustrated grass tuft cutout (removes exterior & enclosed white pockets)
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

      // 4. Bottom-Right (col 1, row 1): Illustrated wildflowers cutout (border flood-fill preserves white daisies!)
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
    .catch((err) => {
      console.error('Failed to load Meadow tileset:', err);
    });

  const all = [
    grassAlbedo,
    grassBump,
    grassRoughness,
    tuftAlpha,
    flowerAlbedo,
    rockAlbedo,
    rockBump,
    mossAlbedo,
    clearingDecal,
    contactShadow,
    skyGradient,
  ];

  return {
    grassAlbedo,
    grassBump,
    grassRoughness,
    tuftAlpha,
    flowerAlbedo,
    rockAlbedo,
    rockBump,
    mossAlbedo,
    clearingDecal,
    contactShadow,
    skyGradient,
    dispose: () => {
      disposed = true;
      for (const tex of all) tex.dispose();
    },
  };
}
