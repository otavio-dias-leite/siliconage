import { Volume2, VolumeX, Backpack, Map, Pause, Save, Flame } from 'lucide-react';
import { ABILITIES, type HudSnapshot } from '../game/types';
import { ITEMS_CATALOG } from '../game/RpgRules';
import { AbilityIconSvg, HeroPortraitSvg, ItemIconSvg } from './GothicIcons';
import { Minimap } from './Minimap';

interface GameHudProps {
  hud: HudSnapshot;
  onUseItem: (slot: number) => void;
  onCastAbility: (slot: number) => void;
  onToggleMute: () => void;
  onOpenInventory: () => void;
  onOpenAtlas: () => void;
  onOpenPause: () => void;
  onQuickSave: () => void;
  onToggleDragon: () => void;
  onInteractClick: () => void;
}

const QUICK_ITEMS = [
  { id: 'crimson_flask', key: '1' },
  { id: 'ether_vial', key: '2' },
  { id: 'nano_crystal', key: '3' },
  { id: 'crimson_key', key: '4' },
];

const ABILITY_KEYS = ['Q', 'C', 'E', 'R'];

export function GameHud({
  hud,
  onUseItem,
  onCastAbility,
  onToggleMute,
  onOpenInventory,
  onOpenAtlas,
  onOpenPause,
  onQuickSave,
  onToggleDragon,
  onInteractClick,
}: GameHudProps) {
  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const ghostPct = Math.max(0, Math.min(100, (hud.ghostHp / Math.max(1, hud.maxHp)) * 100));
  const mpPct = Math.max(0, Math.min(100, (hud.mp / Math.max(1, hud.maxMp)) * 100));
  const stamPct = Math.max(0, Math.min(100, (hud.stamina / Math.max(1, hud.maxStamina)) * 100));
  const lowHp = hpPct < 26;

  return (
    <div className="fixed inset-0 pointer-events-none z-20 select-none">
      {/* Subtle critical low HP peripheral crimson vignette */}
      {lowHp && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: 'inset 0 0 90px rgba(220, 38, 38, 0.55)',
          }}
        />
      )}

      {/* Floating 3D-projected Combat Damage Numbers */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        {hud.floatingDamages.map((fd) => {
          const colorClass =
            fd.kind === 'crit'
              ? 'text-[#fbbf24] text-xl font-bold'
              : fd.kind === 'magic'
                ? 'text-[#22d3ee] text-lg font-bold'
                : fd.kind === 'heal'
                  ? 'text-[#34d399] text-lg font-bold'
                  : fd.kind === 'parry'
                    ? 'text-[#fde047] text-xl font-bold tracking-wider'
                    : fd.kind === 'player_hit'
                      ? 'text-[#fb7185] text-base font-bold'
                      : 'text-[#f8fafc] text-base font-bold';
          return (
            <span
              key={fd.id}
              className={`absolute font-tabular hud-text-shadow -translate-x-1/2 ${colorClass}`}
              style={{
                left: `${fd.x}px`,
                top: `${fd.y}px`,
                opacity: Math.max(0, 1 - fd.age / 0.95),
              }}
            >
              {fd.amount}
            </span>
          );
        })}
      </div>

      {/* TOP-LEFT CLUSTER: Portrait + Level + HP/MP Bars (Responsive for 390px mobile & desktop) */}
      <div className="absolute top-2.5 left-2.5 sm:top-4 sm:left-4 flex items-start gap-2 sm:gap-2.5">
        <div className="gothic-frame w-12 h-12 sm:w-[68px] sm:h-[68px] shrink-0 p-0.5">
          <HeroPortraitSvg />
        </div>

        <div className="flex flex-col gap-1 w-[132px] sm:w-[216px]">
          <div className="flex items-baseline justify-between gap-1.5">
            <span className="font-gothic text-xs sm:text-base font-bold text-[#f3ecfc] hud-text-shadow whitespace-nowrap">
              Lv. <span className="font-tabular">{hud.level}</span>
            </span>
            <span className="text-[10px] sm:text-xs text-[#cbbde0] hud-text-shadow truncate max-w-[82px] sm:max-w-[140px]">
              {hud.zoneLabel}
            </span>
          </div>

          {/* HP Bar with delayed trailing damage ghost bar */}
          <div className="relative h-5 sm:h-[22px] bg-[#160b14] border-2 border-[#463659] shadow-[0_2px_6px_rgba(0,0,0,0.85)] overflow-hidden">
            <div
              className="absolute inset-y-0 left-0 bg-[#f59e0b]/80"
              style={{ width: `${ghostPct}%` }}
            />
            <div
              className="absolute inset-y-0 left-0 bg-[#c91c34]"
              style={{ width: `${hpPct}%` }}
            />
            <div className="relative z-10 flex items-center justify-between px-2 h-full text-[11px] sm:text-xs font-bold text-white hud-text-shadow">
              <span className="font-gothic tracking-wide">HP</span>
              <span className="font-tabular">
                {hud.hp} / {hud.maxHp}
              </span>
            </div>
          </div>

          {/* MP Bar */}
          <div className="relative h-4 sm:h-[19px] bg-[#0b1224] border-2 border-[#463659] shadow-[0_2px_6px_rgba(0,0,0,0.85)] overflow-hidden">
            <div
              className="absolute inset-y-0 left-0 bg-[#1e52c8]"
              style={{ width: `${mpPct}%` }}
            />
            <div className="relative z-10 flex items-center justify-between px-2 h-full text-[10px] sm:text-[11px] font-bold text-white hud-text-shadow">
              <span className="font-gothic tracking-wide">MP</span>
              <span className="font-tabular">
                {hud.mp} / {hud.maxMp}
              </span>
            </div>
          </div>

          {/* Slim Stamina strip + Buff cues */}
          <div className="flex items-center gap-2">
            <div className="h-1.5 flex-1 bg-[#14101c] border border-[#362945] overflow-hidden">
              <div
                className="h-full bg-[#d9a23b]"
                style={{ width: `${stamPct}%` }}
              />
            </div>
            {hud.shieldActive && (
              <span className="text-[10px] font-gothic text-[#22d3ee] hud-text-shadow">
                Escudo
              </span>
            )}
            {hud.overdriveActive && (
              <span className="text-[10px] font-gothic text-[#fbbf24] hud-text-shadow">
                Sobrecarga
              </span>
            )}
          </div>
        </div>
      </div>

      {/* TOP-CENTER: Boss Health Bar (only during Boss encounter) & Transient Toasts */}
      <div className="absolute top-[122px] sm:top-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 w-[min(340px,90vw)] sm:w-[min(440px,42vw)]">
        {hud.bossName && hud.bossHp > 0 && (
          <div className="w-full gothic-frame px-3 py-2">
            <div className="flex items-center justify-between text-xs sm:text-sm mb-1">
              <span className="font-gothic font-bold text-[#fca5a5] truncate">
                {hud.bossName}
              </span>
              <span className="font-tabular text-xs text-[#e2d8f0]">
                {hud.bossHp} / {hud.bossMaxHp}
                {hud.bossPhase === 2 ? ' · Fase II' : ''}
              </span>
            </div>
            <div className="h-3 bg-[#170912] border border-[#6e2236] overflow-hidden">
              <div
                className="h-full bg-[#dc263b]"
                style={{ width: `${Math.max(0, (hud.bossHp / Math.max(1, hud.bossMaxHp)) * 100)}%` }}
              />
            </div>
          </div>
        )}

        {hud.toastMessage && (
          <div
            role="status"
            className="gothic-frame px-3.5 py-1.5 text-[11px] sm:text-sm text-[#f3ecfc] font-prose tracking-wide text-center"
          >
            {hud.toastMessage}
          </div>
        )}
      </div>

      {/* TOP-RIGHT CLUSTER: Minimap + Quest Tracker + Compact Utility Buttons */}
      <div className="absolute top-2.5 right-2.5 sm:top-4 sm:right-4 flex flex-col items-end gap-1.5 sm:gap-2">
        <div className="flex flex-col-reverse sm:flex-row items-end sm:items-start gap-1.5 sm:gap-2">
          {/* Compact Utility Icon Buttons (horizontal tight bar under minimap on mobile, vertical strip on desktop) */}
          <div className="flex flex-row sm:flex-col gap-1 sm:gap-1.5 pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenPause();
              }}
              aria-label="Pausar jogo"
              title="Pausa [Esc]"
              className="gothic-slot w-7 h-7 sm:w-9 sm:h-9 flex items-center justify-center text-[#dcd2eb] hover:border-[#c92a3e] hover:text-white transition-colors"
            >
              <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenInventory();
              }}
              aria-label="Abrir inventário e magia"
              title="Inventário [I]"
              className="gothic-slot w-7 h-7 sm:w-9 sm:h-9 flex items-center justify-center text-[#dcd2eb] hover:border-[#22d3ee] hover:text-white transition-colors"
            >
              <Backpack className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenAtlas();
              }}
              aria-label="Abrir atlas de regiões"
              title="Atlas & Viagem Rápida [J]"
              className="hidden sm:flex gothic-slot w-9 h-9 items-center justify-center text-[#dcd2eb] hover:border-[#22d3ee] hover:text-white transition-colors"
            >
              <Map className="w-4 h-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              aria-label={hud.muted ? 'Ativar áudio' : 'Silenciar áudio'}
              title="Áudio [M]"
              className="gothic-slot w-7 h-7 sm:w-9 sm:h-9 flex items-center justify-center text-[#dcd2eb] hover:border-[#c92a3e] hover:text-white transition-colors"
            >
              {hud.muted ? (
                <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#f87171]" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              )}
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onQuickSave();
              }}
              aria-label="Salvar progresso"
              title="Salvar Progresso"
              className="hidden sm:flex gothic-slot w-9 h-9 items-center justify-center text-[#dcd2eb] hover:border-[#f59e0b] hover:text-white transition-colors"
            >
              <Save className="w-4 h-4" />
            </button>
          </div>

          <Minimap
            playerX={hud.playerX}
            playerZ={hud.playerZ}
            playerYaw={hud.playerYaw}
            entities={hud.minimapEntities}
            secretFound={hud.secretFound}
          />
        </div>

        {/* Quest Tracker directly under Minimap (hidden on ultra-tight mobile portrait to keep center viewport wide open) */}
        <div className="hidden sm:block text-right max-w-[205px] px-2 py-1 bg-[#0b0712]/78 border-r-2 border-[#b91c2e]">
          <div className="flex items-center justify-end gap-1.5 text-xs sm:text-[13px] font-gothic font-bold text-[#f87171] hud-text-shadow">
            <span aria-hidden="true">◆</span>
            <span>{hud.questTitle}</span>
          </div>
          <p className="text-[11px] sm:text-xs text-[#ece4f7] hud-text-shadow leading-snug mt-0.5">
            {hud.questCompleted ? '☑' : '☐'} {hud.questObjective}
          </p>
        </div>
      </div>

      {/* CENTER-LOWER: Contextual Interact Prompt */}
      {hud.interactPrompt && !hud.activeDialogue && (
        <div className="absolute bottom-24 left-1/2 -translate-x-1/2 pointer-events-auto">
          <button
            type="button"
            onClick={onInteractClick}
            className="gothic-frame px-4 py-2 flex items-center gap-2.5 text-sm text-[#f3ecfc] hover:border-[#22d3ee] transition-colors"
          >
            <span className="font-tabular text-xs font-bold px-1.5 py-0.5 bg-[#22d3ee]/20 border border-[#22d3ee] text-[#67e8f9]">
              F
            </span>
            <span className="font-prose">{hud.interactPrompt}</span>
          </button>
        </div>
      )}

      {/* BOTTOM-LEFT: 4 Quick Item Slots (matches screenshots 2 & 3!) */}
      <div className="hidden md:flex absolute bottom-6 left-4 items-end gap-2 pointer-events-auto">
        {QUICK_ITEMS.map((slot, idx) => {
          const def = ITEMS_CATALOG[slot.id];
          const count = hud.inventory[slot.id] || 0;
          return (
            <button
              key={slot.id}
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onUseItem(idx);
              }}
              aria-label={`Usar ${def.name} (${count})`}
              title={`${def.name} [${slot.key}] — ${def.description}`}
              className={`gothic-slot relative w-14 h-14 p-2 transition-transform active:scale-95 ${
                count > 0 ? 'hover:border-[#e11d48]' : 'opacity-45'
              }`}
            >
              <ItemIconSvg icon={def.icon} />
              <span className="absolute top-0.5 left-1 font-tabular text-[10px] text-[#9f91b8] hud-text-shadow">
                {slot.key}
              </span>
              <span className="absolute bottom-0.5 right-1 font-tabular text-xs font-bold text-white hud-text-shadow">
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* BOTTOM-CENTER: Subtle single-line desktop controls hint (unobtrusive) */}
      <div className="hidden lg:block absolute bottom-2 left-1/2 -translate-x-1/2 text-[11px] text-[#afa2c7]/80 hud-text-shadow whitespace-nowrap pointer-events-none">
        WASD Mover · Espaço Pular · Shift Esquiva · Clique/J Ataque · K Pesado · Botão Dir./L Bloqueio &amp; Parry · F Interagir
      </div>

      {/* BOTTOM-RIGHT: 4 Silicon Magic Ability Slots + Optional Dragon Mount Toggle */}
      <div className="hidden md:flex absolute bottom-7 right-4 items-end gap-2 pointer-events-auto">
        {hud.dragonUnlocked && (
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleDragon();
            }}
            aria-label={hud.dragonMounted ? 'Desmontar Dragão Silícico' : 'Invocar Dragão Silícico'}
            title="Montaria Dracônica Silícica [V]"
            className={`gothic-slot relative w-14 h-14 p-2 flex flex-col items-center justify-center transition-transform active:scale-95 ${
              hud.dragonMounted ? 'gothic-slot-active text-[#fb923c]' : 'hover:border-[#f97316] text-[#fdba74]'
            }`}
          >
            <Flame className="w-6 h-6" />
            <span className="font-tabular text-[10px] font-bold text-white hud-text-shadow">V</span>
          </button>
        )}

        {hud.activeAbilities.map((abId, idx) => {
          const def = ABILITIES[abId];
          const cd = hud.abilityCooldowns[abId] || 0;
          const onCd = cd > 0.05;
          const noMp = hud.mp < def.mpCost;
          return (
            <button
              key={abId}
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onCastAbility(idx);
              }}
              aria-label={`Usar magia ${def.name} (${def.mpCost} MP)`}
              title={`${def.name} [${ABILITY_KEYS[idx]}] · ${def.mpCost} MP — ${def.subtitle}`}
              className={`gothic-slot relative w-14 h-14 p-2 transition-transform active:scale-95 ${
                !onCd && !noMp ? 'hover:border-[#c92a3e]' : 'opacity-65'
              }`}
            >
              <AbilityIconSvg id={abId} />
              {onCd && (
                <div className="absolute inset-0 bg-[#09060e]/80 flex items-center justify-center font-tabular text-sm font-bold text-[#fca5a5]">
                  {cd.toFixed(1)}
                </div>
              )}
              <span className="absolute -bottom-5 left-1/2 -translate-x-1/2 font-gothic text-[11px] font-bold text-[#e2d8f0] hud-text-shadow">
                {ABILITY_KEYS[idx]}
              </span>
              <span className="absolute top-0.5 right-1 font-tabular text-[9px] text-[#67e8f9] hud-text-shadow">
                {def.mpCost}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
