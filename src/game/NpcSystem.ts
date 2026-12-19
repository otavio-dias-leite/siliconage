import * as THREE from 'three';
import { direction8FromAngle } from './Direction8';
import {
  compositeNpcWithHandItem,
  getCachedLayeredAtlas,
  loadSharedLayeredAtlas,
  makeNameTagTexture,
} from './LayeredChibiActor';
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
import { npcGroupFor, type GroupId, type WitnessEntity } from './Groups';
import {
  WORLD_NPCS,
  groundHeightForLocation,
  resolveCollisionsForLocation,
} from './WorldRegions';
import type { LocationId, NpcDefinition, NpcRole } from './types';

/**
 * NPCs/personagens vivos: arte nova do catálogo (8 lados + 8 superiores),
 * item de mão sincronizado, HP — recebem dano do player, morrem (queda +
 * drop de ouro/XP), respawnam, e provocados revidam com dano de contato
 * (o guerreiro Vargas é o mais perigoso).
 */

const NPC_HP: Record<NpcRole, number> = {
  barkeep: 12,
  blacksmith: 18,
  alchemist: 10,
  conductor: 22,
  elder: 8,
  mage: 14,
};

const NPC_CONTACT_DAMAGE: Record<NpcRole, number> = {
  barkeep: 4,
  blacksmith: 6,
  alchemist: 5,
  conductor: 9,
  elder: 3,
  mage: 7,
};

interface NpcInstance {
  def: NpcDefinition;
  groupId: GroupId;
  living: LivingState;
  homeX: number;
  homeZ: number;
  x: number;
  z: number;
  facingAngle: number;
  fallT: number;
  deadForSec: number;
  lastContactAtMs: number;
  attackCycle: number;
  group: THREE.Group;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  tex: THREE.CanvasTexture;
  spriteMesh: THREE.Mesh;
  spriteMat: THREE.MeshBasicMaterial;
  nameMesh: THREE.Mesh;
  nameTex: THREE.CanvasTexture;
  seedPhase: number;
  lastRedrawAt: number;
  lastViewKey: string;
}

export interface NpcCombatResult {
  hits: number;
  defeated: number;
  defeatedNames: string[];
  defeatedEntities: Array<{
    id: string; group: GroupId; x: number; z: number;
    location: LocationId; kind: 'living'; label: string;
  }>;
  drops: LivingDrop;
  hitPositions: Array<{ x: number; y: number; z: number; colorHex: number }>;
}

export interface NpcWorldSystem {
  root: THREE.Group;
  update: (
    dt: number,
    elapsed: number,
    camera: THREE.Camera,
    activeLocation: LocationId,
    player: { x: number; z: number },
    topDown: boolean,
  ) => { damageToPlayer: number };
  applyPlayerAttack: (
    playerX: number,
    playerZ: number,
    facingAngle: number,
    damage: number,
    reach: number,
    location: LocationId,
  ) => NpcCombatResult;
  isNpcAlive: (npcId: string) => boolean;
  witnesses: () => WitnessEntity[];
  turnHostile: (ids: ReadonlySet<string>, groups: ReadonlySet<GroupId>) => void;
  dispose: () => void;
}

