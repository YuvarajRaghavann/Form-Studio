import type { Snapshot, Answer } from './core.js';
export type Turn = {
    key: string;
    prompt: string;
    attachment?: string;
    startedAt?: number;
    completedAt?: number;
    state: 'submitting' | 'accepted' | 'unknown';
    snapshot?: Snapshot;
    answerAttempt?: { key: string; requestId: string; answer: Answer };
};
export type Chat = { id: string; title: string; session: string; turns: Turn[]; updated: number };
export type History = { selected: string; chats: Chat[] };
export function makeChat(id: string, session: string, now: number): Chat {
    return { id, session, title: 'New conversation', turns: [], updated: now };
}
export function titleFor(prompt: string): string {
    const text = prompt.trim().replace(/\s+/g, ' ');
    return text.length > 48 ? text.slice(0, 47) + '…' : text || 'New conversation';
}
export function parseHistory(raw: string | null, legacy: string | null, id: string, session: string, now: number): History {
    try {
        const value: unknown = JSON.parse(raw ?? 'null');
        if (value && typeof value === 'object' && 'chats' in value && Array.isArray(value.chats)) {
            const chats = (value.chats as Chat[]).filter(c => c && typeof c.id === 'string' && typeof c.title === 'string' && typeof c.session === 'string' && typeof c.updated === 'number' && Array.isArray(c.turns));
            const selected = 'selected' in value && chats.some(c => c.id === value.selected) ? String(value.selected) : chats[0]?.id;
            if (selected) return { selected, chats };
        }
    } catch { /* Invalid local data; try legacy history. */ }
    const chat = makeChat(id, session, now);
    try {
        const turns: unknown = JSON.parse(legacy ?? 'null');
        if (Array.isArray(turns) && turns.length && typeof turns[0]?.prompt === 'string') {
            chat.turns = turns as Turn[];
            chat.title = titleFor(chat.turns[0]!.prompt);
            // A legacy history has no trusted server session identifier. Read-only.
            chat.session = 'legacy';
        }
    } catch { /* No usable legacy history. */ }
    return { selected: chat.id, chats: [chat] };
}
export function isArchived(chat: Chat, session: string): boolean {
    return chat.turns.length > 0 && chat.session !== session;
}
