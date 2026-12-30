# Form Studio

A deliberately small, chat-based creative studio for the GoStudio.ai Product Engineering Internship assessment. **fal SDK integration implemented; actual fal generation remains unverified.** This release includes a separately labeled Realistic Vision (Stable Diffusion 1.5 family) CPU fallback that does not call fal. The supplied Notion assignment was reviewed. It requires a genuine end-to-end image or video result, a reviewer-accessible Git repository, README and one-page write-up. Demo video and live link are optional.

## V1 / V2

| V1: implemented (fal live generation pending) | V2: deliberately deferred |
| --- | --- |
| Image-focused chat and real fal Agent SDK adapter | Video generation, only after cost and latency measurement |
| Agent questions and generation approvals; separate local model with explicit approval | Durable server-side job store and accounts |
| Provider status polling with observed stages, image cards and artifact refinement | Richer plans, cost estimates and per-user quotas |
| Attach a PNG, JPEG or WebP; searchable local chats, rename/delete, image previews, composer preferences and themes | Upload lifecycle controls, durable asset library |
| Server-only credentials, opt-in live mode, bounded turn count, request deduplication | Production-grade cancellation, observability, security and accessibility audits |

The assignment’s first milestone is **one genuine prompt → fal Agent → returned image**. No paid fal generation was executed here; the SDK connection is implemented and typechecked, but real fal media is unverified. The separate local mode runs a real pretrained image generator on CPU; it is not a fal result and does not replace the assignment requirement. Fixture mode is static and never counts as real generated media.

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
4. Start the app and authenticate as username `studio` with your chosen password. Submit one simple product-photo prompt. Review any agent questions and approval before allowing generation. If generation settings are rejected with 403, stop and investigate account access; do not remove review-before-generation to bypass the failure.
5. Check that an actual fal response ID and an image artifact are returned; verify the image opens, latency, and provider usage. Record evidence without keys. For subsequent tests, explicitly approve the edit/attachment and budget.
6. Stop live mode when done. Never share a live public endpoint without an access gate.

## Environment variables

| Variable | Purpose | Default |
| --- | --- | --- |
| `FAL_KEY` | Server-only Agent-enabled credential | empty |
| `LIVE_ENABLED` | Explicit server-side opt-in to potential charges | `false` |
| `STUDIO_PASSWORD` | Optional for public provider-free preview; required (at least 16 characters) for Basic-auth live mode and remotely bound local/fixture modes. See Firebase alternative below. | empty (public preview or non-live loopback modes) |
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

The remaining process turn count is shown in the composer. A saved approval or clarification answer is tied to its original idempotency key; conflicting keys cannot trigger another answer. The turn cap is **not a monetary cap**. One agent task can submit multiple model calls, including via clarification/approval. Prompt instructions and model preferences are not enforcement. Use provider account model/spend controls, per-action human review, and a dedicated limited-budget account. Uploaded images go to fal storage and may be accessible by URL; avoid sensitive material.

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
| FLUX.2 Klein 9B Edit `fal-ai/flux-2/klein/9b/edit` | Natural-language image edits, identity/fidelity need testing | $0.022 example, 1 MP input + 1 MP output | Candidate for editing; agent can choose an available edit model |
| Kling v3 Standard I2V | More complex motion and longer waits expected | $0.084/s without audio; $0.42 for 5s | V2 only |

The agent is given a **preference**, not a guarantee of the actual endpoint. Account-level model allowlists are stronger. Record the actual model, output quality, latency, failed attempts and provider cost in `docs/verification.md` when you have authorization. Reliability is unknown until live checks; no benchmark numbers have been fabricated.

