import * as THREE from 'three';
import { CatalogSpriteTexture, scaleOf, slimeAsset } from './CatalogSprites';
import { direction8FromAngle } from './Direction8';
import {
  applyDamage,
  canDealContactDamage,
  createLiving,
  isInAttackArc,
  type LivingState,
} from './Living';
import { slimeGroupFor, type GroupId, type WitnessEntity } from './Groups';
import { REGIONS, baseTerrainHeightAt } from './WorldRegions';
import type { RegionId, WorldSlimeSyncState } from './types';

/**
 * Slimes elementais novos do catálogo, por região/elemento (8 lados +
 * 8 superiores), vivos: HP, dano do player, morte achatando + drop,
 * respawn, e dano de contato quando encostam no player (perseguem de
 * perto). A sincronização online (WorldSlimeSyncState) não muda.
 */

const SLIME_COLORS: Record<RegionId, number> = {
  meadow: 0x4ade80,
  magma: 0xf97316,
  mountains: 0x99f6e4,
  beach: 0x38bdf8,
};

const SLIME_CONTACT_DAMAGE: Record<RegionId, number> = {
  meadow: 5,
  beach: 6,
  mountains: 7,
  magma: 9,
};

interface SlimeEntity {
  id: number;
  slimeId: string;
  region: RegionId;
  variant: number;
  homeX: number;
  homeZ: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  facingAngle: number;
  hopTimer: number;
  hopPhase: number;
  isHopping: boolean;
  living: LivingState;
  hitFlash: number;
  hitSeq: number;
  dyingUntilMs: number;
  lastContactAtMs: number;
  mesh: THREE.Mesh;
  shadow: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  slot: CatalogSpriteTexture;
  baseScale: number;
}

export interface SlimeCombatResult {
  hits: number;
  defeated: number;
  defeatedRegions: RegionId[];
  defeatedEntities: Array<{
    id: string; group: GroupId; x: number; z: number;
    kind: 'living'; label: string;
  }>;
  hitPositions: Array<{ x: number; y: number; z: number; colorHex: number }>;
  changedSlimes: WorldSlimeSyncState[];
}

export interface SlimeWorldSystem {
  root: THREE.Group;
  update: (
    dt: number,
    elapsed: number,
    camera: THREE.Camera,
    player: { x: number; z: number },
    topDown: boolean,
  ) => { damageToPlayer: number };
  applyPlayerAttack: (
    playerX: number,
    playerZ: number,
    facingAngle: number,
    damage: number,
    reach: number,
    attackerUid: string,
    attackerName: string,
  ) => SlimeCombatResult;
  witnesses: () => WitnessEntity[];
  turnHostile: (ids: ReadonlySet<string>, groups: ReadonlySet<GroupId>) => void;
  applyRemoteSlimeStates: (
    states: WorldSlimeSyncState[],
    myUid: string,
    onRemoteImpact?: (x: number, y: number, z: number, colorHex: number) => void,
  ) => void;
  dispose: () => void;
}

