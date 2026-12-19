import * as THREE from 'three';
import vivosArt from '../assets/images/alpha1/vivos';
import decoracoesArt from '../assets/images/alpha1/decoracoes';
import acessoriosArt from '../assets/images/alpha1/acessorios';
import {
  OBJECTS, PLACED_OBJECTS, visibleSide, shouldFlip, walkSwing,
  type PlacedObject, type SpaceLayer,
} from './Objects';
import { makeNameTagTexture, type LayeredChibiActor } from './LayeredChibiActor';
import type { PlayerState } from './types';

const ART: Record<string, string> = { ...vivosArt, ...decoracoesArt, ...acessoriosArt };
const texCache = new Map<string, THREE.Texture>();
function texture(key: string): THREE.Texture | null {
  const url = ART[key] ?? ART[key.replace(/-verso$/, '-frente')];
  if (!url) return null;
  let t = texCache.get(url);
  if (!t) {
    t = new THREE.TextureLoader().load(url);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    texCache.set(url, t);
  }
  return t;
}

/** Textura comum de partículas: um único disco suave p/ tudo. */
export function commonParticleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

interface Billboard {
  placed: PlacedObject;
  group: THREE.Group;
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  handItem?: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  equip?: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  phase: number;
  alive: boolean;
  hp: number;
}

function makePlane(w: number, h: number): THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.08, side: THREE.DoubleSide }),
  );
  m.position.y = h / 2;
  return m;
}

/**
 * Objetos do mundo: só frente e verso. O sprite gira p/ encarar o
 * observante e mostra frente ou costas conforme a posição dele —
 * cada player visualiza de uma forma. Andar = flip + giro.
 */
export class ObjectWorld {
  readonly root = new THREE.Group();
  private items: Billboard[] = [];
  layer: SpaceLayer = 'exterior';
  sitting = false;

  constructor(contactShadow: THREE.Texture) {
    for (const placed of PLACED_OBJECTS) {
      const def = OBJECTS[placed.defId];
      const group = new THREE.Group();
      group.position.set(placed.x, 0, placed.z);
      const shadow = new THREE.Mesh(
        new THREE.PlaneGeometry(def.largura * 0.9, def.largura * 0.36),
        new THREE.MeshBasicMaterial({ map: contactShadow, transparent: true, depthWrite: false, opacity: 0.5 }),
      );
      shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.02;
      group.add(shadow);
      const mesh = makePlane(def.largura, def.altura);
      group.add(mesh);
      const b: Billboard = { placed, group, mesh, phase: Math.random() * 6, alive: true, hp: def.atributos?.vida ?? 999 };
      // Personagem segura item na mão; cavalo/aranha usam sela equipada.
      if (placed.defId === 'personagem') {
        b.handItem = makePlane(0.85, 0.85);
        b.handItem.material.map = texture('acessorio-espada');
        group.add(b.handItem);
      }
      if (placed.defId === 'cavalo' || placed.defId === 'aranha') {
        b.equip = makePlane(1.15, 0.75);
        b.equip.material.map = texture('acessorio-sela');
        group.add(b.equip);
      }
      this.items.push(b);
      this.root.add(group);
    }
  }

  nearest(x: number, z: number, maxDist = 3.4): PlacedObject | null {
    let best: PlacedObject | null = null; let bestD = maxDist;
    for (const b of this.items) {
      if (!b.alive || b.placed.layer !== this.layer) continue;
      const d = Math.hypot(b.placed.x - x, b.placed.z - z);
      const reach = Math.max(maxDist, OBJECTS[b.placed.defId].largura * 0.75);
      if (d < reach && d < bestD + OBJECTS[b.placed.defId].largura) { best = b.placed; bestD = d; }
    }
    return best;
  }

  /** Ataca a criatura mais perto; retorna drops se morreu. */
  attackNearest(x: number, z: number, dano: number): { nome: string; drops: string[]; morreu: boolean } | null {
    let target: Billboard | null = null; let bestD = 3.2;
    for (const b of this.items) {
      const def = OBJECTS[b.placed.defId];
      if (!b.alive || b.placed.layer !== this.layer || def.subtype !== 'criatura') continue;
      const d = Math.hypot(b.placed.x - x, b.placed.z - z);
      if (d < bestD) { bestD = d; target = b; }
    }
    if (!target) return null;
    target.hp -= dano;
    const def = OBJECTS[target.placed.defId];
    if (target.hp <= 0) {
      target.alive = false; target.group.visible = false;
      const t = target;
      setTimeout(() => { t.alive = true; t.hp = def.atributos?.vida ?? 40; }, 20000);
      return { nome: def.nome, drops: def.drops ?? [], morreu: true };
    }
    return { nome: def.nome, drops: [], morreu: false };
  }

