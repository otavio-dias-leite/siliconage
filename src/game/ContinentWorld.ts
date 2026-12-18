import * as THREE from 'three';
import {
  REGIONS,
  SEA_LEVEL,
  SEA_TREADMILL_STEP,
  WORLD_CIRCLE_OBSTACLES,
  WORLD_HALF_SIZE,
  baseTerrainHeightAt,
} from './WorldRegions';
import type { WorldTexturePack } from './WorldTextures';

export interface ContinentWorld {
  root: THREE.Group;
  update: (elapsed: number, dt: number) => void;
  dispose: () => void;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Builds a walkable low-poly 3D Train Carriage (`Trem` or `Trem Blindado`) parked on iron rails
 * with an open front doorway and sloping wooden boarding ramp matching `vehicleDeckHeightOffset()`!
 */
function buildWalkableTrain(
  cx: number,
  cz: number,
  armored: boolean,
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] },
): THREE.Group {
  const g = new THREE.Group();
  const baseY = baseTerrainHeightAt(cx, cz);
  g.position.set(cx, baseY, cz);

  const hullColor = armored ? 0x3b2a2c : 0x8f2432;
  const trimColor = armored ? 0xd97706 : 0xd4a348;
  const woodColor = armored ? 0x3f3636 : 0x7a5132;
  const roofColor = armored ? 0x262329 : 0x2d323e;

  const hullMat = new THREE.MeshStandardMaterial({ color: hullColor, roughness: 0.72, metalness: armored ? 0.4 : 0.15 });
  const trimMat = new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.45, metalness: 0.45 });
  const woodMat = new THREE.MeshStandardMaterial({ color: woodColor, roughness: 0.85 });
  const roofMat = new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.78 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0x525763, roughness: 0.45, metalness: 0.65 });
  const lanternMat = new THREE.MeshBasicMaterial({ color: armored ? 0xff9f43 : 0xfff0b3 });
  disposables.materials.push(hullMat, trimMat, woodMat, roofMat, railMat, lanternMat);

  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    rx = 0,
  ) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    disposables.geometries.push(geo);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.x = rx;
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };

  // Iron railway tracks stretching along X across the station
  addBox(46, 0.14, 0.24, 0, 0.08, -2.4, railMat);
  addBox(46, 0.14, 0.24, 0, 0.08, 1.4, railMat);
  for (let i = -20; i <= 20; i += 2.2) {
    addBox(0.38, 0.12, 5.2, i, 0.05, -0.5, woodMat);
  }

  // Chassis & wheels underneath elevated cabin floor (y = 1.15)
  addBox(12.2, 0.5, 5.6, 0, 0.85, -0.6, roofMat);
  const wheelGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.28, 10);
  wheelGeo.rotateX(Math.PI / 2);
  disposables.geometries.push(wheelGeo);
  for (const wx of [-4.4, -2.2, 2.2, 4.4]) {
    for (const wz of [-2.4, 1.4]) {
      const wMesh = new THREE.Mesh(wheelGeo, railMat);
      wMesh.position.set(wx, 0.45, wz);
      g.add(wMesh);
    }
  }

  // Walkable wooden cabin deck (top flush at y = 1.15)
  addBox(11.6, 0.18, 5.6, 0, 1.06, -0.6, woodMat);

  // Back wall (-Z) with panoramic upper window cutout & camera-friendly see-through support
  const backWallMat = hullMat.clone();
  backWallMat.transparent = true;
  backWallMat.opacity = 1;
  backWallMat.userData.isTrainBackWall = true;
  disposables.materials.push(backWallMat);

  addBox(11.6, 1.35, 0.3, 0, 1.82, -3.35, backWallMat);
  addBox(1.8, 1.85, 0.3, -4.9, 3.42, -3.35, backWallMat);
  addBox(1.8, 1.85, 0.3, 4.9, 3.42, -3.35, backWallMat);
  addBox(8.2, 0.45, 0.3, 0, 4.12, -3.35, trimMat);
  // Side walls (-X, +X)
  addBox(0.35, 3.2, 5.6, -5.65, 2.75, -0.6, hullMat);
  addBox(0.35, 3.2, 5.6, 5.65, 2.75, -0.6, hullMat);

  // Front wall (+Z) with WIDE OPEN DOORWAY (`x in [-2.3, 2.3]`) so player walks straight out!
  addBox(3.4, 3.2, 0.3, -4.05, 2.75, 2.15, hullMat);
  addBox(3.4, 3.2, 0.3, 4.05, 2.75, 2.15, hullMat);
  addBox(4.8, 0.55, 0.34, 0, 4.05, 2.15, trimMat);

  // Open-frame roof perimeter beams (leaves center open skylight so Tactical & 3P camera ALWAYS see inside!)
  addBox(12.4, 0.36, 0.75, 0, 4.42, -3.3, roofMat);
  addBox(12.4, 0.36, 0.75, 0, 4.42, 2.1, roofMat);
  addBox(1.6, 0.36, 6.2, -5.4, 4.42, -0.6, roofMat);
  addBox(1.6, 0.36, 6.2, 5.4, 4.42, -0.6, roofMat);
  addBox(12.6, 0.16, 0.25, 0, 4.28, 2.35, trimMat);

  // Interior benches & warm brass lanterns
  addBox(3.2, 0.55, 0.9, -3.5, 1.42, -2.6, woodMat);
  addBox(3.2, 0.55, 0.9, 3.5, 1.42, -2.6, woodMat);
  addBox(0.32, 0.4, 0.32, -2.5, 3.3, 2.35, lanternMat);
  addBox(0.32, 0.4, 0.32, 2.5, 3.3, 2.35, lanternMat);

  // Sloping wooden boarding ramp from doorway (z = 2.2, y = 1.15) smoothly down to ground (z = 7.6, y = 0)!
  const rampLen = Math.hypot(5.4, 1.15);
  const rampPitch = Math.atan2(1.15, 5.4);
  addBox(4.4, 0.2, rampLen, 0, 0.52, 4.9, woodMat, rampPitch);
  // Ramp side handrails
  addBox(0.18, 0.72, rampLen, -2.25, 0.88, 4.9, trimMat, rampPitch);
  addBox(0.18, 0.72, rampLen, 2.25, 0.88, 4.9, trimMat, rampPitch);

  return g;
}

