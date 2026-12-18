import * as THREE from 'three';
import {
  loadImageElement,
  selectArmorLayerPlacement,
  selectChibiFrameSpec,
  sliceCutoutSpriteCell,
} from './TilesetSlicer';
import type {
  ArmorId,
  CharacterAppearance,
  ChibiAnimState,
  PlayerState,
  SpriteDirection,
  WeaponId,
} from './types';

import baseUnarmoredUrl from '../assets/images/chibi_base_unarmored_1797623973427.jpg';
import armorLayerUrl from '../assets/images/armor_layer_tileset_1797623972214.jpg';
import weaponsFpsUrl from '../assets/images/weapons_fps_tileset_1797623973473.jpg';

export const BASE_UNARMORED_TILESET_URL = baseUnarmoredUrl;
export const ARMOR_LAYER_TILESET_URL = armorLayerUrl;
export const WEAPONS_FPS_TILESET_URL = weaponsFpsUrl;

interface SharedLayeredAtlas {
  baseFrames: HTMLCanvasElement[][]; // 4x4 standardized unarmored chibi frames
  armorPlates: HTMLCanvasElement[]; // 4 independent gothic steel torso armor overlays
  armorCapes: HTMLCanvasElement[]; // 4 independent flowing tattered crimson cape overlays
  weapons3P: Record<Exclude<WeaponId, 'none'>, HTMLCanvasElement>;
  weapons1P: Record<Exclude<WeaponId, 'none'>, HTMLCanvasElement>;
}

let atlasPromise: Promise<SharedLayeredAtlas> | null = null;
let cachedAtlas: SharedLayeredAtlas | null = null;

/**
 * Loads & slices ALL 3 independent character layer tilesets ONCE globally and caches them
 * so the local player, character creator preview, FPS viewmodel, and ALL online players
 * share zero-duplication crisp sliced sprite sheets!
 */
export function loadSharedLayeredAtlas(): Promise<SharedLayeredAtlas> {
  if (cachedAtlas) return Promise.resolve(cachedAtlas);
  if (atlasPromise) return atlasPromise;

  atlasPromise = Promise.all([
    loadImageElement(BASE_UNARMORED_TILESET_URL),
    loadImageElement(ARMOR_LAYER_TILESET_URL),
    loadImageElement(WEAPONS_FPS_TILESET_URL),
  ]).then(([baseImg, armorImg, weaponImg]) => {
    // 1. Slice standardized 4x4 UNARMORED Chibi base sheet
    const baseFrames: HTMLCanvasElement[][] = [];
    for (let r = 0; r < 4; r++) {
      const rowArr: HTMLCanvasElement[] = [];
      for (let c = 0; c < 4; c++) {
        rowArr.push(
          sliceCutoutSpriteCell(baseImg, 4, 4, c, r, 420, {
            insetPx: 4,
            whiteThreshold: 234,
            maxChroma: 30,
            baselineRatio: 0.93,
            fillHeightRatio: 0.8,
          }),
        );
      }
      baseFrames.push(rowArr);
    }

    // 2. Slice Row 0 of Armor Layer tileset (4 independent gothic plate chest/pauldron overlays)
    const armorPlates: HTMLCanvasElement[] = [];
    for (let c = 0; c < 4; c++) {
      armorPlates.push(
        sliceCutoutSpriteCell(armorImg, 4, 2, c, 0, 320, {
          insetPx: 4,
          whiteThreshold: 232,
          maxChroma: 30,
          stripMannequinSkin: true,
          centerVertical: true,
          fillHeightRatio: 0.86,
        }),
      );
    }

    // 3. Slice Row 1 of Armor Layer tileset (4 independent flowing tattered crimson cape overlays)
    // Strip mannequin heads above cape collars cleanly on side (col 1) & 3/4 back (col 3)!
    const capeTopStrips = [0.16, 0.48, 0.14, 0.5];
    const armorCapes: HTMLCanvasElement[] = [];
    for (let c = 0; c < 4; c++) {
      armorCapes.push(
        sliceCutoutSpriteCell(armorImg, 4, 2, c, 1, 340, {
          insetPx: 4,
          whiteThreshold: 232,
          maxChroma: 30,
          stripTopRatio: capeTopStrips[c],
          stripMannequinSkin: true,
          centerVertical: true,
          fillHeightRatio: 0.9,
        }),
      );
    }

    // 4. Slice 2x2 Independent Weapons & First-Person Held Viewmodels (inset 16px trims thin grid divider!)
    const weapons3P = {
      gothic_sword: sliceCutoutSpriteCell(weaponImg, 2, 2, 0, 0, 320, {
        insetPx: 16,
        whiteThreshold: 234,
        maxChroma: 28,
        centerVertical: true,
        fillHeightRatio: 0.9,
      }),
      silicon_blade: sliceCutoutSpriteCell(weaponImg, 2, 2, 1, 0, 320, {
        insetPx: 16,
        whiteThreshold: 234,
        maxChroma: 28,
        centerVertical: true,
        fillHeightRatio: 0.9,
      }),
    };

    const weapons1P = {
      gothic_sword: sliceCutoutSpriteCell(weaponImg, 2, 2, 0, 1, 460, {
        insetPx: 16,
        whiteThreshold: 234,
        maxChroma: 28,
        baselineRatio: 0.99,
        fillHeightRatio: 0.94,
      }),
      silicon_blade: sliceCutoutSpriteCell(weaponImg, 2, 2, 1, 1, 460, {
        insetPx: 16,
        whiteThreshold: 234,
        maxChroma: 28,
        baselineRatio: 0.99,
        fillHeightRatio: 0.94,
      }),
    };

    cachedAtlas = { baseFrames, armorPlates, armorCapes, weapons3P, weapons1P };
    return cachedAtlas;
  });

  return atlasPromise;
}

