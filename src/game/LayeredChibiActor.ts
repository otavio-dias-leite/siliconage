import * as THREE from 'three';
import {
  anchorOf,
  gripAngleOf,
  gripOf,
  heldItemAsset,
  npcAsset,
  onCatalogSheetLoaded,
  playerAsset,
  scaleOf,
  spriteCanvasFor,
  spriteCanvasForRef,
} from './CatalogSprites';
import type { Direction8 } from './Direction8';
import { isLayerEnabled, playerBaseFrameRef } from './PlayerLayers';
import {
  handItemTransform,
  handNeedsMirror,
  topDownHandItemTransform,
} from './HandItem';
import { HELD_ITEMS } from './ItemCatalog';
import { selectChibiFrameSpec } from './TilesetSlicer';
import type {
  CharacterAppearance,
  ChibiAnimState,
  HeldItemId,
  NpcRole,
  PlayerState,
  SpriteDirection,
} from './types';

// Sem legado no ator: corpo, NPCs, item de mão e equipamento (armadura)
// vêm todos do manifesto novo. O "atlas" mantém só os canvases 1P do item
// de mão (sprite só do item, sem mão) p/ o overlay de 1ª pessoa da UI,
// que sincroniza sway/arco do ataque por cima.
export interface SharedLayeredAtlas {
  items1P: Record<Exclude<HeldItemId, 'none'>, HTMLCanvasElement>;
}

const ITEM_1P_IDS: Array<Exclude<HeldItemId, 'none'>> = [
  'gothic_sword',
  'silicon_blade',
  'forge_hammer',
  'silicon_staff',
  'mead_mug',
  'health_potion',
];

let cachedAtlas: SharedLayeredAtlas | null = null;

export function loadSharedLayeredAtlas(): Promise<SharedLayeredAtlas> {
  if (cachedAtlas) return Promise.resolve(cachedAtlas);
  const items1P = {} as SharedLayeredAtlas['items1P'];
  for (const id of ITEM_1P_IDS) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    items1P[id] = canvas;
  }
  const paint = () => {
    for (const id of ITEM_1P_IDS) {
      const entry = heldItemAsset(id);
      if (!entry) continue;
      const cell = spriteCanvasFor(entry, 'S', false);
      if (!cell) continue;
      const ctx = items1P[id].getContext('2d')!;
      ctx.clearRect(0, 0, 512, 512);
      ctx.drawImage(cell, 0, 0);
    }
  };
  paint();
  onCatalogSheetLoaded(paint);
  cachedAtlas = { items1P };
  return Promise.resolve(cachedAtlas);
}

export function getCachedLayeredAtlas(): SharedLayeredAtlas | null {
  return cachedAtlas;
}

/**
 * Camada do ITEM DE MÃO (espada etc.): sprite só do item, sem mão
 * desenhada, sincronizado com a mão — posição/rotação/direção/animação
 * via HandItem + grip do manifesto. Trocar de item troca só esta camada.
 */
function drawHandItemLayer(
  ctx: CanvasRenderingContext2D,
  itemId: HeldItemId,
  direction: Direction8,
  topDown: boolean,
  anim: {
    animState: ChibiAnimState;
    animPhase8: number;
    animTime: number;
    attackCombo: number;
    attackProgress: number;
  },
  zOrderWanted: 'front' | 'back',
  socketProfile: 'base' | 'catalog' = 'catalog',
): void {
  if (itemId === 'none') return;
  const entry = heldItemAsset(itemId);
  if (!entry) return;
  const spec = HELD_ITEMS[itemId];
  const grip = gripOf(entry) ?? [spec.gripX, spec.gripY];
  const common = {
    animState: anim.animState,
    animPhase8: anim.animPhase8,
    animTime: anim.animTime,
    attackCombo: anim.attackCombo,
    attackProgress: anim.attackProgress,
    grip,
    gripAngle: gripAngleOf(entry),
    drawScale: spec.drawScale,
    baseRotOffset: spec.baseRotOffset,
  };
  const transform = topDown
    ? topDownHandItemTransform(common)
    : handItemTransform({
        ...common,
        direction,
        mirroredHand: handNeedsMirror(direction),
      });
  if (transform.zOrder !== zOrderWanted) return;
  const canvas = spriteCanvasFor(entry, direction, topDown);
  if (!canvas) return;
  const size = 360 * transform.scale * scaleOf(entry);
  ctx.save();
  ctx.translate(transform.x, transform.y);
  ctx.rotate(transform.rot);
  ctx.drawImage(
    canvas,
    transform.drawOffsetX * size,
    transform.drawOffsetY * size,
    size,
    size,
  );
  ctx.restore();
}

