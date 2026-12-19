export type GamePhase =
  | 'title'
  | 'auth'
  | 'characters'
  | 'worldmap'
  | 'playing'
  | 'paused'
  | 'exited';

export type SpriteDirection = 'S' | 'SE' | 'E' | 'NE' | 'N' | 'NW' | 'W' | 'SW';

export type ChibiAnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'jump'
  | 'fall'
  | 'land'
  | 'dash'
  | 'attack';

export type CameraMode = 'first' | 'third' | 'tactical' | 'topdown' | 'firered';

export type RegionId = 'meadow' | 'magma' | 'mountains' | 'beach';

export type TransportType = 'train' | 'armored_train' | 'zeppelin' | 'ship';

export type InteriorId =
  | 'tavern'
  | 'blacksmith'
  | 'alchemist'
  | 'house'
  | 'train_meadow'
  | 'train_magma'
  | 'zeppelin_mountains'
  | 'ship_beach';

export type LocationId = 'overworld' | InteriorId;

export type ArmorId = 'none' | 'gothic_plate';

export type HeldItemId =
  | 'none'
  | 'gothic_sword'
  | 'silicon_blade'
  | 'forge_hammer'
  | 'silicon_staff'
  | 'mead_mug'
  | 'health_potion';

/** Cloud-schema compatible weapon subset for legacy character saves */
export type WeaponId = HeldItemId;

export type HairTone = 'obsidian' | 'ash' | 'crimson' | 'ivory';

export type EyeTone = 'crimson' | 'cyan' | 'amber' | 'emerald';

export type BeaconColorId = 'cyan' | 'crimson' | 'amber' | 'emerald';

export interface CharacterAppearance {
  hairTone: HairTone;
  eyeTone: EyeTone;
  armorId: ArmorId;
  weaponId: HeldItemId;
}

export interface CharacterSlotData {
  slotIndex: number;
  ownerId: string;
  /** Permanent, globally unique character identity (multiplayer lease key). */
  characterId?: string;
  name: string;
  hairTone: HairTone;
  eyeTone: EyeTone;
  armorId: ArmorId;
  weaponId: HeldItemId;
  region: RegionId;
  level: number;
  xp: number;
  slimesDefeated: number;
  posX: number;
  posY: number;
  posZ: number;
}

export interface RemotePlayerPresence extends CharacterAppearance {
  uid: string;
  playerId: string;
  characterId?: string;
  characterName: string;
  region: RegionId;
  location: LocationId;
  x: number;
  y: number;
  z: number;
  facingAngle: number;
  animState: ChibiAnimState;
  active: boolean;
  updatedAtMs: number;
}

export interface WorldSlimeSyncState {
  slimeId: string;
  region: RegionId;
  hp: number;
  maxHp: number;
  respawnAtMs: number;
  lastHitByUid: string;
  lastHitByName: string;
  hitSeq: number;
  x: number;
  z: number;
}

export interface WorldGlobalState {
  beaconColor: BeaconColorId;
  totalSlimesSlain: number;
  tavernCheersCount: number;
  lastHeroUid: string;
  lastHeroName: string;
  lastActionText: string;
  updatedAtMs: number;
}

export type WorldEventKind = 'slime_kill' | 'tavern_round' | 'beacon_pulse' | 'player_join';

export interface WorldActionEvent {
  id: string;
  actorUid: string;
  actorName: string;
  kind: WorldEventKind;
  region: RegionId;
  location: LocationId;
  x: number;
  z: number;
  message: string;
  accentHex: string;
  createdAtMs: number;
}

export interface MovementInput {
  moveX: number;
  moveZ: number;
  sprint: boolean;
  jumpPressed: boolean;
  jumpHeld: boolean;
  dashPressed: boolean;
  attackPressed: boolean;
}

export interface PlayerState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  facingAngle: number;
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  dashTimer: number;
  dashCooldown: number;
  dashDirX: number;
  dashDirZ: number;
  attackTimer: number;
  attackDuration: number;
  attackCombo: number;
  comboResetTimer: number;
  landTimer: number;
  animState: ChibiAnimState;
  gaitPhase: number;
  animTime: number;
  scaleX: number;
  scaleY: number;
  stepDistAccum: number;
}

export interface PhysicsStepEvents {
  footstep: boolean;
  jumped: boolean;
  landed: boolean;
  dashed: boolean;
  attacked: boolean;
  /** Imperceptible infinite-ocean radial treadmill shift applied this frame (0 on land) */
  wrapDx: number;
  wrapDz: number;
}

export type NpcRole =
  | 'barkeep'
  | 'blacksmith'
  | 'alchemist'
  | 'conductor'
  | 'elder'
  | 'mage';

export interface NpcDefinition {
  id: string;
  name: string;
  title: string;
  role: NpcRole;
  /** Alpha 1.0: classe/subclasse do personagem (quest inata). */
  npcClass?: 'lojista' | 'mercenario' | 'aldeao' | 'guerreiro';
  subclass?: 'ferreiro' | 'alquimista' | 'patrulheiro' | 'policial' | 'criminoso' | null;
  location: LocationId;
  x: number;
  z: number;
  heldItem: HeldItemId;
  greeting: string;
  loreLine: string;
}

export interface ActivePrompt {
  kind: 'portal' | 'npc' | 'beacon' | 'mount';
  id: string;
  label: string;
  sublabel: string;
}

export interface QuestState {
  id: string;
  title: string;
  targetCount: number;
  progress: number;
  accepted: boolean;
  completed: boolean;
  rewardGold: number;
  rewardXp: number;
}

export interface HudState {
  phase: GamePhase;
  characterName: string;
  level: number;
  xp: number;
  xpToNext: number;
  hp: number;
  maxHp: number;
  gold: number;
  slimesDefeated: number;
  region: RegionId;
  location: LocationId;
  locationLabel: string;
  inVehicle: boolean;
  vehicleLabel: string;
  inInfiniteSea: boolean;
  pointerLocked: boolean;
  animState: ChibiAnimState;
  direction: SpriteDirection;
  cameraMode: CameraMode;
  armorId: ArmorId;
  weaponId: HeldItemId;
  ownedItems: HeldItemId[];
  ownedArmor: boolean;
  attackProgress: number;
  isMoving: boolean;
  muted: boolean;
  dashReadyPct: number;
  onlinePlayersCount: number;
  onlineRoster: Array<{
    uid: string;
    name: string;
    locationLabel: string;
    isSelf: boolean;
  }>;
  isOnlineMode: boolean;
  playerX: number;
  playerZ: number;
  nearbyPrompt: ActivePrompt | null;
  activeNpcId: string | null;
  quest: QuestState;
  worldGlobal: WorldGlobalState;
  worldFeed: WorldActionEvent[];
  transitionFade: number;
  toastText: string | null;
  /** Cor de destaque do toast (ex.: cor do Farol Silícico) e chave p/ reanimar. */
  toastAccentHex?: string | null;
  toastKey?: number;
  /** Alpha 1.0 survival + montaria. */
  hunger: number;
  meat: number;
  mounted: boolean;
  ownedSaddle: boolean;
  /** Grande atualização: morte/respawn do player (opcional p/ não quebrar a UI). */
  isDead?: boolean;
  respawnInSec?: number;
  /** Zona do mundo dividido onde o player está (WorldZones). */
  zoneName?: string;
  groundId?: string;
}