export function getCachedLayeredAtlas(): SharedLayeredAtlas | null {
  return cachedAtlas;
}

/**
 * Composites ALL 4 independent animated layers onto a 512x512 canvas so they form ONE unified figure:
 *  Layer 1 (Back): Independent billowing Cape layer (behind body in front/3/4/side views)
 *  Layer 2 (Base): Standardized Unarmored Chibi body animation frame
 *  Layer 3 (Armor): Independent Gothic Steel Plate + Pauldrons + Belt animating with subtle inertia lag
 *  Layer 4 (Over-Cape): Full tattered crimson cape with black winged crest (in back N/NE/NW views)
 *  Layer 5 (Weapon): Independent Sword / Silicon Nanoblade pivoting at hand socket with swing arcs!
 */
export function compositeLayeredChibi(
  ctx: CanvasRenderingContext2D,
  atlas: SharedLayeredAtlas,
  params: {
    direction: SpriteDirection;
    animState: ChibiAnimState;
    gaitPhase: number;
    animTime: number;
    attackCombo: number;
    attackProgress: number;
    scaleX: number;
    scaleY: number;
    appearance: CharacterAppearance;
  },
): void {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  ctx.clearRect(0, 0, W, H);

  const spec = selectChibiFrameSpec(
    params.direction,
    params.animState,
    params.gaitPhase,
    params.animTime,
    params.attackCombo,
    params.attackProgress,
  );
  const baseFrame = atlas.baseFrames[spec.row]?.[spec.col];
  if (!baseFrame) return;

  const armorPlace = selectArmorLayerPlacement(params.direction);
  const hasArmor: boolean = params.appearance.armorId === 'gothic_plate';
  const weaponId: WeaponId = params.appearance.weaponId;
  const isMoving = params.animState === 'walk' || params.animState === 'run' || params.animState === 'dash';
  const isBackView = params.direction === 'N' || params.direction === 'NE' || params.direction === 'NW';

  // Independent secondary motion waves for Armor Plate & Cape cloth!
  const capeSwayRad =
    Math.sin(params.animTime * (isMoving ? 10.5 : 3.4) + params.gaitPhase * 0.5) *
      (isMoving ? 0.14 : 0.045) +
    (params.animState === 'dash' ? 0.24 : isMoving ? 0.09 : 0);
  const capeStretchY = 1 + Math.sin(params.animTime * 6.5) * (isMoving ? 0.05 : 0.015);
  const plateBounceY =
    Math.sin(params.animTime * 3.1 - 0.5) * 2.2 +
    (isMoving ? -Math.abs(Math.sin(params.gaitPhase - 0.35)) * 5.5 : 0);

  const pivotX = W * 0.5;
  const pivotY = H * 0.92;
  const baseDrawSize = 456;

  // Hair tint subtle filter for player customization
  const hairFilter =
    params.appearance.hairTone === 'crimson'
      ? 'hue-rotate(-14deg) saturate(1.18)'
      : params.appearance.hairTone === 'ash'
        ? 'saturate(0.75) brightness(1.06)'
        : params.appearance.hairTone === 'ivory'
          ? 'contrast(0.95) brightness(1.12)'
          : 'none';

  const drawUnifiedStack = (alpha: number, offsetX: number) => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.translate(pivotX + offsetX, pivotY + spec.bobPx);
    ctx.rotate(spec.leanRad * (spec.flipX ? -1 : 1));
    ctx.scale(
      (spec.flipX ? -1 : 1) * params.scaleX * spec.stretchX,
      params.scaleY * spec.stretchY,
    );

    // LAYER 1: Independent Back Cape (behind unarmored body in S, SE, SW, E, W)
    if (hasArmor && !armorPlace.capeInFront) {
      const capeImg = atlas.armorCapes[armorPlace.capeCol];
      if (capeImg) {
        ctx.save();
        ctx.translate(armorPlace.capeOffsetX, armorPlace.capeOffsetY + plateBounceY * 0.6);
        ctx.rotate(capeSwayRad);
        ctx.scale(armorPlace.capeScaleX, armorPlace.capeScaleY * capeStretchY);
        ctx.drawImage(capeImg, -capeImg.width * 0.5, -capeImg.height * 0.26);
        ctx.restore();
      }
    }

    // LAYER 2: Standardized Unarmored Chibi Base Body
    ctx.save();
    if (hairFilter !== 'none') ctx.filter = hairFilter;
    ctx.drawImage(
      baseFrame,
      -baseDrawSize * 0.5,
      -baseDrawSize * 0.93,
      baseDrawSize,
      baseDrawSize,
    );
    ctx.restore();

    // LAYER 3: Independent Gothic Plate Armor Torso + Pauldrons + Belt (animates with inertia!)
    if (hasArmor) {
      const plateImg = atlas.armorPlates[armorPlace.plateCol];
      if (plateImg) {
        ctx.save();
        ctx.translate(armorPlace.plateOffsetX, armorPlace.plateOffsetY + plateBounceY);
        ctx.scale(armorPlace.plateScaleX, armorPlace.plateScaleY);
        ctx.drawImage(plateImg, -plateImg.width * 0.5, -plateImg.height * 0.5);
        ctx.restore();
      }
    }

    // LAYER 4: Independent Over-Back Crimson Cape with Black Winged Crest (in N, NE, NW)
    if (hasArmor && armorPlace.capeInFront) {
      const capeImg = atlas.armorCapes[armorPlace.capeCol];
      if (capeImg) {
        ctx.save();
        ctx.translate(armorPlace.capeOffsetX, armorPlace.capeOffsetY + plateBounceY * 0.65);
        ctx.rotate(capeSwayRad * 0.7);
        ctx.scale(armorPlace.capeScaleX, armorPlace.capeScaleY * capeStretchY);
        ctx.drawImage(capeImg, -capeImg.width * 0.5, -capeImg.height * 0.28);
        ctx.restore();
      }
    }

    // LAYER 5: Independent Weapon Layer (Gothic Broadsword or Silicon Nanoblade)
    if (weaponId !== 'none') {
      const weaponImg = atlas.weapons3P[weaponId];
      if (weaponImg) {
        const isAttack = params.animState === 'attack' && params.attackProgress >= 0;
        // Compute independent hand pivot & dynamic swing rotation!
        let handX = isBackView ? 58 : params.direction === 'E' || params.direction === 'W' ? 46 : 64;
        let handY = -126 + plateBounceY * 0.8;
        let rot =
          Math.sin(params.animTime * (isMoving ? 9.5 : 3.2)) * (isMoving ? 0.16 : 0.05) + 0.12;

        if (isAttack) {
          const p = params.attackProgress;
          // Crisp windup -> explosive cleave -> follow-through!
          const swingAngle =
            p < 0.22
              ? -1.15 * (p / 0.22)
              : p < 0.58
                ? -1.15 + 2.65 * ((p - 0.22) / 0.36)
                : 1.5 - 0.45 * ((p - 0.58) / 0.42);
          rot = params.attackCombo === 2 ? -swingAngle * 0.85 : swingAngle;
          handX += 26 * Math.sin(Math.min(1, p * 1.4) * Math.PI);
          handY -= 12 * Math.sin(p * Math.PI);
        }

        ctx.save();
        ctx.translate(handX, handY);
        ctx.rotate(rot);
        const wScale = 0.54;
        ctx.scale(wScale, wScale);
        // Pivot around the weapon's hilt (lower-left corner of the diagonal weapon sprite!)
        ctx.drawImage(weaponImg, -weaponImg.width * 0.18, -weaponImg.height * 0.82);
        ctx.restore();
      }
    }

    ctx.restore();
  };

  // Subtle ghost afterimage during Dash using the unified layered figure
  if (params.animState === 'dash') {
    drawUnifiedStack(0.3, spec.flipX ? 28 : -28);
  }
  drawUnifiedStack(1.0, 0);
}

