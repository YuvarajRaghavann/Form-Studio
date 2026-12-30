export type Question = {
    id: string;
    text: string;
    multiple: boolean;
    allow_text: boolean;
    options: {
        id: string;
        label: string;
        description?: string;
    }[];
};
export type Pending = {
    id: string;
    prompt: string;
    status: string;
} & ({
    kind: 'clarification';
    questions: Question[];
} | {
    kind: 'approval';
    accepted_answers: ('approve' | 'reject')[];
});
export type Artifact = {
    id: string;
    media_type?: string;
    files?: {
        role: string;
        url: string;
        mime_type: string;
    }[];
};
export type Snapshot = {
    id: string;
    status: string;
    output_text: string;
    artifacts: Artifact[];
    pending_inputs: Pending[];
    fal: {
        conversation_id: string;
        phase: string;
        sequence_number: number;
        pending_submission?: unknown;
    };
};
export type Answer = {
    kind: 'approval';
    decision: 'approve' | 'reject';
} | {
    kind: 'answers';
    answers: {
        question_id: string;
        selected_option_ids: string[];
        text?: string;
    }[];
};
export type RequestInput = {
    key: string;
    prompt: string;
    conversation?: string;
    artifact?: string;
    image?: string;
    consent: boolean;
};
export type Part = {
    type: 'input_text';
    text: string;
} | {
    type: 'input_image';
    image_url: string;
} | {
    type: 'fal.input_artifact';
    artifact_id: string;
};
export type AgentRequest = {
    input: string | [{
        role: 'user';
        content: Part[];
    }];
    conversation?: string;
    fal: {
        on_ambiguity?: 'ask';
        generation_settings_overrides: {
            reviewBeforeGenerating: boolean;
            preferredModels: {
                'text-to-image': string;
            };
        };
    };
};
export interface Provider {
    create(input: AgentRequest, key: string): Promise<Snapshot>;
    retrieve(id: string): Promise<Snapshot>;
    answer(id: string, requestId: string, answer: Answer, key: string): Promise<Snapshot>;
    upload(blob: Blob): Promise<string>;
}
export class InputError extends Error {
}
export const terminal = (s: Snapshot) => ['completed', 'failed', 'incomplete', 'cancelled'].includes(s.status);
export const validKey = (key: unknown): key is string => typeof key === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(key);
export function parseRequest(raw: unknown): RequestInput {
    if (!raw || typeof raw !== 'object')
        throw new InputError('Invalid request.');
    const r = raw as Record<string, unknown>;
    if (!validKey(r.key) || typeof r.prompt !== 'string' || !r.prompt.trim() || r.prompt.trim().length > 2000)
        throw new InputError('Enter a prompt of 1–2,000 characters.');
    if (r.consent !== true)
        throw new InputError('Explicit generation consent is required.');
    for (const k of ['conversation', 'artifact'] as const)
        if (r[k] !== undefined && (typeof r[k] !== 'string' || !(r[k] as string).length || (r[k] as string).length > 200))
            throw new InputError('Invalid reference.');
    if (r.image !== undefined && typeof r.image !== 'string')
        throw new InputError('Invalid attachment.');
    if (r.image && r.artifact)
        throw new InputError('Use one image reference at a time.');
    return { key: r.key, prompt: r.prompt.trim(), consent: true, conversation: r.conversation as string | undefined, artifact: r.artifact as string | undefined, image: r.image as string | undefined };
}
export function buildRequest(r: RequestInput, url?: string, live = false): AgentRequest {
    const guidance = live
        ? 'Image-only creative studio. Create or edit exactly one image per request. For text-to-image use only fal-ai/flux/schnell (default), fal-ai/flux/dev, google/nano-banana-2.1, or openai/gpt-image-2. For image editing use only google/nano-banana-2.1/edit (default) or openai/gpt-image-2/edit. Do not generate video, audio, 3D, extra variations, or additional model runs. Respect the chosen aspect and style; infer sensible creative defaults and proceed on clear prompts. Ask a short clarification only if an essential detail is missing and cannot reasonably be inferred. Keep responses concise and creative. Do not routinely quote credits, dollar amounts, metering, or technical warnings; mention costs if asked or if a provider-required approval needs them.'
        : 'Image-only studio: create or edit at most one image per turn. Prefer economical image models; do not generate video, audio, or 3D. Ask only essential clarifying questions.';
    const text = `${guidance} User request: ${r.prompt}`;
    const content: Part[] = [{ type: 'input_text', text }];
    if (url)
        content.push({ type: 'input_image', image_url: url });
    if (r.artifact)
        content.push({ type: 'fal.input_artifact', artifact_id: r.artifact });
    return { input: content.length === 1 ? text : [{ role: 'user', content }], ...(r.conversation ? { conversation: r.conversation } : {}), fal: { ...(!live ? { on_ambiguity: 'ask' as const } : {}), generation_settings_overrides: { reviewBeforeGenerating: !live, preferredModels: { 'text-to-image': 'fal-ai/flux/schnell' } } } };
}
export function imageBlob(value: string): Blob {
    const m = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
    if (!m || !m[1] || !m[2])
        throw new InputError('Attach a PNG, JPEG or WebP image.');
    const bytes = Buffer.from(m[2], 'base64');
    if (!bytes.length || bytes.length > 4 * 1024 * 1024)
        throw new InputError('Image must be 4 MB or smaller.');
    const valid = m[1] === 'image/png' ? bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) : m[1] === 'image/jpeg' ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 : bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
    if (!valid)
        throw new InputError('Attachment does not match its image format.');
    return new Blob([new Uint8Array(bytes)], { type: m[1] });
}
export function validateAnswer(p: Pending, value: unknown): Answer {
    if (!value || typeof value !== 'object')
        throw new InputError('Answer required.');
    const a = value as Record<string, unknown>;
    if (p.kind === 'approval' && a.kind === 'approval' && (a.decision === 'approve' || a.decision === 'reject') && p.accepted_answers.includes(a.decision))
        return { kind: 'approval', decision: a.decision };
    if (p.kind === 'clarification' && a.kind === 'answers' && Array.isArray(a.answers) && a.answers.length === p.questions.length) {
        const answers = p.questions.map(q => {
            const matches = a.answers as unknown[];
            const found = matches.filter(x => x && typeof x === 'object' && (x as Record<string, unknown>).question_id === q.id);
            if (found.length !== 1)
                throw new InputError('Answer each question once.');
            const v = found[0] as Record<string, unknown>;
            const ids = v.selected_option_ids;
            const text = typeof v.text === 'string' ? v.text.trim() : '';
            if (!Array.isArray(ids) || ids.length > (q.multiple ? 20 : 1) || new Set(ids).size !== ids.length || !ids.every(id => q.options.some(o => o.id === id)) || text.length > 2000 || (text && !q.allow_text) || (!ids.length && !text))
                throw new InputError('Choose a valid answer.');
            return { question_id: q.id, selected_option_ids: ids as string[], ...(text ? { text } : {}) };
        });
        return { kind: 'answers', answers };
    }
    throw new InputError('Invalid answer or decision.');
}
export function publicSnapshot(s: Snapshot, allowLocal = false): Snapshot {
    return { id: s.id, status: s.status, output_text: s.output_text ?? '', artifacts: s.artifacts.map(a => ({ id: a.id, media_type: a.media_type, files: (a.files ?? []).filter(f => f.mime_type.startsWith('image/') && (/^https:\/\//i.test(f.url) || (allowLocal && /^\/api\/local-media\/[a-f0-9-]{36}\.png$/i.test(f.url)))) })), pending_inputs: s.pending_inputs, fal: { conversation_id: s.fal.conversation_id, phase: s.fal.phase, sequence_number: s.fal.sequence_number, ...(s.fal.pending_submission ? { pending_submission: true } : {}) } };
}
