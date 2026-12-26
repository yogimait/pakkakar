# Project Specification: PakkaKar (Chat-First Anti-Procrastination & Micro-Stake Accountability Agent)

> **Target Track:** Sarvam Year-End Hackathon — Resolution 05: *Stop Procrastinating* ("Build an agent that gets everyday tasks done for you")  
> **Working Names:** PakkaKar, NiyamChat, KadamAI, or Sankalp  
> **Target Audience:** Personal / B2C (Indian students and young professionals)  
> **Team Setup:** 2 Developers (Vertical / Feature-Wise Ownership)  
> **Deployment Model:** Decoupled Monorepo — Mobile-First Next.js Web/PWA Frontend + Modular NestJS REST Backend (`/api/v1`)

---

## 1. Executive Summary & Problem Statement

**One-Line Pitch:**  
A clean, chat-first Indian AI accountability agent where users set daily goals via text or voice, lock a small simulated deposit (₹100–₹200), and rely on the AI to both **kickstart avoided tasks** (solving the first 15–20% to break inertia) and **verify genuine completion** via a 5-layer anti-cheat pipeline before unlocking their daily ₹10–₹20 reward.

**Core Problems Solved:**
1. **Fake Checkboxes:** Traditional habit and to-do apps let users tap a checkbox without doing the work.
2. **Intimidating Western Stake Apps:** Apps like Forfeit or stickK require credit cards and charge harsh $10–$20 fines per missed day. Locking ₹100–₹200 and earning back ₹10–₹20 daily feels safe, motivating, and culturally natural for India.
3. **Passive Chatbots:** Standard LLMs give motivational lectures when users feel stuck instead of actually reducing task friction.
4. **Domain Rigidity & Ignored Indian Workflows:** Procrastination spans reading, room cleaning, gym, coding, and assignments. Rigid dashboards fail, and existing tools ignore ruled-notebook handwriting, highlighted physical books, Hinglish voice notes, and regional Indian languages.

---

## 2. Core Product Pillars (The 4 X-Factors)

### X-Factor 1: Procrastination Type Diagnosis & Adaptive Coaching
During the first 3–4 onboarding chat turns, the agent diagnoses the user's primary procrastination pattern and tunes its daily behavior:
* **Blank-Page Freeze:** Agent proactively drafts the first micro-step every day.
* **Overwhelm:** Agent slices the goal into a 10-minute checkpoint.
* **Distraction Loop:** Agent runs short timed sprints with specific live-proof requests.
* **Perfectionism:** Agent explicitly rewards rough drafts (e.g., *"3 messy bullet points on paper is enough"*).

### X-Factor 2: Proactive "First-Step" Agent (Core Track Fit)
When a user says they feel stuck or drops a boring PDF/article/assignment into the chat:
* The agent immediately completes the first 15–20% of the work (e.g., parsing a PDF via Document AI into a 45-second Hinglish/regional audio brief via Bulbul, drafting a 3-point assignment outline, or launching a 5-minute room-cleaning sprint checklist).

### X-Factor 3: 5-Layer Anti-Cheat Verification (1–2 Fast Adaptive Follow-Ups)
To avoid feeling like a harsh exam, the user only sees 1–2 quick interactions (15–20 seconds), while the backend runs a full 5-layer verification pipeline:
1. **Duplicate Image Rejection (Deterministic):** Compute a perceptual image hash (`dHash`) for every uploaded image to deterministically block recycled/old photos at zero API cost.
2. **Visual Authenticity Check (`Clef`):** Score base64 JPEG frames against the stated task (e.g., clean desk, gym environment, highlighted book page, or blank/fake image).
3. **Handwriting & Document Extraction (`Document AI`):** Extract printed or handwritten text (English + Indian languages) from notebook summaries or highlighted pages.
4. **Live Content Cross-Check (`Sarvam 105B` + `Saaras v4`):** Generate 1 crisp follow-up question grounded in the exact uploaded content (e.g., *"Explain the second bullet you wrote in one line via voice or text"*).
5. **Calibrated Verdict Gate (`Sarvam Prism`):** Fuse all structured signals into a calibrated probability verdict:
   * **$\ge 85\%$ Verified:** Immediately unlock today's ₹20 reward and save the artifact to the Progress Vault.
   * **$60\%–84\%$ Borderline:** Trigger 1 additional live check (e.g., *"Send a fresh live photo of the same desk holding up 2 fingers"*). Capped at **1 retry per goal per day**.
   * **$< 60\%$ Rejected:** Reject with a clear reason and log the failed attempt.