function drawPlaceholderBody(ctx: CanvasRenderingContext2D, size: number): void {
  // Arte ainda carregando/ausente: silhueta chibi p/ nunca ficar invisível.
  ctx.save();
  ctx.fillStyle = '#2a2438';
  ctx.strokeStyle = '#e63946';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.ellipse(0, -size * 0.62, size * 0.2, size * 0.24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, -size * 0.24, size * 0.17, size * 0.24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export interface CompositeChibiParams {
  direction: SpriteDirection;
  animState: ChibiAnimState;
  gaitPhase: number;
  animTime: number;
  attackCombo: number;
  attackProgress: number;
  scaleX: number;
  scaleY: number;
  appearance: CharacterAppearance;
  topDown?: boolean;
}

/**
 * Compõe o personagem em camadas (docs/CAMADAS.md, PlayerLayers.ts):
 * capa (desligada) -> item de mão atrás -> BASE (player base aprovado,
 * 8 direções 1x3, oeste por flip) -> armadura (desligada) -> item de
 * mão na frente sincronizado com a mão. Vale p/ player local e remote
 * players (weaponId da presença).
 */
export function compositeLayeredChibi(
  ctx: CanvasRenderingContext2D,
  atlas: SharedLayeredAtlas | null,
  params: CompositeChibiParams,
): void {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  ctx.clearRect(0, 0, W, H);
  const direction = params.direction as Direction8;
  const topDown = !!params.topDown;
  const spec = selectChibiFrameSpec(
    params.direction,
    params.animState,
    params.gaitPhase,
    params.animTime,
    params.attackCombo,
    params.attackProgress,
  );
  const isMoving =
    params.animState === 'walk' ||
    params.animState === 'run' ||
    params.animState === 'dash';
  const anim = {
    animState: params.animState,
    animPhase8: spec.animPhase8,
    animTime: params.animTime,
    attackCombo: params.attackCombo,
    attackProgress: params.attackProgress,
  };

  const entry = playerAsset();
  let bodyCanvas: HTMLCanvasElement | null = null;
  if (entry) {
    // Camada base 1x3: andando passo/meio/passo/meio, parado = meio.
    bodyCanvas = topDown
      ? spriteCanvasFor(entry, direction, topDown)
      : spriteCanvasForRef(
          playerBaseFrameRef(direction, params.animState, params.gaitPhase),
        );
  }
  const anchor = entry ? anchorOf(entry) : { x: 0.5, y: 0.95 };
  const bodySize = 456 * (entry ? scaleOf(entry) : 1);

  const hasArmor = params.appearance.armorId === 'gothic_plate';
  const mirror = handNeedsMirror(direction) ? -1 : 1;
  const plateBounce =
    Math.sin(params.animTime * 3.1 - 0.5) * 2.2 +
    (isMoving ? -Math.abs(Math.sin(params.gaitPhase - 0.35)) * 5.2 : 0);

  const hairFilter =
    params.appearance.hairTone === 'crimson'
      ? 'hue-rotate(-14deg) saturate(1.18)'
      : params.appearance.hairTone === 'ash'
        ? 'saturate(0.75) brightness(1.06)'
        : params.appearance.hairTone === 'ivory'
          ? 'contrast(0.95) brightness(1.12)'
          : 'none';

  const drawStack = (alpha: number, offsetX: number) => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.translate(W * 0.5 + offsetX, H * 0.92 + (topDown ? 0 : spec.bobPx));
    if (!topDown) ctx.rotate(spec.leanRad * mirror);
    ctx.scale(params.scaleX * spec.stretchX, params.scaleY * spec.stretchY);

    // Capa (equipamento): camada própria atrás da base — desligada até
    // existir a arte em camadas nos mesmos eixos (PlayerLayers).
    void isLayerEnabled('cape');

    // Item de mão atrás do corpo (costas/diagonal de costas).
    drawHandItemLayer(
      ctx,
      params.appearance.weaponId,
      direction,
      topDown,
      anim,
      'back',
      'base',
    );

    // Camada base: player.base do manifesto (camisa/calça simples).
    if (bodyCanvas) {
      ctx.save();
      if (hairFilter !== 'none' && !topDown) ctx.filter = hairFilter;
      ctx.drawImage(
        bodyCanvas,
        -bodySize * anchor.x,
        -bodySize * anchor.y,
        bodySize,
        bodySize,
      );
      ctx.restore();
    } else {
      drawPlaceholderBody(ctx, bodySize);
    }

    // Armadura (equipamento): camada própria sobre a base, nos mesmos
    // eixos/animação — desligada nesta fase (player só com a base); o
    // dado armorId continua salvo p/ ligar depois sem refazer nada.
    void isLayerEnabled('armor');
    void hasArmor;
    void plateBounce;

    // Item de mão na frente, sincronizado com a mão.
    drawHandItemLayer(
      ctx,
      params.appearance.weaponId,
      direction,
      topDown,
      anim,
      'front',
      'base',
    );
    ctx.restore();
  };

  if (params.animState === 'dash') drawStack(0.3, mirror * -28);
  drawStack(1, 0);
}

/**
 * NPC chibi do catálogo (npc.taverneiro/ferreiro/alquimista/guerreiro/
 * velha/mago) + item de mão sincronizado. `direction`/`topDown` opcionais
 * p/ o mundo; o retrato do diálogo usa frente (S).
 */
export function compositeNpcWithHandItem(
  ctx: CanvasRenderingContext2D,
  _atlas: SharedLayeredAtlas | null,
  role: NpcRole,
  heldItem: HeldItemId,
  elapsed: number,
  seedPhase = 0,
  npcId?: string,
  view?: { direction?: Direction8; topDown?: boolean; attackProgress?: number },
): void {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  ctx.clearRect(0, 0, W, H);
  const direction = view?.direction ?? 'S';
  const topDown = !!view?.topDown;
  const entry = npcAsset(npcId ?? role, role);
  const breath = Math.sin(elapsed * 2.6 + seedPhase);
  const bodySize = 456 * (entry ? scaleOf(entry) : 1);
  const anchor = entry ? anchorOf(entry) : { x: 0.5, y: 0.95 };
  const attacking = (view?.attackProgress ?? -1) >= 0;
  const anim = {
    animState: (attacking ? 'attack' : 'idle') as ChibiAnimState,
    animPhase8: Math.floor((elapsed * 2.8) % 8),
    animTime: elapsed + seedPhase,
    attackCombo: 1,
    attackProgress: view?.attackProgress ?? -1,
  };

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(W * 0.5, H * 0.92 + (topDown ? 0 : breath * 2.6));
  ctx.scale(1 + breath * 0.01, 1 - breath * 0.012);
  drawHandItemLayer(ctx, heldItem, direction, topDown, anim, 'back');
  const bodyCanvas = entry ? spriteCanvasFor(entry, direction, topDown) : null;
  if (bodyCanvas) {
    ctx.drawImage(
      bodyCanvas,
      -bodySize * anchor.x,
      -bodySize * anchor.y,
      bodySize,
      bodySize,
    );
  } else {
    drawPlaceholderBody(ctx, bodySize);
  }
  drawHandItemLayer(ctx, heldItem, direction, topDown, anim, 'front');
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
    opts?: { topDown?: boolean; fallT?: number; flash?: boolean },
  ) => void;
  setNameTag: (name: string) => void;
  setNameTagVisible: (visible: boolean) => void;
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
  void loadSharedLayeredAtlas();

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
  spriteMesh.rotation.order = 'YXZ';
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
      nameMesh.rotation.order = 'YXZ';
      nameMesh.position.y = 2.95;
      nameMesh.renderOrder = 5;
      group.add(nameMesh);
    } else {
      (nameMesh.material as THREE.MeshBasicMaterial).map = nameTex;
      (nameMesh.material as THREE.MeshBasicMaterial).needsUpdate = true;
    }
  };
  if (initialNameTag) setNameTag(initialNameTag);

  const camPos = new THREE.Vector3();
  let lastPoseKey = '';
  let lastCompositeMs = 0;

  return {
    group,
    setNameTag,
    setNameTagVisible: (visible: boolean) => { if (nameMesh) nameMesh.visible = visible; },
    update: (player, direction, camera, groundY, appearance, visible, opts) => {
      group.visible = visible;
      if (!visible) return;
      const topDown = !!opts?.topDown;
      const fallT = Math.max(0, Math.min(1, opts?.fallT ?? 0));
      const atlas = getCachedLayeredAtlas();
      const nowMs = performance.now();
      const poseKey = `${direction}|${player.animState}|${player.attackCombo}|${appearance.armorId}|${appearance.weaponId}|${appearance.hairTone}|${topDown ? 'td' : 'side'}|${atlas ? 1 : 0}`;
      if (poseKey !== lastPoseKey || nowMs - lastCompositeMs >= 33) {
        lastPoseKey = poseKey;
        lastCompositeMs = nowMs;
        const attackProgress =
          player.animState === 'attack'
            ? Math.min(
                1,
                Math.max(
                  0,
                  1 - player.attackTimer / Math.max(0.01, player.attackDuration),
                ),
              )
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
          topDown,
        });
        texture.needsUpdate = true;
      }

      group.position.set(player.x, groundY, player.z);
      const lift = Math.max(0, player.y - groundY);
      spriteMat.color.setHex(opts?.flash ? 0xff8888 : 0xffffff);
      spriteMat.opacity = 1 - fallT * 0.25;

      const shadowScale = Math.max(0.42, 1 - lift * 0.14);
      shadowMesh.position.y = 0.035;
      shadowMesh.scale.set(shadowScale, 1, shadowScale);
      shadowMat.opacity = Math.max(0.24, 0.7 - lift * 0.12);

      camera.getWorldPosition(camPos);
      const yawToCamera = Math.atan2(camPos.x - player.x, camPos.z - player.z);
      if (topDown) {
        // 8 superiores: sprite deitado, cabeça apontando p/ onde está virado.
        spriteMesh.position.set(0, 0.06 + lift, 0);
        spriteMesh.rotation.set(-Math.PI / 2, Math.PI + player.facingAngle, 0);
        if (nameMesh) {
          const fx = Math.sin(player.facingAngle);
          const fz = Math.cos(player.facingAngle);
          nameMesh.position.set(fx * 1.9, 0.1 + lift, fz * 1.9);
          nameMesh.rotation.set(-Math.PI / 2, Math.PI + player.facingAngle, 0);
        }
      } else {
        // Morte: cai para trás (fallT 0->1) antes do respawn.
        spriteMesh.position.set(0, lift - fallT * 0.1, 0);
        spriteMesh.rotation.set(-fallT * (Math.PI / 2) * 0.92, yawToCamera, 0);
        if (nameMesh) {
          nameMesh.position.set(0, lift + 2.92 - fallT * 1.6, 0);
          nameMesh.rotation.set(0, yawToCamera, 0);
        }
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
