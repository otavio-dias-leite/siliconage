import { useEffect, useRef } from 'react';
import {
  Beer,
  CheckCircle2,
  Coins,
  Compass,
  Flame,
  Hammer,
  Heart,
  ScrollText,
  Shield,
  Sparkles,
  X,
} from 'lucide-react';
import { ARMOR_SHOP_PRICE, HELD_ITEMS } from '../game/ItemCatalog';
import {
  compositeNpcWithHandItem,
  loadSharedLayeredAtlas,
} from '../game/LayeredChibiActor';
import { WORLD_NPCS } from '../game/WorldRegions';
import { innateQuestFor, SADDLE } from '../game/alpha/entities';
import type { HeldItemId, NpcDefinition, QuestState } from '../game/types';

interface NpcDialogueModalProps {
  npcId: string | null;
  gold: number;
  hp: number;
  maxHp: number;
  ownedItems: HeldItemId[];
  ownedArmor: boolean;
  equippedItem: HeldItemId;
  quest: QuestState;
  isOnlineMode: boolean;
  onClose: () => void;
  onBuyOrEquipItem: (itemId: HeldItemId) => void;
  onBuyArmor: () => void;
  onDrinkTavernMead: () => void;
  onPayTavernWorldRound: () => void;
  onAcceptOrClaimQuest: () => void;
  onOpenWorldMap: () => void;
  ownedSaddle?: boolean;
  onBuySaddle?: () => void;
  onClaimInnateQuest?: (npcId: string) => void;
}

function NpcPortraitCanvas({ npc }: { npc: NpcDefinition }) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let alive = true;
    loadSharedLayeredAtlas()
      .then((atlas) => {
        if (!alive || !ref.current) return;
        const ctx = ref.current.getContext('2d');
        if (!ctx) return;
        compositeNpcWithHandItem(ctx, atlas, npc.role, npc.heldItem, 0.2, 0);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [npc]);

  return (
    <canvas
      ref={ref}
      width={512}
      height={512}
      className="sa-stage w-24 h-24 sm:w-28 sm:h-28 rounded-2xl border-2 border-red-800 shrink-0"
    />
  );
}

