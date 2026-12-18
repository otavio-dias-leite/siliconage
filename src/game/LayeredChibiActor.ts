import * as THREE from 'three';
import { HELD_ITEMS } from './ItemCatalog';
import {
  computeHandSocket,
  loadImageElement,
  selectArmorLayerPlacement,
  selectChibiFrameSpec,
  sliceCutoutSpriteCell,
} from './TilesetSlicer';
import type {
  CharacterAppearance,
  ChibiAnimState,
  HeldItemId,
  NpcRole,
  PlayerState,
  SpriteDirection,
} from './types';

import baseUnarmoredUrl from '../assets/images/chibi_base_unarmored_1797623973427.jpg';
import walk8DirUrl from '../assets/images/chibi_8dir_walk_sheet_1797625852327.jpg';
import armorLayerUrl from '../assets/images/armor_layer_tileset_1797623972214.jpg';
import weaponsFpsUrl from '../assets/images/weapons_fps_tileset_1797623973473.jpg';
import heldItemsUrl from '../assets/images/held_items_2d_tileset_1797625857477.jpg';
import npcsTilesetUrl from '../assets/images/npcs_chibi_tileset_1797625854842.jpg';

export interface SharedLayeredAtlas {
  baseFrames: HTMLCanvasElement[][]; // 4x4 idle/back/attack base
  walk8Frames: HTMLCanvasElement[][]; // 4x4 true 8-direction walk cycles (S, SE, E, NE + mirrored SW, W, NW)
  armorPlates: HTMLCanvasElement[];
  armorCapes: HTMLCanvasElement[];
  items3P: Record<Exclude<HeldItemId, 'none'>, HTMLCanvasElement>;
  items1P: Record<Exclude<HeldItemId, 'none'>, HTMLCanvasElement>;
  npcBodies: Record<NpcRole, HTMLCanvasElement>;
}

let atlasPromise: Promise<SharedLayeredAtlas> | null = null;
let cachedAtlas: SharedLayeredAtlas | null = null;

/**
 * Loads & slices ALL character, 8-way walk, armor/cape, NPC, and 6 hand-held item tilesets ONCE globally!
 */
