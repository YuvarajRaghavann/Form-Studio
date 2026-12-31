# Form Studio

A deliberately small, chat-based creative studio for the GoStudio.ai Product Engineering Internship assessment. **Verified real fal image generation through the hosted application backend.** This release includes a separately labeled Realistic Vision (Stable Diffusion 1.5 family) CPU fallback that does not call fal. The supplied Notion assignment was reviewed. It requires a genuine end-to-end image or video result, a reviewer-accessible Git repository, README and one-page write-up. The latest submission instructions require the Git repository, a demonstration video link, and a reviewer-accessible live deployment with login information supplied separately. Image-only V1 is accepted.

**[Watch / download the actual 45-second live demo (MP4)](docs/demo/Form-Studio-Live-Demo.mp4)** · [One-page write-up](docs/product-writeup.pdf) · [Live studio](https://form-studio-full.onrender.com) (reviewer credentials supplied privately).

## V1 / V2

| V1: implemented (live text-to-image verified) | V2: deliberately deferred |
| --- | --- |
| Image-focused chat and real fal Agent SDK adapter | Video generation, only after cost and latency measurement |
| One-click generation; essential clarifications and provider-required review only | Durable server-side job store and accounts |
| Provider status polling with observed stages, image cards and artifact refinement | Richer plans, cost estimates and per-user quotas |
| Attach a PNG, JPEG or WebP; searchable local chats, rename/delete, image previews, composer preferences and themes | Upload lifecycle controls, durable asset library |
| Server-only credentials, opt-in live mode, bounded turn count, request deduplication | Production-grade cancellation, observability, security and accessibility audits |

The assignment’s first milestone is **one genuine prompt → fal Agent → returned image**. In a controlled test through the hosted application's authenticated job API, a single FLUX Schnell prompt completed on 2026-12-30 in 11.1 seconds (client submission to observed completed response), returning one verified 1024 × 1024 JPEG. No extra approval or clarification was requested. A separate 31 December live browser screencast returned a real 1024 × 1024 FLUX Schnell JPEG in **13.565 seconds** from Create click to visible image; one POST and zero extra answer POSTs. Preview, history and refinement selection worked; completed live editing remains unverified. These two individual observations have different timing boundaries and are not a benchmark. The separate local mode runs a real pretrained image generator on CPU; it is not a fal result and does not replace the assignment requirement. Fixture mode is static and never counts as real generated media.

## Actual local image generation (separate from fal)

The first base Stable Diffusion result proved real generation but included unintended props. To improve photographic quality, I tested the pretrained Realistic Vision v6.0 B1 checkpoint with a separate MSE VAE and explicit constraints. The resulting product shot shows a single blue mug on a plain backdrop. The actual browser workflow was verified: prompt, approval, observed running state, completed PNG, image preview, artifact selection, and a declined follow-up.

<img src="docs/evidence/realistic-vision-product-shot.png" alt="Actual locally generated blue ceramic mug on neutral backdrop, 512 by 512" width="320">

| Observed test | Steps / CPU threads | Inference time | Result |
| --- | --- | --- | --- |
| Base SD1.5 smoke test | 16 / 8 | 458 s | 512 × 512 PNG; unwanted props |
| Realistic Vision quality iteration | 24 / 8 | 946 s | 512 × 512 PNG; cleaner composition |

These are two individual CPU runs in the test environment, not controlled benchmark comparisons or fal results. No fal calls or API credits were used. See [realistic output record](docs/evidence/realistic-vision-results.json), [browser evidence](docs/evidence/realistic-vision-browser-evidence.png), [baseline output](docs/evidence/local-generation.png) and [verification](docs/verification.md).

## Quick start (zero spend)

Requirements: Node.js 22.22+ (Node 24 LTS recommended), npm, a normal network connection. The documented fal Agent SDK is alpha; the package is pinned to `@fal-ai/client@1.11.0-alpha.4`.

```bash
npm ci
cp .env.example .env
npm run typecheck
npm run verify:sdk
npm run lint
npm test
npm run dev
```

Visit http://127.0.0.1:3000. In PowerShell use `Copy-Item .env.example .env`. Preview mode displays the interface and example prompts but disables generation. The fal SDK is only loaded when fal live mode starts. The included lockfile pins the installed dependency graph.

### Explicit fixture mode (zero spend)

Set `TEST_FIXTURE=true` temporarily in `.env`, restart the server, and use the clearly labeled fixture. The provider returns scripted responses, not AI-generated images. The fixture uses a bundled static PNG visibly marked TEST FIXTURE; it is not generated media. The fixture never calls fal. Use **Test clarification**, **Test failure** or **Test answer recovery** under the composer to exercise those paths, or approve a normal prompt for a static sample. Fixture mode permits 20 new turns per server process by default. Remove `TEST_FIXTURE` before enabling live mode or deploying.

### Real local image generation (zero API charges, optional)

Use this fallback while fal credits are unavailable. It is an **independent provider**, not a replica of the fal service and not a cloud fal Agent run. Local mode uses the actual pretrained [Realistic Vision v6.0 B1 (SD1.5)](https://huggingface.co/SG161222/Realistic_Vision_V6.0_B1_noVAE) and [Stability AI ft-MSE VAE](https://huggingface.co/stabilityai/sd-vae-ft-mse-original) with the [stable-diffusion.cpp](https://github.com/leejet/stable-diffusion.cpp) CPU runtime. The local orchestration is deterministic and requests explicit approval; it is not an LLM agent. No API token is necessary. No custom model was trained.

Windows PowerShell or x64 Ubuntu Linux:

```bash
npm ci
npm run local:setup
npm run local
```

Open http://127.0.0.1:3000. The banner must read **Local · Realistic Vision**. Type a product-photo request, press Create, review, then Approve generation. An actual PNG is generated by the local model and shown in the thread. Refine an earlier image or attach a reference to request image-to-image; actual completion of the independent local edit is not yet verified. Generation may take several minutes per image on a consumer CPU; do not close the server while it runs. The setup downloads about 2.5 GB initially, pins the model revision and runtime release, and validates SHA-256. Allow at least 4 GB free disk space; performance on a specific laptop depends on available memory/CPU. The optional original baseline uses npm run local:setup -- --sd15 and npm run local -- --sd15. The app uses q8_0 weight quantization and memory mapping, one active job, and bounded image size/steps. No external service calls are made during local inference. The setup script supports x64 Windows and Ubuntu 24.04 Linux; other platforms require an appropriate official runtime manually.

In this mode, requests and uploads stay on the local machine. The startup script binds loopback and explicitly disables live/fixture modes even if .env previously enabled fal. Set LOCAL_SD_CLI, LOCAL_SD_MODEL and (for Realistic Vision) LOCAL_SD_VAE to already downloaded local files to skip the setup. Optional LOCAL_SD_THREADS (1–16, default 4) and LOCAL_SD_STEPS (4–40, default 24 for Realistic Vision) control runtime tradeoffs. Aspect options are approximate bounded sizes; actual output dimensions are read from the PNG. Add a separate `Avoid: ...` line to provide a negative prompt. Output PNGs are saved under .local-output/; temporary references are not public. This prototype has no production content moderation or public deployment safety review. Do not expose it to untrusted users. Model weights and runtime output directories are excluded; the included evidence is a selected generated product example.

### Read-only fal access check (no generation)

With your AGENT key saved privately in `.env`, run `node --env-file-if-exists=.env scripts/check-fal-access.mjs`. This calls only the documented `agent.models.listAgentModels()` metadata method. It does not create a response, upload a file, change preferences, check credit balance or generate media. A successful result confirms access to that method only. This probe has not been run against a real account by the development environment. Keep `LIVE_ENABLED=false` during the read-only probe. The local starter explicitly disables fixture and fal modes.

### Live test (requires your approval)

1. Confirm you have Agent SDK access and a fal key with the **AGENT** permission preset. Verify available generation controls and model access. If storage upload needs a different permission, review the official key scopes; do not broaden access unnecessarily.
2. Configure fal-side spending limits/alerts and allowed models if your account supports them. Verify current model prices and credit balance. Do not purchase credits just to complete the fixture tests.
3. Set `FAL_KEY` and a strong `STUDIO_PASSWORD` in the server's `.env`. Set `MAX_LIVE_TURNS=1` for the first test. Set `LIVE_ENABLED=true` only when you authorize a potentially billable test. Remove `TEST_FIXTURE`.
4. Start the app and authenticate as username `studio` with your chosen password. Submit one simple product-photo prompt. Create is the explicit authorization to request one image; ordinary live requests use the documented per-response reviewBeforeGenerating=false setting. Answer any essential agent question or required provider approval only if appropriate. If settings are rejected with 403, stop and investigate account access; do not silently bypass provider-required review.
5. Check that an actual fal response ID and an image artifact are returned; verify the image opens, latency, and provider usage. Record evidence without keys. For subsequent tests, use Create to authorize the requested image/edit and answer any provider-required approval.
6. Stop live mode when done. Never share a live public endpoint without an access gate.

## Environment variables

| Variable | Purpose | Default |
| --- | --- | --- |
| `FAL_KEY` | Server-only Agent-enabled credential | empty |
| `LIVE_ENABLED` | Explicit server-side opt-in to potential charges | `false` |
| `STUDIO_PASSWORD` | Optional for public provider-free preview; required (at least 16 characters) for live mode and remotely bound local/fixture modes | empty (public preview or non-live loopback modes) |
| `MAX_LIVE_TURNS` | Maximum new task submissions per server process, 1–20 | `3` |
| `HOST` | Bind interface | `127.0.0.1` |
| `PORT` | HTTP port | `3000` |
| `TEST_FIXTURE` | Scripted provider for testing only; mutually exclusive with live/local | unset |
| `MAX_FIXTURE_TURNS` | Fixture-only new task limit, 1–20 | `20` |
| `LOCAL_ENABLED` | Independent CPU inference, mutually exclusive with fal/fixture | `false` |
| `LOCAL_SD_CLI` / `LOCAL_SD_MODEL` | Explicit executable and checkpoint paths for local mode | set by npm run local |
| `LOCAL_SD_PROFILE` | Checkpoint profile; realistic or sd15 | realistic (starter) |
| `LOCAL_SD_VAE` | VAE file for Realistic Vision | set by npm run local |
| `LOCAL_SD_THREADS` / `LOCAL_SD_STEPS` | CPU threads / sampling steps | 4 / 24 (realistic) |
| `LOCAL_SD_TIMEOUT_MINUTES` | Local generation time budget (5–60 minutes) | 40 |
| `MAX_LOCAL_TURNS` / `LOCAL_OUTPUT_DIR` | Local turn cap / image folder | 10 / .local-output |

The server enforces its configured process turn count; Studio shows a limit message when exhausted. A saved approval or clarification answer is tied to its original idempotency key; conflicting keys cannot trigger another answer. The turn cap is **not a monetary cap**. One agent task can submit multiple model calls, including via clarification/approval. Prompt instructions and model preferences are not enforcement. Use provider account model/spend controls and a dedicated limited-budget account. The live request asks for only one image and only the workspace-approved model endpoints; this prompt is guidance, not a hard allowlist. Required provider approvals are preserved as a single inline action, and are never automatically answered. Uploaded images go to fal storage and may be accessible by URL; avoid sensitive material.

## Architecture

```text
Browser (TypeScript + HTML + CSS)
  ├─ multiple chats saved to localStorage, separate by mode
  ├─ one prompt / image reference; request UUID
  └─ POST /api/jobs, GET /api/jobs/:key, POST /api/jobs/:key/answer
               │
Node HTTP server (single user, single process)
  ├─ access gate, request validation, image format/size checks
  ├─ single active turn, in-memory idempotency map, turn cap
  └─ Provider interface
          ├─ Preview: disabled
          ├─ Fixture: scripted test data, no charges
          ├─ Local: stable-diffusion.cpp CPU → actual PNG
          └─ Live: createFalClient().agent
                 ├─ responses.create() + retrieve()
                 ├─ responses.answer()
                 └─ storage.upload() for image references
```

Why this architecture? The agent itself handles reasoning, model routing and conversation state. We do not need another LLM provider, RAG, vector storage, React dependencies or a microservice. The browser polls a known response instead of generating on every refresh. A single Node service has no serverless invocation deadline for the overall conversation. It is suitable for a private, time-boxed demo, not public multi-tenancy.

The adapter follows the official SDK's request/response types. The internal structural interface is typechecked independently; `npm run verify:sdk` is the separate mandatory type-only compile against the actual installed SDK. The user passed SDK compatibility, lint and 16 unit tests on workspace 0.2 after a tuple-type fix. Rerun the checks for the current 0.2.2 release. The independent local runner is separate from the SDK and clearly labeled. The test fixture remains isolated.

### File map

| Path | Responsibility |
| --- | --- |
| `src/core.ts` | Shared contracts, validation, SDK request builder, safe snapshot projection |
| `src/provider.ts` | Only live SDK boundary; lazy imports the actual package |
| `src/server.ts` | HTTP, auth, limits, provider orchestration and idempotency |
| `src/app.ts` | Composer, chat state, status polling, approvals, image cards |
| `src/history.ts` | Local history schema, migration, titles, server-session boundary |
| `src/workspace.ts` | Search, media counts, composer prompt preferences and lifecycle presentation |
| `src/fixture.ts` | Test-only provider and labeled static sample |
| `src/local-provider.ts` | Independent local CPU inference, approval, status, output validation |
| `scripts/setup-local.mjs` / `scripts/start-local.mjs` | Pinned verified downloads and no-charge local launch |
| `public/` | Responsive HTML and CSS |
| `scripts/check-sdk.ts` | Type-only compatibility test against installed package; never execute |
| `tests/` | Unit, HTTP integration and browser checks |
| `docs/` | Acceptance checklist, product draft, demo and interview notes |

### Model decision (documentation review, not benchmark)

| Candidate | Quality / latency expectation | Documented reference price | Decision |
| --- | --- | --- | --- |
| FLUX.1 Schnell `fal-ai/flux/schnell` | Fast draft generation, good for simple concepts; fine text and detailed fidelity need testing | $0.003/MP | Preferred text-to-image model for the first low-cost test |
| Nano Banana 2.1 Edit `google/nano-banana-2.1/edit` | Natural-language image edits; identity/fidelity need testing | Verify with provider | Allowed candidate for image editing |
| Video generation | More complex motion and longer waits expected | Not applicable to this candidate key | Deferred to V2 |

The agent is given a **preference**, not a guarantee of the actual endpoint. Account-level model allowlists are stronger. Record the actual model, output quality, latency, failed attempts and provider cost in `docs/verification.md` when you have authorization. Two hosted FLUX Schnell tests returned valid 1024 × 1024 JPEGs: 11.1 seconds via API and 13.565 seconds from browser click to visible image. Broader reliability, latency distribution and actual billed amount remain unmeasured.

Official references (reviewed 2026-12-28):
- [Agent SDK](https://fal.ai/docs/documentation/agent/sdk)
- [Responses and recovery](https://fal.ai/docs/documentation/agent/sdk/responses)
- [Questions and approvals](https://fal.ai/docs/documentation/agent/sdk/inputs)
- [Media and costs](https://fal.ai/docs/documentation/agent/sdk/media)
- [Generation settings](https://fal.ai/docs/documentation/agent/sdk/settings)
- [Agent pricing](https://fal.ai/docs/documentation/agent/access-and-pricing)
- [fal CDN](https://fal.ai/docs/documentation/model-apis/fal-cdn)
- [FLUX Schnell](https://fal.ai/models/fal-ai/flux/schnell), [Nano Banana 2.1 edit](https://fal.ai/models/google/nano-banana-2.1/edit)

## Testing

```bash
npm run typecheck
npm run verify:sdk
npm run lint
npm test
python tests/http_check.py
# Optional browser checks (Python, Playwright and Chromium required):
python -m pip install playwright
# Set CHROMIUM_PATH to your installed Chrome/Chromium executable, or run python -m playwright install chromium first
python tests/browser_check.py
```

Current checks: install and lockfile, strict typecheck, actual SDK type verification, ESLint, build, 22 unit tests, HTTP and browser fixture scenarios, reviewer login, and eight mocked-live desktop/mobile browser scenarios passed on Linux. Mocked-live checks do not establish real generation. Local real-model evidence is tracked separately below and in `docs/verification.md`. A live fal Agent API run through the hosted backend returned one valid 1024 × 1024 JPEG in 11.1 seconds with no pending inputs. The December 31 live browser test also verified actual image rendering and preview; edit completion remains unverified.

## Deployment

A single Node web service (e.g. Render) or the included Dockerfile can serve Form Studio over HTTPS. Configure build `npm install && npm run verify:sdk && npm run build`, start `npm start`, set `HOST=0.0.0.0`, and let the platform supply `PORT`.

- **Public, no-credit preview:** leave `LIVE_ENABLED=false`, `LOCAL_ENABLED=false`, and `TEST_FIXTURE=false`; omit or clear `STUDIO_PASSWORD`. The interface is accessible without a login, but there is no provider, job execution or image upload; generation is disabled. Setting a preview password remains optional (at least 16 characters when remotely bound).
- **Protected generation/demo modes:** live mode always requires a strong password of at least 16 characters; remotely bound fixture and local modes require one too. Never share an ungated live endpoint. Enable live only for an approved, controlled session with fal spending controls. Never deploy the local model to untrusted public users.

Store secrets in platform environment variables, never in the repo or frontend. Protected deployments open a branded sign-in form: login ID `studio`, password supplied privately by the owner. Browser sessions expire after two hours, use HttpOnly/SameSite=Strict cookies (Secure on remote HTTPS), and are invalidated on sign-out or server restart. HTTP Basic remains available for API tests. Failed login attempts are limited per process; the cookie and Origin checks protect browser mutations. Use HTTPS for all remote access. Configure one instance; in-memory session and job state is not shared across replicas. Hosting cost and availability must be checked before provisioning.

## Known limitations

- The live SDK is alpha; package installation and static SDK compatibility passed on the user’s earlier local version; completed live text-to-image media is verified; live image storage upload and edit completion remain unverified.
- A prompt preference is not a hard spend or modality limit. Live mode is off by default and is unsuitable for unrestricted public traffic.
- Browser history is device-local, separated by preview/fixture/fal live/local mode, and supports multiple conversations. Earlier single-chat data is migrated as read-only. Jobs and idempotency are process-local; after a server restart, saved chats are readable but cannot be continued. Check unresolved live jobs in fal’s dashboard before starting a fresh chat. Local deletion does not delete fal data. Unknown submission status deliberately blocks new jobs; this avoids blind paid retries but requires manual recovery. No automatic resubmission, cancellation or durable cross-restart resume in V1.
- File size, MIME and signature checks are not full image decoding or malware detection. Remote URLs can expire. Model output is plain text; no unsafe Markdown/HTML rendering. The app accepts one reference at a time.
- Style and aspect controls append natural-language preferences, not guaranteed model parameters. The live image link opens the provider image for browser saving; it does not proxy or guarantee a direct download. Image preview URLs may expire. Browser tab drafts and original attachment bytes are not persisted.
- Two hosted fal text-to-image runs produced genuine images; 11.1 seconds to API completion and 13.565 seconds to a browser-visible result. This is not a statistical reliability or latency benchmark. Actual billed amount and available credit balance are unverified. The local evidence is not a fal benchmark; fixture results cannot establish real-media claims.