export interface LayeredChibiActor {
  group: THREE.Group;
  update: (
    player: PlayerState,
    direction: SpriteDirection,
    camera: THREE.Camera,
    groundY: number,
    appearance: CharacterAppearance,
    visible: boolean,
  ) => void;
  setNameTag: (name: string) => void;
  dispose: () => void;
}

function makeNameTagTexture(label: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 56;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 56);
  ctx.fillStyle = 'rgba(18, 16, 24, 0.82)';
  ctx.strokeStyle = '#e63946';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(14, 8, 228, 40, 6);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fffdf8';
  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.slice(0, 18), 128, 29);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Creates a reusable 2.5D Three.js Layered Chibi Actor (used for BOTH the local player
 * AND every remote multiplayer player in the shared online world!).
 */
export function createLayeredChibiActor(
  contactShadowTex: THREE.CanvasTexture,
  initialNameTag?: string,
): LayeredChibiActor {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;

  // Kick off shared atlas load immediately
  loadSharedLayeredAtlas().catch((err) => console.error('Layered atlas load error:', err));

  const group = new THREE.Group();

  const shadowGeo = new THREE.CircleGeometry(0.84, 24);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.renderOrder = 1;
  group.add(shadowMesh);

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

  // Optional floating multiplayer nameplate
  let nameMesh: THREE.Mesh | null = null;
  let nameTex: THREE.CanvasTexture | null = null;
  let currentLabel = '';

  const setNameTag = (label: string) => {
    if (!label || label === currentLabel) return;
    currentLabel = label;
    if (nameTex) nameTex.dispose();
    nameTex = makeNameTagTexture(label);
    if (!nameMesh) {
      const geo = new THREE.PlaneGeometry(1.9, 0.42);
      const mat = new THREE.MeshBasicMaterial({
        map: nameTex,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      nameMesh = new THREE.Mesh(geo, mat);
      nameMesh.position.y = 2.95;
      nameMesh.renderOrder = 5;
      group.add(nameMesh);
    } else {
      (nameMesh.material as THREE.MeshBasicMaterial).map = nameTex;
      (nameMesh.material as THREE.MeshBasicMaterial).needsUpdate = true;
    }
  };

  if (initialNameTag) {
    setNameTag(initialNameTag);
  }

  const camPos = new THREE.Vector3();

  return {
    group,
    setNameTag,
    update: (player, direction, camera, groundY, appearance, visible) => {
      group.visible = visible;
      if (!visible) return;

      const atlas = getCachedLayeredAtlas();
      if (atlas) {
        const attackProgress =
          player.animState === 'attack'
            ? Math.min(1, Math.max(0, 1 - player.attackTimer / Math.max(0.01, player.attackDuration)))
            : -1;
        compositeLayeredChibi(ctx, atlas, {
          direction,
          animState: player.animState,
          gaitPhase: player.gaitPhase,
          animTime: player.animTime,
          attackCombo: player.attackCombo,
          attackProgress,
          scaleX: player.scaleX,
          scaleY: player.scaleY,
          appearance,
        });
        texture.needsUpdate = true;
      }

      group.position.set(player.x, groundY, player.z);
      const lift = Math.max(0, player.y - groundY);
      spriteMesh.position.y = lift;

      const shadowScale = Math.max(0.42, 1 - lift * 0.14);
      shadowMesh.position.y = 0.035;
      shadowMesh.scale.set(shadowScale, 1, shadowScale);
      shadowMat.opacity = Math.max(0.24, 0.7 - lift * 0.12);

      camera.getWorldPosition(camPos);
      const yawToCamera = Math.atan2(camPos.x - player.x, camPos.z - player.z);
      spriteMesh.rotation.set(0, yawToCamera, 0);
      if (nameMesh) {
        nameMesh.position.y = lift + 2.92;
        nameMesh.rotation.set(0, yawToCamera, 0);
      }
    },
    dispose: () => {
      spriteGeo.dispose();
      spriteMat.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      texture.dispose();
      if (nameMesh) {
        nameMesh.geometry.dispose();
        (nameMesh.material as THREE.Material).dispose();
      }
      if (nameTex) nameTex.dispose();
    },
  };
}
