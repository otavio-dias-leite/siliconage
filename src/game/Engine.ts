import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MeadowAudio } from './Audio';
import { beaconPrompt, nextBeaconColor } from './Beacon';
import {
  DASH_COOLDOWN,
  GAIT_RAD_PER_UNIT,
  createInitialPlayerState,
  groundHeightAt,
  normalizeAngle,
  resolveSpriteDirection,
  stepPlayerPhysics,
} from './ChibiPhysics';
import { buildContinentWorld, type ContinentWorld } from './ContinentWorld';
import { ARMOR_SHOP_PRICE, HELD_ITEMS } from './ItemCatalog';
import {
  loadSharedLayeredAtlas,
  type LayeredChibiActor,
} from './LayeredChibiActor';
// Estrutura 3D: player e outros players são o personagem base 3D chibi SD
// rigado. O ator 2D em camadas fica guardado no código, sem render principal.
import { ObjectWorld, createObjectPlayerActor, commonParticleTexture } from './ObjectWorld';
import { OBJECTS, StorageBox, playPoker, clampCameraPitch, INTERIOR_ORIGIN, EXTERIOR_RETURN } from './Objects';
import { createNpcWorldSystem, type NpcWorldSystem } from './NpcSystem';
import { createSlimeWorldSystem, type SlimeWorldSystem } from './SlimeSystem';
import {
  BEACON_PALETTE,
  INTERIORS,
  PLAZA_BEACON,
  REGIONS,
  detectRegionAt,
  findNearbyNpc,
  findNearbyPortal,
  getInteriorForRegion,
  getLocationLabel,
  isInInfiniteSea,
  isInsideArrivalVehicle,
  isNearPlazaBeacon,
  type NearbyPortalInfo,
} from './WorldRegions';
import { createLiving, respawnInSec, type LivingState } from './Living';
import { createWorldTexturePack, type WorldTexturePack } from './WorldTextures';
import { zoneAt } from './WorldZones';
import { WorldContentSystem, type WorldSpriteAsset } from './WorldContentSystem';
import { createAlphaWorldSystem, type AlphaWorldSystem } from './AlphaWorldSystem';
import {
  createDecorationWorldSystem,
  type DecorationWorldSystem,
} from './DecorationSystem';
import {
  applyWitnessHostility,
  groupTurnedMessage,
  type DestructionEvent,
  type GroupId,
} from './Groups';
import { tickSurvival, eatMeat } from './alpha/survival';
import { isEmptyNatureStage } from './WorldStage';
import { direction8WithHysteresis } from './Direction8';
import { criticallyDamped, damp, dampFactor, movingWithHysteresis } from './Smoothing';
import {
  createNatureGround,
  NATURE_FOG_HEX,
  NATURE_SKY_HEX,
  type NatureGround,
} from './NatureGround';
import { SADDLE } from './alpha/entities';
import type {
  ActivePrompt,
  ArmorId,
  BeaconColorId,
  CameraMode,
  CharacterAppearance,
  CharacterSlotData,
  GamePhase,
  HeldItemId,
  HudState,
  LocationId,
  MovementInput,
  PlayerState,
  QuestState,
  RegionId,
  RemotePlayerPresence,
  SpriteDirection,
  WorldActionEvent,
  WorldEventKind,
  WorldGlobalState,
  WorldSlimeSyncState,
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
  uid: string;
  actor: LayeredChibiActor;
  state: PlayerState;
  location: LocationId;
  region: RegionId;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetFacing: number;
  appearance: CharacterAppearance;
  characterName: string;
  lastSeenMs: number;
  /** Estimated velocity (units/s) used to extrapolate between ~1s presence updates. */
  velX: number;
  velZ: number;
  lastTargetChangeMs: number;
  lastDirection: SpriteDirection;
}

/** Remote avatars are hidden/removed if no presence update arrives for this long. */
const REMOTE_EXPIRE_MS = 20_000;
/** Maximum time a remote avatar is extrapolated past its last known position. */
const REMOTE_EXTRAPOLATE_MAX_S = 1.4;

const CAMERA_MODE_TARGETS: Record<CameraMode, { dist: number; pitch: number }> = {
  first: { dist: 0.4, pitch: 0.04 },
  third: { dist: 11.2, pitch: 0.28 },
  tactical: { dist: 23.5, pitch: 0.88 },
  topdown: { dist: 30, pitch: 1.38 },
  // Padrão do Otávio: vista de horizonte sempre, inclusive andando
  // para cima. Tileset top-down fica guardado, sem usar.
  horizon: { dist: 11.2, pitch: 0.28 },
};
const CAMERA_HORIZON = { dist: 11.2, pitch: 0.28 };

/**
 * Iluminação/fog por região (polimento): cada bioma tem clima próprio e
 * a transição interpola — magma avermelhado e fechado, praia clara,
 * montanha fria, interior quente e aconchegante.
 */
const REGION_LIGHTING: Record<
  RegionId | 'interior' | 'sea',
  { hemiSky: number; hemiGround: number; hemiInt: number; key: number; keyInt: number; fogNear: number; fogFar: number }
> = {
  meadow: { hemiSky: 0x9bd4ff, hemiGround: 0x5d8d40, hemiInt: 1.15, key: 0xfff1d2, keyInt: 2.05, fogNear: 72, fogFar: 230 },
  magma: { hemiSky: 0xff9a66, hemiGround: 0x4a1f16, hemiInt: 0.95, key: 0xffb37a, keyInt: 1.7, fogNear: 44, fogFar: 165 },
  mountains: { hemiSky: 0xbfe3ff, hemiGround: 0x8fa8b8, hemiInt: 1.25, key: 0xffffff, keyInt: 2.2, fogNear: 80, fogFar: 250 },
  beach: { hemiSky: 0xa8e2ff, hemiGround: 0xd8c49a, hemiInt: 1.3, key: 0xfff6da, keyInt: 2.3, fogNear: 78, fogFar: 240 },
  sea: { hemiSky: 0xa8e2ff, hemiGround: 0x7fb8c9, hemiInt: 1.25, key: 0xfff6da, keyInt: 2.25, fogNear: 90, fogFar: 260 },
  interior: { hemiSky: 0xffd9a8, hemiGround: 0x3a2a22, hemiInt: 0.85, key: 0xffc98a, keyInt: 1.25, fogNear: 30, fogFar: 120 },
};

export interface CharacterLiveSnapshot {
  region: RegionId;
  location: LocationId;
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

export interface WorldImpactPayload {
  kind: WorldEventKind;
  region: RegionId;
  location: LocationId;
  x: number;
  z: number;
  message: string;
  accentHex: string;
  nextGlobal?: {
    beaconColor: BeaconColorId;
    totalSlimesSlain: number;
    tavernCheersCount: number;
    lastActionText: string;
  };
}

export class SiliconAgeEngine {
  private container: HTMLElement;
  private onHudUpdate: (hud: HudState) => void;
  private onProgressChange?: (snapshot: CharacterLiveSnapshot) => void;
  private onOpenWorldMap?: () => void;
  private onSlimesChanged?: (slimes: WorldSlimeSyncState[]) => void;
  private onWorldImpact?: (impact: WorldImpactPayload) => void;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private readonly _lightTmp = new THREE.Color();
  private sceneBgColor = new THREE.Color(REGIONS.meadow.skyHex);
  private sceneFogColor = new THREE.Color(REGIONS.meadow.fogHex);
  private targetBgColor = new THREE.Color(REGIONS.meadow.skyHex);
  private targetFogColor = new THREE.Color(REGIONS.meadow.fogHex);

  private textures: WorldTexturePack;
  private natureGround: NatureGround | null = null;
  private world: ContinentWorld;
  private slimes: SlimeWorldSystem;
  private npcs: NpcWorldSystem;
  private worldContent: WorldContentSystem;
  private alphaWorld: AlphaWorldSystem;
  private decorations: DecorationWorldSystem;
  private objectWorld: ObjectWorld | null = null;
  private storage = new StorageBox();
  private questKills = 0;
  /** Materiais de decoração destruída (madeira/pedra/cristal), na sessão. */
  private materials = { madeira: 0, pedra: 0, cristal: 0 };
  /** Grupos que já se voltaram contra o player nesta sessão. */
  private hostileGroups = new Set<GroupId>();
  private localActor: LayeredChibiActor;
  private remoteActors = new Map<string, RemoteActorEntry>();
  private audio = new MeadowAudio();

  // Character, Location, Inventory, Quest & Shared Online World State
  private localUid = 'guest';
  private location: LocationId = 'overworld';
  private player: PlayerState = createInitialPlayerState(0, 12.5, 0, 'overworld');
  private phase: GamePhase = 'title';
  private characterName = 'Viajante';
  private level = 1;
  private xp = 0;
  private hp = 85;
  private maxHp = 100;
  // Player vivo/matável: morte -> queda -> respawn na Vila com HP cheio.
  private playerLiving: LivingState = createLiving('player', 100);
  private isDead = false;
  private deathFallT = 0;
  private invulnerableUntilMs = 0;
  private lastDamageAtMs = 0;
  private gold = 65;
  private slimesDefeated = 0;
  private currentRegion: RegionId = 'meadow';
  private appearance: CharacterAppearance = {
    hairTone: 'obsidian',
    eyeTone: 'crimson',
    armorId: 'none',
    weaponId: 'gothic_sword',
  };
  private ownedItems: HeldItemId[] = ['none', 'gothic_sword'];
  private ownedArmor = false;
  // Alpha 1.0: survival, montaria e quests inatas
  private hunger = 100;
  private meat = 1;
  private ownedSaddle = false;
  private mounted = false;
  private claimedInnateQuests = new Set<string>();
  private isOnlineMode = false;

  private quest: QuestState = {
    id: 'slime_hunt',
    title: 'Caçada aos Slimes',
    targetCount: 3,
    progress: 0,
    accepted: false,
    completed: false,
    rewardGold: 80,
    rewardXp: 100,
  };

  private worldGlobal: WorldGlobalState = {
    beaconColor: 'cyan',
    totalSlimesSlain: 0,
    tavernCheersCount: 0,
    lastHeroUid: '',
    lastHeroName: 'Mundo',
    lastActionText: 'O Farol Silícico aguarda os viajantes.',
    updatedAtMs: Date.now(),
  };
  private worldFeed: WorldActionEvent[] = [];
  private seenWorldEventIds = new Set<string>();