/**
 * Builds a walkable low-poly 3D Sailing Ship (`Navio de Cristal`) moored at the golden beach pier
 * with hull, mast, billowing sail, cabin rail, and walkable gangplank!
 */
function buildWalkableShip(
  cx: number,
  cz: number,
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] },
): THREE.Group {
  const g = new THREE.Group();
  const baseY = baseTerrainHeightAt(cx, cz);
  g.position.set(cx, baseY, cz);

  const hullMat = new THREE.MeshStandardMaterial({ color: 0x6b442a, roughness: 0.82 });
  const deckMat = new THREE.MeshStandardMaterial({ color: 0xa47449, roughness: 0.85 });
  const sailMat = new THREE.MeshStandardMaterial({ color: 0xf7f1e1, roughness: 0.88, side: THREE.DoubleSide });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xd4a348, roughness: 0.5, metalness: 0.35 });
  disposables.materials.push(hullMat, deckMat, sailMat, trimMat);

  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    rx = 0,
  ) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    disposables.geometries.push(geo);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.x = rx;
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  };

  // Ship hull & wooden deck (top flush at y = 1.25)
  addBox(12.0, 1.3, 6.0, 0, 0.6, -0.6, hullMat);
  addBox(11.4, 0.16, 5.6, 0, 1.18, -0.6, deckMat);
  // Pointed prow & stern accents
  const prowGeo = new THREE.ConeGeometry(2.6, 4.2, 4);
  prowGeo.rotateZ(-Math.PI / 2);
  prowGeo.rotateX(Math.PI / 4);
  disposables.geometries.push(prowGeo);
  const prow = new THREE.Mesh(prowGeo, hullMat);
  prow.position.set(7.6, 0.9, -0.6);
  g.add(prow);

  // Deck railings with wide exit gap (+Z) for gangplank
  addBox(11.6, 0.85, 0.22, 0, 1.68, -3.35, hullMat);
  addBox(0.24, 0.85, 5.6, -5.65, 1.68, -0.6, hullMat);
  addBox(0.24, 0.85, 5.6, 5.65, 1.68, -0.6, hullMat);
  addBox(3.4, 0.85, 0.22, -4.05, 1.68, 2.15, hullMat);
  addBox(3.4, 0.85, 0.22, 4.05, 1.68, 2.15, hullMat);

  // Tall wooden mast + crisp billowing sail!
  const mastGeo = new THREE.CylinderGeometry(0.22, 0.3, 10.5, 8);
  disposables.geometries.push(mastGeo);
  const mast = new THREE.Mesh(mastGeo, hullMat);
  mast.position.set(0, 6.2, -2.2);
  g.add(mast);

  addBox(7.2, 0.2, 0.2, 0, 9.2, -2.2, trimMat);
  const sailGeo = new THREE.PlaneGeometry(6.8, 5.4, 4, 4);
  const sPos = sailGeo.attributes.position;
  for (let i = 0; i < sPos.count; i++) {
    const sy = sPos.getY(i);
    sPos.setZ(i, Math.cos((sy / 2.7) * 1.1) * 0.95);
  }
  sailGeo.computeVertexNormals();
  disposables.geometries.push(sailGeo);
  const sail = new THREE.Mesh(sailGeo, sailMat);
  sail.position.set(0, 6.4, -2.0);
  g.add(sail);

  // Walkable wooden gangplank down to golden beach sand!
  const rampLen = Math.hypot(5.4, 1.25);
  const rampPitch = Math.atan2(1.25, 5.4);
  addBox(4.2, 0.2, rampLen, 0, 0.56, 4.9, deckMat, rampPitch);
  addBox(0.16, 0.72, rampLen, -2.15, 0.92, 4.9, trimMat, rampPitch);
  addBox(0.16, 0.72, rampLen, 2.15, 0.92, 4.9, trimMat, rampPitch);

  return g;
}

