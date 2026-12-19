import * as THREE from 'three';
import { makeNameTagTexture, type LayeredChibiActor } from './LayeredChibiActor';
import { damp } from './Smoothing';
import type { ChibiAnimState, PlayerState } from './types';

/**
 * Personagem base 3D chibi SD (super deformed) do player.
 *
 * Estrutura 3D do jogo: o render principal é este ator 3D rigado
 * (ossos = grupos-pivô: quadril, coluna, peito, pescoço/cabeça, ombros,
 * cotovelos, quadris das pernas, joelhos, tornozelos), animado
 * proceduralmente em loop (andar completo, idle, pulo, queda, dash,
 * ataque, pouso). O rigidbody (Rigidbody3D + ChibiPhysics) move o corpo;
 * a animação só lê estado/velocidade; a câmera é independente dos dois.
 *
 * Visual: low poly de silhueta limpa com smooth shading (normais suaves,
 * flatShading desligado — nenhum vértice/faceta aparente), textura de
 * avatar desenhada em canvas (cabelo preto, boné, óculos, olhos e boca
 * no estilo do avatar do Otávio) e roupas simples de pano (camisa clara
 * com faixa vermelha, calça marrom, tênis). Camadas futuras (armadura,
 * capa, item de mão) entram como meshes presos aos ossos.
 *
 * Asset externo: quando o Krea liberar 3D no plano (hoje exige Basic),
 * gerar a base (Tripo P2, quad pronta p/ rig) e apontar CHIBI_3D_GLB_URL
 * para o GLB otimizado em public/models/ — o loader troca o procedural
 * pelo GLB mantendo rig/animação por nome de osso quando presentes.
 */
export const CHIBI_3D_GLB_URL = '';

export interface WalkPose {
  legL: number; legR: number; kneeL: number; kneeR: number;
  armL: number; armR: number; elbowL: number; elbowR: number;
  bob: number; hipsYaw: number; chestYaw: number; lean: number; roll: number; headTilt: number;
}

/**
 * Pose do ciclo de andar completo a partir da fase da passada (rad).
 * Contato → apoio → passagem → elevação → contato oposto, braços em
 * oposição às pernas, loop contínuo sem salto entre o fim e o começo.
 */
export function walkPose(phase: number): WalkPose {
  const s = Math.sin(phase);
  const c = Math.cos(phase);
  return {
    legL: 0.78 * s,
    legR: -0.78 * s,
    // Joelho dobra na elevação (perna indo para frente), estica no apoio.
    kneeL: 0.25 + 0.85 * Math.max(0, -c),
    kneeR: 0.25 + 0.85 * Math.max(0, c),
    armL: -0.68 * s,
    armR: 0.68 * s,
    elbowL: -0.45 - 0.3 * Math.max(0, s),
    elbowR: -0.45 - 0.3 * Math.max(0, -s),
    bob: Math.abs(c) * 0.075,
    hipsYaw: 0.09 * s,
    chestYaw: -0.07 * s,
    lean: 0.08,
    roll: 0.055 * s,
    headTilt: -0.045 * s,
  };
}

const SKIN = 0xf2c9a8;

/** Material low poly liso: smooth shading, sem facetas aparentes. */
function smoothMat(opts: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, flatShading: false, ...opts });
}

function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  draw(ctx);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Textura de avatar para a esfera da cabeça (UV da SphereGeometry:
 * a frente +Z fica em u=0.25). Cabelo preto bagunçado, boné preto/vermelho,
 * óculos, olhos, sobrancelhas, boca e bochechas — estilo do avatar dele.
 */