### X-Factor 4: Smart Downscale & Automatic Progress Vault
* **Smart Downscale (`Sarvam Prism`):** When a user gives an excuse, Prism scores **Genuine Overload** (illness, exams, travel) vs. **Pure Avoidance**. For genuine overload, the agent shrinks today's goal (e.g., 10 pages $\rightarrow$ 2 pages) for a partial ₹10 unlock instead of breaking the streak.
* **Automatic Progress Vault:** Verified handwritten summaries, book highlights, and voice notes are automatically compiled into a clean, searchable Revision & Progress Journal.

---

## 3. Deterministic Ledger & Edge-Case Rules

The backend must strictly enforce these rules to guarantee the invariant:
$$\text{Locked} + \text{Unlocked} + \text{Forfeited} = \text{Total Deposited}$$

1. **Missed Day (Zero Backlog + Fixed Daily Slice Forfeit):** A ₹200 deposit for 10 days creates 10 fixed ₹20 daily envelopes. Missing Day 3 permanently moves Day 3's ₹20 from `Locked` to `Forfeited`. Day 4 starts fresh with the normal daily goal and its own ₹20 envelope—**missed tasks never roll over into a backlog**, and forfeited money is never redistributed into future days.
2. **2+ Consecutive Misses (Strategy Recalibration):** Missing 2 days in a row triggers a proactive chat check-in to shrink future daily targets or update the user's procrastination diagnosis while keeping remaining ₹20 envelopes intact.
3. **Smart Downscale Rollover:** When a user accepts a Prism-approved mini-goal and completes it, ₹10 moves to `Unlocked` and the remaining ₹10 of that day's envelope rolls over into a `Buffer / Bonus Day` envelope (not forfeited).
4. **Multiple Goals Per Day (Proportional Split):** If a user sets multiple daily goals under a ₹20/day budget (e.g., 2 goals), split the daily envelope proportionally (₹10 + ₹10) so completing one goal still unlocks its share.
5. **Day Cutoff & Retry Cap:** Treat the daily reset cutoff as **3:00 AM IST** (accommodating late-night students). Cap borderline verification retries (`$60\%–84\%$`) to **1 extra check per goal per day**.

---

## 4. System Architecture & Tech Stack

### Decoupled Architecture Overview
* **Frontend (Mobile-First Web / PWA):** Next.js (App Router), TypeScript, Tailwind CSS, Framer Motion. Designed to feel like a native mobile chat app (WhatsApp meets GPay) while remaining instantly testable on desktop browsers with zero login.
* **Backend (Mobile-Ready REST API):** NestJS (TypeScript) exposing versioned REST endpoints (`/api/v1/...`) with global DTO validation (`ValidationPipe`), CORS configured for the web client, Swagger/OpenAPI docs, rate limiting, and `@nestjs/schedule` for 3:00 AM IST settlement jobs. Decoupling the backend ensures future React Native / Flutter apps require zero backend rewrites and avoids serverless timeouts during 5-layer Sarvam chains.
* **Database & ORM:** PostgreSQL (Supabase) with Prisma ORM (plus an optional lightweight local/demo fallback).
* **Deterministic Media & Caching Utilities:**
  * `sharp` (or Canvas) for deterministic `dHash` perceptual image hashing.
  * `SHA-1(text + lang + speaker)` audio cache (in-memory / storage) for `Bulbul v4 Flash` WAV clips to eliminate repeat latency and credit burn.
  * Browser `getUserMedia()` for live camera/mic capture with a file-upload fallback for judge demo testing.

