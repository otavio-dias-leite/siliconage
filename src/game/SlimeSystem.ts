import * as THREE from 'three';
import { loadImageElement, sliceCutoutSpriteCell } from './TilesetSlicer';
import { REGIONS, baseTerrainHeightAt } from './WorldRegions';
import type { RegionId, WorldSlimeSyncState } from './types';

import slimesTilesetUrl from '../assets/images/slimes_elemental_tileset_1797623975597.jpg';

export const SLIMES_TILESET_URL = slimesTilesetUrl;

const BIOME_ROW_MAP: Record<RegionId, number> = {
  meadow: 0,
  magma: 1,
  mountains: 2,
  beach: 3,
};

interface SlimeEntity {
  id: number;
  slimeId: string;
  region: RegionId;
  homeX: number;
  homeZ: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  hopTimer: number;
  hopPhase: number;
  isHopping: boolean;
  hp: number;
  maxHp: number;
  hitFlash: number;
  hitSeq: number;
  respawnAtMs: number;
  mesh: THREE.Mesh;
  shadow: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
}

export interface SlimeCombatResult {
  hits: number;
  defeated: number;
  defeatedRegions: RegionId[];
  hitPositions: Array<{ x: number; y: number; z: number; colorHex: number }>;
  changedSlimes: WorldSlimeSyncState[];
}

export interface SlimeWorldSystem {
  root: THREE.Group;
  update: (dt: number, elapsed: number, camera: THREE.Camera) => void;
  applyPlayerAttack: (
    playerX: number,
    playerZ: number,
    facingAngle: number,
    damage: number,
    reach: number,
    attackerUid: string,
    attackerName: string,
  ) => SlimeCombatResult;
  applyRemoteSlimeStates: (
    states: WorldSlimeSyncState[],
    myUid: string,
    onRemoteImpact?: (x: number, y: number, z: number, colorHex: number) => void,
  ) => void;
  dispose: () => void;
}

const SLIME_COLORS: Record<RegionId, number> = {
  meadow: 0x4ade80,
  magma: 0xf97316,
  mountains: 0x99f6e4,
  beach: 0x38bdf8,
};

/**
 * Spawns and animates elemental 2D sprite slimes across ALL 4 biomes,
 * synchronized in real time across ALL online players via Firestore `world_slimes`!
 */
