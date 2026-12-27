# 90-Second Demo Script and Submission Checklist

All demo presets and seeded demo sessions were removed. Every flow below is real: live 105B, Mayura, Document AI, Clef, Prism, Bulbul and Saaras calls (credits apply). Keep the recording to one real proof + one downscale message to limit cost.

## Demo script (record desktop Chrome 1440x900; optionally show a 390px mobile frame)

| Time | Screen / action | Say (short) |
|---|---|---|
| 0:00–0:10 | Open https://pakkakar.vercel.app, zero login, pick Hindi (or English). Sticky "Simulated vault" strip shows Locked ₹200 / Unlocked ₹0 / Forfeited ₹0. | "PakkaKar is a chat-first accountability agent for Indian students. You lock a simulated ₹200 deposit, pick one daily goal, and earn it back by proving real work." |
| 0:10–0:28 | Send 3 meaningful chat turns (e.g. "मुझे आज 10 पन्ने पढ़ने हैं" / "शुरू करने से घबराहट होती है" / "रील्स में समय चला जाता है"). Show each reply arrives fully in Hindi (no English flash), then diagnosis card + goal + ₹20 daily envelope. | "Onboarding is a real LLM conversation. It diagnoses procrastination style and sets one daily goal. Gibberish gets a clarifying question, not a fake diagnosis." |
| 0:28–0:42 | Attach `sample-chapter.pdf` (or any study PDF). First-step card appears: extracted summary, 3 timed micro-steps, playable Hinglish/Hindi audio brief. | "Stuck on a boring PDF? Document AI reads it, 105B makes three micro-steps, and Bulbul speaks a short audio brief." |
| 0:42–1:02 | Upload a real fresh handwritten-notes/desk photo. Show pending row, follow-up question in the selected language. Answer in one line (text or voice). Verification receipt appears: confidence meter, checks (Image uniqueness, Stage 1 visual triage, Content extraction, Live cross-check, Prism), Verified +₹20 or honest Held/Rejected reason. Vault strip updates. | "A photo alone is not enough. dHash blocks recycled images, Stage 1 Clef + Document AI instantly reject fake/wrong photos before any question, 105B asks a content follow-up, and Prism gives a calibrated verdict. Only 80+ unlocks; below 80 the reward is held and a fresh retake can settle it before the 3 AM cutoff." |
| 1:02–1:15 | Send "कल परीक्षा है, 10 पेज नहीं हो पाएँगे" (genuine overload). Downscale card offers a 2-page mini-goal: ₹10 unlock + ₹10 to buffer. Accept. | "When today is genuinely too heavy, Prism separates overload from avoidance and shrinks the goal: half unlocks, half rolls into a buffer day." |
| 1:15–1:25 | Open Vault drawer: 10-day plan, envelopes, ledger grouped by IST date, receipt hashes. Open Notes drawer: verified note saved and searchable. | "Every rupee is a hash-chained ledger line: locked + unlocked + forfeited always equals the deposit. Verified work becomes a searchable revision note." |
| 1:25–1:30 | Switch language (e.g. Hindi -> English) while chat is visible; show localizing overlay then full UI + messages switch together. End on repo + Swagger. | "Switching language localizes the whole app before showing it. Next.js PWA, NestJS, Postgres, all seven Sarvam products — repo and docs in description." |

Notes:
- Languages: `hi-IN` replies use Devanagari Hindi; `en-IN` English. Real-only: no demo presets; recording needs a real photo for the verified path. Each goal is its own isolated workspace with a Practicality Gate, 10-day plan checklist, live 3 AM countdown and ₹200 fixed stake; switch workspaces from the left sidebar and use `+ New Goal Session` for a new goal (never mix goals in one chat). Synthetic images are correctly flagged by Clef/Prism, which itself is a good anti-cheat clip.
- `apps/web/public/samples/sample-chapter.pdf` is a synthetic study chapter PDF for real First-Step uploads.

## Submission checklist (Sarvam Year-End Hackathon, deadline Dec 30, 00:00 IST)

- [ ] Public GitHub repo `https://github.com/yogimait/pakkakar` `main` current: README, setup, architecture, 7 Sarvam products table, env example, eval results, screenshots.
- [ ] Live URL deployed (Render API + Postgres, Vercel web) updated with latest build; post-deploy checks in [[Deployment]].
- [ ] `README.md` includes live URL, screenshots, demo video link, `evals/reports/latest.json` live results.
- [ ] 90-second demo video recorded and uploaded.
- [ ] Sarvam product feedback form submitted once with Luma-registered email.
- [ ] Leaderboard updates: Started (10) -> Building (30) -> Shipped (50) with live link, demo video, products used.
- [ ] Social posts on X/LinkedIn with `@SarvamAI`, `@SarvamForDevs`, `#SarvamYearEndHackathon`.
- [ ] Final Discord submission form submitted 2–3 hours before Dec 29 midnight IST: track 05 Stop Procrastinating, repo, live URL, demo video.

Related: [[Deployment]], [[Testing]], [[Roadmap]]
