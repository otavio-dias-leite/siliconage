import { useState } from 'react';
import {
  X,
  Save,
  Volume2,
  Monitor,
  Smartphone,
  Globe,
  Compass,
  Sparkles,
  Shield,
  Sword,
  Crown,
  RotateCcw,
} from 'lucide-react';
import {
  ABILITIES,
  WORLD_REGIONS,
  type AbilityId,
  type CastleZone,
  type DialogueChoice,
  type DialogueNode,
  type HudSnapshot,
} from '../game/types';
import { ALL_ABILITIES_LIST, computePlayerStats, ITEMS_CATALOG } from '../game/RpgRules';
import {
  activeFirebaseProjectId,
  activeFirestoreDatabaseId,
} from '../game/FirebaseService';
import { AbilityIconSvg, ItemIconSvg } from './GothicIcons';

/* =========================================================================
   1. NPC DIALOGUE OVERLAY
   ========================================================================= */
export function DialogueOverlay({
  dialogue,
  onSelectChoice,
}: {
  dialogue: DialogueNode;
  onSelectChoice: (choice: DialogueChoice) => void;
}) {
  return (
    <div className="fixed inset-x-0 bottom-5 z-40 flex justify-center px-4 pointer-events-auto">
      <div className="gothic-frame w-full max-w-2xl p-5 sm:p-6">
        <div className="flex items-baseline justify-between gap-3 border-b border-[#3a2d4c] pb-2 mb-3">
          <h2 className="font-gothic text-lg sm:text-xl font-bold text-[#fca5a5]">
            {dialogue.speaker}
          </h2>
          <span className="text-xs text-[#67e8f9]">{dialogue.role}</span>
        </div>

        <p className="font-prose text-base sm:text-lg text-[#f0eaf8] leading-relaxed mb-5">
          {dialogue.text}
        </p>

        <div className="flex flex-col gap-2">
          {dialogue.choices.map((choice, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => onSelectChoice(choice)}
              className="w-full text-left px-4 py-2.5 bg-[#181124] hover:bg-[#2a1a38] border border-[#4a3960] hover:border-[#22d3ee] text-sm sm:text-base text-[#f3ecfc] transition-colors cursor-pointer"
            >
              <span className="font-tabular text-xs text-[#22d3ee] mr-2.5">{idx + 1}.</span>
              {choice.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/* =========================================================================
   2. INVENTORY, EQUIPMENT & 6 SILICON MAGIC GRIMOIRE MODAL
   ========================================================================= */
export function InventoryModal({
  hud,
  onClose,
  onEquipOrUse,
  onAssignAbility,
}: {
  hud: HudSnapshot;
  onClose: () => void;
  onEquipOrUse: (itemId: string) => void;
  onAssignAbility: (slot: number, abilityId: AbilityId) => void;
}) {
  const [tab, setTab] = useState<'items' | 'magic'>('items');
  const [selectedSlot, setSelectedSlot] = useState(0);

  const stats = computePlayerStats({
    level: hud.level,
    xp: hud.xp,
    baseAtk: 30,
    baseDef: 10,
    baseHp: 280,
    baseMp: 168,
    equippedWeapon: hud.equippedWeapon,
    equippedArmor: hud.equippedArmor,
    equippedRelic: hud.equippedRelic,
  });

  const ownedItems = Object.entries(hud.inventory)
    .filter(([, count]) => count > 0)
    .map(([id, count]) => ({ def: ITEMS_CATALOG[id], count }))
    .filter((entry) => Boolean(entry.def));

  return (
    <div
      className="fixed inset-0 z-40 bg-[#05030a]/80 flex items-center justify-center p-4 pointer-events-auto"
      role="dialog"
      aria-label="Inventário e Grimório Silícico"
    >
      <div className="gothic-frame w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#3a2d4c]">
          <div className="flex items-center gap-4">
            <h2 className="font-gothic text-lg font-bold text-[#f3ecfc]">
              Inventário &amp; Magia Silícica
            </h2>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setTab('items')}
                className={`px-3 py-1 text-xs font-gothic border transition-colors cursor-pointer ${
                  tab === 'items'
                    ? 'bg-[#8f182a] border-[#f43f5e] text-white'
                    : 'bg-[#171122] border-[#423456] text-[#c4b5d8]'
                }`}
              >
                Equipamentos &amp; Itens
              </button>
              <button
                type="button"
                onClick={() => setTab('magic')}
                className={`px-3 py-1 text-xs font-gothic border transition-colors cursor-pointer ${
                  tab === 'magic'
                    ? 'bg-[#0e4f63] border-[#22d3ee] text-white'
                    : 'bg-[#171122] border-[#423456] text-[#c4b5d8]'
                }`}
              >
                Magia Silícica (6)
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar inventário"
            className="text-[#b8a9cf] hover:text-white p-1 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Character Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 px-5 py-3 bg-[#120d1c] border-b border-[#332744] text-xs">
          <div>
            <span className="text-[#9f91b8]">Nível</span>
            <p className="font-tabular text-sm font-bold text-white">
              {hud.level} ({hud.xp}/{stats.xpToNext} XP)
            </p>
          </div>
          <div>
            <span className="text-[#9f91b8]">Ataque</span>
            <p className="font-tabular text-sm font-bold text-[#fca5a5]">{stats.atk}</p>
          </div>
          <div>
            <span className="text-[#9f91b8]">Defesa</span>
            <p className="font-tabular text-sm font-bold text-[#93c5fd]">{stats.def}</p>
          </div>
          <div>
            <span className="text-[#9f91b8]">Vitalidade / Éter</span>
            <p className="font-tabular text-sm font-bold text-[#e2d8f0]">
              {hud.maxHp} / {hud.maxMp}
            </p>
          </div>
          <div>
            <span className="text-[#9f91b8]">Ouro Silícico</span>
            <p className="font-tabular text-sm font-bold text-[#fbbf24]">{hud.gold}</p>
          </div>
        </div>

        <div className="p-5 overflow-y-auto gothic-scroll flex-1">
          {tab === 'items' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {ownedItems.map(({ def, count }) => {
                const isEquipped =
                  hud.equippedWeapon === def.id ||
                  hud.equippedArmor === def.id ||
                  hud.equippedRelic === def.id;
                const actionLabel =
                  def.category === 'consumable'
                    ? 'Usar'
                    : def.category === 'key'
                      ? 'Item de Missão'
                      : isEquipped
                        ? 'Equipado'
                        : 'Equipar';

                return (
                  <div
                    key={def.id}
                    className={`p-3.5 border flex items-start gap-3 ${
                      isEquipped
                        ? 'bg-[#211329] border-[#c92a3e]'
                        : 'bg-[#140f1f] border-[#392d4b]'
                    }`}
                  >
                    <div className="gothic-slot w-12 h-12 p-1.5 shrink-0">
                      <ItemIconSvg icon={def.icon} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-gothic text-sm font-bold text-[#f3ecfc] truncate">
                          {def.name}
                        </h3>
                        <span className="font-tabular text-xs text-[#cbbde0]">x{count}</span>
                      </div>
                      <p className="text-xs text-[#b7a8ce] mt-1 leading-snug">
                        {def.description}
                      </p>
                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-[#67e8f9]">
                          {def.atkBonus ? `+${def.atkBonus} ATK ` : ''}
                          {def.defBonus ? `+${def.defBonus} DEF ` : ''}
                          {def.hpBonus ? `+${def.hpBonus} HP ` : ''}
                          {def.mpBonus ? `+${def.mpBonus} MP ` : ''}
                          {def.healHp ? `Cura ${def.healHp} HP ` : ''}
                          {def.healMp ? `Restaura ${def.healMp} MP` : ''}
                        </span>
                        {def.category !== 'key' && (
                          <button
                            type="button"
                            disabled={isEquipped}
                            onClick={() => onEquipOrUse(def.id)}
                            className={`px-3 py-1 text-xs font-gothic border transition-colors cursor-pointer ${
                              isEquipped
                                ? 'bg-[#2a2236] border-[#4f4163] text-[#9b8eb3] cursor-default'
                                : 'bg-[#8f182a] hover:bg-[#b01e34] border-[#f43f5e] text-white'
                            }`}
                          >
                            {actionLabel}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#342847]">
                <span className="text-sm text-[#d4c7e8]">
                  Escolha um slot de atalho abaixo e clique em qualquer habilidade de nanotecnologia:
                </span>
                <div className="flex gap-1.5">
                  {['Q', 'C', 'E', 'R'].map((key, idx) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSelectedSlot(idx)}
                      className={`px-3 py-1.5 text-xs font-gothic border cursor-pointer ${
                        selectedSlot === idx
                          ? 'bg-[#0e4f63] border-[#22d3ee] text-white'
                          : 'bg-[#171122] border-[#423456] text-[#c4b5d8]'
                      }`}
                    >
                      Slot [{key}]: {ABILITIES[hud.activeAbilities[idx]].name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {ALL_ABILITIES_LIST.map((abId) => {
                  const def = ABILITIES[abId];
                  const activeIdx = hud.activeAbilities.indexOf(abId);
                  return (
                    <button
                      key={abId}
                      type="button"
                      onClick={() => onAssignAbility(selectedSlot, abId)}
                      className={`text-left p-3.5 border flex items-start gap-3 transition-colors cursor-pointer ${
                        activeIdx >= 0
                          ? 'bg-[#19142b] border-[#22d3ee]'
                          : 'bg-[#130e1e] border-[#392d4b] hover:border-[#a855f7]'
                      }`}
                    >
                      <div className="gothic-slot w-12 h-12 p-1.5 shrink-0">
                        <AbilityIconSvg id={abId} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className="font-gothic text-sm font-bold text-[#f3ecfc]">
                            {def.name}
                          </span>
                          <span className="font-tabular text-xs text-[#67e8f9]">
                            {def.mpCost} MP · {def.cooldown}s
                          </span>
                        </div>
                        <p className="text-xs text-[#fca5a5] mt-0.5">{def.subtitle}</p>
                        <p className="text-xs text-[#b7a8ce] mt-1 leading-snug">{def.description}</p>
                        {activeIdx >= 0 && (
                          <p className="text-[11px] text-[#22d3ee] mt-1.5 font-gothic">
                            Ativo no slot [{['Q', 'C', 'E', 'R'][activeIdx]}]
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* =========================================================================
   3. WORLD ATLAS (6 REGIONS) & CASTLE FAST-TRAVEL MODAL
   ========================================================================= */
export function AtlasModal({
  inGame,
  secretFound,
  onClose,
  onFastTravel,
}: {
  inGame: boolean;
  secretFound: boolean;
  onClose: () => void;
  onFastTravel: (zone: CastleZone) => void;
}) {
  const castleWaypoints: Array<{ zone: CastleZone; label: string }> = [
    { zone: 'exterior', label: 'Mirante Exterior (Elaris)' },
    { zone: 'bridge', label: 'Ponte de Acesso' },
    { zone: 'courtyard', label: 'Pátio Carmesim (Corvus)' },
    { zone: 'library', label: 'Biblioteca Arcana' },
    { zone: 'secret', label: secretFound ? 'Cofre Silícico Secreto' : 'Sala Secreta (Bloqueada)' },
    { zone: 'throne', label: 'Salão do Trono (Chefe)' },
  ];

  return (
    <div
      className="fixed inset-0 z-40 bg-[#05030a]/82 flex items-center justify-center p-4 pointer-events-auto"
      role="dialog"
      aria-label="Atlas da Era do Silício"
    >
      <div className="gothic-frame w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#3a2d4c]">
          <div className="flex items-center gap-2.5">
            <Compass className="w-5 h-5 text-[#22d3ee]" />
            <h2 className="font-gothic text-lg font-bold text-[#f3ecfc]">
              Atlas das Seis Regiões — Era do Silício
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar atlas"
            className="text-[#b8a9cf] hover:text-white p-1 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto gothic-scroll space-y-5">
          {inGame && (
            <div className="p-4 bg-[#140f21] border border-[#4a3763]">
              <h3 className="font-gothic text-sm font-bold text-[#67e8f9] mb-2.5">
                Viagem Rápida — O Castelo Carmesim
              </h3>
              <div className="flex flex-wrap gap-2">
                {castleWaypoints.map((wp) => {
                  const locked = wp.zone === 'secret' && !secretFound;
                  return (
                    <button
                      key={wp.zone}
                      type="button"
                      disabled={locked}
                      onClick={() => {
                        onFastTravel(wp.zone);
                        onClose();
                      }}
                      className={`px-3 py-1.5 text-xs font-gothic border transition-colors cursor-pointer ${
                        locked
                          ? 'bg-[#1a1524] border-[#342a45] text-[#6d6182] cursor-not-allowed'
                          : 'bg-[#1e1530] hover:bg-[#8f182a] border-[#523f6e] hover:border-[#f43f5e] text-[#f3ecfc]'
                      }`}
                    >
                      {wp.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {WORLD_REGIONS.map((reg, idx) => (
              <div
                key={reg.id}
                className="p-4 bg-[#130e1e] border border-[#3a2d4c] flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="font-gothic text-base font-bold text-[#f3ecfc]">
                      {idx + 1}. {reg.name}
                    </h3>
                    <span
                      className={`text-xs font-gothic ${
                        reg.status === 'jogavel' ? 'text-[#34d399]' : 'text-[#a394ba]'
                      }`}
                    >
                      {reg.status === 'jogavel' ? 'Jogável Agora' : 'Expansão'}
                    </span>
                  </div>
                  <p className="text-xs text-[#67e8f9] mt-0.5">
                    {reg.subtitle} · {reg.threat}
                  </p>
                  <p className="text-sm text-[#d2c6e6] mt-2 leading-relaxed">{reg.lore}</p>
                </div>

                <div className="mt-3 pt-2.5 border-t border-[#292038] text-xs text-[#a99bc2] space-y-1">
                  <div>
                    <strong className="text-[#fca5a5]">Inimigos:</strong> {reg.enemies.join(', ')}
                  </div>
                  <div>
                    <strong className="text-[#fbbf24]">Recursos:</strong> {reg.resources.join(', ')}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* =========================================================================
   4. PAUSE, SUPER-DJ AUDIO MIXER & CONTROLS MODAL
   ========================================================================= */
export function PauseModal({
  hud,
  musicVol,
  sfxVol,
  onMusicVolChange,
  onSfxVolChange,
  onResume,
  onSave,
  onReturnTitle,
}: {
  hud: HudSnapshot;
  musicVol: number;
  sfxVol: number;
  onMusicVolChange: (v: number) => void;
  onSfxVolChange: (v: number) => void;
  onResume: () => void;
  onSave: () => void;
  onReturnTitle: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-40 bg-[#05030a]/82 flex items-center justify-center p-4 pointer-events-auto"
      role="dialog"
      aria-label="Menu de Pausa"
    >
      <div className="gothic-frame w-full max-w-lg p-6 space-y-5">
        <div className="text-center border-b border-[#3a2d4c] pb-3">
          <h2 className="font-gothic text-2xl font-bold text-[#f3ecfc] tracking-wider">
            PAUSA
          </h2>
          <p className="text-xs text-[#67e8f9] mt-1">{hud.musicTrackLabel}</p>
        </div>

        {/* Super-DJ Adaptive Audio Controls */}
        <div className="space-y-3 bg-[#130e1e] p-4 border border-[#352947]">
          <div className="flex items-center gap-2 text-xs font-gothic text-[#e2d8f0]">
            <Volume2 className="w-4 h-4 text-[#22d3ee]" />
            <span>Sistema Super-DJ Adaptativo</span>
          </div>
          <label className="flex items-center justify-between gap-3 text-xs text-[#c7b9de]">
            <span>Música ({Math.round(musicVol * 100)}%)</span>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={musicVol}
              onChange={(e) => onMusicVolChange(Number(e.target.value))}
              className="w-44 accent-[#dc263b]"
            />
          </label>
          <label className="flex items-center justify-between gap-3 text-xs text-[#c7b9de]">
            <span>Efeitos &amp; Combate ({Math.round(sfxVol * 100)}%)</span>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={sfxVol}
              onChange={(e) => onSfxVolChange(Number(e.target.value))}
              className="w-44 accent-[#22d3ee]"
            />
          </label>
        </div>

        {/* Controls Reference */}
        <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-[#c7b9de] bg-[#130e1e] p-3.5 border border-[#352947]">
          <span>WASD / Setas: Mover</span>
          <span>Mouse / Arrastar: Câmera</span>
          <span>Espaço: Pular</span>
          <span>Shift: Esquiva / Corrida</span>
          <span>Clique Esq / J: Combo</span>
          <span>K: Ataque Pesado</span>
          <span>Clique Dir / L: Bloq &amp; Parry</span>
          <span>Q / C / E / R: Magia Silícica</span>
          <span>1–4: Itens Rápidos</span>
          <span>F: Interagir · V: Dragão</span>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="gothic-slot-active bg-[#8f182a] hover:bg-[#ad1e35] text-white font-gothic font-bold py-2.5 cursor-pointer"
          >
            Continuar Jogo
          </button>
          <button
            type="button"
            onClick={onSave}
            className="gothic-frame hover:border-[#22d3ee] text-[#f3ecfc] font-gothic py-2.5 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4 text-[#22d3ee]" />
            <span>Salvar Progresso (Local + Google Cloud)</span>
          </button>
          <button
            type="button"
            onClick={onReturnTitle}
            className="border border-[#46365c] hover:border-[#ef4444] text-[#c7b9de] hover:text-white font-gothic py-2 text-sm cursor-pointer"
          >
            Voltar ao Título
          </button>
        </div>
      </div>
    </div>
  );
}

/* =========================================================================
   5. MULTI-PLATFORM DOWNLOADS & PACKAGING MODAL (WEB / ANDROID APK / PC EXE)
   ========================================================================= */
export function DownloadsModal({ onClose }: { onClose: () => void }) {
  const [copied, setCopied] = useState<string | null>(null);

  const copySnippet = (id: string, text: string) => {
    void navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(id);
    window.setTimeout(() => setCopied(null), 2000);
  };

  const vercelCmd = 'npx vercel --prod';
  const firebaseCmd = 'npx firebase deploy --only firestore:rules';
  const androidCmd =
    'npm install && npm run build && npx cap init "Silicon Age" com.siliconage.rpg --web-dir=dist && npx cap add android && npx cap sync android && npx cap open android';
  const pcCmd =
    'npm install && npm run build && npx electron-builder --win --linux --mac';

  return (
    <div
      className="fixed inset-0 z-50 bg-[#05030a]/85 flex items-center justify-center p-4 pointer-events-auto"
      role="dialog"
      aria-label="Deploy Vercel, Firebase, Android APK e PC"
    >
      <div className="gothic-frame w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#3a2d4c]">
          <h2 className="font-gothic text-lg font-bold text-[#f3ecfc]">
            Vercel, Firebase &amp; Plataformas — Web, APK e PC
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar downloads"
            className="text-[#b8a9cf] hover:text-white p-1 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto gothic-scroll space-y-4 text-sm">
          {/* Vercel + Firebase */}
          <div className="p-4 bg-[#140f21] border border-[#22d3ee]/60 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-gothic font-bold text-[#67e8f9]">
                <Globe className="w-4 h-4" />
                <span>1. Vercel + Firebase Cloud (Integrado)</span>
              </div>
              <button
                type="button"
                onClick={() => copySnippet('vercel', vercelCmd)}
                className="px-2.5 py-1 text-xs border border-[#22d3ee]/60 hover:border-[#22d3ee] text-[#e2d8f0] cursor-pointer"
              >
                {copied === 'vercel' ? 'Copiado!' : 'Copiar Vercel CLI'}
              </button>
            </div>
            <p className="text-xs text-[#d2c6e6] leading-relaxed">
              Configurado com <code className="font-tabular text-[#67e8f9]">vercel.json</code> (rewrites SPA, cache de assets e header COOP para login Google), <code className="font-tabular text-[#67e8f9]">firebase.json</code> e suporte a variáveis <code className="font-tabular text-[#67e8f9]">VITE_FIREBASE_*</code> na Vercel.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] bg-[#09060e] border border-[#2d223d] p-2.5">
              <div>
                <span className="text-[#9b8eb3]">Projeto Firebase:</span>
                <p className="font-tabular text-[#67e8f9] truncate">{activeFirebaseProjectId}</p>
              </div>
              <div>
                <span className="text-[#9b8eb3]">Banco Firestore:</span>
                <p className="font-tabular text-[#c084fc] truncate">{activeFirestoreDatabaseId}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <pre className="flex-1 p-2 bg-[#09060e] border border-[#2d223d] font-tabular text-[11px] text-[#67e8f9] overflow-x-auto">
                {vercelCmd}
              </pre>
              <button
                type="button"
                onClick={() => copySnippet('firebase', firebaseCmd)}
                className="px-2.5 py-2 text-[11px] border border-[#5a4575] hover:border-[#c084fc] text-[#e2d8f0] whitespace-nowrap cursor-pointer"
              >
                {copied === 'firebase' ? 'Copiado!' : 'Copiar Firebase CLI'}
              </button>
            </div>
            <p className="text-[11px] text-[#a99bc2] leading-snug">
              Após publicar na Vercel, adicione seu domínio <code className="font-tabular text-[#e2d8f0]">*.vercel.app</code> em <strong className="text-white">Firebase Console → Authentication → Settings → Authorized Domains</strong> para liberar o login Google.
            </p>
          </div>

          {/* Android APK */}
          <div className="p-4 bg-[#140f21] border border-[#4a3960]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-gothic font-bold text-[#fca5a5]">
                <Smartphone className="w-4 h-4" />
                <span>2. Android APK (Capacitor + Controles Touch)</span>
              </div>
              <button
                type="button"
                onClick={() => copySnippet('android', androidCmd)}
                className="px-2.5 py-1 text-xs border border-[#5a4575] hover:border-[#22d3ee] text-[#e2d8f0] cursor-pointer"
              >
                {copied === 'android' ? 'Copiado!' : 'Copiar Comando'}
              </button>
            </div>
            <p className="text-xs text-[#c7b9de] mt-1.5 leading-relaxed">
              Controles virtuais mobile já estão integrados automaticamente. Para gerar o arquivo <strong className="text-white">.apk</strong> assinado usando o código-fonte deste projeto:
            </p>
            <pre className="mt-2 p-2.5 bg-[#09060e] border border-[#2d223d] font-tabular text-[11px] text-[#67e8f9] overflow-x-auto">
              {androidCmd}
            </pre>
          </div>

          {/* PC Executable */}
          <div className="p-4 bg-[#140f21] border border-[#4a3960]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-gothic font-bold text-[#fbbf24]">
                <Monitor className="w-4 h-4" />
                <span>3. PC Executável Windows / Linux / macOS (Electron)</span>
              </div>
              <button
                type="button"
                onClick={() => copySnippet('pc', pcCmd)}
                className="px-2.5 py-1 text-xs border border-[#5a4575] hover:border-[#22d3ee] text-[#e2d8f0] cursor-pointer"
              >
                {copied === 'pc' ? 'Copiado!' : 'Copiar Comando'}
              </button>
            </div>
            <p className="text-xs text-[#c7b9de] mt-1.5 leading-relaxed">
              O projeto inclui a configuração pronta em <code className="font-tabular text-[#fbbf24]">README.md</code> para gerar executáveis nativos <strong className="text-white">.exe / .AppImage / .dmg</strong> em tela cheia 60 FPS:
            </p>
            <pre className="mt-2 p-2.5 bg-[#09060e] border border-[#2d223d] font-tabular text-[11px] text-[#fbbf24] overflow-x-auto">
              {pcCmd}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}

/* =========================================================================
   6. VICTORY & GAME OVER MODAL
   ========================================================================= */
export function GameOverModal({
  hud,
  onRestart,
  onReturnTitle,
}: {
  hud: HudSnapshot;
  onRestart: () => void;
  onReturnTitle: () => void;
}) {
  const mins = Math.floor(hud.playTimeSec / 60);
  const secs = hud.playTimeSec % 60;
  const timeFmt = `${mins}m ${secs.toString().padStart(2, '0')}s`;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#05030a]/88 flex items-center justify-center p-4 pointer-events-auto"
      role="dialog"
      aria-label={hud.victory ? 'Vitória no Castelo Carmesim' : 'Fim de Jogo'}
    >
      <div className="gothic-frame w-full max-w-md p-6 text-center space-y-5">
        <div className="flex flex-col items-center gap-2">
          {hud.victory ? (
            <Crown className="w-10 h-10 text-[#fbbf24]" />
          ) : (
            <Sword className="w-10 h-10 text-[#ef4444]" />
          )}
          <h2
            className={`font-gothic text-2xl sm:text-3xl font-bold tracking-wider ${
              hud.victory ? 'text-[#fde68a]' : 'text-[#f87171]'
            }`}
          >
            {hud.victory ? 'ARCONTE DERROTADO' : 'VOCÊ CAIU NA CORRUPÇÃO'}
          </h2>
          <p className="text-sm text-[#c7b9de]">
            {hud.victory
              ? 'O núcleo do Castelo Carmesim foi purificado e a Carapaça do Arconte é sua.'
              : 'Os nanorrobôs corrompidos consumiram sua armadura. Reerga-se e tente novamente.'}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2.5 bg-[#120d1c] p-3.5 border border-[#392d4b]">
          <div>
            <span className="text-[11px] text-[#9b8eb3]">Tempo</span>
            <p className="font-tabular text-sm font-bold text-white">{timeFmt}</p>
          </div>
          <div>
            <span className="text-[11px] text-[#9b8eb3]">Inimigos</span>
            <p className="font-tabular text-sm font-bold text-[#fca5a5]">{hud.enemiesDefeated}</p>
          </div>
          <div>
            <span className="text-[11px] text-[#9b8eb3]">Segredo</span>
            <p className="font-tabular text-sm font-bold text-[#67e8f9]">
              {hud.secretFound ? 'Descoberto' : 'Oculto'}
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={onRestart}
            className="gothic-slot-active bg-[#8f182a] hover:bg-[#ad1e35] text-white font-gothic font-bold py-3 flex items-center justify-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>{hud.victory ? 'Jogar Novamente' : 'Tentar Novamente'}</span>
          </button>
          <button
            type="button"
            onClick={onReturnTitle}
            className="border border-[#46365c] hover:border-[#22d3ee] text-[#d2c6e6] font-gothic py-2.5 text-sm cursor-pointer"
          >
            Voltar ao Título
          </button>
        </div>
      </div>
    </div>
  );
}

// Re-export icons used for quick reference
export { Sparkles, Shield };