export function createNpcWorldSystem(
  contactShadowTex: THREE.CanvasTexture,
): NpcWorldSystem {
  const root = new THREE.Group();
  void loadSharedLayeredAtlas();

  const spriteGeo = new THREE.PlaneGeometry(2.72, 2.72);
  spriteGeo.translate(0, 1.2, 0);
  const shadowGeo = new THREE.CircleGeometry(0.78, 20);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });
  const nameGeo = new THREE.PlaneGeometry(3.15, 0.44);

  const npcs: NpcInstance[] = WORLD_NPCS.map((def, idx) => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;

    const group = new THREE.Group();
    const gy = groundHeightForLocation(def.x, def.z, def.location);
    group.position.set(def.x, gy, def.z);

    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.position.y = 0.035;
    shadow.renderOrder = 1;
    group.add(shadow);

    const spriteMat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      alphaTest: 0.06,
      side: THREE.DoubleSide,
    });
    const spriteMesh = new THREE.Mesh(spriteGeo, spriteMat);
    spriteMesh.rotation.order = 'YXZ';
    spriteMesh.renderOrder = 3;
    group.add(spriteMesh);

    const nameTex = makeNameTagTexture(`${def.name} · ${def.title}`, '#f59e0b');
    const nameMat = new THREE.MeshBasicMaterial({
      map: nameTex,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const nameMesh = new THREE.Mesh(nameGeo, nameMat);
    nameMesh.rotation.order = 'YXZ';
    nameMesh.position.y = 2.95;
    nameMesh.renderOrder = 5;
    group.add(nameMesh);
    root.add(group);

    return {
      def,
      groupId: npcGroupFor(def.id, def.role, def.location),
      living: createLiving('npc', NPC_HP[def.role]),
      homeX: def.x,
      homeZ: def.z,
      x: def.x,
      z: def.z,
      facingAngle: 0,
      fallT: 0,
      deadForSec: 0,
      lastContactAtMs: 0,
      attackCycle: 0,
      group,
      canvas,
      ctx,
      tex,
      spriteMesh,
      spriteMat,
      nameMesh,
      nameTex,
      seedPhase: idx * 1.17,
      lastRedrawAt: -10,
      lastViewKey: '',
    };
  });

  const camPos = new THREE.Vector3();
  const hostileGroups = new Set<GroupId>();

  return {
    root,
    witnesses: () =>
      npcs.map((n) => ({
        id: n.def.id,
        group: n.groupId,
        x: n.x,
        z: n.z,
        location: n.def.location,
        alive: n.living.alive,
        hostile: n.living.hostile,
      })),
    turnHostile: (ids, groups) => {
      for (const g of groups) hostileGroups.add(g);
      for (const n of npcs) {
        if (ids.has(n.def.id) || hostileGroups.has(n.groupId)) {
          n.living.hostile = true;
        }
      }
    },
    isNpcAlive: (npcId) =>
      npcs.find((n) => n.def.id === npcId)?.living.alive ?? false,

    applyPlayerAttack: (playerX, playerZ, facingAngle, damage, reach, location) => {
      const result: NpcCombatResult = {
        hits: 0,
        defeated: 0,
        defeatedNames: [],
        defeatedEntities: [],
        drops: { meat: 0, gold: 0, xp: 0 },
        hitPositions: [],
      };
      const nowMs = Date.now();
      for (const npc of npcs) {
        if (npc.def.location !== location || !npc.living.alive) continue;
        if (!isInAttackArc(playerX, playerZ, facingAngle, npc.x, npc.z, reach)) {
          continue;
        }
        const res = applyDamage(npc.living, damage, nowMs, { provoke: true });
        if (res.damageDealt <= 0) continue;
        result.hits++;
        npc.facingAngle = Math.atan2(playerX - npc.x, playerZ - npc.z);
        result.hitPositions.push({
          x: npc.x,
          y: groundHeightForLocation(npc.x, npc.z, location) + 1.3,
          z: npc.z,
          colorHex: 0xef4444,
        });
        if (res.died) {
          result.defeated++;
          result.defeatedNames.push(npc.def.name);
          result.defeatedEntities.push({
            id: npc.def.id, group: npc.groupId, x: npc.x, z: npc.z,
            location: npc.def.location, kind: 'living', label: npc.def.name,
          });
          npc.fallT = 0;
          npc.deadForSec = 0;
          const drop = dropsForLiving('npc', Math.round(NPC_HP[npc.def.role] / 6));
          result.drops.gold += drop.gold;
          result.drops.xp += drop.xp;
          result.drops.meat += drop.meat;
        }
      }
      return result;
    },

    update: (dt, elapsed, camera, activeLocation, player, topDown) => {
      const atlas = getCachedLayeredAtlas();
      camera.getWorldPosition(camPos);
      const nowMs = Date.now();
      let damageToPlayer = 0;

      for (const npc of npcs) {
        // Respawn vale mesmo fora da location ativa.
        if (tickLiving(npc.living, nowMs)) {
          npc.x = npc.homeX;
          npc.z = npc.homeZ;
          npc.fallT = 0;
          npc.deadForSec = 0;
          // Grupo que se voltou contra o player continua inimigo na sessão.
          if (hostileGroups.has(npc.groupId)) npc.living.hostile = true;
          npc.group.visible = npc.def.location === activeLocation;
        }
        const isVisible = npc.def.location === activeLocation;
        npc.group.visible = isVisible;
        if (!isVisible) continue;

        const gy = groundHeightForLocation(npc.x, npc.z, npc.def.location);
        const distPlayer = Math.hypot(player.x - npc.x, player.z - npc.z);
        let attackProgress = -1;

        if (!npc.living.alive) {
          npc.deadForSec += dt;
          npc.fallT = Math.min(1, npc.fallT + dt * 2.2);
          npc.spriteMat.opacity = Math.max(0, 1 - Math.max(0, npc.deadForSec - 0.9));
          npc.nameMesh.visible = false;
          if (npc.deadForSec > 1.8) npc.group.visible = false;
        } else {
          npc.spriteMat.opacity = 1;
          npc.nameMesh.visible = true;
          npc.fallT = Math.max(0, npc.fallT - dt * 3);
          if (npc.living.hostile) {
            // Provocado: persegue (com coleira) e bate de perto.
            npc.facingAngle = Math.atan2(player.x - npc.x, player.z - npc.z);
            const distHome = Math.hypot(npc.x - npc.homeX, npc.z - npc.homeZ);
            if (distPlayer > 1.5 && distHome < 10) {
              const speed = npc.def.role === 'conductor' ? 3.6 : 2.8;
              const nx = npc.x + Math.sin(npc.facingAngle) * speed * dt;
              const nz = npc.z + Math.cos(npc.facingAngle) * speed * dt;
              const resolved = resolveCollisionsForLocation(nx, nz, npc.def.location, 0.45);
              npc.x = resolved.x;
              npc.z = resolved.z;
            }
            if (distPlayer <= 1.9) {
              npc.attackCycle = (npc.attackCycle + dt * 1.4) % 1;
              attackProgress = npc.attackCycle;
              if (canDealContactDamage(npc.lastContactAtMs, nowMs, 1000)) {
                npc.lastContactAtMs = nowMs;
                damageToPlayer += NPC_CONTACT_DAMAGE[npc.def.role];
              }
            }
          } else if (distPlayer < 6.5) {
            // Olha para o jogador que se aproxima.
            npc.facingAngle = Math.atan2(player.x - npc.x, player.z - npc.z);
          } else {
            // Idle: volta para casa e balança o olhar.
            const dx = npc.homeX - npc.x;
            const dz = npc.homeZ - npc.z;
            if (Math.hypot(dx, dz) > 0.2) {
              npc.x += dx * Math.min(1, dt * 1.5);
              npc.z += dz * Math.min(1, dt * 1.5);
            }
            npc.facingAngle = Math.sin(elapsed * 0.4 + npc.seedPhase) * 0.5;
          }
        }

        npc.group.position.set(npc.x, gy, npc.z);
        const yawToCamera = Math.atan2(camPos.x - npc.x, camPos.z - npc.z);
        const direction = direction8FromAngle(npc.facingAngle, yawToCamera);
        const viewKey = `${direction}|${topDown ? 'td' : 'side'}|${attackProgress >= 0 ? 'atk' : 'idle'}|${npc.living.alive}`;
        if (viewKey !== npc.lastViewKey || elapsed - npc.lastRedrawAt >= 0.065) {
          npc.lastViewKey = viewKey;
          npc.lastRedrawAt = elapsed;
          compositeNpcWithHandItem(
            npc.ctx,
            atlas,
            npc.def.role,
            npc.def.heldItem,
            elapsed,
            npc.seedPhase,
            npc.def.id,
            { direction, topDown, attackProgress },
          );
          npc.tex.needsUpdate = true;
        }
        const flash = nowMs - npc.living.lastHitAtMs < 160 && npc.living.alive;
        npc.spriteMat.color.setHex(flash ? 0xff8888 : 0xffffff);

        if (topDown) {
          npc.spriteMesh.position.set(0, 0.06, 0);
          npc.spriteMesh.rotation.set(-Math.PI / 2, Math.PI + npc.facingAngle, 0);
          const fx = Math.sin(npc.facingAngle);
          const fz = Math.cos(npc.facingAngle);
          npc.nameMesh.position.set(fx * 1.9, 0.1, fz * 1.9);
          npc.nameMesh.rotation.set(-Math.PI / 2, Math.PI + npc.facingAngle, 0);
        } else {
          npc.spriteMesh.position.set(0, -npc.fallT * 0.1, 0);
          npc.spriteMesh.rotation.set(
            -npc.fallT * (Math.PI / 2) * 0.92,
            yawToCamera,
            0,
          );
          npc.nameMesh.position.set(0, 2.95 - npc.fallT * 1.6, 0);
          npc.nameMesh.rotation.set(0, yawToCamera, 0);
        }
      }
      return { damageToPlayer };
    },

    dispose: () => {
      spriteGeo.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      nameGeo.dispose();
      for (const npc of npcs) {
        npc.tex.dispose();
        npc.nameTex.dispose();
        npc.spriteMat.dispose();
        (npc.nameMesh.material as THREE.Material).dispose();
      }
    },
  };
}
