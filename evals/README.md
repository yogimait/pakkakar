# PakkaKar smoke checks and evals

Run from the repository root with Node 22, dependencies installed and the API already running. The default URL is `http://localhost:4000`. Set `BASE_URL` to override it. The scripts create isolated sessions against that API and use its installed `sharp` dependency for proof fixtures.

```text
npm run smoke
node tools/smoke-test.mjs
node evals/run-evals.mjs
node evals/run-evals.mjs --live
```

Smoke covers API envelopes, onboarding, proof and retake flows, downscaling, progress search, demo presets, voice, translation and vault ledger links. The short-answer retake expectations in smoke exercise the mock provider.

- **A — Overload vs Avoidance.** Checks whether nine messages produce a `downscale` card according to the expected classification. The report includes the request and reply snippet.
- **B — 10-language smoke.** Translates English, fetches WAV speech, and submits the same WAV to STT. In mock mode, translation can pass through English and speech and STT use fixtures. In live mode, it synthesizes the translated text and checks for a nonempty transcript. The smoke check measures endpoint interoperability. It does not score translation or transcription accuracy.
- **C — Anti-cheat.** Runs twelve scenarios covering a valid proof, duplicate submissions and retakes, short and unrelated answers, empty input, invalid action order, unreadable images and the rejected demo. Checks vault balances, ledger links, and duplicate settlements. In live mode, model-driven verdicts may vary on synthetic images. Negative cases still disallow an unlock. The report states when a live verdict leaves no retake to exercise.

Each completed eval run overwrites `evals/reports/latest.json` with the provider label, per-case expected and actual outcomes, failure evidence and totals. A failed case sets exit code 1. `--live` stops before creating sessions or writing a report if `/health` reports mock. Live runs can consume Sarvam credits through the PakkaKar API.
