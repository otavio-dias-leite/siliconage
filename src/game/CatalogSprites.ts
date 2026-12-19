import * as THREE from 'three';
import decorationsSheet from '../assets/images/grande/decorations';
import equipmentSheet from '../assets/images/grande/equipment';
import establishmentsSheet from '../assets/images/grande/establishments';
import groundSheet from '../assets/images/grande/ground';
import npcsSheet from '../assets/images/grande/npcs';
import baseHorizonteSheet from '../assets/images/grande/basehorizonte';
import propsSheet from '../assets/images/grande/props';
import slimesSheet from '../assets/images/grande/slimes';
import vehiclesSheet from '../assets/images/grande/vehicles';
import weaponsSheet from '../assets/images/grande/weapons';
import * as catalog from './catalog/assets';
import type { AssetEntry, SpriteRef } from './catalog/assets';
import {
  isMirroredDirection8,
  mirrorDirection8,
  type Direction8,
} from './Direction8';
import { loadImageElement } from './TilesetSlicer';
import type { HeldItemId, NpcRole, RegionId } from './types';

/**
 * Ponte ENGINE <-> manifesto de arte (src/game/catalog/assets.ts, frente arte).
 *
 * Contrato: `sprite.sheet` é o nome do módulo em
 * src/assets/images/grande/<sheet>.ts (data URI WebP transparente em
 * grade cols x rows); o recorte é col/row/cols/rows do SpriteRef. Cada AssetEntry pode trazer
 * variantes `directions` (8 lados), `topDown` e `topDownDirections`
 * (8 superiores). Se um ID faltar, cai para outro asset do mesmo kind —
 * o jogo nunca quebra por arte faltando; os IDs ausentes são coletados em
 * `catalogMissingIds()` para reporte.
 */

type AnyRecord = Record<string, unknown>;

const missingIds = new Set<string>();
const readyListeners = new Set<() => void>();
const sheetImages = new Map<string, HTMLImageElement | 'loading' | 'error'>();
const cellCanvases = new Map<string, HTMLCanvasElement>();

export function catalogMissingIds(): string[] {
  return [...missingIds];
}

/** Chamado quando uma sheet termina de carregar (p/ redesenhar slots). */
export function onCatalogSheetLoaded(cb: () => void): () => void {
  readyListeners.add(cb);
  return () => readyListeners.delete(cb);
}

function allEntries(): AssetEntry[] {
  try {
    const list = (catalog as AnyRecord).ASSET_CATALOG;
    if (Array.isArray(list)) return list as AssetEntry[];
    if (list && typeof list === 'object') {
      return Object.values(list as AnyRecord) as AssetEntry[];
    }
  } catch {
    /* manifesto indisponível: segue com fallbacks */
  }
  return [];
}

export function assetById(id: string): AssetEntry | null {
  try {
    const getAsset = (catalog as AnyRecord).getAsset as
      | ((assetId: string) => AssetEntry | undefined)
      | undefined;
    const found = getAsset?.(id);
    if (found) return found;
  } catch {
    /* getAsset pode lançar p/ ID desconhecido */
  }
  const byId = (catalog as AnyRecord).ASSETS_BY_ID as
    | Record<string, AssetEntry>
    | undefined;
  if (byId?.[id]) return byId[id];
  return allEntries().find((e) => e.id === id) ?? null;
}

export function assetsOfKind(kind: string): AssetEntry[] {
  try {
    const byKind = (catalog as AnyRecord).assetsByKind as
      | ((k: string) => AssetEntry[])
      | undefined;
    const found = byKind?.(kind);
    if (Array.isArray(found) && found.length > 0) return found;
  } catch {
    /* kind desconhecido no manifesto */
  }
  const entries = allEntries();
  const byKindField = entries.filter(
    (e) => String((e as unknown as AnyRecord).kind) === kind,
  );
  if (byKindField.length > 0) return byKindField;
  return entries.filter((e) => e.id.startsWith(`${kind}.`));
}

/**
 * Resolve o primeiro candidato existente; se nenhum existir, usa um asset
 * do mesmo kind (rodando por `variant` p/ variedade) e registra a falta.
 */
export function resolveAsset(
  candidates: string[],
  kind: string,
  variant = 0,
): AssetEntry | null {
  for (const id of candidates) {
    const entry = assetById(id);
    if (entry) return entry;
  }
  for (const id of candidates) missingIds.add(id);
  const pool = assetsOfKind(kind);
  if (pool.length === 0) return null;
  return pool[Math.abs(variant) % pool.length];
}