Official references (reviewed 2026-12-28):
- [Agent SDK](https://fal.ai/docs/documentation/agent/sdk)
- [Responses and recovery](https://fal.ai/docs/documentation/agent/sdk/responses)
- [Questions and approvals](https://fal.ai/docs/documentation/agent/sdk/inputs)
- [Media and costs](https://fal.ai/docs/documentation/agent/sdk/media)
- [Generation settings](https://fal.ai/docs/documentation/agent/sdk/settings)
- [Agent pricing](https://fal.ai/docs/documentation/agent/access-and-pricing)
- [fal CDN](https://fal.ai/docs/documentation/model-apis/fal-cdn)
- [FLUX Schnell](https://fal.ai/models/fal-ai/flux/schnell), [Klein edit](https://fal.ai/models/fal-ai/flux-2/klein/9b/edit), [Kling v3](https://fal.ai/models/fal-ai/kling-video/v3/standard/image-to-video/api)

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

Current 0.2.2 checks: install and lockfile, strict typecheck, actual SDK type verification, ESLint, build, 21 unit tests, 12 HTTP fixture scenario groups and 10 browser fixture scenario groups passed on Linux. Local real-model evidence is tracked separately below and in `docs/verification.md`. Live fal tests: **0**.

## Deployment

A single Node web service (e.g. Render) or the included Dockerfile can serve Form Studio over HTTPS. Configure build `npm install && npm run verify:sdk && npm run build`, start `npm start`, set `HOST=0.0.0.0`, and let the platform supply `PORT`.

- **Public, no-credit preview:** leave `LIVE_ENABLED=false`, `LOCAL_ENABLED=false`, and `TEST_FIXTURE=false`; omit or clear `STUDIO_PASSWORD`. The interface is accessible without a login, but there is no provider, job execution or image upload; generation is disabled. Setting a preview password remains optional (at least 16 characters when remotely bound).
- **Protected generation/demo modes:** if Firebase sign-in is disabled, live mode always requires a strong password of at least 16 characters; remotely bound fixture and local modes require one too. Never share an ungated live endpoint. Enable live only for an approved, controlled session with fal spending controls. Never deploy the local model to untrusted public users.

Store secrets in platform environment variables, never in the repo or frontend. Use HTTPS for HTTP Basic auth. Configure one instance; in-memory state is not shared across replicas. Hosting cost and availability must be checked before provisioning.

## Known limitations

- The live SDK is alpha; package installation and static SDK compatibility passed on the user’s earlier local version; live API access, actual generated media and image storage permissions are not verified.
- A prompt preference is not a hard spend or modality limit. Live mode is off by default and is unsuitable for unrestricted public traffic.
- Browser history is device-local, separated by preview/fixture/fal live/local mode, and supports multiple conversations. Earlier single-chat data is migrated as read-only. Jobs and idempotency are process-local; after a server restart, saved chats are readable but cannot be continued. Check unresolved live jobs in fal’s dashboard before starting a fresh chat. Local deletion does not delete fal data. Unknown submission status deliberately blocks new jobs; this avoids blind paid retries but requires manual recovery. No automatic resubmission, cancellation or durable cross-restart resume in V1.
- File size, MIME and signature checks are not full image decoding or malware detection. Remote URLs can expire. Model output is plain text; no unsafe Markdown/HTML rendering. The app accepts one reference at a time.
- Style and aspect controls append natural-language preferences, not guaranteed model parameters. The live image link opens the provider image for browser saving; it does not proxy or guarantee a direct download. Image preview URLs may expire. Browser tab drafts and original attachment bytes are not persisted.
- No live fal quality, latency, reliability or cost measurements yet. The local evidence is not a fal benchmark; fixture results cannot establish real-media claims.

## Optional Google sign-in (Firebase)

Form Studio can use Google sign-in instead of browser Basic auth in preview or live mode. Provision a **separate Firebase project for Form Studio** and add a Web App in that project. Enable Google as an authentication provider, then add the HTTPS deployment hostname in Authentication → Settings → Authorized domains. Use the default `<project-id>.firebaseapp.com` authentication domain. The exact console labels may vary.

Set these variables on your Node service:

```dotenv
FIREBASE_AUTH_ENABLED=true
FIREBASE_PROJECT_ID=<dedicated-form-studio-project-id>
FIREBASE_AUTH_DOMAIN=<project-id>.firebaseapp.com
FIREBASE_API_KEY=<Firebase web app apiKey>
FIREBASE_APP_ID=<Firebase web app appId>
FIREBASE_ALLOWED_EMAILS=owner@example.com,approved-reviewer@example.com
LIVE_ENABLED=false
LOCAL_ENABLED=false
TEST_FIXTURE=false
```

The web app configuration is intentionally public. It identifies the project, but is not an authentication credential; never add a service-account key or `FAL_KEY` to these browser variables. The bundled Firebase Web SDK signs in with Google; the app sends Firebase ID tokens using HTTPS. The Node backend uses Firebase Admin's ID token verification against the configured project and Google's signing certificates and also checks token claims, the Google provider and verified email. In optional live mode, a nonempty allowlist of exact approved email addresses is mandatory before the server will start. A Firebase user who is not allowlisted cannot access the metered provider. Basic credentials cannot bypass Firebase authentication. The global turn limit remains in effect and job/conversation ownership uses the verified UID. Local/fixture modes retain their existing Basic and local-provider flows and cannot opt into this Firebase configuration.

Preview with sign-in remains provider-free. Enable live only after the user approves actual fal credits/spending controls, checks the allowed emails, and completes a controlled live test. Never expose a public metered endpoint. This is a scoped reviewer deployment, not production multi-tenancy: revocation is not checked on each request, so signed ID tokens remain valid until expiry; a server restart still clears in-memory jobs; browser history is isolated by the signed-in UID but not a secure shared-device storage vault. Sign in from Chrome or Safari if an app webview blocks Google's popup; actual mobile sign-in must be tested with the provisioned project's authorized domain.

Run `npm run typecheck`, `npm run verify:sdk`, `npm run lint`, `npm test`, and `python tests/firebase_http_check.py` after build to validate the authentication boundary using test configuration, without claiming actual account login. Verify the real Google sign-in and signed-in API through the deployed app using its own project and one owner account before enabling live generation.

Official implementation references:
- [Google sign-in on the web](https://firebase.google.com/docs/auth/web/google-signin)
- [Verifying Firebase ID tokens](https://firebase.google.com/docs/auth/admin/verify-id-tokens)
- [Firebase Authentication Web setup](https://firebase.google.com/docs/auth/web/start)
