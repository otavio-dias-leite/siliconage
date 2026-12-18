import * as THREE from 'three';
import type { EnemyArchetype } from './types';
import { buildEnemyModel, type EnemyRig } from './Characters';
import { resolveCircleAabbCollision, type Aabb } from './RpgRules';
import type { PooledVfxSystem } from './VfxAndAbilities';

export type EnemyState = 'idle' | 'chase' | 'kite' | 'windup' | 'attack' | 'recover' | 'stagger' | 'dying' | 'dead';

export interface EnemyEntity {
  id: string;
  name: string;
  archetype: EnemyArchetype;
  rig: EnemyRig;
  x: number;
  y: number;
  z: number;
  homeX: number;
  homeZ: number;
  yaw: number;
  vx: number;
  vz: number;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  xpReward: number;
  goldReward: number;
  radius: number;
  aggroRange: number;
  attackRange: number;
  speed: number;
  state: EnemyState;
  stateTimer: number;
  attackCooldown: number;
  hitFlashTimer: number;
  gaitPhase: number;
  hasDealtHitThisSwing: boolean;
  bossPhase: number;
  chargeDirX: number;
  chargeDirZ: number;
}

export interface EnemyAttackHitEvent {
  enemy: EnemyEntity;
  damage: number;
  heavy: boolean;
  knockX: number;
  knockZ: number;
}

export function spawnCrimsonCastleEnemies(
  scene: THREE.Scene,
  shadowTex: THREE.CanvasTexture,
  bossAlreadyDefeated = false,
): EnemyEntity[] {
  const configs: Array<{
    id: string;
    name: string;
    archetype: EnemyArchetype;
    x: number;
    z: number;
    hp: number;
    atk: number;
    def: number;
    xp: number;
    gold: number;
  }> = [
    // Bridge guard
    {
      id: 'sentinel_bridge',
      name: 'Sentinela de Ferro',
      archetype: 'sentinel',
      x: 0,
      z: 24,
      hp: 240,
      atk: 54,
      def: 16,
      xp: 95,
      gold: 35,
    },
    // Courtyard enemies (3 distinct archetypes!)
    {
      id: 'sentinel_court_w',
      name: 'Sentinela de Ferro',
      archetype: 'sentinel',
      x: -7.5,
      z: 6.5,
      hp: 260,
      atk: 58,
      def: 18,
      xp: 110,
      gold: 42,
    },
    {
      id: 'techno_court_e',
      name: 'Tecnomante do Vazio',
      archetype: 'technomancer',
      x: 8.5,
      z: -1.5,
      hp: 210,
      atk: 64,
      def: 12,
      xp: 130,
      gold: 55,
    },
    {
      id: 'charger_court_n',
      name: 'Cavaleiro Corrompido',
      archetype: 'charger',
      x: 0,
      z: -6.5,
      hp: 340,
      atk: 78,
      def: 24,
      xp: 165,
      gold: 70,
    },
    // Library guardian
    {
      id: 'techno_library',
      name: 'Tecnomante Arquivista',
      archetype: 'technomancer',
      x: -35,
      z: -2,
      hp: 230,
      atk: 68,
      def: 14,
      xp: 145,
      gold: 65,
    },
    // Throne Hall Boss: Arconte Malakor
    {
      id: 'boss_malakor',
      name: 'Arconte Malakor, Guardião do Silício',
      archetype: 'boss_malakor',
      x: 0,
      z: -33,
      hp: 1450,
      atk: 112,
      def: 32,
      xp: 900,
      gold: 450,
    },
  ];

  const list: EnemyEntity[] = [];
  for (const cfg of configs) {
    if (cfg.archetype === 'boss_malakor' && bossAlreadyDefeated) continue;
    const rig = buildEnemyModel(shadowTex, cfg.archetype);
    rig.root.position.set(cfg.x, 0, cfg.z);
    scene.add(rig.root);

    const isBoss = cfg.archetype === 'boss_malakor';
    list.push({
      id: cfg.id,
      name: cfg.name,
      archetype: cfg.archetype,
      rig,
      x: cfg.x,
      y: 0,
      z: cfg.z,
      homeX: cfg.x,
      homeZ: cfg.z,
      yaw: 0,
      vx: 0,
      vz: 0,
      hp: cfg.hp,
      maxHp: cfg.hp,
      atk: cfg.atk,
      def: cfg.def,
      xpReward: cfg.xp,
      goldReward: cfg.gold,
      radius: isBoss ? 1.25 : 0.68,
      aggroRange: isBoss ? 22 : cfg.archetype === 'technomancer' ? 17 : 13.5,
      attackRange: isBoss ? 4.4 : cfg.archetype === 'technomancer' ? 12.5 : cfg.archetype === 'charger' ? 7.5 : 2.6,
      speed: isBoss ? 4.8 : cfg.archetype === 'charger' ? 4.2 : cfg.archetype === 'technomancer' ? 3.5 : 3.9,
      state: 'idle',
      stateTimer: 0,
      attackCooldown: 0.8 + Math.random() * 0.6,
      hitFlashTimer: 0,
      gaitPhase: Math.random() * 6,
      hasDealtHitThisSwing: false,
      bossPhase: 1,
      chargeDirX: 0,
      chargeDirZ: 1,
    });
  }

  return list;
}

