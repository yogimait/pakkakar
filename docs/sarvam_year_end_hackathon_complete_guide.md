# Sarvam Year-End Hackathon — Complete Reference Guide

## 1. Event Overview & Key Dates

* **Organizer:** Sarvam AI
* **Format:** 5-day online build sprint (Solo or Team)
* **Kickoff:** December 25, 2026 — 12:00 AM IST
* **Hard Submission Cutoff:** December 30, 2026 — 12:00 AM IST *(December 29 night is the final full build day)*
* **Winners & Prizes:** **1 winner per track** (9 winners total), each receiving a **mystery reward**. There is **no 2nd or 3rd place** in any track.
* **Team Registration Rule:** Teams do not need to be locked upfront. Every participant registers individually on Luma, uses their chosen team name on leaderboard updates, and officially locks in their teammates and chosen track on the final Discord submission form 1–2 days before the cutoff.

---

## 2. All 9 Hackathon Tracks

Each team selects **one primary track** at final submission. Every project must genuinely use Sarvam AI products in its public GitHub repository.

| # | Track Name | Core Prompt / Requirement |
| :--- | :--- | :--- |
| **01** | **Read More Books** | Build something that helps people read more and actually remember what they read. |
| **02** | **Hit the Gym** | Build a fitness or health habit app. |
| **03** | **Save More Money** | Build a tool that helps people spend smarter and save more. |
| **04** | **Learn a New Skill** | Build a tutor or practice app for learning something new. |
| **05** | **Stop Procrastinating** | Build an agent that gets everyday tasks done for you. |
| **06** | **Call Family More** | Build something that keeps people close to family and friends. |
| **07** | **Post More Online** | Share your hackathon build journey in the most engaging social post. |
| **08** | **Open Initiative** | Build anything you like, as long as it uses at least one Sarvam AI product. |
| **09** | **Beta Testers (Special)** | Early exclusive access to Sarvam's unreleased TTS model (open until Dec 30). Push it to its limits, build creative apps or test harnesses, and submit hands-on product feedback. **Strict Embargo:** Do not publicly share the model's name or preview docs link; refer to it only as *"Sarvam's latest TTS model"* and load the model ID via environment variables. |

---

## 3. Scoring System & Judging Rubric

Final rankings are determined by a **90 / 10 split**:

### A. Judge Review — 90% Weightage (0–50 Points)
Judges evaluate every final submission on five criteria, each scored from **0 to 10**:
1. **Does it work?** — Live functionality, reliability, and zero-friction testing.
2. **Sarvam depth** — Sarvam AI is at the heart of the architecture, not a single superficial API call.
3. **Usefulness** — Solves a real, practical problem aligned with the chosen track.
4. **Originality** — Creative approach, distinct UX/metaphor, and non-generic execution.
5. **Polish** — Clean UI/UX, clear README, and a strong demo video.

### B. Live Leaderboard — 10% Weightage (Uncapped Points)
There is **no point cap** on the live leaderboard; every verified action adds up. Ties are broken **first come, first served** based on who submitted their first update or post earlier.

| Category | Points | Details & Rules |
| :--- | :--- | :--- |
| **Progress Stages** | **10 / 30 / 50 pts** | Logged via the website's **Send update** form as you move from *Started* (10) $\rightarrow$ *Building* (30) $\rightarrow$ *Shipped* (50). |
| **Sarvam Products Used** | **+10 pts** (first 3)<br>**+5 pts** (each extra) | Must be genuinely integrated in your public GitHub code. Uncapped for additional products beyond 3. |
| **Indian Languages Bonus** | **+2 pts / language** | Up to **10 working Indian languages** (+20 pts max). |
| **Daily GitHub Commits** | **+5 pts / day** | Requires at least one daily commit to your public repo during build week, plus a **+15 pt bonus** for a full 5-day streak. |
| **Working Live Link** | **+10 pts** | A deployed, accessible URL judges can test without friction. |
| **Demo Video** | **+10 pts** | A clear video demonstrating your working product. |
| **Setup README** | **+5 pts** | Clear architecture and local setup instructions in your public repo. |
| **Product Feedback Form** | **+10 pts** | Submit Sarvam's product feedback form once using your Luma-registered email. |
| **Daily Social Posts** | **+4 pts / post** | Up to **5 posts per day** (resets daily at 12:00 AM IST) on X, LinkedIn, Instagram, YouTube, etc. Must tag `@SarvamAI` and `@SarvamForDevs` with `#SarvamYearEndHackathon`. Sarvam's **Builder Studio** can be used to generate animated ID cards and build graphics. |

