import type { Provider, Snapshot, AgentRequest, Answer } from './core.js';
// Structural boundary follows the official alpha SDK reference. Dynamic import keeps
// preview and fixture tests runnable offline. Verify installed SDK before submission.
type Client = {
    agent: {
        responses: {
            create(r: AgentRequest, o: {
                idempotencyKey: string;
                timeoutMs: number;
            }): Promise<Snapshot>;
            retrieve(id: string, o: {
                timeoutMs: number;
            }): Promise<Snapshot>;
            answer(id: string, r: {
                input_request_id: string;
                answer: Answer;
            }, o: {
                idempotencyKey: string;
                timeoutMs: number;
            }): Promise<Snapshot>;
        };
    };
    storage: {
        upload(blob: Blob): Promise<string>;
    };
};
export async function liveProvider(): Promise<Provider> {
    const packageName = '@fal-ai/client';
    const sdk = await import(packageName) as {
        createFalClient: () => Client;
    };
    const client = sdk.createFalClient();
    const responses = client.agent.responses;
    return { create: (r, key) => responses.create(r, { idempotencyKey: key, timeoutMs: 30000 }), retrieve: id => responses.retrieve(id, { timeoutMs: 15000 }), answer: (id, input_request_id, answer, key) => responses.answer(id, { input_request_id, answer }, { idempotencyKey: key, timeoutMs: 30000 }), upload: blob => client.storage.upload(blob) };
}
