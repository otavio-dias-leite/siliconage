import * as THREE from 'three';
import {
  compositeNpcWithHandItem,
  getCachedLayeredAtlas,
  loadSharedLayeredAtlas,
  makeNameTagTexture,
} from './LayeredChibiActor';
import { WORLD_NPCS, groundHeightForLocation } from './WorldRegions';
import type { LocationId, NpcDefinition } from './types';

interface NpcInstance {
  def: NpcDefinition;
  group: THREE.Group;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  tex: THREE.CanvasTexture;
  spriteMesh: THREE.Mesh;
  nameMesh: THREE.Mesh;
  nameTex: THREE.CanvasTexture;
  seedPhase: number;
  lastRedrawAt: number;
}

export interface NpcWorldSystem {
  root: THREE.Group;
  update: (elapsed: number, camera: THREE.Camera, activeLocation: LocationId) => void;
  dispose: () => void;
}

/**
 * Renders EVERY NPC as a crisp hand-drawn 2D Chibi with their assigned item 100% locked
 * to their outstretched hand (Bram + Mead Mug, Hilda + Forge Hammer, Orin + Health Potion,
 * Vargas + Staff/Sword) across the overworld & teleported interiors!
 */
export function createNpcWorldSystem(contactShadowTex: THREE.CanvasTexture): NpcWorldSystem {
  const root = new THREE.Group();
  void loadSharedLayeredAtlas();

  const spriteGeo = new THREE.PlaneGeometry(2.72, 2.72);
  spriteGeo.translate(0, 1.2, 0);
  const shadowGeo = new THREE.CircleGeometry(0.78, 20);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });
  const nameGeo = new THREE.PlaneGeometry(3.15, 0.44);

  const npcs: NpcInstance[] = WORLD_NPCS.map((def, idx) => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;

    const group = new THREE.Group();
    const gy = groundHeightForLocation(def.x, def.z, def.location);
    group.position.set(def.x, gy, def.z);

    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.position.y = 0.035;
    shadow.renderOrder = 1;
    group.add(shadow);

    const spriteMat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      alphaTest: 0.06,
      side: THREE.DoubleSide,
    });
    const spriteMesh = new THREE.Mesh(spriteGeo, spriteMat);
    spriteMesh.renderOrder = 3;
    group.add(spriteMesh);

    const nameTex = makeNameTagTexture(`${def.name} · ${def.title}`, '#f59e0b');
    const nameMat = new THREE.MeshBasicMaterial({
      map: nameTex,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const nameMesh = new THREE.Mesh(nameGeo, nameMat);
    nameMesh.position.y = 2.95;
    nameMesh.renderOrder = 5;
    group.add(nameMesh);

    root.add(group);

    return {
      def,
      group,
      canvas,
      ctx,
      tex,
      spriteMesh,
      nameMesh,
      nameTex,
      seedPhase: idx * 1.17,
      lastRedrawAt: -10,
    };
  });

  const camPos = new THREE.Vector3();

  return {
    root,
    update: (elapsed, camera, activeLocation) => {
      const atlas = getCachedLayeredAtlas();
      camera.getWorldPosition(camPos);

      for (const npc of npcs) {
        const isVisible = npc.def.location === activeLocation;
        npc.group.visible = isVisible;
        if (!isVisible) continue;

        if (atlas && elapsed - npc.lastRedrawAt >= 0.065) {
          npc.lastRedrawAt = elapsed;
          compositeNpcWithHandItem(
            npc.ctx,
            atlas,
            npc.def.role,
            npc.def.heldItem,
            elapsed,
            npc.seedPhase,
          );
          npc.tex.needsUpdate = true;
        }

        const yaw = Math.atan2(camPos.x - npc.def.x, camPos.z - npc.def.z);
        npc.spriteMesh.rotation.set(0, yaw, 0);
        npc.nameMesh.rotation.set(0, yaw, 0);
      }
    },
    dispose: () => {
      spriteGeo.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      nameGeo.dispose();
      for (const npc of npcs) {
        npc.tex.dispose();
        npc.nameTex.dispose();
        (npc.spriteMesh.material as THREE.Material).dispose();
        (npc.nameMesh.material as THREE.Material).dispose();
      }
    },
  };
}
