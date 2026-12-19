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
        className="ink-button fixed left-3 bottom-36 sm:bottom-32 z-30 cursor-pointer flex items-center gap-1.5 px-2.5 py-2 rounded text-[11px] font-bold text-stone-100"
      >
        <MessageSquare className="w-3.5 h-3.5" />
        Chat
      </button>
    );
  }

  return (
    <div
      data-testid="world-chat"
      className="ink-panel fixed left-3 bottom-36 sm:bottom-32 z-30 w-[min(88vw,340px)] rounded-xl p-2.5 text-stone-100"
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
              className={`cursor-pointer px-2 py-1 rounded text-[10px] font-bold border transition-colors ${
                scope === tab.id
                  ? 'bg-red-700 border-red-400 text-white'
                  : 'bg-stone-900 border-stone-700 text-stone-300 hover:border-stone-500'
              }`}
            >
              {tab.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Fechar chat"
            className="cursor-pointer p-1 rounded text-stone-300 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div
        ref={listRef}
        data-testid="world-chat-messages"
        className="mt-2 h-36 overflow-y-auto rounded bg-stone-950/90 border border-stone-800 p-2 space-y-1"
      >
        {visible.length === 0 ? (
          <p className="text-[11px] text-stone-400">
            {canChat
              ? 'Nenhuma mensagem ainda. Diga oi para o mundo!'
              : 'Entre online para ler e enviar mensagens.'}
          </p>
        ) : (
          visible.map((m) => (
            <p key={m.id} className="text-[11px] leading-snug break-words">
              <span className="text-stone-500 font-tabular">{formatTime(m.createdAtMs)}</span>{' '}
              <span className={m.characterId === characterId ? 'font-bold text-amber-300' : 'font-bold text-cyan-300'}>
                {m.characterName}
              </span>
              <span className="text-stone-400">: </span>
              <span className="text-stone-100">{m.text}</span>
            </p>
          ))
        )}
      </div>

      {error && (
        <p role="alert" className="mt-1.5 text-[10px] font-bold text-red-300">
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
          className="min-w-0 flex-1 rounded bg-stone-950 border border-stone-700 px-2 py-1.5 text-[11px] text-white placeholder:text-stone-500 focus:border-amber-400 focus:outline-none disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={!canChat || sending || !draft.trim()}
          aria-label="Enviar mensagem"
          data-testid="world-chat-send"
          className="ink-cta cursor-pointer flex items-center gap-1 px-2.5 py-1.5 rounded text-[11px] font-extrabold text-white disabled:opacity-50"
        >
          <Send className="w-3.5 h-3.5" />
          Enviar
        </button>
      </form>
      <p className="mt-1 text-[9px] text-stone-500">
        Máx. {CHAT_MAX_TEXT_LENGTH} caracteres · espera de {CHAT_COOLDOWN_MS / 1000}s entre mensagens
      </p>
    </div>
  );
}
