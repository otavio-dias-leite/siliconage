import * as THREE from 'three';
import { loadImageElement, sliceCutoutSpriteCell } from './TilesetSlicer';
import {
  BEACON_PALETTE,
  INTERIOR_LIST,
  OVERWORLD_STRUCTURES,
  PLAZA_BEACON,
  REGIONS,
  SEA_LEVEL,
  WORLD_CIRCLE_OBSTACLES,
  WORLD_HALF_SIZE,
  baseTerrainHeightAt,
} from './WorldRegions';
import type { BeaconColorId, LocationId } from './types';
import type { WorldTexturePack } from './WorldTextures';

import buildingsSheetUrl from '../assets/images/buildings_exteriors_2d_1797625851825.jpg';
import vehiclesSheetUrl from '../assets/images/vehicles_exteriors_2d_1797625854635.jpg';
import worldPropsSheetUrl from '../assets/images/world_props_and_bar_2d_1797625856508.jpg';

export interface ContinentWorld {
  root: THREE.Group;
  setBeaconColor: (color: BeaconColorId) => void;
  update: (elapsed: number, dt: number, camera: THREE.Camera, location: LocationId) => void;
  dispose: () => void;
}

function makePortalMatTexture(label: string, accentHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 128);

  // Glowing 2D doorway welcome mat / rune circle
  const grad = ctx.createRadialGradient(128, 64, 8, 128, 64, 114);
  grad.addColorStop(0, `${accentHex}cc`);
  grad.addColorStop(0.65, `${accentHex}44`);
  grad.addColorStop(1, `${accentHex}00`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(128, 64, 118, 52, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(128, 64, 98, 40, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.font = '800 22px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = '#121016';
  ctx.lineWidth = 6;
  ctx.strokeText(label, 128, 64);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, 128, 64);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBeaconSpriteTexture(accentHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 384;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 384);

  // Soft outer aura
  const aura = ctx.createRadialGradient(128, 130, 12, 128, 130, 112);
  aura.addColorStop(0, `${accentHex}cc`);
  aura.addColorStop(0.5, `${accentHex}44`);
  aura.addColorStop(1, `${accentHex}00`);
  ctx.fillStyle = aura;
  ctx.fillRect(0, 0, 256, 320);

  // Hand-drawn 2D Gothic Silicon Obelisk Pedestal (inked cartoon style!)
  ctx.lineJoin = 'round';
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#16141d';

  // Stone base steps
  ctx.fillStyle = '#52505d';
  ctx.beginPath();
  ctx.roundRect(54, 318, 148, 42, 8);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#6c6878';
  ctx.beginPath();
  ctx.roundRect(72, 278, 112, 46, 6);
  ctx.fill();
  ctx.stroke();

  // Tapered carved gothic pillar
  ctx.fillStyle = '#3f3d4a';
  ctx.beginPath();
  ctx.moveTo(86, 282);
  ctx.lineTo(170, 282);
  ctx.lineTo(154, 152);
  ctx.lineTo(102, 152);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Glowing silicon circuit runes carved in 2D
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(128, 266);
  ctx.lineTo(128, 174);
  ctx.moveTo(110, 232);
  ctx.lineTo(128, 214);
  ctx.lineTo(146, 232);
  ctx.moveTo(114, 196);
  ctx.lineTo(128, 182);
  ctx.lineTo(142, 196);
  ctx.stroke();

  // Floating 2D Silicon Crystal Diamond at apex
  ctx.strokeStyle = '#16141d';
  ctx.lineWidth = 7;
  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.moveTo(128, 42);
  ctx.lineTo(166, 102);
  ctx.lineTo(128, 156);
  ctx.lineTo(90, 102);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Highlight facet on crystal
  ctx.fillStyle = 'rgba(255,255,255,0.58)';
  ctx.beginPath();
  ctx.moveTo(128, 54);
  ctx.lineTo(144, 102);
  ctx.lineTo(128, 140);
  ctx.lineTo(112, 102);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeInteriorFloorTexture(baseHex: number, isWood: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const col = new THREE.Color(baseHex);
  const r = Math.round(col.r * 255);
  const g = Math.round(col.g * 255);
  const b = Math.round(col.b * 255);

  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fillRect(0, 0, 512, 512);

  if (isWood) {
    // Cozy warm 2D illustrated wood planks
    for (let y = 0; y < 512; y += 64) {
      const shade = (y % 128 === 0 ? 10 : -8);
      ctx.fillStyle = `rgb(${Math.min(255, Math.max(0, r + shade))},${Math.min(255, Math.max(0, g + shade))},${Math.min(255, Math.max(0, b + shade))})`;
      ctx.fillRect(0, y, 512, 60);
      ctx.fillStyle = 'rgba(18, 12, 10, 0.35)';
      ctx.fillRect(0, y + 60, 512, 4);
      const seam = ((y * 3) % 384) + 64;
      ctx.fillRect(seam, y, 4, 60);
    }
  } else {
    // Cozy stone flagstone tiles for Blacksmith & Alchemist
    for (let y = 0; y < 512; y += 64) {
      for (let x = 0; x < 512; x += 64) {
        const offset = (y / 64) % 2 === 0 ? 0 : 32;
        const shade = ((x + y) % 128 === 0 ? 12 : -8);
        ctx.fillStyle = `rgb(${Math.min(255, Math.max(0, r + shade))},${Math.min(255, Math.max(0, g + shade))},${Math.min(255, Math.max(0, b + shade))})`;
        ctx.fillRect((x + offset) % 512 + 2, y + 2, 60, 60);
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  // Floors are seen at grazing angles; three.js clamps this to the GPU maximum.
  tex.anisotropy = 8;
  return tex;
}

function makeInteriorBackdropTexture(
  title: string,
  subtitle: string,
  wallHex: number,
  isVehicle: boolean,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const col = new THREE.Color(wallHex);
  const bg = `#${col.getHexString()}`;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 512);

  // Hand-drawn 2D timber beams & warm arch windows on back wall
  ctx.strokeStyle = '#141016';
  ctx.lineWidth = 8;
  for (let x = 64; x < 1024; x += 220) {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(x, 0, 32, 512);
    ctx.strokeRect(x, 0, 32, 512);
  }

  // Painted windows showing sky/night lanterns
  const winCount = isVehicle ? 4 : 3;
  for (let i = 0; i < winCount; i++) {
    const wx = isVehicle ? 110 + i * 230 : 150 + i * 290;
    const wy = 110;
    const ww = 140;
    const wh = 165;
    const wGrad = ctx.createLinearGradient(wx, wy, wx, wy + wh);
    wGrad.addColorStop(0, isVehicle ? '#38bdf8' : '#fbbf24');
    wGrad.addColorStop(1, isVehicle ? '#1e3a5f' : '#b45309');
    ctx.fillStyle = wGrad;
    ctx.beginPath();
    ctx.roundRect(wx, wy, ww, wh, [60, 60, 8, 8]);
    ctx.fill();
    ctx.strokeStyle = '#161218';
    ctx.lineWidth = 8;
    ctx.stroke();

    // Window crossbars
    ctx.beginPath();
    ctx.moveTo(wx + ww / 2, wy);
    ctx.lineTo(wx + ww / 2, wy + wh);
    ctx.moveTo(wx, wy + wh * 0.52);
    ctx.lineTo(wx + ww, wy + wh * 0.52);
    ctx.stroke();
  }

  // Wooden wainscoting trim along bottom
  ctx.fillStyle = 'rgba(18, 12, 10, 0.45)';
  ctx.fillRect(0, 368, 1024, 144);
  ctx.strokeStyle = '#141016';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(0, 368);
  ctx.lineTo(1024, 368);
  ctx.stroke();

  // Crisp hanging 2D wooden plaque with room title
  ctx.fillStyle = '#241a18';
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(242, 24, 540, 66, 12);
  ctx.fill();
  ctx.stroke();

  ctx.font = '800 24px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fef3c7';
  ctx.fillText(title, 512, 48);
  ctx.font = '600 13px "JetBrains Mono", monospace';
  ctx.fillStyle = '#d6d3d1';
  ctx.fillText(subtitle, 512, 72);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeOceanWaterTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Rich hand-painted cartoon turquoise sea base
  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, '#178bb8');
  grad.addColorStop(0.5, '#1d9ece');
  grad.addColorStop(1, '#178bb8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Seamless stylized cartoon wave bands & sunlit foam sparkles (wraps seamlessly across 512px)
  ctx.lineCap = 'round';
  for (let row = 0; row < 8; row++) {
    const y = row * 64 + 28;
    const offset = (row % 2) * 64;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 4;
    for (let x = -128; x <= 640; x += 128) {
      ctx.beginPath();
      ctx.moveTo(x + offset, y);
      ctx.quadraticCurveTo(x + offset + 32, y - 10, x + offset + 64, y);
      ctx.quadraticCurveTo(x + offset + 96, y + 10, x + offset + 128, y);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(10, 68, 96, 0.22)';
    ctx.lineWidth = 3;
    for (let x = -128; x <= 640; x += 128) {
      ctx.beginPath();
      ctx.moveTo(x + offset + 18, y + 16);
      ctx.quadraticCurveTo(x + offset + 50, y + 9, x + offset + 82, y + 16);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds the Silicon Age 2.5D World following the user's strict artistic rule:
 *   - ONLY THE GROUND IS 3D (terrain mesh, 4 biome ground patches, 360° Infinite Ocean plane,
 *     and 3D interior pocket floor planes + sky dome).
 *   - EVERYTHING ELSE IS HAND-DRAWN 2D SPRITES: Buildings, Vehicles, Oak Trees, Volcanic Spires,
 *     Palm Trees, Plaza Silicon Beacon, Tavern Bar Counter, Doorway Mats, Grass Tufts!
 */
export function buildContinentWorld(textures: WorldTexturePack): ContinentWorld {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  let disposed = false;

  const track = <T extends { dispose: () => void }>(obj: T): T => {
    disposables.push(obj);
    return obj;
  };

  // =========================================================================
  // 1. 3D GROUND ONLY: Sky Dome + 3D Island Continent Terrain + 4 Biome Patches + 360° Infinite Ocean
  // =========================================================================
  const skyGeo = track(new THREE.SphereGeometry(560, 24, 14));
  const skyMat = track(
    new THREE.MeshBasicMaterial({
      map: textures.skyGradient,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    }),
  );
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  root.add(skyMesh);

  const terrainSize = WORLD_HALF_SIZE * 2;
  const terrainGeo = track(new THREE.PlaneGeometry(terrainSize, terrainSize, 104, 104));
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    posAttr.setY(i, baseTerrainHeightAt(x, z));
  }
  terrainGeo.computeVertexNormals();

  const terrainMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.meadowAlbedo,
      bumpMap: textures.meadowBump,
      bumpScale: 0.14,
      roughness: 0.9,
      metalness: 0.0,
    }),
  );
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  root.add(terrainMesh);

  // Subtle paved 2D-painted stone plaza circle right in the center of Pradaria Village
  const plazaGeo = track(new THREE.CircleGeometry(19.5, 42));
  plazaGeo.rotateX(-Math.PI / 2);
  const plazaFloorTex = track(makeInteriorFloorTexture(0x8e867a, false));
  plazaFloorTex.repeat.set(5, 5);
  const plazaMat = track(
    new THREE.MeshStandardMaterial({
      map: plazaFloorTex,
      roughness: 0.92,
      transparent: true,
      opacity: 0.88,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  const plazaMesh = new THREE.Mesh(plazaGeo, plazaMat);
  plazaMesh.position.set(0, baseTerrainHeightAt(0, 0) + 0.04, 1.0);
  plazaMesh.receiveShadow = true;
  root.add(plazaMesh);

  // 3 Biome Ground Patches (Magma, Mountains, Beach)
  const addBiomePatch = (
    cx: number,
    cz: number,
    radius: number,
    tex: THREE.CanvasTexture,
    emissiveHex = 0x000000,
    emissiveInt = 0,
  ) => {
    const g = track(new THREE.CircleGeometry(radius, 48));
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const wx = p.getX(i) + cx;
      const wz = p.getZ(i) + cz;
      p.setY(i, baseTerrainHeightAt(wx, wz) + 0.05);
    }
    g.computeVertexNormals();
    const m = track(
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.88,
        emissive: emissiveHex,
        emissiveIntensity: emissiveInt,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    );
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(cx, 0, cz);
    mesh.receiveShadow = true;
    root.add(mesh);
  };

  addBiomePatch(REGIONS.magma.centerX, REGIONS.magma.centerZ, 68, textures.magmaAlbedo, 0x380b04, 0.25);
  addBiomePatch(REGIONS.mountains.centerX, REGIONS.mountains.centerZ, 72, textures.mountainAlbedo);
  addBiomePatch(REGIONS.beach.centerX, REGIONS.beach.centerZ, 66, textures.beachAlbedo);

  // 360° Seamless Infinite Ocean Plane (tile size = 16 world units matching SEA_TREADMILL_STEP!)
  const seaSize = 1024;
  const seaGeo = track(new THREE.PlaneGeometry(seaSize, seaSize, 1, 1));
  seaGeo.rotateX(-Math.PI / 2);
  const oceanWaterTex = track(makeOceanWaterTexture());
  oceanWaterTex.repeat.set(seaSize / 16, seaSize / 16);
  const seaMat = track(
    new THREE.MeshStandardMaterial({
      map: oceanWaterTex,
      roughness: 0.26,
      metalness: 0.08,
      transparent: true,
      opacity: 0.94,
    }),
  );
  const seaMesh = new THREE.Mesh(seaGeo, seaMat);
  seaMesh.position.set(0, SEA_LEVEL, 0);
  root.add(seaMesh);

  // =========================================================================
  // 2. RUNTIME-SLICED 2D SPRITE TEXTURES (Buildings, Vehicles, Trees, Spires, Palms, Bar Counter)
  // =========================================================================
  interface SpriteSlot {
    canvas: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D;
    tex: THREE.CanvasTexture;
  }

  const makeSlotTex = (): SpriteSlot => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;
    const tex = track(new THREE.CanvasTexture(canvas));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    return { canvas, ctx, tex };
  };

  const commitSlotCell = (slot: SpriteSlot, cell: HTMLCanvasElement) => {
    slot.ctx.clearRect(0, 0, 512, 512);
    slot.ctx.drawImage(cell, 0, 0, 512, 512);
    slot.tex.needsUpdate = true;
  };

  const buildingSlots: Record<string, SpriteSlot> = {
    '0_0': makeSlotTex(), // Tavern
    '1_0': makeSlotTex(), // Blacksmith
    '0_1': makeSlotTex(), // House
    '1_1': makeSlotTex(), // Alchemist
  };
  const vehicleSlots: Record<string, SpriteSlot> = {
    '0_0': makeSlotTex(), // Meadow Train
    '1_0': makeSlotTex(), // Magma Armored Train
    '0_1': makeSlotTex(), // Zeppelin
    '1_1': makeSlotTex(), // Crystal Ship
  };
  const propSlots = {
    oak_tree: makeSlotTex(),
    spire: makeSlotTex(),
    palm: makeSlotTex(),
    bar_counter: makeSlotTex(),
  };

  const buildingTexs: Record<string, THREE.CanvasTexture> = {
    '0_0': buildingSlots['0_0'].tex,
    '1_0': buildingSlots['1_0'].tex,
    '0_1': buildingSlots['0_1'].tex,
    '1_1': buildingSlots['1_1'].tex,
  };
  const vehicleTexs: Record<string, THREE.CanvasTexture> = {
    '0_0': vehicleSlots['0_0'].tex,
    '1_0': vehicleSlots['1_0'].tex,
    '0_1': vehicleSlots['0_1'].tex,
    '1_1': vehicleSlots['1_1'].tex,
  };
  const propTexs = {
    oak_tree: propSlots.oak_tree.tex,
    spire: propSlots.spire.tex,
    palm: propSlots.palm.tex,
    bar_counter: propSlots.bar_counter.tex,
  };

  // Slice ALL 3 illustrated 2D tilesets on the fly!
  loadImageElement(buildingsSheetUrl)
    .then((img) => {
      if (disposed) return;
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 2; c++) {
          const cell = sliceCutoutSpriteCell(img, 2, 2, c, r, 512, {
            insetPx: 14,
            whiteThreshold: 238,
            maxChroma: 26,
            baselineRatio: 0.97,
            fillHeightRatio: 0.92,
          });
          commitSlotCell(buildingSlots[`${c}_${r}`], cell);
        }
      }
    })
    .catch((err) => console.error('Buildings 2D sheet error:', err));

  loadImageElement(vehiclesSheetUrl)
    .then((img) => {
      if (disposed) return;
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 2; c++) {
          const cell = sliceCutoutSpriteCell(img, 2, 2, c, r, 512, {
            insetPx: 14,
            whiteThreshold: 238,
            maxChroma: 26,
            baselineRatio: 0.97,
            fillHeightRatio: 0.9,
          });
          commitSlotCell(vehicleSlots[`${c}_${r}`], cell);
        }
      }
    })
    .catch((err) => console.error('Vehicles 2D sheet error:', err));

  loadImageElement(worldPropsSheetUrl)
    .then((img) => {
      if (disposed) return;
      const map: Array<[keyof typeof propSlots, number, number]> = [
        ['oak_tree', 0, 0],
        ['spire', 1, 0],
        ['palm', 0, 1],
        ['bar_counter', 1, 1],
      ];
      for (const [key, c, r] of map) {
        const cell = sliceCutoutSpriteCell(img, 2, 2, c, r, 512, {
          insetPx: 14,
          whiteThreshold: 238,
          maxChroma: 26,
          baselineRatio: 0.97,
          fillHeightRatio: 0.92,
        });
        commitSlotCell(propSlots[key], cell);
      }
    })
    .catch((err) => console.error('World props 2D sheet error:', err));

  // Shared 2D contact shadow mat
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    }),
  );

  const portalMats: THREE.Mesh[] = [];

  // =========================================================================
  // 3. OVERWORLD 2D BUILDINGS & 2D VEHICLES + GLOWING DOORWAY MATS
  // =========================================================================
  const doorMatGeo = track(new THREE.PlaneGeometry(3.4, 1.8));
  doorMatGeo.rotateX(-Math.PI / 2);

  for (const st of OVERWORLD_STRUCTURES) {
    const tex =
      st.sheet === 'buildings'
        ? buildingTexs[`${st.col}_${st.row}`]
        : vehicleTexs[`${st.col}_${st.row}`];

    const y = baseTerrainHeightAt(st.x, st.z);
    const geo = track(new THREE.PlaneGeometry(st.spriteW, st.spriteH));
    geo.translate(0, st.spriteH * 0.48, 0);
    const mat = track(
      new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        alphaTest: 0.12,
        side: THREE.DoubleSide,
      }),
    );
    const facade = new THREE.Mesh(geo, mat);
    facade.position.set(st.x, y, st.z);
    facade.renderOrder = 2;
    root.add(facade);

    // Contact shadow grounding the 2D building/vehicle on the 3D ground
    const shGeo = track(new THREE.CircleGeometry(st.spriteW * 0.45, 22));
    shGeo.rotateX(-Math.PI / 2);
    const sh = new THREE.Mesh(shGeo, shadowMat);
    sh.scale.set(1, 1, 0.36);
    sh.position.set(st.x, y + 0.04, st.z + 0.25);
    root.add(sh);

    // Glowing 2D doorway mat right at the painted entrance (`[E] Entrar`)
    const portalTex = track(
      makePortalMatTexture(st.isVehicle ? '[E] EMBARCAR' : '[E] ENTRAR', st.isVehicle ? '#38bdf8' : '#fbbf24'),
    );
    const pMat = track(
      new THREE.MeshBasicMaterial({
        map: portalTex,
        transparent: true,
        depthWrite: false,
      }),
    );
    const pMesh = new THREE.Mesh(doorMatGeo, pMat);
    pMesh.position.set(st.doorX, baseTerrainHeightAt(st.doorX, st.doorZ) + 0.08, st.doorZ);
    pMesh.renderOrder = 1;
    root.add(pMesh);
    portalMats.push(pMesh);
  }

  // =========================================================================
  // 4. SHARED INTERACTIVE 2D PLAZA SILICON BEACON (`Farol Silícico da Praça`)
  // =========================================================================
  const beaconTexCache: Record<BeaconColorId, THREE.CanvasTexture> = {
    cyan: track(makeBeaconSpriteTexture(BEACON_PALETTE.cyan.hex)),
    crimson: track(makeBeaconSpriteTexture(BEACON_PALETTE.crimson.hex)),
    amber: track(makeBeaconSpriteTexture(BEACON_PALETTE.amber.hex)),
    emerald: track(makeBeaconSpriteTexture(BEACON_PALETTE.emerald.hex)),
  };

  const beaconY = baseTerrainHeightAt(PLAZA_BEACON.x, PLAZA_BEACON.z);
  const beaconGeo = track(new THREE.PlaneGeometry(3.2, 4.8));
  beaconGeo.translate(0, 2.32, 0);
  const beaconMat = track(
    new THREE.MeshBasicMaterial({
      map: beaconTexCache.cyan,
      transparent: true,
      alphaTest: 0.06,
      side: THREE.DoubleSide,
    }),
  );
  const beaconSprite = new THREE.Mesh(beaconGeo, beaconMat);
  beaconSprite.position.set(PLAZA_BEACON.x, beaconY, PLAZA_BEACON.z);
  beaconSprite.renderOrder = 2;
  root.add(beaconSprite);

  const beaconRingGeo = track(new THREE.RingGeometry(1.35, 1.9, 32));
  beaconRingGeo.rotateX(-Math.PI / 2);
  const beaconRingMat = track(
    new THREE.MeshBasicMaterial({
      color: BEACON_PALETTE.cyan.num,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const beaconRing = new THREE.Mesh(beaconRingGeo, beaconRingMat);
  beaconRing.position.set(PLAZA_BEACON.x, beaconY + 0.09, PLAZA_BEACON.z);
  root.add(beaconRing);

  // =========================================================================
  // 5. ALL OVERWORLD 2D NATURE PROPS (Oak Trees, Obsidian Spires, Palm Trees — ZERO 3D!)
  // =========================================================================
  const propBillboards: THREE.Mesh[] = [];
  const treeGeo = track(new THREE.PlaneGeometry(5.6, 6.2));
  treeGeo.translate(0, 3.0, 0);
  const spireGeo = track(new THREE.PlaneGeometry(5.2, 6.8));
  spireGeo.translate(0, 3.3, 0);
  const palmGeo = track(new THREE.PlaneGeometry(5.4, 6.4));
  palmGeo.translate(0, 3.1, 0);

  const oakMat = track(
    new THREE.MeshBasicMaterial({
      map: propTexs.oak_tree,
      transparent: true,
      alphaTest: 0.14,
      side: THREE.DoubleSide,
    }),
  );
  const spireMat = track(
    new THREE.MeshBasicMaterial({
      map: propTexs.spire,
      transparent: true,
      alphaTest: 0.14,
      side: THREE.DoubleSide,
    }),
  );
  const palmMat = track(
    new THREE.MeshBasicMaterial({
      map: propTexs.palm,
      transparent: true,
      alphaTest: 0.14,
      side: THREE.DoubleSide,
    }),
  );
  const propShadowGeo = track(new THREE.CircleGeometry(1.5, 16));
  propShadowGeo.rotateX(-Math.PI / 2);

  for (const obs of WORLD_CIRCLE_OBSTACLES) {
    const y = baseTerrainHeightAt(obs.x, obs.z);
    const geo = obs.kind === 'spire' ? spireGeo : obs.kind === 'palm' ? palmGeo : treeGeo;
    const mat = obs.kind === 'spire' ? spireMat : obs.kind === 'palm' ? palmMat : oakMat;

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(obs.x, y, obs.z);
    mesh.scale.setScalar(obs.scale);
    mesh.renderOrder = 2;
    root.add(mesh);
    propBillboards.push(mesh);

    const sh = new THREE.Mesh(propShadowGeo, shadowMat);
    sh.position.set(obs.x, y + 0.04, obs.z);
    sh.scale.setScalar(obs.scale);
    root.add(sh);
  }

  // Swaying 2D Grass Tufts across the Meadow
  const tuftGeo = track(new THREE.PlaneGeometry(0.9, 0.9));
  tuftGeo.translate(0, 0.42, 0);
  const tuftMat = track(
    new THREE.MeshBasicMaterial({
      map: textures.tuftAlpha,
      alphaTest: 0.25,
      transparent: true,
      side: THREE.DoubleSide,
    }),
  );
  const tuftPositions: Array<{ x: number; y: number; z: number; s: number; rot: number }> = [];
  for (let i = 0; i < 160; i++) {
    const ang = (i * 2.39996) % (Math.PI * 2);
    const dist = 20 + Math.sqrt(i / 160) * 56;
    const x = Math.cos(ang) * dist;
    const z = Math.sin(ang) * dist;
    tuftPositions.push({
      x,
      y: baseTerrainHeightAt(x, z),
      z,
      s: 0.72 + (i % 5) * 0.14,
      rot: (i * 0.73) % Math.PI,
    });
  }
  const tuftInst = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftPositions.length);
  const dummy = new THREE.Object3D();
  tuftPositions.forEach((p, idx) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, p.rot, 0);
    dummy.scale.setScalar(p.s);
    dummy.updateMatrix();
    tuftInst.setMatrixAt(idx, dummy.matrix);
  });
  tuftInst.instanceMatrix.needsUpdate = true;
  root.add(tuftInst);

  // =========================================================================
  // 6. SEPARATE TELEPORTING INTERIOR POCKET ROOMS (3D Floor + 2D Painted Walls + 2D Bar Counter + Exit Mat!)
  // =========================================================================
  for (const room of INTERIOR_LIST) {
    const isWood = room.id !== 'blacksmith' && room.id !== 'alchemist';
    const floorTex = track(makeInteriorFloorTexture(room.floorHex, isWood));
    const floorGeo = track(new THREE.PlaneGeometry(room.halfW * 2, room.halfD * 2));
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = track(
      new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: 0.85,
      }),
    );
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.position.set(room.pocketX, 0, room.pocketZ);
    floorMesh.receiveShadow = true;
    root.add(floorMesh);

    // 2D Painted Back Wall Backdrop
    const backWallTex = track(
      makeInteriorBackdropTexture(room.name, room.subtitle, room.wallHex, room.isVehicle),
    );
    const backWallGeo = track(new THREE.PlaneGeometry(room.halfW * 2, 7.6));
    backWallGeo.translate(0, 3.8, 0);
    const backWallMat = track(
      new THREE.MeshBasicMaterial({
        map: backWallTex,
        side: THREE.DoubleSide,
      }),
    );
    const backWall = new THREE.Mesh(backWallGeo, backWallMat);
    backWall.position.set(room.pocketX, 0, room.pocketZ - room.halfD);
    root.add(backWall);

    // Cozy 2D Side Walls (flat painted planes)
    const sideWallGeo = track(new THREE.PlaneGeometry(room.halfD * 2, 7.6));
    sideWallGeo.translate(0, 3.8, 0);
    const sideWallMat = track(
      new THREE.MeshBasicMaterial({
        color: room.wallHex,
        side: THREE.DoubleSide,
      }),
    );
    const leftWall = new THREE.Mesh(sideWallGeo, sideWallMat);
    leftWall.rotation.y = Math.PI / 2;
    leftWall.position.set(room.pocketX - room.halfW, 0, room.pocketZ);
    root.add(leftWall);

    const rightWall = new THREE.Mesh(sideWallGeo, sideWallMat);
    rightWall.rotation.y = -Math.PI / 2;
    rightWall.position.set(room.pocketX + room.halfW, 0, room.pocketZ);
    root.add(rightWall);

    // Inside the Tavern/Bar: place the illustrated 2D Wooden Bar Counter with Lantern, Barrels & Shelves!
    if (room.hasBarCounter) {
      const barGeo = track(new THREE.PlaneGeometry(9.2, 5.2));
      barGeo.translate(0, 2.55, 0);
      const barMat = track(
        new THREE.MeshBasicMaterial({
          map: propTexs.bar_counter,
          transparent: true,
          alphaTest: 0.1,
          side: THREE.DoubleSide,
        }),
      );
      const barMesh = new THREE.Mesh(barGeo, barMat);
      barMesh.position.set(room.pocketX, 0, room.pocketZ - 2.35);
      barMesh.renderOrder = 2;
      root.add(barMesh);
    }

    // Glowing Exit Door Mat (`[E] SAIR` / `[E] DESEMBARCAR`) at south end of the room
    const exitTex = track(
      makePortalMatTexture(room.isVehicle ? '[E] DESEMBARCAR' : '[E] SAIR', '#34d399'),
    );
    const exitMat = track(
      new THREE.MeshBasicMaterial({
        map: exitTex,
        transparent: true,
        depthWrite: false,
      }),
    );
    const exitMesh = new THREE.Mesh(doorMatGeo, exitMat);
    exitMesh.position.set(room.exitDoorX, 0.04, room.exitDoorZ);
    exitMesh.renderOrder = 1;
    root.add(exitMesh);
    portalMats.push(exitMesh);
  }

  const camPos = new THREE.Vector3();

  return {
    root,
    setBeaconColor: (color) => {
      beaconMat.map = beaconTexCache[color] || beaconTexCache.cyan;
      beaconMat.needsUpdate = true;
      beaconRingMat.color.setHex(BEACON_PALETTE[color]?.num ?? BEACON_PALETTE.cyan.num);
    },
    update: (elapsed, dt, camera, location) => {
      camera.getWorldPosition(camPos);

      // Hide exterior sky dome while inside cozy pocket interiors so dark interior backdrop feels grounded
      skyMesh.visible = location === 'overworld';

      // Animate seamless 360° Infinite Ocean wave drift
      oceanWaterTex.offset.x = (oceanWaterTex.offset.x + dt * 0.032) % 1;
      oceanWaterTex.offset.y = (oceanWaterTex.offset.y + dt * 0.018) % 1;

      // Billboard 2D nature sprites & plaza beacon cleanly toward camera yaw
      const bYaw = Math.atan2(camPos.x - beaconSprite.position.x, camPos.z - beaconSprite.position.z);
      beaconSprite.rotation.set(0, bYaw, 0);
      const pulse = 1 + Math.sin(elapsed * 3.1) * 0.09;
      beaconRing.scale.set(pulse, pulse, 1);

      for (const prop of propBillboards) {
        const py = Math.atan2(camPos.x - prop.position.x, camPos.z - prop.position.z);
        prop.rotation.set(0, py, 0);
      }

      // Subtle breathing pulse on doorway portal floor mats
      const matPulse = 0.96 + Math.sin(elapsed * 3.8) * 0.05;
      for (const pm of portalMats) {
        pm.scale.set(matPulse, 1, matPulse);
      }

      // Gentle breeze sway on 2D grass tufts
      if (location === 'overworld') {
        for (let i = 0; i < tuftPositions.length; i++) {
          const p = tuftPositions[i];
          const sway = Math.sin(elapsed * 2.1 + p.x * 0.35 + p.z * 0.25) * 0.14;
          dummy.position.set(p.x, p.y, p.z);
          dummy.rotation.set(sway, p.rot, sway * 0.5);
          dummy.scale.setScalar(p.s);
          dummy.updateMatrix();
          tuftInst.setMatrixAt(i, dummy.matrix);
        }
        tuftInst.instanceMatrix.needsUpdate = true;
      }
    },
    dispose: () => {
      disposed = true;
      for (const d of disposables) {
        d.dispose();
      }
    },
  };
}
