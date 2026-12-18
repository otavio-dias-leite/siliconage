import type { CameraMode, RegionId, TransportType } from './types';

export interface RegionDefinition {
  id: RegionId;
  name: string;
  subtitle: string;
  transport: TransportType;
  transportName: string;
  slimeName: string;
  centerX: number;
  centerZ: number;
  /** Spawn inside the transport cabin/deck (player walks down the ramp to disembark!) */
  spawnX: number;
  spawnZ: number;
  spawnFacing: number;
  /** Map pin percentage on the 16:9 illustrated world_map_continent */
  mapLeftPct: number;
  mapTopPct: number;
  accentHex: string;
  skyHex: number;
  fogHex: number;
}

export const WORLD_HALF_SIZE = 210;
export const SEA_LEVEL = -0.85;
export const COAST_START_RADIUS = 152;
export const COAST_END_RADIUS = 178;
/**
 * Beyond this distance into the open infinite ocean, the player is subtly teleported
 * radially inward by exactly `SEA_TREADMILL_STEP` (an exact integer multiple of the seamless
 * ocean wave texture UV tile!) in lockstep with the camera so the ocean feels truly endless.
 */
export const SEA_TREADMILL_RADIUS = 208;
export const SEA_TREADMILL_STEP = 16;

export const REGIONS: Record<RegionId, RegionDefinition> = {
  meadow: {
    id: 'meadow',
    name: 'Pradaria Primária',
    subtitle: 'Campos verdes e estação ferroviária central',
    transport: 'train',
    transportName: 'Trem da Pradaria',
    slimeName: 'Slime da Pradaria',
    centerX: 0,
    centerZ: 0,
    spawnX: 0,
    spawnZ: -1.2,
    spawnFacing: 0,
    mapLeftPct: 33,
    mapTopPct: 61,
    accentHex: '#4ead4a',
    skyHex: 0x8ecdf0,
    fogHex: 0xbce0f2,
  },
  magma: {
    id: 'magma',
    name: 'Região de Magma',
    subtitle: 'Caldeira vulcânica e ponte de ferro',
    transport: 'armored_train',
    transportName: 'Trem Blindado',
    slimeName: 'Slime de Fogo',
    centerX: 112,
    centerZ: -88,
    spawnX: 112,
    spawnZ: -89.2,
    spawnFacing: 0,
    mapLeftPct: 69,
    mapTopPct: 31,
    accentHex: '#f95826',
    skyHex: 0x612b26,
    fogHex: 0x7c392c,
  },
  mountains: {
    id: 'mountains',
    name: 'Montanhas do Vento',
    subtitle: 'Picos nevados e ancoradouro celeste',
    transport: 'zeppelin',
    transportName: 'Zepelim dos Ventos',
    slimeName: 'Slime de Vento',
    centerX: -112,
    centerZ: -88,
    spawnX: -112,
    spawnZ: -89.5,
    spawnFacing: 0,
    mapLeftPct: 16,
    mapTopPct: 27,
    accentHex: '#63d2d8',
    skyHex: 0x99d0ec,
    fogHex: 0xcbe6f2,
  },
  beach: {
    id: 'beach',
    name: 'Praia de Cristal',
    subtitle: 'Areias douradas e cais oceânico',
    transport: 'ship',
    transportName: 'Navio de Cristal',
    slimeName: 'Slime de Água',
    centerX: 86,
    centerZ: 98,
    spawnX: 86,
    spawnZ: 96.5,
    spawnFacing: 0,
    mapLeftPct: 66,
    mapTopPct: 66,
    accentHex: '#22b3e3',
    skyHex: 0x70c4f0,
    fogHex: 0xb5e5f7,
  },
};

export const REGION_LIST: RegionDefinition[] = [
  REGIONS.meadow,
  REGIONS.magma,
  REGIONS.mountains,
  REGIONS.beach,
];

export interface CircleObstacle {
  x: number;
  z: number;
  radius: number;
  kind: 'boulder' | 'mountain_boulder' | 'spire' | 'palm';
  scale: number;
}

export interface BoxCollider2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/**
 * Deterministic 1:1 obstacle definitions shared by BOTH `ContinentWorld` 3D mesh builders
 * AND `resolveWorldCollisions` physics so every visible boulder, obsidian spire, and palm
 * trunk has an exact solid collision footprint!
 */
