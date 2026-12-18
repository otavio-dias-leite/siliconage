import * as THREE from 'three';
import type { Aabb } from './RpgRules';
import type { PixelTextureSet } from './PixelTextures';
import type { CastleZone } from './types';

export interface WorldInteractable {
  id: string;
  kind: 'npc' | 'chest' | 'secret_lever' | 'terminal' | 'portal';
  label: string;
  x: number;
  z: number;
  radius: number;
  consumed?: boolean;
  mesh?: THREE.Object3D;
}

export interface CrimsonCastleWorld {
  group: THREE.Group;
  colliders: Aabb[];
  interactables: WorldInteractable[];
  environmentMeshes: THREE.Object3D[];
  secretWallMesh: THREE.Mesh;
  secretWallColliderIndex: number;
  arcaneRings: THREE.Mesh[];
  flameLights: THREE.PointLight[];
  flameMeshes: THREE.Mesh[];
  floatingMotes: THREE.Points;
  getGroundHeight: (x: number, z: number) => number;
  getZoneAt: (x: number, z: number) => CastleZone;
  getZoneLabel: (zone: CastleZone) => string;
  openSecretWall: () => void;
  update: (time: number, dt: number) => void;
}

export function buildCrimsonCastleWorld(
  textures: PixelTextureSet,
  isSoftwareGl: boolean,
): CrimsonCastleWorld {
  const group = new THREE.Group();
  const colliders: Aabb[] = [];
  const interactables: WorldInteractable[] = [];
  const environmentMeshes: THREE.Object3D[] = [];
  const arcaneRings: THREE.Mesh[] = [];
  const flameLights: THREE.PointLight[] = [];
  const flameMeshes: THREE.Mesh[] = [];

  // Shared PBR Pixel Art Materials
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.stoneBrick,
    bumpMap: textures.stoneBump,
    bumpScale: 0.08,
    roughness: 0.84,
    metalness: 0.14,
  });

  const darkStoneMat = new THREE.MeshStandardMaterial({
    color: 0x261f33,
    roughness: 0.82,
    metalness: 0.22,
  });

  const cobbleMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.cobble,
    bumpMap: textures.cobbleBump,
    bumpScale: 0.05,
    roughness: 0.42, // Slight moonlight wet reflection
    metalness: 0.25,
  });

  const carpetMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.crimsonCarpet,
    roughness: 0.9,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });

  const bannerMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.crimsonBanner,
    roughness: 0.85,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });

  const stainedGlassMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.stainedGlass,
    emissive: 0xdd1b4a,
    emissiveMap: textures.stainedGlass,
    emissiveIntensity: 1.55,
    roughness: 0.25,
    metalness: 0.1,
  });

  const bookshelfMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.bookshelf,
    emissive: 0x0e7490,
    emissiveMap: textures.bookshelf,
    emissiveIntensity: 0.42,
    roughness: 0.78,
    metalness: 0.12,
  });

  const siliconMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.siliconMetal,
    emissive: 0x06b6d4,
    emissiveMap: textures.siliconMetal,
    emissiveIntensity: 0.85,
    roughness: 0.28,
    metalness: 0.82,
  });

  const cyanBeamMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const flameMat = new THREE.MeshBasicMaterial({
    color: 0xff922b,
  });

  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x1c1726,
    roughness: 0.35,
    metalness: 0.82,
  });

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd4a13c,
    roughness: 0.28,
    metalness: 0.88,
  });

  // Helper to add static collidable stone block
  function addBlock(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material = stoneMat,
    collide = true,
    castShadow = true,
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    group.add(mesh);
    if (collide) {
      colliders.push({
        minX: x - w / 2,
        maxX: x + w / 2,
        minZ: z - d / 2,
        maxZ: z + d / 2,
      });
      environmentMeshes.push(mesh);
    }
    return mesh;
  }

  // Helper to add textured tiled floor
  function addFloor(x: number, y: number, z: number, w: number, d: number, tileScale = 4): THREE.Mesh {
    const fMat = cobbleMat.clone();
    const map = textures.cobble.clone();
    map.needsUpdate = true;
    map.repeat.set(Math.max(1, w / tileScale), Math.max(1, d / tileScale));
    fMat.map = map;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.8, d), fMat);
    mesh.position.set(x, y - 0.4, z);
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }

  // Helper: Gothic Flaming Brazier (3-part composite prop)
  let activePointLights = 0;
  function addBrazier(x: number, y: number, z: number, withLight = false): void {
    const ped = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), ironMat);
    ped.position.set(x, y + 0.45, z);
    const bowl = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.36, 1.25), ironMat);
    bowl.position.set(x, y + 1.05, z);
    const fire = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), flameMat);
    fire.position.set(x, y + 1.5, z);
    group.add(ped, bowl, fire);
    flameMeshes.push(fire);

    if (withLight && activePointLights < 5) {
      const pl = new THREE.PointLight(0xff7b29, 3.2, 20, 1.6);
      pl.position.set(x, y + 2.1, z);
      group.add(pl);
      flameLights.push(pl);
      activePointLights++;
    }
  }

  // Helper: Hanging Crimson Banner
  function addBanner(x: number, y: number, z: number, rotY = 0, w = 1.8, h = 4.6): void {
    const rod = new THREE.Mesh(new THREE.BoxGeometry(w + 0.35, 0.14, 0.14), ironMat);
    rod.position.set(x, y + h / 2, z);
    rod.rotation.y = rotY;
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(w, h), bannerMat);
    cloth.position.set(x, y, z);
    cloth.rotation.y = rotY;
    group.add(rod, cloth);
  }

  // Helper: Gothic Gargoyle / Prophet Statue (composite 6-part sculpture)
  function addStatue(x: number, y: number, z: number, rotY: number, withCyanOrb: boolean): void {
    const st = new THREE.Group();
    st.position.set(x, y, z);
    st.rotation.y = rotY;
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.2, 2.4), darkStoneMat);
    plinth.position.y = 1.1;
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.6, 1.1), darkStoneMat);
    body.position.y = 3.5;
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 1.05), darkStoneMat);
    hood.position.y = 5.2;
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.8, 0.25), darkStoneMat);
    wingL.position.set(-1.1, 4.1, 0.45);
    wingL.rotation.z = -0.3;
    const wingR = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.8, 0.25), darkStoneMat);
    wingR.position.set(1.1, 4.1, 0.45);
    wingR.rotation.z = 0.3;
    st.add(plinth, body, hood, wingL, wingR);

    if (withCyanOrb) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.07, 6, 16), goldMat);
      ring.position.set(0, 3.9, -0.88);
      const orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.32, 0),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
      );
      orb.position.set(0, 3.9, -0.88);
      st.add(ring, orb);
      arcaneRings.push(ring);
    }
    group.add(st);
    colliders.push({ minX: x - 1.2, maxX: x + 1.2, minZ: z - 1.2, maxZ: z + 1.2 });
  }

  // Helper: Treasure Chest
  function addChest(id: string, label: string, x: number, y: number, z: number, legendary = false): void {
    const chestGroup = new THREE.Group();
    chestGroup.position.set(x, y, z);
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.72, 0.9), ironMat);
    base.position.y = 0.36;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.28, 0.96), legendary ? goldMat : darkStoneMat);
    lid.position.y = 0.84;
    const glow = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.22, 0.98),
      new THREE.MeshBasicMaterial({ color: legendary ? 0x22d3ee : 0xf59e0b }),
    );
    glow.position.y = 0.68;
    chestGroup.add(base, lid, glow);
    group.add(chestGroup);
    interactables.push({
      id,
      kind: 'chest',
      label,
      x,
      z,
      radius: 2.6,
      mesh: chestGroup,
    });
  }

  // =========================================================================
  // 0. MONUMENTAL SKYBOX BACKDROP (BLOOD MOON + ARCANE TOWER + FLOATING RUINS)
  // =========================================================================
  // Blood Moon (huge crimson disc towering cleanly above the castle spires)
  const moonMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(52, 52),
    new THREE.MeshBasicMaterial({
      map: textures.bloodMoon,
      transparent: true,
      fog: false,
      depthWrite: false,
    }),
  );
  moonMesh.position.set(-8, 66, -114);
  group.add(moonMesh);

  // Crimson moon atmospheric halo
  const moonHalo = new THREE.Mesh(
    new THREE.CircleGeometry(38, 24),
    new THREE.MeshBasicMaterial({
      color: 0xe11d48,
      transparent: true,
      opacity: 0.22,
      fog: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  moonHalo.position.set(-8, 66, -116);
  group.add(moonHalo);

  // Monumental Arcane Silicon Spire in the skyline (matching screenshots 1 & 2!)
  const spireX = 32;
  const spireZ = -102;
  const spireMat = new THREE.MeshStandardMaterial({
    color: 0x1b1429,
    roughness: 0.72,
    metalness: 0.35,
    fog: false,
  });
  const spireBase = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 12.0, 62, 8), spireMat);
  spireBase.position.set(spireX, 34, spireZ);
  const spireCrown = new THREE.Mesh(new THREE.ConeGeometry(7.8, 26, 8), spireMat);
  spireCrown.position.set(spireX, 76, spireZ);
  const spireBeam = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 2.2, 130, 8), cyanBeamMat);
  spireBeam.position.set(spireX, 66, spireZ);
  // Two giant rotating cyan orbital rings around the Arcane Tower (fog:false so crisp in skyline)
  const skyRingMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.9,
    fog: false,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(20, 0.95, 8, 32), skyRingMat);
  ring1.position.set(spireX, 60, spireZ);
  ring1.rotation.x = Math.PI / 2 - 0.18;
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(13.5, 0.65, 8, 26), skyRingMat);
  ring2.position.set(spireX, 50, spireZ);
  ring2.rotation.x = Math.PI / 2 + 0.15;
  group.add(spireBase, spireCrown, spireBeam, ring1, ring2);
  arcaneRings.push(ring1, ring2);

  // Floating corrupted gothic rock island in the twilight sky (left skyline)
  const floatIsland = new THREE.Group();
  floatIsland.position.set(-44, 52, -88);
  const fiRock = new THREE.Mesh(new THREE.ConeGeometry(8.5, 14, 7), spireMat);
  fiRock.rotation.x = Math.PI;
  const fiTower = new THREE.Mesh(new THREE.BoxGeometry(5.2, 12, 5.2), spireMat);
  fiTower.position.y = 10;
  const fiSpire = new THREE.Mesh(new THREE.ConeGeometry(3.8, 9, 6), spireMat);
  fiSpire.position.y = 20;
  const fiCore = new THREE.Mesh(new THREE.OctahedronGeometry(2.6, 0), skyRingMat);
  fiCore.position.y = -7.5;
  floatIsland.add(fiRock, fiTower, fiSpire, fiCore);
  group.add(floatIsland);

  // Abyssal cliff silhouettes & distant arched aqueducts so outdoor scene never floats in an empty box
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    const cliff = new THREE.Mesh(
      new THREE.CylinderGeometry(8 + Math.abs(i) * 2, 16, 42, 6),
      darkStoneMat,
    );
    cliff.position.set(i * 26, -24, 30 - Math.abs(i) * 14);
    group.add(cliff);
  }

  // =========================================================================
  // 1. EXTERIOR DO CASTELO & MIRANTE (SPAWN ZONE: z = +38..+54, x = -12..+12)
  // =========================================================================
  addFloor(0, 0, 46, 24, 16, 4);
  // Stone cliff foundation under terrace
  addBlock(0, -10.5, 46, 25, 20, 17, darkStoneMat, false, false);

  // Gothic stone balustrades around terrace perimeter (open on North to Bridge)
  addBlock(0, 0.9, 53.6, 24, 1.8, 0.9, stoneMat, true);
  addBlock(-11.6, 0.9, 46, 0.9, 1.8, 16, stoneMat, true);
  addBlock(11.6, 0.9, 46, 0.9, 1.8, 16, stoneMat, true);
  addBlock(-8.5, 0.9, 38.4, 7.2, 1.8, 0.9, stoneMat, true);
  addBlock(8.5, 0.9, 38.4, 7.2, 1.8, 0.9, stoneMat, true);

  // Cloaked Silicon Prophet Statue overlooking the lookout (matching screenshot 2!)
  addStatue(-9.4, 0, 40.8, Math.PI * 0.25, true);
  addBrazier(-5.6, 0, 39.2, true);
  addBrazier(5.6, 0, 39.2, false);
  addBrazier(-9.6, 0, 50.5, false);
  addBrazier(9.6, 0, 50.5, false);

  // Wooden barrels cluster near left balustrade
  const barrelMat = new THREE.MeshStandardMaterial({ color: 0x4a2f22, roughness: 0.88, metalness: 0.08 });
  [
    [-9.8, 0.65, 47.4],
    [-8.6, 0.65, 48.2],
  ].forEach(([bx, by, bz]) => {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.55, 1.3, 8), barrelMat);
    b.position.set(bx, by, bz);
    group.add(b);
  });

  // =========================================================================
  // 2. PONTE DE ACESSO (z = +16..+38, width = 10m)
  // =========================================================================
  addFloor(0, 0, 27, 10, 22, 4);
  // Bridge stone arches underneath
  addBlock(0, -8, 27, 10.4, 15, 22, darkStoneMat, false, false);
  // Low parapets + tall gothic lamp pillars along bridge
  addBlock(-5.2, 0.85, 27, 0.8, 1.7, 22, stoneMat, true);
  addBlock(5.2, 0.85, 27, 0.8, 1.7, 22, stoneMat, true);
  [33, 27, 21].forEach((bz) => {
    addBlock(-5.2, 2.2, bz, 1.3, 4.4, 1.3, darkStoneMat, false);
    addBlock(5.2, 2.2, bz, 1.3, 4.4, 1.3, darkStoneMat, false);
    addBanner(-4.5, 2.8, bz, Math.PI / 2, 1.2, 2.8);
    addBanner(4.5, 2.8, bz, -Math.PI / 2, 1.2, 2.8);
  });

  // Monumental Gatehouse Arch at entrance to Courtyard (z = 16, wide 8.5m opening + gothic spires)
  addBlock(-9.2, 5.0, 16, 9, 10, 2.6, stoneMat, true);
  addBlock(9.2, 5.0, 16, 9, 10, 2.6, stoneMat, true);
  addBlock(0, 8.8, 16, 10, 2.4, 2.8, stoneMat, false);
  // Gothic flanking gatehouse pinnacles framing the Blood Moon & Arcane Tower
  const gateSpireL = new THREE.Mesh(new THREE.ConeGeometry(2.4, 7.5, 4), darkStoneMat);
  gateSpireL.position.set(-10.5, 13.7, 16);
  gateSpireL.rotation.y = Math.PI / 4;
  const gateSpireR = new THREE.Mesh(new THREE.ConeGeometry(2.4, 7.5, 4), darkStoneMat);
  gateSpireR.position.set(10.5, 13.7, 16);
  gateSpireR.rotation.y = Math.PI / 4;
  group.add(gateSpireL, gateSpireR);
  addBanner(-5.8, 4.8, 17.45, 0, 1.8, 4.4);
  addBanner(5.8, 4.8, 17.45, 0, 1.8, 4.4);

  // =========================================================================
  // 3. PÁTIO CARMESIM (z = -12..+16, x = -22..+22)
  // =========================================================================
  addFloor(0, 0, 2, 44, 28, 4);
  addBlock(0, -10.5, 2, 45, 20, 29, darkStoneMat, false, false);

  // South Walls flanking gatehouse
  addBlock(-17.8, 5.5, 16, 9.5, 11, 2.2, stoneMat, true);
  addBlock(17.8, 5.5, 16, 9.5, 11, 2.2, stoneMat, true);

  // East Courtyard Curtain Wall + Twin Turrets
  addBlock(22, 6, 2, 2.2, 12, 30, stoneMat, true);
  addBlock(22, 11, 15, 5.5, 22, 5.5, darkStoneMat, false);
  addBlock(22, 11, -11, 5.5, 22, 5.5, darkStoneMat, false);

  // West Courtyard Wall with Wide 8m Archway into Library Corridor (z = -4..+4 open!)
  addBlock(-22, 6, 10.5, 2.2, 12, 12, stoneMat, true);
  addBlock(-22, 6, -7.5, 2.2, 12, 10, stoneMat, true);
  addBlock(-22, 10.2, 1, 2.6, 3.8, 9, stoneMat, false);

  // North Wall with Grand 9m Portal into Throne Hall (x = -4.5..+4.5 open!)
  addBlock(-13.5, 6.5, -12, 18, 13, 2.4, stoneMat, true);
  addBlock(13.5, 6.5, -12, 18, 13, 2.4, stoneMat, true);
  addBlock(0, 11.2, -12, 10, 4, 2.8, stoneMat, false);
  addBanner(-6.2, 5.8, -10.6, 0, 2.0, 4.8);
  addBanner(6.2, 5.8, -10.6, 0, 2.0, 4.8);

  // Central Glowing Cyan Silicon Obelisk in Courtyard
  const obBase = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.2, 3.4), darkStoneMat);
  obBase.position.set(0, 0.6, 2);
  const obPillar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 5.6, 1.4), siliconMat);
  obPillar.position.set(0, 3.8, 2);
  const obRing = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.1, 6, 20), cyanBeamMat);
  obRing.position.set(0, 4.8, 2);
  obRing.rotation.x = Math.PI / 2;
  group.add(obBase, obPillar, obRing);
  arcaneRings.push(obRing);
  colliders.push({ minX: -1.7, maxX: 1.7, minZ: 0.3, maxZ: 3.7 });

  const obLight = new THREE.PointLight(0x22d3ee, 3.4, 22, 1.5);
  obLight.position.set(0, 5.2, 2);
  group.add(obLight);
  activePointLights++;

  // Courtyard Braziers & Pillars
  [
    [-12, 10],
    [12, 10],
    [-12, -6],
    [12, -6],
  ].forEach(([px, pz]) => {
    addBlock(px, 4.5, pz, 1.8, 9, 1.8, darkStoneMat, true);
    addBanner(px, 5.0, pz + 0.96, 0, 1.2, 3.2);
  });
  addBrazier(-6.5, 0, -9.2, true);
  addBrazier(6.5, 0, -9.2, false);

  // Courtyard Chest (East alcove)
  addChest('chest_courtyard', 'Abrir Baú do Pátio', 17.5, 0, 3.5, false);

  // =========================================================================
  // 4. CORREDORES & BIBLIOTECA ARCANA (x = -44..-22, z = -10..+12)
  // =========================================================================
  addFloor(-33, 0, 1, 22, 22, 4);
  // Library Perimeter Walls
  addBlock(-33, 5.5, 12, 22, 11, 2, stoneMat, true);
  addBlock(-33, 5.5, -10, 22, 11, 2, stoneMat, true);
  // Ceiling beams
  addBlock(-33, 10.6, 1, 22, 1.0, 22, darkStoneMat, false, false);

  // Rows of Glowing Cyan Arcane Bookshelves (flush along north/south walls + center aisles)
  [-39, -33, -27].forEach((bx) => {
    addBlock(bx, 3.4, -8.2, 4.4, 6.8, 1.4, bookshelfMat, true);
    addBlock(bx, 3.4, 10.2, 4.4, 6.8, 1.4, bookshelfMat, true);
  });
  // Library reading desk + Ancient Silicon Terminal #09
  addBlock(-31, 0.7, 5.5, 3.6, 1.4, 1.8, ironMat, true);
  const termMesh = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.9, 0.9), siliconMat);
  termMesh.position.set(-31, 2.0, 5.5);
  group.add(termMesh);
  interactables.push({
    id: 'terminal_library',
    kind: 'terminal',
    label: 'Ler Terminal Ancestral #09',
    x: -31,
    z: 4.0,
    radius: 2.8,
    mesh: termMesh,
  });

  const libLight = new THREE.PointLight(0x06b6d4, 2.8, 20, 1.6);
  libLight.position.set(-34, 4.8, 1);
  group.add(libLight);
  activePointLights++;

  // Secret Rune Lever at West end of Library
  const leverMesh = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.4, 1.1), siliconMat);
  leverMesh.position.set(-42.5, 1.2, -3.5);
  group.add(leverMesh);
  interactables.push({
    id: 'secret_lever',
    kind: 'secret_lever',
    label: 'Ativar Monólito Secreto (Chave)',
    x: -41.2,
    z: -3.5,
    radius: 2.8,
    mesh: leverMesh,
  });

  // West Library Wall with Sliding Secret Door (z = -2..+4)
  addBlock(-44, 5.5, -6.5, 1.8, 11, 7.5, stoneMat, true);
  addBlock(-44, 5.5, 8.2, 1.8, 11, 8.2, stoneMat, true);
  const secretWallColliderIndex = colliders.length;
  const secretWallMesh = addBlock(-44, 4.5, 1.0, 1.6, 9, 6.4, siliconMat, true);

  // =========================================================================
  // 5. SALA SECRETA DO COFRE SILÍCICO (x = -56..-44, z = -6..+8)
  // =========================================================================
  addFloor(-50, 0, 1, 13, 14, 3);
  addBlock(-56.5, 5.5, 1, 1.8, 11, 15, stoneMat, true);
  addBlock(-50, 5.5, -6.5, 13, 11, 1.8, stoneMat, true);
  addBlock(-50, 5.5, 8.5, 13, 11, 1.8, stoneMat, true);
  addBlock(-50, 10.6, 1, 13, 1.0, 15, darkStoneMat, false, false);
  // Legendary Vault Chest (Aether Greatsword + Silicon Dragon Sigil!)
  addChest('chest_secret', 'Abrir Cofre Lendário Silícico', -52.5, 0, 1.0, true);
  addBrazier(-53.5, 0, -3.5, false);
  addBrazier(-53.5, 0, 5.5, false);

  // =========================================================================
  // 6. SALÃO DO TRONO — BOSS ARENA (z = -54..-12, x = -18..+18)
  // =========================================================================
  addFloor(0, 0, -33, 36, 42, 4);
  addBlock(0, -10.5, -33, 37, 20, 43, darkStoneMat, false, false);

  // Royal Crimson Carpet running north from doorway up to the Throne
  const carpetMain = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 26), carpetMat);
  carpetMain.rotation.x = -Math.PI / 2;
  carpetMain.position.set(0, 0.03, -25);
  carpetMain.receiveShadow = true;
  group.add(carpetMain);

  // Raised Throne Dais & Stone Steps (z = -39..-52)
  addBlock(0, 0.25, -39.5, 14, 0.5, 2.2, stoneMat, false);
  addBlock(0, 0.55, -41.5, 14, 1.1, 2.2, stoneMat, false);
  addBlock(0, 0.85, -43.5, 14, 1.7, 2.2, stoneMat, false);
  addBlock(0, 1.1, -48.2, 18, 2.2, 7.6, stoneMat, false);

  const carpetDais = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 7.2), carpetMat);
  carpetDais.rotation.x = -Math.PI / 2;
  carpetDais.position.set(0, 2.23, -47.8);
  group.add(carpetDais);

  // Obsidian Iron Throne
  const throneGroup = new THREE.Group();
  throneGroup.position.set(0, 2.2, -50.2);
  const tSeat = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.1, 2.4), ironMat);
  tSeat.position.y = 0.55;
  const tBack = new THREE.Mesh(new THREE.BoxGeometry(3.4, 5.4, 0.7), ironMat);
  tBack.position.set(0, 3.1, -0.95);
  const tSpireL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 6.4, 0.55), ironMat);
  tSpireL.position.set(-1.5, 3.5, -0.95);
  const tSpireR = new THREE.Mesh(new THREE.BoxGeometry(0.45, 6.4, 0.55), ironMat);
  tSpireR.position.set(1.5, 3.5, -0.95);
  const tCushion = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.28, 1.8), carpetMat);
  tCushion.position.y = 1.15;
  throneGroup.add(tSeat, tBack, tSpireL, tSpireR, tCushion);
  group.add(throneGroup);
  colliders.push({ minX: -2, maxX: 2, minZ: -51.8, maxZ: -48.6 });

  // Monumental Cathedral Walls + Stained Glass Crimson Cross Window (screenshot 3!)
  addBlock(-18, 8.5, -33, 2.2, 17, 42, stoneMat, true);
  addBlock(18, 8.5, -33, 2.2, 17, 42, stoneMat, true);
  addBlock(0, 8.5, -54, 38, 17, 2.2, stoneMat, true);

  // Giant Glowing Crimson Cross Stained-Glass Window behind the Throne!
  const stainedWindow = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 13.5), stainedGlassMat);
  stainedWindow.position.set(0, 9.6, -52.8);
  group.add(stainedWindow);

  // Flanking Violet Stained Glass side windows
  [-11, 11].forEach((wx) => {
    const sw = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 9.5), stainedGlassMat);
    sw.position.set(wx, 9.0, -52.8);
    group.add(sw);
  });

  // Towering Gothic Gargoyles flanking the Throne Hall (matching screenshot 3!)
  addStatue(-11.5, 0, -24, Math.PI * 0.4, false);
  addStatue(11.5, 0, -24, -Math.PI * 0.4, false);
  addStatue(-9.5, 0, -42, Math.PI * 0.25, false);
  addStatue(9.5, 0, -42, -Math.PI * 0.25, false);

  // Throne Hall Banners & Braziers
  [-20, -32, -44].forEach((tz) => {
    addBanner(-16.8, 7.8, tz, Math.PI / 2, 2.2, 5.4);
    addBanner(16.8, 7.8, tz, -Math.PI / 2, 2.2, 5.4);
  });
  addBrazier(-7.5, 0, -18, false);
  addBrazier(7.5, 0, -18, true);
  addBrazier(-7.5, 0, -35, false);
  addBrazier(7.5, 0, -35, false);

  // Hanging Gothic Candle Chandelier over the Nave
  const chand = new THREE.Group();
  chand.position.set(0, 12.2, -30);
  const cRing = new THREE.Mesh(new THREE.TorusGeometry(3.8, 0.16, 6, 16), ironMat);
  cRing.rotation.x = Math.PI / 2;
  const cChain = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 6, 6), ironMat);
  cChain.position.y = 3;
  chand.add(cRing, cChain);
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const candle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.6, 0.18), flameMat);
    candle.position.set(Math.cos(ang) * 3.8, 0.35, Math.sin(ang) * 3.8);
    chand.add(candle);
    flameMeshes.push(candle);
  }
  group.add(chand);

  const throneLight = new THREE.PointLight(0xff3366, 3.6, 32, 1.4);
  throneLight.position.set(0, 8.5, -45);
  group.add(throneLight);
  activePointLights++;

  // =========================================================================
  // 7. ATMOSPHERIC NANO-SILICON FLOATING MOTES (Particle Field)
  // =========================================================================
  const moteCount = isSoftwareGl ? 140 : 280;
  const motePos = new Float32Array(moteCount * 3);
  const moteColors = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * 90;
    motePos[i * 3 + 1] = 0.8 + Math.random() * 14;
    motePos[i * 3 + 2] = -52 + Math.random() * 106;
    const isCyan = i % 3 !== 0;
    moteColors[i * 3] = isCyan ? 0.15 : 0.95;
    moteColors[i * 3 + 1] = isCyan ? 0.85 : 0.22;
    moteColors[i * 3 + 2] = isCyan ? 0.98 : 0.42;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  moteGeo.setAttribute('color', new THREE.BufferAttribute(moteColors, 3));
  const moteMat = new THREE.PointsMaterial({
    size: 0.22,
    vertexColors: true,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const floatingMotes = new THREE.Points(moteGeo, moteMat);
  group.add(floatingMotes);

  // =========================================================================
  // ELEVATION & ZONE QUERIES
  // =========================================================================
  function getGroundHeight(x: number, z: number): number {
    // Raised Throne Room Dais & Steps
    if (x > -9.5 && x < 9.5 && z < -38.4 && z > -53) {
      if (z < -44.4) return 2.2;
      if (z < -42.4) return 1.7;
      if (z < -40.4) return 1.1;
      return 0.5;
    }
    return 0;
  }

  function getZoneAt(x: number, z: number): CastleZone {
    if (x < -44) return 'secret';
    if (x < -21.5) return 'library';
    if (z < -12) return 'throne';
    if (z < 16) return 'courtyard';
    if (z < 38) return 'bridge';
    return 'exterior';
  }

  function getZoneLabel(zone: CastleZone): string {
    switch (zone) {
      case 'exterior':
        return 'Mirante do Castelo Carmesim';
      case 'bridge':
        return 'Ponte de Acesso';
      case 'courtyard':
        return 'Pátio Carmesim';
      case 'library':
        return 'Biblioteca Arcana';
      case 'secret':
        return 'Cofre Silícico Secreto';
      case 'throne':
        return 'Salão do Trono';
    }
  }

  let secretWallOpen = false;
  function openSecretWall(): void {
    if (secretWallOpen) return;
    secretWallOpen = true;
    // Move collider far away so doorway is completely clear
    colliders[secretWallColliderIndex] = { minX: -999, maxX: -998, minZ: -999, maxZ: -998 };
  }

  function update(time: number, dt: number): void {
    // Rotate glowing cyan Arcane Tower & Obelisk rings
    for (let i = 0; i < arcaneRings.length; i++) {
      arcaneRings[i].rotation.z += dt * (i % 2 === 0 ? 0.45 : -0.62);
    }

    // Subtle brazier flame flicker
    for (let i = 0; i < flameMeshes.length; i++) {
      const f = flameMeshes[i];
      const pulse = 0.85 + Math.sin(time * 9.5 + i * 1.7) * 0.18;
      f.scale.set(1, pulse * 1.25, 1);
      f.rotation.y += dt * 2.2;
    }

    for (let i = 0; i < flameLights.length; i++) {
      flameLights[i].intensity = 3.0 + Math.sin(time * 11 + i * 2.1) * 0.45;
    }

    // Smoothly slide secret wall down into floor when unlocked
    if (secretWallOpen && secretWallMesh.position.y > -5.2) {
      secretWallMesh.position.y = Math.max(-5.2, secretWallMesh.position.y - dt * 4.5);
    }

    // Drift nano-silicon particles gently upward
    floatingMotes.position.y = Math.sin(time * 0.6) * 0.45;
  }

  return {
    group,
    colliders,
    interactables,
    environmentMeshes,
    secretWallMesh,
    secretWallColliderIndex,
    arcaneRings,
    flameLights,
    flameMeshes,
    floatingMotes,
    getGroundHeight,
    getZoneAt,
    getZoneLabel,
    openSecretWall,
    update,
  };
}
