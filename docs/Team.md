# Team and Working Protocol

Three agents share `D:\Projects\No-Procastinate`. The user talks only to the lead (`opencode`, herdr terminal `t30`). Workers are Antigravity (`t33`) and Codex (`t32`). The lead verifies every worker result and sends the next task.

## Ownership map

| Agent | Pane | Writes | Primary role |
|---|---|---|---|
| Lead (opencode) | `t30` | root configs, `apps/api/**`, `packages/**`, `prisma/**`, `tools/**`, `docs/**`, DevVault, git commits | Orchestrator, backend owner, integration, verification, deployment |
| Antigravity | `t33` | `apps/web/**`, `DESIGN.md` | Frontend owner: Next.js PWA, chat cards, drawers, demo bar, voice/camera UI, language switcher, visual polish |
| Codex | `t32` | `docs/Sarvam-API.md`, `evals/**`, `tools/smoke*`, assigned backend slice | Research Sarvam contracts, eval suites, smoke harness, independent review, then backend support |

Rules:

- One writer per file. Shared contracts and root files are lead-only.
- Workers do not start subagents. Workers do not read or write DevVault; the lead maintains it.
- Workers do not commit, push, deploy, or edit configs outside their paths.
- The lead owns final truth: worker reports are claims until the lead reruns checks or inspects diffs.

## Task loop

1. Lead writes a brief (task id, read list, owned paths, do-not-touch, acceptance checks) to a temp file and drops it beside the worker pane with `hc put`, or sends a short message with `hc send`.
2. Worker reads `AGENTS.md`, `docs/Home.md`, and the brief. Implements only within owned paths. Runs checks.
3. Worker reports to the lead: `hc send t30 "<TASK-ID> DONE|BLOCKED: <2-4 line summary>. Files: <paths>. Checks: <cmd result>. Next: <note>"`. Long evidence goes to the report file named in the brief (outside repo).
4. Lead waits/reads the pane, inspects the diff, reruns checks, fixes integration, updates docs + DevVault, commits, then sends the next task.
5. While a worker runs, the lead works on backend slices in parallel.

## Role changes

The user can reassign roles at any time. The lead then:

1. Updates this file and the affected role brief (`GEMINI.md`, `AGENTS.md` if needed).
2. Sends a `ROLE CHANGE` message naming new owned paths and do-not-touch paths.
3. Restarts the worker session when its old context would confuse the new role (exit agent in the same pane and relaunch with the new brief).
4. Updates `docs/Roadmap.md` and DevVault.

## Commands the lead uses

```powershell
$hc = "$env:LOCALAPPDATA\Programs\herdr-core\hc.exe"
& $hc ls --table
& $hc read t33 --lines 60
& $hc send t33 "TASK-ID: ..."
& $hc put t33 <brief-file>
& $hc wait t33 --timeout 120
& $hc keys t33 esc
& $hc interrupt t33
```
