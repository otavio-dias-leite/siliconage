import * as THREE from 'three';
import { loadImageElement, sliceCutoutSpriteCell } from './TilesetSlicer';
import { REGIONS, baseTerrainHeightAt } from './WorldRegions';
import type { RegionId } from './types';

import slimesTilesetUrl from '../assets/images/slimes_elemental_tileset_1797623975597.jpg';

export const SLIMES_TILESET_URL = slimesTilesetUrl;

const BIOME_ROW_MAP: Record<RegionId, number> = {
  meadow: 0, // Primary Meadow Green Slimes
  magma: 1, // Magma Fire Slimes
  mountains: 2, // Mountain Wind Slimes
  beach: 3, // Beach Water Slimes
};

interface SlimeEntity {
  id: number;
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
  respawnTimer: number;
  mesh: THREE.Mesh;
  shadow: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
}

export interface SlimeCombatResult {
  hits: number;
  defeated: number;
  hitPositions: Array<{ x: number; y: number; z: number; colorHex: number }>;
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
  ) => SlimeCombatResult;
  dispose: () => void;
}

const SLIME_COLORS: Record<RegionId, number> = {
  meadow: 0x4ade80,
  magma: 0xf97316,
  mountains: 0x99f6e4,
  beach: 0x38bdf8,
};

/**
 * Spawns and animates elemental 2D sprite slimes across ALL 4 biomes using real-time
 * sliced 4x4 animation frames from `slimes_elemental_tileset`:
 *  - Pradaria Primária -> Meadow Green Slimes
 *  - Região de Magma -> Fire Magma Slimes
 *  - Montanhas do Vento -> Wind Cyclone Slimes
 *  - Praia de Cristal -> Water Ocean Slimes
 */
export function createSlimeWorldSystem(contactShadowTex: THREE.CanvasTexture): SlimeWorldSystem {
  const root = new THREE.Group();
  let disposed = false;

  // 4 biomes x 4 bounce animation frames -> shared Three.js CanvasTextures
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

  // Slice all 16 elemental slime frames on the fly!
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

  // Deterministic spawn layout around each region's disembark clearing (safe outside vehicles!)
  const regions: RegionId[] = ['meadow', 'magma', 'mountains', 'beach'];
  let idCounter = 1;

  for (const regId of regions) {
    const reg = REGIONS[regId];
    const row = BIOME_ROW_MAP[regId];
    const count = 7;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + 0.45;
      const radius = 14 + (i % 3) * 8;
      const hx = reg.centerX + Math.cos(ang) * radius;
      const hz = reg.centerZ + Math.sin(ang) * radius + 6;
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

      slimes.push({
        id: idCounter++,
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
        respawnTimer: 0,
        mesh,
        shadow,
        mat,
      });
    }
  }

  const camPos = new THREE.Vector3();

  return {
    root,
    update: (dt, elapsed, camera) => {
      camera.getWorldPosition(camPos);

      for (const s of slimes) {
        if (s.respawnTimer > 0) {
          s.respawnTimer = Math.max(0, s.respawnTimer - dt);
          if (s.respawnTimer === 0) {
            s.hp = s.maxHp;
            s.x = s.homeX;
            s.z = s.homeZ;
            s.mesh.visible = true;
            s.shadow.visible = true;
          }
          continue;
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

        // Pick exact 4-frame animation from slimes_elemental_tileset!
        let col = 0;
        if (s.hitFlash > 0) {
          col = 3; // splash impact frame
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

    applyPlayerAttack: (playerX, playerZ, facingAngle, damage, reach) => {
      const result: SlimeCombatResult = { hits: 0, defeated: 0, hitPositions: [] };
      const fwdX = Math.sin(facingAngle);
      const fwdZ = Math.cos(facingAngle);

      for (const s of slimes) {
        if (s.respawnTimer > 0) continue;
        const dx = s.x - playerX;
        const dz = s.z - playerZ;
        const dist = Math.hypot(dx, dz);
        if (dist > reach) continue;

        // Generous forward arc (or point-blank hit)
        const dot = dist > 0.1 ? (dx * fwdX + dz * fwdZ) / dist : 1;
        if (dot < -0.15 && dist > 1.3) continue;

        s.hp -= damage;
        s.hitFlash = 0.28;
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
          s.respawnTimer = 14;
          s.mesh.visible = false;
          s.shadow.visible = false;
        }
      }
      return result;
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