  // Interactive Doorway Portal, NPC Dialogue & Fade Transition state
  private nearbyPortal: NearbyPortalInfo | null = null;
  private nearbyPrompt: ActivePrompt | null = null;
  private activeNpcId: string | null = null;
  private transitionFade = 0;
  private pendingTeleport: {
    location: LocationId;
    x: number;
    z: number;
    region: RegionId;
    facing: number;
  } | null = null;
  private toastText: string | null = null;
  private toastTimer = 0;
  private toastAccentHex: string | null = null;
  private toastKey = 0;
  /** Aviso de fome baixa já mostrado (histerese até comer). */
  private hungerWarned = false;

  // Camera state
  private cameraMode: CameraMode = 'horizon';
  private cameraYaw = 0;
  private targetCameraYaw = 0;
  private cameraDist = CAMERA_HORIZON.dist;
  private targetCameraDist = CAMERA_HORIZON.dist;
  private cameraPitch = CAMERA_HORIZON.pitch;
  private targetCameraPitch = CAMERA_HORIZON.pitch;
  private fpPitch = 0.02;
  private targetFpPitch = 0.02;
  private mouseSensitivity = 1.0;
  private pointerLocked = false;
  private camLookTarget = new THREE.Vector3(0, 2.0, 12.5);
  private camVel = new THREE.Vector3();
  private physicsAccum = 0;
  private camShakeTrauma = 0;

  // Input state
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
  private readonly maxParticles = 84;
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
      onSlimesChanged?: (slimes: WorldSlimeSyncState[]) => void;
      onWorldImpact?: (impact: WorldImpactPayload) => void;
    },
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onProgressChange = options?.onProgressChange;
    this.onOpenWorldMap = options?.onOpenWorldMap;
    this.onSlimesChanged = options?.onSlimesChanged;
    this.onWorldImpact = options?.onWorldImpact;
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
    this.camera.position.set(0, 5.2, 22.0);
    this.camera.lookAt(0, 2.0, 6.0);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    pmrem.dispose();

    this.hemiLight = new THREE.HemisphereLight(0x9bd4ff, 0x5d8d40, 1.15);
    this.scene.add(this.hemiLight);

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
    // Rim light suave: contorno luminoso no personagem chibi 3D.
    const rimLight = new THREE.DirectionalLight(0xbfe0ff, 0.85);
    rimLight.position.set(-18, 14, -22);
    this.scene.add(rimLight);

    void loadSharedLayeredAtlas();

    this.textures = createWorldTexturePack(this.renderer.capabilities.getMaxAnisotropy());
    // Estágio vazio (decisão do Otávio, aos poucos): só chão de natureza
    // + player. Os sistemas abaixo são construídos (código intacto p/
    // adicionar um por um depois), mas NÃO entram na cena neste estágio.
    const emptyStage = isEmptyNatureStage();
    if (emptyStage) {
      this.sceneBgColor.setHex(NATURE_SKY_HEX);
      this.sceneFogColor.setHex(NATURE_FOG_HEX);
      this.targetBgColor.setHex(NATURE_SKY_HEX);
      this.targetFogColor.setHex(NATURE_FOG_HEX);
      const fog = this.scene.fog as THREE.Fog;
      fog.color.setHex(NATURE_FOG_HEX);
      fog.near = 55;
      fog.far = 210;
      this.natureGround = createNatureGround(
        this.renderer.capabilities.getMaxAnisotropy(),
      );
      this.scene.add(this.natureGround.root);
    }
    this.world = buildContinentWorld(this.textures);
    if (!emptyStage) this.scene.add(this.world.root);

    this.slimes = createSlimeWorldSystem(this.textures.contactShadow);
    if (!emptyStage) this.scene.add(this.slimes.root);

    this.npcs = createNpcWorldSystem(this.textures.contactShadow);
    if (!emptyStage) this.scene.add(this.npcs.root);
    this.worldContent = new WorldContentSystem();
    if (!emptyStage) this.scene.add(this.worldContent.root);

    this.alphaWorld = createAlphaWorldSystem(this.textures.contactShadow);
    if (!emptyStage) this.scene.add(this.alphaWorld.root);

    this.decorations = createDecorationWorldSystem(this.textures.contactShadow);
    if (!emptyStage) this.scene.add(this.decorations.root);

    this.objectWorld = new ObjectWorld(this.textures.contactShadow);
    this.scene.add(this.objectWorld.root);
    this.localActor = createObjectPlayerActor(this.textures.contactShadow);
    this.scene.add(this.localActor.group);