---

## 5. Sarvam AI Integration Map (7 Products + 10 Indian Languages)

All Sarvam API calls must be centralized in a shared NestJS `SarvamModule` with typed request/response DTOs, retry logic, and graceful cold-start handling.

| Sarvam Product | Role in Application | Critical Engineering Constraints |
| :--- | :--- | :--- |
| **1. Sarvam 105B** | Main conversational brain, procrastination diagnosis, First-Step micro-plans, and generating 1 content-specific follow-up question. | Always use the **`-conversations`** variant for interactive chat so reasoning tokens do not exhaust `max_tokens` or add latency. |
| **2. Document AI** | Parse boring study/work PDFs for the First-Step Agent and read handwritten notebook summaries / highlighted book pages in the Proof Pipeline. | Supports printed and handwritten text across English and Indian languages. |
| **3. Clef (Decisions API — Vision)** | Visual scene authenticity and task-relevance scoring (clean desk, gym, book page, finger-count liveness). | Accessed via `POST /v2/systemone`. **Must send base64-encoded JPEGs only** (rejects remote URLs and raw video files). |
| **4. Sarvam Prism (Decisions API — Text)** | Calibrated probabilistic judge for: (a) Genuine Overload vs. Pure Avoidance (Smart Downscale), and (b) Final Escrow Verdict (`verified` / `clarify` / `rejected`). | Accessed via `POST /v2/systemone`. **Text/JSON only** (never send images to Prism—pass Clef scores + dHash + OCR + follow-up text as structured telemetry). |
| **5. Saaras v4 (STT)** | Transcribe Hinglish and regional-language voice notes for goal setup, excuses, and 10-second follow-up answers. | Native support across all 10 target Indian languages. |
| **6. Bulbul v4 Flash (TTS)** | Playable in-chat voice replies and 45-second First-Step PDF audio briefs. | Cache generated WAVs by `SHA-1` hash so demo playback is instant. |
| **7. Mayura / Sarvam Translate** | Translate UI labels, diagnosis cards, verification explanations, and Progress Vault summaries. | Must work cleanly across **10 Indian languages:** Hindi, Marathi, Tamil, Telugu, Bengali, Gujarati, Kannada, Malayalam, Punjabi, and Odia. |

**Cold-Start UX Requirement:** First hits on Sarvam APIs can take 4–10 seconds. The frontend must display step-by-step live progress inside the chat bubble (*"Checking image uniqueness..." $\rightarrow$ "Reading handwritten notes..." $\rightarrow$ "Calculating Prism score..."*).

---

## 6. Database Schema & Shared Chat Card Contract

### Core Tables (6 Tables)
1. **`sessions`**: `id`, `name`, `preferred_language` (1 of 10), `procrastination_type`, `vault_locked_inr`, `vault_unlocked_inr`, `vault_forfeited_inr`, `current_streak`, `consecutive_misses`.
2. **`goals`**: `id`, `session_id`, `title`, `category` (`reading | cleaning | fitness | study | custom`), `daily_stake_inr`, `proof_rule`, `status`.
3. **`daily_envelopes`**: `id`, `goal_id`, `date_ist`, `amount_inr`, `status` (`locked | unlocked | partial_downscale | forfeited | rolled_over`).
4. **`messages`**: `id`, `session_id`, `role` (`user | assistant`), `text`, `audio_url`, `card_type`, `card_payload_json`, `created_at`.
5. **`proof_submissions`**: `id`, `goal_id`, `envelope_id`, `image_dhash`, `extracted_text`, `clef_scores_json`, `followup_question`, `followup_answer`, `retry_count`, `prism_verdict_json`, `final_status` (`verified | clarify | rejected`).
6. **`vault_ledger` & `progress_vault`**:
   * `vault_ledger`: Timestamped, hash-chained entries for every ₹20 unlock, ₹10 downscale unlock, ₹10 rollover, or ₹20 forfeit.
   * `progress_vault`: Clean, searchable revision/progress cards auto-extracted from verified proofs.

