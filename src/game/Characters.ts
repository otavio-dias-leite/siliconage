import * as THREE from 'three';
import type { EnemyArchetype } from './types';

export interface HeroRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  cloakUpper: THREE.Group;
  cloakLower: THREE.Group;
  swordGroup: THREE.Group;
  slashArc: THREE.Mesh;
  shieldDome: THREE.Mesh;
  overdriveRing: THREE.Mesh;
  dragonGroup: THREE.Group;
  dragonLeftWing: THREE.Group;
  dragonRightWing: THREE.Group;
  dragonHead: THREE.Group;
  setWeaponVisual: (weaponId: string) => void;
}

export interface EnemyRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  weaponGroup: THREE.Group;
  telegraphRing: THREE.Mesh;
  coreMesh: THREE.Mesh;
  hitFlashMaterials: THREE.MeshStandardMaterial[];
  wings?: [THREE.Group, THREE.Group];
}

function makeContactShadow(shadowTex: THREE.CanvasTexture, radius: number): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(radius, 18), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.02;
  return mesh;
}

export function buildHeroModel(shadowTex: THREE.CanvasTexture): HeroRig {
  const root = new THREE.Group();
  root.add(makeContactShadow(shadowTex, 0.85));

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const obsidianArmor = new THREE.MeshStandardMaterial({
    color: 0x1c1826,
    roughness: 0.34,
    metalness: 0.78,
  });
  const darkTrim = new THREE.MeshStandardMaterial({
    color: 0x352c44,
    roughness: 0.28,
    metalness: 0.85,
  });
  const crimsonCloth = new THREE.MeshStandardMaterial({
    color: 0x9e192d,
    roughness: 0.86,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xd9b29a,
    roughness: 0.72,
    metalness: 0.04,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x120e17,
    roughness: 0.82,
    metalness: 0.1,
  });
  const cyanGlow = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.6,
    roughness: 0.2,
    metalness: 0.5,
  });
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    emissive: 0x1e293b,
    emissiveIntensity: 0.25,
    roughness: 0.18,
    metalness: 0.94,
  });

  // Legs (articulated at hip y = 0.78)
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.19, 0.78, 0);
  const legGeo = new THREE.BoxGeometry(0.24, 0.72, 0.26);
  const bootGeo = new THREE.BoxGeometry(0.27, 0.24, 0.34);
  const lLegMesh = new THREE.Mesh(legGeo, obsidianArmor);
  lLegMesh.position.y = -0.36;
  lLegMesh.castShadow = true;
  const lBoot = new THREE.Mesh(bootGeo, darkTrim);
  lBoot.position.set(0, -0.66, -0.04);
  leftLeg.add(lLegMesh, lBoot);
  bodyPivot.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.19, 0.78, 0);
  const rLegMesh = new THREE.Mesh(legGeo, obsidianArmor);
  rLegMesh.position.y = -0.36;
  rLegMesh.castShadow = true;
  const rBoot = new THREE.Mesh(bootGeo, darkTrim);
  rBoot.position.set(0, -0.66, -0.04);
  rightLeg.add(rLegMesh, rBoot);
  bodyPivot.add(rightLeg);

  // Torso (primary silhouette)
  const torso = new THREE.Group();
  torso.position.y = 0.82;
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.72, 0.38), obsidianArmor);
  chest.position.y = 0.38;
  chest.castShadow = true;
  torso.add(chest);

  // Chestplate trim + cyan silicon conduit core
  const breastplate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.42, 0.44), darkTrim);
  breastplate.position.set(0, 0.45, 0);
  torso.add(breastplate);

  const coreStrip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.32, 0.46), cyanGlow);
  coreStrip.position.set(0, 0.44, 0);
  torso.add(coreStrip);

  // Belt & crimson waist tassets
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.42), darkTrim);
  belt.position.y = 0.06;
  torso.add(belt);

  // Layered Gothic Shoulder Pauldrons
  const pauldronGeo = new THREE.BoxGeometry(0.32, 0.24, 0.44);
  const lPauldron = new THREE.Mesh(pauldronGeo, darkTrim);
  lPauldron.position.set(-0.44, 0.66, 0);
  lPauldron.rotation.z = 0.18;
  const rPauldron = new THREE.Mesh(pauldronGeo, darkTrim);
  rPauldron.position.set(0.44, 0.66, 0);
  rPauldron.rotation.z = -0.18;
  torso.add(lPauldron, rPauldron);

  // Crimson Hood Collar
  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.46), crimsonCloth);
  collar.position.set(0, 0.74, 0.03);
  torso.add(collar);

  // Multi-segment Flowing Crimson Cloak (tapered at shoulders, billowing tattered hem!)
  const cloakUpper = new THREE.Group();
  cloakUpper.position.set(0, 0.72, 0.19);
  const cloakTopMesh = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.72, 0.06), crimsonCloth);
  cloakTopMesh.position.set(0, -0.36, 0.04);
  cloakTopMesh.castShadow = true;
  // Black gothic cross sigil on cloak back
  const sigilV = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.42, 0.08), hairMat);
  sigilV.position.set(0, -0.34, 0.05);
  const sigilH = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.08), hairMat);
  sigilH.position.set(0, -0.24, 0.05);
  cloakUpper.add(cloakTopMesh, sigilV, sigilH);

  const cloakLower = new THREE.Group();
  cloakLower.position.set(0, -0.7, 0.04);
  const cloakBotMesh = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.58, 0.05), crimsonCloth);
  cloakBotMesh.position.set(0, -0.27, 0.05);
  cloakBotMesh.castShadow = true;
  // Tattered pixel hem tabs
  const tat1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.05), crimsonCloth);
  tat1.position.set(-0.31, -0.62, 0.06);
  const tat2 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.05), crimsonCloth);
  tat2.position.set(0.0, -0.64, 0.06);
  const tat3 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, 0.05), crimsonCloth);
  tat3.position.set(0.31, -0.59, 0.06);
  cloakLower.add(cloakBotMesh, tat1, tat2, tat3);
  cloakUpper.add(cloakLower);
  torso.add(cloakUpper);

  // Head + Dark Spiky Pixel Hair (matching reference character)
  const head = new THREE.Group();
  head.position.set(0, 0.84, 0);
  const face = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), skinMat);
  face.position.y = 0.21;
  face.castShadow = true;
  head.add(face);

  // Dark hair crown + spiky tufts
  const hairCap = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.24, 0.48), hairMat);
  hairCap.position.set(0, 0.36, 0.01);
  const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.14), hairMat);
  hairBack.position.set(0, 0.22, 0.2);
  const spike1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.14), hairMat);
  spike1.position.set(-0.16, 0.48, -0.06);
  spike1.rotation.z = 0.3;
  const spike2 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.16), hairMat);
  spike2.position.set(0.04, 0.52, -0.02);
  spike2.rotation.z = -0.15;
  const spike3 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.14), hairMat);
  spike3.position.set(0.2, 0.46, 0.06);
  spike3.rotation.z = -0.35;
  const bangs = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.12, 0.08), hairMat);
  bangs.position.set(0, 0.31, -0.22);
  head.add(hairCap, hairBack, spike1, spike2, spike3, bangs);
  torso.add(head);

  // Arms
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.44, 0.62, 0);
  const armMeshL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.62, 0.22), obsidianArmor);
  armMeshL.position.y = -0.28;
  const gauntL = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.24, 0.25), darkTrim);
  gauntL.position.y = -0.48;
  const nanoBandL = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.06, 0.27), cyanGlow);
  nanoBandL.position.y = -0.42;
  leftArm.add(armMeshL, gauntL, nanoBandL);
  torso.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.44, 0.62, 0);
  const armMeshR = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.62, 0.22), obsidianArmor);
  armMeshR.position.y = -0.28;
  const gauntR = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.24, 0.25), darkTrim);
  gauntR.position.y = -0.48;
  const nanoBandR = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.06, 0.27), cyanGlow);
  nanoBandR.position.y = -0.42;
  rightArm.add(armMeshR, gauntR, nanoBandR);

  // Pixel-Art Serrated Greatsword angled outward-downward at right side (signature silhouette!)
  const swordGroup = new THREE.Group();
  swordGroup.position.set(0.08, -0.54, -0.04);
  swordGroup.rotation.set(-Math.PI * 0.64, 0.14, -0.44);

  const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.08), darkTrim);
  hilt.position.y = -0.14;
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.14), darkTrim);
  guard.position.y = 0.04;
  const bladeCore = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.62, 0.045), bladeMat);
  bladeCore.position.y = 0.88;
  bladeCore.castShadow = true;
  const bladeFuller = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.28, 0.062), cyanGlow);
  bladeFuller.position.y = 0.78;
  const bladeTip = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.24, 0.04), bladeMat);
  bladeTip.position.y = 1.76;
  swordGroup.add(hilt, guard, bladeCore, bladeFuller, bladeTip);
  rightArm.add(swordGroup);
  torso.add(rightArm);
  bodyPivot.add(torso);

  // Dynamic Melee Slash Arc (hidden until attack active frames)
  const slashGeo = new THREE.RingGeometry(1.05, 2.35, 18, 1, -Math.PI * 0.65, Math.PI * 1.3);
  const slashMat = new THREE.MeshBasicMaterial({
    color: 0xff2a55,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const slashArc = new THREE.Mesh(slashGeo, slashMat);
  slashArc.rotation.x = -Math.PI / 2;
  slashArc.position.y = 1.15;
  root.add(slashArc);

  // Silicon Energy Shield Dome (Escudo ability)
  const shieldMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 0.9,
    transparent: true,
    opacity: 0.28,
    wireframe: true,
    depthWrite: false,
  });
  const shieldDome = new THREE.Mesh(new THREE.IcosahedronGeometry(1.45, 1), shieldMat);
  shieldDome.position.y = 1.15;
  shieldDome.visible = false;
  root.add(shieldDome);

  // Overdrive Ground Ring (Sobrecarga ability)
  const odMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const overdriveRing = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.25, 24), odMat);
  overdriveRing.rotation.x = -Math.PI / 2;
  overdriveRing.position.y = 0.06;
  overdriveRing.visible = false;
  root.add(overdriveRing);

  // Unlockable Obsidian Silicon Dragon Mount (inspired by screenshot 4!)
  const dragonGroup = new THREE.Group();
  dragonGroup.visible = false;
  const scaleDark = new THREE.MeshStandardMaterial({
    color: 0x241d29,
    roughness: 0.42,
    metalness: 0.58,
  });
  const emberGlow = new THREE.MeshStandardMaterial({
    color: 0xff5a1f,
    emissive: 0xea580c,
    emissiveIntensity: 1.5,
    roughness: 0.3,
  });
  const wingMembrane = new THREE.MeshStandardMaterial({
    color: 0x5c1826,
    roughness: 0.78,
    metalness: 0.1,
    side: THREE.DoubleSide,
  });

  const dTorso = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.92, 2.3), scaleDark);
  dTorso.position.set(0, 1.05, 0);
  dTorso.castShadow = true;
  const dTail1 = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.52, 1.45), scaleDark);
  dTail1.position.set(0, 0.85, 1.65);
  dTail1.rotation.x = -0.18;
  const dTail2 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.3, 1.2), scaleDark);
  dTail2.position.set(0, 0.58, 2.75);
  const dSpine = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.25, 2.2), emberGlow);
  dSpine.position.set(0, 1.56, 0.2);

  const dragonHead = new THREE.Group();
  dragonHead.position.set(0, 1.55, -1.25);
  const dNeck = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.72, 0.65), scaleDark);
  dNeck.position.set(0, 0.15, -0.15);
  dNeck.rotation.x = 0.35;
  const dSkull = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.52, 0.95), scaleDark);
  dSkull.position.set(0, 0.45, -0.58);
  const dEyeL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.16), emberGlow);
  dEyeL.position.set(-0.32, 0.52, -0.68);
  const dEyeR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.16), emberGlow);
  dEyeR.position.set(0.32, 0.52, -0.68);
  const dHornL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.55, 0.12), darkTrim);
  dHornL.position.set(-0.24, 0.82, -0.25);
  dHornL.rotation.x = -0.45;
  const dHornR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.55, 0.12), darkTrim);
  dHornR.position.set(0.24, 0.82, -0.25);
  dHornR.rotation.x = -0.45;
  dragonHead.add(dNeck, dSkull, dEyeL, dEyeR, dHornL, dHornR);

  // 4 Dragon legs
  const dLegGeo = new THREE.BoxGeometry(0.36, 1.0, 0.42);
  [
    [-0.58, 0.5, -0.75],
    [0.58, 0.5, -0.75],
    [-0.58, 0.5, 0.75],
    [0.58, 0.5, 0.75],
  ].forEach(([lx, ly, lz]) => {
    const leg = new THREE.Mesh(dLegGeo, scaleDark);
    leg.position.set(lx, ly, lz);
    dragonGroup.add(leg);
  });

  const dragonLeftWing = new THREE.Group();
  dragonLeftWing.position.set(-0.56, 1.4, -0.15);
  const lwBone = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 0.16), scaleDark);
  lwBone.position.set(-0.95, 0.3, 0);
  lwBone.rotation.z = -0.25;
  const lwMem = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.04, 1.25), wingMembrane);
  lwMem.position.set(-0.95, 0.25, 0.52);
  lwMem.rotation.z = -0.25;
  dragonLeftWing.add(lwBone, lwMem);

  const dragonRightWing = new THREE.Group();
  dragonRightWing.position.set(0.56, 1.4, -0.15);
  const rwBone = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 0.16), scaleDark);
  rwBone.position.set(0.95, 0.3, 0);
  rwBone.rotation.z = 0.25;
  const rwMem = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.04, 1.25), wingMembrane);
  rwMem.position.set(0.95, 0.25, 0.52);
  rwMem.rotation.z = 0.25;
  dragonRightWing.add(rwBone, rwMem);

  dragonGroup.add(dTorso, dTail1, dTail2, dSpine, dragonHead, dragonLeftWing, dragonRightWing);
  root.add(dragonGroup);

  function setWeaponVisual(weaponId: string): void {
    if (weaponId === 'aether_greatsword') {
      bladeMat.color.setHex(0xe0f2fe);
      bladeMat.emissive.setHex(0x06b6d4);
      bladeMat.emissiveIntensity = 0.9;
      bladeFuller.material = cyanGlow;
      slashMat.color.setHex(0x22d3ee);
    } else {
      bladeMat.color.setHex(0xcbd5e1);
      bladeMat.emissive.setHex(0x1e293b);
      bladeMat.emissiveIntensity = 0.25;
      slashMat.color.setHex(0xff2a55);
    }
  }

  return {
    root,
    bodyPivot,
    torso,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    cloakUpper,
    cloakLower,
    swordGroup,
    slashArc,
    shieldDome,
    overdriveRing,
    dragonGroup,
    dragonLeftWing,
    dragonRightWing,
    dragonHead,
    setWeaponVisual,
  };
}