function isSpriteRef(value: unknown): value is SpriteRef {
  return (
    !!value &&
    typeof value === 'object' &&
    typeof (value as AnyRecord).sheet === 'string'
  );
}

/** directions/topDown podem vir como SpriteRef, Record<Direction8,SpriteRef> ou array. */
function pickRef(value: unknown, dir: Direction8): SpriteRef | null {
  if (!value) return null;
  if (isSpriteRef(value)) return value;
  if (Array.isArray(value)) {
    const order: Direction8[] = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'];
    const ref = value[order.indexOf(dir)];
    return isSpriteRef(ref) ? ref : null;
  }
  if (typeof value === 'object') {
    const ref = (value as AnyRecord)[dir];
    return isSpriteRef(ref) ? ref : null;
  }
  return null;
}

/**
 * SpriteRef certo para a vista: top-down (8 superiores) quando pedido,
 * senão a variante dos 8 lados; lado oeste sem arte espelha o leste.
 */
export function spriteRefFor(
  entry: AssetEntry,
  dir: Direction8,
  topDown = false,
): SpriteRef {
  const e = entry as unknown as AnyRecord;
  if (topDown) {
    const td =
      pickRef(e.topDownDirections, dir) ?? pickRef(e.topDown, dir);
    if (td) return td;
    if (isMirroredDirection8(dir)) {
      const mirrored =
        pickRef(e.topDownDirections, mirrorDirection8(dir)) ??
        pickRef(e.topDown, mirrorDirection8(dir));
      if (mirrored) return { ...mirrored, flipX: !mirrored.flipX };
    }
    // Sem arte superior: deita o sprite lateral (fallback do pedido).
  }
  const side = pickRef(e.directions, dir);
  if (side) return side;
  if (isMirroredDirection8(dir)) {
    const mirrored = pickRef(e.directions, mirrorDirection8(dir));
    if (mirrored) return { ...mirrored, flipX: !mirrored.flipX };
  }
  return entry.sprite;
}

export function anchorOf(entry: AssetEntry): { x: number; y: number } {
  const raw = (entry as unknown as AnyRecord).anchor;
  const anchor = Array.isArray(raw)
    ? { x: raw[0] as number, y: raw[1] as number }
    : (raw as { x?: number; y?: number } | undefined);
  const clamp01 = (v: number | undefined, fallback: number) =>
    typeof v === 'number' && Number.isFinite(v)
      ? Math.max(0, Math.min(1, v))
      : fallback;
  return { x: clamp01(anchor?.x, 0.5), y: clamp01(anchor?.y, 0.95) };
}

/**
 * Grip do item de mão (AssetEntry.grip [x,y] normalizado, ou {x,y}):
 * onde a mão segura dentro do sprite — o sprite é só o item, sem mão.
 */
export function gripOf(entry: AssetEntry): [number, number] | null {
  const grip = (entry as unknown as AnyRecord).grip;
  const clamp01 = (v: unknown) =>
    typeof v === 'number' && Number.isFinite(v)
      ? Math.max(0, Math.min(1, v))
      : null;
  if (Array.isArray(grip) && grip.length >= 2) {
    const x = clamp01(grip[0]);
    const y = clamp01(grip[1]);
    if (x !== null && y !== null) return [x, y];
  }
  if (grip && typeof grip === 'object') {
    const x = clamp01((grip as AnyRecord).x);
    const y = clamp01((grip as AnyRecord).y);
    if (x !== null && y !== null) return [x, y];
  }
  return null;
}

/**
 * Correção de rotação (rad) a partir do gripAngle do manifesto: ele é a
 * direção natural da ponta em graus de tela (0=leste, -90=norte); a mão
 * quer a ponta para cima (-90°) + rotação do socket, então giramos o
 * sprite de (-90° - gripAngle).
 */
export function gripAngleOf(entry: AssetEntry): number {
  const angle = (entry as unknown as AnyRecord).gripAngle;
  if (typeof angle !== 'number' || !Number.isFinite(angle)) return 0;
  return (-90 - angle) * (Math.PI / 180);
}

/** A entrada tem arte própria p/ esta direção/vista (sem espelhar)? */
export function hasDirectionVariant(
  entry: AssetEntry,
  dir: Direction8,
  topDown = false,
): boolean {
  const e = entry as unknown as AnyRecord;
  if (topDown) {
    return !!(pickRef(e.topDownDirections, dir) ?? pickRef(e.topDown, dir));
  }
  return !!pickRef(e.directions, dir);
}

export function scaleOf(entry: AssetEntry): number {
  const scale = (entry as unknown as AnyRecord).scale;
  return typeof scale === 'number' && scale > 0.1 && scale < 6 ? scale : 1;
}