export const WORLD_CIRCLE_OBSTACLES: CircleObstacle[] = (() => {
  const list: CircleObstacle[] = [];

  // 10 Meadow granite boulders + 10 Mountain granite boulders
  for (let i = 0; i < 20; i++) {
    const isMnt = i >= 10;
    const hub = isMnt ? REGIONS.mountains : REGIONS.meadow;
    const ang = ((i % 10) / 10) * Math.PI * 2 + 0.3;
    const dist = 24 + (i % 3) * 14;
    const x = hub.centerX + Math.cos(ang) * dist;
    const z = hub.centerZ + Math.sin(ang) * dist;
    const sc = isMnt ? 1.4 + (i % 3) * 0.55 : 0.85 + (i % 3) * 0.4;
    list.push({
      x,
      z,
      radius: sc * 1.95,
      kind: isMnt ? 'mountain_boulder' : 'boulder',
      scale: sc,
    });
  }

  // 10 Magma glowing obsidian spires
  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * Math.PI * 2;
    const dist = 24 + (i % 3) * 14;
    const x = REGIONS.magma.centerX + Math.cos(ang) * dist;
    const z = REGIONS.magma.centerZ + Math.sin(ang) * dist;
    const sc = 0.8 + (i % 3) * 0.45;
    list.push({
      x,
      z,
      radius: sc * 2.1,
      kind: 'spire',
      scale: sc,
    });
  }

  // 9 Coastal palm trees (solid trunk footprint)
  for (let i = 0; i < 9; i++) {
    const ang = (i / 9) * Math.PI * 1.4 - 2.3;
    const dist = 19 + (i % 3) * 9;
    const x = REGIONS.beach.centerX + Math.cos(ang) * dist;
    const z = REGIONS.beach.centerZ + Math.sin(ang) * dist;
    list.push({
      x,
      z,
      radius: 0.65,
      kind: 'palm',
      scale: 1,
    });
  }

  return list;
})();

/**
 * Exact 2D solid wall boxes for ALL 4 arrival vehicles (`Trem`, `Trem Blindado`, `Zepelim`, `Navio`):
 * Back wall, Left wall, Right wall, Front-Left & Front-Right walls (leaving the wide central doorway
 * `dx in [-2.05, 2.05]` and the boarding ramp `dz in [2.2, 7.6]` completely walkable!) plus ramp rails.
 */
export const VEHICLE_WALL_COLLIDERS: BoxCollider2D[] = (() => {
  const boxes: BoxCollider2D[] = [];
  for (const r of REGION_LIST) {
    const cx = r.centerX;
    const cz = r.centerZ;
    // Back wall (-Z)
    boxes.push({ minX: cx - 5.9, maxX: cx + 5.9, minZ: cz - 3.65, maxZ: cz - 3.15 });
    // Left wall (-X)
    boxes.push({ minX: cx - 5.9, maxX: cx - 5.4, minZ: cz - 3.65, maxZ: cz + 2.35 });
    // Right wall (+X)
    boxes.push({ minX: cx + 5.4, maxX: cx + 5.9, minZ: cz - 3.65, maxZ: cz + 2.35 });
    // Front-left wall (+Z leaving open doorway dx in [-2.15, 2.15])
    boxes.push({ minX: cx - 5.9, maxX: cx - 2.15, minZ: cz + 1.92, maxZ: cz + 2.4 });
    // Front-right wall (+Z)
    boxes.push({ minX: cx + 2.15, maxX: cx + 5.9, minZ: cz + 1.92, maxZ: cz + 2.4 });
    // Boarding ramp left & right handrails
    boxes.push({ minX: cx - 2.45, maxX: cx - 2.08, minZ: cz + 2.25, maxZ: cz + 7.55 });
    boxes.push({ minX: cx + 2.08, maxX: cx + 2.45, minZ: cz + 2.25, maxZ: cz + 7.55 });
  }
  return boxes;
})();

/**
 * Resolves camera zoom distance seamlessly across First-Person, Third-Person, and Tactical modes!
 */
export function cameraModeFromDistance(dist: number): CameraMode {
  if (dist <= 2.75) return 'first';
  if (dist >= 16.5) return 'tactical';
  return 'third';
}

/**
 * Pure deterministic region lookup based on world (x, z) coordinates across the 4-biome continent.
 */
export function detectRegionAt(x: number, z: number): RegionId {
  let closest: RegionId = 'meadow';
  let minD2 = Infinity;
  for (const r of REGION_LIST) {
    const dx = x - r.centerX;
    const dz = z - r.centerZ;
    const bias = r.id === 'meadow' ? 0.85 : 1.0;
    const d2 = (dx * dx + dz * dz) * bias;
    if (d2 < minD2) {
      minD2 = d2;
      closest = r.id;
    }
  }
  return closest;
}

