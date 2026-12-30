# Studio UI refresh

The application now has a centered new-conversation canvas, a quieter composer, compact history and mobile navigation, distinct approval controls, and media-first results. The active mode is always shown in the header; technical information, test scenarios and usage limits are available by opening that badge. Live metered approvals still disclose costs. The fixture sample continues to be explicitly marked as simulated, and the local-model badge distinguishes local inference from fal. No provider, backend, storage or generation behavior was changed.

## Verification
- Run `npm run typecheck`, `npm run verify:sdk`, `npm run lint` and `npm test`.
- Run `CHROMIUM_PATH=/path/to/chromium python tests/browser_check.py` after building.
- Run `CHROMIUM_PATH=/path/to/chromium python tests/ui_visual_check.py` after building for the desktop and mobile acceptance checks and screenshots. Set `FORM_VISUAL_DIR` to choose the screenshot directory. Requires Python Playwright.
- Browser tests deliberately use the scripted fixture. They verify application interactions, not real image generation. Genuine fal execution requires a separate authenticated, budget-approved test.

## Follow-up: one-click live creation

The live workspace is labeled Studio. Create authorizes a normal single-image request and uses the per-response SDK review setting rather than browser confirmation dialogs. Required provider approval or essential clarification stays visible as a single inline action. Actual provider details remain available on demand; no account-wide spending settings, authentication or server limits were changed. Preview/fixture/local labels remain distinct.
