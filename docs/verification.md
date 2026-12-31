# Acceptance and verification

The Dec 30 employer reply supersedes the original optional demo/live-link text: submit the repository, demo video link and live link with private reviewer credentials by Dec 31. Image-only V1 is accepted.

## Current status | 31 December 2026

| Criterion | Verified status |
|---|---|
| TypeScript / fal Agent SDK | Pinned dependency, strict typecheck, SDK contract, lint, build passed |
| Automated tests | 22 unit tests, HTTP/fixture browser checks, eight desktop/mobile mocked-live UX scenarios passed |
| Live text-to-image | **Actual hosted fal Agent job completed Dec 30:** one FLUX Schnell 1024 × 1024 JPEG, 11.11 seconds from submit to observed completion, no additional approval or clarification. [Evidence](evidence/form-studio-live-test-evidence.json). |
| Reviewer sign-in | Authenticated login on Render verified Dec 30; fresh session is required after server restart |
| UI | One-click create on clear prompts; provider-required review only; continuous status and real image cards, with separate mocked-live browser evidence |
| Editing / reference storage | Implemented SDK path; completed live edit and remote upload not independently verified |
| Model and spending | FLUX Schnell default; prompt guidance restricts candidate-approved image/edit endpoints. Provider policies govern actual execution; billed amount and balance unverified |
| Reliability limits | One successful live test is not a broad benchmark. Free hosting may cold-start; jobs/sessions/idempotency are process-local. |

## December 31 live browser screencast

A fresh authenticated browser opened the deployed studio, composed one prompt, clicked Create once and observed actual provider progress followed by one 1024 × 1024 JPEG. FLUX Schnell reported by agent, 13.565 seconds click-to-visible image, one POST and zero answer POSTs. Image preview, conversation history and selecting a reference for refinement were observed without submitting a second generation. [Sanitized test record](evidence/live-browser-evidence.json) · [actual 45.44-second live screencast](demo/Form-Studio-Live-Demo.mp4). No password or API key appears in the recording. This is not a general benchmark.

## Earlier verification records (historical; superseded by the current result)

## Historical initial status | December 28

| Criterion | Status | Evidence / remaining check |
|---|---|---|
| TypeScript full-stack app | Internal pass | Build and strict check with global TS 5.8.3 and Node types |
| Actual fal Agent SDK | Implemented, unverified | Official method names and pinned dependency; npm install and verify:sdk blocked by network |
| Prompt → actual generated image | Pending | Requires approved live test with fal access |
| Clarification + approval | Partial | Unit validation and approval HTTP fixture passed; real clarification untested |
| Status updates | Implemented, unverified in browser/live | Poll known ID, snapshot replacement, waiting state |
| Media cards and artifact edit | HTTP fixture pass; browser/live pending | Fixture output projection and follow-up ownership checked |
| Local file attachment | HTTP fixture pass | MIME/size/signature check and simulated upload; real CDN access pending |
| Conversation history | Implemented, browser/live pending | localStorage; server conversation id carried across fixture follow-up |
| Duplicate requests and limits | HTTP fixture pass | same UUID returns same response, altered request rejected, one active job, cap |
| Retry/failure | Partial | safe recheck, unknown acceptance lock, same answer UUID; provider timeout recovery not tested |
| Responsive UI | Implemented, browser pending | Mobile CSS, no screenshot or rendering verification due browser restriction |
| Deployment | Not deployed | Dockerfile and README deployment steps |

## Actual test record, 2026-12-28

- Node available: v22.16.0 (below official live SDK minimum 22.22); TypeScript global 5.8.3.
- `npm view @fal-ai/client@1.11.0-alpha.4 version --fetch-retries=0 --fetch-timeout=8000`: EAI_AGAIN registry.npmjs.org. No npm installation or lockfile.
- `tsc -p tsconfig.json --typeRoots <local global Node type directory> --noEmit`: pass.
- `tsc -p tsconfig.json --typeRoots <local global Node type directory>`: pass.
- `node --test dist/tests/*.test.js`: 6/6 pass.
- `python tests/http_check.py`: 6/6 scenario groups pass; real local HTTP server, scripted provider. Covers preview gate, invalid input/consent, duplicate submission/concurrency, approval/idempotent answer, reference ownership/conversation/decline, attachment validation/turn cap.
- `npm run lint`: blocked (`eslint` not installed).
- `npm run verify:sdk`: blocked (`@fal-ai/client` and local Node types unavailable).
- `python tests/browser_check.py`: attempted; Chromium returned `ERR_BLOCKED_BY_ADMINISTRATOR` before navigation. No browser assertions completed.
- Live SDK calls: 0. Paid generations: 0. Hosting: none.

## Live acceptance gate (do not run without authorization)