/** Nome da sheet no manifesto -> data URI do módulo da frente arte. */
const SHEET_DATA_URIS: Record<string, string> = {
  decorations: decorationsSheet,
  equipment: equipmentSheet,
  establishments: establishmentsSheet,
  ground: groundSheet,
  npcs: npcsSheet,
  basehorizonte: baseHorizonteSheet,
  props: propsSheet,
  slimes: slimesSheet,
  vehicles: vehiclesSheet,
  weapons: weaponsSheet,
};

/**
 * Sheets fora do bundle principal: só baixam quando alguém pede o sprite
 * (camisa/calça é camada de roupa futura; o jogável é a base sem nada).
 */
const LAZY_SHEETS: Record<string, () => Promise<{ default: string }>> = {
  playerbase: () => import('../assets/images/grande/playerbase'),
  basemanequim: () => import('../assets/images/grande/basemanequim'),
  // Top-down FireRed guardado, sem usar (câmera é horizonte sempre).
  basefirered: () => import('../assets/images/grande/basefirered'),
};

function sheetImage(sheet: string): HTMLImageElement | null {
  const cached = sheetImages.get(sheet);
  if (cached instanceof HTMLImageElement) return cached;
  if (cached) return null;
  sheetImages.set(sheet, 'loading');
  const load = async (): Promise<string> => {
    const lazy = LAZY_SHEETS[sheet];
    if (lazy) return (await lazy()).default;
    return SHEET_DATA_URIS[sheet] ?? sheet;
  };
  load()
    .then((src) => loadImageElement(src))
    .then((img) => {
      sheetImages.set(sheet, img);
      for (const cb of [...readyListeners]) cb();
    })
    .catch(() => sheetImages.set(sheet, 'error'));
  return null;
}

/**
 * Recorta a célula do SpriteRef num canvas quadrado transparente
 * (flipX já aplicado). Null enquanto a sheet carrega — quem desenha
 * tenta de novo no próximo frame / via onCatalogSheetLoaded.
 */
