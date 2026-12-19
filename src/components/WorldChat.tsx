import { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send, X } from 'lucide-react';
import {
  publishWorldChatMessage,
  subscribeWorldChat,
} from '../game/FirebaseMultiplayer';
import {
  CHAT_COOLDOWN_MS,
  CHAT_MAX_TEXT_LENGTH,
  canSendChat,
  filterChatMessages,
  type WorldChatMessage,
  type WorldChatScope,
} from '../game/WorldChat';
import type { RegionId } from '../game/types';

interface WorldChatProps {
  /** Authenticated uid, or null for a purely local session. */
  uid: string | null;
  characterId: string | null;
  characterName: string;
  region: RegionId;
  regionLabel: string;
}

function formatTime(ms: number): string {
  return new Date(ms).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * In-world chat panel (global + current region), integrated with the HUD.
 * Typing never drives the character: the engine already ignores game keys
 * while an input is focused, and key events are stopped here as well.
 */
export function WorldChat({ uid, characterId, characterName, region, regionLabel }: WorldChatProps) {
  const [open, setOpen] = useState(true);
  const [scope, setScope] = useState<WorldChatScope>('global');
  const [messages, setMessages] = useState<WorldChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  // Mensagens não lidas enquanto o chat está fechado (badge no botão).
  const [unread, setUnread] = useState(0);
  const seenCountRef = useRef(0);
  const lastSentAtRef = useRef(0);
  const listRef = useRef<HTMLDivElement | null>(null);

  const canChat = Boolean(uid && characterId);

  useEffect(() => {
    if (!uid) {
      setMessages([]);
      return;
    }
    return subscribeWorldChat(
      (next) => {
        setMessages(next);
        setError(null);
      },
      (err) => setError(err.message),
    );
  }, [uid]);

  const visible = filterChatMessages(messages, scope, region);

  useEffect(() => {
    if (open) {
      seenCountRef.current = messages.length;
      setUnread(0);
    } else if (messages.length > seenCountRef.current) {
      setUnread(messages.length - seenCountRef.current);
    }
  }, [messages.length, open]);

  // Keep the newest message in view.
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [visible.length, open, scope]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canChat || sending) return;
    const now = Date.now();
    if (!canSendChat(lastSentAtRef.current, now)) {
      setError('Aguarde um instante antes de enviar outra mensagem.');
      return;
    }
    setSending(true);
    setError(null);
    try {
      await publishWorldChatMessage(uid!, {
        characterId: characterId!,
        characterName,
        scope,
        region,
        text: draft,
      });
      lastSentAtRef.current = Date.now();
      setDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível enviar a mensagem.');
    } finally {
      setSending(false);
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Abrir chat do mundo"
        data-testid="world-chat-open"
        className="ink-button fixed left-[2vmin] bottom-[26vmin] z-30 cursor-pointer flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-extrabold text-stone-100"
      >
        <MessageSquare className="w-3.5 h-3.5 text-amber-300" />
        Chat
        {unread > 0 && (
          <span
            className="sa-pulse-ring flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-extrabold text-white"
            aria-label={`${unread} mensagens não lidas`}
          >
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>
    );
  }

  return (
    <div
      data-testid="world-chat"
      className="sa-panel fixed left-[2vmin] bottom-[26vmin] z-30 w-[min(88vw,360px)] rounded-2xl p-3 text-stone-100"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-white">
          <MessageSquare className="w-3.5 h-3.5 text-amber-300" />
          Chat do Mundo
        </span>
        <div className="flex items-center gap-1">
          {(
            [
              { id: 'global', label: 'Global' },
              { id: 'region', label: regionLabel },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setScope(tab.id)}
              aria-pressed={scope === tab.id}
              data-active={scope === tab.id}
              title={tab.id === 'global' ? 'Mensagens de todo o mundo' : `Só quem está em ${regionLabel}`}
              className="sa-tab cursor-pointer max-w-[130px] truncate px-2.5 py-1 rounded-full text-[10px] font-extrabold"
            >
              {tab.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Fechar chat"
            className="ink-button cursor-pointer p-1 rounded-lg text-stone-300 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div
        ref={listRef}
        data-testid="world-chat-messages"
        className="sa-scroll mt-2.5 h-36 overflow-y-auto rounded-xl bg-stone-950/90 border-2 border-stone-800 p-2.5 space-y-1.5"
      >
        {visible.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-1.5 text-center">
            <MessageSquare className="w-6 h-6 text-stone-600" aria-hidden="true" />
            <p className="text-[11px] font-semibold text-stone-400">
              {canChat
                ? scope === 'global'
                  ? 'Nenhuma mensagem ainda. Diga oi para o mundo!'
                  : `Silêncio em ${regionLabel}… puxe assunto com quem está por aqui!`
                : 'Entre online para ler e enviar mensagens.'}
            </p>
          </div>
        ) : (
          visible.map((m) => {
            const mine = m.characterId === characterId;
            return (
              <p
                key={m.id}
                className={`text-[11px] leading-snug break-words rounded-lg px-1.5 py-1 ${mine ? 'bg-red-950/60 border border-red-900/70' : ''}`}
              >
                <span className="text-stone-500 font-tabular">{formatTime(m.createdAtMs)}</span>{' '}
                <span className={mine ? 'font-extrabold text-amber-300' : 'font-extrabold text-cyan-300'}>
                  {m.characterName}
                  {mine ? ' (você)' : ''}
                </span>
                <span className="text-stone-400">: </span>
                <span className="text-stone-100">{m.text}</span>
              </p>
            );
          })
        )}
      </div>

      {error && (
        <p role="alert" className="mt-1.5 rounded-lg border border-red-800 bg-red-950/70 px-2 py-1 text-[10px] font-bold text-red-200">
          {error}
        </p>
      )}

      <form onSubmit={handleSubmit} className="mt-2 flex items-center gap-1.5">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value.slice(0, CHAT_MAX_TEXT_LENGTH))}
          onKeyDown={(e) => e.stopPropagation()}
          onKeyUp={(e) => e.stopPropagation()}
          onFocus={() => {
            // Typing needs the cursor back from pointer-lock mouse mode.
            if (document.pointerLockElement) document.exitPointerLock();
          }}
          disabled={!canChat || sending}
          maxLength={CHAT_MAX_TEXT_LENGTH}
          placeholder={canChat ? 'Mensagem… (Enter envia)' : 'Chat só no modo online'}
          aria-label="Mensagem do chat"
          data-testid="world-chat-input"
          className="sa-input min-w-0 flex-1 rounded-xl px-3 py-2 text-[11px]"
        />
        <button
          type="submit"
          disabled={!canChat || sending || !draft.trim()}
          aria-label="Enviar mensagem"
          data-testid="world-chat-send"
          className="ink-cta cursor-pointer flex items-center gap-1 px-3 py-2 rounded-xl text-[11px] font-extrabold text-white disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Send className="w-3.5 h-3.5" />
          Enviar
        </button>
      </form>
      <p className="mt-1.5 flex items-center justify-between text-[9px] text-stone-500">
        <span>{scope === 'global' ? 'Todos os jogadores leem' : `Só ${regionLabel}`}</span>
        <span className="font-tabular">
          {draft.length}/{CHAT_MAX_TEXT_LENGTH} · espera de {CHAT_COOLDOWN_MS / 1000}s
        </span>
      </p>
    </div>
  );
}