export function buildNpcModel(
  shadowTex: THREE.CanvasTexture,
  variant: 'elaris' | 'corvus',
): THREE.Group {
  const root = new THREE.Group();
  root.add(makeContactShadow(shadowTex, 0.8));

  const robeColor = variant === 'elaris' ? 0x311b47 : 0x3b1f24;
  const robeMat = new THREE.MeshStandardMaterial({
    color: robeColor,
    roughness: 0.85,
    metalness: 0.08,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: variant === 'elaris' ? 0xd4a13c : 0x52525b,
    roughness: 0.35,
    metalness: 0.8,
  });
  const orbMat = new THREE.MeshStandardMaterial({
    color: variant === 'elaris' ? 0x22d3ee : 0xf97316,
    emissive: variant === 'elaris' ? 0x06b6d4 : 0xea580c,
    emissiveIntensity: 1.8,
    roughness: 0.2,
  });

  const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.92, 0.56), robeMat);
  skirt.position.y = 0.46;
  skirt.castShadow = true;
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.68, 0.44), robeMat);
  torso.position.y = 1.24;
  torso.castShadow = true;
  const hood = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.5), robeMat);
  hood.position.y = 1.82;
  const faceShadow = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.28, 0.06),
    new THREE.MeshStandardMaterial({ color: 0x0f0b17, roughness: 0.9 }),
  );
  faceShadow.position.set(0, 1.8, -0.23);

  // Glowing eyes inside hood
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.04), orbMat);
  eyeL.position.set(-0.08, 1.82, -0.26);
  const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.04), orbMat);
  eyeR.position.set(0.08, 1.82, -0.26);

  // Staff / Hammer
  const staff = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.2, 0.08), trimMat);
  staff.position.set(0.48, 1.1, -0.15);
  const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), orbMat);
  orb.position.set(0.48, 2.28, -0.15);

  // Floating subtle quest marker diamond above head
  const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), orbMat);
  marker.position.set(0, 2.58, 0);
  marker.name = 'npc_marker';

  root.add(skirt, torso, hood, faceShadow, eyeL, eyeR, staff, orb, marker);
  return root;
}