  update(dt: number, camera: THREE.Camera, observerX: number, observerZ: number): void {
    for (const b of this.items) {
      const def = OBJECTS[b.placed.defId];
      const inLayer = b.placed.layer === this.layer;
      b.group.visible = inLayer && b.alive;
      if (!b.group.visible) continue;
      // Vivo vagueia devagar; decoração fica.
      if (def.kind === 'vivo' && def.subtype === 'criatura') {
        b.phase += dt * 2.2;
        b.placed.x += Math.sin(b.phase * 0.37) * dt * 0.55;
        b.placed.z += Math.cos(b.phase * 0.29) * dt * 0.55;
        b.placed.facing = Math.atan2(Math.sin(b.phase * 0.37), Math.cos(b.phase * 0.29));
        b.group.position.set(b.placed.x, 0, b.placed.z);
      }
      const angleToObserver = Math.atan2(observerX - b.placed.x, observerZ - b.placed.z);
      const side = visibleSide(b.placed.facing, angleToObserver);
      const tex = texture(`${def.arte}-${side}`);
      if (tex && b.mesh.material.map !== tex) { b.mesh.material.map = tex; b.mesh.material.needsUpdate = true; }
      // Gira p/ encarar o observante (billboard cilíndrico).
      b.group.rotation.y = Math.atan2(camera.position.x - b.placed.x, camera.position.z - b.placed.z);
      const moving = def.kind === 'vivo';
      const swing = walkSwing(b.phase + performance.now() * 0.004);
      const flip = (moving ? swing.flip : false) !== shouldFlip(b.placed.facing, angleToObserver);
      b.mesh.scale.x = flip ? -1 : 1;
      b.mesh.rotation.z = moving ? swing.giro * 0.6 : 0;
      b.mesh.position.y = def.altura / 2 + (moving ? swing.bob * 0.5 : 0);
      if (b.handItem) {
        // Item exatamente na mão: sincronizado com flip/giro do vivo.
        b.handItem.position.set((flip ? -1 : 1) * def.largura * 0.34, def.altura * 0.42 + (moving ? swing.bob : 0), 0.06);
        b.handItem.rotation.z = (flip ? 1 : -1) * 0.5 + (moving ? swing.giro : 0);
        b.handItem.scale.x = flip ? -1 : 1;
      }
      if (b.equip) {
        b.equip.position.set(0, def.altura * 0.72, 0.05);
        b.equip.scale.x = flip ? -1 : 1;
      }
    }
  }
}

/** Player como Objeto Vivo: frente/verso, flip+giro ao andar, item na mão, equipamento no rosto/cabeça. */
export function createObjectPlayerActor(
  contactShadow: THREE.Texture,
  initialNameTag?: string,
): LayeredChibiActor {
  const group = new THREE.Group();
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.35, 0.55),
    new THREE.MeshBasicMaterial({ map: contactShadow, transparent: true, depthWrite: false, opacity: 0.55 }),
  );
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.02;
  group.add(shadow);
  const def = OBJECTS.player;
  const mesh = makePlane(def.largura, def.altura);
  group.add(mesh);
  const handItem = makePlane(0.9, 0.9);
  handItem.material.map = texture('acessorio-espada');
  group.add(handItem);
  const glasses = makePlane(0.72, 0.36);
  glasses.material.map = texture('acessorio-oculos');
  group.add(glasses);
  const hat = makePlane(0.95, 0.52);
  hat.material.map = texture('acessorio-chapeu');
  group.add(hat);
  let nameMesh: THREE.Mesh | null = null;
  const setNameTag = (label: string) => {
    if (nameMesh) { group.remove(nameMesh); }
    nameMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.7, 0.24),
      new THREE.MeshBasicMaterial({ map: makeNameTagTexture(label), transparent: true, depthWrite: false }),
    );
    nameMesh.position.y = def.altura + 0.28;
    group.add(nameMesh);
  };
  if (initialNameTag) setNameTag(initialNameTag);
  return {
    group,
    setNameTag,
    setNameTagVisible: (v: boolean) => { if (nameMesh) nameMesh.visible = v; },
    dispose: () => { group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); },
    update: (player: PlayerState, _direction, camera, groundY, _appearance, visible) => {
      group.visible = visible;
      if (!visible) return;
      group.position.set(player.x, groundY, player.z);
      group.rotation.y = Math.atan2(camera.position.x - player.x, camera.position.z - player.z);
      const angleToObserver = Math.atan2(camera.position.x - player.x, camera.position.z - player.z);
      const side = visibleSide(player.facingAngle, angleToObserver);
      const tex = texture(`${def.arte}-${side}`);
      if (tex && mesh.material.map !== tex) { mesh.material.map = tex; mesh.material.needsUpdate = true; }
      const moving = player.animState === 'walk' || player.animState === 'dash';
      const swing = walkSwing(player.gaitPhase * 2);
      const flip = (moving ? swing.flip : false) !== shouldFlip(player.facingAngle, angleToObserver);
      mesh.scale.x = flip ? -1 : 1;
      mesh.rotation.z = moving ? swing.giro : 0;
      const bob = moving ? swing.bob : Math.sin(player.animTime * 2) * 0.02;
      mesh.position.y = def.altura / 2 + bob;
      const handX = (flip ? -1 : 1) * def.largura * 0.36;
      handItem.position.set(handX, def.altura * 0.4 + bob, 0.07);
      handItem.rotation.z = (flip ? 1 : -1) * 0.55 + (moving ? swing.giro * 1.4 : 0);
      handItem.scale.x = flip ? -1 : 1;
      const front = side === 'frente';
      glasses.visible = front;
      glasses.position.set(0, def.altura * 0.78 + bob, 0.06);
      glasses.rotation.z = mesh.rotation.z;
      hat.visible = true;
      hat.position.set(0, def.altura * 0.97 + bob, 0.05);
      hat.rotation.z = mesh.rotation.z;
      hat.scale.x = flip ? -1 : 1;
      if (nameMesh) nameMesh.position.y = def.altura + 0.28 + bob;
    },
  };
}
