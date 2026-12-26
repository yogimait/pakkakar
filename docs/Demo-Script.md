# 90-Second Demo Script and Submission Checklist

## Demo script (record on desktop Chrome at 1440x900 with a mobile-size viewport alongside if possible)

| Time | Screen / action | Say (short) |
|---|---|---|
| 0:00–0:08 | Landing chat screen, zero login, sticky vault strip (Locked ₹200, Unlocked ₹0, Forfeited ₹0, Streak 0) | "PakkaKar is a chat-first accountability agent. You lock a small simulated deposit, pick one daily goal, and the AI makes starting easy and verifies real work before unlocking your daily reward." |
| 0:08–0:22 | Open **Try Live Demo** -> **Valid handwritten notes** | "No signup for judges. This preset shows the full proof flow: a handwritten summary is read, a content follow-up is answered, and Prism verifies it." |
| 0:22–0:34 | Verification card expands -> Prism confidence bar, 5-layer checklist, green Verified +₹20 stamp; vault strip updates (Locked ₹180, Unlocked ₹20, Streak 1); open Progress Vault | "Green stamp, confidence bar, and every layer explained. The verified proof is saved to the Progress Vault automatically." |
| 0:34–0:48 | Demo -> **Genuine excuse** -> click **Accept** mini-goal; then send a quick fresh photo + answer (or show the card state) | "When you say 'Kal exam hai', Prism separates genuine overload from avoidance and shrinks today's goal: ₹10 unlocks on completion, ₹10 rolls into a buffer day instead of being lost." |
| 0:48–1:02 | Demo -> **Stuck on a boring PDF** (or upload `apps/web/public/samples/sample-chapter.pdf` in a real session) | "Stuck on a boring PDF? Document AI reads it, Sarvam 105B turns it into three micro-steps, and Bulbul v4 speaks a 35-second Hinglish audio brief." |
| 1:02–1:15 | Demo -> **Fake or recycled photo** -> red Rejected stamp, reason + failed dHash/Clef steps | "Fake or recycled photos are caught: perceptual dHash at zero cost, Clef vision scores authenticity, and Prism refuses to unlock. Never a false unlock." |
| 1:15–1:25 | Open Vault Ledger drawer: hash-chained entries, envelopes, buffer; switch language to Hindi and back | "Every rupee is a hash-chained ledger line: locked plus unlocked plus forfeited always equals the deposit. The whole app speaks ten Indian languages through Mayura." |
| 1:25–1:30 | Back to chat, show live URL, repo README, Swagger `/docs` | "Next.js PWA, NestJS API, Postgres, seven Sarvam products, deployable on Render and Vercel. Repo link in description." |

Tip: demo presets are free (no Sarvam credits). If showing a real live proof in the video, use a real freshly taken handwritten notes photo; expect 3–10 seconds of live processing and keep the follow-up answer one line.

## Assets

- `apps/web/public/samples/sample-chapter.pdf` — synthetic Chapter 3 study PDF for First-Step demo uploads.
- `apps/web/public/samples/sample-notes.jpg` — synthetic handwritten-style notes image for upload UI demos (Clef may rate synthetic images low authenticity, so scripted `valid_handwritten_unlock` preset is the reliable verified demo).
- Demo presets: `pdf_first_step`, `genuine_excuse_downscale`, `valid_handwritten_unlock`, `fake_recycled_rejected`.

## Submission checklist (Sarvam Year-End Hackathon, deadline Dec 30, 00:00 IST)

- [ ] Public GitHub repo `https://github.com/yogimait/pakkakar` has current `main` with README, setup steps, architecture, 7 Sarvam products table, env example, eval results.
- [ ] Live URL deployed (Render API + Postgres, Vercel web) and verified with the post-deploy checklist in [[Deployment]].
- [ ] `README.md` includes live URL, screenshots, demo video link, `evals/reports/latest.json` numbers.
- [ ] 90-second demo video recorded and uploaded (YouTube/Loom unlisted or public).
- [ ] Sarvam product feedback form submitted once with Luma-registered email.
- [ ] Leaderboard updates: Started (10) -> Building (30) -> Shipped (50) via website Send update form; add live link + demo video + products used.
- [ ] Social posts on X/LinkedIn with `@SarvamAI`, `@SarvamForDevs`, `#SarvamYearEndHackathon` (up to 5/day; daily GitHub commits already present).
- [ ] Final Discord submission form submitted 2–3 hours before Dec 29 midnight IST: team, track 05 Stop Procrastinating, problem, public repo, live URL, demo video.

Related: [[Deployment]], [[Testing]], [[Roadmap]]
