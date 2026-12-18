import * as THREE from 'three';
import {
  ABILITIES,
  type AbilityId,
  type CastleZone,
  type DialogueChoice,
  type DialogueNode,
  type FloatingDamage,
  type GameScreenState,
  type HudSnapshot,
  type CharacterHeritage,
  type MinimapEntity,
  type SaveGameData,
} from './types';
import {
  ALL_ABILITIES_LIST,
  applyXpGain,
  calculateCombatDamage,
  canCastAbility,
  computePlayerStats,
  consumeItem,
  createDefaultInventory,
  DEFAULT_ACTIVE_ABILITIES,
  ITEMS_CATALOG,
  resolveCircleAabbCollision,
} from './RpgRules';
import { createPixelTextures, type PixelTextureSet } from './PixelTextures';
import { createGameRenderer, type GameRendererRig } from './Renderer';
import { buildCrimsonCastleWorld, type CrimsonCastleWorld } from './World';
import { buildHeroModel, buildNpcModel, type HeroRig } from './Characters';
import { PooledVfxSystem } from './VfxAndAbilities';
import {
  spawnCrimsonCastleEnemies,
  updateEnemiesAI,
  type EnemyEntity,
} from './EnemiesAndAI';
import { DIALOGUE_TREES, getQuestStep, MAIN_QUEST_TITLE } from './QuestsAndDialogue';
import { SuperDjAudioEngine } from './Audio';
import { InputManager } from './Input';
import { saveGameEverywhere } from './SaveSystem';

const _vec3 = new THREE.Vector3();
const _camGoal = new THREE.Vector3();
const _camLook = new THREE.Vector3();
const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();

export class SiliconAgeEngine {
  private rig: GameRendererRig;
  private textures: PixelTextureSet;
  private world: CrimsonCastleWorld;
  private hero: HeroRig;
  private vfx: PooledVfxSystem;
  private enemies: EnemyEntity[] = [];
  private npcs: Array<{ id: string; x: number; z: number; mesh: THREE.Group }> = [];
  public audio: SuperDjAudioEngine;
  public input: InputManager;

  private onHudUpdate: (snap: HudSnapshot) => void;
  private hudEmitTimer = 0;
  private disposed = false;
  private frameHandle = 0;
  private lastTimestamp = 0;
  private elapsedTime = 0;
  private hitstopTimer = 0;

  // Game state
  private screen: GameScreenState = 'title';
  private victory = false;
  private playTimeSec = 0;
  private enemiesDefeated = 0;
  private damageTaken = 0;

  // Player state
  private px = 0;
  private py = 0;
  private pz = 46;
  private vx = 0;
  private vy = 0;
  private vz = 0;
  private yaw = 0; // 0 = facing North (-Z) toward the Bridge, Castle & Blood Moon!
  private grounded = true;
  private coyoteTimer = 0;
  private squashX = 1;
  private squashY = 1;
  private gaitPhase = 0;
  private footstepTimer = 0;

  // Stats & RPG progression (starts Lv.15 matching reference HUD feel or Lv.1 scalable)
  private level = 15;
  private xp = 0;
  private hp = 960;
  private maxHp = 960;
  private ghostHp = 960;
  private mp = 420;
  private maxMp = 420;
  private stamina = 100;
  private maxStamina = 100;
  private gold = 120;
  private atk = 78;
  private def = 32;

  private heritage: CharacterHeritage | null = null;
  private equippedWeapon = 'crimson_blade';
  private equippedArmor = 'obsidian_plate';
  private equippedRelic = '';
  private inventory: Record<string, number> = createDefaultInventory();
  private activeAbilities: AbilityId[] = [...DEFAULT_ACTIVE_ABILITIES];
  private unlockedAbilities: AbilityId[] = [...ALL_ABILITIES_LIST];
  private abilityCooldowns: Record<AbilityId, number> = {
    enxame: 0,
    ruptura: 0,
    escudo: 0,
    distorcao: 0,
    sobrecarga: 0,
    reconstrucao: 0,
  };

  // Combat state
  private attackTimer = 0;
  private attackDuration = 0.28;
  private attackIsHeavy = false;
  private attackHitApplied = false;
  private comboStep = 0;
  private comboResetTimer = 0;
  private dodgeTimer = 0;
  private dodgeCooldown = 0;
  private isBlocking = false;
  private parryWindowTimer = 0;
  private shieldTimer = 0;
  private overdriveTimer = 0;
  private invulnTimer = 0;

  // Dragon Mount & World Flags
  private dragonUnlocked = false;
  private dragonMounted = false;
  private secretFound = false;
  private bossDefeated = false;
  private questStage = 0;

  // Camera rig
  private camYaw = 0;
  private camPitch = 0.14;
  private camDistance = 7.4;
  private camTrauma = 0;
  private raycaster = new THREE.Raycaster();

  // Dialogue, Prompts & Floating Damage
  private activeDialogue: DialogueNode | null = null;
  private interactPrompt: string | null = null;
  private nearestInteractableId: string | null = null;
  private floatingDamages: FloatingDamage[] = [];
  private damageIdCounter = 1;
  private toastMessage: string | null = null;
  private toastTimer = 0;
  private inCombat = false;
  private activeBoss: EnemyEntity | null = null;

  constructor(mountEl: HTMLElement, onHudUpdate: (snap: HudSnapshot) => void) {
    this.onHudUpdate = onHudUpdate;
    this.rig = createGameRenderer(mountEl);
    this.textures = createPixelTextures(this.rig.maxAnisotropy);
    this.world = buildCrimsonCastleWorld(this.textures, this.rig.isSoftwareGl);
    this.rig.scene.add(this.world.group);

    this.hero = buildHeroModel(this.textures.contactShadow);
    this.rig.scene.add(this.hero.root);

    this.vfx = new PooledVfxSystem(this.rig.scene);
    this.audio = new SuperDjAudioEngine();
    this.input = new InputManager();
    this.input.attach(this.rig.renderer.domElement);

    // Spawn NPCs: Elaris on Exterior Lookout, Irmão Corvus in Courtyard
    const elaris = buildNpcModel(this.textures.contactShadow, 'elaris');
    elaris.position.set(4.5, 0, 42.5);
    elaris.rotation.y = Math.PI * 0.75;
    this.rig.scene.add(elaris);
    this.npcs.push({ id: 'npc_elaris', x: 4.5, z: 42.5, mesh: elaris });
    this.world.interactables.push({
      id: 'npc_elaris',
      kind: 'npc',
      label: 'Falar com Elaris, a Arquivista',
      x: 4.5,
      z: 42.5,
      radius: 3.1,
      mesh: elaris,
    });

    const corvus = buildNpcModel(this.textures.contactShadow, 'corvus');
    corvus.position.set(-14.5, 0, 8.5);
    corvus.rotation.y = -Math.PI * 0.35;
    this.rig.scene.add(corvus);
    this.npcs.push({ id: 'npc_corvus', x: -14.5, z: 8.5, mesh: corvus });
    this.world.interactables.push({
      id: 'npc_corvus',
      kind: 'npc',
      label: 'Falar com Irmão Corvus',
      x: -14.5,
      z: 8.5,
      radius: 3.1,
      mesh: corvus,
    });

    this.recomputeStats(true);
    this.enemies = spawnCrimsonCastleEnemies(this.rig.scene, this.textures.contactShadow, false);
    this.hero.root.position.set(this.px, this.py, this.pz);

    // Pre-warm shaders once on hardware GPU
    if (!this.rig.isSoftwareGl) {
      this.rig.renderer.compile(this.rig.scene, this.rig.camera);
    }

    this.emitHud();
    this.lastTimestamp = performance.now();
    this.scheduleNextFrame();
  }