export function loadSharedLayeredAtlas(): Promise<SharedLayeredAtlas> {
  if (cachedAtlas) return Promise.resolve(cachedAtlas);
  if (atlasPromise) return atlasPromise;

  atlasPromise = Promise.all([
    loadImageElement(baseUnarmoredUrl),
    loadImageElement(walk8DirUrl),
    loadImageElement(armorLayerUrl),
    loadImageElement(weaponsFpsUrl),
    loadImageElement(heldItemsUrl),
    loadImageElement(npcsTilesetUrl),
  ]).then(([baseImg, walk8Img, armorImg, weaponImg, itemsImg, npcsImg]) => {
    const sliceGrid4x4 = (img: HTMLImageElement) => {
      const grid: HTMLCanvasElement[][] = [];
      for (let r = 0; r < 4; r++) {
        const rowArr: HTMLCanvasElement[] = [];
        for (let c = 0; c < 4; c++) {
          rowArr.push(
            sliceCutoutSpriteCell(img, 4, 4, c, r, 420, {
              insetPx: 4,
              whiteThreshold: 234,
              maxChroma: 30,
              baselineRatio: 0.93,
              fillHeightRatio: 0.8,
            }),
          );
        }
        grid.push(rowArr);
      }
      return grid;
    };

    const baseFrames = sliceGrid4x4(baseImg);
    const walk8Frames = sliceGrid4x4(walk8Img);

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

    // Slice ALL 6 held items (2 swords from weapons_fps + 4 items from held_items_2d_tileset!)
    const sword3P = sliceCutoutSpriteCell(weaponImg, 2, 2, 0, 0, 320, {
      insetPx: 16,
      whiteThreshold: 234,
      maxChroma: 28,
      centerVertical: true,
      fillHeightRatio: 0.9,
    });
    const silicon3P = sliceCutoutSpriteCell(weaponImg, 2, 2, 1, 0, 320, {
      insetPx: 16,
      whiteThreshold: 234,
      maxChroma: 28,
      centerVertical: true,
      fillHeightRatio: 0.9,
    });
    const hammer3P = sliceCutoutSpriteCell(itemsImg, 2, 2, 0, 0, 320, {
      insetPx: 16,
      whiteThreshold: 234,
      maxChroma: 28,
      centerVertical: true,
      fillHeightRatio: 0.9,
    });
    const staff3P = sliceCutoutSpriteCell(itemsImg, 2, 2, 1, 0, 320, {
      insetPx: 16,
      whiteThreshold: 234,
      maxChroma: 28,
      centerVertical: true,
      fillHeightRatio: 0.9,
    });
    const mug3P = sliceCutoutSpriteCell(itemsImg, 2, 2, 0, 1, 300, {
      insetPx: 16,
      whiteThreshold: 234,
      maxChroma: 28,
      centerVertical: true,
      fillHeightRatio: 0.86,
    });
    const potion3P = sliceCutoutSpriteCell(itemsImg, 2, 2, 1, 1, 300, {
      insetPx: 16,
      whiteThreshold: 234,
      maxChroma: 28,
      centerVertical: true,
      fillHeightRatio: 0.86,
    });

    const items3P: Record<Exclude<HeldItemId, 'none'>, HTMLCanvasElement> = {
      gothic_sword: sword3P,
      silicon_blade: silicon3P,
      forge_hammer: hammer3P,
      silicon_staff: staff3P,
      mead_mug: mug3P,
      health_potion: potion3P,
    };

    const sword1P = sliceCutoutSpriteCell(weaponImg, 2, 2, 0, 1, 460, {
      insetPx: 16,
      whiteThreshold: 234,
      maxChroma: 28,
      baselineRatio: 0.99,
      fillHeightRatio: 0.94,
    });
    const silicon1P = sliceCutoutSpriteCell(weaponImg, 2, 2, 1, 1, 460, {
      insetPx: 16,
      whiteThreshold: 234,
      maxChroma: 28,
      baselineRatio: 0.99,
      fillHeightRatio: 0.94,
    });

    // For Hammer, Staff, Mead Mug & Potion in 1st-Person, render crisp 460px viewmodel
    const items1P: Record<Exclude<HeldItemId, 'none'>, HTMLCanvasElement> = {
      gothic_sword: sword1P,
      silicon_blade: silicon1P,
      forge_hammer: hammer3P,
      silicon_staff: staff3P,
      mead_mug: mug3P,
      health_potion: potion3P,
    };

    // Slice 2x2 NPC Chibis (all standing with open outstretched hand at matching height!)
    const npcBodies: Record<NpcRole, HTMLCanvasElement> = {
      barkeep: sliceCutoutSpriteCell(npcsImg, 2, 2, 0, 0, 440, {
        insetPx: 8,
        whiteThreshold: 234,
        maxChroma: 28,
        baselineRatio: 0.93,
        fillHeightRatio: 0.82,
      }),
      blacksmith: sliceCutoutSpriteCell(npcsImg, 2, 2, 1, 0, 440, {
        insetPx: 8,
        whiteThreshold: 234,
        maxChroma: 28,
        baselineRatio: 0.93,
        fillHeightRatio: 0.82,
      }),
      alchemist: sliceCutoutSpriteCell(npcsImg, 2, 2, 0, 1, 440, {
        insetPx: 8,
        whiteThreshold: 234,
        maxChroma: 28,
        baselineRatio: 0.93,
        fillHeightRatio: 0.82,
      }),
      conductor: sliceCutoutSpriteCell(npcsImg, 2, 2, 1, 1, 440, {
        insetPx: 8,
        whiteThreshold: 234,
        maxChroma: 28,
        baselineRatio: 0.93,
        fillHeightRatio: 0.82,
      }),
    };

    cachedAtlas = {
      baseFrames,
      walk8Frames,
      armorPlates,
      armorCapes,
      items3P,
      items1P,
      npcBodies,
    };
    return cachedAtlas;
  });

  return atlasPromise;
}

