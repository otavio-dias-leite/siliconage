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
import { crossfadeWeight, damp } from './Smoothing';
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
  void mirror;
  const plateBounce =
    Math.sin(params.animTime * 3.1 - 0.5) * 2.2 +
    (isMoving ? -Math.abs(Math.sin(params.gaitPhase - 0.35)) * 5.2 : 0);


  const drawStack = (alpha: number, offsetX: number) => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    // Sem bob/inclinação/esticada: a animação é só o ciclo 1x3 nos
    // eixos sincronizados da sheet (nada de tremida artificial).
    ctx.translate(W * 0.5 + offsetX, H * 0.92);
    ctx.scale(params.scaleX, params.scaleY);

    // Capa (equipamento): camada própria atrás da base — desligada até
    // existir a arte em camadas nos mesmos eixos (PlayerLayers).
    void isLayerEnabled('cape');

    // Item de mão: desligado nesta fase (base sem nada).
    if (isLayerEnabled('hand-item-back')) drawHandItemLayer(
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

    if (isLayerEnabled('hand-item-front')) drawHandItemLayer(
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

/**
 * Cache global de frames compostos (direção x frame x aparência):
 * cada pose é desenhada uma vez e reutilizada por player local e
 * remotos — nada de recompor canvas 512 a cada frame (era o gargalo
 * que limitava a animação a ~30fps). Troca de frame vira só troca de
 * textura + crossfade leve entre dois meshes.
 */
const frameTextureCache = new Map<string, THREE.CanvasTexture>();

function cachedFrameTexture(
  key: string,
  render: (ctx: CanvasRenderingContext2D) => boolean,
): THREE.CanvasTexture | null {
  const hit = frameTextureCache.get(key);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  if (!render(ctx)) return null; // sheet ainda carregando: tenta depois
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  if (frameTextureCache.size > 160) {
    const oldest = frameTextureCache.keys().next().value;
    if (oldest) {
      frameTextureCache.get(oldest)?.dispose();
      frameTextureCache.delete(oldest);
    }
  }
  frameTextureCache.set(key, tex);
  return tex;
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
    opts?: { topDown?: boolean; fallT?: number; flash?: boolean; dt?: number },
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
  // Dois meshes: atual + anterior em crossfade leve (70ms) — troca de
  // frame/direção/idle sem corte seco e sem borrar o frame final.
  const makeSpriteMesh = (renderOrder: number) => {
    const mat = new THREE.MeshBasicMaterial({
      transparent: true,
      alphaTest: 0.02,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(spriteGeo, mat);
    mesh.rotation.order = 'YXZ';
    mesh.renderOrder = renderOrder;
    mesh.visible = false;
    group.add(mesh);
    return mesh;
  };
  const prevMesh = makeSpriteMesh(2);
  const spriteMesh = makeSpriteMesh(3);
  const spriteMat = spriteMesh.material as THREE.MeshBasicMaterial;
  const prevMat = prevMesh.material as THREE.MeshBasicMaterial;

  let nameMesh: THREE.Mesh | null = null;
  let nameTex: THREE.CanvasTexture | null = null;
  let currentLabel = '';
  let nameVisibleWanted = true;
  let plateScale = 1;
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
      nameMesh.visible = nameVisibleWanted;
      group.add(nameMesh);
    } else {
      (nameMesh.material as THREE.MeshBasicMaterial).map = nameTex;
      (nameMesh.material as THREE.MeshBasicMaterial).needsUpdate = true;
    }
  };
  if (initialNameTag) setNameTag(initialNameTag);

  const camPos = new THREE.Vector3();
  const camDir = new THREE.Vector3();
  let currentKey = '';
  let fadeElapsed = 1;

  return {
    group,
    setNameTag,
    setNameTagVisible: (visible: boolean) => {
      nameVisibleWanted = visible;
      if (nameMesh) nameMesh.visible = visible;
    },
    update: (player, direction, camera, groundY, appearance, visible, opts) => {
      group.visible = visible;
      if (!visible) return;
      const topDown = !!opts?.topDown;
      const dt = Math.min(0.05, Math.max(0, opts?.dt ?? 1 / 60));
      const fallT = Math.max(0, Math.min(1, opts?.fallT ?? 0));
      const atlas = getCachedLayeredAtlas();

      // Frame atual (8 frames andando / neutro parado) via cache.
      const ref = playerBaseFrameRef(direction, player.animState, player.gaitPhase);
      const key =
        `${direction}|${ref.sheet}|${ref.col},${ref.row}|${ref.flipX ? 'f' : ''}` +
        `|${player.animState === 'dash' ? 'dash' : 'std'}|${topDown ? 'td' : 'hz'}` +
        `|${appearance.armorId}|${appearance.weaponId}|${appearance.hairTone}`;
      if (key !== currentKey) {
        const tex = cachedFrameTexture(key, (ctx) => {
          const entry = playerAsset();
          const bodyReady = entry
            ? topDown
              ? !!spriteCanvasFor(entry, direction, true)
              : !!spriteCanvasForRef(ref)
            : false;
          if (!bodyReady) return false;
          compositeLayeredChibi(ctx, atlas, {
            direction,
            animState: player.animState,
            gaitPhase: player.gaitPhase,
            animTime: player.animTime,
            attackCombo: player.attackCombo,
            attackProgress: -1,
            // Squash/stretch vai no mesh, não no canvas: frame cacheável.
            scaleX: 1,
            scaleY: 1,
            appearance,
            topDown,
          });
          return true;
        });
        if (tex) {
          if (spriteMat.map && spriteMesh.visible) {
            prevMat.map = spriteMat.map;
            prevMat.needsUpdate = true;
            prevMesh.visible = true;
            fadeElapsed = 0;
          }
          spriteMat.map = tex;
          spriteMat.needsUpdate = true;
          spriteMesh.visible = true;
          currentKey = key;
        }
      }
      fadeElapsed += dt;
      const fadeW = crossfadeWeight(fadeElapsed, 0.07);
      prevMat.opacity = (1 - fadeW) * 0.8;
      if (fadeW >= 1) prevMesh.visible = false;

      group.position.set(player.x, groundY, player.z);
      const lift = Math.max(0, player.y - groundY);
      const baseOpacity = 1 - fallT * 0.25;
      spriteMat.color.setHex(opts?.flash ? 0xff8888 : 0xffffff);
      prevMat.color.copy(spriteMat.color);
      spriteMat.opacity = baseOpacity;
      prevMat.opacity *= baseOpacity;

      const shadowScale = Math.max(0.42, 1 - lift * 0.14);
      shadowMesh.position.y = 0.035;
      shadowMesh.scale.set(shadowScale, 1, shadowScale);
      shadowMat.opacity = Math.max(0.24, 0.7 - lift * 0.12);

      // Billboard estável: yaw vem da direção da câmera (independente
      // da animação e da proximidade — placa não gira/tomba de perto).
      camera.getWorldPosition(camPos);
      camera.getWorldDirection(camDir);
      const yawToCamera = Math.atan2(-camDir.x, -camDir.z);
      const distToCamera = Math.hypot(camPos.x - player.x, camPos.z - player.z);
      // Placa com tamanho aparente limitado de perto, suavizado.
      plateScale = damp(
        plateScale,
        Math.min(1.05, Math.max(0.55, distToCamera / 10.5)),
        10,
        dt,
      );

      const applyPose = (mesh: THREE.Mesh) => {
        if (topDown) {
          mesh.position.set(0, 0.06 + lift, 0);
          mesh.rotation.set(-Math.PI / 2, Math.PI + player.facingAngle, 0);
        } else {
          mesh.position.set(0, lift - fallT * 0.1, 0);
          mesh.rotation.set(-fallT * (Math.PI / 2) * 0.92, yawToCamera, 0);
        }
        mesh.scale.set(player.scaleX, player.scaleY, 1);
      };
      applyPose(spriteMesh);
      applyPose(prevMesh);

      if (nameMesh) {
        nameMesh.visible = nameVisibleWanted;
        if (topDown) {
          const fx = Math.sin(player.facingAngle);
          const fz = Math.cos(player.facingAngle);
          nameMesh.position.set(fx * 1.9, 0.1 + lift, fz * 1.9);
          nameMesh.rotation.set(-Math.PI / 2, Math.PI + player.facingAngle, 0);
        } else {
          nameMesh.position.set(0, lift + 2.92 - fallT * 1.6, 0);
          nameMesh.rotation.set(0, yawToCamera, 0);
        }
        nameMesh.scale.setScalar(plateScale);
      }
    },
    dispose: () => {
      spriteGeo.dispose();
      spriteMat.dispose();
      prevMat.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      if (nameMesh) {
        nameMesh.geometry.dispose();
        (nameMesh.material as THREE.Material).dispose();
      }
      if (nameTex) nameTex.dispose();
    },
  };
}
