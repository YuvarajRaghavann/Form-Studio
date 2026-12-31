# Demo and interview preparation

## Current demo guidance (31 December)

The live fal Agent path is verified: one 1024 × 1024 JPEG returned in 11.11 seconds through the hosted job API, without extra review or clarification. Record an actual short desktop walkthrough from the authenticated workspace: enter a clear prompt, click Create once, show observed progress and the returned image. Never present a prior screenshot, fixture or local model output as a new live generation. Provider-required review remains supported. No need for a second generation solely to show editing; describe the unverified edit path honestly.

## Earlier 3-minute demo plan (historical)

**0:00–0:25** Explain the user problem: creators should not need to choose a model before they can express an idea. Show the clean interface and explain that example prompts are only starters.

**0:25–1:25** Submit the approved test prompt: “Create one editorial product photograph of a cobalt blue ceramic mug on a cream background with soft morning light.” Show the agent's actual status, questions/approval and media if a live result arrives. Explain that the UI follows an accepted response ID. Do not generate twice if a request is slow. If the result is not ready, show a clearly labeled previously recorded live result or discuss actual state; never present a fixture as live.

**1:25–2:10** Refine the image: “Make the background sage green while preserving the mug.” This is a new billable task if approved. If budget does not permit, show an actual previously verified edit or describe the untested feature honestly. Explain artifact references and same conversation context.

**2:10–3:00** Explain one active request, UUID idempotency, server-only credentials, account spend controls, and the choice to defer video. Show the test record and known limits. If any live flow is not verified, say so and use the clearly marked zero-spend fixture only to demonstrate state transitions.

## Know the code in this order

1. `src/core.ts`: input validation rejects empty/oversized prompts, requires consent, validates uploaded image signature, converts requests to the documented fal shape, validates question/approval answers. Explain that the prompt expresses image-only intent, not a security boundary.
2. `src/provider.ts`: a thin adapter to the actual SDK, with `responses.create`, `responses.retrieve`, `responses.answer` and `storage.upload`. The provider interface separates the test fake from the real API. No other LLM framework.
3. `src/server.ts`: accepts a request UUID, checks if it was already used, checks one active job and cap, uploads optional file, creates the task, returns the snapshot. GET observes an existing task. POST answer validates IDs before resuming the same response. Server authentication and same-origin checks reduce misuse; in-memory state is a V1 limitation.
4. `src/app.ts`: uses local saved chats, reads snapshots, replaces the existing assistant response, renders pending inputs and safe image cards. Polling and “Recheck task” are distinct from a new submission. Uploading an image does not send it until the user submits.
5. `src/history.ts`: parses and migrates local history, generates short titles, separates old sessions so no paid request is silently replayed.
6. `src/workspace.ts`: pure helpers for search, prompt preferences and mapping actual provider states into UI labels. No invented progress percentages.
7. `src/fixture.ts` and tests: intentionally scripted provider, no real media. The fixture includes clarification, review, running, completion, and simulated failure. Unit tests isolate validation; HTTP integration runs the real server with the fixture. The fixture browser test now passes; actual local model output is separate from the verified fal live text-to-image path.

## Likely interview questions

**Why not use LangChain or an extra LLM?** fal Agent already handles tool selection and execution. Extra orchestration would introduce another model, credentials, cost and failure surface without improving the first user journey.

**Why use polling rather than stream?** Provider snapshots are sufficient for media progress and easier to reconnect. Create returns the response ID, then retrieve observes that task. Streaming would be a valid improvement for lower-latency text updates; it must replace snapshots rather than concatenate repeated text.

**Why not use a direct model endpoint?** The assignment emphasizes a creative agent, not a single inference form. An agent manages clarification, model choice and conversation. A direct endpoint is appropriate when the caller needs deterministic model routing, but it is not a substitute for the Agent SDK requirement.

**How do you prevent duplicate spending?** Disable submit while a task is active, deduplicate a client UUID on the server, pass the same key to fal, and observe the same response. Uncertain acceptance is not retried blindly. In-memory idempotency is limited to one process; persistent job records and reconciliation are V2.

**How do you cap cost?** The app defaults to no live calls, requires explicit opt-in, limits new submissions and treats Create as consent for one image; it honors any required provider review. This is not a hard dollar limit. A provider allowlist and spend controls are necessary because one agent turn can call multiple models.

**Why Schnell?** The documented price is low and the model targets fast generation. The observed single FLUX Schnell run completed in 11.11 seconds; this is not a benchmark. For editing, evaluate an image-to-image model and see what the agent actually chooses. Video costs more and adds longer execution, so it is deferred.

**What breaks after restart?** Server memory loses request ownership and job records. Browser history remains readable but is marked read-only when its server session differs; it must not be used to silently rerun a paid task. Recover from the provider dashboard; a production system persists IDs and supports authenticated recovery.

**How will you evaluate this?** Count successful approved tasks with viewable media, record latency and actual charge, assess visual adherence and identity preservation on edits, report sample size and failures. Do not extrapolate production reliability from one demo.

**What would you improve in another week?** Persist job records and user ownership, recover uncertain writes using saved request bodies and keys, support explicit cancellation and cost limits, add observability, then add video. Keep the composer simple.

**What did you actually test?** State the exact record in verification.md; distinguish unit/HTTP/fixture and mocked-live browser tests from the actual hosted fal run. Update this answer only after you personally run the tests.

## Suggested 12–16 focused hours

- 1 h: reconcile original brief and SDK/account permissions.
- 3 h: install dependencies, verify the SDK contract, run an approved one-image test and resolve API errors.
- 2 h: test clarification, edit and attachment only within approved budget.
- 2 h: browser checks, error states and mobile visual polish.
- 2 h: README, test evidence and private deployment (if required by brief).
- 2–6 h: rehearsal, fix blockers and contingency. No video unless V1 is verified and budget remains.


## 0.2.2: independent local fallback demo

In a separate terminal, run `npm run local:setup` once and `npm run local`. Open Form Studio, verify the Local · Realistic Vision badge, enter a product-photo prompt, approve and view the output. Explain that the local fallback uses public pretrained weights, not a retrained private model, runs on CPU, and is independent of fal. A measured run is included in docs/evidence; CPU latency can be long, so do not imply the app generated an existing screenshot live. Optional edit: Refine this or attach a reference. Be clear that this local run is separate from the successful hosted fal text-to-image test, and show the actual SDK adapter and type verification separately.
