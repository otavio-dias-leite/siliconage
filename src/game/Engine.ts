import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MeadowAudio } from './Audio';
import {
  DASH_COOLDOWN,
  createInitialPlayerState,
  groundHeightAt,
  normalizeAngle,
  resolveSpriteDirection,
  stepPlayerPhysics,
} from './ChibiPhysics';
import { buildContinentWorld, type ContinentWorld } from './ContinentWorld';
import {
  createLayeredChibiActor,
  loadSharedLayeredAtlas,
  type LayeredChibiActor,
} from './LayeredChibiActor';
import { createSlimeWorldSystem, type SlimeWorldSystem } from './SlimeSystem';
import {
  REGIONS,
  cameraModeFromDistance,
  detectRegionAt,
  isInInfiniteSea,
  isInsideArrivalVehicle,
} from './WorldRegions';
import { createWorldTexturePack, type WorldTexturePack } from './WorldTextures';
import type {
  ArmorId,
  CameraMode,
  CharacterAppearance,
  CharacterSlotData,
  GamePhase,
  HudState,
  MovementInput,
  PlayerState,
  RegionId,
  RemotePlayerPresence,
  SpriteDirection,
  WeaponId,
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

interface RemoteActorEntry {
  actor: LayeredChibiActor;
  state: PlayerState;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetFacing: number;
  appearance: CharacterAppearance;
  characterName: string;
  lastSeenMs: number;
}

const CAMERA_MODE_TARGETS: Record<CameraMode, { dist: number; pitch: number }> = {
  first: { dist: 0.4, pitch: 0.04 },
  third: { dist: 10.6, pitch: 0.28 },
  tactical: { dist: 23.5, pitch: 0.88 },
};

export interface CharacterLiveSnapshot {
  region: RegionId;
  level: number;
  xp: number;
  slimesDefeated: number;
  posX: number;
  posY: number;
  posZ: number;
  facingAngle: number;
  animState: PlayerState['animState'];
  appearance: CharacterAppearance;
  characterName: string;
}

export class SiliconAgeEngine {
  private container: HTMLElement;
  private onHudUpdate: (hud: HudState) => void;
  private onProgressChange?: (snapshot: CharacterLiveSnapshot) => void;
  private onOpenWorldMap?: () => void;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private keyLight: THREE.DirectionalLight;
  private sceneBgColor = new THREE.Color(REGIONS.meadow.skyHex);
  private sceneFogColor = new THREE.Color(REGIONS.meadow.fogHex);
  private targetBgColor = new THREE.Color(REGIONS.meadow.skyHex);
  private targetFogColor = new THREE.Color(REGIONS.meadow.fogHex);

  private textures: WorldTexturePack;
  private world: ContinentWorld;
  private slimes: SlimeWorldSystem;
  private localActor: LayeredChibiActor;
  private remoteActors = new Map<string, RemoteActorEntry>();
  private audio = new MeadowAudio();

  // Character & progression state
  private player: PlayerState = createInitialPlayerState(
    REGIONS.meadow.spawnX,
    REGIONS.meadow.spawnZ,
    REGIONS.meadow.spawnFacing,
  );
  private phase: GamePhase = 'title';
  private characterName = 'Viajante';
  private level = 1;
  private xp = 0;
  private slimesDefeated = 0;
  private currentRegion: RegionId = 'meadow';
  private appearance: CharacterAppearance = {
    hairTone: 'obsidian',
    eyeTone: 'crimson',
    armorId: 'none',
    weaponId: 'gothic_sword',
  };
  private isOnlineMode = false;

  // Camera state (First-Person / Third-Person / Tactical + Pointer Lock)
  private cameraMode: CameraMode = 'third';
  private cameraYaw = 0;
  private targetCameraYaw = 0;
  private cameraDist = CAMERA_MODE_TARGETS.third.dist;
  private targetCameraDist = CAMERA_MODE_TARGETS.third.dist;
  private cameraPitch = CAMERA_MODE_TARGETS.third.pitch;
  private targetCameraPitch = CAMERA_MODE_TARGETS.third.pitch;
  private fpPitch = 0.02;
  private targetFpPitch = 0.02;
  private mouseSensitivity = 1.0;
  private pointerLocked = false;
  private camLookTarget = new THREE.Vector3(0, 2.0, -1.2);
  private camShakeTrauma = 0;

  // Input state (keyboard + mouse game mode + fallback drag + mobile touch)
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
  private readonly maxParticles = 72;
  private particles: PuffParticle[] = [];
  private particleCursor = 0;
  private particleMesh: THREE.InstancedMesh;
  private particleGeo: THREE.BufferGeometry;
  private particleMat: THREE.MeshBasicMaterial;
  private readonly _dummy = new THREE.Object3D();
  private readonly _color = new THREE.Color();
  private readonly _desiredCamPos = new THREE.Vector3();
  private readonly _fpLookAt = new THREE.Vector3();

  // Loop & lifecycle
  private disposed = false;
  private frameId = 0;
  private lastTimeMs = performance.now();
  private elapsed = 0;
  private hudEmitAccum = 0;
  private lastDirection: SpriteDirection = 'S';
  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    onHudUpdate: (hud: HudState) => void,
    options?: {
      onProgressChange?: (snapshot: CharacterLiveSnapshot) => void;
      onOpenWorldMap?: () => void;
    },
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onProgressChange = options?.onProgressChange;
    this.onOpenWorldMap = options?.onOpenWorldMap;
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
    this.renderer.toneMappingExposure = 1.03;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'game-canvas');
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = this.sceneBgColor;
    this.scene.fog = new THREE.Fog(this.sceneFogColor.getHex(), 72, 230);

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.12, 680);
    this.camera.position.set(0, 5.2, 11.4);
    this.camera.lookAt(0, 1.8, 0);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight(0x9bd4ff, 0x5d8d40, 1.15);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(0xfff1d2, 2.05);
    this.keyLight.position.set(22, 32, 18);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 90;
    const d = 28;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.025;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    // Preload layered character atlas immediately so title showcase & creator are crisp
    void loadSharedLayeredAtlas();

    // Build 4-region 3D world with 360° Infinite Ocean, vehicles, slimes & layered local player!
    this.textures = createWorldTexturePack(this.renderer.capabilities.getMaxAnisotropy());
    this.world = buildContinentWorld(this.textures);
    this.scene.add(this.world.root);

    this.slimes = createSlimeWorldSystem(this.textures.contactShadow);
    this.scene.add(this.slimes.root);

    this.localActor = createLayeredChibiActor(this.textures.contactShadow);
    this.scene.add(this.localActor.group);

    // Pre-allocate pooled 2.5D dust/splash/hit particles
    this.particleGeo = new THREE.DodecahedronGeometry(0.18, 0);
    this.particleMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.88,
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

    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    // Title showcase starts cleanly on the sunlit meadow clearing in front of the train
    this.player = createInitialPlayerState(0, 9.5, 0);
    this.camLookTarget.set(0, this.player.y + 1.35, 9.5);
    this.localActor.update(
      this.player,
      'S',
      this.camera,
      groundHeightAt(this.player.x, this.player.z),
      this.appearance,
      true,
    );
    this.emitHud();

    this.lastTimeMs = performance.now();
    this.tick();
  }

  private bindEvents() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    document.addEventListener('pointerlockerror', this.onPointerLockError);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('wheel', this.onWheel, { passive: false });
    dom.addEventListener('contextmenu', this.onContextMenu);
    dom.addEventListener('webglcontextlost', this.onContextLost);
  }

  private onContextMenu = (e: MouseEvent) => e.preventDefault();
  private onContextLost = (e: Event) => e.preventDefault();

  private onPointerLockChange = () => {
    const locked = document.pointerLockElement === this.renderer.domElement;
    this.pointerLocked = locked;
    if (locked) {
      this.draggingCamera = false;
    }
    this.emitHud();
  };

  private onPointerLockError = () => {
    this.pointerLocked = false;
    this.emitHud();
  };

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

  private isTypingInInput(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (this.isTypingInInput(e.target)) return;
    const code = e.code;

    if (this.phase === 'playing' || this.phase === 'paused') {
      if (code === 'KeyP') {
        e.preventDefault();
        this.togglePause();
        return;
      }
      if (code === 'Escape' && !this.pointerLocked) {
        e.preventDefault();
        this.togglePause();
        return;
      }
    }

    if (this.phase !== 'playing') return;

    if (code === 'KeyM') {
      e.preventDefault();
      this.exitMouseLock();
      this.onOpenWorldMap?.();
      return;
    }

    if (!this.keys.has(code)) {
      if (code === 'Space') {
        e.preventDefault();
        this.jumpQueued = true;
      } else if (code === 'KeyE' || code === 'ControlLeft' || code === 'ControlRight') {
        this.dashQueued = true;
      } else if (code === 'KeyJ' || code === 'KeyF') {
        this.attackQueued = true;
      } else if (code === 'KeyC') {
        this.cycleCameraMode();
      } else if (code === 'Tab') {
        e.preventDefault();
        if (this.pointerLocked) this.exitMouseLock();
        else this.requestMouseLock();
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

  /**
   * Mouse Game Mode (Pointer Lock):
   * Clicking the game canvas locks the mouse pointer so moving the mouse orbits/aims freely
   * with NO screen borders and NO click-hold required! Clicking while locked attacks directly!
   */
  public requestMouseLock() {
    if (this.phase !== 'playing') return;
    const dom = this.renderer.domElement;
    if (document.pointerLockElement === dom) return;
    try {
      const res = dom.requestPointerLock?.() as unknown as Promise<void> | undefined;
      if (res && typeof res.catch === 'function') {
        res.catch(() => {});
      }
    } catch {
      // Headless or sandboxed iframes cleanly fall back to drag-look
    }
  }

  public exitMouseLock() {
    if (document.pointerLockElement === this.renderer.domElement) {
      try {
        document.exitPointerLock?.();
      } catch {
        // Ignore
      }
    }
  }

  private onPointerDown = (e: PointerEvent) => {
    this.audio.unlock();
    if (this.phase !== 'playing') return;

    // If Pointer Lock is already active, left click attacks immediately!
    if (this.pointerLocked) {
      if (e.button === 0) {
        this.attackQueued = true;
      } else if (e.button === 2) {
        this.dashQueued = true;
      }
      return;
    }

    // Mouse Game Mode engagement on desktop mouse click
    if (e.pointerType === 'mouse' && e.button === 0) {
      this.requestMouseLock();
    }

    // Seamless fallback drag-look when pointer lock isn't engaged (e.g. touch / sandbox)
    this.draggingCamera = true;
    this.dragStartX = e.clientX;
    this.dragStartY = e.clientY;
    this.dragMoved = false;
  };

  /**
   * Raw unlimited mouse movement handler when Pointer Lock ("Modo Jogo para Mouse") is active!
   * Zero screen edge limits, zero click-and-drag required!
   */
  private onMouseMove = (e: MouseEvent) => {
    if (!this.pointerLocked || this.phase !== 'playing') return;
    // Clamp extreme synthetic spikes from pointer lock transitions
    const dx = THREE.MathUtils.clamp(e.movementX || 0, -180, 180);
    const dy = THREE.MathUtils.clamp(e.movementY || 0, -180, 180);
    const sens = 0.0028 * this.mouseSensitivity;

    this.targetCameraYaw -= dx * sens;
    if (this.cameraMode === 'first') {
      this.targetFpPitch = THREE.MathUtils.clamp(
        this.targetFpPitch - dy * sens * 0.85,
        -0.78,
        0.78,
      );
    } else {
      this.targetCameraPitch = THREE.MathUtils.clamp(
        this.targetCameraPitch + dy * sens * 0.72,
        0.12,
        1.15,
      );
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (this.pointerLocked || !this.draggingCamera || this.phase !== 'playing') return;
    const dx = e.clientX - this.dragStartX;
    const dy = e.clientY - this.dragStartY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      this.dragMoved = true;
    }
    if (this.dragMoved) {
      const sens = 0.006 * this.mouseSensitivity;
      this.targetCameraYaw -= dx * sens;
      if (this.cameraMode === 'first') {
        this.targetFpPitch = THREE.MathUtils.clamp(
          this.targetFpPitch - dy * sens * 0.7,
          -0.78,
          0.78,
        );
      } else {
        this.targetCameraPitch = THREE.MathUtils.clamp(
          this.targetCameraPitch + dy * sens * 0.65,
          0.12,
          1.15,
        );
      }
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    if (!this.draggingCamera) return;
    this.draggingCamera = false;
    if (this.phase === 'playing' && !this.dragMoved && e.button === 0) {
      this.attackQueued = true;
    }
  };

  /**
   * Continuous Mouse Wheel Zoom across ALL 3 camera modes:
   *  <= 2.75 -> 1ª Pessoa (First-Person with held weapon viewmodel!)
   *  2.75 .. 16.5 -> 3ª Pessoa
   *  >= 16.5 -> Tática (Strategic top-down overview)
   */
  private onWheel = (e: WheelEvent) => {
    if (this.phase !== 'playing') return;
    e.preventDefault();
    const nextDist = THREE.MathUtils.clamp(this.targetCameraDist + e.deltaY * 0.015, 0.2, 34.0);
    this.targetCameraDist = nextDist;
    const nextMode = cameraModeFromDistance(nextDist);
    if (nextMode !== this.cameraMode) {
      this.cameraMode = nextMode;
      if (nextMode === 'tactical') {
        this.targetCameraPitch = Math.max(this.targetCameraPitch, 0.78);
      } else if (nextMode === 'third') {
        this.targetCameraPitch = THREE.MathUtils.clamp(this.targetCameraPitch, 0.16, 0.56);
      }
      this.emitHud();
    }
  };

  private handleResize() {
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  public setPhase(phase: GamePhase) {
    this.phase = phase;
    document.body.dataset.state = phase;
    this.keys.clear();
    this.draggingCamera = false;
    if (phase !== 'playing') {
      this.exitMouseLock();
    } else {
      this.audio.unlock();
    }
    this.emitHud();
  }

  public togglePause() {
    if (this.phase !== 'playing' && this.phase !== 'paused') return;
    this.setPhase(this.phase === 'playing' ? 'paused' : 'playing');
  }

  public loadCharacterIntoWorld(slot: CharacterSlotData, spawnInVehicle: boolean) {
    this.audio.unlock();
    this.characterName = slot.name || 'Viajante';
    this.level = Math.max(1, slot.level || 1);
    this.xp = Math.max(0, slot.xp || 0);
    this.slimesDefeated = Math.max(0, slot.slimesDefeated || 0);
    this.appearance = {
      hairTone: slot.hairTone || 'obsidian',
      eyeTone: slot.eyeTone || 'crimson',
      armorId: slot.armorId || 'none',
      weaponId: slot.weaponId || 'none',
    };

    const region = REGIONS[slot.region] || REGIONS.meadow;
    this.currentRegion = region.id;

    const sx = spawnInVehicle ? region.spawnX : slot.posX;
    const sz = spawnInVehicle ? region.spawnZ : slot.posZ;
    this.player = createInitialPlayerState(sx, sz, region.spawnFacing);
    this.camLookTarget.set(this.player.x, this.player.y + 1.35, this.player.z);

    // Orient camera cleanly on the OPEN doorway & ramp side looking straight into the vehicle cabin!
    this.cameraYaw = 0.22;
    this.targetCameraYaw = 0.22;
    this.setCameraMode('third');
    this.setPhase('playing');
    this.emitHud();
  }

  public teleportToRegion(regionId: RegionId) {
    const region = REGIONS[regionId] || REGIONS.meadow;
    this.currentRegion = region.id;
    this.player = createInitialPlayerState(region.spawnX, region.spawnZ, region.spawnFacing);
    this.camLookTarget.set(this.player.x, this.player.y + 1.35, this.player.z);
    this.cameraYaw = 0.22;
    this.targetCameraYaw = 0.22;
    this.setPhase('playing');
    this.onProgressChange?.(this.getCurrentCharacterSnapshot());
    this.emitHud();
  }

  public setEquipment(armorId: ArmorId, weaponId: WeaponId) {
    this.appearance = {
      ...this.appearance,
      armorId,
      weaponId,
    };
    this.onProgressChange?.(this.getCurrentCharacterSnapshot());
    this.emitHud();
  }

  public setCameraMode(mode: CameraMode) {
    this.cameraMode = mode;
    const cfg = CAMERA_MODE_TARGETS[mode];
    this.targetCameraDist = cfg.dist;
    if (mode === 'first') {
      this.targetFpPitch = 0.02;
    } else {
      this.targetCameraPitch = cfg.pitch;
    }
    this.emitHud();
  }

  public cycleCameraMode() {
    const order: CameraMode[] = ['third', 'first', 'tactical'];
    const next = order[(order.indexOf(this.cameraMode) + 1) % order.length];
    this.setCameraMode(next);
  }

  public setMouseSensitivity(val: number) {
    this.mouseSensitivity = THREE.MathUtils.clamp(val, 0.3, 2.5);
  }

  public setOnlineMode(online: boolean) {
    this.isOnlineMode = online;
    this.emitHud();
  }

  public toggleMute() {
    this.audio.unlock();
    this.audio.toggleMute();
    this.emitHud();
  }

  public setMuted(m: boolean) {
    this.audio.setMuted(m);
    this.emitHud();
  }

  public getCurrentCharacterSnapshot(): CharacterLiveSnapshot {
    return {
      region: this.currentRegion,
      level: this.level,
      xp: this.xp,
      slimesDefeated: this.slimesDefeated,
      posX: this.player.x,
      posY: this.player.y,
      posZ: this.player.z,
      facingAngle: this.player.facingAngle,
      animState: this.player.animState,
      appearance: { ...this.appearance },
      characterName: this.characterName,
    };
  }

  /**
   * Syncs live remote online players from Firestore `world_presence` into the shared 3D continent!
   */
  public updateRemotePlayers(remotes: RemotePlayerPresence[]) {
    const seen = new Set<string>();
    const now = performance.now();

    for (const rp of remotes) {
      seen.add(rp.uid);
      let entry = this.remoteActors.get(rp.uid);
      if (!entry) {
        const actor = createLayeredChibiActor(this.textures.contactShadow, rp.characterName);
        this.scene.add(actor.group);
        const state = createInitialPlayerState(rp.x, rp.z, rp.facingAngle);
        state.y = rp.y;
        state.animState = rp.animState;
        entry = {
          actor,
          state,
          targetX: rp.x,
          targetY: rp.y,
          targetZ: rp.z,
          targetFacing: rp.facingAngle,
          appearance: {
            hairTone: rp.hairTone,
            eyeTone: rp.eyeTone,
            armorId: rp.armorId,
            weaponId: rp.weaponId,
          },
          characterName: rp.characterName,
          lastSeenMs: now,
        };
        this.remoteActors.set(rp.uid, entry);
      } else {
        entry.targetX = rp.x;
        entry.targetY = rp.y;
        entry.targetZ = rp.z;
        entry.targetFacing = rp.facingAngle;
        entry.state.animState = rp.animState;
        entry.appearance = {
          hairTone: rp.hairTone,
          eyeTone: rp.eyeTone,
          armorId: rp.armorId,
          weaponId: rp.weaponId,
        };
        if (entry.characterName !== rp.characterName) {
          entry.characterName = rp.characterName;
          entry.actor.setNameTag(rp.characterName);
        }
        entry.lastSeenMs = now;
      }
    }

    // Remove departed players cleanly
    for (const [uid, entry] of this.remoteActors.entries()) {
      if (!seen.has(uid)) {
        this.scene.remove(entry.actor.group);
        entry.actor.dispose();
        this.remoteActors.delete(uid);
      }
    }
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
    const vehicle = isInsideArrivalVehicle(this.player.x, this.player.z);
    const inSea = isInInfiniteSea(this.player.x, this.player.z);
    const attackProgress =
      this.player.animState === 'attack'
        ? Math.min(
            1,
            Math.max(
              0,
              1 - this.player.attackTimer / Math.max(0.01, this.player.attackDuration),
            ),
          )
        : -1;
    const isMoving =
      this.player.animState === 'walk' ||
      this.player.animState === 'run' ||
      this.player.animState === 'dash';

    this.onHudUpdate({
      phase: this.phase,
      characterName: this.characterName,
      level: this.level,
      xp: this.xp,
      xpToNext: this.level * 100,
      slimesDefeated: this.slimesDefeated,
      region: this.currentRegion,
      regionName: inSea ? 'Mar Infinito' : REGIONS[this.currentRegion].name,
      inVehicle: vehicle.inVehicle,
      vehicleLabel: vehicle.label,
      inInfiniteSea: inSea,
      pointerLocked: this.pointerLocked,
      animState: this.player.animState,
      direction: this.lastDirection,
      cameraMode: this.cameraMode,
      armorId: this.appearance.armorId,
      weaponId: this.appearance.weaponId,
      attackProgress,
      isMoving,
      muted: this.audio.isMuted(),
      dashReadyPct: Math.round(
        (1 - Math.min(1, this.player.dashCooldown / DASH_COOLDOWN)) * 100,
      ),
      onlinePlayersCount: this.remoteActors.size + 1,
      isOnlineMode: this.isOnlineMode,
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

  private updateRemoteActors(dt: number) {
    for (const entry of this.remoteActors.values()) {
      entry.state.animTime += dt;
      const dx = entry.targetX - entry.state.x;
      const dz = entry.targetZ - entry.state.z;
      const moveDist = Math.hypot(dx, dz);
      const lerpAlpha = 1 - Math.exp(-9 * dt);
      entry.state.x += dx * lerpAlpha;
      entry.state.y += (entry.targetY - entry.state.y) * lerpAlpha;
      entry.state.z += dz * lerpAlpha;
      const diff = normalizeAngle(entry.targetFacing - entry.state.facingAngle);
      entry.state.facingAngle = normalizeAngle(entry.state.facingAngle + diff * lerpAlpha);
      if (moveDist > 0.05) {
        entry.state.gaitPhase = (entry.state.gaitPhase + moveDist * 1.4) % (Math.PI * 2);
      }
      const dir = resolveSpriteDirection(entry.state.facingAngle, this.cameraYaw);
      const gy = groundHeightAt(entry.state.x, entry.state.z);
      entry.actor.update(entry.state, dir, this.camera, gy, entry.appearance, true);
    }
  }

  private tick = () => {
    if (this.disposed) return;

    const now = performance.now();
    const dt = Math.min((now - this.lastTimeMs) / 1000, 0.05);
    this.lastTimeMs = now;

    if (this.phase !== 'paused') {
      this.elapsed += dt;
      this.world.update(this.elapsed, dt);

      if (this.phase !== 'playing') {
        // Scenic living diorama showcase behind Title / Auth / Character / Map overlays!
        this.player.animTime += dt;
        this.player.facingAngle = 0;
        this.player.animState = 'idle';
        const groundY = groundHeightAt(this.player.x, this.player.z);
        this.player.y = groundY;

        const swayYaw = Math.sin(this.elapsed * 0.25) * 0.22;
        this.cameraYaw = swayYaw;
        const dist = 10.2;
        const pitch = 0.16;
        this.camera.position.set(
          this.player.x + Math.sin(swayYaw) * dist - 1.5,
          groundY + 1.4 + Math.sin(pitch) * dist,
          this.player.z + Math.cos(swayYaw) * dist,
        );
        this.camera.lookAt(this.player.x - 1.3, groundY + 1.8, this.player.z - 2.0);

        this.lastDirection = resolveSpriteDirection(this.player.facingAngle, this.cameraYaw);
        this.localActor.update(
          this.player,
          this.lastDirection,
          this.camera,
          groundY,
          this.appearance,
          true,
        );
        this.slimes.update(dt, this.elapsed, this.camera);
      } else {
        const input = this.readMovementInput();

        // In 1st-person mode, keep player facing directly along look direction so attacks land ahead!
        if (this.cameraMode === 'first') {
          this.player.facingAngle = normalizeAngle(this.cameraYaw + Math.PI);
        }

        const events = stepPlayerPhysics(this.player, input, this.cameraYaw, dt);

        // Imperceptible Infinite Ocean radial treadmill shift — move camera & particles in exact lockstep!
        if (events.wrapDx !== 0 || events.wrapDz !== 0) {
          this.camLookTarget.x += events.wrapDx;
          this.camLookTarget.z += events.wrapDz;
          this.camera.position.x += events.wrapDx;
          this.camera.position.z += events.wrapDz;
          for (const p of this.particles) {
            if (p.active) {
              p.x += events.wrapDx;
              p.z += events.wrapDz;
            }
          }
        }

        const groundY = groundHeightAt(this.player.x, this.player.z);
        const inSea = isInInfiniteSea(this.player.x, this.player.z);

        // Smooth regional sky & fog mood transitions across the 4 biomes + open sea!
        const nextReg = detectRegionAt(this.player.x, this.player.z);
        if (nextReg !== this.currentRegion) {
          this.currentRegion = nextReg;
          this.onProgressChange?.(this.getCurrentCharacterSnapshot());
        }
        const regDef = REGIONS[this.currentRegion];
        this.targetBgColor.setHex(inSea ? 0x6ec3ee : regDef.skyHex);
        this.targetFogColor.setHex(inSea ? 0xa9def4 : regDef.fogHex);
        this.sceneBgColor.lerp(this.targetBgColor, Math.min(1, dt * 1.8));
        this.sceneFogColor.lerp(this.targetFogColor, Math.min(1, dt * 1.8));
        (this.scene.fog as THREE.Fog).color.copy(this.sceneFogColor);

        // Synchronized 2.5D Juice & Combat against Elemental Slimes!
        if (events.footstep) {
          this.audio.playFootstep(this.player.animState === 'run');
          this.spawnBurst(
            this.player.x,
            groundY,
            this.player.z,
            inSea ? 4 : this.player.animState === 'run' ? 4 : 2,
            inSea ? 0xbef5ff : 0xeef5d8,
            inSea ? 2.1 : 1.6,
            0.55,
          );
        }
        if (events.jumped) {
          this.audio.playJump();
          this.spawnBurst(
            this.player.x,
            groundY,
            this.player.z,
            6,
            inSea ? 0x93e9ff : 0xd9f2b4,
            2.4,
            0.72,
          );
        }
        if (events.landed) {
          this.audio.playLand();
          this.camShakeTrauma = Math.min(1, this.camShakeTrauma + 0.2);
          this.spawnBurst(
            this.player.x,
            groundY,
            this.player.z,
            8,
            inSea ? 0xb5f3ff : 0xded6b8,
            2.8,
            0.78,
          );
        }
        if (events.dashed) {
          this.audio.playDash();
          this.camShakeTrauma = Math.min(1, this.camShakeTrauma + 0.26);
          this.spawnBurst(this.player.x, this.player.y + 0.5, this.player.z, 10, 0xef4444, 3.6, 0.78);
        }
        if (events.attacked) {
          this.audio.playSlash(this.player.attackCombo);
          this.camShakeTrauma = Math.min(
            1,
            this.camShakeTrauma + (this.player.attackCombo === 3 ? 0.34 : 0.16),
          );
          const damage =
            this.appearance.weaponId === 'silicon_blade'
              ? 2
              : this.appearance.weaponId === 'gothic_sword'
                ? 1.5
                : 1;
          const reach = this.appearance.weaponId === 'none' ? 2.6 : 3.6;
          const combat = this.slimes.applyPlayerAttack(
            this.player.x,
            this.player.z,
            this.player.facingAngle,
            damage,
            reach,
          );
          if (combat.hits > 0) {
            this.camShakeTrauma = Math.min(1, this.camShakeTrauma + 0.25);
            for (const hp of combat.hitPositions) {
              this.spawnBurst(hp.x, hp.y, hp.z, 9, hp.colorHex, 4.2, 0.52);
            }
          }
          if (combat.defeated > 0) {
            this.slimesDefeated += combat.defeated;
            this.xp += combat.defeated * 35;
            while (this.xp >= this.level * 100) {
              this.xp -= this.level * 100;
              this.level++;
            }
            this.onProgressChange?.(this.getCurrentCharacterSnapshot());
          } else {
            const sx = this.player.x + Math.sin(this.player.facingAngle) * 1.35;
            const sz = this.player.z + Math.cos(this.player.facingAngle) * 1.35;
            this.spawnBurst(
              sx,
              this.player.y + 0.85,
              sz,
              5,
              this.appearance.weaponId === 'silicon_blade' ? 0x22d3ee : 0xdc2626,
              3.4,
              0.28,
            );
          }
        }

        // Smooth frame-rate independent camera damping
        this.cameraYaw = THREE.MathUtils.damp(this.cameraYaw, this.targetCameraYaw, 14, dt);
        this.cameraDist = THREE.MathUtils.damp(this.cameraDist, this.targetCameraDist, 9, dt);
        this.cameraPitch = THREE.MathUtils.damp(this.cameraPitch, this.targetCameraPitch, 9, dt);
        this.fpPitch = THREE.MathUtils.damp(this.fpPitch, this.targetFpPitch, 14, dt);

        // Decaying trauma^2 camera micro-shake
        this.camShakeTrauma = Math.max(0, this.camShakeTrauma - dt * 2.4);
        const shake = this.camShakeTrauma * this.camShakeTrauma * 0.22;

        if (this.cameraMode === 'first') {
          // FIRST-PERSON VIEW: Eye height + gentle walk head-bob + weapon shown in right-hand HUD overlay!
          const isMoving =
            this.player.animState === 'walk' || this.player.animState === 'run';
          const bobY = isMoving ? Math.sin(this.player.gaitPhase * 2) * 0.055 : 0;
          const eyeY = this.player.y + 1.56 + bobY;
          this._desiredCamPos.set(this.player.x, eyeY, this.player.z);
          if (shake > 0.001) {
            this._desiredCamPos.x += (Math.random() - 0.5) * shake * 0.6;
            this._desiredCamPos.y += (Math.random() - 0.5) * shake * 0.6;
          }
          const fwdX = -Math.sin(this.cameraYaw) * Math.cos(this.fpPitch);
          const fwdY = Math.sin(this.fpPitch);
          const fwdZ = -Math.cos(this.cameraYaw) * Math.cos(this.fpPitch);
          this._fpLookAt.set(
            this._desiredCamPos.x + fwdX * 12,
            this._desiredCamPos.y + fwdY * 12,
            this._desiredCamPos.z + fwdZ * 12,
          );
          this.camera.position.copy(this._desiredCamPos);
          this.camera.lookAt(this._fpLookAt);
          this.camLookTarget.set(this.player.x, this.player.y + 1.35, this.player.z);
        } else {
          // THIRD-PERSON & TACTICAL MODES
          const lookX = THREE.MathUtils.damp(this.camLookTarget.x, this.player.x, 11, dt);
          const lookY = THREE.MathUtils.damp(this.camLookTarget.y, this.player.y + 1.28, 10, dt);
          const lookZ = THREE.MathUtils.damp(this.camLookTarget.z, this.player.z, 11, dt);
          this.camLookTarget.set(lookX, lookY, lookZ);

          const horiz = Math.cos(this.cameraPitch) * this.cameraDist;
          const vert = Math.sin(this.cameraPitch) * this.cameraDist;
          const cx = this.camLookTarget.x + Math.sin(this.cameraYaw) * horiz;
          const cz = this.camLookTarget.z + Math.cos(this.cameraYaw) * horiz;

          this._desiredCamPos.set(
            cx,
            Math.max(groundHeightAt(cx, cz) + 1.15, this.camLookTarget.y + vert),
            cz,
          );
          if (shake > 0.001) {
            this._desiredCamPos.x += (Math.random() - 0.5) * shake;
            this._desiredCamPos.y += (Math.random() - 0.5) * shake;
          }
          this.camera.position.copy(this._desiredCamPos);
          this.camera.lookAt(this.camLookTarget);
        }

        this.keyLight.position.set(this.player.x + 20, this.player.y + 30, this.player.z + 18);
        this.keyLight.target.position.set(this.player.x, this.player.y, this.player.z);

        this.lastDirection = resolveSpriteDirection(this.player.facingAngle, this.cameraYaw);
        // Hide local 3P billboard in First-Person mode so we see cleanly through the hero's eyes!
        this.localActor.update(
          this.player,
          this.lastDirection,
          this.camera,
          groundY,
          this.appearance,
          this.cameraMode !== 'first',
        );

        this.slimes.update(dt, this.elapsed, this.camera);
        this.updateRemoteActors(dt);
      }

      this.updateParticles(dt);

      // Throttled HUD sync (~15Hz during attacks for ultra-crisp 1P sword slash overlay, ~10Hz normally)
      const emitInterval = this.player.animState === 'attack' || this.cameraMode === 'first' ? 0.04 : 0.1;
      this.hudEmitAccum += dt;
      if (this.hudEmitAccum >= emitInterval) {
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
    this.exitMouseLock();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();

    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    document.removeEventListener('pointerlockerror', this.onPointerLockError);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('wheel', this.onWheel);
    dom.removeEventListener('contextmenu', this.onContextMenu);
    dom.removeEventListener('webglcontextlost', this.onContextLost);

    for (const entry of this.remoteActors.values()) {
      entry.actor.dispose();
    }
    this.remoteActors.clear();

    this.particleGeo.dispose();
    this.particleMat.dispose();
    this.localActor.dispose();
    this.slimes.dispose();
    this.world.dispose();
    this.textures.dispose();
    this.renderer.dispose();

    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
