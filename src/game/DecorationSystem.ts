import * as THREE from 'three';
import { CatalogSpriteTexture, decorationAsset } from './CatalogSprites';
import {
  INTERIOR_DECORATIONS,
  createDecoration,
  damageDecoration,
  durabilityFraction,
  tickDecoration,
  type DecorationDrop,
  type DecorationState,
} from './Decoration';
import { interiorGroupFor, type GroupId } from './Groups';
import { isInAttackArc } from './Living';
import {
  INTERIORS,
  WORLD_CIRCLE_OBSTACLES,
  baseTerrainHeightAt,
  detectRegionAt,
} from './WorldRegions';
import type { LocationId } from './types';

/**
 * Decorações do mundo (render + ataque): objetos 2D com DURAÇÃO —
 * árvores/pedras/cristais/barris do mundo aberto e o mobiliário dos
 * interiores (bancada de bar, bancos, mesas, bigorna, forja...).
 * Não são seres vivos: sem IA, sem HP de vivo; quebram (achatam/
 * escurecem), dropam material e se reparam após um tempo.
 * Cada decoração tem grupo; quem testemunha a destruição reage
 * (Groups.ts, aplicado pelo Engine).
 */

export interface BrokenDecoration {
  instanceId: string;
  assetId: string;
  label: string;
  group: GroupId;
  location: LocationId;
  x: number;
  z: number;
  drop: DecorationDrop;
}

export interface DecorationCombatResult {
  hits: number;
  broken: BrokenDecoration[];
  drops: DecorationDrop;
  hitPositions: Array<{ x: number; y: number; z: number; colorHex: number }>;
}

export interface DecorationWorldSystem {
  root: THREE.Group;
  update: (
    dt: number,
    camera: THREE.Camera,
    location: LocationId,
    topDown: boolean,
  ) => void;
  applyPlayerAttack: (
    playerX: number,
    playerZ: number,
    facingAngle: number,
    damage: number,
    reach: number,
    location: LocationId,
  ) => DecorationCombatResult;
  dispose: () => void;
}

interface DecorationEntity {
  state: DecorationState;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  slot: CatalogSpriteTexture;
  entry: ReturnType<typeof decorationAsset>;
  y: number;
  w: number;
  h: number;
  radius: number;
  brokenForSec: number;
}

const OBSTACLE_DECORATION: Record<
  string,
  { assetIds: string[]; group: GroupId; w: number; h: number }
> = {
  oak_tree: {
    assetIds: ['prop.arvore-planta', 'prop.arvore-sombra'],
    group: 'natureza', w: 5.6, h: 6.2,
  },
  palm: { assetIds: ['prop.arvore-azul'], group: 'natureza', w: 5.4, h: 6.4 },
  spire: { assetIds: ['prop.cristal-roxo'], group: 'magma', w: 5.2, h: 6.8 },
  crystal: { assetIds: ['prop.cristal'], group: 'neutro', w: 2.3, h: 2.3 },
  rock: { assetIds: ['decoration.pedra'], group: 'neutro', w: 2.3, h: 2.1 },
  barrel: { assetIds: ['prop.barril'], group: 'vila-pradaria', w: 2, h: 2 },
};

