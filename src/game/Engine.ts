import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MeadowAudio } from './Audio';
import {
  DASH_COOLDOWN,
  createInitialPlayerState,
  groundHeightAt,
  resolveSpriteDirection,
  stepPlayerPhysics,
} from './ChibiPhysics';
import { createChibiSpriteActor, type ChibiSpriteActor } from './ChibiSpriteRenderer';
import { buildGrassFieldWorld, type GrassFieldWorld } from './GrassFieldWorld';
import { createWorldTexturePack, type WorldTexturePack } from './WorldTextures';
import type {
  CameraPreset,
  GamePhase,
  HudState,
  MovementInput,
  PlayerState,
  SpriteDirection,
} from './types';

function detectSoftwareWebGL(): boolean {
  const probe = document.createElement('canvas');
  const gl = probe.getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param) || '');
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

interface PuffParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  baseScale: number;
  colorHex: number;
}

const CAMERA_PRESETS: Record<CameraPreset, { dist: number; pitch: number }> = {
  standard: { dist: 11.4, pitch: 0.30 },
  close: { dist: 7.2, pitch: 0.19 },
  overview: { dist: 16.8, pitch: 0.54 },
};

export class ChibiFieldEngine {
  private container: HTMLElement;
  private onHudUpdate: (hud: HudState) => void;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private keyLight: THREE.DirectionalLight;

  private textures: WorldTexturePack;
  private world: GrassFieldWorld;
  private chibi: ChibiSpriteActor;
  private audio = new MeadowAudio();

  private player: PlayerState = createInitialPlayerState();
  private phase: GamePhase = 'title';
  private cameraPreset: CameraPreset = 'standard';

  // Camera orbit & smooth follow state
  private cameraYaw = 0;
  private targetCameraYaw = 0;
  private cameraDist = CAMERA_PRESETS.standard.dist;
  private targetCameraDist = CAMERA_PRESETS.standard.dist;
  private cameraPitch = CAMERA_PRESETS.standard.pitch;
  private targetCameraPitch = CAMERA_PRESETS.standard.pitch;
  private camLookTarget = new THREE.Vector3(0, 1.2, 0);
  private camShakeTrauma = 0;

  // Input state (unified keyboard + touch + pointer drag)
  private keys = new Set<string>();
  private jumpQueued = false;
  private dashQueued = false;
  private attackQueued = false;
  private touchMoveX = 0;
  private touchMoveZ = 0;
  private touchSprint = false;
  private touchJumpHeld = false;

  private draggingCamera = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragMoved = false;

  // Zero-GC Pooled Particle Ring Buffer
  private readonly maxParticles = 64;
  private particles: PuffParticle[] = [];
  private particleCursor = 0;
  private particleMesh: THREE.InstancedMesh;
  private particleGeo: THREE.BufferGeometry;
  private particleMat: THREE.MeshBasicMaterial;
  private readonly _dummy = new THREE.Object3D();
  private readonly _color = new THREE.Color();
  private readonly _desiredCamPos = new THREE.Vector3();

  // Loop & lifecycle
  private disposed = false;
  private frameId = 0;
  private lastTimeMs = performance.now();
  private elapsed = 0;
  private hudEmitAccum = 0;
  private lastDirection: SpriteDirection = 'S';
  private resizeObserver: ResizeObserver;