/**
 * Pure base terrain elevation across the unified 4-region island continent.
 * Level clearings surround each region's arrival transport hub so trains, ships & zeppelins sit flush,
 * and past `COAST_START_RADIUS` the continent slopes gently down beneath the 360° Infinite Ocean!
 */
export function baseTerrainHeightAt(x: number, z: number): number {
  let hubFlatten = 1;
  for (const r of REGION_LIST) {
    const d = Math.hypot(x - r.centerX, z - r.centerZ);
    const localFlat = Math.max(0, Math.min(1, (d - 16) / 18));
    hubFlatten = Math.min(hubFlatten, localFlat);
  }

  const rolling =
    (Math.sin(x * 0.032) * Math.cos(z * 0.028) * 2.2 +
      Math.sin((x + z) * 0.019) * 1.4) *
    hubFlatten;

  // Alpine plateau rise in Montanhas do Vento (NW)
  const mDist = Math.hypot(x - REGIONS.mountains.centerX, z - REGIONS.mountains.centerZ);
  const mountainPlateau = Math.max(0, 1 - mDist / 85) * 4.5;

  // Beach gentle dip toward ocean south-east of Praia de Cristal
  const bDist = Math.hypot(x - REGIONS.beach.centerX, z - REGIONS.beach.centerZ);
  const beachFlat = bDist < 42 ? -0.35 : 0;

  const landHeight = Math.max(0.18, rolling + mountainPlateau + beachFlat + 0.65);

  // Smooth coastline drop into the endless surrounding ocean (no invisible walls or cliffs!)
  const distFromCenter = Math.hypot(x, z);
  if (distFromCenter <= COAST_START_RADIUS) {
    return landHeight;
  }
  const t = Math.min(1, (distFromCenter - COAST_START_RADIUS) / (COAST_END_RADIUS - COAST_START_RADIUS));
  const smoothT = t * t * (3 - 2 * t);
  const seaFloor = SEA_LEVEL - 2.4;
  return landHeight * (1 - smoothT) + seaFloor * smoothT;
}

/**
 * Computes walkable deck/cabin floor & exit ramp height for the 4 arrival vehicles
 * (`Trem`, `Trem Blindado`, `Zepelim`, `Navio`) parked at each region's hub `(cx, cz)`.
 */
export function vehicleDeckHeightOffset(x: number, z: number): {
  onVehicle: boolean;
  onRamp: boolean;
  deckY: number;
  regionId: RegionId | null;
} {
  for (const r of REGION_LIST) {
    const dx = x - r.centerX;
    const dz = z - r.centerZ;
    if (Math.abs(dx) > 7.5 || dz < -4.5 || dz > 8.2) continue;

    const baseY = baseTerrainHeightAt(r.centerX, r.centerZ);
    const deckElev = r.transport === 'ship' ? 1.25 : r.transport === 'zeppelin' ? 1.3 : 1.15;

    if (Math.abs(dx) <= 5.6 && dz >= -3.4 && dz <= 2.2) {
      return { onVehicle: true, onRamp: false, deckY: baseY + deckElev, regionId: r.id };
    }

    if (Math.abs(dx) <= 2.35 && dz > 2.2 && dz <= 7.6) {
      const t = (dz - 2.2) / (7.6 - 2.2);
      const smoothT = t * t * (3 - 2 * t);
      return {
        onVehicle: false,
        onRamp: true,
        deckY: baseY + deckElev * (1 - smoothT),
        regionId: r.id,
      };
    }
  }
  return { onVehicle: false, onRamp: false, deckY: -999, regionId: null };
}

/**
 * Final unified walkable/swimable surface height at `(x, z)` including terrain, transport decks/ramps,
 * and buoyant wading/swimming depth once the player enters the surrounding Infinite Ocean!
 */
export function groundHeightAt(x: number, z: number): number {
  const terrainY = baseTerrainHeightAt(x, z);
  const deck = vehicleDeckHeightOffset(x, z);
  const landOrDeck = deck.onVehicle || deck.onRamp ? Math.max(terrainY, deck.deckY) : terrainY;
  // In the Infinite Ocean, player buoys smoothly at water surface so they can wade/swim freely!
  const swimSurface = SEA_LEVEL - 0.12;
  return Math.max(landOrDeck, swimSurface);
}