  private recomputeStats(fillVitals = false): void {
    const computed = computePlayerStats({
      level: this.level,
      xp: this.xp,
      baseAtk: 30,
      baseDef: 10,
      baseHp: 280,
      baseMp: 168,
      equippedWeapon: this.equippedWeapon,
      equippedArmor: this.equippedArmor,
      equippedRelic: this.equippedRelic,
    });
    const inherited = this.heritage?.bonuses;
    this.atk = computed.atk + (inherited?.attack ?? 0);
    this.def = computed.def + (inherited?.defense ?? 0);
    this.maxHp = computed.maxHp + (inherited?.vitality ?? 0);
    this.maxMp = computed.maxMp + (inherited?.ether ?? 0);
    if (fillVitals) {
      this.hp = this.maxHp;
      this.ghostHp = this.maxHp;
      this.mp = this.maxMp;
    } else {
      this.hp = Math.min(this.hp, this.maxHp);
      this.mp = Math.min(this.mp, this.maxMp);
    }
    this.hero.setWeaponVisual(this.equippedWeapon);
  }

  public startNewGame(heritage?: CharacterHeritage): void {
    this.audio.unlock();
    this.heritage = heritage ?? null;
    this.resetWorldState();
    this.screen = 'playing';
    document.body.dataset.state = 'playing';
    this.input.clearAll();
    this.input.enabled = true;
    this.showToast('Castelo Carmesim — Fale com Elaris ou atravesse a Ponte!');
    this.emitHud();
  }

  public loadSave(save: SaveGameData): void {
    this.audio.unlock();
    this.heritage = save.heritage ?? null;
    this.resetWorldState(save.bossDefeated);
    this.level = save.level || 15;
    this.xp = save.xp || 0;
    this.gold = save.gold || 0;
    this.playTimeSec = save.playTimeSec || 0;
    this.px = save.posX ?? 0;
    this.py = save.posY ?? 0;
    this.pz = save.posZ ?? 46;
    this.equippedWeapon = save.equippedWeapon || 'crimson_blade';
    this.equippedArmor = save.equippedArmor || 'obsidian_plate';
    this.equippedRelic = save.equippedRelic || '';
    this.inventory = { ...createDefaultInventory(), ...save.inventory };
    this.activeAbilities =
      save.activeAbilities.length === 4 ? [...save.activeAbilities] : [...DEFAULT_ACTIVE_ABILITIES];
    this.unlockedAbilities =
      save.unlockedAbilities.length > 0 ? [...save.unlockedAbilities] : [...ALL_ABILITIES_LIST];
    this.questStage = save.questStage || 0;
    this.secretFound = Boolean(save.secretFound);
    this.bossDefeated = Boolean(save.bossDefeated);
    this.dragonUnlocked = Boolean(save.dragonUnlocked);
    if (this.secretFound) {
      this.world.openSecretWall();
    }

    this.recomputeStats(false);
    this.hp = Math.max(100, Math.min(this.maxHp, save.hp || this.maxHp));
    this.ghostHp = this.hp;
    this.mp = Math.max(0, Math.min(this.maxMp, save.mp || this.maxMp));
    this.hero.root.position.set(this.px, this.py, this.pz);

    this.screen = 'playing';
    document.body.dataset.state = 'playing';
    this.input.clearAll();
    this.input.enabled = true;
    this.showToast(`Progresso carregado — ${this.world.getZoneLabel(this.world.getZoneAt(this.px, this.pz))}`);
    this.emitHud();
  }

  public buildSavePayload(slotId = 'autosave'): SaveGameData {
    return {
      slotId,
      slotName: this.world.getZoneLabel(this.world.getZoneAt(this.px, this.pz)),
      heritage: this.heritage ?? undefined,
      region: 'Império Carmesim',
      level: this.level,
      xp: this.xp,
      hp: Math.round(this.hp),
      maxHp: Math.round(this.maxHp),
      mp: Math.round(this.mp),
      maxMp: Math.round(this.maxMp),
      gold: this.gold,
      playTimeSec: Math.round(this.playTimeSec),
      posX: this.px,
      posY: this.py,
      posZ: this.pz,
      equippedWeapon: this.equippedWeapon,
      equippedArmor: this.equippedArmor,
      equippedRelic: this.equippedRelic,
      activeAbilities: [...this.activeAbilities],
      unlockedAbilities: [...this.unlockedAbilities],
      inventory: { ...this.inventory },
      questStage: this.questStage,
      secretFound: this.secretFound,
      bossDefeated: this.bossDefeated,
      dragonUnlocked: this.dragonUnlocked,
      savedAt: Date.now(),
    };
  }

  public async triggerManualSave(): Promise<void> {
    const res = await saveGameEverywhere(this.buildSavePayload('slot_1'));
    if (res.cloud) {
      this.showToast('Jogo salvo (IndexedDB + Nuvem Google)!');
    } else if (res.local) {
      this.showToast('Jogo salvo localmente (IndexedDB)!');
    }
    this.emitHud();
  }

  private resetWorldState(bossAlreadyDefeated = false): void {
    for (const e of this.enemies) {
      this.rig.scene.remove(e.rig.root);
    }
    this.vfx.clearProjectiles();
    this.enemies = spawnCrimsonCastleEnemies(
      this.rig.scene,
      this.textures.contactShadow,
      bossAlreadyDefeated,
    );
    this.px = 0;
    this.py = 0;
    this.pz = 46;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.yaw = 0;
    this.camYaw = 0;
    this.camPitch = 0.14;
    this.level = 15;
    this.xp = 0;
    this.gold = 120;
    this.playTimeSec = 0;
    this.enemiesDefeated = 0;
    this.damageTaken = 0;
    this.victory = false;
    this.equippedWeapon = 'crimson_blade';
    this.equippedArmor = 'obsidian_plate';
    this.equippedRelic = '';
    this.inventory = createDefaultInventory();
    this.activeAbilities = [...DEFAULT_ACTIVE_ABILITIES];
    this.questStage = 0;
    this.secretFound = false;
    this.bossDefeated = bossAlreadyDefeated;
    this.dragonUnlocked = false;
    this.dragonMounted = false;
    this.hero.dragonGroup.visible = false;
    this.activeDialogue = null;
    this.recomputeStats(true);
    this.hero.root.position.set(this.px, this.py, this.pz);
  }

  public setPaused(paused: boolean): void {
    if (this.screen === 'title' || this.screen === 'gameover') return;
    this.screen = paused ? 'paused' : 'playing';
    document.body.dataset.state = this.screen;
    if (paused) {
      this.input.clearAll();
      document.exitPointerLock?.();
    }
    this.emitHud();
  }

  public returnToTitle(): void {
    this.screen = 'title';
    document.body.dataset.state = 'title';
    this.activeDialogue = null;
    this.input.clearAll();
    document.exitPointerLock?.();
    this.emitHud();
  }

  public setUiOverlayOpen(open: boolean): void {
    this.input.enabled = !open && !this.activeDialogue;
    if (open) this.input.clearAll();
  }