export function makeAvatarFaceTexture(): THREE.CanvasTexture {
  return canvasTexture(1024, 512, (c) => {
    c.fillStyle = '#f2c9a8'; c.fillRect(0, 0, 1024, 512);
    // Cabelo: cobre o topo e desce atrás/laterais, franja na frente.
    c.fillStyle = '#191919';
    c.fillRect(0, 0, 1024, 150);
    c.beginPath(); c.ellipse(512, 150, 512, 90, 0, 0, Math.PI); c.fill();
    const fx = 256; // centro do rosto (u=0.25)
    // Franja bagunçada.
    c.beginPath();
    c.moveTo(fx - 190, 120);
    for (let i = 0; i <= 8; i++) c.lineTo(fx - 190 + i * 47.5, 175 + (i % 2 ? 42 : 0));
    c.lineTo(fx + 190, 110); c.closePath(); c.fill();
    // Brilho do cabelo (o boné é mesh 3D por cima).
    c.strokeStyle = 'rgba(255,255,255,0.20)'; c.lineWidth = 14; c.lineCap = 'round';
    c.beginPath(); c.arc(fx - 40, 92, 120, Math.PI * 1.05, Math.PI * 1.55); c.stroke();
    c.beginPath(); c.arc(fx + 90, 78, 80, Math.PI * 1.1, Math.PI * 1.5); c.stroke();
    // Sobrancelhas.
    c.strokeStyle = '#191919'; c.lineWidth = 11; c.lineCap = 'round';
    c.beginPath(); c.moveTo(fx - 118, 248); c.quadraticCurveTo(fx - 72, 234, fx - 28, 246); c.stroke();
    c.beginPath(); c.moveTo(fx + 28, 246); c.quadraticCurveTo(fx + 72, 234, fx + 118, 248); c.stroke();
    // Olhos.
    for (const s of [-1, 1]) {
      c.fillStyle = '#ffffff';
      c.beginPath(); c.ellipse(fx + 74 * s, 284, 40, 48, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#2a1a12';
      c.beginPath(); c.ellipse(fx + 74 * s, 290, 21, 30, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#ffffff';
      c.beginPath(); c.arc(fx + 66 * s, 276, 8, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc(fx + 82 * s, 298, 4.5, 0, Math.PI * 2); c.fill();
    }
    // Nariz, boca sorrindo, bochechas.
    c.strokeStyle = '#c98d64'; c.lineWidth = 8;
    c.beginPath(); c.moveTo(fx, 318); c.quadraticCurveTo(fx + 10, 338, fx, 346); c.stroke();
    c.strokeStyle = '#8a4a3a'; c.lineWidth = 11;
    c.beginPath(); c.arc(fx, 356, 44, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
    c.fillStyle = 'rgba(232,130,110,0.45)';
    for (const s of [-1, 1]) { c.beginPath(); c.ellipse(fx + 132 * s, 348, 30, 17, 0, 0, Math.PI * 2); c.fill(); }
  });
}

/** Camisa simples de pano: clara, faixa vermelha e bolso. */
export function makeShirtTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 512, (c) => {
    c.fillStyle = '#f3ead9'; c.fillRect(0, 0, 512, 512);
    c.fillStyle = 'rgba(0,0,0,0.05)';
    for (let y = 0; y < 512; y += 6) c.fillRect(0, y, 512, 2);
    c.fillStyle = '#c42333'; c.fillRect(0, 330, 512, 44);
    c.fillStyle = '#101014'; c.fillRect(0, 374, 512, 12);
    // Bolso no peito (frente u=0.25).
    c.fillStyle = '#e7dcc4'; c.fillRect(88, 205, 80, 76);
    c.strokeStyle = '#c9b995'; c.lineWidth = 5; c.strokeRect(88, 205, 80, 76);
    c.fillStyle = '#c42333'; c.fillRect(88, 205, 80, 16);
  });
}

/** Calça simples de pano marrom com costura. */
export function makePantsTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 512, (c) => {
    c.fillStyle = '#6e5138'; c.fillRect(0, 0, 512, 512);
    c.fillStyle = 'rgba(0,0,0,0.07)';
    for (let x = 0; x < 512; x += 6) c.fillRect(x, 0, 2, 512);
    c.fillStyle = '#543d2a'; c.fillRect(0, 0, 512, 54);
    c.fillStyle = '#c9a86a'; c.fillRect(0, 54, 512, 8);
  });
}

function part(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x = 0, y = 0, z = 0,
  sx = 1, sy = 1, sz = 1,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  mesh.castShadow = true;
  return mesh;
}

interface Limb {
  root: THREE.Group;   // ombro / quadril da perna
  mid: THREE.Group;    // cotovelo / joelho
  end: THREE.Group;    // mão / tornozelo
}