1. Obtain original brief and compare required deliverables. Confirm access/key and allowed SDK settings, install dependencies on Node 24, run SDK contract check, lint, unit + HTTP + browser tests.
2. With provider spending controls and explicit approval, execute exactly one simple image task. Verify the agent returns a valid response ID, a completed status, a real image artifact and a viewable URL. Record actual endpoint, elapsed time and charge.
3. If further budget is approved, test one generated-artifact edit and one uploaded-image edit; verify the visual change and original subject preservation. If a clarification occurs, answer it using the same response ID. Test decline without generation.
4. Simulate an observation interruption without resubmitting; verify the same ID is recovered. Test invalid prompt, a failed file and a double click.
5. Verify mobile and desktop layout in the actual browser and run a short rehearsal. Do not call it submission-ready until mandatory criteria are satisfied.

| Test | Model | Latency | Quality (1–5) | Actual provider cost | Status |
|---|---|---|---|---|---|
| Product photo | TBD | TBD | TBD | TBD | Not run |
| Refine lighting | TBD | TBD | TBD | TBD | Not run |
| Uploaded image edit | TBD | TBD | TBD | TBD | Not run |

Quality rubric: prompt adherence, visual composition, subject/identity preservation when editing, and artifacts. Score each criterion on 1–5; record failures, not only successes. Reliability = successful viewable results divided by attempted generations (report sample size; three tests do not establish production reliability).

## Workspace update (2026-12-28)

- User-reported original Windows checks: `npm run verify:sdk` passed after tuple fix, `npm run typecheck`, `npm run lint`, `npm test` (6/6) passed. Browser manually confirmed prompt/response, error media card, refresh persistence, refine focus, new chat and attachment/decline in fixture mode.
- Update: strict TypeScript compile with local global Node types passed; 11/11 unit tests passed (five new history tests). Seven HTTP fixture scenario groups passed, including session identity and static PNG delivery. No SDK call, no payment.
- Browser runner attempted again; `ERR_BLOCKED_BY_ADMINISTRATOR` prevents local navigation in this environment. No new browser UI assertions passed here. Rerun local lint, installed SDK check, tests and manual desktop/mobile checks.
- Verify local history: create two chats, reopen the first, rename/delete, refresh, then restart server. Old sessions must be readable but must not silently resume or resubmit. Verify theme toggle, drag/drop, attachment removal, image preview and sample download.
- Actual model generation, real edits and live provider clarification remain unverified. At that stage the required real-media gate had not passed.

## Phase 2 workspace 0.2 — completion audit

The earlier update was a basic workspace upgrade. This release completes the scoped implementation across all five planned UX areas. It does not establish live generation or production readiness.

| Area | What is in code | Verification |
|---|---|---|
| Conversation management | Search titles and prompts, recent order, turn/image counts, active title, rename/delete, reopening | Search/count/history unit tests; new browser checks pending |
| Premium UI/UX | Reworked layout and typography, illustrated CSS prompt starters, themed controls, responsive sidebar/composer, focus and reduced-motion styles | Build pass; visual inspection on user's browser pending |
| Composer | Reference thumbnails, paste/drop/select, removal, create/edit/refine context, prompt count, style/aspect prompt preferences, prompt reuse | Prompt helper test; attachment boundary HTTP pass; browser interactions pending |
| Media | Media card heading, actual loaded dimensions, preview by click/keyboard, local sample download, provider open/save, reload failed image, thumbnail on refine | PNG HTTP pass, reference ownership HTTP pass; actual browser image actions pending |
| Agent | Observed request/queue/running/input/terminal states, clarification choices, explicit review, failure/reuse, response copy, same-ID recheck | State unit tests, clarification and failure HTTP scenarios pass; live behavior pending |

2026-12-28: global TypeScript strict no-emit and build passed. 16/16 Node tests passed. Nine HTTP scenario groups passed using explicit fixture mode (no live fal calls). Chromium browser test attempt stopped at `net::ERR_BLOCKED_BY_ADMINISTRATOR` on first navigation; no browser assertions ran. SDK compatibility and lint were passed by the user on the earlier version; rerun both on this release. Actual live SDK generation, editing, costs and quality remain unverified. Provider image saving opens the real URL in a separate tab (direct cross-origin file download is not guaranteed). No credits spent.

## Workspace 0.2.1 — validation hardening

User reported Windows workspace 0.2 typecheck, SDK compatibility, lint and 16/16 tests passed. On 0.2.1, internal strict typecheck/build, 17/17 unit tests and 12 HTTP fixture scenario groups passed. Additional groups verify saved-answer recovery with same key and body, refusal of conflicting keys, turn accounting, cross-origin denial (including opaque origins), and password-protected HTML/API. The newly added model-list access probe is not executed against fal here. The actual installed SDK check (now also includes the model-list method), lint and browser tests still need a local rerun for 0.2.1. No fal calls or spending.


## 0.2.2 | independent real local model fallback (December 30, 2026)

