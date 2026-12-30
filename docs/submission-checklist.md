# Submission checklist (Form Studio 0.2.2)

The assignment requires a real image or video returned by the fal Agent SDK, an accessible Git repository with a README, a one-page write-up stating V1/V2 at the top, and email submission. A 3–5 minute demo and hosted link are optional.

**Important limitation:** The actual fal SDK adapter is implemented and typechecked, but credit access and real fal media generation remain unverified. A separate local Realistic Vision (Stable Diffusion v1.5 family) CPU fallback has produced a genuine image. The local result is not fal output; it is a transparent contingency, not a full fulfillment of the original fal requirement. The recruiter has been asked if an alternative review mode is acceptable; no acceptance is assumed.

## Verified / remaining

- [x] Install from included package-lock.json; verify SDK types, lint, build and unit tests.
- [x] Preview/fixture HTTP and browser checks (scripted, not live).
- [x] Actual local model prompt/review/generation through the app HTTP path; inspect valid PNG. Evidence: docs/evidence/realistic-vision-product-shot.png, realistic-vision-results.json and realistic-vision-browser-evidence.png.
- [ ] Verify live fal account access and actual credit balance before an explicitly approved paid/credit-backed fal test. Do not purchase without authorization.
- [ ] Make the submission repository reviewer-accessible. Do not commit .env, keys, model weights, .local-model, .local-output, node_modules or dist.
- [ ] Include README.md and docs/product-writeup.pdf (also .md).
- [ ] Verify the final repository link from a signed-out browser.
- [ ] Email the accessible repo and write-up to careers@email.gostudio.ai within the published deadline. Do not wait beyond the deadline for a provider reply, but disclose the restriction clearly.

## Proposed submission email (draft only)

Subject: Product Engineering Internship Assignment Submission | Form Studio

Hi GoStudio.ai Team,

Please find my Product Engineering Internship assignment, Form Studio, a conversational AI creative workspace built with TypeScript and the fal Agent SDK integration.

GitHub: [insert actual reviewer-accessible repository URL]
One-page write-up: attached

As my application for fal credits is still pending, I have also implemented and tested an independent local Realistic Vision (Stable Diffusion family) image-generation mode. The README and verification notes distinguish this real local output from the fal SDK path, whose live media execution remains unverified. I would be happy to demonstrate the architecture, the actual local output, and the trade-offs in the review.

Thank you,
Yuvaraj R.
