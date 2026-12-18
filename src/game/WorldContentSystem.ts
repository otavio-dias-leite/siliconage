import * as THREE from 'three';
import { groundHeightAt } from './ChibiPhysics';
import type { LocationId, RegionId } from './types';

export type WorldSpriteAsset = {
  id: string;
  name: string;
  kind: 'monster' | 'item' | 'object';
  spriteUrl: string;
  region: RegionId;
  location: LocationId;
  x: number;
  z: number;
  scale: number;
  rows: number;
  columns: number;
  fps: number;
  frameCount: number;
};

type SpriteEntry = {
  definition: WorldSpriteAsset;
  texture: THREE.Texture;
  material: THREE.MeshBasicMaterial;
  mesh: THREE.Mesh;
};

const validAsset = (asset: WorldSpriteAsset) =>
  Boolean(asset.id && asset.name && /^https?:\/\//i.test(asset.spriteUrl)) &&
  Number.isFinite(asset.x) && Number.isFinite(asset.z);

export class WorldContentSystem {
  readonly root = new THREE.Group();
  private entries = new Map<string, SpriteEntry>();
  private loader = new THREE.TextureLoader();
  private disposed = false;

  setAssets(assets: WorldSpriteAsset[]) {
    const nextIds = new Set(assets.filter(validAsset).map((asset) => asset.id));
    for (const [id, entry] of this.entries) {
      if (nextIds.has(id)) continue;
      this.root.remove(entry.mesh);
      entry.mesh.geometry.dispose();
      entry.material.dispose();
      entry.texture.dispose();
      this.entries.delete(id);
    }

    for (const definition of assets) {
      if (!validAsset(definition)) continue;
      const rows = Math.max(1, Math.min(32, Math.floor(definition.rows || 1)));
      const columns = Math.max(1, Math.min(32, Math.floor(definition.columns || 1)));
      const frameCount = Math.max(1, Math.min(rows * columns, Math.floor(definition.frameCount || rows * columns)));
      const existing = this.entries.get(definition.id);
      if (existing && existing.definition.spriteUrl === definition.spriteUrl &&
          existing.definition.rows === rows && existing.definition.columns === columns) {
        existing.definition = { ...definition, rows, columns, frameCount };
        existing.mesh.scale.setScalar(Math.max(0.25, Math.min(12, definition.scale || 1)));
        continue;
      }
      if (existing) {
        this.root.remove(existing.mesh);
        existing.mesh.geometry.dispose();
        existing.material.dispose();
        existing.texture.dispose();
        this.entries.delete(definition.id);
      }

      const texture = this.loader.load(
        definition.spriteUrl,
        () => { if (!this.disposed) texture.needsUpdate = true; },
        undefined,
        (error) => console.error('Falha ao carregar sprite do mundo:', definition.name, error),
      );
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.magFilter = THREE.NearestFilter;
      texture.minFilter = THREE.NearestMipmapNearestFilter;
      texture.wrapS = THREE.RepeatWrapping;
      texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.set(1 / columns, 1 / rows);
      texture.generateMipmaps = true;

      const material = new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        alphaTest: 0.08,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.8), material);
      mesh.scale.setScalar(Math.max(0.25, Math.min(12, definition.scale || 1)));
      mesh.renderOrder = definition.kind === 'item' ? 4 : 3;
      this.root.add(mesh);
      this.entries.set(definition.id, {
        definition: { ...definition, rows, columns, frameCount },
        texture,
        material,
        mesh,
      });
    }
  }

  update(elapsed: number, camera: THREE.Camera, location: LocationId, region: RegionId) {
    const cameraPosition = camera.position;
    for (const entry of this.entries.values()) {
      const asset = entry.definition;
      const visible = asset.location === location && (location !== 'overworld' || asset.region === region);
      entry.mesh.visible = visible;
      if (!visible) continue;

      const totalFrames = Math.max(1, asset.frameCount);
      const frame = totalFrames > 1 ? Math.floor(elapsed * Math.max(0, asset.fps || 0)) % totalFrames : 0;
      const column = frame % asset.columns;
      const row = Math.floor(frame / asset.columns);
      entry.texture.offset.set(column / asset.columns, 1 - (row + 1) / asset.rows);
      entry.mesh.position.set(asset.x, groundHeightAt(asset.x, asset.z, location) + asset.scale * 0.9, asset.z);
      entry.mesh.rotation.set(0, Math.atan2(cameraPosition.x - asset.x, cameraPosition.z - asset.z), 0);
    }
  }

  dispose() {
    this.disposed = true;
    for (const entry of this.entries.values()) {
      this.root.remove(entry.mesh);
      entry.mesh.geometry.dispose();
      entry.material.dispose();
      entry.texture.dispose();
    }
    this.entries.clear();
  }
}