export function NpcDialogueModal({
  npcId,
  gold,
  hp,
  maxHp,
  ownedItems,
  ownedArmor,
  equippedItem,
  quest,
  isOnlineMode,
  onClose,
  onBuyOrEquipItem,
  onBuyArmor,
  onDrinkTavernMead,
  onPayTavernWorldRound,
  onAcceptOrClaimQuest,
  onOpenWorldMap,
  ownedSaddle = false,
  onBuySaddle,
  onClaimInnateQuest,
}: NpcDialogueModalProps) {
  if (!npcId) return null;
  const npc = WORLD_NPCS.find((n) => n.id === npcId);
  if (!npc) return null;

  const questReady = quest.accepted && !quest.completed && quest.progress >= quest.targetCount;

  const renderShopButton = (itemId: Exclude<HeldItemId, 'none'>) => {
    const spec = HELD_ITEMS[itemId];
    const owned = ownedItems.includes(itemId);
    const active = equippedItem === itemId;
    const canAfford = gold >= spec.price;

    return (
      <button
        key={itemId}
        type="button"
        onClick={() => onBuyOrEquipItem(itemId)}
        disabled={!owned && !canAfford}
        className={`w-full cursor-pointer text-left p-3 rounded-2xl border-2 transition-all hover:-translate-y-0.5 disabled:hover:translate-y-0 flex items-center justify-between gap-3 ${
          active
            ? 'bg-emerald-950/90 border-emerald-400 text-white'
            : owned
              ? 'bg-stone-900 border-stone-600 hover:border-amber-400 text-stone-100'
              : canAfford
                ? 'bg-stone-900 border-amber-500/60 hover:bg-stone-800 text-stone-100'
                : 'bg-stone-950 border-stone-800 text-stone-500 cursor-not-allowed'
        }`}
      >
        <div className="min-w-0">
          <div className="text-xs font-extrabold flex items-center gap-1.5">
            <span
              className="w-2.5 h-2.5 rounded-full inline-block shrink-0"
              style={{ backgroundColor: spec.accentHex }}
            />
            <span>{spec.name}</span>
          </div>
          <p className="text-[11px] text-stone-400 mt-0.5">{spec.description}</p>
        </div>
        <span className="shrink-0 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-stone-950 border-2 border-stone-700 font-tabular">
          {active ? 'Na Mão' : owned ? 'Equipar' : `${spec.price} Ouro`}
        </span>
      </button>
    );
  };

  return (
    <div
      className="sa-backdrop fixed inset-0 z-40 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Conversa com ${npc.name}`}
      data-testid="npc-dialogue-modal"
    >
      <div className="sa-panel sa-modal-in sa-scroll w-full max-w-lg rounded-2xl p-5 text-stone-100 max-h-[90vh] overflow-y-auto">
        {/* Header with Illustrated NPC holding their synchronized item */}
        <div className="flex items-start gap-4">
          <NpcPortraitCanvas npc={npc} />
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-xl font-extrabold text-white leading-tight">
                  {npc.name}
                </h2>
                <p className="text-[11px] uppercase tracking-wider text-red-300 font-extrabold">
                  {npc.title}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar conversa"
                className="ink-button cursor-pointer p-1.5 rounded-xl text-stone-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="mt-2.5 rounded-xl border-l-4 border-red-600 bg-stone-950/70 px-3 py-2 text-xs text-stone-100 leading-relaxed">“{npc.greeting}”</p>
            <p className="mt-1.5 text-[11px] text-stone-400 italic">{npc.loreLine}</p>

            <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] font-bold font-tabular">
              <span className="sa-chip bg-stone-950 text-amber-300">
                <Coins className="w-3.5 h-3.5" />
                {gold} Ouro
              </span>
              <span className="sa-chip bg-stone-950 text-rose-300">
                <Heart className="w-3.5 h-3.5" />
                {hp}/{maxHp} HP
              </span>
            </div>
          </div>
        </div>

        {/* Alpha 1.0: classe/subclasse + quest inata + sela */}
        {npc.npcClass && (
          <div className="mt-4 rounded-2xl border-2 border-red-900 bg-black/50 p-3.5 space-y-2.5">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-red-300">
              {npc.npcClass}{npc.subclass ? ` · ${npc.subclass}` : ''} — quest inata
            </p>
            <p className="text-xs text-stone-200">
              <strong>{innateQuestFor(npc.npcClass, npc.subclass ?? null).title}:</strong>{' '}
              {innateQuestFor(npc.npcClass, npc.subclass ?? null).description}
            </p>
            <button type="button" onClick={() => onClaimInnateQuest?.(npc.id)}
              className="ink-cta w-full cursor-pointer px-3 py-2.5 rounded-xl text-xs font-extrabold uppercase text-white">
              {innateQuestFor(npc.npcClass, npc.subclass ?? null).costGold > 0
                ? `Aceitar (${innateQuestFor(npc.npcClass, npc.subclass ?? null).costGold} ouro)`
                : 'Aceitar quest inata'}
            </button>
            {npc.role === 'blacksmith' && (
              <button type="button" onClick={onBuySaddle} disabled={ownedSaddle || gold < SADDLE.price}
                className="ink-button w-full cursor-pointer px-3 py-2.5 rounded-xl text-xs font-extrabold uppercase text-amber-200 disabled:opacity-50">
                {ownedSaddle ? 'Sela já comprada — monte no cavalo [E]' : `Comprar ${SADDLE.name} (${SADDLE.price} ouro) — montar no cavalo`}
              </button>
            )}
          </div>
        )}

        {/* Role-Specific Actions */}
        <div className="mt-4 pt-4 border-t border-stone-700 space-y-2.5">
          {npc.role === 'barkeep' && (
            <>
              <button
                type="button"
                onClick={onDrinkTavernMead}
                disabled={gold < HELD_ITEMS.mead_mug.price}
                className="w-full cursor-pointer p-3 rounded-2xl bg-amber-950/80 border-2 border-amber-500/80 hover:bg-amber-900/80 disabled:opacity-50 flex items-center justify-between gap-3 text-left"
              >
                <div className="flex items-center gap-2.5">
                  <Beer className="w-5 h-5 text-amber-300 shrink-0" />
                  <div>
                    <div className="text-xs font-extrabold text-amber-200">
                      Pedir Caneca de Hidromel
                    </div>
                    <div className="text-[11px] text-stone-300">
                      Restaura +35 HP e coloca a caneca na sua mão!
                    </div>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded bg-stone-950 text-amber-300 text-[11px] font-extrabold font-tabular">
                  15 Ouro
                </span>
              </button>

              <button
                type="button"
                onClick={onPayTavernWorldRound}
                disabled={gold < 30}
                className="w-full cursor-pointer p-3 rounded-2xl bg-cyan-950/80 border-2 border-cyan-400/80 hover:bg-cyan-900/80 disabled:opacity-50 flex items-center justify-between gap-3 text-left"
              >
                <div className="flex items-center gap-2.5">
                  <Sparkles className="w-5 h-5 text-cyan-300 shrink-0" />
                  <div>
                    <div className="text-xs font-extrabold text-cyan-200">
                      Pagar Rodada para o Mundo {isOnlineMode ? '(Online)' : ''}
                    </div>
                    <div className="text-[11px] text-stone-300">
                      Impacta TODOS os jogadores online: fogos na vila e +25 HP geral!
                    </div>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded bg-stone-950 text-cyan-300 text-[11px] font-extrabold font-tabular">
                  30 Ouro
                </span>
              </button>

              <button
                type="button"
                onClick={onAcceptOrClaimQuest}
                disabled={quest.completed || (quest.accepted && !questReady)}
                className="w-full cursor-pointer p-3 rounded-2xl bg-stone-900 border-2 border-emerald-500/70 hover:bg-stone-800 disabled:opacity-65 flex items-center justify-between gap-3 text-left"
              >
                <div className="flex items-center gap-2.5">
                  {quest.completed ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  ) : (
                    <ScrollText className="w-5 h-5 text-emerald-300 shrink-0" />
                  )}
                  <div>
                    <div className="text-xs font-extrabold text-emerald-200">
                      Missão: {quest.title} ({Math.min(quest.progress, quest.targetCount)}/
                      {quest.targetCount})
                    </div>
                    <div className="text-[11px] text-stone-300">
                      {quest.completed
                        ? 'Recompensa já recebida! Obrigado pela ajuda na vila.'
                        : questReady
                          ? `Concluída! Resgatar +${quest.rewardGold} Ouro e +${quest.rewardXp} XP`
                          : quest.accepted
                            ? 'Derrote slimes fora da vila e volte para receber!'
                            : `Derrote ${quest.targetCount} slimes por +${quest.rewardGold} Ouro e +${quest.rewardXp} XP.`}
                    </div>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded bg-stone-950 text-emerald-300 text-[11px] font-extrabold">
                  {quest.completed
                    ? 'Feita'
                    : questReady
                      ? 'Resgatar'
                      : quest.accepted
                        ? 'Ativa'
                        : 'Aceitar'}
                </span>
              </button>
            </>
          )}

          {npc.role === 'blacksmith' && (
            <>
              <button
                type="button"
                onClick={onBuyArmor}
                disabled={!ownedArmor && gold < ARMOR_SHOP_PRICE}
                className="w-full cursor-pointer p-3 rounded-2xl bg-stone-900 border-2 border-red-500/70 hover:bg-stone-800 disabled:opacity-50 flex items-center justify-between gap-3 text-left"
              >
                <div className="flex items-center gap-2.5">
                  <Shield className="w-5 h-5 text-red-400 shrink-0" />
                  <div>
                    <div className="text-xs font-extrabold text-white">Armadura Gótica + Capa</div>
                    <div className="text-[11px] text-stone-400">
                      Camada independente de placas escuras com capa carmesim animada.
                    </div>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded bg-stone-950 text-amber-300 text-[11px] font-extrabold font-tabular">
                  {ownedArmor ? 'Alternar' : `${ARMOR_SHOP_PRICE} Ouro`}
                </span>
              </button>

              {renderShopButton('silicon_blade')}
              {renderShopButton('forge_hammer')}
              <div className="text-[11px] text-stone-400 flex items-center gap-1.5 pt-1">
                <Hammer className="w-3.5 h-3.5 text-amber-400" />
                Todas as armas se acoplam 100% à sua mão em 3ª e 1ª Pessoa!
              </div>
            </>
          )}

          {npc.role === 'alchemist' && (
            <>
              {renderShopButton('health_potion')}
              {renderShopButton('silicon_staff')}
              <div className="text-[11px] text-stone-400 flex items-center gap-1.5 pt-1">
                <Flame className="w-3.5 h-3.5 text-cyan-400" />
                Segure a Poção na mão e clique para beber quando precisar!
              </div>
            </>
          )}

          {npc.role === 'conductor' && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenWorldMap();
              }}
              className="ink-cta w-full cursor-pointer py-3 px-4 rounded-2xl text-xs font-extrabold uppercase tracking-wider text-white flex items-center justify-center gap-2"
            >
              <Compass className="w-4 h-4" />
              Abrir Mapa do Mundo e Embarcar
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