export function createSlimeWorldSystem(
  contactShadowTex: THREE.CanvasTexture,
): SlimeWorldSystem {
  const root = new THREE.Group();
  const slimes: SlimeEntity[] = [];
  const slimeById = new Map<string, SlimeEntity>();
  const spriteGeo = new THREE.PlaneGeometry(1.55, 1.55);
  spriteGeo.translate(0, 0.72, 0);
  const shadowGeo = new THREE.CircleGeometry(0.55, 18);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });

  const regions: RegionId[] = ['meadow', 'magma', 'mountains', 'beach'];
  let idCounter = 1;
  for (const regId of regions) {
    const reg = REGIONS[regId];
    const count = 7;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + 0.45;
      const baseRadius = regId === 'meadow' ? 22 : 14;
      const radius = baseRadius + (i % 3) * 8;
      const hx = reg.centerX + Math.cos(ang) * radius;
      const hz = reg.centerZ + Math.sin(ang) * radius + (regId === 'meadow' ? 2 : 6);
      const hy = baseTerrainHeightAt(hx, hz);
      const entry = slimeAsset(regId, i);
      const slot = new CatalogSpriteTexture(256);
      slot.setView(entry, 'S', false);
      const mat = new THREE.MeshBasicMaterial({
        map: slot.texture,
        transparent: true,
        alphaTest: 0.08,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(spriteGeo, mat);
      mesh.rotation.order = 'YXZ';
      mesh.position.set(hx, hy, hz);
      mesh.renderOrder = 2;
      root.add(mesh);
      const shadow = new THREE.Mesh(shadowGeo, shadowMat);
      shadow.position.set(hx, hy + 0.03, hz);
      shadow.renderOrder = 1;
      root.add(shadow);
      const entity: SlimeEntity = {
        id: idCounter++,
        slimeId: `${regId}_${i}`,
        region: regId,
        variant: i,
        homeX: hx,
        homeZ: hz,
        x: hx,
        y: hy,
        z: hz,
        vx: 0,
        vz: 0,
        facingAngle: ang,
        hopTimer: 0.6 + ((i * 0.47) % 1.8),
        hopPhase: 0,
        isHopping: false,
        living: createLiving('creature', 3, true),
        hitFlash: 0,
        hitSeq: 0,
        dyingUntilMs: 0,
        lastContactAtMs: 0,
        mesh,
        shadow,
        mat,
        slot,
        baseScale: entry ? scaleOf(entry) : 1,
      };
      slimes.push(entity);
      slimeById.set(entity.slimeId, entity);
    }
  }

  const camPos = new THREE.Vector3();

  const syncState = (
    s: SlimeEntity,
    attackerUid: string,
    attackerName: string,
  ): WorldSlimeSyncState => ({
    slimeId: s.slimeId,
    region: s.region,
    hp: s.living.hp,
    maxHp: s.living.maxHp,
    respawnAtMs: s.living.respawnAtMs,
    lastHitByUid: attackerUid,
    lastHitByName: attackerName,
    hitSeq: s.hitSeq,
    x: s.x,
    z: s.z,
  });

  return {
    root,
    update: (dt, elapsed, camera, player, topDown) => {
      camera.getWorldPosition(camPos);
      const nowMs = Date.now();
      let damageToPlayer = 0;

      for (const s of slimes) {
        if (!s.living.alive) {
          if (nowMs >= s.living.respawnAtMs && s.living.respawnAtMs > 0) {
            s.living.alive = true;
            s.living.hp = s.living.maxHp;
            s.living.respawnAtMs = 0;
            s.living.hostile = true;
            s.x = s.homeX;
            s.z = s.homeZ;
            s.dyingUntilMs = 0;
            s.mesh.visible = true;
            s.shadow.visible = true;
            s.mat.opacity = 1;
            s.mesh.scale.setScalar(s.baseScale);
          } else if (nowMs < s.dyingUntilMs) {
            // Morte: achata e some.
            const t = 1 - (s.dyingUntilMs - nowMs) / 700;
            s.mesh.visible = true;
            s.mesh.scale.set(
              s.baseScale * (1 + t * 0.5),
              s.baseScale * Math.max(0.12, 1 - t * 0.88),
              s.baseScale,
            );
            s.mat.opacity = 1 - t * 0.7;
            continue;
          } else {
            s.mesh.visible = false;
            s.shadow.visible = false;
            continue;
          }
        }

        const windBoost = s.region === 'mountains' ? 1.35 : 1.0;
        const distPlayer = Math.hypot(player.x - s.x, player.z - s.z);
        if (s.isHopping) {
          s.hopPhase += dt * 2.15 * windBoost;
          s.x += s.vx * dt;
          s.z += s.vz * dt;
          if (Math.hypot(s.vx, s.vz) > 0.1) {
            s.facingAngle = Math.atan2(s.vx, s.vz);
          }
          if (s.hopPhase >= 1) {
            s.isHopping = false;
            s.hopPhase = 0;
            s.vx = 0;
            s.vz = 0;
            s.hopTimer = distPlayer < 10 ? 0.35 : 1.1 + ((s.id * 0.37) % 1.4);
          }
        } else {
          s.hopTimer -= dt;
          if (distPlayer < 10) {
            s.facingAngle = Math.atan2(player.x - s.x, player.z - s.z);
          }
          if (s.hopTimer <= 0) {
            s.isHopping = true;
            s.hopPhase = 0;
            let ang: number;
            if (distPlayer < 10 && distPlayer > 1.2) {
              // Hostil: pula em direção ao player.
              ang = Math.atan2(player.z - s.z, player.x - s.x) + (Math.random() - 0.5) * 0.35;
            } else {
              const distHome = Math.hypot(s.homeX - s.x, s.homeZ - s.z);
              ang =
                distHome > 10
                  ? Math.atan2(s.homeZ - s.z, s.homeX - s.x) + (Math.random() - 0.5) * 0.6
                  : Math.random() * Math.PI * 2;
            }
            const spd = (2.4 + Math.random() * 1.4) * windBoost;
            s.vx = Math.cos(ang) * spd;
            s.vz = Math.sin(ang) * spd;
          }
        }

        // Dano de contato: slime encostando machuca (com cooldown).
        if (
          distPlayer < 1.15 &&
          canDealContactDamage(s.lastContactAtMs, nowMs, 900)
        ) {
          s.lastContactAtMs = nowMs;
          damageToPlayer += SLIME_CONTACT_DAMAGE[s.region];
        }

        const groundY = baseTerrainHeightAt(s.x, s.z);
        const hopHeight = s.isHopping
          ? Math.sin(s.hopPhase * Math.PI) * (s.region === 'mountains' ? 1.5 : 0.95)
          : 0;
        s.y = groundY + hopHeight;
        if (s.hitFlash > 0) s.hitFlash = Math.max(0, s.hitFlash - dt);
        s.mat.color.setHex(s.hitFlash > 0 ? 0xffaaaa : 0xffffff);
        s.mat.opacity = 1;

        const squash = s.isHopping
          ? 1 + Math.sin(s.hopPhase * Math.PI) * 0.12
          : 1 + Math.sin(elapsed * 2.6 + s.id) * 0.05;
        s.mesh.scale.set(s.baseScale * squash, s.baseScale / squash, s.baseScale);
        s.mesh.position.set(s.x, topDown ? groundY + 0.06 + hopHeight : s.y, s.z);
        const yawToCam = Math.atan2(camPos.x - s.x, camPos.z - s.z);
        const direction = direction8FromAngle(s.facingAngle, yawToCam);
        s.slot.setView(slimeAsset(s.region, s.variant), direction, topDown);
        if (topDown) {
          s.mesh.rotation.set(-Math.PI / 2, Math.PI + s.facingAngle, 0);
        } else {
          s.mesh.rotation.set(0, yawToCam, 0);
        }
        const shadowScale = Math.max(0.55, 1 - hopHeight * 0.25);
        s.shadow.position.set(s.x, groundY + 0.03, s.z);
        s.shadow.scale.set(shadowScale, 1, shadowScale);
        s.shadow.visible = true;
        s.mesh.visible = true;
      }
      return { damageToPlayer };
    },

    applyPlayerAttack: (playerX, playerZ, facingAngle, damage, reach, attackerUid, attackerName) => {
      const result: SlimeCombatResult = {
        hits: 0,
        defeated: 0,
        defeatedRegions: [],
        defeatedEntities: [],
        hitPositions: [],
        changedSlimes: [],
      };
      const nowMs = Date.now();
      for (const s of slimes) {
        if (!s.living.alive) continue;
        if (!isInAttackArc(playerX, playerZ, facingAngle, s.x, s.z, reach)) continue;
        const res = applyDamage(s.living, damage, nowMs, { provoke: true });
        if (res.damageDealt <= 0) continue;
        s.hitFlash = 0.28;
        s.hitSeq++;
        s.isHopping = true;
        s.hopPhase = 0.15;
        const dx = s.x - playerX;
        const dz = s.z - playerZ;
        const dist = Math.hypot(dx, dz);
        const push = dist > 0.01 ? 5.5 / dist : 5.5;
        s.vx = dx * push;
        s.vz = dz * push;
        result.hits++;
        result.hitPositions.push({
          x: s.x,
          y: s.y + 0.65,
          z: s.z,
          colorHex: SLIME_COLORS[s.region],
        });
        if (res.died) {
          result.defeated++;
          result.defeatedRegions.push(s.region);
          result.defeatedEntities.push({
            id: s.slimeId, group: slimeGroupFor(s.region), x: s.x, z: s.z,
            kind: 'living', label: 'Slime',
          });
          s.dyingUntilMs = nowMs + 700;
          s.isHopping = false;
        }
        result.changedSlimes.push(syncState(s, attackerUid, attackerName));
      }
      return result;
    },

    witnesses: () =>
      slimes.map((s) => ({
        id: s.slimeId,
        group: slimeGroupFor(s.region),
        x: s.x,
        z: s.z,
        location: 'overworld' as const,
        alive: s.living.alive,
        hostile: s.living.hostile,
      })),
    // Slimes já são hostis por natureza; o grupo fica registrado p/ a
    // relação da sessão (toast/feed) e respawn continua hostil.
    turnHostile: (_ids, _groups) => {
      for (const s of slimes) s.living.hostile = true;
    },
    applyRemoteSlimeStates: (states, myUid, onRemoteImpact) => {
      const nowMs = Date.now();
      for (const remote of states) {
        const s = slimeById.get(remote.slimeId);
        if (!s) continue;
        if (remote.hitSeq <= s.hitSeq && remote.lastHitByUid === myUid) continue;
        const isNewRemoteHit = remote.hitSeq > s.hitSeq && remote.lastHitByUid !== myUid;
        s.hitSeq = Math.max(s.hitSeq, remote.hitSeq);
        s.living.hp = remote.hp;
        s.living.respawnAtMs = remote.respawnAtMs > nowMs ? remote.respawnAtMs : 0;
        s.living.alive = s.living.respawnAtMs === 0 && remote.hp > 0;
        if (!s.living.alive && isNewRemoteHit) {
          s.dyingUntilMs = nowMs + 700;
        }
        if (isNewRemoteHit) {
          s.hitFlash = 0.32;
          s.isHopping = true;
          s.hopPhase = 0.15;
          onRemoteImpact?.(s.x, s.y + 0.65, s.z, SLIME_COLORS[s.region]);
        }
      }
    },

    dispose: () => {
      spriteGeo.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      for (const s of slimes) {
        s.mat.dispose();
        s.slot.dispose();
      }
    },
  };
}
