import * as THREE from 'three';
import { ASSET_MANIFEST } from './alpha/assets';
import { loadCreativeState, type CreativeState } from './alpha/adminCreative';
import { baseTerrainHeightAt } from './WorldRegions';
import type { LocationId } from './types';

/**
 * Alpha 1.0 no mundo: criaturas chibi (cavalo montável, lobo, galinha, vaca,
 * coelho, dragão bebê), árvores elementais vivas e o chão editado no modo
 * criativo do admin (blocos 4x4). Tudo sprite 2D transparente sobre o chão
 * 3D, recortado dos sheets Alpha pelo manifesto de assets.
 */

interface AlphaCreature {
  key: string;
  homeX: number;
  homeZ: number;
  x: number;
  z: number;
  size: number;
  wanderRadius: number;
  speed: number;
  phase: number;
  group: THREE.Group;
  sprite: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
}

const sheetTextures = new Map<string, THREE.Texture>();

function cellTexture(assetKey: string): THREE.Texture | null {
  const entry = ASSET_MANIFEST[assetKey];
  if (!entry) return null;
  let base = sheetTextures.get(entry.sheet);
  if (!base) {
    base = new THREE.TextureLoader().load(entry.sheet);
    base.colorSpace = THREE.SRGBColorSpace;
    sheetTextures.set(entry.sheet, base);
  }
  const tex = base.clone();
  tex.repeat.set(1 / 4, 1 / 2);
  tex.offset.set(entry.col / 4, 1 - (entry.row + 1) / 2);
  tex.needsUpdate = true;
  return tex;
}

export interface AlphaWorldSystem {
  root: THREE.Group;
  update: (
    dt: number,
    elapsed: number,
    camera: THREE.Camera,
    location: LocationId,
    player: { x: number; z: number; facingAngle: number },
    mounted: boolean,
  ) => void;
  horsePosition: () => { x: number; z: number };
  setHorseSaddled: (saddled: boolean) => void;
  dispose: () => void;
}