export function createDecorationWorldSystem(
  contactShadowTex: THREE.CanvasTexture,
): DecorationWorldSystem {
  const root = new THREE.Group();
  const entities: DecorationEntity[] = [];
  const disposables: Array<{ dispose: () => void }> = [];
  const shadowGeo = new THREE.CircleGeometry(1.5, 16);
  shadowGeo.rotateX(-Math.PI / 2);
  disposables.push(shadowGeo);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex, transparent: true, opacity: 0.5, depthWrite: false,
  });
  disposables.push(shadowMat);

  const addEntity = (
    state: DecorationState,
    w: number,
    h: number,
    radius: number,
  ) => {
    const entry = decorationAsset(state.assetId);
    const slot = new CatalogSpriteTexture(256);
    disposables.push(slot);
    slot.setView(entry, 'S', false);
    const geo = new THREE.PlaneGeometry(w, h);
    geo.translate(0, h * 0.48, 0);
    disposables.push(geo);
    const mat = new THREE.MeshBasicMaterial({
      map: slot.texture, transparent: true, alphaTest: 0.1,
      side: THREE.DoubleSide,
    });
    disposables.push(mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.order = 'YXZ';
    const y = state.location === 'overworld'
      ? baseTerrainHeightAt(state.x, state.z)
      : 0;
    mesh.position.set(state.x, y, state.z);
    mesh.renderOrder = 2;
    root.add(mesh);
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.position.set(state.x, y + 0.04, state.z);
    shadow.scale.setScalar(Math.max(0.5, w * 0.32));
    shadow.renderOrder = 1;
    root.add(shadow);
    entities.push({
      state, mesh, mat, slot, entry, y, w, h, radius, brokenForSec: 0,
    });
  };

  // Mundo aberto: árvores/pedras/cristais/barris dos obstáculos viram
  // decoração quebrável (estabelecimentos/veículos seguem no ContinentWorld).
  WORLD_CIRCLE_OBSTACLES.forEach((obs, idx) => {
    if (obs.kind === 'establishment' || obs.kind === 'vehicle') return;
    const spec = OBSTACLE_DECORATION[obs.propHint ?? obs.kind]
      ?? OBSTACLE_DECORATION.rock;
    const assetId = spec.assetIds[idx % spec.assetIds.length];
    // Cristal do magma é do grupo magma; cristal da praia é neutro.
    const group = obs.propHint === 'crystal' && detectRegionAt(obs.x, obs.z) === 'magma'
      ? 'magma'
      : spec.group;
    addEntity(
      createDecoration({
        instanceId: `overworld:${obs.kind}:${idx}`,
        assetId,
        location: 'overworld',
        x: obs.x,
        z: obs.z,
        group,
      }),
      spec.w * obs.scale,
      spec.h * obs.scale,
      obs.radius,
    );
  });

  // Interiores decorados 2D: grupo do dono do interior.
  for (const [location, specs] of Object.entries(INTERIOR_DECORATIONS)) {
    const room = INTERIORS[location as keyof typeof INTERIORS];
    if (!room) continue;
    specs.forEach((spec, idx) => {
      addEntity(
        createDecoration({
          instanceId: `${location}:${spec.assetId}:${idx}`,
          assetId: spec.assetId,
          location: location as LocationId,
          x: room.pocketX + spec.dx,
          z: room.pocketZ + spec.dz,
          group: interiorGroupFor(location as LocationId),
        }),
        spec.w,
        spec.h,
        Math.max(0.5, spec.w * 0.32),
      );
    });
  }

  const camPos = new THREE.Vector3();

  return {
    root,
    applyPlayerAttack: (playerX, playerZ, facingAngle, damage, reach, location) => {
      const result: DecorationCombatResult = {
        hits: 0,
        broken: [],
        drops: { madeira: 0, pedra: 0, cristal: 0, gold: 0, xp: 0 },
        hitPositions: [],
      };
      const nowMs = Date.now();
      for (const e of entities) {
        const s = e.state;
        if (s.location !== location || s.broken) continue;
        // Objeto grande (árvore/bancada) acerta com alcance + raio dele.
        if (!isInAttackArc(playerX, playerZ, facingAngle, s.x, s.z, reach + e.radius)) {
          continue;
        }
        const res = damageDecoration(s, damage, nowMs);
        if (res.damageDealt <= 0) continue;
        result.hits++;
        result.hitPositions.push({
          x: s.x, y: e.y + e.h * 0.45, z: s.z, colorHex: 0xd6a35c,
        });
        if (res.broke) {
          e.brokenForSec = 0;
          result.broken.push({
            instanceId: s.instanceId,
            assetId: s.assetId,
            label: s.label,
            group: s.group,
            location: s.location,
            x: s.x,
            z: s.z,
            drop: res.drop,
          });
          result.drops.madeira += res.drop.madeira;
          result.drops.pedra += res.drop.pedra;
          result.drops.cristal += res.drop.cristal;
          result.drops.gold += res.drop.gold;
          result.drops.xp += res.drop.xp;
        }
      }
      return result;
    },

    update: (dt, camera, location, topDown) => {
      camera.getWorldPosition(camPos);
      const nowMs = Date.now();
      for (const e of entities) {
        const s = e.state;
        const visible = s.location === location;
        e.mesh.visible = visible;
        if (!visible) continue;
        if (tickDecoration(s, nowMs)) e.brokenForSec = 0;
        if (s.broken) e.brokenForSec += dt;

        // Quebrada: achata, escurece e some; danificada: escurece um pouco.
        const frac = durabilityFraction(s);
        const flatten = s.broken
          ? Math.max(0.12, 1 - e.brokenForSec * 2.2)
          : 1;
        const flash = nowMs - s.lastHitAtMs < 160 && !s.broken;
        e.mat.color.setHex(
          flash ? 0xffc38a : s.broken ? 0x55483c : frac < 0.5 ? 0xcfc4b8 : 0xffffff,
        );
        e.mat.opacity = s.broken
          ? Math.max(0.25, 1 - Math.max(0, e.brokenForSec - 1.2))
          : 1;
        e.mat.transparent = true;

        if (topDown && location === 'overworld') {
          e.slot.setView(e.entry, 'S', true);
          e.mesh.scale.set(1, (e.w / e.h) * flatten, 1);
          e.mesh.position.set(s.x, e.y + 0.07, s.z + 0.48 * e.h * (e.w / e.h));
          e.mesh.rotation.set(-Math.PI / 2, 0, 0);
        } else {
          e.slot.setView(e.entry, 'S', false);
          e.mesh.scale.set(1, flatten, 1);
          e.mesh.position.set(s.x, e.y, s.z);
          // Interior: mobiliário de frente p/ a sala; mundo: billboard.
          e.mesh.rotation.set(
            0,
            location === 'overworld'
              ? Math.atan2(camPos.x - s.x, camPos.z - s.z)
              : 0,
            0,
          );
        }
      }
    },

    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
