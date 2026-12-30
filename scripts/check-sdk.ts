// Compile against the actual npm package on a network-enabled machine.
// This is a type-only compatibility check and must never be executed.
import { createFalClient } from '@fal-ai/client';
import type { AgentRequest, Answer, Snapshot } from '../src/core.js';
export async function contract(request: AgentRequest, id: string, answer: Answer, blob: Blob): Promise<Snapshot[]> {
    const client = createFalClient();
    const options = { timeoutMs: 30000, idempotencyKey: 'example-key' };
    const created: Snapshot = await client.agent.responses.create(request, options);
    const current: Snapshot = await client.agent.responses.retrieve(id, { timeoutMs: 15000 });
    const answered: Snapshot = await client.agent.responses.answer(id, { input_request_id: 'example-input', answer }, options);
    void await client.agent.models.listAgentModels();
    const url: string = await client.storage.upload(blob);
    void url;
    return [created, current, answered];
}
