import type { RegionId } from './types';

/**
 * Pure world-chat logic shared by the Firebase layer, the HUD chat panel
 * and unit tests. Messages are plain text only: React escapes them when
 * rendering, and sanitization strips markup/control characters before a
 * message ever reaches Firestore (the security rules enforce the same
 * limits server-side).
 */

export type WorldChatScope = 'global' | 'region';

export interface WorldChatMessage {
  id: string;
  uid: string;
  characterId: string;
  characterName: string;
  scope: WorldChatScope;
  region: RegionId;
  text: string;
  createdAtMs: number;
}

export const CHAT_MAX_TEXT_LENGTH = 240;
export const CHAT_MAX_NAME_LENGTH = 24;
export const CHAT_HISTORY_LIMIT = 50;
/** Minimum gap between two messages from the same client (anti-spam). */
export const CHAT_COOLDOWN_MS = 1_500;

/**
 * Normalizes raw input into a safe plain-text chat line: markup brackets and
 * control characters are removed, whitespace is collapsed and the result is
 * truncated to the maximum length the Firestore rules accept.
 */
export function sanitizeChatText(raw: string): string {
  return raw
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, CHAT_MAX_TEXT_LENGTH);
}

export type ChatValidation =
  | { ok: true; text: string }
  | { ok: false; error: string };

export function validateChatMessage(raw: string): ChatValidation {
  const text = sanitizeChatText(raw);
  if (!text) return { ok: false, error: 'Escreva uma mensagem antes de enviar.' };
  if (text.length > CHAT_MAX_TEXT_LENGTH) {
    return { ok: false, error: `Mensagem muito longa (máximo ${CHAT_MAX_TEXT_LENGTH} caracteres).` };
  }
  return { ok: true, text };
}

/** Whether enough time has passed since the last sent message. */
export function canSendChat(lastSentAtMs: number, nowMs: number): boolean {
  return nowMs - lastSentAtMs >= CHAT_COOLDOWN_MS;
}

/**
 * Picks the messages visible in a chat tab, oldest first, capped at the
 * history limit. The region tab shows only messages sent in that region;
 * the global tab shows global messages from every region.
 */
export function filterChatMessages(
  messages: WorldChatMessage[],
  scope: WorldChatScope,
  region: RegionId,
  limit: number = CHAT_HISTORY_LIMIT,
): WorldChatMessage[] {
  return messages
    .filter((m) => (scope === 'global' ? m.scope === 'global' : m.scope === 'region' && m.region === region))
    .sort((a, b) => a.createdAtMs - b.createdAtMs)
    .slice(-limit);
}