export function spriteCanvasForRef(
  ref: SpriteRef,
  size = 512,
): HTMLCanvasElement | null {
  const key = `${ref.sheet.slice(0, 64)}|${ref.sheet.length}|${ref.cols}x${ref.rows}|${ref.col},${ref.row}|${ref.flipX ? 'f' : ''}|${size}`;
  const cached = cellCanvases.get(key);
  if (cached) return cached;
  const img = sheetImage(ref.sheet);
  if (!img) return null;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cellW = img.naturalWidth / Math.max(1, ref.cols);
  const cellH = img.naturalHeight / Math.max(1, ref.rows);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (ref.flipX) {
    ctx.translate(size, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(
    img,
    ref.col * cellW,
    ref.row * cellH,
    cellW,
    cellH,
    0,
    0,
    size,
    size,
  );
  cellCanvases.set(key, canvas);
  return canvas;
}

export function spriteCanvasFor(
  entry: AssetEntry,
  dir: Direction8,
  topDown = false,
  size = 512,
): HTMLCanvasElement | null {
  return spriteCanvasForRef(spriteRefFor(entry, dir, topDown), size);
}

/** Frames de caminhada 1x3 da base sem nada jogável (oeste com flipX). */
export function playerWalkFrames(dir: Direction8): SpriteRef[] | null {
  const frames = (catalog as AnyRecord).PLAYER_WALK_FRAMES as
    | Partial<Record<Direction8, SpriteRef[]>>
    | undefined;
  const list = frames?.[dir];
  if (Array.isArray(list) && list.length > 0) return list;
  if (isMirroredDirection8(dir)) {
    const mirrored = frames?.[mirrorDirection8(dir)];
    if (Array.isArray(mirrored) && mirrored.length > 0) {
      return mirrored.map((ref) => ({ ...ref, flipX: !ref.flipX }));
    }
  }
  return null;
}

export function playerAsset(): AssetEntry | null {
  return resolveAsset(['player.base-sem-nada'], 'player');
}

/** Base sem nada (manequim jogável e base do criador em camadas). */
export function baseMannequinAsset(): AssetEntry | null {
  return assetById('player.base-sem-nada');
}

const NPC_CANDIDATES: Record<string, string[]> = {
  bram: ['npc.taverneiro'],
  hilda: ['npc.ferreiro'],
  orin: ['npc.alquimista'],
  vargas: ['npc.guerreiro'],
  velha: ['npc.velha'],
  mago: ['npc.mago'],
};

const NPC_ROLE_CANDIDATES: Record<NpcRole, string[]> = {
  barkeep: ['npc.taverneiro'],
  blacksmith: ['npc.ferreiro'],
  alchemist: ['npc.alquimista'],
  conductor: ['npc.guerreiro'],
  elder: ['npc.velha'],
  mage: ['npc.mago'],
};

export function npcAsset(npcId: string, role: NpcRole): AssetEntry | null {
  const prefix = npcId.split('_')[0];
  const candidates = [
    ...(NPC_CANDIDATES[prefix] ?? []),
    ...NPC_ROLE_CANDIDATES[role],
  ];
  return resolveAsset([...new Set(candidates)], 'npc');
}

const HELD_ITEM_CANDIDATES: Record<Exclude<HeldItemId, 'none'>, string[]> = {
  gothic_sword: ['weapon.espada'],
  silicon_blade: ['weapon.adagas', 'weapon.espada'],
  forge_hammer: ['weapon.martelo'],
  silicon_staff: ['weapon.cajado'],
  // Sem caneca/poção no manifesto: barril/cristal rosa como item de mão
  // provisório (reportado p/ frente arte).
  mead_mug: ['prop.barril'],
  health_potion: ['prop.cristal-rosa'],
};

const HELD_ITEM_VARIANT: Record<Exclude<HeldItemId, 'none'>, number> = {
  gothic_sword: 0,
  silicon_blade: 1,
  forge_hammer: 2,
  silicon_staff: 3,
  mead_mug: 4,
  health_potion: 5,
};

export function heldItemAsset(itemId: HeldItemId): AssetEntry | null {
  if (itemId === 'none') return null;
  // Item de mão (não equipamento): kind 'hand-item' no manifesto novo,
  // 'weapon'/'item' como fallback de nomenclatura.
  const candidates = [
    ...HELD_ITEM_CANDIDATES[itemId],
    ...HELD_ITEM_CANDIDATES[itemId].map((id) =>
      id.replace(/^weapon\./, 'hand-item.'),
    ),
  ];
  for (const id of candidates) {
    const entry = assetById(id);
    if (entry) return entry;
  }
  for (const kind of ['hand-item', 'weapon', 'item']) {
    const pool = assetsOfKind(kind);
    if (pool.length > 0) {
      return pool[HELD_ITEM_VARIANT[itemId] % pool.length];
    }
  }
  return resolveAsset(candidates, 'decoration', HELD_ITEM_VARIANT[itemId]);
}

const SLIME_REGION_ELEMENTS: Record<RegionId, string[]> = {
  meadow: ['planta', 'terra', 'sombra', 'grama'],
  magma: ['fogo', 'magma'],
  mountains: ['pedra', 'robotico', 'vento', 'luz'],
  beach: ['agua', 'robotico'],
};

const SLIME_REGION_CANDIDATES: Record<RegionId, string[]> = {
  meadow: ['slime.sombra', 'slime.pedra'],
  magma: ['slime.fogo', 'slime.magma'],
  mountains: ['slime.pedra', 'slime.robotico'],
  beach: ['slime.robotico', 'slime.sombra'],
};

/** Slime elemental da região; `variant` gira dentro do elemento da região. */
export function slimeAsset(region: RegionId, variant = 0): AssetEntry | null {
  if (variant === 0) {
    const exact = resolveAsset(SLIME_REGION_CANDIDATES[region], 'creature');
    if (exact) return exact;
  }
  const elements = SLIME_REGION_ELEMENTS[region];
  const allSlimes = assetsOfKind('creature').filter((e) =>
    e.id.startsWith('slime.'),
  );
  const pool = allSlimes.filter((e) => {
    const element = String((e as unknown as AnyRecord).element ?? '');
    return (
      elements.includes(element) ||
      elements.some((el) => e.id.includes(el))
    );
  });
  const list = pool.length > 0 ? pool : allSlimes;
  if (list.length === 0) {
    return resolveAsset(SLIME_REGION_CANDIDATES[region], 'creature', variant);
  }
  return list[Math.abs(variant) % list.length];
}

const STRUCTURE_CANDIDATES: Record<string, string[]> = {
  tavern: ['establishment.casa'],
  blacksmith: ['establishment.forja'],
  alchemist: ['establishment.casa-solar', 'establishment.torre'],
  house: ['establishment.casa-pequena', 'establishment.casa'],
  train_meadow: ['vehicle.trem'],
  train_magma: ['vehicle.trem'],
  zeppelin_mountains: ['vehicle.dirigivel'],
  ship_beach: ['vehicle.navio'],
};

export function structureAsset(
  structureId: string,
  isVehicle: boolean,
): AssetEntry | null {
  return resolveAsset(
    STRUCTURE_CANDIDATES[structureId] ?? [],
    isVehicle ? 'vehicle' : 'establishment',
  );
}

export function establishmentAsset(id: string, variant = 0): AssetEntry | null {
  return resolveAsset([id], 'establishment', variant);
}

export function vehicleAsset(id: string, variant = 0): AssetEntry | null {
  return resolveAsset([id], 'vehicle', variant);
}

const PROP_CANDIDATES: Record<string, string[]> = {
  oak_tree: ['prop.arvore-planta', 'prop.arvore-sombra'],
  spire: ['prop.cristal-roxo', 'prop.pedra-runa'],
  palm: ['prop.arvore-azul', 'prop.arvore-planta'],
  bar_counter: ['prop.barril', 'prop.caixa'],
  rock: ['prop.pedra-runa'],
  crystal: ['prop.cristal'],
  barrel: ['prop.barril'],
  tent: ['establishment.barraca'],
};

export function propAsset(hint: string, variant = 0): AssetEntry | null {
  // Árvores/props antigos são kind 'decoration' (duração, não vida).
  return resolveAsset(PROP_CANDIDATES[hint] ?? [`prop.${hint}`], 'decoration', variant);
}

/** Decoração pelo id do catálogo (kind 'decoration'). */
export function decorationAsset(id: string, variant = 0): AssetEntry | null {
  return resolveAsset([id], 'decoration', variant);
}

/** Equipamento vestível (armadura/manto/sela) — não é item de mão. */
export function equipmentAsset(id: string): AssetEntry | null {
  return resolveAsset([id], 'equipment');
}

export function groundAsset(groundId: string): AssetEntry | null {
  return resolveAsset([groundId], 'ground');
}

/**
 * Slot de textura THREE p/ um sprite do catálogo: troca de vista
 * (direção/top-down) redesenha o canvas; sheet que chega depois também.
 */
export class CatalogSpriteTexture {
  readonly texture: THREE.CanvasTexture;
  private canvas: HTMLCanvasElement;
  private entry: AssetEntry | null = null;
  private dir: Direction8 = 'S';
  private topDown = false;
  private drawnKey = '';
  private unsubscribe: () => void;

  constructor(size = 512) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = size;
    this.canvas.height = size;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.generateMipmaps = false;
    this.unsubscribe = onCatalogSheetLoaded(() => this.redraw(true));
  }

  setView(entry: AssetEntry | null, dir: Direction8, topDown = false): void {
    this.entry = entry;
    this.dir = dir;
    this.topDown = topDown;
    this.redraw(false);
  }

  private redraw(force: boolean): void {
    if (!this.entry) return;
    const ref = spriteRefFor(this.entry, this.dir, this.topDown);
    const key = `${this.entry.id}|${this.dir}|${this.topDown}|${ref.col},${ref.row}|${ref.flipX ? 'f' : ''}`;
    if (!force && key === this.drawnKey) return;
    const cell = spriteCanvasForRef(ref, this.canvas.width);
    if (!cell) return; // sheet carregando; onCatalogSheetLoaded redesenha
    const ctx = this.canvas.getContext('2d')!;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.drawImage(cell, 0, 0);
    this.texture.needsUpdate = true;
    this.drawnKey = key;
  }

  dispose(): void {
    this.unsubscribe();
    this.texture.dispose();
  }
}

/**
 * Textura de chão repetível a partir de um ground.* do catálogo.
 * Sem o asset, pinta a cor base com ruído (nunca quebra o render).
 */
export function makeGroundTexture(
  groundId: string,
  repeat: number,
  fallbackColorHex: string,
  anisotropy = 8,
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const paintFallback = () => {
    ctx.fillStyle = fallbackColorHex;
    ctx.fillRect(0, 0, size, size);
    // Ruído determinístico p/ o chão não ficar chapado sem a arte.
    let seed = 1234567;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.09)';
      ctx.fillRect(rand() * size, rand() * size, 3 + rand() * 9, 2 + rand() * 5);
    }
  };
  paintFallback();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;

  const entry = groundAsset(groundId);
  if (entry) {
    const paint = () => {
      const cell = spriteCanvasForRef(entry.sprite, size);
      if (!cell) return false;
      ctx.clearRect(0, 0, size, size);
      ctx.drawImage(cell, 0, 0, size, size);
      tex.needsUpdate = true;
      return true;
    };
    if (!paint()) {
      const off = onCatalogSheetLoaded(() => {
        if (paint()) off();
      });
    }
  }
  return tex;
}