/**
 * Builds a walkable low-poly 3D Airship / Zeppelin (`Zepelim dos Ventos`) docked at the misty
 * alpine sky-pier with massive banded balloon envelope, gondola cabin, and walkable ramp!
 */
function buildWalkableZeppelin(
  cx: number,
  cz: number,
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] },
): THREE.Group {
  const g = new THREE.Group();
  const baseY = baseTerrainHeightAt(cx, cz);
  g.position.set(cx, baseY, cz);

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4b32, roughness: 0.84 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a348, roughness: 0.42, metalness: 0.5 });
  const balloonMat = new THREE.MeshStandardMaterial({ color: 0xe6decb, roughness: 0.82 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xb82433, roughness: 0.75 });
  const cableMat = new THREE.MeshStandardMaterial({ color: 0x2d313d, roughness: 0.6 });
  disposables.materials.push(woodMat, brassMat, balloonMat, stripeMat, cableMat);

  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    rx = 0,
  ) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    disposables.geometries.push(geo);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.x = rx;
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  };

  // Wooden gondola deck & sky-dock pilings (top flush at y = 1.30)
  addBox(11.6, 0.24, 5.6, 0, 1.18, -0.6, woodMat);
  for (const px of [-5.2, 5.2]) {
    for (const pz of [-3.0, 1.8]) {
      addBox(0.45, 1.4, 0.45, px, 0.55, pz, woodMat);
    }
  }
  // Gondola side rails (wide open boarding door at +Z)
  addBox(11.6, 0.9, 0.22, 0, 1.75, -3.35, woodMat);
  addBox(0.24, 0.9, 5.6, -5.65, 1.75, -0.6, woodMat);
  addBox(0.24, 0.9, 5.6, 5.65, 1.75, -0.6, woodMat);
  addBox(3.4, 0.9, 0.22, -4.05, 1.75, 2.15, woodMat);
  addBox(3.4, 0.9, 0.22, 4.05, 1.75, 2.15, woodMat);

  // Suspension cables rising from gondola corners to the huge overhead zeppelin hull
  for (const sx of [-4.6, 4.6]) {
    for (const sz of [-2.8, 1.6]) {
      addBox(0.14, 5.6, 0.14, sx, 4.5, sz, cableMat);
    }
  }

  // Huge low-poly Dirigible Balloon Envelope overhead (y = 8.4)
  const hullGeo = new THREE.SphereGeometry(4.2, 14, 10);
  hullGeo.scale(2.1, 0.92, 0.96);
  disposables.geometries.push(hullGeo);
  const hull = new THREE.Mesh(hullGeo, balloonMat);
  hull.position.set(0, 8.6, -0.8);
  hull.castShadow = true;
  g.add(hull);

  // Crimson heraldic belly ring & tail fins
  const bandGeo = new THREE.TorusGeometry(3.85, 0.28, 6, 16);
  bandGeo.rotateY(Math.PI / 2);
  disposables.geometries.push(bandGeo);
  const band = new THREE.Mesh(bandGeo, stripeMat);
  band.position.set(0, 8.6, -0.8);
  g.add(band);

  addBox(3.2, 2.6, 0.25, -7.8, 8.8, -0.8, stripeMat);
  addBox(3.2, 0.25, 3.8, -7.8, 8.6, -0.8, brassMat);

  // Walkable boarding ramp sloping cleanly down to mountain plateau!
  const rampLen = Math.hypot(5.4, 1.3);
  const rampPitch = Math.atan2(1.3, 5.4);
  addBox(4.2, 0.2, rampLen, 0, 0.58, 4.9, woodMat, rampPitch);
  addBox(0.16, 0.72, rampLen, -2.15, 0.95, 4.9, brassMat, rampPitch);
  addBox(0.16, 0.72, rampLen, 2.15, 0.95, 4.9, brassMat, rampPitch);

  return g;
}