### Standardized Chat Card Contract
Every backend chat/action response returns a uniform `ChatMessage` DTO containing a `cardType` (`diagnosis | first_step | downscale | proof_request | verification_result | recalibrate`) and a typed `cardPayload`. The frontend renders inline interactive cards directly inside the chat stream based on `cardType`.

---

## 7. UI/UX Requirements & Zero-Login Judge Demo Mode

**Visual Style:** Clean, minimalist, modern light/warm-neutral chat interface with crisp typography and subtle animations (no noisy dark gambling/gaming UI).

### 3 Clean Views (Single-Page Layout)
1. **Main Chat Workspace (Center):**
   * **Top Sticky Vault Strip:** Locked balance, Unlocked reward, Forfeited amount, Streak counter, 10-Language Switcher dropdown, and Demo Presets trigger.
   * **Rich Chat Stream:** Conversational bubbles + inline interactive cards (Diagnosis Card, First-Step Starter Card with audio player, Smart Downscale Card, Proof Verification Card with thumbnail, live Prism confidence bar, and green `Verified +₹20` / red `Rejected` stamp).
   * **Bottom Input Bar:** Text input + Mic button (Saaras voice note) + Camera/File upload icon (Proof photo or PDF).
2. **Side Drawer — Vault Ledger & Goals:** Active goals, daily envelope breakdown, and hash-chained ledger history.
3. **Side Drawer — Progress Vault:** Searchable journal of verified handwritten notes and book highlights.

### Mandatory: 60-Second Zero-Login Judge Demo Mode
The landing screen opens directly into the chat (no login wall) with a prominent **"Try Live Demo"** bar offering 4 one-click bundled scenarios:
1. **Stuck on Boring PDF (First-Step Agent):** Drops a sample chapter PDF $\rightarrow$ outputs a 30–45s regional audio brief + 3-step micro-task.
2. **Genuine Excuse (Smart Downscale):** Sends *"Kal exam hai, 10 page nahi ho payenge"* $\rightarrow$ Prism detects Genuine Overload and offers a 2-page mini-goal (₹10 unlock + ₹10 rollover).
3. **Valid Handwritten Summary (+₹20 Unlock):** Submits a bundled real handwritten notebook photo $\rightarrow$ Document AI reads it $\rightarrow$ asks 1 specific follow-up $\rightarrow$ judge replies $\rightarrow$ Prism $\ge 85\%$ $\rightarrow$ +₹20 unlocks.
4. **Fake / Recycled Photo Attempt (Caught!):** Uploads an unrelated or duplicate image $\rightarrow$ `dHash` / `Clef` + `Prism` immediately reject it with an exact reason.

---

## 8. Vertical (Feature-Wise) Team Ownership

Each developer owns complete end-to-end vertical slices (NestJS module + Next.js UI components + unit tests + evals). Both developers pair briefly in Phase 0 on shared TypeScript types, Prisma schema, and the base `SarvamModule`.

* **Developer 1 — Conversation, Coaching & Voice/Indic Slice:**
  * **Backend:** `ChatModule`, `DiagnosisService`, `FirstStepModule`, `DownscaleModule`, `VoiceAndLangModule` (Saaras, Bulbul SHA-1 cache, Mayura 10 languages).
  * **Frontend:** Main Chat Stream shell, Bottom Input Bar (Text + Mic + PDF drop), Diagnosis Card, First-Step Starter Card (audio player), Smart Downscale Card, 10-Language Switcher, step-by-step cold-start status indicators.
  * **Tests & Evals:** Unit tests for diagnosis/first-step formatting; **Eval Suite A** (Prism Overload vs. Avoidance, 6+ cases); **Eval Suite B** (10-Language Smoke Test for Mayura + Bulbul + Saaras).
