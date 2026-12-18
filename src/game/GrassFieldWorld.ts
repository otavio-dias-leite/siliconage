import * as THREE from 'three';
import { WORLD_PLAYABLE_RADIUS, groundHeightAt } from './ChibiPhysics';
import type { WorldTexturePack } from './WorldTextures';

export interface GrassFieldWorld {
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
 * Builds a crossed-quad geometry (2 intersecting vertical planes) pivoted at y = 0
 * so stylized 3D grass tufts & wildflowers look full from every camera azimuth.
 */
function createCrossTuftGeometry(width: number, height: number): THREE.BufferGeometry {
  const g1 = new THREE.PlaneGeometry(width, height, 1, 2);
  g1.translate(0, height * 0.5, 0);

  const g2 = new THREE.PlaneGeometry(width, height, 1, 2);
  g2.rotateY(Math.PI * 0.5);
  g2.translate(0, height * 0.5, 0);

  // Merge the two quads into a single BufferGeometry without external addons
  const pos1 = g1.attributes.position.array as Float32Array;
  const pos2 = g2.attributes.position.array as Float32Array;
  const norm1 = g1.attributes.normal.array as Float32Array;
  const norm2 = g2.attributes.normal.array as Float32Array;
  const uv1 = g1.attributes.uv.array as Float32Array;
  const uv2 = g2.attributes.uv.array as Float32Array;
  const idx1 = g1.index!.array;
  const idx2 = g2.index!.array;

  const vertCount1 = pos1.length / 3;
  const positions = new Float32Array(pos1.length + pos2.length);
  positions.set(pos1, 0);
  positions.set(pos2, pos1.length);

  // Tilt normals slightly upward so grass tufts catch warm golden sunlight softly from every side
  const normals = new Float32Array(norm1.length + norm2.length);
  for (let i = 0; i < normals.length; i += 3) {
    normals[i] = 0;
    normals[i + 1] = 1;
    normals[i + 2] = 0;
  }

  const uvs = new Float32Array(uv1.length + uv2.length);
  uvs.set(uv1, 0);
  uvs.set(uv2, uv1.length);

  const indices = new Uint16Array(idx1.length + idx2.length);
  indices.set(idx1, 0);
  for (let i = 0; i < idx2.length; i++) {
    indices[idx1.length + i] = idx2[i] + vertCount1;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));

  g1.dispose();
  g2.dispose();
  return merged;
}

/**
 * Builds a composite 4-part low-poly painted mossy meadow boulder cluster (pivoted flush at y = 0).
 */
function createLowPolyBoulderCluster(
  rockGeo: THREE.BufferGeometry,
  rockMat: THREE.MeshStandardMaterial,
  mossMat: THREE.MeshStandardMaterial,
  rand: () => number,
): THREE.Group {
  const group = new THREE.Group();

  // Primary faceted low-poly boulder
  const mainScaleX = 1.15 + rand() * 0.85;
  const mainScaleY = 0.72 + rand() * 0.55;
  const mainScaleZ = 1.0 + rand() * 0.75;
  const mainRock = new THREE.Mesh(rockGeo, rockMat);
  mainRock.scale.set(mainScaleX, mainScaleY, mainScaleZ);
  mainRock.position.set(0, mainScaleY * 0.36, 0);
  mainRock.rotation.set((rand() - 0.5) * 0.3, rand() * Math.PI * 2, (rand() - 0.5) * 0.3);
  mainRock.castShadow = true;
  mainRock.receiveShadow = true;
  group.add(mainRock);

  // Secondary flanking stone
  const sideRock = new THREE.Mesh(rockGeo, rockMat);
  const s2 = 0.52 + rand() * 0.38;
  sideRock.scale.set(s2 * 1.1, s2 * 0.75, s2);
  sideRock.position.set(mainScaleX * 0.68, s2 * 0.28, (rand() - 0.5) * 0.6);
  sideRock.rotation.set(rand() * 0.4, rand() * Math.PI * 2, rand() * 0.4);
  sideRock.castShadow = true;
  sideRock.receiveShadow = true;
  group.add(sideRock);

  // Third small grounding pebble
  const pebble = new THREE.Mesh(rockGeo, rockMat);
  const s3 = 0.28 + rand() * 0.22;
  pebble.scale.set(s3 * 1.25, s3 * 0.65, s3);
  pebble.position.set(-mainScaleX * 0.55, s3 * 0.22, mainScaleZ * 0.52);
  pebble.rotation.y = rand() * Math.PI * 2;
  pebble.receiveShadow = true;
  group.add(pebble);

  // Lush painted moss cap draped across the top facet of the primary boulder
  const mossCap = new THREE.Mesh(rockGeo, mossMat);
  mossCap.scale.set(mainScaleX * 0.78, mainScaleY * 0.32, mainScaleZ * 0.76);
  mossCap.position.set(0.05, mainScaleY * 0.74, -0.04);
  mossCap.rotation.y = mainRock.rotation.y;
  mossCap.receiveShadow = true;
  group.add(mossCap);

  return group;
}

