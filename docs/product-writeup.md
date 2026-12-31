# Form Studio | Product engineering write-up
**Yuvaraj R · GoStudio.ai Product Engineering Internship · 31 December 2026**

**V1 / V2 at a glance.** V1: genuine image creation, conversation, media and reviewer access. V2: durable jobs, verified edits, multi-user authentication, richer model/usage controls and additional media.

**Product.** A conversational, image-first workspace for creators who know what they want to make but do not want to manage model endpoints or lose context between revisions. Enter a prompt, create, watch the generation progress and inspect the result in the same conversation.

**V1.** Responsive TypeScript chat interface; genuine fal Agent SDK integration; one-click text-to-image for clear requests; essential clarifications and provider-required review only; status, real image cards, preview and refine controls; PNG/JPEG/WebP reference attachment; local searchable conversation history and recovery of known jobs. Reviewer access is password-protected and credentials are server-side.

**Architecture.** Browser (TypeScript, HTML, CSS) → single Node HTTP service → official pinned `@fal-ai/client` Agent SDK → fal image model → returned media URL. The agent handles conversational context and model selection; the app polls an existing response rather than submitting it again. The Render service validates inputs, deduplicates request IDs, restricts concurrent tasks and bounds submissions. FLUX Schnell is the default; the agent is instructed to use only the six candidate-approved image/edit endpoints. Provider policies remain authoritative. No additional LLM or GPU hosting is required.

**Verified.** On 30 December, a real authenticated hosted job produced a 1024 × 1024 JPEG of a cobalt-blue ceramic mug in 11.11 seconds from submission to observed completion, using FLUX Schnell as reported by the agent. One image was returned, with no extra questions or approvals. This is one observed run rather than a benchmark. Strict TypeScript, pinned SDK type verification, lint, build, 22 unit tests, HTTP/fixture browser checks and eight desktop/mobile mocked-live UX scenarios passed. The live run is separate from the fixture tests. Actual provider charge and credit balance were not accessible.

**Trade-offs and V2.** A simple private, image-first V1 was chosen over broad media coverage. Durable job storage, stronger per-user usage controls and real image-edit verification come first, followed by measured quality/latency/cost comparisons, reusable creative recipes, additional media when model access permits, and multi-user authentication. Free hosting can cold-start; jobs and sessions are process-local, and browser history is device-local. Live image editing and wider reliability are not yet independently proven.

**Links:** [GitHub source](https://github.com/YuvarajRaghavann/Form-Studio) · [Live studio](https://form-studio-full.onrender.com) (reviewer credentials supplied separately).