* **Developer 2 — Anti-Cheat Proof, Vault Ledger & Demo Slice:**
  * **Backend:** `ProofModule` (Sharp dHash, Clef, Document AI, Layer 4 follow-ups, Prism Verdict Gate), `VaultModule` (₹200 ledger, `daily_envelopes`, 3:00 AM forfeit/rollover cron, 2-day miss recalibration), `ProgressVaultModule`, `DemoPresetsModule`.
  * **Frontend:** Sticky Vault Bar (animated balances/streak), Live Camera/Proof Upload Modal, Inline Verification Card (live Prism confidence bars + 1–2 follow-up UI), Vault Ledger Drawer, Progress Vault Drawer, 4-Scenario Zero-Login Judge Demo Bar.
  * **Tests & Evals:** Unit tests for `dHash` duplicate rejection and ₹200 ledger invariants/edge cases; **Eval Suite C** (Anti-Cheat Accuracy Suite, 10–12 cases targeting $0\%$ false unlocks).

---

## 9. Phased Execution Plan (With Integrated Tests & Evals)

### Phase 0: Shared Foundation & Live Deployment Skeleton
* **Build (Both Devs):** Set up decoupled Next.js + NestJS monorepo, shared TypeScript contracts, Prisma schema (6 tables), and base `SarvamModule`. Deploy Next.js (Vercel) and NestJS (HTTPS host with CORS + Swagger) immediately.
* **Verification Gate:** Frontend reaches NestJS `/health` over HTTPS with zero CORS errors; live smoke script confirms connectivity to all 7 Sarvam APIs.

### Phase 1: Core Vertical Slices (End-to-End Happy Path)
* **Build:**
  * *Dev 1:* Conversational goal setup, 3–4 turn Procrastination Diagnosis, Diagnosis Card UI, Chat Stream shell.
  * *Dev 2:* Simulated ₹200 Vault & `daily_envelopes` generator, camera/file proof upload, Layers 1–3 (`dHash` + `Clef` + `Document AI`) + Layer 5 (`Prism` gate), inline Verification Card, Vault Bar unlock animation.
* **Verification Gate:** Jest unit tests pass for ledger invariants (forfeit, rollover, multi-goal split) and `dHash` duplicate rejection; 1 full browser flow works end-to-end (Goal $\rightarrow$ Valid Proof $\rightarrow$ Prism $\ge 85\%$ $\rightarrow$ +₹20 Unlock).

### Phase 2: X-Factors, Adaptive Follow-Ups & Multilingual Voice
* **Build:**
  * *Dev 1:* Proactive First-Step Agent (PDF $\rightarrow$ micro-steps + cached Bulbul audio), Smart Downscale (Prism overload vs. avoidance), full 10-language Voice/Translation layer.
  * *Dev 2:* Layer 4 adaptive follow-up cross-check (1 default question + max 1 borderline retry), 2-day consecutive miss recalibration, Vault Ledger Drawer, Progress Vault Drawer.
* **Verification Gate (Automated Evals v1):** Run Eval Suite A (Overload vs. Avoidance), Eval Suite B (all 10 Indian languages), and Eval Suite C (10–12 anti-cheat cases verifying $0\%$ false unlocks on fake/duplicate proofs).

### Phase 3: Judge Demo Mode, UX Polish & Reliability Hardening
* **Build:**
  * *Dev 2:* Implement the Zero-Login 60-Second Judge Demo Bar with all 4 bundled scenarios and real sample images/PDFs.
  * *Dev 1:* Add step-by-step live status indicators to mask cold-start latency, verify mobile/PWA camera & mic permissions over HTTPS, and pre-warm cached demo audio.
* **Verification Gate:** Freeze production `/evals` benchmark results into a JSON report for the README; verify all 4 demo presets on both Desktop Chrome and a real Mobile browser with zero unhandled errors.

### Phase 4: Submission Package & Proof of Rigor
* **Build (Both Devs):** Finalize `README.md` (problem, architecture diagram, 7 Sarvam products table, Swagger reference, `/evals` pass metrics, local setup steps), record a crisp 90-second demo video, submit the Sarvam product feedback form, update leaderboard to `Shipped`, and submit the official Discord final form.