export function createAlphaWorldSystem(contactShadowTex: THREE.CanvasTexture): AlphaWorldSystem {
  const root = new THREE.Group();
  const shadowGeo = new THREE.CircleGeometry(0.8, 20);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex, transparent: true, opacity: 0.55, depthWrite: false,
  });

  const makeSprite = (assetKey: string, size: number) => {
    const geo = new THREE.PlaneGeometry(size, size);
    geo.translate(0, size * 0.46, 0);
    const mat = new THREE.MeshBasicMaterial({
      map: cellTexture(assetKey), transparent: true, alphaTest: 0.05, side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 3;
    const group = new THREE.Group();
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.scale.setScalar(size * 0.55);
    shadow.position.y = 0.03;
    shadow.renderOrder = 1;
    group.add(shadow, mesh);
    root.add(group);
    return { group, sprite: mesh, mat };
  };

  const creatures: AlphaCreature[] = [];
  const addCreature = (
    key: string, assetKey: string, x: number, z: number,
    size: number, wanderRadius: number, speed: number,
  ): AlphaCreature => {
    const { group, sprite, mat } = makeSprite(assetKey, size);
    const creature: AlphaCreature = {
      key, homeX: x, homeZ: z, x, z, size, wanderRadius, speed,
      phase: Math.random() * Math.PI * 2, group, sprite, mat,
    };
    creatures.push(creature);
    return creature;
  };

  // Criaturas da pradaria e do magma (IA simples: pastar/vagar no habitat).
  const horse = addCreature('horse', 'creatures.cavalo', 8.5, 6.5, 3.6, 5, 0.55);
  addCreature('wolf', 'creatures.lobo', -19, -15, 2.3, 9, 0.9);
  addCreature('chicken', 'creatures.galinha', 6, -8.5, 1.5, 4, 0.8);
  addCreature('cow', 'creatures.vaca', -11, 11, 2.7, 6, 0.4);
  addCreature('rabbit', 'creatures.coelho', 15, -5, 1.6, 7, 1.3);
  addCreature('dragon', 'creatures.dragao_bebe', 102, -72, 2.9, 8, 0.7);

  // Árvores elementais vivas em anel ao redor da vila.
  const treeKeys = [
    'trees.madeira', 'trees.terra', 'trees.planta', 'trees.fogo',
    'trees.agua', 'trees.robotico', 'trees.sombra', 'trees.luz',
  ];
  treeKeys.forEach((key, i) => {
    const ang = (i / treeKeys.length) * Math.PI * 2 + 0.4;
    const dist = 36 + (i % 2) * 7;
    addCreature(`tree_${i}`, key, Math.cos(ang) * dist, Math.sin(ang) * dist, 6.2, 0, 0);
  });

  // Modo criativo do admin: blocos de chão 4x4 + criaturas/geradores editados.
  const creativeGroup = new THREE.Group();
  root.add(creativeGroup);
  const rebuildCreative = (state: CreativeState) => {
    creativeGroup.clear();
    for (const block of state.ground) {
      const height = Math.max(0.4, block.level * 0.9);
      const geo = new THREE.BoxGeometry(4, height, 4);
      const mat = new THREE.MeshStandardMaterial({
        color: block.level === 0 ? 0xe8d29a : block.level === 1 ? 0x6fae4e : 0x8a6a4a,
        roughness: 0.95,
      });
      const mesh = new THREE.Mesh(geo, mat);
      const cx = block.gx * 4 + 2;
      const cz = block.gz * 4 + 2;
      mesh.position.set(cx, baseTerrainHeightAt(cx, cz) + height / 2 - 0.2, cz);
      creativeGroup.add(mesh);
    }
    state.creatures.forEach((c, i) => {
      const ang = i * 2.4;
      const { group } = makeSprite(c.spriteKey, c.species === 'arvore' ? 6 : 2.6);
      const x = 12 + Math.cos(ang) * 6;
      const z = 14 + Math.sin(ang) * 6;
      group.position.set(x, baseTerrainHeightAt(x, z), z);
      creativeGroup.add(group);
    });
    for (const spawner of state.spawners) {
      const geo = new THREE.BoxGeometry(1.6, 2.4, 1.6);
      const mat = new THREE.MeshStandardMaterial({ color: 0x1a0a0a, emissive: 0x991b1b, emissiveIntensity: 0.7 });
      const mesh = new THREE.Mesh(geo, mat);
      const cx = spawner.gx * 4 + 2;
      const cz = spawner.gz * 4 + 2;
      mesh.position.set(cx, baseTerrainHeightAt(cx, cz) + 1.2, cz);
      creativeGroup.add(mesh);
    }
  };
  rebuildCreative(loadCreativeState());
  const onCreative = (e: Event) => rebuildCreative((e as CustomEvent<CreativeState>).detail);
  window.addEventListener('siliconage:creative', onCreative);

  const camPos = new THREE.Vector3();
  let disposed = false;

  return {
    root,
    horsePosition: () => ({ x: horse.x, z: horse.z }),
    setHorseSaddled: (saddled) => {
      const tex = cellTexture(saddled ? 'creatures.cavalo_selado' : 'creatures.cavalo');
      if (tex) {
        horse.mat.map = tex;
        horse.mat.needsUpdate = true;
      }
    },
    update: (dt, elapsed, camera, location, player, mounted) => {
      root.visible = location === 'overworld';
      if (!root.visible) return;
      camera.getWorldPosition(camPos);
      for (const c of creatures) {
        if (c === horse && mounted) {
          // Montado: o cavalo é comandado pelo jogador e anda com ele.
          c.x = player.x - Math.sin(player.facingAngle) * 0.4;
          c.z = player.z - Math.cos(player.facingAngle) * 0.4;
        } else if (c.wanderRadius > 0) {
          const t = elapsed * c.speed * 0.22 + c.phase;
          const tx = c.homeX + Math.sin(t) * c.wanderRadius;
          const tz = c.homeZ + Math.cos(t * 0.83) * c.wanderRadius;
          const dx = tx - c.x;
          const dz = tz - c.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.05) {
            const step = Math.min(dist, dt * c.speed * 2.2);
            c.x += (dx / dist) * step;
            c.z += (dz / dist) * step;
            c.sprite.scale.x = dx >= 0 ? 1 : -1;
          }
        }
        const bob = c.wanderRadius > 0 ? Math.abs(Math.sin(elapsed * 3 + c.phase)) * 0.07 : Math.sin(elapsed * 1.2 + c.phase) * 0.04;
        c.group.position.set(c.x, baseTerrainHeightAt(c.x, c.z) + bob, c.z);
        c.sprite.rotation.y = Math.atan2(camPos.x - c.x, camPos.z - c.z);
      }
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      window.removeEventListener('siliconage:creative', onCreative);
      shadowGeo.dispose();
      shadowMat.dispose();
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const mat = obj.material as THREE.MeshBasicMaterial;
          mat.map?.dispose();
          mat.dispose();
        }
      });
    },
  };
}
