import * as THREE from 'three';
import { ASSET_MANIFEST } from './alpha/assets';
import { loadCreativeState, type CreativeState } from './alpha/adminCreative';
import {
  applyDamage,
  canDealContactDamage,
  createLiving,
  dropsForLiving,
  isInAttackArc,
  tickLiving,
  type LivingDrop,
  type LivingState,
} from './Living';
import {
  createDecoration,
  damageDecoration,
  tickDecoration,
  type DecorationDrop,
  type DecorationState,
} from './Decoration';
import {
  alphaCreatureGroupFor,
  type GroupId,
  type WitnessEntity,
} from './Groups';
import { baseTerrainHeightAt } from './WorldRegions';
import type { LocationId } from './types';

/**
 * Alpha 1.0 no mundo: criaturas chibi (cavalo montável, lobo, galinha, vaca,
 * coelho, dragão bebê), árvores elementais como DECORAÇÃO (duração, não
 * vida — árvore não é criatura; grupo natureza) e o chão editado no modo
 * criativo do admin (blocos 4x4). Tudo sprite 2D transparente sobre o chão
 * 3D, recortado dos sheets Alpha pelo manifesto de assets.
 */

interface AlphaCreature {
  key: string;
  living: LivingState;
  groupId: GroupId;
  isTree: boolean;
  /** Só árvores: decoração com duração (fora do sistema de vivos). */
  decoration?: DecorationState;
  hostile: boolean;
  contactDamage: number;
  heading: number;
  fallT: number;
  deadForSec: number;
  lastContactAtMs: number;
  homeX: number;
  homeZ: number;
  x: number;
  z: number;
  size: number;
  wanderRadius: number;
  speed: number;
  phase: number;
  group: THREE.Group;
  sprite: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
}

const sheetTextures = new Map<string, THREE.Texture>();

function cellTexture(assetKey: string): THREE.Texture | null {
  const entry = ASSET_MANIFEST[assetKey];
  if (!entry) return null;
  let base = sheetTextures.get(entry.sheet);
  if (!base) {
    base = new THREE.TextureLoader().load(entry.sheet);
    base.colorSpace = THREE.SRGBColorSpace;
    sheetTextures.set(entry.sheet, base);
  }
  const tex = base.clone();
  tex.repeat.set(1 / 4, 1 / 2);
  tex.offset.set(entry.col / 4, 1 - (entry.row + 1) / 2);
  tex.needsUpdate = true;
  return tex;
}

export interface AlphaCombatResult {
  hits: number;
  defeated: number;
  defeatedNames: string[];
  drops: LivingDrop;
  /** Material de decoração destruída (árvore -> madeira). */
  materialDrops: DecorationDrop;
  /** Vivos mortos e decorações destruídas (p/ regra da testemunha). */
  defeatedEntities: Array<{
    id: string; group: GroupId; x: number; z: number;
    kind: 'living' | 'decoration'; label: string;
  }>;
  hitPositions: Array<{ x: number; y: number; z: number; colorHex: number }>;
}

export interface AlphaWorldSystem {
  root: THREE.Group;
  update: (
    dt: number,
    elapsed: number,
    camera: THREE.Camera,
    location: LocationId,
    player: { x: number; z: number; facingAngle: number },
    mounted: boolean,
    topDown?: boolean,
  ) => { damageToPlayer: number };
  applyPlayerAttack: (
    playerX: number,
    playerZ: number,
    facingAngle: number,
    damage: number,
    reach: number,
    mounted: boolean,
  ) => AlphaCombatResult;
  horseAlive: () => boolean;
  /** Vivos que podem testemunhar destruição/morte do grupo deles. */
  witnesses: () => WitnessEntity[];
  /** Vira inimigos do player (testemunhas) e guarda o grupo na sessão. */
  turnHostile: (ids: ReadonlySet<string>, groups: ReadonlySet<GroupId>) => void;
  horsePosition: () => { x: number; z: number };
  setHorseSaddled: (saddled: boolean) => void;
  dispose: () => void;
}