export function getCachedLayeredAtlas(): SharedLayeredAtlas | null {
  return cachedAtlas;
}

/**
 * Draws ANY equipped item/weapon locked 100% onto the computed hand socket!
 */
function drawItemAtHandSocket(
  ctx: CanvasRenderingContext2D,
  atlas: SharedLayeredAtlas,
  itemId: HeldItemId,
  socket: { x: number; y: number; rot: number; scale: number },
) {
  if (itemId === 'none') return;
  const itemImg = atlas.items3P[itemId];
  if (!itemImg) return;
  const spec = HELD_ITEMS[itemId];

  ctx.save();
  ctx.translate(socket.x, socket.y);
  ctx.rotate(socket.rot + spec.baseRotOffset);
  const s = spec.drawScale * socket.scale;
  ctx.scale(s, s);
  ctx.drawImage(
    itemImg,
    -itemImg.width * spec.gripX,
    -itemImg.height * spec.gripY,
  );
  ctx.restore();
}

/**
 * Composites ALL layers of our 8-direction Chibi onto a 512x512 canvas so body, armor, cape,
 * and ANY hand-attached item form ONE unified, 100% hand-synchronized figure across all 8 faces!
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
  const grid = spec.sheet === 'walk8' ? atlas.walk8Frames : atlas.baseFrames;
  const baseFrame = grid[spec.row]?.[spec.col] ?? atlas.baseFrames[0][0];
  if (!baseFrame) return;

  const armorPlace = selectArmorLayerPlacement(params.direction);
  const handSocket = computeHandSocket(
    params.direction,
    params.animState,
    spec.animPhase8,
    params.animTime,
    params.attackCombo,
    params.attackProgress,
  );

  const hasArmor = params.appearance.armorId === 'gothic_plate';
  const itemId = params.appearance.weaponId;
  const isMoving =
    params.animState === 'walk' || params.animState === 'run' || params.animState === 'dash';

  const capeSwayRad =
    Math.sin(params.animTime * (isMoving ? 10.5 : 3.4) + params.gaitPhase * 0.5) *
      (isMoving ? 0.14 : 0.045) +
    (params.animState === 'dash' ? 0.24 : isMoving ? 0.09 : 0);
  const capeStretchY = 1 + Math.sin(params.animTime * 6.5) * (isMoving ? 0.05 : 0.015);
  const plateBounceY =
    Math.sin(params.animTime * 3.1 - 0.5) * 2.2 +
    (isMoving ? -Math.abs(Math.sin(params.gaitPhase - 0.35)) * 5.2 : 0);

  const pivotX = W * 0.5;
  const pivotY = H * 0.92;
  const baseDrawSize = 456;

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

    // BACK HAND ITEM (when facing away in N/NE/NW so sword/staff sits naturally behind shoulder!)
    if (itemId !== 'none' && handSocket.zOrder === 'back') {
      drawItemAtHandSocket(ctx, atlas, itemId, handSocket);
    }

    // LAYER 1: Independent Back Cape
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

    // LAYER 2: Standardized 8-Direction Unarmored Chibi Base Body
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

    // LAYER 3: Independent Gothic Plate Armor Torso + Pauldrons + Belt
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

    // LAYER 4: Independent Over-Back Crimson Cape (in N, NE, NW)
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

    // LAYER 5: FRONT HAND ITEM (locked 100% onto moving hand socket!)
    if (itemId !== 'none' && handSocket.zOrder === 'front') {
      drawItemAtHandSocket(ctx, atlas, itemId, handSocket);
    }

    ctx.restore();
  };

  if (params.animState === 'dash') {
    drawUnifiedStack(0.3, spec.flipX ? 28 : -28);
  }
  drawUnifiedStack(1.0, 0);
}

/**
 * Composites an illustrated 2D Chibi NPC with their assigned item 100% locked onto their
 * outstretched right hand, gently breathing & bobbing together as one unified figure!
 */
