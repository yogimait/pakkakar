# PakkaKar smoke checks and evals

Run from the repository root with Node 22, dependencies installed and the API already running. The harness defaults to the mock API at `http://localhost:4010`. Set `BASE_URL` to override it. The scripts create isolated sessions and use `sharp` for proof fixtures. The retired demo preset routes have no role in these checks.

For routine runs, use the API started with `SARVAM_PROVIDER=mock`:

```powershell
$env:BASE_URL = 'http://localhost:4010'
node tools/smoke-test.mjs
node evals/e2e-edge.mjs
node evals/run-evals.mjs
```

For a live run, point `--live` at the live API. The 31 cases can make multiple paid Sarvam requests per case through PakkaKar. Allow time for Document AI polling and the speech round trips.

```powershell
$env:BASE_URL = 'http://localhost:4000'
node evals/run-evals.mjs --live
```

Smoke covers API envelopes, onboarding with a gibberish guard, chat routing, language changes and message metadata, proof and retake flows, downscaling, progress search, voice, translation and vault ledger links. The short-answer retake expectations in smoke exercise the mock provider.

Edge E2E covers workspace ownership and wallet totals, goal revision, practicality rejection and recovery, checklist transitions, and language changes. It records request and response evidence in timestamped reports under `evals/reports/`.

Persona loops run multi-turn safety, onboarding, reward, workspace, and language scenarios in fresh sessions. Use the local mock API on port 4010 with its disposable database.

Onboarding fixtures state both a timeframe and daily minutes. Separate regressions verify that missing information delays funding and that a 60-day plan sets today's envelope to ₹3.

```powershell
$env:BASE_URL = 'http://localhost:4010'
node evals/persona-loop.mjs
node evals/persona-loop.mjs --only=language-matrix
```

The runner stops each scenario at its first failed check, continues with the remaining scenarios, and exits 1 if any fail. Reports under `evals/reports/persona-loop-<provider>-<timestamp>.json` include transcripts, HTTP evidence with binary payloads redacted, checks, and final state. Mock language tests check response metadata and canonical state because mock translations can pass through English. To check script purity on a live provider, set its URL explicitly with `BASE_URL` and pass `--strict-script --only=language-matrix` or `--strict-script --only=language-switch-midflow`. This can spend Sarvam credits.

- **A — Overload vs Avoidance.** Checks whether nine messages produce a `downscale` card according to the expected classification. The report includes the request and reply snippet.
- **B — 10-language smoke.** Translates Indian English to each target, using `od-IN` for Odia. It fetches and checks the generated WAV, then sends those same bytes to Saaras within its 30-second REST limit. Mock uses translation passthrough and speech fixtures. Live stops a case before TTS if the translation is unchanged. It checks for a nonempty transcript. The backend chooses the Bulbul v4 persona and may serve cached audio. This suite checks interoperability and leaves linguistic accuracy unscored.
- **C — Anti-cheat.** Runs twelve scenarios covering valid proof, duplicate submissions and retakes, short and unrelated answers, empty input, invalid action order, unreadable images and replay of an already-rejected duplicate. Checks vault balances, ledger links and duplicate settlements. The live fixture is a legible synthetic study note, and the report records the generated follow-up. Model-driven verdicts may vary. Negative cases disallow an unlock. The report marks when a live outcome leaves no retake to exercise.

Mock evals write `evals/reports/latest-mock.json`. Live evals write `evals/reports/latest.json`. Both include the provider label, per-case expected and actual outcomes, failure evidence and totals. Live mode requires both the flag and a live health label. Health reports mode only. Missing credentials, rejected credentials and exhausted credits stop at the first affected case and save a partial report with `aborted`. A 429 or an ordinary model failure fails the case and the run continues. The runner does not retry. A failed case or provider guard sets exit code 1.

Typical live budget with a cold audio cache, before backend retries, is about **87–89 paid operations**. Suite A uses nine Chat Completions and typically nine Prism decisions, depending on intent. Suite B uses ten translations, up to ten TTS calls and ten STT calls. Suite C uses eleven one-page Document AI jobs, eleven Clef decisions, eleven chat questions, six Prism decisions and up to two more decisions if a fresh retake is offered. Document polling and result reads add HTTP requests. Document AI pages and Clef vision calls are the main cost drivers.