const CREATURE_STATS: Record<string, { hp: number; hostile?: boolean; contactDamage?: number }> = {
  horse: { hp: 20 },
  wolf: { hp: 10, hostile: true, contactDamage: 7 },
  chicken: { hp: 3 },
  cow: { hp: 12 },
  rabbit: { hp: 3 },
  dragon: { hp: 18, hostile: true, contactDamage: 10 },
};

export function createAlphaWorldSystem(contactShadowTex: THREE.CanvasTexture): AlphaWorldSystem {
  const root = new THREE.Group();
  const shadowGeo = new THREE.CircleGeometry(0.8, 20);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex, transparent: true, opacity: 0.55, depthWrite: false,
  });

  const makeSprite = (assetKey: string, size: number) => {
    const geo = new THREE.PlaneGeometry(size, size);
    geo.translate(0, size * 0.46, 0);
    const mat = new THREE.MeshBasicMaterial({
      map: cellTexture(assetKey), transparent: true, alphaTest: 0.05, side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 3;
    const group = new THREE.Group();
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.scale.setScalar(size * 0.55);
    shadow.position.y = 0.03;
    shadow.renderOrder = 1;
    group.add(shadow, mesh);
    root.add(group);
    return { group, sprite: mesh, mat };
  };

  const creatures: AlphaCreature[] = [];
  const addCreature = (
    key: string, assetKey: string, x: number, z: number,
    size: number, wanderRadius: number, speed: number,
  ): AlphaCreature => {
    const { group, sprite, mat } = makeSprite(assetKey, size);
    const isTree = key.startsWith('tree_');
    const stats = CREATURE_STATS[key] ?? { hp: 16 };
    const creature: AlphaCreature = {
      key,
      // Árvore NÃO é criatura: sem LivingState de verdade (placeholder
      // nunca usado) — quem manda é a decoração com duração abaixo.
      living: createLiving('creature', stats.hp, !!stats.hostile),
      groupId: isTree ? 'natureza' : alphaCreatureGroupFor(key),
      isTree,
      decoration: isTree
        ? createDecoration({
            instanceId: `alpha:${key}`,
            assetId: 'prop.arvore-planta',
            location: 'overworld',
            x, z,
            group: 'natureza',
            maxDurability: 18,
          })
        : undefined,
      hostile: !!stats.hostile,
      contactDamage: stats.contactDamage ?? 0,
      heading: 0,
      fallT: 0,
      deadForSec: 0,
      lastContactAtMs: 0,
      homeX: x, homeZ: z, x, z, size, wanderRadius, speed,
      phase: Math.random() * Math.PI * 2, group, sprite, mat,
    };
    sprite.rotation.order = 'YXZ';
    creatures.push(creature);
    return creature;
  };

  // Criaturas da pradaria e do magma (IA simples: pastar/vagar no habitat).
  const horse = addCreature('horse', 'creatures.cavalo', 8.5, 6.5, 3.6, 5, 0.55);
  addCreature('wolf', 'creatures.lobo', -19, -15, 2.3, 9, 0.9);
  addCreature('chicken', 'creatures.galinha', 6, -8.5, 1.5, 4, 0.8);
  addCreature('cow', 'creatures.vaca', -11, 11, 2.7, 6, 0.4);
  addCreature('rabbit', 'creatures.coelho', 15, -5, 1.6, 7, 1.3);
  addCreature('dragon', 'creatures.dragao_bebe', 102, -72, 2.9, 8, 0.7);

  // Árvores elementais (decoração, grupo natureza) em anel ao redor da vila.
  const treeKeys = [
    'trees.madeira', 'trees.terra', 'trees.planta', 'trees.fogo',
    'trees.agua', 'trees.robotico', 'trees.sombra', 'trees.luz',
  ];
  treeKeys.forEach((key, i) => {
    const ang = (i / treeKeys.length) * Math.PI * 2 + 0.4;
    const dist = 36 + (i % 2) * 7;
    addCreature(`tree_${i}`, key, Math.cos(ang) * dist, Math.sin(ang) * dist, 6.2, 0, 0);
  });

  // Modo criativo do admin: blocos de chão 4x4 + criaturas/geradores editados.
  const creativeGroup = new THREE.Group();
  root.add(creativeGroup);
  const rebuildCreative = (state: CreativeState) => {
    creativeGroup.clear();
    for (const block of state.ground) {
      const height = Math.max(0.4, block.level * 0.9);
      const geo = new THREE.BoxGeometry(4, height, 4);
      const mat = new THREE.MeshStandardMaterial({
        color: block.level === 0 ? 0xe8d29a : block.level === 1 ? 0x6fae4e : 0x8a6a4a,
        roughness: 0.95,
      });
      const mesh = new THREE.Mesh(geo, mat);
      const cx = block.gx * 4 + 2;
      const cz = block.gz * 4 + 2;
      mesh.position.set(cx, baseTerrainHeightAt(cx, cz) + height / 2 - 0.2, cz);
      creativeGroup.add(mesh);
    }
    state.creatures.forEach((c, i) => {
      const ang = i * 2.4;
      const { group } = makeSprite(c.spriteKey, c.species === 'arvore' ? 6 : 2.6);
      const x = 12 + Math.cos(ang) * 6;
      const z = 14 + Math.sin(ang) * 6;
      group.position.set(x, baseTerrainHeightAt(x, z), z);
      creativeGroup.add(group);
    });
    for (const spawner of state.spawners) {
      const geo = new THREE.BoxGeometry(1.6, 2.4, 1.6);
      const mat = new THREE.MeshStandardMaterial({ color: 0x1a0a0a, emissive: 0x991b1b, emissiveIntensity: 0.7 });
      const mesh = new THREE.Mesh(geo, mat);
      const cx = spawner.gx * 4 + 2;
      const cz = spawner.gz * 4 + 2;
      mesh.position.set(cx, baseTerrainHeightAt(cx, cz) + 1.2, cz);
      creativeGroup.add(mesh);
    }
  };
  rebuildCreative(loadCreativeState());
  const onCreative = (e: Event) => rebuildCreative((e as CustomEvent<CreativeState>).detail);
  window.addEventListener('siliconage:creative', onCreative);

  const camPos = new THREE.Vector3();
  let disposed = false;
  /** Grupos que já se voltaram contra o player nesta sessão. */
  const hostileGroups = new Set<GroupId>();

  return {
    root,
    horsePosition: () => ({ x: horse.x, z: horse.z }),
    setHorseSaddled: (saddled) => {
      const tex = cellTexture(saddled ? 'creatures.cavalo_selado' : 'creatures.cavalo');
      if (tex) {
        horse.mat.map = tex;
        horse.mat.needsUpdate = true;
      }
    },
    horseAlive: () => horse.living.alive,
    witnesses: () =>
      creatures
        .filter((c) => !c.isTree)
        .map((c) => ({
          id: `alpha:${c.key}`,
          group: c.groupId,
          x: c.x,
          z: c.z,
          location: 'overworld' as const,
          alive: c.living.alive,
          hostile: c.living.hostile,
        })),
    turnHostile: (ids, groups) => {
      for (const g of groups) hostileGroups.add(g);
      for (const c of creatures) {
        if (c.isTree) continue;
        if (ids.has(`alpha:${c.key}`) || hostileGroups.has(c.groupId)) {
          c.living.hostile = true;
          if (c.contactDamage <= 0) c.contactDamage = 4;
        }
      }
    },
    applyPlayerAttack: (playerX, playerZ, facingAngle, damage, reach, mounted) => {
      const result: AlphaCombatResult = {
        hits: 0,
        defeated: 0,
        defeatedNames: [],
        drops: { meat: 0, gold: 0, xp: 0 },
        materialDrops: { madeira: 0, pedra: 0, cristal: 0, gold: 0, xp: 0 },
        defeatedEntities: [],
        hitPositions: [],
      };
      const nowMs = Date.now();
      for (const c of creatures) {
        // Montado, o player não acerta a própria montaria (a pé, sim).
        if (mounted && c === horse) continue;
        const reachHere = c.isTree ? reach + 1.2 : reach;
        if (!isInAttackArc(playerX, playerZ, facingAngle, c.x, c.z, reachHere)) continue;
        if (c.isTree && c.decoration) {
          // Árvore = decoração: dano na DURAÇÃO, drop de madeira.
          const res = damageDecoration(c.decoration, damage, nowMs);
          if (res.damageDealt <= 0) continue;
          result.hits++;
          result.hitPositions.push({
            x: c.x,
            y: baseTerrainHeightAt(c.x, c.z) + c.size * 0.45,
            z: c.z,
            colorHex: 0x4ade80,
          });
          if (res.broke) {
            c.fallT = 0;
            c.deadForSec = 0;
            result.materialDrops.madeira += res.drop.madeira;
            result.materialDrops.xp += res.drop.xp;
            result.defeatedEntities.push({
              id: `alpha:${c.key}`, group: c.groupId, x: c.x, z: c.z,
              kind: 'decoration', label: 'Árvore elemental',
            });
          }
          continue;
        }
        if (!c.living.alive) continue;
        const res = applyDamage(c.living, damage, nowMs, { provoke: true });
        if (res.damageDealt <= 0) continue;
        result.hits++;
        result.hitPositions.push({
          x: c.x,
          y: baseTerrainHeightAt(c.x, c.z) + c.size * 0.45,
          z: c.z,
          colorHex: 0xef4444,
        });
        if (res.died) {
          result.defeated++;
          result.defeatedNames.push(c.key);
          c.fallT = 0;
          c.deadForSec = 0;
          const drop = dropsForLiving('creature', Math.round(c.living.maxHp / 6));
          result.drops.meat += drop.meat;
          result.drops.gold += drop.gold;
          result.drops.xp += drop.xp;
          result.defeatedEntities.push({
            id: `alpha:${c.key}`, group: c.groupId, x: c.x, z: c.z,
            kind: 'living', label: c.key,
          });
        }
      }
      return result;
    },
    update: (dt, elapsed, camera, location, player, mounted, topDown = false) => {
      root.visible = location === 'overworld';
      if (!root.visible) return { damageToPlayer: 0 };
      camera.getWorldPosition(camPos);
      const nowMs = Date.now();
      let damageToPlayer = 0;
      for (const c of creatures) {
        if (c.isTree && c.decoration) {
          // Decoração: repara após o tempo; quebrada achata e some.
          if (tickDecoration(c.decoration, nowMs)) {
            c.fallT = 0;
            c.deadForSec = 0;
            c.group.visible = true;
            c.mat.opacity = 1;
          }
          const flashTree = nowMs - c.decoration.lastHitAtMs < 160 && !c.decoration.broken;
          c.mat.color.setHex(flashTree ? 0xffc38a : 0xffffff);
          if (c.decoration.broken) {
            c.deadForSec += dt;
            c.fallT = Math.min(1, c.fallT + dt * 2);
            c.mat.opacity = Math.max(0.2, 1 - Math.max(0, c.deadForSec - 1));
            if (c.deadForSec > 2) c.group.visible = false;
          }
          c.group.position.set(c.x, baseTerrainHeightAt(c.x, c.z), c.z);
          c.sprite.rotation.set(
            topDown ? -Math.PI / 2 : -c.fallT * (Math.PI / 2) * 0.92,
            topDown ? Math.PI + c.heading : Math.atan2(camPos.x - c.x, camPos.z - c.z),
            0,
          );
          continue;
        }
        if (tickLiving(c.living, nowMs)) {
          c.x = c.homeX;
          c.z = c.homeZ;
          c.fallT = 0;
          c.deadForSec = 0;
          // Hostilidade de grupo persiste na sessão, mesmo após respawn.
          c.living.hostile = c.hostile || hostileGroups.has(c.groupId);
          if (c.living.hostile && c.contactDamage <= 0) c.contactDamage = 4;
          c.group.visible = true;
          c.mat.opacity = 1;
        }
        if (!c.living.alive) {
          c.deadForSec += dt;
          c.fallT = Math.min(1, c.fallT + dt * 2);
          c.mat.opacity = Math.max(0, 1 - Math.max(0, c.deadForSec - 1));
          c.group.position.set(c.x, baseTerrainHeightAt(c.x, c.z), c.z);
          c.sprite.rotation.set(
            topDown ? -Math.PI / 2 : -c.fallT * (Math.PI / 2) * 0.92,
            topDown ? Math.PI + c.heading : Math.atan2(camPos.x - c.x, camPos.z - c.z),
            0,
          );
          if (c.deadForSec > 2) c.group.visible = false;
          continue;
        }
        const distPlayer = Math.hypot(player.x - c.x, player.z - c.z);
        if (c === horse && mounted) {
          // Montado: o cavalo é comandado pelo jogador e anda com ele.
          c.x = player.x - Math.sin(player.facingAngle) * 0.4;
          c.z = player.z - Math.cos(player.facingAngle) * 0.4;
          c.heading = player.facingAngle;
        } else if ((c.hostile || c.living.hostile) && distPlayer < 11 && distPlayer > 1.4 && !c.isTree) {
          // Lobo/dragão (ou criatura provocada) persegue o player.
          const dx = player.x - c.x;
          const dz = player.z - c.z;
          const step = dt * (c.key === 'dragon' ? 2.6 : 3.1);
          c.x += (dx / distPlayer) * step;
          c.z += (dz / distPlayer) * step;
          c.heading = Math.atan2(dx, dz);
          c.sprite.scale.x = dx >= 0 ? 1 : -1;
        } else if (c.wanderRadius > 0) {
          const t = elapsed * c.speed * 0.22 + c.phase;
          const tx = c.homeX + Math.sin(t) * c.wanderRadius;
          const tz = c.homeZ + Math.cos(t * 0.83) * c.wanderRadius;
          const dx = tx - c.x;
          const dz = tz - c.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.05) {
            const step = Math.min(dist, dt * c.speed * 2.2);
            c.x += (dx / dist) * step;
            c.z += (dz / dist) * step;
            c.heading = Math.atan2(dx, dz);
            c.sprite.scale.x = dx >= 0 ? 1 : -1;
          }
        }
        if (
          c.contactDamage > 0 &&
          (c.hostile || c.living.hostile) &&
          distPlayer < 1.5 &&
          canDealContactDamage(c.lastContactAtMs, nowMs, 1000)
        ) {
          c.lastContactAtMs = nowMs;
          damageToPlayer += c.contactDamage;
        }
        const flash = nowMs - c.living.lastHitAtMs < 160;
        c.mat.color.setHex(flash ? 0xff8888 : 0xffffff);
        const bob = c.wanderRadius > 0 ? Math.abs(Math.sin(elapsed * 3 + c.phase)) * 0.07 : Math.sin(elapsed * 1.2 + c.phase) * 0.04;
        c.group.position.set(c.x, baseTerrainHeightAt(c.x, c.z) + (topDown ? 0.05 : bob), c.z);
        if (topDown) {
          // 8 superiores: deita o sprite alpha girando p/ a direção dele.
          c.sprite.rotation.set(-Math.PI / 2, Math.PI + c.heading, 0);
        } else {
          c.sprite.rotation.set(0, Math.atan2(camPos.x - c.x, camPos.z - c.z), 0);
        }
      }
      return { damageToPlayer };
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      window.removeEventListener('siliconage:creative', onCreative);
      shadowGeo.dispose();
      shadowMat.dispose();
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const mat = obj.material as THREE.MeshBasicMaterial;
          mat.map?.dispose();
          mat.dispose();
        }
      });
    },
  };
}