export function compositeNpcWithHandItem(
  ctx: CanvasRenderingContext2D,
  atlas: SharedLayeredAtlas,
  role: NpcRole,
  heldItem: HeldItemId,
  elapsed: number,
  seedPhase = 0,
): void {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  ctx.clearRect(0, 0, W, H);

  const body = atlas.npcBodies[role];
  if (!body) return;

  const breath = Math.sin(elapsed * 2.6 + seedPhase);
  const bobPx = breath * 2.6;
  const pivotX = W * 0.5;
  const pivotY = H * 0.92;
  const drawSize = 456;

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(pivotX, pivotY + bobPx);
  ctx.scale(1 + breath * 0.01, 1 - breath * 0.012);

  // NPC body
  ctx.drawImage(body, -drawSize * 0.5, -drawSize * 0.93, drawSize, drawSize);

  // Synchronized item locked directly onto the NPC's outstretched right palm!
  if (heldItem !== 'none') {
    const handX = role === 'alchemist' ? 116 : role === 'conductor' ? 118 : 122;
    const handY = role === 'barkeep' ? -156 : role === 'blacksmith' ? -158 : -144;
    drawItemAtHandSocket(ctx, atlas, heldItem, {
      x: handX,
      y: handY + breath * 2.5,
      rot: Math.sin(elapsed * 2.6 + seedPhase - 0.4) * 0.09,
      scale: 0.96,
    });
  }

  ctx.restore();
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

export function makeNameTagTexture(label: string, accentColor = '#e63946'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 420;
  c.height = 58;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 420, 58);

  const cleanLabel = label.slice(0, 34);
  ctx.font = '700 18px "JetBrains Mono", monospace';
  const measured = ctx.measureText(cleanLabel).width;
  const boxW = Math.min(404, Math.max(180, Math.ceil(measured) + 34));
  const boxX = (420 - boxW) * 0.5;

  ctx.fillStyle = 'rgba(18, 16, 24, 0.88)';
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(boxX, 9, boxW, 40, 7);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fffdf8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(cleanLabel, 210, 30, boxW - 22);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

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

  let nameMesh: THREE.Mesh | null = null;
  let nameTex: THREE.CanvasTexture | null = null;
  let currentLabel = '';

  const setNameTag = (label: string) => {
    if (!label || label === currentLabel) return;
    currentLabel = label;
    if (nameTex) nameTex.dispose();
    nameTex = makeNameTagTexture(label);
    if (!nameMesh) {
      const geo = new THREE.PlaneGeometry(2.05, 0.42);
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
  let lastPoseKey = '';
  let lastCompositeMs = 0;

  return {
    group,
    setNameTag,
    update: (player, direction, camera, groundY, appearance, visible) => {
      group.visible = visible;
      if (!visible) return;

      const atlas = getCachedLayeredAtlas();
      // Re-compositing a 512x512 canvas every frame per actor is the most expensive part
      // of drawing players. Redraw immediately when the pose/look changes, otherwise cap
      // idle redraws at ~30fps (cape/gait animation is smooth well below that).
      const nowMs = performance.now();
      const poseKey = `${direction}|${player.animState}|${player.attackCombo}|${appearance.armorId}|${appearance.weaponId}|${appearance.hairTone}|${appearance.eyeTone}|${atlas ? 1 : 0}`;
      const needsComposite = poseKey !== lastPoseKey || nowMs - lastCompositeMs >= 33;
      if (atlas && needsComposite) {
        lastPoseKey = poseKey;
        lastCompositeMs = nowMs;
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