  public selectDialogueChoice(choice: DialogueChoice): void {
    this.audio.unlock();
    if (choice.action === 'advance_quest' && this.questStage < 1) {
      this.questStage = 1;
      this.showToast('Missão Atualizada: Atravesse a Ponte e purifique o Pátio!');
    } else if (choice.action === 'heal_full') {
      this.hp = this.maxHp;
      this.ghostHp = this.maxHp;
      this.mp = this.maxMp;
      this.audio.playSfx('heal');
      this.vfx.spawnBurst(this.px, this.py + 1.2, this.pz, 18, 0x10b981, 4.5, 2, 1.0, 0.7);
      this.showToast('HP e MP restaurados completamente!');
    } else if (choice.action === 'grant_potion') {
      this.inventory.crimson_flask = (this.inventory.crimson_flask || 0) + 1;
      this.audio.playSfx('chest');
      this.showToast('Recebeu +1 Frasco Carmesim!');
    } else if (choice.action === 'unlock_hint') {
      this.showToast('Pista registrada: Biblioteca Arcana na Ala Oeste.');
    }

    if (choice.nextNodeId && DIALOGUE_TREES[choice.nextNodeId]) {
      this.activeDialogue = DIALOGUE_TREES[choice.nextNodeId];
    } else {
      this.activeDialogue = null;
      this.input.enabled = true;
    }
    this.emitHud();
  }

  public useQuickItem(slotIndex: number): void {
    const order = ['crimson_flask', 'ether_vial', 'nano_crystal', 'crimson_key'];
    const itemId = order[slotIndex];
    if (!itemId) return;
    if (itemId === 'crimson_key') {
      this.showToast('Use a Chave da Biblioteca no Monólito Secreto na Ala Oeste!');
      return;
    }
    const res = consumeItem(this.inventory, itemId, this.hp, this.maxHp, this.mp, this.maxMp);
    if (res.used) {
      this.inventory = res.inventory;
      const healedHp = Math.round(res.hp - this.hp);
      this.hp = res.hp;
      this.mp = res.mp;
      this.audio.playSfx('heal');
      this.vfx.spawnBurst(this.px, this.py + 1.2, this.pz, 14, itemId === 'ether_vial' ? 0x22d3ee : 0xef4444, 4, 2, 0.9, 0.6);
      if (healedHp > 0) this.spawnFloatingText(this.px, this.py + 2.2, this.pz, `+${healedHp}`, 'heal');
      this.showToast(res.message);
      this.emitHud();
    } else {
      this.showToast(res.message);
    }
  }

  public equipItem(itemId: string): void {
    const def = ITEMS_CATALOG[itemId];
    if (!def || (this.inventory[itemId] || 0) <= 0) return;
    if (def.category === 'weapon') this.equippedWeapon = itemId;
    else if (def.category === 'armor') this.equippedArmor = itemId;
    else if (def.category === 'relic') this.equippedRelic = itemId;
    else if (def.category === 'consumable') {
      const idx = ['crimson_flask', 'ether_vial', 'nano_crystal'].indexOf(itemId);
      if (idx >= 0) this.useQuickItem(idx);
      return;
    }
    this.recomputeStats(false);
    this.audio.playSfx('chest');
    this.showToast(`${def.name} equipado!`);
    this.emitHud();
  }

  public assignAbilitySlot(slotIndex: number, abilityId: AbilityId): void {
    if (slotIndex < 0 || slotIndex > 3) return;
    const existingIdx = this.activeAbilities.indexOf(abilityId);
    if (existingIdx >= 0) {
      const prev = this.activeAbilities[slotIndex];
      this.activeAbilities[slotIndex] = abilityId;
      this.activeAbilities[existingIdx] = prev;
    } else {
      this.activeAbilities[slotIndex] = abilityId;
    }
    this.showToast(`${ABILITIES[abilityId].name} vinculado ao slot ${slotIndex + 1}`);
    this.emitHud();
  }

  public triggerAbilitySlot(slotIndex: number): void {
    const abilityId = this.activeAbilities[slotIndex];
    if (!abilityId || this.screen !== 'playing' || this.activeDialogue) return;
    const def = ABILITIES[abilityId];
    if (!canCastAbility(this.mp, def.mpCost, this.abilityCooldowns[abilityId])) {
      this.showToast(this.mp < def.mpCost ? 'MP insuficiente!' : `${def.name} em recarga!`);
      return;
    }

    this.mp -= def.mpCost;
    this.abilityCooldowns[abilityId] = def.cooldown;

    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);

    if (abilityId === 'enxame') {
      // Launch 5 homing nanorobot projectiles
      this.audio.playSfx('magic_swarm');
      for (let i = -2; i <= 2; i++) {
        const spread = this.yaw + i * 0.24;
        this.vfx.spawnProjectile({
          fromPlayer: true,
          homing: true,
          x: this.px + fwdX * 0.8,
          y: this.py + 1.4,
          z: this.pz + fwdZ * 0.8,
          vx: -Math.sin(spread) * 15,
          vy: 0,
          vz: -Math.cos(spread) * 15,
          damage: Math.round(this.atk * 0.72),
          colorHex: 0x22d3ee,
          life: 2.2,
        });
      }
      this.vfx.spawnBurst(this.px, this.py + 1.3, this.pz, 14, 0x22d3ee, 5, 0, 0.9, 0.45);
    } else if (abilityId === 'ruptura') {
      // Molecular destabilization AoE blast
      this.audio.playSfx('magic_rupture');
      this.camTrauma = Math.min(1, this.camTrauma + 0.55);
      this.vfx.spawnShockwave(this.px, this.py, this.pz, 8.2, 0xa855f7, 0.55);
      this.vfx.spawnBurst(this.px, this.py + 1.0, this.pz, 28, 0xc084fc, 8, -4, 1.1, 0.65);
      for (const e of this.enemies) {
        if (e.state === 'dead' || e.state === 'dying') continue;
        const d = Math.hypot(e.x - this.px, e.z - this.pz);
        if (d < 8.4) {
          const dmg = Math.round(this.atk * 2.15);
          this.damageEnemy(e, dmg, true, (e.x - this.px) * 1.4, (e.z - this.pz) * 1.4, 'magic');
          if (e.archetype !== 'boss_malakor') {
            e.state = 'stagger';
            e.stateTimer = 0.85;
          }
        }
      }
    } else if (abilityId === 'escudo') {
      this.audio.playSfx('magic_shield');
      this.shieldTimer = 6.5;
      this.vfx.spawnShockwave(this.px, this.py, this.pz, 3.0, 0x06b6d4, 0.4);
      this.showToast('Barreira Silícica ativa!');
    } else if (abilityId === 'distorcao') {
      // Spatial warp dash forward damaging anything in path
      this.audio.playSfx('magic_warp');
      this.vfx.spawnBurst(this.px, this.py + 1.1, this.pz, 16, 0xef4444, 5, 0, 1.0, 0.4);
      const startX = this.px;
      const startZ = this.pz;
      for (let step = 1; step <= 6; step++) {
        const nx = this.px + fwdX * 1.15;
        const nz = this.pz + fwdZ * 1.15;
        const col = resolveCircleAabbCollision(nx, nz, 0.55, this.world.colliders);
        this.px = col.x;
        this.pz = col.z;
        if (col.collided) break;
      }
      this.invulnTimer = Math.max(this.invulnTimer, 0.35);
      this.vfx.spawnBurst(this.px, this.py + 1.1, this.pz, 18, 0x22d3ee, 6, 0, 1.0, 0.45);
      for (const e of this.enemies) {
        if (e.state === 'dead' || e.state === 'dying') continue;
        const midX = (startX + this.px) * 0.5;
        const midZ = (startZ + this.pz) * 0.5;
        if (Math.hypot(e.x - this.px, e.z - this.pz) < 3.5 || Math.hypot(e.x - midX, e.z - midZ) < 3.2) {
          this.damageEnemy(e, Math.round(this.atk * 1.5), false, fwdX * 6, fwdZ * 6, 'magic');
        }
      }
    } else if (abilityId === 'sobrecarga') {
      this.audio.playSfx('magic_rupture');
      this.overdriveTimer = 8.0;
      this.vfx.spawnShockwave(this.px, this.py, this.pz, 4.5, 0xf59e0b, 0.5);
      this.showToast('Sobrecarga Sináptica: +45% Dano!');
    } else if (abilityId === 'reconstrucao') {
      this.audio.playSfx('heal');
      const heal = Math.round(this.maxHp * 0.35);
      this.hp = Math.min(this.maxHp, this.hp + heal);
      this.vfx.spawnBurst(this.px, this.py + 1.1, this.pz, 22, 0x10b981, 4.5, 3, 1.0, 0.75);
      this.spawnFloatingText(this.px, this.py + 2.2, this.pz, `+${heal}`, 'heal');
    }

