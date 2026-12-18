import * as THREE from 'three';
import {
  loadImageElement,
  selectChibiFrameSpec,
  sliceCutoutSpriteCell,
} from './TilesetSlicer';
import type { PlayerState, SpriteDirection } from './types';

export const CHIBI_TILESET_URL = '/src/assets/images/chibi_anim_tileset_1797622810331.jpg';
const SHEET_COLS = 4;
const SHEET_ROWS = 4;
const CELL_OUT_SIZE = 448;

export interface ChibiSpriteActor {
  group: THREE.Group;
  texture: THREE.CanvasTexture;
  update: (
    player: PlayerState,
    direction: SpriteDirection,
    camera: THREE.Camera,
    groundY: number,
  ) => void;
  getCanvas: () => HTMLCanvasElement;
  isLoaded: () => boolean;
  dispose: () => void;
}

/**
 * Creates the 2.5D Three.js billboarded Chibi Sprite actor backed 100% by real-time
 * sliced frames from the illustrated 4x4 Chibi animation tileset (zero geometric shapes!).
 *
 * Every frame in the 4x4 tileset is sliced on load via border flood-fill alpha cutout,
 * tight-trimmed, and bottom-center aligned so feet plant flush on the 3D grass with zero jitter.
 */
export function createChibiSpriteActor(contactShadowTex: THREE.CanvasTexture): ChibiSpriteActor {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;

  // Cache of all 16 pre-sliced, background-removed, bottom-aligned sprite frames (4 rows x 4 cols)
  let slicedFrames: HTMLCanvasElement[][] | null = null;
  let disposed = false;

  // Slice the entire 4x4 Chibi tileset on the fly as soon as the image loads
  loadImageElement(CHIBI_TILESET_URL)
    .then((img) => {
      if (disposed) return;
      const grid: HTMLCanvasElement[][] = [];
      for (let r = 0; r < SHEET_ROWS; r++) {
        const rowFrames: HTMLCanvasElement[] = [];
        for (let c = 0; c < SHEET_COLS; c++) {
          // Sword attack cells (col 3, rows 0..2) are slightly wider due to the broadsword,
          // so give them clean balanced height scaling matching standing poses!
          const isSwordCell = c === 3 && r < 3;
          const cellCanvas = sliceCutoutSpriteCell(img, SHEET_COLS, SHEET_ROWS, c, r, CELL_OUT_SIZE, {
            insetPx: 4,
            whiteThreshold: 234,
            maxChroma: 30,
            baselineRatio: 0.93,
            fillHeightRatio: isSwordCell ? 0.84 : 0.8,
          });
          rowFrames.push(cellCanvas);
        }
        grid.push(rowFrames);
      }
      slicedFrames = grid;
    })
    .catch((err) => {
      console.error('Failed to load Chibi tileset:', err);
    });

  const group = new THREE.Group();

  // Soft painted ground contact shadow (scales subtly smaller & softer as the chibi jumps higher!)
  const shadowGeo = new THREE.CircleGeometry(0.84, 28);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.renderOrder = 1;
  group.add(shadowMesh);

  // 2D Illustrated Chibi Billboard Plane (pivoted at bottom-center so boots sit flush on grass!)
  const spriteHeight = 2.74;
  const spriteGeo = new THREE.PlaneGeometry(spriteHeight, spriteHeight);
  spriteGeo.translate(0, spriteHeight * 0.5 - 0.16, 0);

  const spriteMat = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    alphaTest: 0.06,
    side: THREE.DoubleSide,
  });
  const spriteMesh = new THREE.Mesh(spriteGeo, spriteMat);
  spriteMesh.renderOrder = 2;
  group.add(spriteMesh);

  const camPos = new THREE.Vector3();

  // Render the selected real-time sliced frame onto the billboard texture
  const renderSlicedFrame = (player: PlayerState, direction: SpriteDirection) => {
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    if (!slicedFrames) return;

    const attackProgress =
      player.animState === 'attack'
        ? Math.min(1, Math.max(0, 1 - player.attackTimer / Math.max(0.01, player.attackDuration)))
        : -1;

    const spec = selectChibiFrameSpec(
      direction,
      player.animState,
      player.gaitPhase,
      player.animTime,
      player.attackCombo,
      attackProgress,
    );

    const frameImg = slicedFrames[spec.row]?.[spec.col];
    if (!frameImg) return;

    const pivotX = W * 0.5;
    const pivotY = H * 0.92;
    const drawSize = 468;

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // Subtle translucent sprite afterimage ghost during Dash (drawn strictly from the sliced sprite!)
    if (player.animState === 'dash') {
      ctx.save();
      ctx.globalAlpha = 0.32;
      ctx.translate(pivotX + (spec.flipX ? 28 : -28), pivotY + spec.bobPx);
      ctx.rotate(spec.leanRad * (spec.flipX ? -1 : 1));
      ctx.scale((spec.flipX ? -1 : 1) * player.scaleX * spec.stretchX, player.scaleY * spec.stretchY);
      ctx.drawImage(frameImg, -drawSize * 0.5, -drawSize * 0.93, drawSize, drawSize);
      ctx.restore();
    }

    // Main illustrated Chibi frame from the sliced tileset!
    ctx.translate(pivotX, pivotY + spec.bobPx);
    ctx.rotate(spec.leanRad * (spec.flipX ? -1 : 1));
    ctx.scale(
      (spec.flipX ? -1 : 1) * player.scaleX * spec.stretchX,
      player.scaleY * spec.stretchY,
    );
    ctx.drawImage(frameImg, -drawSize * 0.5, -drawSize * 0.93, drawSize, drawSize);
    ctx.restore();
  };

  return {
    group,
    texture,
    update: (player, direction, camera, groundY) => {
      renderSlicedFrame(player, direction);
      texture.needsUpdate = true;

      group.position.set(player.x, groundY, player.z);
      const lift = Math.max(0, player.y - groundY);
      spriteMesh.position.y = lift;

      const shadowScale = Math.max(0.42, 1 - lift * 0.14);
      shadowMesh.position.y = 0.035;
      shadowMesh.scale.set(shadowScale, 1, shadowScale);
      shadowMat.opacity = Math.max(0.24, 0.72 - lift * 0.12);

      // Cylindrical Y-axis billboarding: sprite stays upright & faces camera cleanly
      camera.getWorldPosition(camPos);
      const yawToCamera = Math.atan2(camPos.x - player.x, camPos.z - player.z);
      spriteMesh.rotation.set(0, yawToCamera, 0);
    },
    getCanvas: () => canvas,
    isLoaded: () => slicedFrames !== null,
    dispose: () => {
      disposed = true;
      slicedFrames = null;
      spriteGeo.dispose();
      spriteMat.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      texture.dispose();
    },
  };
}
