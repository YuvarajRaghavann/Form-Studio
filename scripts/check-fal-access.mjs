// Read-only authentication/capability probe. No generation, uploads or setting changes.
import { createFalClient } from '@fal-ai/client';
if (!process.env.FAL_KEY?.trim()) {
    console.error('FAL_KEY is missing. Set it privately in .env.');
    process.exitCode = 1;
} else {
    try {
        const agent = createFalClient().agent;
        const models = await agent.models.listAgentModels();
        console.log('fal Agent model-list request succeeded.');
        if (Array.isArray(models)) console.log(`Available reasoning model entries: ${models.length}`);
        console.log('No generation was requested. This does not verify credits, generation permissions, or media output.');
    } catch (error) {
        // Avoid printing SDK request objects, headers or credentials.
        console.error('fal Agent read-only request failed:', error instanceof Error ? error.name : 'Unknown error');
        console.error('Check AGENT key permissions, account access and network connectivity.');
        process.exitCode = 1;
    }
}
