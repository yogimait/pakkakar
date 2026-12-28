# PakkaKar Docs

PakkaKar is a chat-first anti-procrastination and micro-stake accountability agent for the Sarvam Year-End Hackathon (Track 05: Stop Procrastinating). Users set daily goals by text or voice, lock a simulated deposit (₹100–₹200), get a proactive first-step push, and verify completion through a 5-layer anti-cheat pipeline before unlocking a daily ₹10–₹20 reward.

## Map

- [[Team]] — agent ownership, task loop, reporting protocol, role changes
- [[Architecture]] — system shape, modules, Sarvam integration, storage, deployment
- [[API]] — `/api/v1` endpoints, chat card contract, envelope, error codes
- [[Data-Model]] — Prisma tables, ledger and proof fields, state rules
- [[Ledger]] — deterministic escrow rules and edge cases
- [[Proof-Pipeline]] — 5-layer verification, dHash, Cleo/Prism signals, verdict gate
- [[Sarvam-API]] — verified Sarvam endpoints, model IDs, request/response shapes
- [[Design-Research]] — UI/UX research, three design directions, Passbook Ledger spec, tokens, accessibility
- [[Mascot-Research]] — Bhai mascot dictionary, 11 states, 6 theme palettes, agentic rails/layout, loader, personalization research
- [[Testing]] — commands, test map, eval suites, cross-layer E2E verification evidence
- [[Persona-Testing]] — persona loop (20 API scenarios, 8 UI personas), bad/NSFW/prank/jailbreak flows, live capped Sarvam evidence, chat-flow fixes; screenshots in `docs/screenshots/persona/`
- [[E2E-Test-Plan]] — 99-row scenario matrix, execution results and remaining evidence gaps
- [[Deployment]] — Render API + Postgres, Vercel web, env vars, post-deploy checklist
- [[Demo-Script]] — 90-second demo walkthrough, assets, hackathon submission checklist
- [[Roadmap]] — planned phases and open work (plans live here, not in other docs)
- UI redesign notes (Vidhit, v1–v4): [[vidhit-changes/ui-redesign-plan|v1 Quiet Luxury redesign plan]], [[vidhit-changes/v2-mission-control-redesign|v2 Mission Control bento]], [[vidhit-changes/v3-minimal-and-alive-bhai|v3 Minimal + alive Bhai]], [[vidhit-changes/v4-mobile-responsive|v4 Mobile responsive]]

Other meaningful files: `README.md` (setup + architecture summary), `DESIGN.md` (frontend visual system), `AGENTS.md`, `GEMINI.md`, `docs/initial-Building-and-idea.md` (original spec), `docs/sarvam_year_end_hackathon_complete_guide.md` (hackathon rules).

## Quick start

```bash
npm install
npm run db:start
npm run db:deploy
npm run dev
```

API: `http://localhost:4000` (health `/health`, Swagger `/docs`). Web: `http://localhost:3100`. Postgres: `127.0.0.1:5435`. Sarvam runs live when `SARVAM_API_KEY` is set in `.env`; otherwise deterministic mock provider. Full setup and limits: `README.md`. Verification evidence: [[Testing]].