/**
 * Builds the entire unified 4-region 3D Low-Poly Continent:
 *  - Pradaria Primária (Central Meadow + Trem + Swaying Grass Tufts & Daisies)
 *  - Região de Magma (NE Volcanic Basalt + Glowing Magma Pools + Trem Blindado)
 *  - Montanhas do Vento (NW Alpine Ridge + Zepelim + Clouds)
 *  - Praia de Cristal (SE Golden Beach + Turquoise Ocean Waves + Navio + Palm Trees)
 */
export function buildContinentWorld(textures: WorldTexturePack): ContinentWorld {
  const root = new THREE.Group();
  const rand = seededRand(8812026);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  // 1. Vast Sky Gradient Dome (extends beyond the Infinite Ocean horizon)
  const skyGeo = new THREE.SphereGeometry(560, 24, 16);
  const skyMat = new THREE.MeshBasicMaterial({
    map: textures.skyGradient,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  geometries.push(skyGeo);
  materials.push(skyMat);
  root.add(new THREE.Mesh(skyGeo, skyMat));

  // 2. Unified Low-Poly Continent Base Terrain (Meadow Grass base across entire continent)
  const size = WORLD_HALF_SIZE * 2;
  const terrainGeo = new THREE.PlaneGeometry(size, size, 96, 96);
  terrainGeo.rotateX(-Math.PI / 2);
  const pos = terrainGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, baseTerrainHeightAt(x, z));
  }
  terrainGeo.computeVertexNormals();
  const terrainMat = new THREE.MeshStandardMaterial({
    map: textures.meadowAlbedo,
    bumpMap: textures.meadowBump,
    bumpScale: 0.14,
    roughness: 0.9,
    metalness: 0.0,
    flatShading: true,
  });
  geometries.push(terrainGeo);
  materials.push(terrainMat);
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  root.add(terrainMesh);

  // 3. Dedicated Seamless Ground Patch Overlays for the other 3 Biomes (conforming directly to baseTerrainHeightAt!)
  const addBiomeOverlay = (
    cx: number,
    cz: number,
    radius: number,
    tex: THREE.CanvasTexture,
    emissiveHex = 0x000000,
    emissiveIntensity = 0,
  ) => {
    const patchGeo = new THREE.CircleGeometry(radius, 36);
    patchGeo.rotateX(-Math.PI / 2);
    // Subdivide via PlaneGeometry clipped/shaped or ring-grid so it hugs hills cleanly!
    const gridGeo = new THREE.PlaneGeometry(radius * 2, radius * 2, 28, 28);
    gridGeo.rotateX(-Math.PI / 2);
    const gp = gridGeo.attributes.position;
    for (let i = 0; i < gp.count; i++) {
      const lx = gp.getX(i);
      const lz = gp.getZ(i);
      const d = Math.hypot(lx, lz);
      const clampedScale = d > radius ? radius / d : 1;
      const wx = cx + lx * clampedScale;
      const wz = cz + lz * clampedScale;
      // Smooth edge feathering down below meadow at outer rim so zero floating lip!
      const rimDrop = d > radius * 0.85 ? -((d - radius * 0.85) / (radius * 0.15)) * 0.45 : 0.04;
      gp.setXYZ(i, wx, baseTerrainHeightAt(wx, wz) + rimDrop, wz);
    }
    gridGeo.computeVertexNormals();
    patchGeo.dispose();

    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.88,
      metalness: 0.04,
      emissive: emissiveHex,
      emissiveIntensity,
      flatShading: true,
    });
    geometries.push(gridGeo);
    materials.push(mat);
    const mesh = new THREE.Mesh(gridGeo, mat);
    mesh.receiveShadow = true;
    root.add(mesh);
  };

  addBiomeOverlay(REGIONS.magma.centerX, REGIONS.magma.centerZ, 86, textures.magmaAlbedo, 0x3b0c04, 0.35);
  addBiomeOverlay(REGIONS.mountains.centerX, REGIONS.mountains.centerZ, 88, textures.mountainAlbedo);
  addBiomeOverlay(REGIONS.beach.centerX, REGIONS.beach.centerZ, 84, textures.beachAlbedo);

  // Vast 360° Surrounding Infinite Ocean with Seamless Scrolling Wave Texture!
  // Ocean size (1280) is an exact multiple of SEA_TREADMILL_STEP (16) so treadmill wraps are 100% invisible!
  const waveCanvas = document.createElement('canvas');
  waveCanvas.width = 256;
  waveCanvas.height = 256;
  const wCtx = waveCanvas.getContext('2d')!;
  wCtx.fillStyle = '#1d9ec4';
  wCtx.fillRect(0, 0, 256, 256);
  // Subtle seamless illustrated wave crests & foam ripples
  for (let row = 0; row < 8; row++) {
    const wy = row * 32 + 12;
    wCtx.strokeStyle = row % 2 === 0 ? 'rgba(182, 243, 255, 0.34)' : 'rgba(14, 118, 158, 0.28)';
    wCtx.lineWidth = 3;
    wCtx.beginPath();
    for (let x = 0; x <= 256; x += 8) {
      const y = wy + Math.sin((x / 256) * Math.PI * 4 + row * 1.2) * 4.5;
      if (x === 0) wCtx.moveTo(x, y);
      else wCtx.lineTo(x, y);
    }
    wCtx.stroke();
  }
  const oceanTex = new THREE.CanvasTexture(waveCanvas);
  oceanTex.colorSpace = THREE.SRGBColorSpace;
  oceanTex.wrapS = THREE.RepeatWrapping;
  oceanTex.wrapT = THREE.RepeatWrapping;
  const oceanSpan = 1280;
  const oceanRepeats = oceanSpan / SEA_TREADMILL_STEP; // Exactly 1 UV tile per 16 world units!
  oceanTex.repeat.set(oceanRepeats, oceanRepeats);

  const oceanGeo = new THREE.PlaneGeometry(oceanSpan, oceanSpan, 1, 1);
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMat = new THREE.MeshStandardMaterial({
    map: oceanTex,
    color: 0x3ec8e8,
    roughness: 0.24,
    metalness: 0.14,
    transparent: true,
    opacity: 0.88,
  });
  geometries.push(oceanGeo);
  materials.push(oceanMat);
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.position.set(0, SEA_LEVEL, 0);
  root.add(oceanMesh);

  // 4. Walkable Arrival Vehicles at ALL 4 Region Hubs!
  root.add(buildWalkableTrain(REGIONS.meadow.centerX, REGIONS.meadow.centerZ, false, { geometries, materials }));
  root.add(buildWalkableTrain(REGIONS.magma.centerX, REGIONS.magma.centerZ, true, { geometries, materials }));
  root.add(buildWalkableZeppelin(REGIONS.mountains.centerX, REGIONS.mountains.centerZ, { geometries, materials }));
  root.add(buildWalkableShip(REGIONS.beach.centerX, REGIONS.beach.centerZ, { geometries, materials }));

  // 5. Wind-Swayed Illustrated Grass Tufts & Daisies across the Primary Meadow
  const windUniform = { value: 0 };
  const attachWindShader = (mat: THREE.MeshStandardMaterial, swayAmp: number) => {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = windUniform;
      shader.vertexShader =
        `uniform float uWindTime;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float tipWeight = clamp(uv.y, 0.0, 1.0);
          vec4 worldSeed = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float gust = sin(uWindTime * 2.2 + worldSeed.x * 0.28 + worldSeed.z * 0.24);
          transformed.x += gust * ${swayAmp.toFixed(3)} * tipWeight * tipWeight;`,
        );
    };
  };

  const makeCrossCardGeo = (w: number, h: number) => {
    const p1 = new THREE.PlaneGeometry(w, h);
    p1.translate(0, h * 0.48, 0);
    const p2 = p1.clone();
    p2.rotateY(Math.PI * 0.5);
    const merged = new THREE.BufferGeometry();
    const posA = p1.attributes.position.array as Float32Array;
    const posB = p2.attributes.position.array as Float32Array;
    const normA = p1.attributes.normal.array as Float32Array;
    const normB = p2.attributes.normal.array as Float32Array;
    const uvA = p1.attributes.uv.array as Float32Array;
    const uvB = p2.attributes.uv.array as Float32Array;
    const idxA = p1.index!.array;
    const idxB = p2.index!.array;
    const vCount = posA.length / 3;

    const positions = new Float32Array(posA.length + posB.length);
    positions.set(posA, 0);
    positions.set(posB, posA.length);
    const normals = new Float32Array(normA.length + normB.length);
    normals.set(normA, 0);
    normals.set(normB, normA.length);
    const uvs = new Float32Array(uvA.length + uvB.length);
    uvs.set(uvA, 0);
    uvs.set(uvB, uvA.length);
    const indices = new Uint16Array(idxA.length + idxB.length);
    indices.set(idxA, 0);
    for (let i = 0; i < idxB.length; i++) indices[idxA.length + i] = idxB[i] + vCount;

    merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    merged.setIndex(new THREE.BufferAttribute(indices, 1));
    p1.dispose();
    p2.dispose();
    return merged;
  };

  const tuftGeo = makeCrossCardGeo(1.05, 0.92);
  const tuftMat = new THREE.MeshStandardMaterial({
    map: textures.tuftAlpha,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.88,
  });
  attachWindShader(tuftMat, 0.24);
  geometries.push(tuftGeo);
  materials.push(tuftMat);

  const tuftCount = 820;
  const tuftInst = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftCount);
  const dummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();
  let placed = 0;
  let tries = 0;
  while (placed < tuftCount && tries < 6000) {
    tries++;
    const x = (rand() - 0.5) * 145;
    const z = (rand() - 0.5) * 145;
    // Keep train & ramp clearing unobstructed
    if (Math.abs(x) < 8.5 && z > -6 && z < 10) continue;
    const y = baseTerrainHeightAt(x, z);
    const s = 0.72 + rand() * 0.72;
    dummy.position.set(x, y - 0.04, z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(s, s * (0.85 + rand() * 0.35), s);
    dummy.updateMatrix();
    tuftInst.setMatrixAt(placed, dummy.matrix);
    colorTmp.setHSL(0.25 + (rand() - 0.5) * 0.04, 0.45, 0.88 + rand() * 0.14);
    tuftInst.setColorAt(placed, colorTmp);
    placed++;
  }
  tuftInst.count = placed;
  tuftInst.instanceMatrix.needsUpdate = true;
  if (tuftInst.instanceColor) tuftInst.instanceColor.needsUpdate = true;
  root.add(tuftInst);

  // Wildflowers around meadow
  const flowerGeo = makeCrossCardGeo(0.95, 0.9);
  const flowerMat = new THREE.MeshStandardMaterial({
    map: textures.flowerAlbedo,
    alphaTest: 0.4,
    side: THREE.DoubleSide,
    roughness: 0.85,
  });
  attachWindShader(flowerMat, 0.18);
  geometries.push(flowerGeo);
  materials.push(flowerMat);

  const flowerCount = 190;
  const flowerInst = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerCount);
  placed = 0;
  tries = 0;
  while (placed < flowerCount && tries < 2400) {
    tries++;
    const x = (rand() - 0.5) * 125;
    const z = (rand() - 0.5) * 125;
    if (Math.abs(x) < 9.0 && z > -6 && z < 10) continue;
    const y = baseTerrainHeightAt(x, z);
    const s = 0.72 + rand() * 0.45;
    dummy.position.set(x, y - 0.03, z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    flowerInst.setMatrixAt(placed, dummy.matrix);
    placed++;
  }
  flowerInst.count = placed;
  flowerInst.instanceMatrix.needsUpdate = true;
  root.add(flowerInst);

  // 6. Low-Poly Painted Granite Boulders, Volcanic Obsidian Spires, & Coastal Palm Trees!
  const rockMat = new THREE.MeshStandardMaterial({
    map: textures.rockAlbedo,
    bumpMap: textures.rockBump,
    bumpScale: 0.18,
    roughness: 0.88,
    flatShading: true,
  });
  const magmaRockMat = new THREE.MeshStandardMaterial({
    color: 0x261a1c,
    emissive: 0x7c1d09,
    emissiveIntensity: 0.35,
    roughness: 0.85,
    flatShading: true,
  });
  const palmTrunkMat = new THREE.MeshStandardMaterial({ color: 0x7a5132, roughness: 0.9, flatShading: true });
  const palmLeafMat = new THREE.MeshStandardMaterial({ color: 0x3f8f38, roughness: 0.82, flatShading: true });
  materials.push(rockMat, magmaRockMat, palmTrunkMat, palmLeafMat);

  // Build boulders, volcanic spires & palm trees 1:1 from WORLD_CIRCLE_OBSTACLES so collisions match visuals!
  const rockGeo = new THREE.DodecahedronGeometry(2.1, 0);
  const spireGeo = new THREE.ConeGeometry(2.4, 9.5, 6);
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.38, 5.2, 6);
  const frondGeo = new THREE.ConeGeometry(2.3, 1.4, 6);
  geometries.push(rockGeo, spireGeo, trunkGeo, frondGeo);

  for (const obs of WORLD_CIRCLE_OBSTACLES) {
    const ry = baseTerrainHeightAt(obs.x, obs.z);
    if (obs.kind === 'boulder' || obs.kind === 'mountain_boulder') {
      const m = new THREE.Mesh(rockGeo, rockMat);
      m.position.set(obs.x, ry + obs.scale * 0.55, obs.z);
      m.scale.set(obs.scale * 1.15, obs.scale * 0.85, obs.scale * 1.05);
      m.rotation.set(rand(), rand() * Math.PI, rand());
      m.castShadow = true;
      m.receiveShadow = true;
      root.add(m);
    } else if (obs.kind === 'spire') {
      const m = new THREE.Mesh(spireGeo, magmaRockMat);
      m.position.set(obs.x, ry + 3.8 * obs.scale, obs.z);
      m.scale.setScalar(obs.scale);
      m.rotation.y = rand() * Math.PI;
      root.add(m);
    } else if (obs.kind === 'palm') {
      const tree = new THREE.Group();
      tree.position.set(obs.x, ry, obs.z);
      const trunk = new THREE.Mesh(trunkGeo, palmTrunkMat);
      trunk.position.y = 2.5;
      trunk.rotation.z = 0.14;
      tree.add(trunk);
      const crown = new THREE.Mesh(frondGeo, palmLeafMat);
      crown.position.set(-0.35, 5.2, 0);
      tree.add(crown);
      root.add(tree);
    }
  }

  // 7. Drifting Low-Poly Storybook Clouds overhead
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.95,
    flatShading: true,
    fog: false,
  });
  materials.push(cloudMat);
  const cloudPuffGeo = new THREE.IcosahedronGeometry(1, 1);
  geometries.push(cloudPuffGeo);
  const clouds: Array<{ group: THREE.Group; speed: number }> = [];
  for (let i = 0; i < 16; i++) {
    const cg = new THREE.Group();
    const scale = 3.2 + rand() * 3.8;
    for (let p = 0; p < 3; p++) {
      const puff = new THREE.Mesh(cloudPuffGeo, cloudMat);
      puff.position.set((p - 1) * 1.35 * scale, p === 1 ? 0.45 * scale : 0, (rand() - 0.5) * 0.5 * scale);
      puff.scale.set(scale * 1.1, scale * 0.52, scale * 0.78);
      cg.add(puff);
    }
    cg.position.set((rand() - 0.5) * 320, 34 + rand() * 14, (rand() - 0.5) * 320);
    root.add(cg);
    clouds.push({ group: cg, speed: 0.7 + rand() * 0.8 });
  }

  return {
    root,
    update: (elapsed, dt) => {
      windUniform.value = elapsed;
      oceanMesh.position.y = SEA_LEVEL + Math.sin(elapsed * 1.4) * 0.06;
      oceanTex.offset.x = (elapsed * 0.04) % 1;
      oceanTex.offset.y = (elapsed * 0.025) % 1;
      for (const c of clouds) {
        c.group.position.x += c.speed * dt;
        if (c.group.position.x > 210) c.group.position.x = -210;
      }
    },
    dispose: () => {
      oceanTex.dispose();
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