/**
 * Builds the sunlit 3D low-poly Open Grass Field ("Campo Aberto") with rich painterly textures,
 * wind-swaying 3D instanced grass tufts, wildflowers, mossy low-poly perimeter boulders,
 * painted sky dome, drifting low-poly clouds, and floating sunlit meadow pollen.
 */
export function buildGrassFieldWorld(textures: WorldTexturePack): GrassFieldWorld {
  const root = new THREE.Group();
  const rand = seededRand(88421);
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];

  // =========================================================================
  // 1. PAINTED STORYBOOK SKY DOME
  // =========================================================================
  const skyGeo = new THREE.SphereGeometry(185, 24, 16);
  const skyMat = new THREE.MeshBasicMaterial({
    map: textures.skyGradient,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  root.add(skyDome);
  disposableGeos.push(skyGeo);
  disposableMats.push(skyMat);

  // Warm stylized sun disc high in the afternoon sky
  const sunGeo = new THREE.CircleGeometry(10.5, 24);
  const sunMat = new THREE.MeshBasicMaterial({
    color: 0xfff8dc,
    fog: false,
    transparent: true,
    opacity: 0.92,
  });
  const sunDisc = new THREE.Mesh(sunGeo, sunMat);
  sunDisc.position.set(78, 72, -105);
  sunDisc.lookAt(0, 0, 0);
  root.add(sunDisc);
  disposableGeos.push(sunGeo);
  disposableMats.push(sunMat);

  // =========================================================================
  // 2. LOW-POLY UNDULATING 3D MEADOW TERRAIN WITH PAINTERLY GRASS TEXTURE
  // =========================================================================
  const terrainSize = 210;
  const terrainSegs = 64; // crisp low-poly rolling hills without jagged spikes
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    posAttr.setY(i, groundHeightAt(x, z));
  }
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.grassAlbedo,
    bumpMap: textures.grassBump,
    bumpScale: 0.06,
    roughnessMap: textures.grassRoughness,
    roughness: 0.92,
    metalness: 0.0,
  });

  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  root.add(terrainMesh);
  disposableGeos.push(terrainGeo);
  disposableMats.push(terrainMat);

  // Subtle sunlit meadow clearing circle at spawn (offset +0.024 on Y + polygonOffset -> zero Z-fighting)
  const clearingGeo = new THREE.CircleGeometry(5.8, 32);
  clearingGeo.rotateX(-Math.PI / 2);
  const clearingMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.clearingDecal,
    transparent: true,
    depthWrite: false,
    roughness: 0.95,
    metalness: 0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const clearingMesh = new THREE.Mesh(clearingGeo, clearingMat);
  clearingMesh.position.set(0, groundHeightAt(0, 0) + 0.024, 0);
  clearingMesh.receiveShadow = true;
  root.add(clearingMesh);
  disposableGeos.push(clearingGeo);
  disposableMats.push(clearingMat);

  // =========================================================================
  // 3. WIND-SWAYED 3D INSTANCED GRASS TUFTS (1400 TUFTS!)
  // =========================================================================
  const windUniform = { value: 0 };
  const injectWindShader = (mat: THREE.MeshStandardMaterial, amplitude: number) => {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = windUniform;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform float uWindTime;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           vec4 instWorld = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
           float swayFactor = clamp(position.y, 0.0, 1.2);
           float wave = sin(uWindTime * 2.1 + instWorld.x * 0.24 + instWorld.z * 0.19) * ${amplitude.toFixed(3)};
           float gust = cos(uWindTime * 1.15 - instWorld.z * 0.14) * ${(amplitude * 0.45).toFixed(3)};
           transformed.x += (wave + gust) * swayFactor * swayFactor;
           transformed.z += (wave * 0.45) * swayFactor * swayFactor;`,
        );
    };
    mat.customProgramCacheKey = () => `meadow-wind-${amplitude.toFixed(3)}`;
  };

  const tuftCount = 1400;
  const tuftGeo = createCrossTuftGeometry(0.95, 0.72);
  const tuftMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.tuftAlpha,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.85,
    metalness: 0,
  });
  injectWindShader(tuftMat, 0.18);

  const tuftInst = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftCount);
  tuftInst.receiveShadow = true;
  tuftInst.frustumCulled = false;

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  const grassTints = [0xffffff, 0xe8f5cf, 0xd8edc0, 0xf2f8d5, 0xcbe6b4];

  let placed = 0;
  while (placed < tuftCount) {
    const angle = rand() * Math.PI * 2;
    // Denser across the playable field, leaving the inner 2.6m spawn spot clear for crisp chibi framing
    const radius = 2.6 + Math.pow(rand(), 0.72) * (WORLD_PLAYABLE_RADIUS + 8);
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const y = groundHeightAt(x, z);

    const sc = 0.72 + rand() * 0.72;
    dummy.position.set(x, y - 0.03, z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(sc, sc * (0.85 + rand() * 0.35), sc);
    dummy.updateMatrix();
    tuftInst.setMatrixAt(placed, dummy.matrix);

    tint.setHex(grassTints[Math.floor(rand() * grassTints.length)]);
    tuftInst.setColorAt(placed, tint);
    placed++;
  }
  tuftInst.instanceMatrix.needsUpdate = true;
  if (tuftInst.instanceColor) tuftInst.instanceColor.needsUpdate = true;
  root.add(tuftInst);
  disposableGeos.push(tuftGeo);
  disposableMats.push(tuftMat);

  // =========================================================================
  // 4. SWAYING WILDFLOWER CLUSTERS (280 INSTANCES)
  // =========================================================================
  const flowerCount = 280;
  const flowerGeo = createCrossTuftGeometry(0.76, 0.62);
  const flowerMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.flowerAlbedo,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.78,
    metalness: 0,
  });
  injectWindShader(flowerMat, 0.22);

  const flowerInst = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerCount);
  flowerInst.frustumCulled = false;
  const flowerTints = [0xffffff, 0xfff8dc, 0xffecec, 0xf8f4ff];

  for (let i = 0; i < flowerCount; i++) {
    const angle = rand() * Math.PI * 2;
    const radius = 4.2 + Math.pow(rand(), 0.8) * (WORLD_PLAYABLE_RADIUS - 2);
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const y = groundHeightAt(x, z);
    const sc = 0.68 + rand() * 0.56;
    dummy.position.set(x, y - 0.02, z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    flowerInst.setMatrixAt(i, dummy.matrix);
    tint.setHex(flowerTints[Math.floor(rand() * flowerTints.length)]);
    flowerInst.setColorAt(i, tint);
  }
  flowerInst.instanceMatrix.needsUpdate = true;
  if (flowerInst.instanceColor) flowerInst.instanceColor.needsUpdate = true;
  root.add(flowerInst);
  disposableGeos.push(flowerGeo);
  disposableMats.push(flowerMat);

  // =========================================================================
  // 5. COMPOSITE LOW-POLY PAINTED MOSSY FIELDSTONE OUTCROPS (Natural Landmarks)
  // =========================================================================
  const rockGeo = new THREE.DodecahedronGeometry(1.0, 0); // crisp faceted low-poly silhouette!
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.rockAlbedo,
    bumpMap: textures.rockBump,
    bumpScale: 0.08,
    roughness: 0.86,
    metalness: 0.04,
    flatShading: true,
  });
  const mossMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.mossAlbedo,
    roughness: 0.94,
    metalness: 0.0,
    flatShading: true,
  });
  disposableGeos.push(rockGeo);
  disposableMats.push(rockMat, mossMat);

  // Curated open-meadow framing: clear vista around center, scenic mossy rocks along distant ridges
  const boulderPositions: Array<[number, number, number]> = [
    [-16, -18, 1.15],
    [19, -22, 1.35],
    [-28, -8, 1.25],
    [27, -6, 1.1],
    [-14, 24, 1.05],
    [22, 20, 1.2],
    [4, -34, 1.6],
    [-38, -28, 1.75],
    [36, -32, 1.85],
    [-44, 12, 1.65],
    [45, 16, 1.7],
    [0, 44, 1.55],
    [-26, 40, 1.6],
    [32, 38, 1.65],
  ];

  for (const [bx, bz, bScale] of boulderPositions) {
    const cluster = createLowPolyBoulderCluster(rockGeo, rockMat, mossMat, rand);
    cluster.position.set(bx, groundHeightAt(bx, bz) - 0.08, bz);
    cluster.scale.setScalar(bScale);
    cluster.rotation.y = rand() * Math.PI * 2;
    root.add(cluster);
  }

  // =========================================================================
  // 6. DRIFTING LOW-POLY STYLIZED STORYBOOK CLOUDS
  // =========================================================================
  const cloudGroup = new THREE.Group();
  const cloudPuffGeo = new THREE.IcosahedronGeometry(1.0, 1);
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xfffdf8,
    roughness: 0.95,
    metalness: 0,
    flatShading: true,
    fog: false,
  });
  disposableGeos.push(cloudPuffGeo);
  disposableMats.push(cloudMat);

  const clouds: Array<{ mesh: THREE.Group; speed: number; baseY: number; phase: number }> = [];
  for (let i = 0; i < 12; i++) {
    const c = new THREE.Group();
    const puffs = 3 + Math.floor(rand() * 3);
    for (let p = 0; p < puffs; p++) {
      const puff = new THREE.Mesh(cloudPuffGeo, cloudMat);
      const pr = 2.6 + rand() * 3.4;
      puff.scale.set(pr * 1.45, pr * 0.72, pr * 1.05);
      puff.position.set((p - (puffs - 1) * 0.5) * 4.2, (rand() - 0.4) * 1.4, (rand() - 0.5) * 2.2);
      c.add(puff);
    }
    const cx = (rand() - 0.5) * 190;
    const cy = 28 + rand() * 18;
    const cz = -35 - rand() * 85;
    c.position.set(cx, cy, cz);
    cloudGroup.add(c);
    clouds.push({ mesh: c, speed: 0.65 + rand() * 0.75, baseY: cy, phase: rand() * Math.PI * 2 });
  }
  root.add(cloudGroup);

  // =========================================================================
  // 7. FLOATING SUNLIT MEADOW POLLEN / DANDELION MOTES (Instanced, Zero GC)
  // =========================================================================
  const moteCount = 90;
  const moteGeo = new THREE.OctahedronGeometry(0.065, 0);
  const moteMat = new THREE.MeshBasicMaterial({
    color: 0xfffce0,
    transparent: true,
    opacity: 0.72,
  });
  const moteInst = new THREE.InstancedMesh(moteGeo, moteMat, moteCount);
  moteInst.frustumCulled = false;
  const moteData = Array.from({ length: moteCount }, () => ({
    x: (rand() - 0.5) * 46,
    y: 0.7 + rand() * 4.2,
    z: (rand() - 0.5) * 46,
    speed: 0.45 + rand() * 0.85,
    phase: rand() * Math.PI * 2,
  }));
  root.add(moteInst);
  disposableGeos.push(moteGeo);
  disposableMats.push(moteMat);

  const update = (elapsed: number, dt: number) => {
    windUniform.value = elapsed;

    // Gentle drifting low-poly clouds
    for (const c of clouds) {
      c.mesh.position.x += c.speed * dt;
      if (c.mesh.position.x > 110) c.mesh.position.x = -110;
      c.mesh.position.y = c.baseY + Math.sin(elapsed * 0.35 + c.phase) * 0.45;
    }

    // Floating sunlit meadow motes
    for (let i = 0; i < moteCount; i++) {
      const m = moteData[i];
      const mx = m.x + Math.sin(elapsed * 0.35 * m.speed + m.phase) * 1.4;
      const mz = m.z + Math.cos(elapsed * 0.28 * m.speed + m.phase) * 1.2;
      const my = groundHeightAt(mx, mz) + m.y + Math.sin(elapsed * 0.8 + m.phase) * 0.35;
      dummy.position.set(mx, my, mz);
      dummy.rotation.set(elapsed * 0.8, elapsed * 0.6, 0);
      const s = 0.75 + Math.sin(elapsed * 2.2 + m.phase) * 0.25;
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      moteInst.setMatrixAt(i, dummy.matrix);
    }
    moteInst.instanceMatrix.needsUpdate = true;
  };

  const dispose = () => {
    for (const g of disposableGeos) g.dispose();
    for (const m of disposableMats) m.dispose();
  };

  return { root, update, dispose };
}