export function createSlimeWorldSystem(contactShadowTex: THREE.CanvasTexture): SlimeWorldSystem {
  const root = new THREE.Group();
  let disposed = false;

  const frameTextures: THREE.CanvasTexture[][] = [];
  const placeholderCanvas = document.createElement('canvas');
  placeholderCanvas.width = 256;
  placeholderCanvas.height = 256;

  for (let r = 0; r < 4; r++) {
    const rowTex: THREE.CanvasTexture[] = [];
    for (let c = 0; c < 4; c++) {
      const tex = new THREE.CanvasTexture(placeholderCanvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      rowTex.push(tex);
    }
    frameTextures.push(rowTex);
  }

  loadImageElement(SLIMES_TILESET_URL)
    .then((img) => {
      if (disposed) return;
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          const sliced = sliceCutoutSpriteCell(img, 4, 4, c, r, 256, {
            insetPx: 4,
            whiteThreshold: 235,
            maxChroma: 26,
            baselineRatio: 0.94,
            fillHeightRatio: 0.82,
          });
          frameTextures[r][c].image = sliced;
          frameTextures[r][c].needsUpdate = true;
        }
      }
    })
    .catch((err) => console.error('Failed to load slimes tileset:', err));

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
    const row = BIOME_ROW_MAP[regId];
    const count = 7;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + 0.45;
      // Keep Meadow slimes gracefully outside the Village buildings plaza (radius >= 21)!
      const baseRadius = regId === 'meadow' ? 22 : 14;
      const radius = baseRadius + (i % 3) * 8;
      const hx = reg.centerX + Math.cos(ang) * radius;
      const hz = reg.centerZ + Math.sin(ang) * radius + (regId === 'meadow' ? 2 : 6);
      const hy = baseTerrainHeightAt(hx, hz);

      const mat = new THREE.MeshBasicMaterial({
        map: frameTextures[row][0],
        transparent: true,
        alphaTest: 0.08,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(spriteGeo, mat);
      mesh.position.set(hx, hy, hz);
      mesh.renderOrder = 2;
      root.add(mesh);

      const shadow = new THREE.Mesh(shadowGeo, shadowMat);
      shadow.position.set(hx, hy + 0.03, hz);
      shadow.renderOrder = 1;
      root.add(shadow);

      const slimeId = `${regId}_${i}`;
      const entity: SlimeEntity = {
        id: idCounter++,
        slimeId,
        region: regId,
        homeX: hx,
        homeZ: hz,
        x: hx,
        y: hy,
        z: hz,
        vx: 0,
        vz: 0,
        hopTimer: 0.6 + ((i * 0.47) % 1.8),
        hopPhase: 0,
        isHopping: false,
        hp: 3,
        maxHp: 3,
        hitFlash: 0,
        hitSeq: 0,
        respawnAtMs: 0,
        mesh,
        shadow,
        mat,
      };
      slimes.push(entity);
      slimeById.set(slimeId, entity);
    }
  }

  const camPos = new THREE.Vector3();

  return {
    root,
    update: (dt, elapsed, camera) => {
      camera.getWorldPosition(camPos);
      const nowMs = Date.now();

      for (const s of slimes) {
        if (s.respawnAtMs > 0) {
          if (nowMs >= s.respawnAtMs) {
            s.respawnAtMs = 0;
            s.hp = s.maxHp;
            s.x = s.homeX;
            s.z = s.homeZ;
            s.mesh.visible = true;
            s.shadow.visible = true;
          } else {
            s.mesh.visible = false;
            s.shadow.visible = false;
            continue;
          }
        }

        const row = BIOME_ROW_MAP[s.region];
        const windBoost = s.region === 'mountains' ? 1.35 : 1.0;

        if (s.isHopping) {
          s.hopPhase += dt * 2.15 * windBoost;
          s.x += s.vx * dt;
          s.z += s.vz * dt;
          if (s.hopPhase >= 1) {
            s.isHopping = false;
            s.hopPhase = 0;
            s.vx = 0;
            s.vz = 0;
            s.hopTimer = 1.1 + ((s.id * 0.37) % 1.4);
          }
        } else {
          s.hopTimer -= dt;
          if (s.hopTimer <= 0) {
            s.isHopping = true;
            s.hopPhase = 0;
            const toHomeX = s.homeX - s.x;
            const toHomeZ = s.homeZ - s.z;
            const distHome = Math.hypot(toHomeX, toHomeZ);
            const ang =
              distHome > 10
                ? Math.atan2(toHomeZ, toHomeX) + (Math.random() - 0.5) * 0.6
                : Math.random() * Math.PI * 2;
            const spd = (2.4 + Math.random() * 1.4) * windBoost;
            s.vx = Math.cos(ang) * spd;
            s.vz = Math.sin(ang) * spd;
          }
        }

        const groundY = baseTerrainHeightAt(s.x, s.z);
        const hopHeight = s.isHopping
          ? Math.sin(s.hopPhase * Math.PI) * (s.region === 'mountains' ? 1.5 : 0.95)
          : 0;
        s.y = groundY + hopHeight;

        let col = 0;
        if (s.hitFlash > 0) {
          col = 3;
          s.hitFlash = Math.max(0, s.hitFlash - dt);
        } else if (s.isHopping) {
          col = s.hopPhase < 0.18 ? 1 : s.hopPhase < 0.8 ? 2 : 3;
        } else {
          col = Math.sin(elapsed * 2.6 + s.id) > 0.72 ? 1 : 0;
        }

        s.mat.map = frameTextures[row][col];
        s.mat.color.setHex(s.hitFlash > 0 ? 0xffaaaa : 0xffffff);

        s.mesh.position.set(s.x, s.y, s.z);
        const yawToCam = Math.atan2(camPos.x - s.x, camPos.z - s.z);
        s.mesh.rotation.set(0, yawToCam, 0);

        const sScale = Math.max(0.55, 1 - hopHeight * 0.25);
        s.shadow.position.set(s.x, groundY + 0.03, s.z);
        s.shadow.scale.set(sScale, 1, sScale);
      }
    },

    applyPlayerAttack: (
      playerX,
      playerZ,
      facingAngle,
      damage,
      reach,
      attackerUid,
      attackerName,
    ) => {
      const result: SlimeCombatResult = {
        hits: 0,
        defeated: 0,
        defeatedRegions: [],
        hitPositions: [],
        changedSlimes: [],
      };
      const fwdX = Math.sin(facingAngle);
      const fwdZ = Math.cos(facingAngle);
      const nowMs = Date.now();

      for (const s of slimes) {
        if (s.respawnAtMs > nowMs) continue;
        const dx = s.x - playerX;
        const dz = s.z - playerZ;
        const dist = Math.hypot(dx, dz);
        if (dist > reach) continue;

        const dot = dist > 0.1 ? (dx * fwdX + dz * fwdZ) / dist : 1;
        if (dot < -0.15 && dist > 1.3) continue;

        s.hp = Math.max(0, s.hp - damage);
        s.hitFlash = 0.28;
        s.hitSeq++;
        s.isHopping = true;
        s.hopPhase = 0.15;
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

        if (s.hp <= 0) {
          result.defeated++;
          result.defeatedRegions.push(s.region);
          s.respawnAtMs = nowMs + 14_000;
          s.mesh.visible = false;
          s.shadow.visible = false;
        }

        result.changedSlimes.push({
          slimeId: s.slimeId,
          region: s.region,
          hp: s.hp,
          maxHp: s.maxHp,
          respawnAtMs: s.respawnAtMs,
          lastHitByUid: attackerUid,
          lastHitByName: attackerName,
          hitSeq: s.hitSeq,
          x: s.x,
          z: s.z,
        });
      }
      return result;
    },

    applyRemoteSlimeStates: (states, myUid, onRemoteImpact) => {
      const nowMs = Date.now();
      for (const remote of states) {
        const s = slimeById.get(remote.slimeId);
        if (!s) continue;
        if (remote.hitSeq <= s.hitSeq && remote.lastHitByUid === myUid) continue;

        const isNewRemoteHit = remote.hitSeq > s.hitSeq && remote.lastHitByUid !== myUid;
        s.hitSeq = Math.max(s.hitSeq, remote.hitSeq);
        s.hp = remote.hp;
        s.respawnAtMs = remote.respawnAtMs > nowMs ? remote.respawnAtMs : 0;

        if (s.respawnAtMs > nowMs) {
          s.mesh.visible = false;
          s.shadow.visible = false;
        } else {
          s.mesh.visible = true;
          s.shadow.visible = true;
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
      disposed = true;
      spriteGeo.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      for (const s of slimes) {
        s.mat.dispose();
      }
      for (const row of frameTextures) {
        for (const tex of row) tex.dispose();
      }
    },
  };
}