function buildArm(side: 1 | -1, skin: THREE.Material, shirt: THREE.Material, cuff: THREE.Material): Limb {
  const root = new THREE.Group();
  root.position.set(0.34 * side, 0.22, 0);
  const upper = part(new THREE.CapsuleGeometry(0.13, 0.15, 5, 12), shirt, 0.05 * side, -0.15, 0); // manga fofa da camisa
  root.add(upper);
  const cuffMesh = part(new THREE.TorusGeometry(0.105, 0.035, 8, 16), cuff, 0.07 * side, -0.32, 0);
  cuffMesh.rotation.x = Math.PI / 2;
  root.add(cuffMesh);
  const mid = new THREE.Group();
  mid.position.set(0.07 * side, -0.34, 0);
  mid.add(part(new THREE.CapsuleGeometry(0.088, 0.14, 5, 12), skin, 0, -0.13, 0));
  const end = new THREE.Group();
  end.position.set(0, -0.3, 0);
  end.add(part(new THREE.SphereGeometry(0.115, 14, 12), skin, 0, -0.05, 0.01, 0.92, 1.05, 0.98)); // mãozinha redonda
  mid.add(end);
  root.add(mid);
  root.rotation.z = 0.16 * side;
  return { root, mid, end };
}

function buildLeg(side: 1 | -1, pants: THREE.Material, shoe: THREE.Material, sole: THREE.Material, accent: THREE.Material): Limb {
  const root = new THREE.Group();
  root.position.set(0.16 * side, -0.05, 0);
  // Calça simples cobrindo a perna inteira.
  root.add(part(new THREE.CapsuleGeometry(0.145, 0.16, 4, 10), pants, 0, -0.16, 0));
  const mid = new THREE.Group();
  mid.position.set(0, -0.36, 0);
  mid.add(part(new THREE.CapsuleGeometry(0.105, 0.14, 4, 10), pants, 0, -0.13, 0));
  const end = new THREE.Group();
  end.position.set(0, -0.3, 0);
  // Tênis chibi: corpo, sola branca, biqueira e faixa vermelha.
  end.add(part(new THREE.SphereGeometry(0.12, 14, 12), shoe, 0, -0.035, 0.07, 0.92, 0.58, 1.6));
  end.add(part(new THREE.SphereGeometry(0.12, 14, 10), sole, 0, -0.085, 0.075, 0.98, 0.3, 1.68));
  end.add(part(new THREE.SphereGeometry(0.085, 12, 10), sole, 0, -0.045, 0.2, 0.95, 0.55, 0.8));
  const stripe = part(new THREE.TorusGeometry(0.105, 0.022, 8, 18), accent, 0, -0.035, 0.1, 0.92, 0.62, 1);
  end.add(stripe);
  mid.add(end);
  root.add(mid);
  return { root, mid, end };
}

