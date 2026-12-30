import type { Snapshot } from './core.js';
import type { Chat, Turn } from './history.js';
export const PROMPT_LIMIT = 2000;
export function composePrompt(text: string, ratio: string, style: string): string {
    const extras = [ratio ? `Aspect ratio preference: ${ratio}.` : '', style ? `Visual style preference: ${style}.` : ''].filter(Boolean);
    return [text.trim(), ...extras].filter(Boolean).join('\n');
}
export function matchingChats(chats: Chat[], query: string): Chat[] {
    const q = query.trim().toLocaleLowerCase();
    return chats.filter(c => !q || c.title.toLocaleLowerCase().includes(q) || c.turns.some(t => t.prompt.toLocaleLowerCase().includes(q))).sort((a,b) => b.updated - a.updated);
}
export function mediaCount(chat: Chat): number {
    return chat.turns.reduce((n,t) => n + (t.snapshot?.artifacts.reduce((a,r) => a + (r.files?.length ?? 0), 0) ?? 0), 0);
}
export type Stage = 'submit' | 'queued' | 'working' | 'clarify' | 'review' | 'completed' | 'failed' | 'unknown' | 'recover';
export function stageFor(t: Pick<Turn,'state'|'snapshot'>): Stage {
    const s: Snapshot | undefined = t.snapshot;
    if (t.state === 'unknown') return 'unknown';
    if (!s) return 'submit';
    if (s.status === 'completed') return 'completed';
    if (['failed','incomplete','cancelled'].includes(s.status)) return 'failed';
    if (s.fal.pending_submission) return 'recover';
    if (s.pending_inputs.some(p => p.kind === 'approval')) return 'review';
    if (s.pending_inputs.some(p => p.kind === 'clarification') || s.fal.phase === 'waiting_for_input') return 'clarify';
    if (s.fal.phase === 'queued') return 'queued';
    return 'working';
}
export const stageLabels: Record<Stage,string> = {submit:'Sending your request',queued:'Waiting in the provider queue',working:'Agent is working',clarify:'Your direction is needed',review:'Review the proposed generation',completed:'Response complete',failed:'Task did not complete',unknown:'Submission not confirmed',recover:'Saved answer needs recovery'};