**Provenance:** The official fal Agent SDK adapter remains implemented and typechecked; no paid or live fal media call was made. Local mode is explicitly independent and cannot establish the original assignment's fal execution criterion. It uses pretrained Stable Diffusion v1.5 (no training or imitation of private weights) from `stable-diffusion-v1-5/stable-diffusion-v1-5`, pinned revision `451f4fe16113bff5a5d2269ed5ad43b0592e9a14`, checkpoint SHA-256 `6ce0161689b3853acaa03779ec93eafe75a02f4ced659bee03f50797806fa2fa`. CPU runtime: stable-diffusion.cpp release `master-1352-400a530`, q8_0 quantization, memory mapping.

**Passed in this release:** npm ci, strict typecheck, actual SDK types, lint, build, 21 unit tests, 12 HTTP fixture groups, 10 browser fixture groups. The pinned Windows archive and Linux archive checksums were verified; Linux cached setup completed. Windows runtime and the user's actual hardware are not tested.

**Actual local result:** One approved text-to-image request succeeded through the real HTTP app provider: 512 × 512 PNG, seed 1755241335, 16 steps, 8 CPU threads, 458 seconds inference (458.9 seconds measured wall time), 424,333 bytes. The generated cobalt-blue mug is independently visible at [local-generation.png](evidence/local-generation.png) and was visually inspected. SHA-256: `ac76ee1e5ac2a437c4fdb59ef67781260b8ca3dad348b489a29d6bff436282fb`. No fal calls or account credits. See [recorded JSON](evidence/local-http-results.json). This is not a general quality/latency benchmark or a fal Agent result.

**Safety/limits:** Local mode binds loopback, enforces approval, avoids shell command interpolation, restricts output file paths, keeps image data locally and refuses other simultaneous turns. No cloud calls are made by the local provider. Local mode has no generative content moderation and is intended only for a private evaluation, not public hosting. CPU execution can take several minutes. Actual device performance, public deployment, live fal execution and provider charge remain unverified.


**Additional baseline UI test:** Chromium tested the actual baseline local generation through prompt, approval, running state, PNG rendering, preview, reference selection and a declined follow-up. The 8-step portrait render returned 320 × 512 (632 s inference, concurrent CPU work). It exhibited unwanted cropping/props and was not selected as a quality example. This test also exposed runtime dimension rounding; local presets now use multiples of 64, and the response reports actual PNG header dimensions rather than the requested size. The separate original-checkpoint image-to-image test was started but stopped to prioritize the improved checkpoint; no completed refinement result is claimed from that test.

**Quality iteration completed:** The first result demonstrated the pathway but had unwanted props and artificial-looking composition. A separate photo-oriented SD1.x checkpoint was evaluated: Realistic Vision v6.0 B1, an existing pretrained fine-tune (not a newly trained model), with Stability AI's ft-MSE VAE and an explicit negative-prompt constraint. The model and VAE are pinned, SHA-256 verified, and use the same local provider contract. Review results independently rather than treating model choice as a guarantee.

**Realistic Vision quality result (actual browser flow):** Pretrained `SG161222/Realistic_Vision_V6.0_B1_noVAE` revision `9a857a696b9aabbf509073e0aa55ec8200b6ef7d`, checkpoint SHA-256 `c48bfd159cd7a6507b128685e963c398fa72399cefafaf603781df50ce836cc7`; Stability AI ft-MSE VAE revision `629b3ad3030ce36e15e70c5db7d91df0d60c627f`, SHA-256 `735e4c3a447a3255760d7f86845f09f937809baa529c17370d83e4c3758f3c75`. CreativeML OpenRAIL-M checkpoint, MIT VAE. Setup verified cached model files against pinned hashes. Stable-diffusion.cpp CPU, 24 DPM++ 2M steps, Karras scheduler, CFG 6.5, 8 CPU threads, q8_0, seed 1149323939. One actual 512 × 512 PNG, 390,097 bytes, 946 seconds inference / 949.7 seconds observed wall time. Visually inspected: single blue mug, one handle, plain backdrop, no unintended props in the result. The prompt asked for matte ceramic, while the result is glossy; prompt adherence is not perfect. PNG SHA-256 `9a3bd25b7b12c1a7915cfd4509e13ea93593ac20f9a93947692105fdc86bd547`. The user interface approved the real local request, displayed running status, fetched and rendered the PNG, opened its preview, and declined a follow-up. [Image](evidence/realistic-vision-product-shot.png), [real browser capture](evidence/realistic-vision-browser-evidence.png), [JSON record](evidence/realistic-vision-results.json). No fal calls or credits. This is a qualitative iteration, not a controlled benchmark. Local completed image-to-image execution still unverified.

**Final default launcher check:** The default Realistic Vision starter was run with conflicting live/fixture flags and a dummy key; it forcibly disabled both, and /api/config reported local Realistic Vision mode. All 21 unit tests, 12 fixture HTTP groups and 10 fixture browser groups passed again after changes.
