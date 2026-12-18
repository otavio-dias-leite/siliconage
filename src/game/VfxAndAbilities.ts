import * as THREE from 'three';

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  gravity: number;
}

export interface ProjectileSlot {
  active: boolean;
  fromPlayer: boolean;
  homing: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  damage: number;
  life: number;
  radius: number;
  mesh: THREE.Mesh;
}

interface ShockwaveSlot {
  active: boolean;
  age: number;
  duration: number;
  maxRadius: number;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
}

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

export class PooledVfxSystem {
  private readonly maxParticles = 240;
  private particles: ParticleSlot[] = [];
  private particleCursor = 0;
  private instanced: THREE.InstancedMesh;

  public projectiles: ProjectileSlot[] = [];
  private shockwaves: ShockwaveSlot[] = [];
  private group = new THREE.Group();

  constructor(scene: THREE.Scene) {
    // 1. Pooled Instanced Pixel-Cube Particles (Zero GC in render loop!)
    const geo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.instanced = new THREE.InstancedMesh(geo, mat, this.maxParticles);
    this.instanced.frustumCulled = false;

    for (let i = 0; i < this.maxParticles; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        scale: 0,
        gravity: 0,
      });
      _dummy.position.set(0, -100, 0);
      _dummy.scale.setScalar(0);
      _dummy.updateMatrix();
      this.instanced.setMatrixAt(i, _dummy.matrix);
      this.instanced.setColorAt(i, _color.setHex(0x22d3ee));
    }
    this.instanced.instanceMatrix.needsUpdate = true;
    if (this.instanced.instanceColor) this.instanced.instanceColor.needsUpdate = true;
    this.group.add(this.instanced);

    // 2. Pooled Projectiles (Enxame nanorobots + Technomancer bolts)
    const projGeo = new THREE.OctahedronGeometry(0.24, 0);
    for (let i = 0; i < 24; i++) {
      const pMat = new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.95,
      });
      const mesh = new THREE.Mesh(projGeo, pMat);
      mesh.visible = false;
      this.group.add(mesh);
      this.projectiles.push({
        active: false,
        fromPlayer: true,
        homing: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        damage: 0,
        life: 0,
        radius: 0.5,
        mesh,
      });
    }

    // 3. Pooled Shockwave Rings (Ruptura / Boss slam / Parry burst)
    const ringGeo = new THREE.RingGeometry(0.75, 1.0, 28);
    for (let i = 0; i < 8; i++) {
      const rMat = new THREE.MeshBasicMaterial({
        color: 0xa855f7,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(ringGeo, rMat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      this.group.add(mesh);
      this.shockwaves.push({
        active: false,
        age: 0,
        duration: 0.5,
        maxRadius: 6,
        mesh,
        mat: rMat,
      });
    }

    scene.add(this.group);
  }

  public spawnBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    colorHex: number,
    speed = 5,
    gravity = -8,
    scale = 1,
    life = 0.55,
  ): void {
    _color.setHex(colorHex);
    for (let i = 0; i < count; i++) {
      const slot = this.particles[this.particleCursor];
      const idx = this.particleCursor;
      this.particleCursor = (this.particleCursor + 1) % this.maxParticles;

      const angle = Math.random() * Math.PI * 2;
      const elev = (Math.random() - 0.2) * speed;
      const spd = (0.4 + Math.random() * 0.8) * speed;

      slot.active = true;
      slot.x = x + (Math.random() - 0.5) * 0.4;
      slot.y = y + (Math.random() - 0.5) * 0.4;
      slot.z = z + (Math.random() - 0.5) * 0.4;
      slot.vx = Math.cos(angle) * spd;
      slot.vy = elev + 1.8;
      slot.vz = Math.sin(angle) * spd;
      slot.life = life * (0.7 + Math.random() * 0.5);
      slot.maxLife = slot.life;
      slot.scale = scale * (0.75 + Math.random() * 0.6);
      slot.gravity = gravity;

      this.instanced.setColorAt(idx, _color);
    }
    if (this.instanced.instanceColor) {
      this.instanced.instanceColor.needsUpdate = true;
    }
  }

  public spawnShockwave(
    x: number,
    y: number,
    z: number,
    maxRadius: number,
    colorHex: number,
    duration = 0.48,
  ): void {
    const slot = this.shockwaves.find((s) => !s.active) || this.shockwaves[0];
    slot.active = true;
    slot.age = 0;
    slot.duration = duration;
    slot.maxRadius = maxRadius;
    slot.mat.color.setHex(colorHex);
    slot.mat.opacity = 0.9;
    slot.mesh.position.set(x, y + 0.08, z);
    slot.mesh.scale.setScalar(0.3);
    slot.mesh.visible = true;
  }

  public spawnProjectile(opts: {
    fromPlayer: boolean;
    homing: boolean;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    damage: number;
    colorHex: number;
    life?: number;
    radius?: number;
  }): void {
    const slot = this.projectiles.find((p) => !p.active);
    if (!slot) return;
    slot.active = true;
    slot.fromPlayer = opts.fromPlayer;
    slot.homing = opts.homing;
    slot.x = opts.x;
    slot.y = opts.y;
    slot.z = opts.z;
    slot.vx = opts.vx;
    slot.vy = opts.vy;
    slot.vz = opts.vz;
    slot.damage = opts.damage;
    slot.life = opts.life ?? 2.6;
    slot.radius = opts.radius ?? 0.55;
    (slot.mesh.material as THREE.MeshBasicMaterial).color.setHex(opts.colorHex);
    slot.mesh.position.set(opts.x, opts.y, opts.z);
    slot.mesh.visible = true;
  }

  public update(dt: number): void {
    let dirtyParticles = false;
    for (let i = 0; i < this.maxParticles; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      dirtyParticles = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _dummy.position.set(0, -100, 0);
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        this.instanced.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const t = Math.max(0, p.life / p.maxLife);
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(p.life * 4, p.life * 6, 0);
      _dummy.scale.setScalar(p.scale * t);
      _dummy.updateMatrix();
      this.instanced.setMatrixAt(i, _dummy.matrix);
    }
    if (dirtyParticles) {
      this.instanced.instanceMatrix.needsUpdate = true;
    }

    for (let i = 0; i < this.shockwaves.length; i++) {
      const sw = this.shockwaves[i];
      if (!sw.active) continue;
      sw.age += dt;
      const progress = sw.age / sw.duration;
      if (progress >= 1) {
        sw.active = false;
        sw.mesh.visible = false;
        continue;
      }
      const easeOut = 1 - Math.pow(1 - progress, 3);
      sw.mesh.scale.setScalar(0.3 + sw.maxRadius * easeOut);
      sw.mat.opacity = 0.85 * (1 - progress);
    }
  }

  public clearProjectiles(): void {
    for (const p of this.projectiles) {
      p.active = false;
      p.mesh.visible = false;
    }
  }

  public dispose(): void {
    this.instanced.geometry.dispose();
    (this.instanced.material as THREE.Material).dispose();
    for (const p of this.projectiles) {
      p.mesh.geometry.dispose();
      (p.mesh.material as THREE.Material).dispose();
    }
    for (const s of this.shockwaves) {
      s.mesh.geometry.dispose();
      s.mat.dispose();
    }
  }
}