export function buildEnemyModel(
  shadowTex: THREE.CanvasTexture,
  archetype: EnemyArchetype,
): EnemyRig {
  const isBoss = archetype === 'boss_malakor';
  const scale = isBoss ? 1.82 : archetype === 'charger' ? 1.18 : 1.0;

  const root = new THREE.Group();
  root.add(makeContactShadow(shadowTex, 0.85 * scale));

  const bodyPivot = new THREE.Group();
  bodyPivot.scale.setScalar(scale);
  root.add(bodyPivot);

  const primaryColor =
    archetype === 'sentinel'
      ? 0x2a2433
      : archetype === 'technomancer'
        ? 0x1e253d
        : archetype === 'charger'
          ? 0x3b1824
          : 0x191224;

  const glowColor =
    archetype === 'technomancer'
      ? 0x22d3ee
      : archetype === 'boss_malakor'
        ? 0xff2a55
        : 0xef4444;

  const armorMat = new THREE.MeshStandardMaterial({
    color: primaryColor,
    roughness: 0.36,
    metalness: 0.78,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: isBoss ? 0xb91c2e : 0x4b425c,
    roughness: 0.3,
    metalness: 0.82,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: glowColor,
    emissive: glowColor,
    emissiveIntensity: 2.0,
    roughness: 0.2,
  });

  const hitFlashMaterials = [armorMat, trimMat];

  // Legs
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.2, 0.76, 0);
  const ll = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.76, 0.26), armorMat);
  ll.position.y = -0.38;
  ll.castShadow = true;
  leftLeg.add(ll);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.2, 0.76, 0);
  const rl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.76, 0.26), armorMat);
  rl.position.y = -0.38;
  rl.castShadow = true;
  rightLeg.add(rl);

  // Torso
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.78, 0.44), armorMat);
  chest.position.y = 1.18;
  chest.castShadow = true;

  const coreMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), eyeMat);
  coreMesh.position.set(0, 1.24, -0.24);

  // Helmet + Glowing Crimson/Cyan Eyes (like screenshot 3's armored iron sentinels!)
  const helm = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.48, 0.46), armorMat);
  helm.position.y = 1.82;
  const visorL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.06), eyeMat);
  visorL.position.set(-0.1, 1.84, -0.24);
  const visorR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.06), eyeMat);
  visorR.position.set(0.1, 1.84, -0.24);

  // Archetype silhouette crowns / horns / sentinel helmet crest / floating silicon ring
  if (archetype === 'technomancer') {
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.05, 6, 16), eyeMat);
    halo.position.set(0, 1.85, 0.25);
    bodyPivot.add(halo);
  } else if (archetype === 'charger' || isBoss) {
    const hornL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.44, 0.1), trimMat);
    hornL.position.set(-0.26, 2.15, 0);
    hornL.rotation.z = 0.35;
    const hornR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.44, 0.1), trimMat);
    hornR.position.set(0.26, 2.15, 0);
    hornR.rotation.z = -0.35;
    bodyPivot.add(hornL, hornR);
  } else {
    // Gothic iron helmet crest for Sentinels
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.24, 0.38), trimMat);
    crest.position.set(0, 2.12, 0.02);
    bodyPivot.add(crest);
  }

  // Arms + Gothic Shoulder Pauldrons
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.44, 1.48, 0);
  const lPaul = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 0.32), trimMat);
  lPaul.position.y = 0.04;
  lPaul.rotation.z = 0.18;
  const la = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.64, 0.21), armorMat);
  la.position.y = -0.28;
  leftArm.add(lPaul, la);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.44, 1.48, 0);
  const rPaul = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 0.32), trimMat);
  rPaul.position.y = 0.04;
  rPaul.rotation.z = -0.18;
  const ra = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.64, 0.21), armorMat);
  ra.position.y = -0.28;
  rightArm.add(rPaul, ra);

  // Weapon (upright gothic halberd / techno-staff / boss greatsword)
  const weaponGroup = new THREE.Group();
  weaponGroup.position.set(0.06, -0.5, -0.12);
  if (archetype === 'technomancer') {
    weaponGroup.rotation.set(-0.28, 0, -0.1);
    const rod = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.9, 0.08), trimMat);
    rod.position.y = 0.72;
    const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), eyeMat);
    tip.position.y = 1.72;
    weaponGroup.add(rod, tip);
  } else if (isBoss) {
    weaponGroup.rotation.set(-Math.PI * 0.42, 0, -0.18);
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.0, 0.11), trimMat);
    shaft.position.y = 0.8;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.65, 0.07), eyeMat);
    blade.position.y = 1.35;
    weaponGroup.add(shaft, blade);
  } else {
    weaponGroup.rotation.set(-0.22, 0, -0.12);
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.15, 0.08), trimMat);
    shaft.position.y = 0.82;
    const spearTip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.42, 0.05), trimMat);
    spearTip.position.y = 2.02;
    const halberdAxe = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.48, 0.05), trimMat);
    halberdAxe.position.set(0.16, 1.68, 0);
    weaponGroup.add(shaft, spearTip, halberdAxe);
  }
  rightArm.add(weaponGroup);

  let wings: [THREE.Group, THREE.Group] | undefined;
  if (isBoss) {
    const cyanWingMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.1,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    });
    const lw = new THREE.Group();
    lw.position.set(-0.42, 1.45, 0.26);
    const lwBlade1 = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.24, 0.08), trimMat);
    lwBlade1.position.set(-0.75, 0.45, 0.1);
    lwBlade1.rotation.z = -0.35;
    const lwGlow = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.75, 0.04), cyanWingMat);
    lwGlow.position.set(-0.85, 0.1, 0.15);
    lwGlow.rotation.z = -0.25;
    lw.add(lwBlade1, lwGlow);

    const rw = new THREE.Group();
    rw.position.set(0.42, 1.45, 0.26);
    const rwBlade1 = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.24, 0.08), trimMat);
    rwBlade1.position.set(0.75, 0.45, 0.1);
    rwBlade1.rotation.z = 0.35;
    const rwGlow = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.75, 0.04), cyanWingMat);
    rwGlow.position.set(0.85, 0.1, 0.15);
    rwGlow.rotation.z = 0.25;
    rw.add(rwBlade1, rwGlow);

    bodyPivot.add(lw, rw);
    wings = [lw, rw];
  }

  bodyPivot.add(leftLeg, rightLeg, chest, coreMesh, helm, visorL, visorR, leftArm, rightArm);

  // Visible Ground Attack Windup Telegraph Ring
  const teleMat = new THREE.MeshBasicMaterial({
    color: isBoss ? 0xd946ef : 0xff2a55,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const telegraphRing = new THREE.Mesh(
    new THREE.RingGeometry(0.85 * scale, 1.55 * scale, 24),
    teleMat,
  );
  telegraphRing.rotation.x = -Math.PI / 2;
  telegraphRing.position.y = 0.05;
  root.add(telegraphRing);

  return {
    root,
    bodyPivot,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    weaponGroup,
    telegraphRing,
    coreMesh,
    hitFlashMaterials,
    wings,
  };
}