---

## 4. Credits, Pricing & Sarvam AI Stack

### Credits & Billing
* **Total Free Credits:** **₹1,100** (₹100 signup bonus + ₹1,000 hackathon credits via the Indus dashboard).
* **Expiry:** **Never expire.** Unused credits remain in your account after December 30.
* **Pooling & Safety:** Credits sit in one shared Organisation-level prepaid pool across all API keys and products. There is **no auto-charge**; if a balance reaches ₹0, API calls return `402 insufficient_quota_error`.
* **Cost Guardrails:** `sarvam-105b` (₹10/1M input, ₹25/1M output), `sarvam-prism` (₹4/1M input, ₹0 output), and `Document AI` (₹0.50–₹2.50) are very inexpensive. Avoid running large automated loops on heavy Token Factory models (`kimi-k3.1-pro`, `glm5.3`) or long video jobs on the Dubbing API without capping clip lengths.

### Key Sarvam AI Products & Engineering Notes
* **`Sarvam 105B` (`sarvam-105b-conversations`):** Conversational LLM. Use the `-conversations` variant for interactive apps so default reasoning tokens do not exhaust `max_tokens` or add latency.
* **`Sarvam Prism` (`POST /v2/systemone`):** Fast, text-only Decisions API returning calibrated probabilities (`noul`, `choice`, `score`) with ₹0 output token cost.
* **`Clef` (`POST /v2/systemone`):** Vision-capable Decisions API (27B) that accepts **base64-encoded JPEGs only** (rejects remote URLs and raw video files).
* **`Document AI` (`sarvam-vision-v1`):** Extracts printed and handwritten text from Indian receipts, PDFs, and notebooks.
* **`Saaras v4` (STT) & `Dictate`:** High-accuracy Indian-language and Hinglish speech-to-text.
* **`Bulbul v4 Flash` (TTS) & `Content Studio`:** Natural Indian-language text-to-speech and voice cloning/dubbing. Cache generated WAVs by `SHA-1` hash to eliminate repeat latency.
* **`Mayura` / `Sarvam Translate`:** Translation across Indian languages.
* **`Token Factory`:** Hosted open-weight models (e.g., DeepSeek, Qwen, GLM, Gemma).
* **Cold-Start Latency:** Initial API calls can take 4–10 seconds before warming up to ~0.25–0.5s (Saaras) and 1–3s (105B). Always show step-by-step loading states in the UI.

---

## 5. Submission Process (Two Separate Steps)

Do not confuse the live leaderboard updates with the official final submission:

1. **During Build Week (Dec 25 – Dec 29): Live Leaderboard Forms (10% of Score)**
   * Submit progress updates via **Send update** on the hackathon website (Luma email, team name, public GitHub repo, live link/demo video, Sarvam products used).
   * Submit daily posts via **Add a social post**.
   * Submit the **Sarvam product feedback form** once.
   * *Review Schedule:* Reviews take ~3 hours and are paused between 12:00 AM and 8:00 AM IST.

2. **Final Submission (Before Dec 30, 12:00 AM IST): Official Discord Form (90% of Score)**
   * Dropped in the official Sarvam Discord server 1–2 days before the deadline.
   * Officially locks in your **final team members, chosen track, problem statement, public GitHub repository (with setup README), live URL, and demo video**.
   * *Recommendation:* Submit at least 2–3 hours before midnight on December 29 to avoid last-minute traffic.