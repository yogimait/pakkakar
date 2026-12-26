# PakkaKar — Agent Rules

This project is built by three agents in the same workspace. Read this file before any work. The lead agent (`opencode`, terminal `t30`) owns architecture, backend, integration, verification, deployment, docs, and DevVault. Workers (Antigravity `t33`, Codex `t32`) own their assigned paths only.

Source specification: `docs/initial-Building-and-idea.md`. Hackathon guide: `docs/sarvam_year_end_hackathon_complete_guide.md`. Docs index: `docs/Home.md`.

## Context-first workflow

1. Read this file, `docs/Home.md`, `docs/Team.md`, and the docs linked for the area you touch.
2. Identify the paths you own. Never edit files outside your ownership without lead approval.
3. Inspect the existing code and contracts before changing anything.
4. Follow the architecture, naming, and API envelope rules below.
5. Implement the smallest complete change. Update docs when behaviour, API, data model, or setup changes.
6. Run the project checks for your area before reporting.

## Communication style (caveman mode)

Replies and reports are terse like a smart caveman. All technical substance stays. Only filler dies.

- Drop articles, filler (just/really/basically/actually/simply), pleasantries, hedging. Fragments are fine.
- Short synonyms. No tool-call narration, no decorative tables or emoji, no long raw logs unless asked.
- Standard tech acronyms are fine. Never invent abbreviations.
- Keep code, CLI commands, API names, error strings, numbers, and units exact.
- Never drop not/never/no/only/except. Clarity wins over compression. One idea per sentence, 20 words max.
- Persisted artifacts (docs, comments, commits, PR text) use normal prose.

## Ponytail — lazy senior dev

Before writing code, stop at the first rung that holds:

1. Does this need to exist? No: skip it (YAGNI).
2. Already in this codebase? Reuse it.
3. Standard library does it? Use it.
4. Native platform feature? Use it.
5. Installed dependency? Use it.
6. One line? One line.
7. Only then: the minimum that works.

No unrequested abstractions, options, or dependencies. Deletion beats addition. Fix root causes once in shared code. Never cut validation at trust boundaries, error handling that prevents data loss, security, accessibility, or explicit user requirements. Comment only the why the code cannot show. Mark deliberate limits with `shortcut: <limit>, <when to upgrade>`.

## API response envelope (mandatory)

Every JSON API response uses this envelope. No bare objects or arrays.

Success:

```json
{ "status": true, "statusCode": 200, "data": {} }
```

Error:

```json
{
  "status": false,
  "statusCode": 402,
  "message": "Human-readable, safe to show a user.",
  "error": { "code": "SCREAMING_SNAKE_CASE", "details": {} }
}
```

- `ok(data, statusCode?)` for every success; `fail(code, message?, details?, statusCode?)` for errors. Never hand-build responses.
- Error codes live in one shared module (`apps/api/src/common/errors/error-codes.ts`). Register new codes there, never inline new strings.
- `statusCode` in the body matches the HTTP status.
- Binary/media endpoints (audio files) are exempt.
- Clients read only `status` / `message` / `data`.

## Engineering principles

- Production-quality, consistent naming, focused functions, no dead code or unused imports/variables.
- Follow existing patterns before inventing new ones.
- Deterministic rules own decisions and money. LLM output proposes; code enforces thresholds, retry caps, and ledger transitions.
- Money invariant: `locked + unlocked + forfeited = total deposited`. Every ledger mutation runs in a transaction and hash-chains entries.
- No secrets in code or logs. API keys come from `.env` only.

## Living documentation

- Docs live in `docs/` as an Obsidian vault. Start at `docs/Home.md`. Connect related notes with wiki links (`[[Architecture]]`).
- Docs describe what is implemented, not plans. Planned work lives in `docs/Roadmap.md`.
- Update docs in the same task when you change architecture, API, data model, behaviour, or setup.
- **DevVault is lead-only.** Workers (Antigravity, Codex) must not read or write `C:\Users\Hp\Obsidian\DevVault`. The lead syncs the hub note and `Home.md` row.

## Testing and verification

- Run the commands listed in `docs/Testing.md` (or task brief) for your area before reporting.
- Non-trivial logic (branches, loops, parsers, money/security paths) leaves one runnable check behind: a small assert-based self-check or one focused test.
- Never claim a check passed without running it. If skipped, say so.
- Frontend UI changes: run Impeccable detector before calling UI done:
  `~/.config/opencode/skills/impeccable/scripts/bin/windows-x64/impeccable.exe detect <path> --json`
  Exit 0 clean, exit 2 findings, exit 1 scan failure. Fix findings before reporting.

## Team ownership and reporting

Full ownership map and protocol: `docs/Team.md`. Summary:

- Lead (`opencode`, `t30`): `AGENTS.md`, `GEMINI.md`, root config, `apps/api/**`, `packages/**`, `prisma/**`, `tools/**`, `docs/**`, `evals/**` contract review, DevVault, git commits, deploys.
- Antigravity (`t33`): `apps/web/**`, `DESIGN.md`.
- Codex (`t32`): `docs/Sarvam-API.md`, `evals/**`, `tools/smoke*`, plus backend slices assigned in writing by the lead.

Rules:

- One writer per file. Need a contract or shared-file change? Report it; do not edit it.
- Do not start subagents. Do not message anyone except the lead via `hc send t30 "<report>"`.
- Do not deploy, push to git, or change configs outside your paths. The lead commits and deploys.
- When done or blocked, report: `hc send t30 "<TASK-ID> DONE|BLOCKED: <key result>. Files: <paths>. Checks: <cmd result>. Next: <note>"`. Put long evidence in the task report file path the lead gives you, not in the repo.
- Workers do not need to manage herdr panes or DevVault; the lead does that.

## Model-facing notes

- Antigravity: also follow `GEMINI.md` in repo root.
- Codex: `AGENTS.md` is auto-loaded. Run only inside this repo.