export function updateEnemiesAI(params: {
  enemies: EnemyEntity[];
  playerX: number;
  playerY: number;
  playerZ: number;
  dt: number;
  time: number;
  colliders: Aabb[];
  getGroundHeight: (x: number, z: number) => number;
  vfx: PooledVfxSystem;
  onTelegraphSound: () => void;
  onPlayerHit: (ev: EnemyAttackHitEvent) => void;
}): { inCombat: boolean; activeBoss: EnemyEntity | null } {
  const {
    enemies,
    playerX,
    playerY,
    playerZ,
    dt,
    time,
    colliders,
    getGroundHeight,
    vfx,
    onTelegraphSound,
    onPlayerHit,
  } = params;

  let inCombat = false;
  let activeBoss: EnemyEntity | null = null;

  // Attack token pool: cap simultaneous melee attackers at 2 for readable combat
  let activeMeleeTokens = 0;
  for (const e of enemies) {
    if (
      e.state !== 'dead' &&
      e.state !== 'dying' &&
      e.archetype !== 'technomancer' &&
      (e.state === 'windup' || e.state === 'attack')
    ) {
      activeMeleeTokens++;
    }
  }

  for (const e of enemies) {
    if (e.state === 'dead') continue;

    // Hit flash decay
    if (e.hitFlashTimer > 0) {
      e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);
      const flash = e.hitFlashTimer > 0 ? 1.3 : 0;
      for (const m of e.rig.hitFlashMaterials) {
        m.emissive.setHex(flash > 0 ? 0xffffff : 0x000000);
        m.emissiveIntensity = flash;
      }
    }

    // Dying KO topple / dissolve transition (0.45s)
    if (e.state === 'dying') {
      e.stateTimer -= dt;
      const p = 1 - Math.max(0, e.stateTimer / 0.45);
      e.rig.bodyPivot.rotation.x = p * (Math.PI / 2);
      e.rig.bodyPivot.scale.setScalar(
        (e.archetype === 'boss_malakor' ? 1.82 : e.archetype === 'charger' ? 1.18 : 1.0) * (1 - p * 0.45),
      );
      (e.rig.telegraphRing.material as THREE.MeshBasicMaterial).opacity = 0;
      if (e.stateTimer <= 0) {
        e.state = 'dead';
        e.rig.root.visible = false;
      }
      continue;
    }

    // Boss wings idle flap & phase 2 trigger
    if (e.archetype === 'boss_malakor') {
      if (e.bossPhase === 1 && e.hp <= e.maxHp * 0.5) {
        e.bossPhase = 2;
        e.speed = 6.0;
        vfx.spawnShockwave(e.x, e.y, e.z, 9.5, 0xd946ef, 0.7);
        vfx.spawnBurst(e.x, e.y + 2, e.z, 26, 0x22d3ee, 8, -4, 1.3, 0.8);
      }
      if (e.rig.wings) {
        const flap = Math.sin(time * (e.bossPhase === 2 ? 6.5 : 3.2)) * 0.25;
        e.rig.wings[0].rotation.y = 0.25 + flap;
        e.rig.wings[1].rotation.y = -0.25 - flap;
      }
    }

    // Knockback friction
    e.vx *= Math.exp(-8 * dt);
    e.vz *= Math.exp(-8 * dt);

    const dx = playerX - e.x;
    const dz = playerZ - e.z;
    const dist = Math.hypot(dx, dz);
    const dirX = dist > 0.001 ? dx / dist : 0;
    const dirZ = dist > 0.001 ? dz / dist : 1;

    // Boss activation only once player enters Throne Hall (z < -12.5)
    const canAggro =
      e.archetype === 'boss_malakor'
        ? playerZ < -12.5 && dist < e.aggroRange
        : dist < e.aggroRange && Math.abs(playerZ - e.homeZ) < 22;

    if (canAggro) {
      inCombat = true;
      if (e.archetype === 'boss_malakor') activeBoss = e;
    }

    if (e.attackCooldown > 0) e.attackCooldown = Math.max(0, e.attackCooldown - dt);

    // State Machine per Archetype
    const teleMat = e.rig.telegraphRing.material as THREE.MeshBasicMaterial;
    teleMat.opacity = 0;

    if (e.state === 'stagger') {
      e.stateTimer -= dt;
      e.rig.bodyPivot.rotation.z = Math.sin(time * 28) * 0.14;
      if (e.stateTimer <= 0) {
        e.rig.bodyPivot.rotation.z = 0;
        e.state = 'chase';
      }
    } else if (e.state === 'windup') {
      // Visible + audible windup telegraph (0.45 - 0.7s)
      e.stateTimer -= dt;
      const totalWind = e.archetype === 'boss_malakor' ? 0.65 : e.archetype === 'charger' ? 0.62 : 0.45;
      const prog = 1 - Math.max(0, e.stateTimer / totalWind);
      teleMat.opacity = 0.35 + prog * 0.55;
      e.rig.telegraphRing.scale.setScalar(0.8 + prog * 0.65);

      // Raise weapon arm high during telegraph
      e.rig.rightArm.rotation.x = -2.2 * prog;
      if (e.archetype !== 'charger') {
        e.yaw = Math.atan2(dirX, dirZ);
      }

      if (e.stateTimer <= 0) {
        e.state = 'attack';
        e.hasDealtHitThisSwing = false;
        e.stateTimer = e.archetype === 'charger' ? 0.42 : 0.24;
      }
    } else if (e.state === 'attack') {
      e.stateTimer -= dt;
      e.rig.rightArm.rotation.x = 1.25;

      if (e.archetype === 'technomancer') {
        if (!e.hasDealtHitThisSwing) {
          e.hasDealtHitThisSwing = true;
          vfx.spawnProjectile({
            fromPlayer: false,
            homing: false,
            x: e.x + dirX * 0.8,
            y: e.y + 1.4,
            z: e.z + dirZ * 0.8,
            vx: dirX * 13.5,
            vy: 0,
            vz: dirZ * 13.5,
            damage: e.atk,
            colorHex: 0x22d3ee,
            life: 2.4,
          });
          vfx.spawnBurst(e.x + dirX * 0.8, e.y + 1.4, e.z + dirZ * 0.8, 6, 0x22d3ee, 3.5, 0, 0.8, 0.35);
        }
      } else if (e.archetype === 'charger') {
        // Line-of-sight high-speed lance rush
        e.x += e.chargeDirX * 14.5 * dt;
        e.z += e.chargeDirZ * 14.5 * dt;
        if (!e.hasDealtHitThisSwing && dist < 2.2) {
          e.hasDealtHitThisSwing = true;
          onPlayerHit({
            enemy: e,
            damage: e.atk,
            heavy: true,
            knockX: e.chargeDirX * 9,
            knockZ: e.chargeDirZ * 9,
          });
        }
      } else if (e.archetype === 'boss_malakor') {
        if (!e.hasDealtHitThisSwing) {
          e.hasDealtHitThisSwing = true;
          const aoeRadius = e.bossPhase === 2 ? 6.2 : 4.8;
          vfx.spawnShockwave(e.x, e.y, e.z, aoeRadius, e.bossPhase === 2 ? 0xd946ef : 0xff2a55, 0.45);
          vfx.spawnBurst(e.x, e.y + 1.2, e.z, 18, 0xff2a55, 7, -5, 1.1, 0.5);
          if (dist < aoeRadius && Math.abs(playerY - e.y) < 2.4) {
            onPlayerHit({
              enemy: e,
              damage: e.bossPhase === 2 ? Math.round(e.atk * 1.2) : e.atk,
              heavy: true,
              knockX: dirX * 10,
              knockZ: dirZ * 10,
            });
          }
          // Phase 2 also launches 3 radial silicon bolts
          if (e.bossPhase === 2) {
            for (let b = -1; b <= 1; b++) {
              const ang = Math.atan2(dirX, dirZ) + b * 0.38;
              vfx.spawnProjectile({
                fromPlayer: false,
                homing: false,
                x: e.x,
                y: e.y + 1.6,
                z: e.z,
                vx: Math.sin(ang) * 12,
                vy: 0,
                vz: Math.cos(ang) * 12,
                damage: Math.round(e.atk * 0.72),
                colorHex: 0xd946ef,
                life: 2.5,
              });
            }
          }
        }
      } else {
        // Standard Sentinel melee sweep
        if (!e.hasDealtHitThisSwing && dist < 2.85) {
          e.hasDealtHitThisSwing = true;
          onPlayerHit({
            enemy: e,
            damage: e.atk,
            heavy: false,
            knockX: dirX * 6,
            knockZ: dirZ * 6,
          });
        }
      }

      if (e.stateTimer <= 0) {
        e.state = 'recover';
        e.stateTimer = e.archetype === 'boss_malakor' ? (e.bossPhase === 2 ? 0.55 : 0.85) : 0.65;
        e.attackCooldown = e.archetype === 'boss_malakor' ? 1.15 : 1.45;
      }
    } else if (e.state === 'recover') {
      e.stateTimer -= dt;
      e.rig.rightArm.rotation.x *= Math.exp(-8 * dt);
      if (e.stateTimer <= 0) {
        e.state = 'chase';
      }
    } else if (canAggro) {
      // Distinct Movement Policies per Archetype!
      e.yaw = Math.atan2(dirX, dirZ);
      let moveSpeed = 0;

      if (e.archetype === 'technomancer') {
        // KITER / RANGED POLICY: keeps optimal 7..11m range, strafes & retreats if player closes in
        if (dist < 6.0) {
          e.x -= dirX * e.speed * dt;
          e.z -= dirZ * e.speed * dt;
          moveSpeed = e.speed;
        } else if (dist > 11.5) {
          e.x += dirX * e.speed * dt;
          e.z += dirZ * e.speed * dt;
          moveSpeed = e.speed;
        } else {
          // Orbit strafe
          const strafeSign = e.id.length % 2 === 0 ? 1 : -1;
          e.x += -dirZ * strafeSign * e.speed * 0.65 * dt;
          e.z += dirX * strafeSign * e.speed * 0.65 * dt;
          moveSpeed = e.speed * 0.65;
        }

        if (dist <= e.attackRange && e.attackCooldown <= 0) {
          e.state = 'windup';
          e.stateTimer = 0.52;
          onTelegraphSound();
        }
      } else if (e.archetype === 'charger') {
        // LINE-OF-SIGHT CHARGER POLICY: stalks to mid range then locks direction and telegraphs charge
        if (dist > e.attackRange * 0.85) {
          e.x += dirX * e.speed * dt;
          e.z += dirZ * e.speed * dt;
          moveSpeed = e.speed;
        } else if (e.attackCooldown <= 0 && activeMeleeTokens < 2) {
          e.state = 'windup';
          e.stateTimer = 0.62;
          e.chargeDirX = dirX;
          e.chargeDirZ = dirZ;
          activeMeleeTokens++;
          onTelegraphSound();
        }
      } else {
        // CHASER / BOSS POLICY
        if (dist > e.attackRange * 0.82) {
          e.x += dirX * e.speed * dt;
          e.z += dirZ * e.speed * dt;
          moveSpeed = e.speed;
        } else if (e.attackCooldown <= 0 && (e.archetype === 'boss_malakor' || activeMeleeTokens < 2)) {
          e.state = 'windup';
          e.stateTimer = e.archetype === 'boss_malakor' ? 0.65 : 0.45;
          if (e.archetype !== 'boss_malakor') activeMeleeTokens++;
          onTelegraphSound();
        }
      }

      // Distance-synced walk gait
      e.gaitPhase += moveSpeed * dt * 2.3;
      const swing = moveSpeed > 0.2 ? Math.sin(e.gaitPhase) * 0.55 : 0;
      e.rig.leftLeg.rotation.x = swing;
      e.rig.rightLeg.rotation.x = -swing;
      e.rig.leftArm.rotation.x = -swing * 0.7;
      e.rig.rightArm.rotation.x = swing * 0.4;
    } else {
      // Idle patrol / return gently toward home
      const hdx = e.homeX - e.x;
      const hdz = e.homeZ - e.z;
      const hDist = Math.hypot(hdx, hdz);
      if (hDist > 1.2) {
        e.x += (hdx / hDist) * e.speed * 0.55 * dt;
        e.z += (hdz / hDist) * e.speed * 0.55 * dt;
        e.yaw = Math.atan2(hdx, hdz);
        e.gaitPhase += e.speed * 0.55 * dt * 2.2;
        const swing = Math.sin(e.gaitPhase) * 0.4;
        e.rig.leftLeg.rotation.x = swing;
        e.rig.rightLeg.rotation.x = -swing;
      } else {
        e.rig.leftLeg.rotation.x *= 0.85;
        e.rig.rightLeg.rotation.x *= 0.85;
      }
    }

    // Apply knockback & wall collisions
    e.x += e.vx * dt;
    e.z += e.vz * dt;
    const col = resolveCircleAabbCollision(e.x, e.z, e.radius, colliders);
    e.x = col.x;
    e.z = col.z;
    e.y = getGroundHeight(e.x, e.z);

    e.rig.root.position.set(e.x, e.y, e.z);
    e.rig.root.rotation.y = e.yaw + Math.PI; // Facing -Z locally
    e.rig.coreMesh.rotation.y += dt * 2.4;
  }

  return { inCombat, activeBoss };
}