  constructor(container: HTMLElement, onHudUpdate: (hud: HudState) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'game-canvas');
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9bd2ee);
    this.scene.fog = new THREE.Fog(0xbde0f2, 52, 150);

    // Classic 2.5D diorama telephoto perspective (38 deg FOV)
    this.camera = new THREE.PerspectiveCamera(38, width / height, 0.25, 260);
    this.camera.position.set(0, 4.6, 9.6);
    this.camera.lookAt(0, 1.15, 0);

    // Procedural Studio/Daylight IBL (same lighting intensities across GPU & software WebGL)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    pmrem.dispose();

    // Warm Golden Sun Key Light + Cool Sky / Meadow-Green Hemisphere Fill
    const hemi = new THREE.HemisphereLight(0x9bd4ff, 0x5d8d40, 1.15);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(0xfff1d2, 2.05);
    this.keyLight.position.set(18, 28, 16);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 75;
    const d = 24;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.025;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    // Build hand-painted textures, 3D low-poly meadow, and illustrated 2D Chibi actor!
    this.textures = createWorldTexturePack(this.renderer.capabilities.getMaxAnisotropy());
    this.world = buildGrassFieldWorld(this.textures);
    this.scene.add(this.world.root);

    this.chibi = createChibiSpriteActor(this.textures.contactShadow);
    this.scene.add(this.chibi.group);

    // Pre-allocate pooled 2.5D dust/grass/slash particles
    this.particleGeo = new THREE.DodecahedronGeometry(0.18, 0);
    this.particleMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
    });
    this.particleMesh = new THREE.InstancedMesh(
      this.particleGeo,
      this.particleMat,
      this.maxParticles,
    );
    this.particleMesh.frustumCulled = false;
    for (let i = 0; i < this.maxParticles; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 1,
        maxAge: 1,
        baseScale: 0,
        colorHex: 0xffffff,
      });
      this._dummy.position.set(0, -100, 0);
      this._dummy.scale.setScalar(0);
      this._dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, this._dummy.matrix);
      this.particleMesh.setColorAt(i, this._color.setHex(0xffffff));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.particleMesh);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind events
    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    // Initial sprite paint & HUD emission
    this.chibi.update(this.player, 'S', this.camera, groundHeightAt(0, 0));
    this.emitHud();

    // Start loop (paced cleanly via afterDraw on software WebGL, 60fps rAF on GPU)
    this.lastTimeMs = performance.now();
    this.tick();
  }

  private bindEvents() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('wheel', this.onWheel, { passive: false });
    dom.addEventListener('contextmenu', this.onContextMenu);
    dom.addEventListener('webglcontextlost', this.onContextLost);
  }

  private onContextMenu = (e: MouseEvent) => e.preventDefault();
  private onContextLost = (e: Event) => e.preventDefault();

  private onWindowBlur = () => {
    this.keys.clear();
    this.touchJumpHeld = false;
    this.draggingCamera = false;
  };

  private onVisibilityChange = () => {
    if (document.hidden) {
      this.keys.clear();
      this.draggingCamera = false;
    }
  };

  private onKeyDown = (e: KeyboardEvent) => {
    const code = e.code;

    if (this.phase === 'title') {
      if (code === 'Enter' || code === 'Space') {
        e.preventDefault();
        this.startGame();
      }
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      e.preventDefault();
      this.togglePause();
      return;
    }

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (this.phase !== 'playing') return;

    if (!this.keys.has(code)) {
      if (code === 'Space') {
        e.preventDefault();
        this.jumpQueued = true;
      } else if (code === 'KeyE' || code === 'ControlLeft' || code === 'ControlRight') {
        this.dashQueued = true;
      } else if (code === 'KeyJ' || code === 'KeyF') {
        this.attackQueued = true;
      } else if (code === 'KeyC') {
        this.cycleCameraPreset();
      }
    }

    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }
    this.keys.add(code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onPointerDown = (e: PointerEvent) => {
    this.audio.unlock();
    if (this.phase !== 'playing') return;
    this.draggingCamera = true;
    this.dragStartX = e.clientX;
    this.dragStartY = e.clientY;
    this.dragMoved = false;
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.draggingCamera || this.phase !== 'playing') return;
    const dx = e.clientX - this.dragStartX;
    const dy = e.clientY - this.dragStartY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      this.dragMoved = true;
    }
    if (this.dragMoved) {
      this.targetCameraYaw -= dx * 0.0065;
      this.targetCameraPitch = THREE.MathUtils.clamp(
        this.targetCameraPitch + dy * 0.004,
        0.18,
        0.82,
      );
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    if (!this.draggingCamera) return;
    this.draggingCamera = false;
    // Quick left click without dragging triggers crisp 2D sword slash combo!
    if (this.phase === 'playing' && !this.dragMoved && e.button === 0) {
      this.attackQueued = true;
    }
  };

  private onWheel = (e: WheelEvent) => {
    if (this.phase !== 'playing') return;
    e.preventDefault();
    this.targetCameraDist = THREE.MathUtils.clamp(
      this.targetCameraDist + e.deltaY * 0.01,
      6.4,
      20.0,
    );
  };

  private handleResize() {
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  public startGame() {
    this.audio.unlock();
    this.phase = 'playing';
    document.body.dataset.state = 'playing';
    this.keys.clear();
    this.jumpQueued = false;
    this.dashQueued = false;
    this.attackQueued = false;
    // Reset camera smoothly behind/facing the character for joyful open-field exploration
    this.targetCameraYaw = 0;
    this.applyCameraPreset(this.cameraPreset);
    this.emitHud();
  }

  public togglePause() {
    if (this.phase === 'title') return;
    this.phase = this.phase === 'playing' ? 'paused' : 'playing';
    document.body.dataset.state = this.phase;
    this.keys.clear();
    this.emitHud();
  }

  public returnToTitle() {
    this.phase = 'title';
    document.body.dataset.state = 'title';
    this.keys.clear();
    this.resetPosition();
    this.emitHud();
  }

  public resetPosition() {
    this.player = createInitialPlayerState();
    this.targetCameraYaw = 0;
    this.cameraYaw = 0;
    this.applyCameraPreset('standard');
    this.emitHud();
  }

  public applyCameraPreset(preset: CameraPreset) {
    this.cameraPreset = preset;
    const cfg = CAMERA_PRESETS[preset];
    this.targetCameraDist = cfg.dist;
    this.targetCameraPitch = cfg.pitch;
    this.emitHud();
  }

  public cycleCameraPreset() {
    const order: CameraPreset[] = ['standard', 'close', 'overview'];
    const next = order[(order.indexOf(this.cameraPreset) + 1) % order.length];
    this.applyCameraPreset(next);
  }

  public rotateCameraStep(deltaYaw: number) {
    this.targetCameraYaw += deltaYaw;
  }

  public toggleMute() {
    this.audio.unlock();
    this.audio.toggleMute();
    this.emitHud();
  }

  // Mobile Touch Controls Bridge
  public setTouchMove(x: number, z: number, sprint: boolean) {
    this.touchMoveX = x;
    this.touchMoveZ = z;
    this.touchSprint = sprint;
  }

  public triggerTouchJump(pressed: boolean) {
    this.audio.unlock();
    if (pressed) this.jumpQueued = true;
    this.touchJumpHeld = pressed;
  }

  public triggerTouchDash() {
    this.audio.unlock();
    this.dashQueued = true;
  }

  public triggerTouchAttack() {
    this.audio.unlock();
    this.attackQueued = true;
  }

  private spawnBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    colorHex: number,
    speed: number,
    baseScale: number,
  ) {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % this.maxParticles;
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.45 + Math.random() * 0.75);
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 0.35;
      p.y = y + 0.1 + Math.random() * 0.25;
      p.z = z + (Math.random() - 0.5) * 0.35;
      p.vx = Math.cos(ang) * spd;
      p.vy = 1.2 + Math.random() * 2.2;
      p.vz = Math.sin(ang) * spd;
      p.age = 0;
      p.maxAge = 0.36 + Math.random() * 0.28;
      p.baseScale = baseScale * (0.7 + Math.random() * 0.65);
      p.colorHex = colorHex;
    }
  }

  private updateParticles(dt: number) {
    for (let i = 0; i < this.maxParticles; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        this._dummy.position.set(0, -100, 0);
        this._dummy.scale.setScalar(0);
        this._dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, this._dummy.matrix);
        continue;
      }
      p.vy -= 5.4 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const life = 1 - p.age / p.maxAge;
      this._dummy.position.set(p.x, p.y, p.z);
      this._dummy.rotation.set(p.age * 4, p.age * 3, 0);
      this._dummy.scale.setScalar(p.baseScale * life);
      this._dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, this._dummy.matrix);
      this.particleMesh.setColorAt(i, this._color.setHex(p.colorHex));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
  }

  private readMovementInput(): MovementInput {
    let moveX = this.touchMoveX;
    let moveZ = this.touchMoveZ;

    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ -= 1;

    const sprint =
      this.touchSprint ||
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight');

    const input: MovementInput = {
      moveX: THREE.MathUtils.clamp(moveX, -1, 1),
      moveZ: THREE.MathUtils.clamp(moveZ, -1, 1),
      sprint,
      jumpPressed: this.jumpQueued,
      jumpHeld: this.keys.has('Space') || this.touchJumpHeld,
      dashPressed: this.dashQueued,
      attackPressed: this.attackQueued,
    };

    this.jumpQueued = false;
    this.dashQueued = false;
    this.attackQueued = false;
    return input;
  }

  private emitHud() {
    this.onHudUpdate({
      phase: this.phase,
      zoneName: 'Campo Aberto',
      animState: this.player.animState,
      direction: this.lastDirection,
      cameraPreset: this.cameraPreset,
      muted: this.audio.isMuted(),
      dashReadyPct: Math.round(
        (1 - Math.min(1, this.player.dashCooldown / DASH_COOLDOWN)) * 100,
      ),
      playerX: Math.round(this.player.x),
      playerZ: Math.round(this.player.z),
    });
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;

    const now = performance.now();
    const dt = Math.min((now - this.lastTimeMs) / 1000, 0.05);
    this.lastTimeMs = now;

    if (this.phase !== 'paused') {
      this.elapsed += dt;
      this.world.update(this.elapsed, dt);

      if (this.phase === 'title') {
        // Gentle living diorama showcase on Title Screen: chibi breathes & blinks in sunlit field!
        this.player.animTime += dt;
        this.player.facingAngle = 0;
        this.player.animState = 'idle';
        const groundY = groundHeightAt(this.player.x, this.player.z);
        this.player.y = groundY;

        // Scenic gentle sway camera framing chibi on right-center with vibrant sky & hills behind!
        const swayYaw = Math.sin(this.elapsed * 0.28) * 0.22;
        this.cameraYaw = swayYaw;
        const dist = 8.4;
        const pitch = 0.14;
        this.camera.position.set(
          Math.sin(swayYaw) * dist - 1.35,
          groundY + 1.35 + Math.sin(pitch) * dist,
          Math.cos(swayYaw) * dist,
        );
        this.camera.lookAt(-1.25, groundY + 1.65, 0);

        this.lastDirection = resolveSpriteDirection(this.player.facingAngle, this.cameraYaw);
        this.chibi.update(this.player, this.lastDirection, this.camera, groundY);
      } else if (this.phase === 'playing') {
        const input = this.readMovementInput();
        const events = stepPlayerPhysics(this.player, input, this.cameraYaw, dt);
        const groundY = groundHeightAt(this.player.x, this.player.z);

        // Synchronized 2.5D Juice: dust puffs, grass petals, camera micro-shake & procedural foley!
        if (events.footstep) {
          this.audio.playFootstep(this.player.animState === 'run');
          this.spawnBurst(
            this.player.x,
            groundY,
            this.player.z,
            this.player.animState === 'run' ? 4 : 2,
            0xeef5d8,
            1.6,
            0.55,
          );
        }
        if (events.jumped) {
          this.audio.playJump();
          this.spawnBurst(this.player.x, groundY, this.player.z, 6, 0xd9f2b4, 2.4, 0.72);
        }
        if (events.landed) {
          this.audio.playLand();
          this.camShakeTrauma = Math.min(1, this.camShakeTrauma + 0.22);
          this.spawnBurst(this.player.x, groundY, this.player.z, 9, 0xded6b8, 3.0, 0.8);
        }
        if (events.dashed) {
          this.audio.playDash();
          this.camShakeTrauma = Math.min(1, this.camShakeTrauma + 0.28);
          this.spawnBurst(this.player.x, this.player.y + 0.5, this.player.z, 10, 0xef4444, 3.6, 0.78);
        }
        if (events.attacked) {
          this.audio.playSlash(this.player.attackCombo);
          this.camShakeTrauma = Math.min(
            1,
            this.camShakeTrauma + (this.player.attackCombo === 3 ? 0.36 : 0.16),
          );
          const sx = this.player.x + Math.sin(this.player.facingAngle) * 1.35;
          const sz = this.player.z + Math.cos(this.player.facingAngle) * 1.35;
          this.spawnBurst(sx, this.player.y + 0.85, sz, 6, 0xdc2626, 3.6, 0.28);
        }

        // Smooth camera damping (frame-rate independent!)
        this.cameraYaw = THREE.MathUtils.damp(this.cameraYaw, this.targetCameraYaw, 9, dt);
        this.cameraDist = THREE.MathUtils.damp(this.cameraDist, this.targetCameraDist, 8, dt);
        this.cameraPitch = THREE.MathUtils.damp(this.cameraPitch, this.targetCameraPitch, 8, dt);

        const lookX = THREE.MathUtils.damp(this.camLookTarget.x, this.player.x, 10, dt);
        const lookY = THREE.MathUtils.damp(this.camLookTarget.y, this.player.y + 1.25, 9, dt);
        const lookZ = THREE.MathUtils.damp(this.camLookTarget.z, this.player.z, 10, dt);
        this.camLookTarget.set(lookX, lookY, lookZ);

        const horiz = Math.cos(this.cameraPitch) * this.cameraDist;
        const vert = Math.sin(this.cameraPitch) * this.cameraDist;

        this._desiredCamPos.set(
          this.camLookTarget.x + Math.sin(this.cameraYaw) * horiz,
          Math.max(
            groundHeightAt(
              this.camLookTarget.x + Math.sin(this.cameraYaw) * horiz,
              this.camLookTarget.z + Math.cos(this.cameraYaw) * horiz,
            ) + 1.2,
            this.camLookTarget.y + vert,
          ),
          this.camLookTarget.z + Math.cos(this.cameraYaw) * horiz,
        );

        // Decaying trauma^2 camera micro-shake
        this.camShakeTrauma = Math.max(0, this.camShakeTrauma - dt * 2.4);
        const shake = this.camShakeTrauma * this.camShakeTrauma * 0.24;
        if (shake > 0.001) {
          this._desiredCamPos.x += (Math.random() - 0.5) * shake;
          this._desiredCamPos.y += (Math.random() - 0.5) * shake;
        }

        this.camera.position.copy(this._desiredCamPos);
        this.camera.lookAt(this.camLookTarget);

        // Keep tight sun shadow frustum centered around player
        this.keyLight.position.set(this.player.x + 18, this.player.y + 28, this.player.z + 16);
        this.keyLight.target.position.set(this.player.x, this.player.y, this.player.z);

        // Resolve 8-direction chibi sprite relative to camera azimuth & repaint 2D animation!
        this.lastDirection = resolveSpriteDirection(this.player.facingAngle, this.cameraYaw);
        this.chibi.update(this.player, this.lastDirection, this.camera, groundY);
      }

      this.updateParticles(dt);

      // Throttled HUD sync (~8 Hz — zero 60Hz React thrashing!)
      this.hudEmitAccum += dt;
      if (this.hudEmitAccum >= 0.12) {
        this.hudEmitAccum = 0;
        this.emitHud();
      }
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();

    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('wheel', this.onWheel);
    dom.removeEventListener('contextmenu', this.onContextMenu);
    dom.removeEventListener('webglcontextlost', this.onContextLost);

    this.particleGeo.dispose();
    this.particleMat.dispose();
    this.chibi.dispose();
    this.world.dispose();
    this.textures.dispose();
    this.renderer.dispose();

    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
