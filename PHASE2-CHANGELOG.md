# Workspace 0.2 update — Windows installation

This ZIP is a source overlay, not a new repository. It contains no `.env`, API key, package lock or node_modules. It includes the original SDK tuple fix. The existing local history storage key is unchanged. No new npm dependencies.

1. Stop the existing server (Ctrl+C). Optional: back up your project folder without sharing it.
2. Extract this ZIP directly into `E:\creative-agent\form-studio-source\creative-agent` (overwrite files). If you use PowerShell, from the existing project root:
   ```powershell
   Expand-Archive -LiteralPath "$HOME\Downloads\form-studio-phase2-complete.zip" -DestinationPath . -Force
   npm run typecheck
   npm run verify:sdk
   npm run lint
   npm test
   npm run dev
   ```
3. Keep your existing `.env` set to `LIVE_ENABLED=false` and `TEST_FIXTURE=true`. Open http://localhost:3000 and use Ctrl+Shift+R. The sidebar should say **Workspace 0.2**.

## Manual browser acceptance (zero spend)

- Start a chat using a starter card. Select Cinematic and square 1:1. Confirm the preferences appear in the submitted prompt. Approve the fixture, see the running status, then the labeled sample. The image is static and not influenced by the prompt.
- Click the image or Preview, then close. Download sample. Check image dimensions, click Refine this, confirm the previous-result thumbnail, add an edit prompt and decline.
- Create a second conversation. Search the first by a phrase in its prompt, reopen it, rename and delete a test conversation. Reload and confirm persistence.
- Attach a PNG/JPEG/WebP under 4 MB via chooser, drag/drop or paste. Remove the thumbnail, attach again and decline the simulated request.
- Use Test clarification below the composer. Choose an option, Continue, approve or decline. Use Test failure, approve the fixture, confirm an explicit failure and Reuse prompt. This only fills the draft; it never generates automatically.
- Toggle dark mode and reload. Use Chrome responsive mode (Ctrl+Shift+M in DevTools) at 390px; verify no horizontal scrolling and sidebar open/close.
- Restart the server. Old conversations must be readable but not resume automatically. Create a new chat for new jobs.

Fixture mode now allows up to 20 new tasks per server process, independently of MAX_LIVE_TURNS. The live cap is unchanged. Real generation and editing remain awaiting access and explicit budget approval. See docs/verification.md for test evidence and limitations.