    this.emitHud();
  }

  public fastTravelTo(zone: CastleZone): void {
    const spots: Record<CastleZone, [number, number]> = {
      exterior: [0, 46],
      bridge: [0, 29],
      courtyard: [0, 8],
      library: [-27, 1],
      secret: [-48, 1],
      throne: [0, -17],
    };
    if (zone === 'secret' && !this.secretFound) {
      this.showToast('Descubra a Sala Secreta na Biblioteca Arcana primeiro!');
      return;
    }
    const [tx, tz] = spots[zone];
    this.px = tx;
    this.pz = tz;
    this.py = this.world.getGroundHeight(tx, tz);
    this.vfx.spawnShockwave(tx, this.py, tz, 3.6, 0x22d3ee, 0.5);
    this.audio.playSfx('magic_warp');
    this.showToast(`Viagem Rápida: ${this.world.getZoneLabel(zone)}`);
    this.emitHud();
  }

  public toggleDragonMount(): void {
    if (!this.dragonUnlocked) {
      this.showToast('Encontre o Selo do Dragão na Sala Secreta da Biblioteca!');
      return;
    }
    this.dragonMounted = !this.dragonMounted;
    this.hero.dragonGroup.visible = this.dragonMounted;
    this.audio.playSfx('magic_warp');
    this.vfx.spawnBurst(this.px, this.py + 1.2, this.pz, 22, 0xf97316, 6, -2, 1.2, 0.6);
    this.showToast(this.dragonMounted ? 'Montaria Dracônica Silícica invocada!' : 'Montaria dispensada.');
    this.emitHud();
  }

  public resize(w: number, h: number): void {
    this.rig.resize(w, h);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.rig.isSoftwareGl) {
      this.frameHandle = window.setTimeout(() => this.tick(), 16);
    } else {
      this.frameHandle = requestAnimationFrame(() => this.tick());
    }
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastTimestamp) / 1000);
    this.lastTimestamp = now;
    const dt = Math.min(rawDt, 0.05);
    this.elapsedTime += dt;

    // Update toast & floating damage timers in real time
    if (this.toastTimer > 0) {
      this.toastTimer = Math.max(0, this.toastTimer - dt);
      if (this.toastTimer <= 0) this.toastMessage = null;
    }
    for (let i = this.floatingDamages.length - 1; i >= 0; i--) {
      this.floatingDamages[i].age += dt;
      this.floatingDamages[i].y -= dt * 36;
      if (this.floatingDamages[i].age > 0.95) {
        this.floatingDamages.splice(i, 1);
      }
    }

    // Super-DJ Adaptive Music always ticks smoothly
    const curZone = this.world.getZoneAt(this.px, this.pz);
    this.audio.updateContext(dt, {
      inTitle: this.screen === 'title',
      inDialogue: this.activeDialogue !== null,
      zone: curZone,
      inCombat: this.inCombat,
      inBossFight: this.activeBoss !== null && this.activeBoss.state !== 'dead',
      isPaused: this.screen === 'paused',
    });

    // Always animate world ambient motion (rings, braziers, floating motes)
    this.world.update(this.elapsedTime, dt);
    this.animateNpcs(dt);

    if (this.screen === 'title') {
      // Smooth atmospheric flyover overlooking Crimson Castle, Blood Moon & Cyan Arcane Spire
      const orbitAngle = Math.sin(this.elapsedTime * 0.16) * 0.45;
      this.rig.camera.position.set(
        Math.sin(orbitAngle) * 14,
        7.5 + Math.sin(this.elapsedTime * 0.35) * 0.8,
        54,
      );
      this.rig.camera.lookAt(0, 5.5, -18);
      this.animateHeroIdle(dt);
    } else if (this.screen === 'playing') {
      this.playTimeSec += dt;

      // Trailing ghost HP bar decay
      if (this.ghostHp > this.hp) {
        this.ghostHp = Math.max(this.hp, this.ghostHp - (this.ghostHp - this.hp) * Math.min(1, dt * 3.5) - 25 * dt);
      } else {
        this.ghostHp = this.hp;
      }

      // Hitstop freeze frames pause simulation while keeping camera shake & VFX crisp
      if (this.hitstopTimer > 0) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      } else {
        this.stepSimulation(dt);
      }

      this.vfx.update(dt);
      this.updateThirdPersonCamera(dt);
    }

    // Keep directional shadow frustum centered near player
    this.rig.keyLight.position.set(this.px + 20, this.py + 38, this.pz + 22);
    this.rig.keyLight.target.position.set(this.px, this.py, this.pz);

    this.rig.renderer.render(this.rig.scene, this.rig.camera);

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.085) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }

    if (this.rig.isSoftwareGl) {
      this.rig.afterDraw(
        () => this.tick(),
        (id) => {
          this.frameHandle = id;
        },
      );
    } else {
      this.frameHandle = requestAnimationFrame(() => this.tick());
    }
  }

  private stepSimulation(dt: number): void {
    const inp = this.input.sample(dt);

    // Passive MP & Stamina regeneration
    this.mp = Math.min(this.maxMp, this.mp + dt * 7.5);
    if (!this.isBlocking && this.dodgeTimer <= 0) {
      this.stamina = Math.min(this.maxStamina, this.stamina + dt * 24);
    }

    // Ability & buff timers
    for (const key of ALL_ABILITIES_LIST) {
      if (this.abilityCooldowns[key] > 0) {
        this.abilityCooldowns[key] = Math.max(0, this.abilityCooldowns[key] - dt);
      }
    }
    if (this.shieldTimer > 0) this.shieldTimer = Math.max(0, this.shieldTimer - dt);
    if (this.overdriveTimer > 0) this.overdriveTimer = Math.max(0, this.overdriveTimer - dt);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.dodgeCooldown > 0) this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    if (this.comboResetTimer > 0) {
      this.comboResetTimer -= dt;
      if (this.comboResetTimer <= 0) this.comboStep = 0;
    }

    // Camera mouse orbit & zoom
    this.camYaw -= inp.cameraDeltaX * 0.0055;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + inp.cameraDeltaY * 0.0045, 0.08, 0.72);
    if (inp.zoomDelta !== 0) {
      this.camDistance = THREE.MathUtils.clamp(this.camDistance + inp.zoomDelta * 0.65, 4.8, 12.0);
    }

    // Dialogue lock
    if (this.activeDialogue) {
      this.animateHeroIdle(dt);
      return;
    }

    // Quick items, abilities, mount toggle, interact
    if (inp.itemSlotPressed !== null) this.useQuickItem(inp.itemSlotPressed);
    if (inp.abilitySlotPressed !== null) this.triggerAbilitySlot(inp.abilitySlotPressed);
    if (inp.mountTogglePressed) this.toggleDragonMount();

    this.updateInteractables();
    if (inp.interactPressed && this.nearestInteractableId) {
      this.handleInteract(this.nearestInteractableId);
    }

    // Block & Timed Parry Window (0.26s from press)
    const wasBlocking = this.isBlocking;
    this.isBlocking = inp.block && this.attackTimer <= 0 && this.dodgeTimer <= 0;
    if (this.isBlocking && !wasBlocking) {
      this.parryWindowTimer = 0.26;
    }
    if (this.parryWindowTimer > 0) {
      this.parryWindowTimer = Math.max(0, this.parryWindowTimer - dt);
    }

    // Dodge Roll
    if (inp.dodgePressed && this.dodgeCooldown <= 0 && this.stamina >= 22 && this.dodgeTimer <= 0) {
      this.input.consumeDodgeBuffer();
      this.stamina -= 22;
      this.dodgeTimer = 0.26;
      this.dodgeCooldown = 0.52;
      this.invulnTimer = 0.3;
      this.audio.playSfx('dodge');
      this.vfx.spawnBurst(this.px, this.py + 0.5, this.pz, 8, 0x94a3b8, 3.5, -4, 0.7, 0.3);
    }

    // Light 3-hit Combo & Heavy Attack
    if (this.attackTimer <= 0 && this.dodgeTimer <= 0) {
      if (inp.heavyAttackPressed && this.stamina >= 18) {
        this.stamina -= 18;
        this.attackIsHeavy = true;
        this.attackDuration = 0.42;
        this.attackTimer = this.attackDuration;
        this.attackHitApplied = false;
        this.comboStep = 3;
        this.comboResetTimer = 1.1;
        this.audio.playSfx('heavy');
      } else if (inp.lightAttackPressed) {
        this.input.consumeAttackBuffer();
        this.attackIsHeavy = false;
        this.attackDuration = this.overdriveTimer > 0 ? 0.22 : 0.28;
        this.attackTimer = this.attackDuration;
        this.attackHitApplied = false;
        this.comboStep = (this.comboStep % 3) + 1;
        this.comboResetTimer = 1.05;
        this.audio.playSfx('slash');
      }
    }

    // Movement vector relative to camera yaw
    const sinCam = Math.sin(this.camYaw);
    const cosCam = Math.cos(this.camYaw);
    const moveWorldX = inp.moveX * cosCam + inp.moveZ * sinCam;
    const moveWorldZ = -inp.moveX * sinCam + inp.moveZ * cosCam;
    const moveMag = Math.hypot(moveWorldX, moveWorldZ);

    let speedMult = 1.0;
    if (this.dragonMounted) speedMult *= 1.55;
    if (this.overdriveTimer > 0) speedMult *= 1.3;
    if (inp.sprint && this.stamina > 5 && moveMag > 0.1) {
      speedMult *= 1.35;
      this.stamina = Math.max(0, this.stamina - dt * 16);
    }
    if (this.isBlocking) speedMult *= 0.45;
    if (this.attackTimer > 0) speedMult *= 0.35;

    const baseSpeed = 7.4 * speedMult;

    if (this.dodgeTimer > 0) {
      this.dodgeTimer = Math.max(0, this.dodgeTimer - dt);
      const dx = moveMag > 0.1 ? moveWorldX / moveMag : -Math.sin(this.yaw);
      const dz = moveMag > 0.1 ? moveWorldZ / moveMag : -Math.cos(this.yaw);
      this.vx = dx * 15.5;
      this.vz = dz * 15.5;
      this.yaw = Math.atan2(-dx, -dz);
    } else if (moveMag > 0.05) {
      const targetVx = (moveWorldX / moveMag) * baseSpeed;
      const targetVz = (moveWorldZ / moveMag) * baseSpeed;
      const accel = 1 - Math.exp(-14 * dt);
      this.vx += (targetVx - this.vx) * accel;
      this.vz += (targetVz - this.vz) * accel;

      const targetYaw = Math.atan2(-moveWorldX, -moveWorldZ);
      let diff = targetYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * Math.min(1, dt * 14);
    } else {
      const decel = Math.exp(-12 * dt);
      this.vx *= decel;
      this.vz *= decel;
    }

    // Coyote time & Variable Jump
    if (this.grounded) {
      this.coyoteTimer = 0.11;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    if (inp.jumpPressed && this.coyoteTimer > 0) {
      this.input.consumeJumpBuffer();
      this.vy = this.dragonMounted ? 11.2 : 9.4;
      this.grounded = false;
      this.coyoteTimer = 0;
      this.squashX = 0.85;
      this.squashY = 1.18;
      this.audio.playSfx('jump');
    }
    if (!inp.jumpHeld && this.vy > 3.2) {
      this.vy *= 0.88;
    }

    // Integrate physics + collisions
    this.vy -= 24 * dt;
    const prevY = this.py;
    this.px += this.vx * dt;
    this.pz += this.vz * dt;
    this.py += this.vy * dt;

    // World bounds + wall AABBs
    const col = resolveCircleAabbCollision(this.px, this.pz, 0.56, this.world.colliders);
    this.px = THREE.MathUtils.clamp(col.x, -55, 21);
    this.pz = THREE.MathUtils.clamp(col.z, -52.5, 52.5);

    const floorY = this.world.getGroundHeight(this.px, this.pz);
    if (this.py <= floorY) {
      if (!this.grounded && prevY > floorY + 0.15) {
        this.squashX = 1.2;
        this.squashY = 0.8;
        this.audio.playSfx('step');
      }
      this.py = floorY;
      this.vy = 0;
      this.grounded = true;
    } else {
      this.grounded = false;
    }

    // Resolve Active Sword Swing Hitbox
    if (this.attackTimer > 0) {
      this.attackTimer = Math.max(0, this.attackTimer - dt);
      const progress = 1 - this.attackTimer / this.attackDuration;
      const slashMat = this.hero.slashArc.material as THREE.MeshBasicMaterial;
      if (progress > 0.2 && progress < 0.72) {
        slashMat.opacity = 0.82 * Math.sin(((progress - 0.2) / 0.52) * Math.PI);
        this.hero.slashArc.rotation.z = (this.comboStep % 2 === 0 ? 1 : -1) * (progress * 2.2 - 1.0);

        if (!this.attackHitApplied) {
          this.attackHitApplied = true;
          this.checkPlayerMeleeHits();
        }
      } else {
        slashMat.opacity = 0;
      }
    } else {
      (this.hero.slashArc.material as THREE.MeshBasicMaterial).opacity = 0;
    }

    // Update Projectiles (Player Homing Enxame + Enemy Plasma Bolts)
    this.updateProjectiles(dt);

    // Update Enemies & Boss AI
    const aiRes = updateEnemiesAI({
      enemies: this.enemies,
      playerX: this.px,
      playerY: this.py,
      playerZ: this.pz,
      dt,
      time: this.elapsedTime,
      colliders: this.world.colliders,
      getGroundHeight: this.world.getGroundHeight,
      vfx: this.vfx,
      onTelegraphSound: () => this.audio.playSfx('telegraph'),
      onPlayerHit: (ev) => this.handlePlayerDamaged(ev.damage, ev.heavy, ev.knockX, ev.knockZ, ev.enemy),
    });
    this.inCombat = aiRes.inCombat;
    this.activeBoss = aiRes.activeBoss;

    // Quest zone progression triggers
    const zone = this.world.getZoneAt(this.px, this.pz);
    if (this.questStage === 1 && zone === 'courtyard') {
      const courtAlive = this.enemies.some(
        (e) =>
          (e.id === 'sentinel_court_w' || e.id === 'techno_court_e' || e.id === 'charger_court_n') &&
          e.state !== 'dead' &&
          e.state !== 'dying',
      );
      if (!courtAlive) {
        this.questStage = 2;
        this.showToast('Pátio purificado! Explore a Biblioteca Arcana na Ala Oeste.');
      }
    } else if (this.questStage < 3 && (zone === 'library' || zone === 'secret')) {
      this.questStage = Math.max(this.questStage, 3);
      this.showToast('Segredos descobertos! Confronte Arconte Malakor no Salão do Trono.');
    }

    // Animate Hero Rig
    this.animateHero(dt);
  }

  private checkPlayerMeleeHits(): void {
    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const reach = this.attackIsHeavy ? 4.1 : 3.4;

    for (const e of this.enemies) {
      if (e.state === 'dead' || e.state === 'dying') continue;
      const dx = e.x - this.px;
      const dz = e.z - this.pz;
      const dist = Math.hypot(dx, dz);
      if (dist > reach + e.radius) continue;

      // Cone check in front of player
      const dot = dist > 0.01 ? (dx * fwdX + dz * fwdZ) / dist : 1;
      if (dot < -0.15) continue;

      const calc = calculateCombatDamage({
        attackerAtk: this.atk,
        defenderDef: e.def,
        comboStep: this.comboStep,
        isHeavy: this.attackIsHeavy,
        overdriveActive: this.overdriveTimer > 0,
        shieldActive: false,
        isBlocking: false,
        isParryWindow: false,
        critRoll: Math.random(),
      });

      this.damageEnemy(
        e,
        calc.damage,
        this.attackIsHeavy || calc.isCrit,
        fwdX * (this.attackIsHeavy ? 9 : 5),
        fwdZ * (this.attackIsHeavy ? 9 : 5),
        calc.isCrit ? 'crit' : 'normal',
      );
      // Restore small MP on sword strikes
      this.mp = Math.min(this.maxMp, this.mp + 8);
    }
  }

  private damageEnemy(
    e: EnemyEntity,
    dmg: number,
    heavy: boolean,
    knockX: number,
    knockZ: number,
    kind: FloatingDamage['kind'],
  ): void {
    e.hp = Math.max(0, e.hp - dmg);
    e.hitFlashTimer = 0.09;
    if (e.archetype !== 'boss_malakor') {
      e.vx += knockX;
      e.vz += knockZ;
    }

    this.audio.playSfx('hit');
    this.vfx.spawnBurst(
      e.x,
      e.y + 1.3,
      e.z,
      heavy ? 18 : 9,
      kind === 'magic' ? 0x22d3ee : kind === 'crit' ? 0xf59e0b : 0xff2a55,
      heavy ? 7 : 4.5,
      -8,
      heavy ? 1.1 : 0.85,
      0.45,
    );
    this.spawnFloatingText(e.x, e.y + 2.2, e.z, `${dmg}${kind === 'crit' ? '!' : ''}`, kind);

    if (heavy) {
      this.hitstopTimer = 0.045;
      this.camTrauma = Math.min(1, this.camTrauma + 0.32);
    }

    if (e.hp <= 0 && e.state !== 'dying') {
      e.state = 'dying';
      e.stateTimer = 0.45;
      this.enemiesDefeated += 1;
      this.gold += e.goldReward;
      this.hitstopTimer = 0.065;
      this.camTrauma = Math.min(1, this.camTrauma + 0.48);
      this.vfx.spawnBurst(e.x, e.y + 1.2, e.z, 26, 0x22d3ee, 7, -3, 1.1, 0.7);

      const xpRes = applyXpGain(this.level, this.xp, e.xpReward);
      this.level = xpRes.level;
      this.xp = xpRes.xp;
      if (xpRes.leveledUp) {
        this.recomputeStats(true);
        this.audio.playSfx('levelup');
        this.vfx.spawnShockwave(this.px, this.py, this.pz, 6, 0xf59e0b, 0.65);
        this.showToast(`Nível ${this.level} alcançado! Atributos ampliados.`);
      }

      if (e.archetype === 'boss_malakor') {
        this.bossDefeated = true;
        this.questStage = 4;
        this.victory = true;
        this.inventory.archon_carapace = 1;
        this.audio.playSfx('levelup');
        this.showToast('Arconte Malakor derrotado! Carapaça do Arconte obtida!');
        void saveGameEverywhere(this.buildSavePayload('autosave'));
        window.setTimeout(() => {
          if (!this.disposed && this.bossDefeated) {
            this.screen = 'gameover';
            document.body.dataset.state = 'gameover';
            this.emitHud();
          }
        }, 700);
      }
    }
  }

  private handlePlayerDamaged(
    rawAtk: number,
    heavy: boolean,
    knockX: number,
    knockZ: number,
    attacker?: EnemyEntity,
  ): void {
    if (this.invulnTimer > 0 || this.screen !== 'playing') return;

    const res = calculateCombatDamage({
      attackerAtk: rawAtk,
      defenderDef: this.def,
      comboStep: 1,
      isHeavy: heavy,
      overdriveActive: false,
      shieldActive: this.shieldTimer > 0,
      isBlocking: this.isBlocking,
      isParryWindow: this.parryWindowTimer > 0,
      critRoll: 0.1,
    });

    if (res.parried) {
      this.audio.playSfx('parry');
      this.hitstopTimer = 0.06;
      this.mp = Math.min(this.maxMp, this.mp + 45);
      this.stamina = Math.min(this.maxStamina, this.stamina + 35);
      this.vfx.spawnShockwave(this.px, this.py + 1.0, this.pz, 3.2, 0xf59e0b, 0.35);
      this.vfx.spawnBurst(this.px, this.py + 1.3, this.pz, 18, 0xfef08a, 6.5, -5, 1.0, 0.45);
      this.spawnFloatingText(this.px, this.py + 2.3, this.pz, 'PARRY!', 'parry');
      if (attacker && attacker.archetype !== 'boss_malakor') {
        attacker.state = 'stagger';
        attacker.stateTimer = 1.25;
      }
      return;
    }

    this.hp = Math.max(0, this.hp - res.damage);
    this.damageTaken += res.damage;
    this.invulnTimer = 0.42;
    this.vx += knockX * (res.blocked ? 0.35 : 0.75);
    this.vz += knockZ * (res.blocked ? 0.35 : 0.75);
    this.camTrauma = Math.min(1, this.camTrauma + (res.blocked ? 0.2 : 0.55));
    this.audio.playSfx(res.blocked ? 'parry' : 'hurt');
    this.vfx.spawnBurst(this.px, this.py + 1.2, this.pz, 14, res.blocked ? 0x22d3ee : 0xef4444, 5, -6, 0.9, 0.45);
    this.spawnFloatingText(
      this.px,
      this.py + 2.2,
      this.pz,
      res.blocked ? `-${res.damage} (Bloq)` : `-${res.damage}`,
      'player_hit',
    );

    if (this.hp <= 0) {
      this.victory = false;
      this.hitstopTimer = 0.08;
      window.setTimeout(() => {
        if (!this.disposed && this.hp <= 0) {
          this.screen = 'gameover';
          document.body.dataset.state = 'gameover';
          this.input.clearAll();
          document.exitPointerLock?.();
          this.emitHud();
        }
      }, 550);
    }
  }

  private updateProjectiles(dt: number): void {
    for (const p of this.vfx.projectiles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }

      if (p.homing && p.fromPlayer) {
        // Seek nearest living enemy
        let best: EnemyEntity | null = null;
        let bestD = 18;
        for (const e of this.enemies) {
          if (e.state === 'dead' || e.state === 'dying') continue;
          const d = Math.hypot(e.x - p.x, e.z - p.z);
          if (d < bestD) {
            bestD = d;
            best = e;
          }
        }
        if (best) {
          const dx = best.x - p.x;
          const dz = best.z - p.z;
          const d = Math.max(0.01, Math.hypot(dx, dz));
          p.vx += ((dx / d) * 18 - p.vx) * Math.min(1, dt * 7);
          p.vz += ((dz / d) * 18 - p.vz) * Math.min(1, dt * 7);
        }
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.mesh.position.set(p.x, p.y, p.z);
      p.mesh.rotation.y += dt * 8;

      if (p.fromPlayer) {
        for (const e of this.enemies) {
          if (e.state === 'dead' || e.state === 'dying') continue;
          if (Math.hypot(e.x - p.x, e.z - p.z) < e.radius + p.radius) {
            this.damageEnemy(e, p.damage, false, p.vx * 0.15, p.vz * 0.15, 'magic');
            p.active = false;
            p.mesh.visible = false;
            break;
          }
        }
      } else {
        if (Math.hypot(this.px - p.x, this.pz - p.z) < 0.75 + p.radius) {
          this.handlePlayerDamaged(p.damage, false, p.vx * 0.25, p.vz * 0.25);
          p.active = false;
          p.mesh.visible = false;
        }
      }
    }
  }

  private updateInteractables(): void {
    let bestId: string | null = null;
    let bestLabel: string | null = null;
    let bestDist = Infinity;

    for (const item of this.world.interactables) {
      if (item.consumed) continue;
      const d = Math.hypot(item.x - this.px, item.z - this.pz);
      if (d <= item.radius && d < bestDist) {
        bestDist = d;
        bestId = item.id;
        bestLabel = item.label;
      }
    }
    this.nearestInteractableId = bestId;
    this.interactPrompt = bestLabel;
  }

  private handleInteract(id: string): void {
    if (id === 'npc_elaris') {
      this.activeDialogue =
        this.questStage === 0 ? DIALOGUE_TREES.elaris_intro : DIALOGUE_TREES.elaris_ongoing;
      this.input.enabled = false;
      this.input.clearAll();
      this.emitHud();
      return;
    }
    if (id === 'npc_corvus') {
      this.activeDialogue = DIALOGUE_TREES.corvus_courtyard;
      this.input.enabled = false;
      this.input.clearAll();
      this.emitHud();
      return;
    }
    if (id === 'terminal_library') {
      this.activeDialogue = DIALOGUE_TREES.terminal_library;
      this.input.enabled = false;
      this.input.clearAll();
      this.emitHud();
      return;
    }

    const node = this.world.interactables.find((i) => i.id === id);
    if (!node || node.consumed) return;

    if (id === 'secret_lever') {
      if ((this.inventory.crimson_key || 0) <= 0) {
        this.showToast('Requer a Chave da Biblioteca!');
        return;
      }
      node.consumed = true;
      this.secretFound = true;
      this.world.openSecretWall();
      this.audio.playSfx('levelup');
      this.camTrauma = 0.4;
      this.vfx.spawnShockwave(-44, 0, 1, 6, 0x22d3ee, 0.7);
      this.showToast('Passagem Secreta aberta na Biblioteca Arcana!');
      void saveGameEverywhere(this.buildSavePayload('autosave'));
    } else if (id === 'chest_courtyard') {
      node.consumed = true;
      this.inventory.crimson_flask = (this.inventory.crimson_flask || 0) + 2;
      this.inventory.ether_vial = (this.inventory.ether_vial || 0) + 2;
      this.gold += 150;
      this.audio.playSfx('chest');
      this.vfx.spawnBurst(node.x, 1, node.z, 20, 0xf59e0b, 5, -4, 1.0, 0.7);
      this.showToast('Baú aberto: +2 Frascos Carmesins, +2 Éter, +150 Ouro!');
    } else if (id === 'chest_secret') {
      node.consumed = true;
      this.inventory.aether_greatsword = 1;
      this.inventory.dragon_sigil = 1;
      this.equippedWeapon = 'aether_greatsword';
      this.equippedRelic = 'dragon_sigil';
      this.dragonUnlocked = true;
      this.recomputeStats(false);
      this.audio.playSfx('levelup');
      this.vfx.spawnShockwave(node.x, 0, node.z, 7, 0x22d3ee, 0.75);
      this.vfx.spawnBurst(node.x, 1.2, node.z, 30, 0x22d3ee, 6, -2, 1.2, 0.8);
      this.showToast('Lâmina do Éter + Selo do Dragão obtidos! Pressione [V] para montar!');
      void saveGameEverywhere(this.buildSavePayload('autosave'));
    }

    this.emitHud();
  }

  private animateHeroIdle(dt: number): void {
    const t = this.elapsedTime;
    this.hero.cloakUpper.rotation.x = 0.16 + Math.sin(t * 2.4) * 0.08;
    this.hero.cloakLower.rotation.x = 0.12 + Math.sin(t * 2.4 - 0.8) * 0.1;
    this.hero.torso.position.y = 0.82 + Math.sin(t * 2.1) * 0.02;
    this.hero.root.position.set(this.px, this.py, this.pz);
    this.hero.root.rotation.y = this.yaw;
    void dt;
  }

  private animateHero(dt: number): void {
    const speed = Math.hypot(this.vx, this.vz);
    const t = this.elapsedTime;

    // Squash & stretch recovery
    this.squashX += (1 - this.squashX) * Math.min(1, dt * 12);
    this.squashY += (1 - this.squashY) * Math.min(1, dt * 12);
    this.hero.bodyPivot.scale.set(this.squashX, this.squashY, this.squashX);

    // Distance-synced gait
    this.gaitPhase += speed * dt * 2.2;
    if (this.grounded && speed > 1.5) {
      this.footstepTimer -= dt * (speed / 6.5);
      if (this.footstepTimer <= 0) {
        this.footstepTimer = 0.36;
        this.audio.playSfx('step');
      }
    }

    const walkAmp = this.grounded && !this.dragonMounted ? Math.min(0.68, speed * 0.09) : 0.12;
    const legSwing = Math.sin(this.gaitPhase) * walkAmp;
    this.hero.leftLeg.rotation.x = legSwing;
    this.hero.rightLeg.rotation.x = -legSwing;
    this.hero.leftArm.rotation.x = this.isBlocking ? -1.15 : -legSwing * 0.85;

    // Sword arm combat curve
    if (this.attackTimer > 0) {
      const p = 1 - this.attackTimer / this.attackDuration;
      const swingDir = this.comboStep % 2 === 0 ? 1 : -1;
      this.hero.rightArm.rotation.x = -1.65 + p * 2.8;
      this.hero.rightArm.rotation.y = swingDir * (-1.1 + p * 2.2);
    } else if (this.isBlocking) {
      this.hero.rightArm.rotation.x = -1.1;
      this.hero.rightArm.rotation.y = -0.6;
    } else {
      this.hero.rightArm.rotation.x += (legSwing * 0.55 - this.hero.rightArm.rotation.x) * Math.min(1, dt * 12);
      this.hero.rightArm.rotation.y *= Math.exp(-10 * dt);
    }

    // Dodge roll tilt
    this.hero.bodyPivot.rotation.x = this.dodgeTimer > 0 ? (1 - this.dodgeTimer / 0.26) * Math.PI * 2 : 0;

    // Flowing Crimson Cloak wave physics
    const windBillow = Math.min(0.85, 0.18 + speed * 0.065);
    this.hero.cloakUpper.rotation.x = windBillow + Math.sin(t * 4.5 + speed) * 0.1;
    this.hero.cloakLower.rotation.x = windBillow * 0.65 + Math.sin(t * 5.2 - 0.8) * 0.14;

    // Dragon Mount animation
    if (this.dragonMounted) {
      this.hero.bodyPivot.position.y = 1.08;
      const wingFlap = Math.sin(t * 5.5 + speed * 0.4) * 0.35;
      this.hero.dragonLeftWing.rotation.z = wingFlap;
      this.hero.dragonRightWing.rotation.z = -wingFlap;
      this.hero.dragonHead.rotation.x = Math.sin(t * 3.0) * 0.08;
    } else {
      this.hero.bodyPivot.position.y = 0;
    }

    // Shield & Overdrive visual auras
    this.hero.shieldDome.visible = this.shieldTimer > 0;
    if (this.shieldTimer > 0) {
      this.hero.shieldDome.rotation.y += dt * 1.4;
      this.hero.shieldDome.rotation.x += dt * 0.7;
    }
    this.hero.overdriveRing.visible = this.overdriveTimer > 0;
    if (this.overdriveTimer > 0) {
      this.hero.overdriveRing.rotation.z -= dt * 3.5;
    }

    this.hero.root.position.set(this.px, this.py, this.pz);
    this.hero.root.rotation.y = this.yaw;
  }

  private animateNpcs(dt: number): void {
    for (const npc of this.npcs) {
      const marker = npc.mesh.getObjectByName('npc_marker');
      if (marker) {
        marker.rotation.y += dt * 2.2;
        marker.position.y = 2.58 + Math.sin(this.elapsedTime * 3.2) * 0.12;
      }
    }
  }

  private updateThirdPersonCamera(dt: number): void {
    const pivotY = this.py + (this.dragonMounted ? 2.8 : 1.9);
    const horizDist = this.camDistance * Math.cos(this.camPitch);
    const vertDist = this.camDistance * Math.sin(this.camPitch);

    const desiredX = this.px + Math.sin(this.camYaw) * horizDist;
    const desiredY = pivotY + vertDist;
    const desiredZ = this.pz + Math.cos(this.camYaw) * horizDist;

    // Camera wall pull-in raycast
    _rayOrigin.set(this.px, pivotY, this.pz);
    _camGoal.set(desiredX, desiredY, desiredZ);
    _rayDir.copy(_camGoal).sub(_rayOrigin);
    const distToGoal = _rayDir.length();
    if (distToGoal > 0.1) {
      _rayDir.divideScalar(distToGoal);
      this.raycaster.set(_rayOrigin, _rayDir);
      this.raycaster.far = distToGoal;
      const hits = this.raycaster.intersectObjects(this.world.environmentMeshes, false);
      if (hits.length > 0 && hits[0].distance < distToGoal) {
        const pullDist = Math.max(2.2, hits[0].distance - 0.45);
        _camGoal.copy(_rayOrigin).addScaledVector(_rayDir, pullDist);
      }
    }

    // Exponential damping
    const damp = 1 - Math.exp(-10 * dt);
    this.rig.camera.position.lerp(_camGoal, damp);

    // Trauma camera shake
    let shakeX = 0;
    let shakeY = 0;
    if (this.camTrauma > 0) {
      const mag = this.camTrauma * this.camTrauma * 0.45;
      shakeX = (Math.random() - 0.5) * mag;
      shakeY = (Math.random() - 0.5) * mag;
      this.camTrauma = Math.max(0, this.camTrauma - dt * 1.9);
    }

    const fwdLookX = -Math.sin(this.camYaw) * 5.2;
    const fwdLookZ = -Math.cos(this.camYaw) * 5.2;
    _camLook.set(this.px + fwdLookX + shakeX, pivotY + 1.15 + shakeY, this.pz + fwdLookZ);
    this.rig.camera.lookAt(_camLook);
  }

  private spawnFloatingText(
    wx: number,
    wy: number,
    wz: number,
    amount: string,
    kind: FloatingDamage['kind'],
  ): void {
    _vec3.set(wx, wy, wz).project(this.rig.camera);
    if (_vec3.z < -1 || _vec3.z > 1) return;
    const rect = this.rig.renderer.domElement.getBoundingClientRect();
    const sx = (_vec3.x * 0.5 + 0.5) * rect.width;
    const sy = (-_vec3.y * 0.5 + 0.5) * rect.height;
    this.floatingDamages.push({
      id: this.damageIdCounter++,
      x: sx,
      y: sy,
      amount,
      kind,
      age: 0,
    });
    if (this.floatingDamages.length > 14) {
      this.floatingDamages.shift();
    }
  }

  private showToast(msg: string): void {
    this.toastMessage = msg;
    this.toastTimer = 3.6;
  }

  private emitHud(): void {
    const zone = this.world.getZoneAt(this.px, this.pz);
    const quest = getQuestStep(this.questStage);
    const stats = computePlayerStats({
      level: this.level,
      xp: this.xp,
      baseAtk: 30,
      baseDef: 10,
      baseHp: 280,
      baseMp: 168,
      equippedWeapon: this.equippedWeapon,
      equippedArmor: this.equippedArmor,
      equippedRelic: this.equippedRelic,
    });

    const minimapEntities: MinimapEntity[] = [];
    for (const e of this.enemies) {
      if (e.state === 'dead' || e.state === 'dying') continue;
      minimapEntities.push({
        x: e.x,
        z: e.z,
        type: e.archetype === 'boss_malakor' ? 'boss' : 'enemy',
      });
    }
    for (const n of this.npcs) {
      minimapEntities.push({ x: n.x, z: n.z, type: 'npc' });
    }
    for (const it of this.world.interactables) {
      if (it.consumed) continue;
      if (it.kind === 'chest') minimapEntities.push({ x: it.x, z: it.z, type: 'chest' });
      else if (it.kind === 'secret_lever') minimapEntities.push({ x: it.x, z: it.z, type: 'secret' });
    }

    this.onHudUpdate({
      screen: this.screen,
      victory: this.victory,
      level: this.level,
      xp: this.xp,
      xpToNext: stats.xpToNext,
      hp: Math.round(this.hp),
      maxHp: Math.round(this.maxHp),
      ghostHp: Math.round(this.ghostHp),
      mp: Math.round(this.mp),
      maxMp: Math.round(this.maxMp),
      stamina: Math.round(this.stamina),
      maxStamina: Math.round(this.maxStamina),
      gold: this.gold,
      comboCount: this.comboStep,
      zone,
      zoneLabel: this.world.getZoneLabel(zone),
      questTitle: MAIN_QUEST_TITLE,
      questObjective: quest.objective,
      questStage: this.questStage,
      questCompleted: this.questStage >= 4,
      activeAbilities: [...this.activeAbilities],
      abilityCooldowns: { ...this.abilityCooldowns },
      shieldActive: this.shieldTimer > 0,
      overdriveActive: this.overdriveTimer > 0,
      dragonUnlocked: this.dragonUnlocked,
      dragonMounted: this.dragonMounted,
      inventory: { ...this.inventory },
      equippedWeapon: this.equippedWeapon,
      equippedArmor: this.equippedArmor,
      equippedRelic: this.equippedRelic,
      interactPrompt: this.interactPrompt,
      activeDialogue: this.activeDialogue,
      bossName: this.activeBoss ? this.activeBoss.name : null,
      bossHp: this.activeBoss ? Math.round(this.activeBoss.hp) : 0,
      bossMaxHp: this.activeBoss ? Math.round(this.activeBoss.maxHp) : 1,
      bossPhase: this.activeBoss ? this.activeBoss.bossPhase : 1,
      playerX: this.px,
      playerZ: this.pz,
      playerYaw: this.yaw,
      minimapEntities,
      floatingDamages: this.floatingDamages.map((f) => ({ ...f })),
      toastMessage: this.toastMessage,
      musicMood: this.audio.getMood(),
      musicTrackLabel: this.audio.getTrackLabel(),
      muted: this.audio.isMuted(),
      playTimeSec: Math.round(this.playTimeSec),
      enemiesDefeated: this.enemiesDefeated,
      damageTaken: this.damageTaken,
      secretFound: this.secretFound,
      bossDefeated: this.bossDefeated,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameHandle);
    clearTimeout(this.frameHandle);
    this.input.detach();
    this.audio.dispose();
    this.vfx.dispose();
    this.textures.dispose();
    this.rig.dispose();
  }
}