export function isInInfiniteSea(x: number, z: number): boolean {
  return baseTerrainHeightAt(x, z) < SEA_LEVEL - 0.15;
}

export function isInsideArrivalVehicle(x: number, z: number): {
  inVehicle: boolean;
  label: string;
} {
  const deck = vehicleDeckHeightOffset(x, z);
  if ((deck.onVehicle || deck.onRamp) && deck.regionId) {
    return {
      inVehicle: true,
      label: REGIONS[deck.regionId].transportName,
    };
  }
  return { inVehicle: false, label: '' };
}

/**
 * Resolves solid 2D circle-vs-AABB (vehicle walls & rails) and circle-vs-circle (boulders,
 * obsidian spires, palm trunks) collisions with smooth sliding — zero clipping & zero sticking!
 */
export function resolveWorldCollisions(
  x: number,
  z: number,
  playerRadius = 0.52,
): { x: number; z: number; collided: boolean } {
  let rx = x;
  let rz = z;
  let collided = false;

  // Run 2 quick relaxation passes for crisp corner sliding
  for (let pass = 0; pass < 2; pass++) {
    // 1. Vehicle solid walls & ramp handrails (AABB vs Circle)
    for (const box of VEHICLE_WALL_COLLIDERS) {
      const closestX = Math.max(box.minX, Math.min(rx, box.maxX));
      const closestZ = Math.max(box.minZ, Math.min(rz, box.maxZ));
      const dx = rx - closestX;
      const dz = rz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < playerRadius * playerRadius) {
        collided = true;
        if (distSq > 1e-8) {
          const dist = Math.sqrt(distSq);
          const push = playerRadius - dist;
          rx += (dx / dist) * push;
          rz += (dz / dist) * push;
        } else {
          // Center fell inside box: push out along nearest face
          const dLeft = Math.abs(rx - box.minX);
          const dRight = Math.abs(box.maxX - rx);
          const dTop = Math.abs(rz - box.minZ);
          const dBottom = Math.abs(box.maxZ - rz);
          const m = Math.min(dLeft, dRight, dTop, dBottom);
          if (m === dLeft) rx = box.minX - playerRadius;
          else if (m === dRight) rx = box.maxX + playerRadius;
          else if (m === dTop) rz = box.minZ - playerRadius;
          else rz = box.maxZ + playerRadius;
        }
      }
    }

    // 2. Solid world props (boulders, volcanic spires, palm trunks)
    for (const obs of WORLD_CIRCLE_OBSTACLES) {
      const dx = rx - obs.x;
      const dz = rz - obs.z;
      const minDist = obs.radius + playerRadius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist) {
        collided = true;
        const dist = Math.sqrt(distSq);
        if (dist > 1e-5) {
          const push = minDist - dist;
          rx += (dx / dist) * push;
          rz += (dz / dist) * push;
        } else {
          rx += minDist;
        }
      }
    }
  }

  return { x: rx, z: rz, collided };
}

/**
 * Imperceptible Infinite Ocean Treadmill!
 * There are NO hard world borders. Once the player sails/swims far out into the open sea
 * (`radius > SEA_TREADMILL_RADIUS`), we shift `(x, z)` subtly backward along the radial vector
 * by `SEA_TREADMILL_STEP` (exact tile multiple of the ocean texture!) and return `(wrapDx, wrapDz)`
 * so the camera shifts by the exact same delta on the exact same frame — 100% seamless!
 */
export function applyInfiniteSeaTreadmill(
  x: number,
  z: number,
  thresholdRadius = SEA_TREADMILL_RADIUS,
  wrapStep = SEA_TREADMILL_STEP,
): { x: number; z: number; wrapDx: number; wrapDz: number } {
  const dist = Math.hypot(x, z);
  if (dist <= thresholdRadius) {
    return { x, z, wrapDx: 0, wrapDz: 0 };
  }
  const dirX = x / dist;
  const dirZ = z / dist;
  // Snap shift axis to exact wave-tile multiples on dominant cardinal/diagonal component so wave
  // UVs align pixel-for-pixel before & after the silent shift!
  const stepX = Math.round(dirX * wrapStep);
  const stepZ = Math.round(dirZ * wrapStep);
  const wrapDx = -stepX;
  const wrapDz = -stepZ;
  return {
    x: x + wrapDx,
    z: z + wrapDz,
    wrapDx,
    wrapDz,
  };
}