export function createChibi3DActor(
  contactShadowTex: THREE.CanvasTexture,
  initialNameTag?: string,
): LayeredChibiActor {
  const group = new THREE.Group();

  const shadowGeo = new THREE.CircleGeometry(0.62, 24);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex, transparent: true, opacity: 0.65, depthWrite: false,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.position.y = 0.035;
  shadowMesh.renderOrder = 1;
  group.add(shadowMesh);

  const faceTex = makeAvatarFaceTexture();
  const shirtTex = makeShirtTexture();
  const pantsTex = makePantsTexture();
  const skin = smoothMat({ color: SKIN, roughness: 0.6 });
  const face = smoothMat({ map: faceTex, roughness: 0.6 });
  const shirt = smoothMat({ map: shirtTex, roughness: 0.9 });
  const pants = smoothMat({ map: pantsTex, roughness: 0.9 });
  const shoe = smoothMat({ color: 0x22242a, roughness: 0.55 });
  const hair = smoothMat({ color: 0x1b1b20, roughness: 0.5 });
  const capBlack = smoothMat({ color: 0x101014, roughness: 0.65 });
  const capRed = smoothMat({ color: 0xc42333, roughness: 0.6 });
  const glasses = smoothMat({ color: 0x0c0c10, roughness: 0.35 });
  const white = smoothMat({ color: 0xf7f3ea, roughness: 0.7 });
  const blush = smoothMat({ color: 0xe88a72, roughness: 0.9, transparent: true, opacity: 0.55 });
  const materials = [skin, face, shirt, pants, shoe, hair, capBlack, capRed, glasses, white, blush];
  const textures = [faceTex, shirtTex, pantsTex];

  // Rig: root -> hips -> spine -> chest -> neck -> head; membros nos pivôs.
  const root = new THREE.Group();
  group.add(root);
  const hips = new THREE.Group();
  hips.position.y = 0.68;
  root.add(hips);
  hips.add(part(new THREE.SphereGeometry(0.3, 16, 12), pants, 0, -0.02, 0, 1.05, 0.78, 0.88));

  const spine = new THREE.Group();
  spine.position.y = 0.14;
  hips.add(spine);
  const chest = new THREE.Group();
  chest.position.y = 0.16;
  spine.add(chest);
  // Torso com camisa simples: barriga redondinha chibi.
  chest.add(part(new THREE.SphereGeometry(0.33, 20, 16), shirt, 0, 0.08, 0, 1.02, 1.05, 0.88));
  chest.add(part(new THREE.SphereGeometry(0.29, 18, 14), shirt, 0, -0.17, 0.02, 0.96, 0.78, 0.84));
  // Gola, botões e cinto: detalhes da roupa simples.
  const collar = part(new THREE.TorusGeometry(0.17, 0.045, 8, 20), capRed, 0, 0.38, 0.02);
  collar.rotation.x = Math.PI / 2 - 0.25;
  chest.add(collar);
  for (const by of [0.24, 0.1, -0.04]) chest.add(part(new THREE.SphereGeometry(0.032, 10, 8), capBlack, 0, by, 0.3));
  const belt = part(new THREE.CylinderGeometry(0.31, 0.32, 0.09, 20), capBlack, 0, -0.34, 0, 1, 1, 0.86);
  chest.add(belt);
  chest.add(part(new THREE.BoxGeometry(0.11, 0.07, 0.03), white, 0, -0.34, 0.28));

  const neck = new THREE.Group();
  neck.position.y = 0.42;
  chest.add(neck);
  neck.add(part(new THREE.CylinderGeometry(0.11, 0.13, 0.16, 10), skin, 0, 0.02, 0));
  const head = new THREE.Group();
  head.position.y = 0.14;
  neck.add(head);
  // Cabeça enorme SD (quase metade do corpo), low poly lisa, textura de avatar.
  head.add(part(new THREE.SphereGeometry(0.68, 28, 22), face, 0, 0.46, 0, 0.97, 1.0, 0.94));
  head.add(part(new THREE.SphereGeometry(0.14, 12, 10), skin, -0.64, 0.4, 0, 0.42, 0.78, 0.58));
  head.add(part(new THREE.SphereGeometry(0.14, 12, 10), skin, 0.64, 0.4, 0, 0.42, 0.78, 0.58));
  // Bochechas e narizinho em relevo fofo.
  head.add(part(new THREE.SphereGeometry(0.13, 12, 10), blush, -0.4, 0.24, 0.52, 1, 0.62, 0.42));
  head.add(part(new THREE.SphereGeometry(0.13, 12, 10), blush, 0.4, 0.24, 0.52, 1, 0.62, 0.42));
  head.add(part(new THREE.SphereGeometry(0.055, 10, 8), skin, 0, 0.34, 0.64, 0.9, 0.75, 0.7));
  // Cabelo preto com volume: mechas lisas no topo, laterais e nuca.
  const tuft = (x: number, y: number, z: number, sx: number, sy: number, sz: number, rz = 0, rx = 0) => {
    const m = part(new THREE.SphereGeometry(0.3, 16, 12), hair, x, y, z, sx, sy, sz);
    m.rotation.set(rx, 0, rz);
    head.add(m);
  };
  tuft(0, 1.02, -0.08, 1.85, 0.72, 1.7);
  tuft(-0.42, 0.92, 0.18, 1.05, 0.85, 1.15, 0.5);
  tuft(0.42, 0.92, 0.18, 1.05, 0.85, 1.15, -0.5);
  tuft(-0.58, 0.62, -0.12, 0.62, 1.25, 1.15, 0.18);
  tuft(0.58, 0.62, -0.12, 0.62, 1.25, 1.15, -0.18);
  tuft(0, 0.66, -0.5, 1.75, 1.3, 0.72);
  tuft(-0.28, 0.9, 0.42, 0.85, 0.62, 0.8, 0.45, 0.3);
  tuft(0.05, 0.94, 0.46, 0.9, 0.66, 0.8, -0.1, 0.3);
  tuft(0.36, 0.88, 0.4, 0.8, 0.6, 0.78, -0.5, 0.3);
  // Boné 3D: copa preta, aba vermelha para frente, botão no topo.
  const capDome = part(new THREE.SphereGeometry(0.62, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.52), capBlack, 0, 0.78, -0.04, 1.02, 0.82, 0.98);
  capDome.rotation.x = -0.1;
  head.add(capDome);
  const brim = part(new THREE.CylinderGeometry(0.42, 0.46, 0.045, 24), capRed, 0, 0.86, 0.62, 1.15, 1, 0.95);
  brim.rotation.x = 0.16;
  head.add(brim);
  head.add(part(new THREE.SphereGeometry(0.07, 12, 10), capRed, 0, 1.3, -0.1, 1, 0.6, 1));
  // Óculos 3D: aros, ponte e hastes.
  for (const sgn of [-1, 1]) {
    const ring = part(new THREE.TorusGeometry(0.185, 0.032, 10, 28), glasses, 0.25 * sgn, 0.44, 0.6, 1, 1.12, 1);
    head.add(ring);
    const temple = part(new THREE.CylinderGeometry(0.028, 0.028, 0.62, 8), glasses, 0.56 * sgn, 0.52, 0.3);
    temple.rotation.x = Math.PI / 2;
    temple.rotation.z = 0.12 * sgn;
    head.add(temple);
  }
  const bridge = part(new THREE.CylinderGeometry(0.03, 0.03, 0.16, 8), glasses, 0, 0.5, 0.62);
  bridge.rotation.z = Math.PI / 2;
  head.add(bridge);

  const armL = buildArm(-1, skin, shirt, capRed);
  const armR = buildArm(1, skin, shirt, capRed);
  chest.add(armL.root, armR.root);
  const legL = buildLeg(-1, pants, shoe, white, capRed);
  const legR = buildLeg(1, pants, shoe, white, capRed);
  hips.add(legL.root, legR.root);

  // Placa de nome (billboard pela câmera, como antes).
  let nameMesh: THREE.Mesh | null = null;
  let nameTex: THREE.CanvasTexture | null = null;
  let currentLabel = '';
  let nameVisibleWanted = true;
  let plateScale = 1;
  const setNameTag = (label: string) => {
    if (!label || label === currentLabel) return;
    currentLabel = label;
    if (nameTex) nameTex.dispose();
    nameTex = makeNameTagTexture(label);
    if (!nameMesh) {
      const geo = new THREE.PlaneGeometry(2.05, 0.42);
      const mat = new THREE.MeshBasicMaterial({
        map: nameTex, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      });
      nameMesh = new THREE.Mesh(geo, mat);
      nameMesh.rotation.order = 'YXZ';
      nameMesh.renderOrder = 5;
      nameMesh.visible = nameVisibleWanted;
      group.add(nameMesh);
    } else {
      (nameMesh.material as THREE.MeshBasicMaterial).map = nameTex;
      (nameMesh.material as THREE.MeshBasicMaterial).needsUpdate = true;
    }
  };
  if (initialNameTag) setNameTag(initialNameTag);

  const camPos = new THREE.Vector3();
  const camDir = new THREE.Vector3();
  let facing = 0;
  let blend = 0; // 0 idle, 1 andando — transição suave sem salto

  const dampJoint = (joint: THREE.Group, x: number, y: number, z: number, rate: number, dt: number) => {
    joint.rotation.x = damp(joint.rotation.x, x, rate, dt);
    joint.rotation.y = damp(joint.rotation.y, y, rate, dt);
    joint.rotation.z = damp(joint.rotation.z, z, rate, dt);
  };

  return {
    group,
    setNameTag,
    setNameTagVisible: (visible: boolean) => {
      nameVisibleWanted = visible;
      if (nameMesh) nameMesh.visible = visible;
    },
    update: (player: PlayerState, _direction, camera, groundY, _appearance, visible, opts) => {
      group.visible = visible;
      if (!visible) return;
      const dt = Math.min(0.05, Math.max(0, opts?.dt ?? 1 / 60));
      const fallT = Math.max(0, Math.min(1, opts?.fallT ?? 0));
      const state: ChibiAnimState = player.animState;
      const walking = state === 'walk' || state === 'run' || state === 'dash';
      blend = damp(blend, walking ? 1 : 0, 10, dt);

      group.position.set(player.x, groundY, player.z);
      const lift = Math.max(0, player.y - groundY);

      // Virada suave para a direção do movimento (8 direções/movimento livre).
      let diff = player.facingAngle - facing;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      facing += diff * (1 - Math.exp(-16 * dt));
      root.rotation.y = facing;
      root.rotation.x = -fallT * (Math.PI / 2) * 0.92;
      root.position.y = lift - fallT * 0.1;
      root.scale.set(player.scaleX, player.scaleY, player.scaleX);

      const pose = walkPose(player.gaitPhase);
      const speedBoost = state === 'run' || state === 'dash' ? 1.25 : 1;
      const t = player.animTime;
      const idleArm = Math.sin(t * 1.6) * 0.045;
      const breathe = Math.sin(t * 2.1) * 0.012;

      let legLX = pose.legL * speedBoost * blend;
      let legRX = pose.legR * speedBoost * blend;
      let kneeLX = pose.kneeL * blend + 0.04;
      let kneeRX = pose.kneeR * blend + 0.04;
      let armLX = pose.armL * blend + idleArm;
      let armRX = pose.armR * blend - idleArm;
      let elbowLX = pose.elbowL * blend - 0.12;
      let elbowRX = pose.elbowR * blend - 0.12;
      let lean = pose.lean * blend;
      let bob = pose.bob * blend;

      if (state === 'jump') {
        legLX = -0.35; legRX = 0.3; kneeLX = 0.7; kneeRX = 0.25;
        armLX = -2.4; armRX = -2.4; elbowLX = -0.3; elbowRX = -0.3; lean = -0.06; bob = 0;
      } else if (state === 'fall') {
        legLX = 0.3; legRX = -0.25; kneeLX = 0.35; kneeRX = 0.55;
        armLX = -1.5; armRX = -1.5; elbowLX = -0.5; elbowRX = -0.5; lean = 0.12; bob = 0;
      } else if (state === 'dash') {
        lean = 0.42; armLX = 0.9; armRX = 0.9;
      } else if (state === 'attack') {
        const p = player.attackTimer > 0
          ? 1 - player.attackTimer / Math.max(0.01, player.attackDuration)
          : 0;
        const swing = Math.sin(Math.min(1, p) * Math.PI);
        armRX = -2.2 * swing + 0.4 * (1 - swing);
        elbowRX = -0.2;
        lean = 0.18 * swing;
      } else if (state === 'land') {
        bob = -0.09; kneeLX = 0.65; kneeRX = 0.65; lean = 0.16;
        armLX = 0.5; armRX = 0.5;
      }

      const rate = 22;
      dampJoint(legL.root, legLX, 0, 0.03, rate, dt);
      dampJoint(legR.root, legRX, 0, -0.03, rate, dt);
      dampJoint(legL.mid, kneeLX, 0, 0, rate, dt);
      dampJoint(legR.mid, kneeRX, 0, 0, rate, dt);
      dampJoint(legL.end, -(legLX + kneeLX) * 0.55, 0, 0, rate, dt);
      dampJoint(legR.end, -(legRX + kneeRX) * 0.55, 0, 0, rate, dt);
      dampJoint(armL.root, armLX, 0, -0.16, rate, dt);
      dampJoint(armR.root, armRX, 0, 0.16, rate, dt);
      dampJoint(armL.mid, elbowLX, 0, 0, rate, dt);
      dampJoint(armR.mid, elbowRX, 0, 0, rate, dt);

      hips.position.y = damp(hips.position.y, 0.68 + bob, 18, dt);
      dampJoint(hips, 0, pose.hipsYaw * blend, pose.roll * blend, rate, dt);
      dampJoint(spine, lean * 0.55, pose.chestYaw * blend, 0, rate, dt);
      dampJoint(chest, lean * 0.45, 0, 0, rate, dt);
      chest.scale.setScalar(1 + breathe * (1 - blend));
      dampJoint(head, -lean * 0.5, -pose.chestYaw * blend * 0.6, pose.headTilt * blend + Math.sin(t * 1.3) * 0.02 * (1 - blend), rate, dt);

      const flash = opts?.flash ? 0x661111 : 0x000000;
      for (const m of materials) m.emissive.setHex(flash);

      const shadowScale = Math.max(0.42, 1 - lift * 0.14);
      shadowMesh.scale.set(shadowScale, 1, shadowScale);
      shadowMat.opacity = Math.max(0.24, 0.65 - lift * 0.12);

      if (nameMesh) {
        camera.getWorldPosition(camPos);
        camera.getWorldDirection(camDir);
        const yawToCamera = Math.atan2(-camDir.x, -camDir.z);
        const dist = Math.hypot(camPos.x - player.x, camPos.z - player.z);
        plateScale = damp(plateScale, Math.min(1.05, Math.max(0.55, dist / 10.5)), 10, dt);
        nameMesh.visible = nameVisibleWanted;
        nameMesh.position.set(0, lift + 2.95 - fallT * 1.6, 0);
        nameMesh.rotation.set(0, yawToCamera, 0);
        nameMesh.scale.setScalar(plateScale);
      }
    },
    dispose: () => {
      group.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
      });
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
      shadowMat.dispose();
      if (nameMesh) (nameMesh.material as THREE.Material).dispose();
      if (nameTex) nameTex.dispose();
    },
  };
}
