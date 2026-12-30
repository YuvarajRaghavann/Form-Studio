# No-credit local fallback: Form Studio 0.2.2

This is **real local AI image generation using Realistic Vision v6.0 B1 (Stable Diffusion v1.5 family)**, not the fal Agent SDK executing a generation. The original fal SDK path remains intact and opt-in. No new model was trained; public checkpoint weights are used, quantized on load through stable-diffusion.cpp.

## Windows (PowerShell)
In the extracted **creative-agent** folder:

```powershell
npm ci
npm run local:setup
npm run local
```

Open http://127.0.0.1:3000, confirm the badge `Local · Realistic Vision`, enter an image prompt, approve and wait. The setup downloads ~2.5 GB of verified files, once. No API key or credit purchase. On a low-memory laptop close unnecessary apps; rendering can take minutes. Files are under .local-output.

If you already have the pinned model and runtime, point the starter to those files before launching:

```powershell
$env:LOCAL_SD_CLI="C:\path\to\sd-cli.exe"
$env:LOCAL_SD_MODEL="C:\path\to\realistic-vision-v6.safetensors"
$env:LOCAL_SD_VAE="C:\path\to\vae-ft-mse.safetensors"
npm run local
```

Optional: `$env:LOCAL_SD_THREADS="4"` and `$env:LOCAL_SD_STEPS="12"` (faster draft, quality may be lower). The verified quality run used 24 steps and 8 CPU threads; 946 seconds in that test environment. Use the separate line `Avoid: ...` to control unwanted visual details. The original baseline is available with `npm run local:setup -- --sd15` and `npm run local -- --sd15`.
The local starter explicitly disables paid fal and fixture modes regardless of the original .env. On first setup the model license is linked; do not redistribute weights or binaries as part of your repository. Keep the app private.

## For review
- `npm ci`, `npm run typecheck`, `npm run verify:sdk`, `npm run lint`, `npm test`.
- Preview/fixture mode is quick to inspect, but is not real generation. See README.
- Local mode is actual independent AI generation. See docs/verification.md for observed evidence.
- To verify the original fal SDK path, configure your own permitted Agent key and credits using README instructions and explicit review.
- The assignment's original real fal Agent media requirement remains pending, so no claim of full compliance is made.