    // Pre-allocate pooled particles
    this.particleGeo = new THREE.PlaneGeometry(0.42, 0.42);
    this.particleMat = new THREE.MeshBasicMaterial({
      color: 0xffffff, map: commonParticleTexture(),
      transparent: true, opacity: 0.88, depthWrite: false, side: THREE.DoubleSide,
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

    // Título: o player no campo de natureza (estágio vazio), enquadrado
    // à direita p/ o menu à esquerda respirar.
    this.location = 'overworld';
    this.player = createInitialPlayerState(0, 0, 0, 'overworld');
    this.camLookTarget.set(0, this.player.y + 1.4, 0);
    this.camVel.set(0, 0, 0);
    this.localActor.update(
      this.player,
      'S',
      this.camera,
      groundHeightAt(this.player.x, this.player.z, 'overworld'),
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
    if (locked) this.draggingCamera = false;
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

    if (this.activeNpcId) {
      if (code === 'Escape') {
        e.preventDefault();
        this.closeNpcDialogue();
      }
      return;
    }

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
      if (code === 'KeyE') {
        e.preventDefault();
        this.interactNearby();
        return;
      } else if (code === 'Space') {
        e.preventDefault();
        this.jumpQueued = true;
      } else if (code === 'KeyQ' || code === 'ControlLeft' || code === 'ControlRight') {
        this.dashQueued = true;
      } else if (code === 'KeyJ' || code === 'KeyF') {
        this.attackQueued = true;
      } else if (code === 'Tab') {
        e.preventDefault();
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

  public requestMouseLock() {
    if (this.phase !== 'playing' || this.activeNpcId) return;
    const dom = this.renderer.domElement;
    if (document.pointerLockElement === dom) return;
    try {
      const res = dom.requestPointerLock?.() as unknown as Promise<void> | undefined;
      if (res && typeof res.catch === 'function') res.catch(() => {});
    } catch {
      // Headless / sandbox fallback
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
    if (this.phase !== 'playing' || this.activeNpcId) return;

    if (this.pointerLocked) {
      if (e.button === 0) this.attackQueued = true;
      else if (e.button === 2) this.dashQueued = true;
      return;
    }

    this.draggingCamera = true;
    this.dragStartX = e.clientX;
    this.dragStartY = e.clientY;
    this.dragMoved = false;
  };

  private onMouseMove = (_e: MouseEvent) => {
    // Câmera fixa (horizonte/top-down ao subir): mouse não gira a vista.
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.draggingCamera || this.phase !== 'playing' || this.activeNpcId) {
      return;
    }
    // Só registra arrasto (clique x arrasto); câmera não gira.
    const dx = e.clientX - this.dragStartX;
    const dy = e.clientY - this.dragStartY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) this.dragMoved = true;
  };

  private onPointerUp = (e: PointerEvent) => {
    if (!this.draggingCamera) return;
    this.draggingCamera = false;
    if (this.phase === 'playing' && !this.activeNpcId && !this.dragMoved && e.button === 0) {
      this.attackQueued = true;
    }
  };

  private onWheel = (e: WheelEvent) => {
    // Sem zoom: a vista é horizonte, ou top-down ao andar para cima.
    if (this.phase === 'playing') e.preventDefault();
  };

  private handleResize() {
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  public showToast(msg: string, duration = 3.2, accentHex: string | null = null) {
    this.toastText = msg;
    this.toastTimer = duration;
    this.toastAccentHex = accentHex;
    this.toastKey += 1;
    this.emitHud();
  }

  /**
   * Regra da testemunha (grupo): destruiu decoração do grupo X ou matou
   * vivo do grupo X na frente de personagem/criatura do grupo X, eles
   * viram inimigos do player (persistente na sessão) e o feed avisa.
   */
  private applyDestructionWitness(events: DestructionEvent[]) {
    if (events.length === 0) return;
    const witnesses = [
      ...this.npcs.witnesses(),
      ...this.alphaWorld.witnesses(),
      ...this.slimes.witnesses(),
    ];
    for (const event of events) {
      const res = applyWitnessHostility(event, witnesses);
      if (res.newlyHostileIds.length === 0) continue;
      const ids = new Set(res.newlyHostileIds);
      const groups = new Set(res.groupsTurned);
      this.npcs.turnHostile(ids, groups);
      this.alphaWorld.turnHostile(ids, groups);
      this.slimes.turnHostile(ids, groups);
      for (const group of res.groupsTurned) {
        if (!this.hostileGroups.has(group)) {
          this.hostileGroups.add(group);
          this.showToast(groupTurnedMessage(group), 4);
        }
      }
      for (const w of witnesses) {
        if (ids.has(w.id)) w.hostile = true;
      }
    }
  }

  public setLocalUid(uid: string) {
    this.localUid = uid || 'guest';
  }

  public setPhase(phase: GamePhase) {
    this.phase = phase;
    document.body.dataset.state = phase;
    this.keys.clear();
    this.draggingCamera = false;
    if (phase !== 'playing') {
      this.activeNpcId = null;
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
    this.localActor.setNameTag(this.characterName);
    this.level = Math.max(1, slot.level || 1);
    this.xp = Math.max(0, slot.xp || 0);
    this.slimesDefeated = Math.max(0, slot.slimesDefeated || 0);
    this.appearance = {
      hairTone: slot.hairTone || 'obsidian',
      eyeTone: slot.eyeTone || 'crimson',
      armorId: slot.armorId || 'none',
      weaponId: slot.weaponId || 'gothic_sword',
    };
    if (!this.ownedItems.includes(this.appearance.weaponId)) {
      this.ownedItems = [...this.ownedItems, this.appearance.weaponId];
    }
    if (this.appearance.armorId === 'gothic_plate') {
      this.ownedArmor = true;
    }

    // Alpha 1.0: perfil da escola (infantil pequeno; cavaleiro já tem sela).
    try {
      const raw = slot.characterId
        ? localStorage.getItem(`siliconage.alpha1.profile.${slot.characterId}`)
        : null;
      const profile = raw ? JSON.parse(raw) as { ageStage?: string; specializationId?: string } : null;
      // Player em escala cheia: o encolhimento "infantil" deixava o
      // personagem minúsculo e ilegível no mundo.
      void profile?.ageStage;
      this.localActor.group.scale.setScalar(1);
      if (profile?.specializationId === 'cavaleiro') this.ownedSaddle = true;
    } catch { /* sem perfil Alpha: adulto */ }
    this.mounted = false;
    this.hp = this.maxHp;
    this.isDead = false;
    this.deathFallT = 0;
    this.playerLiving = createLiving('player', this.maxHp);
    this.alphaWorld.setHorseSaddled(this.ownedSaddle);

    const region = REGIONS[slot.region] || REGIONS.meadow;
    this.currentRegion = region.id;
    this.activeNpcId = null;

    if (isEmptyNatureStage()) {
      // Jogar = campo plano de natureza, sem nada. Spawn no centro,
      // de frente p/ a câmera.
      this.location = 'overworld';
      this.currentRegion = 'meadow';
      this.player = createInitialPlayerState(0, 0, 0, 'overworld');
      this.camLookTarget.set(0, this.player.y + 1.35, 0);
    this.camVel.set(0, 0, 0);
    } else if (spawnInVehicle) {
      const interiorId = getInteriorForRegion(region.id);
      const room = INTERIORS[interiorId];
      this.location = interiorId;
      this.player = createInitialPlayerState(room.spawnX, room.spawnZ - 1.2, 0, interiorId);
      this.camLookTarget.set(this.player.x, 1.35, this.player.z);
    this.camVel.set(0, 0, 0);
    } else {
      this.location = 'overworld';
      const sx = slot.posX > 900 ? region.spawnX : slot.posX;
      const sz = slot.posX > 900 ? region.spawnZ : slot.posZ;
      this.player = createInitialPlayerState(sx, sz, region.spawnFacing, 'overworld');
      this.camLookTarget.set(this.player.x, this.player.y + 1.35, this.player.z);
    this.camVel.set(0, 0, 0);
    }

    this.cameraYaw = 0;
    this.targetCameraYaw = 0;
    this.setCameraMode('horizon');
    this.setPhase('playing');
    this.emitHud();
  }

  public teleportToRegion(regionId: RegionId) {
    if (isEmptyNatureStage()) {
      // Sem regiões/veículos neste estágio: embarcar cai no campo.
      this.currentRegion = 'meadow';
      this.location = 'overworld';
      this.activeNpcId = null;
      this.player = createInitialPlayerState(0, 0, 0, 'overworld');
      this.camLookTarget.set(0, this.player.y + 1.35, 0);
    this.camVel.set(0, 0, 0);
      this.cameraYaw = 0;
      this.targetCameraYaw = 0;
      this.setPhase('playing');
      this.onProgressChange?.(this.getCurrentCharacterSnapshot());
      this.emitHud();
      return;
    }
    const region = REGIONS[regionId] || REGIONS.meadow;
    const interiorId = getInteriorForRegion(region.id);
    const room = INTERIORS[interiorId];
    this.currentRegion = region.id;
    this.location = interiorId;
    this.activeNpcId = null;
    this.player = createInitialPlayerState(room.spawnX, room.spawnZ - 1.2, 0, interiorId);
    this.camLookTarget.set(this.player.x, 1.35, this.player.z);
    this.camVel.set(0, 0, 0);
    this.cameraYaw = 0;
    this.targetCameraYaw = 0;
    this.setPhase('playing');
    this.onProgressChange?.(this.getCurrentCharacterSnapshot());
    this.emitHud();
  }

  private beginPortalTransition(portal: NearbyPortalInfo) {
    if (this.pendingTeleport) return;
    this.audio.playDash();
    this.pendingTeleport = {
      location: portal.targetLocation,
      x: portal.targetX,
      z: portal.targetZ,
      region: portal.targetRegion,
      facing: portal.targetLocation === 'overworld' ? 0 : Math.PI,
    };
  }

  public interactNearby() {
    if (this.phase !== 'playing' || this.pendingTeleport || this.activeNpcId) return;
    if (this.objectWorld) { this.interactObject(); return; }

    // Priority 1: Enter / Exit 2D Doorway Portal (Building, Tavern, Shop, House, Train, Zeppelin, Ship)
    if (this.nearbyPortal) {
      this.beginPortalTransition(this.nearbyPortal);
      return;
    }

    // Priority 2: Talk to Nearby NPC (Bram, Hilda, Orin, Vargas)
    const npc = findNearbyNpc(this.player.x, this.player.z, this.location);
    if (npc && this.npcs.isNpcAlive(npc.id)) {
      this.exitMouseLock();
      this.keys.clear();
      this.activeNpcId = npc.id;
      this.emitHud();
      return;
    }

    // Priority 2.5 (Alpha 1.0): montar/desmontar o cavalo com sela equipada
    if (this.nearbyPrompt?.kind === 'mount') {
      if (!this.ownedSaddle) {
        this.showToast(`Você precisa de uma ${SADDLE.name} (${SADDLE.price} ouro na Ferraria da Hilda) para montar.`);
        return;
      }
      this.mounted = !this.mounted;
      this.alphaWorld.setHorseSaddled(true);
      this.audio.playJump();
      this.showToast(this.mounted ? 'Montado! Você comanda o cavalo (mais rápido). [E] desmonta.' : 'Você desmontou do cavalo.');
      this.emitHud();
      return;
    }

    // Priority 3: Pulse the Shared Plaza Silicon Beacon (`Farol Silícico`) — impacts ALL online players!
    if (this.location === 'overworld') {
      const horse = this.alphaWorld.horsePosition();
      if (Math.hypot(this.player.x - horse.x, this.player.z - horse.z) < 3.6) {
        this.nearbyPrompt = {
          kind: 'mount',
          id: 'alpha_horse',
          label: this.mounted ? 'Desmontar do cavalo' : this.ownedSaddle ? 'Equipar sela e montar' : 'Cavalo (precisa de sela)',
          sublabel: this.ownedSaddle ? 'Sela equipada: monte e comande' : 'Compre a sela na Ferraria da Hilda',
        };
        return;
      }
    }

    if (isNearPlazaBeacon(this.player.x, this.player.z, this.location)) {
      this.activatePlazaBeacon();
    }
  }

  public closeNpcDialogue() {
    this.activeNpcId = null;
    this.emitHud();
  }

  public activatePlazaBeacon() {
    const nextColor = nextBeaconColor(this.worldGlobal.beaconColor);
    const pal = BEACON_PALETTE[nextColor];
    const msg = `${this.characterName} sintonizou o Farol Silícico em ${pal.label}!`;

    this.worldGlobal = {
      ...this.worldGlobal,
      beaconColor: nextColor,
      lastHeroUid: this.localUid,
      lastHeroName: this.characterName,
      lastActionText: msg,
      updatedAtMs: Date.now(),
    };
    this.world.setBeaconColor(nextColor);
    this.audio.playJump();
    this.camShakeTrauma = Math.min(1, this.camShakeTrauma + 0.3);
    this.spawnBurst(
      PLAZA_BEACON.x,
      groundHeightAt(PLAZA_BEACON.x, PLAZA_BEACON.z, 'overworld') + 3.6,
      PLAZA_BEACON.z,
      30,
      pal.num,
      5.2,
      0.85,
    );
    this.showToast(
      `Farol Silícico sintonizado: ${pal.label} — todo o mundo vê a nova cor!`,
      3.6,
      pal.hex,
    );

    this.onWorldImpact?.({
      kind: 'beacon_pulse',
      region: 'meadow',
      location: 'overworld',
      x: PLAZA_BEACON.x,
      z: PLAZA_BEACON.z,
      message: msg,
      accentHex: pal.hex,
      nextGlobal: {
        beaconColor: nextColor,
        totalSlimesSlain: this.worldGlobal.totalSlimesSlain,
        tavernCheersCount: this.worldGlobal.tavernCheersCount,
        lastActionText: msg,
      },
    });
    this.emitHud();
  }

  // --- NPC Bar, Shops & Quests Actions ---
  public buyOrEquipItem(itemId: HeldItemId) {
    const spec = HELD_ITEMS[itemId];
    if (!spec) return;
    const alreadyOwned = this.ownedItems.includes(itemId);
    if (!alreadyOwned) {
      if (this.gold < spec.price) {
        this.showToast('Ouro insuficiente!');
        return;
      }
      this.gold -= spec.price;
      this.ownedItems = [...this.ownedItems, itemId];
      this.showToast(`Comprou e equipou ${spec.name}!`);
    } else {
      this.showToast(`${spec.name} equipado na mão.`);
    }
    this.appearance = { ...this.appearance, weaponId: itemId };
    this.audio.playJump();
    this.onProgressChange?.(this.getCurrentCharacterSnapshot());
    this.emitHud();
  }

  public buyOrToggleArmor() {
    if (!this.ownedArmor) {
      if (this.gold < ARMOR_SHOP_PRICE) {
        this.showToast('Ouro insuficiente para a Armadura Gótica!');
        return;
      }
      this.gold -= ARMOR_SHOP_PRICE;
      this.ownedArmor = true;
      this.appearance = { ...this.appearance, armorId: 'gothic_plate' };
      this.showToast('Armadura Gótica + Capa equipada!');
    } else {
      const next: ArmorId = this.appearance.armorId === 'none' ? 'gothic_plate' : 'none';
      this.appearance = { ...this.appearance, armorId: next };
      this.showToast(next === 'gothic_plate' ? 'Armadura Gótica vestida.' : 'Armadura removida.');
    }
    this.audio.playJump();
    this.onProgressChange?.(this.getCurrentCharacterSnapshot());
    this.emitHud();
  }

  public drinkTavernMead() {
    const price = HELD_ITEMS.mead_mug.price;
    if (this.gold < price) {
      this.showToast('Ouro insuficiente para o Hidromel!');
      return;
    }
    this.gold -= price;
    this.hp = Math.min(this.maxHp, this.hp + HELD_ITEMS.mead_mug.healAmount);
    if (!this.ownedItems.includes('mead_mug')) {
      this.ownedItems = [...this.ownedItems, 'mead_mug'];
    }
    this.appearance = { ...this.appearance, weaponId: 'mead_mug' };
    this.audio.playJump();
    this.spawnBurst(this.player.x, this.player.y + 1.2, this.player.z, 14, 0xfbbf24, 3.2, 0.55);
    this.showToast('Hidromel servido! +35 HP e Caneca na mão!');
    this.onProgressChange?.(this.getCurrentCharacterSnapshot());
    this.emitHud();
  }

  public payTavernWorldRound() {
    if (this.gold < 30) {
      this.showToast('Você precisa de 30 Ouro para pagar a rodada!');
      return;
    }
    this.gold -= 30;
    this.hp = Math.min(this.maxHp, this.hp + 25);
    if (!this.ownedItems.includes('mead_mug')) {
      this.ownedItems = [...this.ownedItems, 'mead_mug'];
    }
    this.appearance = { ...this.appearance, weaponId: 'mead_mug' };
    const nextCheers = this.worldGlobal.tavernCheersCount + 1;
    const msg = `${this.characterName} pagou uma rodada na Taverna! (+25 HP a todos!)`;

    this.worldGlobal = {
      ...this.worldGlobal,
      tavernCheersCount: nextCheers,
      lastHeroUid: this.localUid,
      lastHeroName: this.characterName,
      lastActionText: msg,
      updatedAtMs: Date.now(),
    };
    this.audio.playJump();
    this.spawnBurst(this.player.x, this.player.y + 1.5, this.player.z, 26, 0xfbbf24, 4.8, 0.72);
    this.showToast('Brinde global enviado a todos os jogadores! +25 HP');

    this.onWorldImpact?.({
      kind: 'tavern_round',
      region: 'meadow',
      location: this.location,
      x: this.player.x,
      z: this.player.z,
      message: msg,
      accentHex: '#fbbf24',
      nextGlobal: {
        beaconColor: this.worldGlobal.beaconColor,
        totalSlimesSlain: this.worldGlobal.totalSlimesSlain,
        tavernCheersCount: nextCheers,
        lastActionText: msg,
      },
    });
    this.onProgressChange?.(this.getCurrentCharacterSnapshot());
    this.emitHud();
  }

  public acceptOrClaimQuest() {
    if (this.quest.completed) return;
    if (!this.quest.accepted) {
      this.quest = { ...this.quest, accepted: true };
      this.audio.playJump();
      this.showToast('Missão aceita: Caçada aos Slimes (0/3)!');
      this.emitHud();
      return;
    }
    if (this.quest.progress >= this.quest.targetCount) {
      this.quest = { ...this.quest, completed: true };
      this.gold += this.quest.rewardGold;
      this.xp += this.quest.rewardXp;
      while (this.xp >= this.level * 100) {
        this.xp -= this.level * 100;
        this.level++;
      }
      this.audio.playJump();
      this.spawnBurst(this.player.x, this.player.y + 1.4, this.player.z, 22, 0x34d399, 4.5, 0.75);
      this.showToast(`Recompensa recebida: +${this.quest.rewardGold} Ouro e +${this.quest.rewardXp} XP!`);
      this.onProgressChange?.(this.getCurrentCharacterSnapshot());
      this.emitHud();
    }
  }

  /** Alpha 1.0: comer carne do bolso (survival). */
  public eatMeatFromPocket() {
    const result = eatMeat({ hunger: this.hunger, hp: this.hp, maxHp: this.maxHp }, this.meat);
    if (!result.ate) {
      this.showToast('Sem carne no bolso. Derrote criaturas para dropar carne.');
      return;
    }
    this.hunger = result.state.hunger;
    this.hp = result.state.hp;
    this.meat = result.meatCount;
    this.audio.playJump();
    this.showToast(`Você comeu carne: fome em ${Math.round(this.hunger)}% (+10 HP).`, 3.2, '#f59e0b');
    this.emitHud();
  }

  /** Alpha 1.0: comprar a sela (equipamento que habilita montaria). */
  public buySaddle() {
    if (this.ownedSaddle) {
      this.showToast('Você já tem uma sela. Equipe no cavalo com [E].');
      return;
    }
    if (this.gold < SADDLE.price) {
      this.showToast(`Ouro insuficiente: a sela custa ${SADDLE.price}.`);
      return;
    }
    this.gold -= SADDLE.price;
    this.ownedSaddle = true;
    this.audio.playJump();
    this.showToast('Sela comprada! Vá ao cavalo na pradaria e aperte [E] para montar.');
    this.onProgressChange?.(this.getCurrentCharacterSnapshot());
    this.emitHud();
  }

  /** Alpha 1.0: quest inata do personagem (mercenário, ferreiro, alquimista...). */
  public claimInnateQuest(npcId: string) {
    if (this.claimedInnateQuests.has(npcId)) {
      this.showToast('Quest inata já concluída com este personagem.');
      return;
    }
    if (npcId === 'vargas_village') {
      if (this.gold < 50) {
        this.showToast('Ouro insuficiente: contratar o mercenário custa 50.');
        return;
      }
      this.gold -= 50;
      this.hp = this.maxHp;
      this.claimedInnateQuests.add(npcId);
      this.showToast('Vargas contratado (contratado para amigo): ele te protege e curou você.');
    } else if (npcId === 'hilda_smith') {
      this.claimedInnateQuests.add(npcId);
      if (!this.ownedItems.includes('forge_hammer')) this.ownedItems = [...this.ownedItems, 'forge_hammer'];
      this.ownedArmor = true;
      this.appearance = { ...this.appearance, armorId: 'gothic_plate', weaponId: 'forge_hammer' };
      this.showToast('Hilda (lojista ferreira) te deu Martelo de Forja + Armadura Gótica!');
    } else if (npcId === 'orin_alchemist') {
      this.claimedInnateQuests.add(npcId);
      if (!this.ownedItems.includes('health_potion')) this.ownedItems = [...this.ownedItems, 'health_potion'];
      this.showToast('Orin (alquimista) te deu uma Poção de Vida!');
    } else if (npcId === 'bram_tavern') {
      this.claimedInnateQuests.add(npcId);
      this.meat += 2;
      this.showToast('Bram (lojista) te deu 2 carnes para a viagem!');
    } else {
      return;
    }
    this.audio.playJump();
    this.onProgressChange?.(this.getCurrentCharacterSnapshot());
    this.emitHud();
  }

  public setEquipment(armorId: ArmorId, weaponId: HeldItemId) {
    if (armorId === 'gothic_plate') this.ownedArmor = true;
    if (!this.ownedItems.includes(weaponId)) {
      this.ownedItems = [...this.ownedItems, weaponId];
    }
    this.appearance = {
      ...this.appearance,
      armorId,
      weaponId,
    };
    this.onProgressChange?.(this.getCurrentCharacterSnapshot());
    this.emitHud();
  }

  /**
   * Câmera única do Otávio: vista de horizonte sempre, inclusive
   * andando para cima. Câmera e animação são sistemas independentes:
   * a direção/animação do personagem não muda a câmera, e a câmera
   * não muda a animação. Modos antigos/top-down ficam guardados no
   * código, inacessíveis nesta fase.
   */
  public setCameraMode(_mode: CameraMode) {
    this.cameraMode = 'horizon';
    this.cameraYaw = 0;
    this.targetCameraYaw = 0;
    this.targetCameraDist = CAMERA_HORIZON.dist;
    this.targetCameraPitch = CAMERA_HORIZON.pitch;
    this.emitHud();
  }

  public cycleCameraMode() {
    this.setCameraMode('horizon');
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
      location: this.location,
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

  /** Replaces the shared, administrator-authored sprite catalog in the live world. */
  public applyWorldAssets(assets: WorldSpriteAsset[]) {
    this.worldContent.setAssets(assets);
  }

  // --- Shared Online Multiplayer Remote Receivers ---
  public updateRemotePlayers(remotes: RemotePlayerPresence[]) {
    const seen = new Set<string>();
    const now = performance.now();

    for (const rp of remotes) {
      const remoteId = rp.playerId || `${rp.uid}_${rp.characterName}`;
      seen.add(remoteId);
      let entry = this.remoteActors.get(remoteId);
      if (!entry) {
        const actor = createObjectPlayerActor(this.textures.contactShadow, rp.characterName);
        this.scene.add(actor.group);
        const state = createInitialPlayerState(rp.x, rp.z, rp.facingAngle, rp.location);
        state.y = rp.y;
        state.animState = rp.animState;
        entry = {
          uid: remoteId,
          actor,
          state,
          location: rp.location,
          region: rp.region,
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
          velX: 0,
          velZ: 0,
          lastTargetChangeMs: now,
          lastDirection: resolveSpriteDirection(rp.facingAngle, 0),
        };
        this.remoteActors.set(remoteId, entry);
      } else {
        const moved = rp.x !== entry.targetX || rp.z !== entry.targetZ;
        if (moved) {
          const elapsedS = (now - entry.lastTargetChangeMs) / 1000;
          const sameSpace = entry.location === rp.location;
          if (sameSpace && elapsedS > 0.15 && elapsedS < 3) {
            const clampSpeed = (v: number) => Math.max(-14, Math.min(14, v));
            entry.velX = clampSpeed((rp.x - entry.targetX) / elapsedS);
            entry.velZ = clampSpeed((rp.z - entry.targetZ) / elapsedS);
          } else {
            entry.velX = 0;
            entry.velZ = 0;
          }
          entry.lastTargetChangeMs = now;
        } else if (now - entry.lastTargetChangeMs > 1800) {
          entry.velX = 0;
          entry.velZ = 0;
        }
        entry.location = rp.location;
        entry.region = rp.region;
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

    for (const [uid, entry] of this.remoteActors.entries()) {
      if (!seen.has(uid)) {
        this.scene.remove(entry.actor.group);
        entry.actor.dispose();
        this.remoteActors.delete(uid);
      }
    }
    this.emitHud();
  }

  public applyRemoteSlimeStates(states: WorldSlimeSyncState[]) {
    this.slimes.applyRemoteSlimeStates(states, this.localUid, (x, y, z, colorHex) => {
      if (this.location === 'overworld') {
        this.spawnBurst(x, y, z, 10, colorHex, 4.2, 0.52);
      }
    });
  }

  public applyWorldGlobalState(next: WorldGlobalState) {
    const colorChanged = next.beaconColor !== this.worldGlobal.beaconColor;
    this.worldGlobal = next;
    this.world.setBeaconColor(next.beaconColor);
    if (colorChanged && this.location === 'overworld') {
      const pal = BEACON_PALETTE[next.beaconColor];
      this.spawnBurst(
        PLAZA_BEACON.x,
        groundHeightAt(PLAZA_BEACON.x, PLAZA_BEACON.z, 'overworld') + 3.6,
        PLAZA_BEACON.z,
        24,
        pal.num,
        4.6,
        0.78,
      );
      // Se o evento do feed não chegar, o jogador ainda fica sabendo;
      // se chegar, o toast dele (com o nome de quem sintonizou) sobrescreve.
      if (this.phase === 'playing') {
        this.showToast(`O Farol Silícico mudou para ${pal.label}.`, 3.2, pal.hex);
      }
    }
    this.emitHud();
  }

  public applyWorldFeedEvents(events: WorldActionEvent[]) {
    const isInitialLoad = this.seenWorldEventIds.size === 0;
    for (const ev of events) {
      if (!this.seenWorldEventIds.has(ev.id)) {
        this.seenWorldEventIds.add(ev.id);
        if (!isInitialLoad && ev.actorUid !== this.localUid) {
          if (ev.kind === 'tavern_round') {
            this.hp = Math.min(this.maxHp, this.hp + 25);
            this.spawnBurst(this.player.x, this.player.y + 1.6, this.player.z, 22, 0xfbbf24, 4.4, 0.68);
            this.showToast(ev.message, 4.0);
          } else if (ev.kind === 'beacon_pulse') {
            this.showToast(ev.message, 3.6, ev.accentHex);
          }
        }
      }
    }
    this.worldFeed = events;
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

  private gainXp(amount: number) {
    this.xp += amount;
    while (this.xp >= this.level * 100) {
      this.xp -= this.level * 100;
      this.level++;
    }
  }

  /** Dano ao player (contato de slime/NPC provocado/criatura hostil). */
  private damagePlayer(amount: number) {
    if (amount <= 0 || this.isDead || this.phase !== 'playing') return;
    const nowMs = Date.now();
    if (nowMs < this.invulnerableUntilMs) return;
    this.invulnerableUntilMs = nowMs + 650;
    this.lastDamageAtMs = nowMs;
    this.hp -= amount;
    this.camShakeTrauma = Math.min(1, this.camShakeTrauma + 0.3);
    this.spawnBurst(this.player.x, this.player.y + 1.2, this.player.z, 8, 0xef4444, 3.6, 0.5);
    if (this.hp <= 0) this.startPlayerDeath();
    this.emitHud();
  }

  private startPlayerDeath() {
    if (this.isDead) return;
    this.hp = 0;
    this.isDead = true;
    this.deathFallT = 0;
    this.mounted = false;
    this.activeNpcId = null;
    const nowMs = Date.now();
    this.playerLiving.hp = 0;
    this.playerLiving.alive = false;
    this.playerLiving.respawnAtMs = nowMs + 4_000;
    this.spawnBurst(this.player.x, this.player.y + 1.0, this.player.z, 26, 0xef4444, 5.0, 0.8);
    this.showToast(
      isEmptyNatureStage()
        ? 'Você morreu! Renascendo no campo...'
        : 'Você morreu! Renascendo na Vila da Pradaria...',
      4,
    );
    this.emitHud();
  }

  private respawnPlayer() {
    const spawn = REGIONS.meadow;
    this.location = 'overworld';
    this.currentRegion = 'meadow';
    this.player = isEmptyNatureStage()
      ? createInitialPlayerState(0, 0, 0, 'overworld')
      : createInitialPlayerState(spawn.spawnX, spawn.spawnZ, spawn.spawnFacing, 'overworld');
    this.camLookTarget.set(this.player.x, this.player.y + 1.35, this.player.z);
    this.camVel.set(0, 0, 0);
    this.hp = this.maxHp;
    this.hunger = Math.max(this.hunger, 60);
    this.isDead = false;
    this.deathFallT = 0;
    this.playerLiving = createLiving('player', this.maxHp);
    this.invulnerableUntilMs = Date.now() + 1_500;
    this.spawnBurst(this.player.x, this.player.y + 1.4, this.player.z, 22, 0x34d399, 4.4, 0.7);
    this.showToast('Você renasceu na Vila da Pradaria com HP cheio!');
    this.onProgressChange?.(this.getCurrentCharacterSnapshot());
    this.emitHud();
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

  private particlesWereActive = false;
  private updateParticles(dt: number) {
    let anyActive = false;
    for (let i = 0; i < this.maxParticles; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyActive = true;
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
      this._dummy.quaternion.copy(this.camera.quaternion);
      this._dummy.scale.setScalar(p.baseScale * life);
      this._dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, this._dummy.matrix);
      this.particleMesh.setColorAt(i, this._color.setHex(p.colorHex));
    }
    if (anyActive || this.particlesWereActive) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }
    this.particlesWereActive = anyActive;
  }

  private readMovementInput(): MovementInput {
    if (this.activeNpcId || this.pendingTeleport || this.isDead) {
      this.jumpQueued = false;
      this.dashQueued = false;
      this.attackQueued = false;
      return {
        moveX: 0,
        moveZ: 0,
        sprint: false,
        jumpPressed: false,
        jumpHeld: false,
        dashPressed: false,
        attackPressed: false,
      };
    }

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
    const vehicle = isInsideArrivalVehicle(this.location);
    const inSea = isInInfiniteSea(this.player.x, this.player.z, this.location);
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

    const locLabel = isEmptyNatureStage()
      ? 'Campo'
      : getLocationLabel(this.location, this.currentRegion, inSea);

    const onlineRoster: HudState['onlineRoster'] = [
      {
        uid: this.localUid,
        name: this.characterName,
        locationLabel: locLabel,
        isSelf: true,
      },
      ...Array.from(this.remoteActors.values()).map((r) => ({
        uid: r.uid,
        name: r.characterName,
        locationLabel: getLocationLabel(r.location, r.region, false),
        isSelf: false,
      })),
    ];

    this.onHudUpdate({
      phase: this.phase,
      characterName: this.characterName,
      level: this.level,
      xp: this.xp,
      xpToNext: this.level * 100,
      hp: Math.max(0, Math.round(this.hp)),
      maxHp: this.maxHp,
      gold: this.gold,
      slimesDefeated: this.slimesDefeated,
      region: this.currentRegion,
      location: this.location,
      locationLabel: locLabel,
      inVehicle: vehicle.inVehicle,
      vehicleLabel: vehicle.label,
      inInfiniteSea: inSea,
      pointerLocked: this.pointerLocked,
      animState: this.player.animState,
      direction: this.lastDirection,
      cameraMode: this.cameraMode,
      armorId: this.appearance.armorId,
      weaponId: this.appearance.weaponId,
      ownedItems: [...this.ownedItems],
      ownedArmor: this.ownedArmor,
      attackProgress,
      isMoving,
      muted: this.audio.isMuted(),
      dashReadyPct: Math.round(
        (1 - Math.min(1, this.player.dashCooldown / DASH_COOLDOWN)) * 100,
      ),
      onlinePlayersCount: onlineRoster.length,
      onlineRoster,
      isOnlineMode: this.isOnlineMode,
      playerX: Math.round(this.player.x),
      playerZ: Math.round(this.player.z),
      nearbyPrompt: this.nearbyPrompt,
      activeNpcId: this.activeNpcId,
      quest: { ...this.quest },
      worldGlobal: { ...this.worldGlobal },
      worldFeed: this.worldFeed,
      transitionFade: this.transitionFade,
      toastText: this.toastText,
      toastAccentHex: this.toastAccentHex,
      toastKey: this.toastKey,
      hunger: Math.round(this.hunger),
      meat: this.meat,
      mounted: this.mounted,
      ownedSaddle: this.ownedSaddle,
      isDead: this.isDead,
      respawnInSec: this.isDead
        ? respawnInSec(this.playerLiving, Date.now())
        : 0,
      zoneName: isEmptyNatureStage()
        ? 'Campo'
        : this.location === 'overworld'
          ? zoneAt(this.player.x, this.player.z).name
          : locLabel,
      groundId:
        this.location === 'overworld'
          ? zoneAt(this.player.x, this.player.z).groundId
          : undefined,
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
    const now = performance.now();
    for (const [uid, entry] of this.remoteActors) {
      // A crashed/disconnected client may not get a chance to delete its Firestore
      // presence document. Expire its avatar locally even if no new snapshot arrives.
      if (now - entry.lastSeenMs > REMOTE_EXPIRE_MS) {
        this.scene.remove(entry.actor.group);
        entry.actor.dispose();
        this.remoteActors.delete(uid);
        continue;
      }

      const sameLocation = entry.location === this.location;
      entry.state.animTime += dt;
      // Dead-reckon between presence updates so other players glide instead of stepping.
      const sinceChangeS = Math.min(
        REMOTE_EXTRAPOLATE_MAX_S,
        (now - entry.lastTargetChangeMs) / 1000,
      );
      const prevX = entry.state.x;
      const prevZ = entry.state.z;
      const dx = entry.targetX + entry.velX * sinceChangeS - entry.state.x;
      const dz = entry.targetZ + entry.velZ * sinceChangeS - entry.state.z;
      const lerpAlpha = dampFactor(9, dt);
      entry.state.x += dx * lerpAlpha;
      entry.state.y += (entry.targetY - entry.state.y) * lerpAlpha;
      entry.state.z += dz * lerpAlpha;
      const diff = normalizeAngle(entry.targetFacing - entry.state.facingAngle);
      entry.state.facingAngle = normalizeAngle(
        entry.state.facingAngle + diff * dampFactor(14, dt),
      );
      // Separação visual suave: empurra sem teleportar (sem tremida
      // nem placa pulando quando os players ficam perto).
      const sepDx = entry.state.x - this.player.x;
      const sepDz = entry.state.z - this.player.z;
      const sepDist = Math.hypot(sepDx, sepDz);
      if (sameLocation && sepDist < 1.15) {
        const ang = sepDist > 0.01 ? Math.atan2(sepDx, sepDz) : entry.state.facingAngle + Math.PI;
        const push = dampFactor(10, dt);
        entry.state.x += (this.player.x + Math.sin(ang) * 1.15 - entry.state.x) * push;
        entry.state.z += (this.player.z + Math.cos(ang) * 1.15 - entry.state.z) * push;
      }
      // Passada pela distância realmente percorrida na tela.
      const actualMoved = Math.hypot(entry.state.x - prevX, entry.state.z - prevZ);
      if (actualMoved > 0.0005) {
        entry.state.gaitPhase =
          (entry.state.gaitPhase + actualMoved * GAIT_RAD_PER_UNIT) % (Math.PI * 2);
      }
      const remoteSpeed = dt > 0 ? actualMoved / dt : 0;
      if (entry.state.animState === 'walk' || entry.state.animState === 'idle') {
        entry.state.animState = movingWithHysteresis(
          entry.state.animState === 'walk',
          remoteSpeed,
          0.7,
          0.35,
        )
          ? 'walk'
          : 'idle';
      }
      entry.lastDirection = direction8WithHysteresis(
        entry.state.facingAngle,
        this.cameraYaw,
        entry.lastDirection,
      );
      const gy = groundHeightAt(entry.state.x, entry.state.z, entry.location);
      entry.actor.setNameTagVisible(true);
      entry.actor.update(entry.state, entry.lastDirection, this.camera, gy, entry.appearance, sameLocation, { topDown: false, dt });
    }
  }

  private interactObject() {
    const ow = this.objectWorld!;
    const near = ow.nearest(this.player.x, this.player.z);
    if (ow.layer === 'interior' && !near && this.player.z > 62) {
      ow.layer = 'exterior';
      this.player.x = EXTERIOR_RETURN.x; this.player.z = EXTERIOR_RETURN.z;
      this.camLookTarget.set(this.player.x, this.player.y + 1.35, this.player.z);
      this.showToast('Exterior'); this.emitHud(); return;
    }
    if (!near) {
      const hit = ow.attackNearest(this.player.x, this.player.z, 14);
      if (hit) this.onCreatureHit(hit);
      return;
    }
    const def = OBJECTS[near.defId];
    if (def.subtype === 'estabelecimento') {
      ow.layer = 'interior';
      this.player.x = INTERIOR_ORIGIN.x; this.player.z = INTERIOR_ORIGIN.z + 6;
      this.camLookTarget.set(this.player.x, this.player.y + 1.35, this.player.z);
      this.showToast('Taverna — interior'); this.audio.playJump();
    } else if (def.subtype === 'personagem') {
      const q = def.quest!;
      if (this.questKills >= 3) {
        this.questKills = 0; this.gold += 80; this.xp += 100;
        this.showToast(`Quest completa: ${q.titulo}. Recompensa: ${q.recompensa} +80 ouro`);
      } else {
        this.showToast(`${def.nome}: ${q.titulo} — ${q.objetivo} (${this.questKills}/3)`);
      }
      this.audio.playJump();
    } else if (def.subtype === 'criatura') {
      const hit = ow.attackNearest(this.player.x, this.player.z, 14);
      if (hit) this.onCreatureHit(hit);
    } else if (def.subtype === 'banco') {
      ow.sitting = !ow.sitting;
      if (ow.sitting) { this.player.x = near.x; this.player.z = near.z + 0.4; this.hp = Math.min(this.maxHp, this.hp + 20); }
      this.showToast(ow.sitting ? 'Sentado. +20 vida' : 'Levantou');
    } else if (def.subtype === 'armazem') {
      const guardados = this.storage.listar();
      if (guardados.length === 0) {
        this.storage.guardar('Núcleo de Silício');
        this.showToast('Armazém: guardou Núcleo de Silício');
      } else {
        const item = guardados[0]; this.storage.retirar(item);
        this.showToast(`Armazém: retirou ${item} (${this.storage.listar().length} guardados)`);
      }
    } else if (def.subtype === 'mesa-baralho') {
      const r = playPoker();
      if (r.venceu) this.gold += 25; else this.gold = Math.max(0, this.gold - 10);
      this.showToast(`Poker: ${r.voce.cartas.join(' ')} (${r.voce.nome}) x ${r.mesa.nome} — ${r.venceu ? 'venceu +25 ouro' : 'perdeu -10 ouro'}`);
      this.audio.playJump();
    }
    this.emitHud();
  }

  private onCreatureHit(hit: { nome: string; drops: string[]; morreu: boolean }) {
    this.audio.playJump();
    this.spawnBurst(this.player.x, this.player.y + 1, this.player.z, 14, 0xe0344a, 3.6, 0.6);
    if (hit.morreu) {
      this.questKills += 1; this.slimesDefeated += 1; this.xp += 35;
      hit.drops.forEach((d) => this.storage.guardar(d));
      this.showToast(`${hit.nome} caiu. Drop: ${hit.drops.join(', ')} (no armazém)`);
    } else {
      this.showToast(`${hit.nome} atingido — Corte Voltaico`);
    }
    this.emitHud();
  }

  private updateProximityPrompts() {
    if (this.objectWorld) {
      this.nearbyPortal = null;
      const near = this.objectWorld.nearest(this.player.x, this.player.z);
      if (near) {
        const def = OBJECTS[near.defId];
        this.nearbyPrompt = { kind: 'npc', id: near.defId, label: `${def.interacao ?? 'Interagir'} — ${def.nome}`, sublabel: '' };
      } else if (this.objectWorld.layer === 'interior' && this.player.z > 62) {
        this.nearbyPrompt = { kind: 'portal', id: 'sair', label: 'Sair da Taverna', sublabel: '' };
      } else {
        this.nearbyPrompt = null;
      }
      return;
    }
    if (isEmptyNatureStage()) {
      this.nearbyPortal = null;
      this.nearbyPrompt = null;
      return;
    }
    this.nearbyPortal = findNearbyPortal(this.player.x, this.player.z, this.location);
    if (this.nearbyPortal) {
      this.nearbyPrompt = {
        kind: 'portal',
        id: this.nearbyPortal.id,
        label: this.nearbyPortal.label,
        sublabel: this.nearbyPortal.sublabel,
      };
      return;
    }

    const npc = findNearbyNpc(this.player.x, this.player.z, this.location);
    if (npc && this.npcs.isNpcAlive(npc.id)) {
      this.nearbyPrompt = {
        kind: 'npc',
        id: npc.id,
        label: `Conversar com ${npc.name}`,
        sublabel: npc.title,
      };
      return;
    }

    if (isNearPlazaBeacon(this.player.x, this.player.z, this.location)) {
      const prompt = beaconPrompt(this.worldGlobal.beaconColor);
      this.nearbyPrompt = {
        kind: 'beacon',
        id: 'plaza_beacon',
        label: prompt.label,
        sublabel: prompt.sublabel,
      };
      return;
    }

    this.nearbyPrompt = null;
  }

  private tick = () => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = Math.min(Math.max((now - this.lastTimeMs) / 1000, 0.001), 0.25);
    const dt = Math.min(rawDt, 0.05);
    this.lastTimeMs = now;

    if (this.phase !== 'paused') {
      this.elapsed += dt;

      if (this.toastTimer > 0) {
        this.toastTimer = Math.max(0, this.toastTimer - rawDt);
        if (this.toastTimer === 0) { this.toastText = null; this.toastAccentHex = null; }
      }

      // Smooth fade curtain for doorway teleports between 2D exteriors & Interior Pockets!
      if (this.pendingTeleport) {
        this.transitionFade = Math.min(1, this.transitionFade + rawDt * 5.2);
        if (this.transitionFade >= 1) {
          const dest = this.pendingTeleport;
          this.pendingTeleport = null;
          this.location = dest.location;
          this.currentRegion = dest.region;
          this.player = createInitialPlayerState(dest.x, dest.z, dest.facing, dest.location);
          this.camLookTarget.set(this.player.x, this.player.y + 1.35, this.player.z);
    this.camVel.set(0, 0, 0);
          this.cameraYaw = 0;
          this.targetCameraYaw = 0;
          this.onProgressChange?.(this.getCurrentCharacterSnapshot());
        }
        this.emitHud();
      } else if (this.transitionFade > 0) {
        this.transitionFade = Math.max(0, this.transitionFade - rawDt * 4.8);
        this.emitHud();
      }

      this.objectWorld?.update(dt, this.camera, this.player.x, this.player.z);
      this.natureGround?.update(dt);
      if (!isEmptyNatureStage()) {
        this.world.update(this.elapsed, dt, this.camera, this.location, false, this.sceneBgColor);
        this.slimes.root.visible = this.location === 'overworld';
        this.worldContent.update(this.elapsed, this.camera, this.location, this.currentRegion);
      }

      if (this.phase !== 'playing') {
        // Menu/seleção: sem nameplate fantasma nem atores remotos vazando
        // atrás da UI; só o player de fundo do título, sem placa.
        this.localActor.setNameTagVisible(false);
        for (const entry of this.remoteActors.values()) entry.actor.group.visible = false;
        this.player.animTime += dt;
        this.player.facingAngle = 0;
        this.player.animState = 'idle';
        const groundY = groundHeightAt(this.player.x, this.player.z, 'overworld');
        this.player.y = groundY;

        const swayYaw = Math.sin(this.elapsed * 0.18) * 0.14;
        this.cameraYaw = swayYaw;
        const dist = 9.6;
        const pitch = 0.24;
        this.camera.position.set(
          this.player.x + Math.sin(swayYaw) * dist,
          groundY + 1.5 + Math.sin(pitch) * dist,
          this.player.z + Math.cos(swayYaw) * dist,
        );
        // Olha um pouco à esquerda do player: ele fica à direita do menu.
        this.camera.lookAt(this.player.x - 1.7, groundY + 1.55, this.player.z - 0.6);

        this.lastDirection = direction8WithHysteresis(
          this.player.facingAngle, this.cameraYaw, this.lastDirection,
        );
        this.localActor.update(
          this.player,
          this.lastDirection,
          this.camera,
          groundY,
          this.appearance,
          true,
          { dt },
        );
        if (!isEmptyNatureStage()) {
          this.slimes.update(dt, this.elapsed, this.camera, this.player, false);
          this.npcs.update(dt, this.elapsed, this.camera, 'overworld', this.player, false);
        }
      } else {
        const input = this.readMovementInput();
        if (this.cameraMode === 'first') {
          this.player.facingAngle = normalizeAngle(this.cameraYaw + Math.PI);
        }

        // Física em passo fixo (120 Hz): mesma trajetória em qualquer
        // fps, sem tremida por dt variável. Eventos agregados do frame.
        this.physicsAccum = Math.min(this.physicsAccum + dt, 0.05);
        const events = {
          footstep: false, jumped: false, landed: false, dashed: false,
          attacked: false, wrapDx: 0, wrapDz: 0,
        };
        const STEP = 1 / 120;
        let firstStep = true;
        while (this.physicsAccum >= STEP) {
          const stepInput = firstStep
            ? input
            : { ...input, jumpPressed: false, dashPressed: false, attackPressed: false };
          const ev = stepPlayerPhysics(this.player, stepInput, this.cameraYaw, STEP, this.location);
          events.footstep ||= ev.footstep;
          events.jumped ||= ev.jumped;
          events.landed ||= ev.landed;
          events.dashed ||= ev.dashed;
          events.attacked ||= ev.attacked;
          events.wrapDx += ev.wrapDx;
          events.wrapDz += ev.wrapDz;
          this.physicsAccum -= STEP;
          firstStep = false;
        }

        // Câmera independente da animação: horizonte sempre, a
        // direção do personagem não altera dist/pitch/yaw.
        this.targetCameraDist = CAMERA_HORIZON.dist;
        this.targetCameraPitch = CAMERA_HORIZON.pitch;
        this.targetCameraYaw = 0;

        // Alpha 1.0 survival: fome drena; zerada, drena a vida.
        // No campo vazio ainda não há comida: fome não drena.
        const survival = isEmptyNatureStage()
          ? { hunger: this.hunger, hp: this.hp }
          : tickSurvival(
              { hunger: this.hunger, hp: this.hp, maxHp: this.maxHp }, dt,
            );
        this.hunger = survival.hunger;
        if (this.hunger <= 25 && !this.hungerWarned && !this.isDead) {
          this.hungerWarned = true;
          this.showToast(
            this.meat > 0
              ? 'Você está com fome! Coma a carne do bolso no HUD.'
              : 'Você está com fome! Derrote criaturas para dropar carne.',
            4,
            '#f59e0b',
          );
        } else if (this.hunger > 45) {
          this.hungerWarned = false;
        }
        if (!this.isDead) {
          this.hp = survival.hp;
          if (this.hp <= 0) this.startPlayerDeath();
        }
        if (this.isDead) {
          this.deathFallT = Math.min(1, this.deathFallT + dt * 2);
          if (Date.now() >= this.playerLiving.respawnAtMs) this.respawnPlayer();
        }
        // Alpha 1.0 montaria: cavalo comandado anda mais rápido.
        if (this.mounted && (input.moveX !== 0 || input.moveZ !== 0) && this.location === 'overworld') {
          const boost = (input.sprint ? 7.5 : 4.5) * dt;
          this.player.x += Math.sin(this.player.facingAngle) * boost;
          this.player.z += Math.cos(this.player.facingAngle) * boost;
        }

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

        const groundY = groundHeightAt(this.player.x, this.player.z, this.location);
        const inSea =
          !isEmptyNatureStage() &&
          isInInfiniteSea(this.player.x, this.player.z, this.location);

        if (isEmptyNatureStage()) {
          this.currentRegion = 'meadow';
          this.targetBgColor.setHex(NATURE_SKY_HEX);
          this.targetFogColor.setHex(NATURE_FOG_HEX);
        } else if (this.location === 'overworld') {
          const nextReg = detectRegionAt(this.player.x, this.player.z);
          if (nextReg !== this.currentRegion) {
            this.currentRegion = nextReg;
            const arrived = REGIONS[nextReg];
            this.showToast(
              `Você entrou em ${arrived.name} — ${arrived.subtitle}`,
              3.6,
              arrived.accentHex,
            );
            this.onProgressChange?.(this.getCurrentCharacterSnapshot());
          }
          const regDef = REGIONS[this.currentRegion];
          this.targetBgColor.setHex(inSea ? 0x6ec3ee : regDef.skyHex);
          this.targetFogColor.setHex(inSea ? 0xa9def4 : regDef.fogHex);
        } else {
          const room = INTERIORS[this.location];
          this.targetBgColor.setHex(room.skyHex);
          this.targetFogColor.setHex(room.skyHex);
        }

        this.sceneBgColor.lerp(this.targetBgColor, Math.min(1, dt * 3.0));
        this.sceneFogColor.lerp(this.targetFogColor, Math.min(1, dt * 3.0));
        const fog = this.scene.fog as THREE.Fog;
        fog.color.copy(this.sceneFogColor);
        // Clima de luz por bioma/interior, interpolado junto do céu/fog.
        const lighting = isEmptyNatureStage()
          ? { ...REGION_LIGHTING.meadow, fogNear: 55, fogFar: 210 }
          : this.location !== 'overworld'
            ? REGION_LIGHTING.interior
            : inSea
              ? REGION_LIGHTING.sea
              : REGION_LIGHTING[this.currentRegion];
        const lightAlpha = Math.min(1, dt * 2.2);
        this.hemiLight.color.lerp(this._lightTmp.setHex(lighting.hemiSky), lightAlpha);
        this.hemiLight.groundColor.lerp(
          this._lightTmp.setHex(lighting.hemiGround),
          lightAlpha,
        );
        this.hemiLight.intensity +=
          (lighting.hemiInt - this.hemiLight.intensity) * lightAlpha;
        this.keyLight.color.lerp(this._lightTmp.setHex(lighting.key), lightAlpha);
        this.keyLight.intensity +=
          (lighting.keyInt - this.keyLight.intensity) * lightAlpha;
        fog.near += (lighting.fogNear - fog.near) * lightAlpha;
        fog.far += (lighting.fogFar - fog.far) * lightAlpha;

        if (events.footstep) {
          this.audio.playFootstep(this.player.animState === 'run');
          this.spawnBurst(
            this.player.x,
            groundY,
            this.player.z,
            inSea ? 4 : this.player.animState === 'run' ? 4 : 2,
            inSea ? 0xbef5ff : 0xeef5d8,
            inSea ? 2.1 : 1.6,
            0.52,
          );
        }
        if (events.jumped) {
          this.audio.playJump();
          this.spawnBurst(this.player.x, groundY, this.player.z, 6, inSea ? 0x93e9ff : 0xd9f2b4, 2.4, 0.7);
        }
        if (events.landed) {
          this.audio.playLand();
          this.camShakeTrauma = Math.min(1, this.camShakeTrauma + 0.18);
          this.spawnBurst(this.player.x, groundY, this.player.z, 8, inSea ? 0xb5f3ff : 0xded6b8, 2.8, 0.74);
        }
        if (events.dashed) {
          this.audio.playDash();
          this.camShakeTrauma = Math.min(1, this.camShakeTrauma + 0.24);
          this.spawnBurst(this.player.x, this.player.y + 0.5, this.player.z, 10, 0xef4444, 3.6, 0.72);
        }

        if (events.attacked) {
          const itemSpec = HELD_ITEMS[this.appearance.weaponId];
          if (itemSpec.category === 'consumable') {
            this.hp = Math.min(this.maxHp, this.hp + itemSpec.healAmount);
            this.audio.playJump();
            this.spawnBurst(
              this.player.x,
              this.player.y + 1.2,
              this.player.z,
              14,
              itemSpec.id === 'mead_mug' ? 0xfbbf24 : 0xf43f5e,
              3.4,
              0.55,
            );
            this.showToast(`Usou ${itemSpec.name}: +${itemSpec.healAmount} HP!`);
          } else {
            this.audio.playSlash(this.player.attackCombo);
            this.camShakeTrauma = Math.min(
              1,
              this.camShakeTrauma + (this.player.attackCombo === 3 ? 0.34 : 0.16),
            );
            if (isEmptyNatureStage()) {
              const sx = this.player.x + Math.sin(this.player.facingAngle) * 1.35;
              const sz = this.player.z + Math.cos(this.player.facingAngle) * 1.35;
              this.spawnBurst(
                sx,
                this.player.y + 0.85,
                sz,
                5,
                new THREE.Color(itemSpec.accentHex).getHex(),
                3.4,
                0.28,
              );
            } else if (this.location === 'overworld') {
              const combat = this.slimes.applyPlayerAttack(
                this.player.x,
                this.player.z,
                this.player.facingAngle,
                itemSpec.damage,
                itemSpec.reach,
                this.localUid,
                this.characterName,
              );
              if (combat.changedSlimes.length > 0) {
                this.onSlimesChanged?.(combat.changedSlimes);
              }
              if (combat.hits > 0) {
                this.camShakeTrauma = Math.min(1, this.camShakeTrauma + 0.25);
                for (const hp of combat.hitPositions) {
                  this.spawnBurst(hp.x, hp.y, hp.z, 9, hp.colorHex, 4.2, 0.52);
                }
              }
              if (combat.defeated > 0) {
                this.slimesDefeated += combat.defeated;
                this.meat += combat.defeated; // Alpha 1.0: criatura dropa carne p/ survival
                this.showToast(`Drop: +${combat.defeated} carne e gelatina de slime (bolso).`);
                this.gold += combat.defeated * 15;
                this.xp += combat.defeated * 35;
                if (this.quest.accepted && !this.quest.completed) {
                  this.quest = {
                    ...this.quest,
                    progress: Math.min(this.quest.targetCount, this.quest.progress + combat.defeated),
                  };
                }
                while (this.xp >= this.level * 100) {
                  this.xp -= this.level * 100;
                  this.level++;
                }
                const nextTotalSlain = this.worldGlobal.totalSlimesSlain + combat.defeated;
                const regName = REGIONS[combat.defeatedRegions[0] || this.currentRegion].slimeName;
                const killMsg = `${this.characterName} derrotou ${regName}!`;
                this.worldGlobal = {
                  ...this.worldGlobal,
                  totalSlimesSlain: nextTotalSlain,
                  lastHeroUid: this.localUid,
                  lastHeroName: this.characterName,
                  lastActionText: killMsg,
                  updatedAtMs: Date.now(),
                };
                this.onWorldImpact?.({
                  kind: 'slime_kill',
                  region: this.currentRegion,
                  location: 'overworld',
                  x: this.player.x,
                  z: this.player.z,
                  message: killMsg,
                  accentHex: '#4ade80',
                  nextGlobal: {
                    beaconColor: this.worldGlobal.beaconColor,
                    totalSlimesSlain: nextTotalSlain,
                    tavernCheersCount: this.worldGlobal.tavernCheersCount,
                    lastActionText: killMsg,
                  },
                });
                this.onProgressChange?.(this.getCurrentCharacterSnapshot());
                this.applyDestructionWitness(
                  combat.defeatedEntities.map((e) => ({
                    group: e.group, x: e.x, z: e.z,
                    location: 'overworld' as const, kind: e.kind, victimId: e.id,
                  })),
                );
              } else if (combat.hits === 0) {
                const sx = this.player.x + Math.sin(this.player.facingAngle) * 1.35;
                const sz = this.player.z + Math.cos(this.player.facingAngle) * 1.35;
                this.spawnBurst(
                  sx,
                  this.player.y + 0.85,
                  sz,
                  5,
                  new THREE.Color(itemSpec.accentHex).getHex(),
                  3.4,
                  0.28,
                );
              }
            }
            // Vivos matáveis: NPC/personagem (qualquer location) e
            // criaturas/árvores vivas (overworld) também apanham.
            // (Fora do estágio vazio; no campo não há vivos ainda.)
            const npcCombat = isEmptyNatureStage()
              ? { hits: 0, defeated: 0, hitPositions: [], drops: { gold: 0, meat: 0, xp: 0 }, defeatedNames: [], defeatedEntities: [] }
              : this.npcs.applyPlayerAttack(
              this.player.x, this.player.z, this.player.facingAngle,
              itemSpec.damage, itemSpec.reach, this.location,
            );
            if (npcCombat.hits > 0) {
              this.camShakeTrauma = Math.min(1, this.camShakeTrauma + 0.22);
              for (const hp of npcCombat.hitPositions) {
                this.spawnBurst(hp.x, hp.y, hp.z, 9, hp.colorHex, 4.2, 0.52);
              }
            }
            if (npcCombat.defeated > 0) {
              this.gold += npcCombat.drops.gold;
              this.meat += npcCombat.drops.meat;
              this.gainXp(npcCombat.drops.xp);
              this.showToast(
                `${npcCombat.defeatedNames.join(', ')} caiu! Drop: +${npcCombat.drops.gold} ouro, +${npcCombat.drops.xp} XP (respawna logo).`,
              );
              this.onProgressChange?.(this.getCurrentCharacterSnapshot());
              this.applyDestructionWitness(
                npcCombat.defeatedEntities.map((e) => ({
                  group: e.group, x: e.x, z: e.z,
                  location: e.location, kind: e.kind, victimId: e.id,
                })),
              );
            }
            if (!isEmptyNatureStage() && this.location === 'overworld') {
              const alphaCombat = this.alphaWorld.applyPlayerAttack(
                this.player.x, this.player.z, this.player.facingAngle,
                itemSpec.damage, itemSpec.reach, this.mounted,
              );
              if (alphaCombat.hits > 0) {
                this.camShakeTrauma = Math.min(1, this.camShakeTrauma + 0.22);
                for (const hp of alphaCombat.hitPositions) {
                  this.spawnBurst(hp.x, hp.y, hp.z, 9, hp.colorHex, 4.2, 0.52);
                }
              }
              if (alphaCombat.defeated > 0) {
                this.gold += alphaCombat.drops.gold;
                this.meat += alphaCombat.drops.meat;
                this.gainXp(alphaCombat.drops.xp);
                this.showToast(
                  `Drop: +${alphaCombat.drops.meat} carne, +${alphaCombat.drops.gold} ouro, +${alphaCombat.drops.xp} XP.`,
                );
                this.onProgressChange?.(this.getCurrentCharacterSnapshot());
              }
              if (alphaCombat.materialDrops.madeira > 0) {
                this.materials.madeira += alphaCombat.materialDrops.madeira;
                this.gainXp(alphaCombat.materialDrops.xp);
                this.showToast(
                  `Árvore derrubada! +${alphaCombat.materialDrops.madeira} madeira (total ${this.materials.madeira}).`,
                );
              }
              this.applyDestructionWitness(
                alphaCombat.defeatedEntities.map((e) => ({
                  group: e.group, x: e.x, z: e.z,
                  location: 'overworld' as const, kind: e.kind, victimId: e.id,
                })),
              );
              if (this.mounted && !this.alphaWorld.horseAlive()) {
                this.mounted = false;
                this.showToast('Seu cavalo caiu! Ele respawna na pradaria.');
              }
            }
            // Decoração (duração, não vida): ataque acerta no mundo
            // aberto e nos interiores — bancada, banco, árvore, pedra...
            const decorCombat = isEmptyNatureStage()
              ? { hits: 0, hitPositions: [], broken: [], drops: { madeira: 0, pedra: 0, cristal: 0, gold: 0, xp: 0 } }
              : this.decorations.applyPlayerAttack(
              this.player.x, this.player.z, this.player.facingAngle,
              itemSpec.damage, itemSpec.reach, this.location,
            );
            if (decorCombat.hits > 0) {
              this.camShakeTrauma = Math.min(1, this.camShakeTrauma + 0.18);
              for (const hp of decorCombat.hitPositions) {
                this.spawnBurst(hp.x, hp.y, hp.z, 7, hp.colorHex, 3.6, 0.45);
              }
            }
            if (decorCombat.broken.length > 0) {
              const d = decorCombat.drops;
              this.materials.madeira += d.madeira;
              this.materials.pedra += d.pedra;
              this.materials.cristal += d.cristal;
              this.gold += d.gold;
              this.gainXp(d.xp);
              const parts = [
                d.madeira > 0 ? `+${d.madeira} madeira` : '',
                d.pedra > 0 ? `+${d.pedra} pedra` : '',
                d.cristal > 0 ? `+${d.cristal} cristal` : '',
                d.gold > 0 ? `+${d.gold} ouro` : '',
              ].filter(Boolean).join(', ');
              this.showToast(
                `${decorCombat.broken.map((b) => b.label).join(', ')} quebrou!${parts ? ` Drop: ${parts}.` : ''}`,
              );
              this.onProgressChange?.(this.getCurrentCharacterSnapshot());
              this.applyDestructionWitness(
                decorCombat.broken.map((b) => ({
                  group: b.group, x: b.x, z: b.z,
                  location: b.location, kind: 'decoration' as const,
                  victimId: b.instanceId,
                })),
              );
            }
          }
        }

        // Camera damping
        this.cameraYaw = THREE.MathUtils.damp(this.cameraYaw, this.targetCameraYaw, 14, dt);
        this.cameraDist = THREE.MathUtils.damp(this.cameraDist, this.targetCameraDist, 9, dt);
        this.cameraPitch = clampCameraPitch(THREE.MathUtils.damp(this.cameraPitch, clampCameraPitch(this.targetCameraPitch), 9, dt));
        this.fpPitch = THREE.MathUtils.damp(this.fpPitch, this.targetFpPitch, 14, dt);

        this.camShakeTrauma = Math.max(0, this.camShakeTrauma - dt * 2.4);
        const shake = this.camShakeTrauma * this.camShakeTrauma * 0.22;

        if (this.cameraMode === 'first') {
          const isMoving = this.player.animState === 'walk' || this.player.animState === 'run';
          const bobY = isMoving ? Math.sin(this.player.gaitPhase * 2) * 0.055 : 0;
          const eyeY = this.player.y + 1.56 + bobY;
          this._desiredCamPos.set(this.player.x, eyeY, this.player.z);
          if (shake > 0.001) {
            this._desiredCamPos.x += Math.sin(this.elapsed * 61) * shake * 0.3;
            this._desiredCamPos.y += Math.cos(this.elapsed * 53) * shake * 0.3;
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
    this.camVel.set(0, 0, 0);
        } else {
          // Follow com mola criticamente amortecida + leve antecipação
          // pela velocidade: personagem centralizado, sem jitter,
          // sem balançar, independente da animação.
          const lead = 0.1;
          const [lookX, velX] = criticallyDamped(
            this.camLookTarget.x, this.camVel.x,
            this.player.x + this.player.vx * lead, 0.15, dt,
          );
          const [lookY, velY] = criticallyDamped(
            this.camLookTarget.y, this.camVel.y,
            this.player.y + 1.32, 0.2, dt,
          );
          const [lookZ, velZ] = criticallyDamped(
            this.camLookTarget.z, this.camVel.z,
            this.player.z + this.player.vz * lead, 0.15, dt,
          );
          this.camLookTarget.set(lookX, lookY, lookZ);
          this.camVel.set(velX, velY, velZ);
    this.camVel.set(0, 0, 0);

          // In cozy interiors, clamp camera distance cleanly inside the room so back wall never clips!
          const effectiveDist =
            this.location === 'overworld' ? this.cameraDist : Math.min(this.cameraDist, 9.2);
          const horiz = Math.cos(this.cameraPitch) * effectiveDist;
          const vert = Math.sin(this.cameraPitch) * effectiveDist;
          const cx = this.camLookTarget.x + Math.sin(this.cameraYaw) * horiz;
          const cz = this.camLookTarget.z + Math.cos(this.cameraYaw) * horiz;

          this._desiredCamPos.set(
            cx,
            Math.max(groundHeightAt(cx, cz, this.location) + 1.15, this.camLookTarget.y + vert),
            cz,
          );
          if (shake > 0.001) {
            this._desiredCamPos.x += Math.sin(this.elapsed * 61) * shake * 0.5;
            this._desiredCamPos.y += Math.cos(this.elapsed * 53) * shake * 0.5;
          }
          this.camera.position.copy(this._desiredCamPos);
          this.camera.lookAt(this.camLookTarget);
        }

        this.keyLight.position.set(this.player.x + 20, this.player.y + 30, this.player.z + 18);
        this.keyLight.target.position.set(this.player.x, this.player.y, this.player.z);

        this.localActor.setNameTagVisible(this.cameraMode !== 'first');
        this.lastDirection = direction8WithHysteresis(
          this.player.facingAngle, this.cameraYaw, this.lastDirection,
        );
        const topDown = false; // sprite sempre em pé (FireRed), nunca deitado
        this.localActor.update(
          this.player,
          this.lastDirection,
          this.camera,
          groundY,
          this.appearance,
          this.cameraMode !== 'first',
          {
            topDown,
            dt,
            fallT: this.deathFallT,
            flash: Date.now() - this.lastDamageAtMs < 180,
          },
        );

        let contactDamage = 0;
        if (!isEmptyNatureStage()) {
          if (this.location === 'overworld') {
            contactDamage += this.slimes.update(
              dt, this.elapsed, this.camera, this.player, topDown,
            ).damageToPlayer;
          }
          contactDamage += this.alphaWorld.update(
            dt, this.elapsed, this.camera, this.location, this.player, this.mounted, topDown,
          ).damageToPlayer;
          contactDamage += this.npcs.update(
            dt, this.elapsed, this.camera, this.location, this.player, topDown,
          ).damageToPlayer;
          this.decorations.update(dt, this.camera, this.location, topDown);
        }
        if (contactDamage > 0) this.damagePlayer(contactDamage);
        this.updateRemoteActors(dt);
        this.updateProximityPrompts();
      }

      this.updateParticles(dt);

      const emitInterval =
        this.player.animState === 'attack' ||
        this.cameraMode === 'first' ||
        this.transitionFade > 0
          ? 0.04
          : 0.1;
      this.hudEmitAccum += dt;
      if (this.hudEmitAccum >= emitInterval) {
        this.hudEmitAccum = 0;
        this.emitHud();
      }
    } else {
      // Pausado: placas de nome fora da tela (nada vazando no menu).
      this.localActor.setNameTagVisible(false);
      for (const entry of this.remoteActors.values()) {
        entry.actor.setNameTagVisible(false);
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
    this.natureGround?.dispose();
    this.npcs.dispose();
    this.worldContent.dispose();
    this.alphaWorld.dispose();
    this.decorations.dispose();
    this.slimes.dispose();
    this.world.dispose();
    this.textures.dispose();
    this.renderer.dispose();

    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
