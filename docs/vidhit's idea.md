# **Product & Architecture Specification — Multi-Workspace Anti-Procrastination Accountability Agent** 

**Document Version:** v2.1 (Final Consolidated Blueprint) **Hackathon:** Sarvam AI Year-End Hackathon (Dec 25 –  Dec 30, 2026) **Track:** Resolution 05 — _Stop Procrastinating_ ( _"Build  an agent that gets everyday tasks done for you"_ ) 

**Target Audience:** Indian students, developers, and  young professionals 

**Working Name Options:  PakkaKar** , **KadamAI** , **NiyamChat** ,  ya **Sankalp** 

## **1. Executive Summary** 

Yeh ek **Notes-app style, multi-workspace AI accountability  platform** hai jo generic chatbots aur easily-fakeable to-do checklists ko replace karta hai. 

Har goal (jaise _Gym Consistency_ , _Daily Book Reading_ ,  ya _Room Cleaning_ ) apna ek **alag isolated chat session** hota hai — bilkul Notes app  ke alag-alag notes ki tarah. Har session ka apna alag context, detailed action plan, dedicated checklist, live countdown timer, aur alag se allocated micro-stake (e.g., ₹200 for Gym, ₹150 for Books) hota hai. 

Iske andar AI sirf blind motivation nahi deta, balki 4 strict engineering layers chalata hai: 

1. **Practicality Gate:** Unrealistic goals ko onboarding  par hi reject karta hai aur realistic plan banata hai. 

2. **Full-Context Interactive Workspace:** Split-pane UI  jahan chat mein rich interactive widgets hote hain aur side panel mein live checklist + countdown timer sync rehta hai. 

3. **Strict 3-Stage Sequential Proof Verification:** Fake/irrelevant  photos Stage 1 par hi reject hoti hain; valid photos par image-grounded 1–2 questions pooche jaate hain; aur final **Confidence Score** ke base par reward unlock ya  hold hota hai. 

4. **Proactive First-Step Helper:** Jab user stuck ho, toh  AI task ka pehla 15–20% khud solve karke inertia todta hai. 

## **2. Core Problems Solved** 

- **Mixed Context Chaos:** Single-chat AI apps mein agar  user Gym, Books, aur Coding sab ek hi chat mein track kare toh LLM ka context mix ho jaata hai aur tracking messy ho jaati hai. 

- **Fake Checkboxes & Zero Friction:** Normal habit apps mein bina kaam kiye tick lagana aasan hai. 

- **Unrealistic Goal Setting ("LLM Yes-Man" Problem):** Normal LLMs har goal par _"Great goal!"_ bol dete hain, bhale hi wo practically impossible  ho — jisse user 3 din mein burnout hokar quit kar deta hai. 

- **Western App Mismatch:** Global accountability apps credit  cards aur $15–$20 (₹1,300+) ke harsh fines use karti hain. Indian users ke liye per-goal chhota micro-stake (₹100–₹200 lock karke roz ₹10–₹20 wapas earn karna) zyada natural aur sustainable hai. 

- **Raw Chat Fatigue:** Plain text paragraphs user ko engage  nahi rakhte — execution ke liye live checklists, countdown urgency, aur interactive proof widgets zaroori hain. 

## **3. Core Architecture: Multi-Session Isolation (Notes-App Model)** 

Har goal/project ek **independent workspace object** hai.  Left sidebar mein kisi bhi goal par click karne par poora workspace us specific goal par switch ho jaata hai: 

|**Isolated Component**|**Example: Session A**<br>**(Gym)**|**Example: Session B**<br>**(Book Reading)**|
|---|---|---|
|**Chat & LLM Context**|Sirf Gym workouts, form,<br>soreness, aur routine ka<br>context|Sirf Book chapters,<br>highlights, summaries, aur<br>reading speed ka context|
|**Money Allocation**|₹200 dedicated stake<br>(₹20/day unlock)|₹150 dedicated stake<br>(₹15/day unlock)|
||10-day beginner strength|10-day reading schedule|
|**Detailed Plan & Checklist**|schedule + daily exercise<br>checklist|(10 pages/day) + summary<br>checklist|



|**Countdown Timer**|Today's gym proof deadline<br>( `03h 12m left`)|Today's reading proof<br>deadline ( `05h 40m left`)|
|---|---|---|
|**Proof History & Vault**|Verified gym clips/photos +<br>form feedback logs|Verified handwritten notes +<br>auto-compiled book<br>summary vault|



● 

**Global Wallet Summary (Top of Sidebar):** Saare sessions  ka combined overview ek jagah dikhta hai — _Total Allocated across Goals_ , _Total  Unlocked_ , aur _Total Held/At Risk_ — jabki har goal ka paisa andar strictly alag track hota hai. 

- **<mark>`+ New Goal Session`</mark> Button:** User kabhi bhi naya goal  chat start kar sakta hai bina purane goals ko disturb kiye. 

## **4. UI Layout & Interactive Experience (3-Pane Workspace)** 

App ek clean, minimalist, modern productivity workspace jaisa dikhega (no gambling/casino UI, no cluttered SaaS dashboards): 

None +----------------------+---------------------------------------+--------------------------+ | PANE 1: GOAL NOTES   | PANE 2: INTERACTIVE GOAL CHAT         | PANE 3: LIVE EXECUTION    | | (Session Switcher)   | (Isolated Context for Active Goal)    | (Synced Status & Urgency) | +----------------------+---------------------------------------+--------------------------+ | Global Wallet: ₹350  | [Active Goal Header + Lang Switcher]  | PRACTICALITY SCORE: 86%   | | [+ New Goal Session] |                                       | | |                      | Chat Stream with Interactive Widgets: | COUNTDOWN TIMER | | > Gym Routine        |  - Practicality Score Meter Card      | [ 02h : 14m : 32s LEFT ]  | |   ₹200 | 2/5 | 2h    |  - Embedded Actionable Checklist      | "Prove task ya ₹20 hold"  | |                      |  - First-Step Starter + Audio Brief   | | 

|   Book Reading       |  - Inline Proof Uploader (Img/Text)   | TODAY'S CHECKLIST (2/5)   | |   ₹150 | 1/3 | 5h    |  - 3-Stage Verification Stepper       | [x] Warmup & Mobility     | |                      |  - Confidence Score Gauge (0-100%)    | [x] Bench Press 3x10      | |   Room Cleanup       |                                       | [ ] Proof: Form & Log     | |   ₹100 | 0/2 | 4h    | [Text Input] [Mic/Voice] [Upload]     | | |                      |                                       | SESSION VAULT (GYM)       | |                      |                                       | Locked: ₹160 | Won: ₹40   | |                      |                                       | Held by AI: ₹0 | |                      |                                       | [View Progress Vault]     | +----------------------+---------------------------------------+--------------------------+ 

_(Mobile aur chhoti laptop screens par Pane 1 aur Pane 3 clean slide-over drawers/tabs ban jayenge.)_ 

### **Pane-by-Pane Responsibilities** 

- **Pane 1 — Goal Sessions List (Left Rail):** Bilkul Notes  app ki tarah har active goal ek clickable card hai — dikhata hai Goal Title, Allocated ₹, Checklist completion ( <mark>`2/5` )</mark> , aur live urgency dot. 

- **Pane 2 — Full-Context Chat & Interactive Widgets (Center):** 

   - LLM ko har message ke saath **selected session ka poora  state** (detailed plan, checklist status, remaining time, vault balance, pichhle proofs) inject hota hai. 

   - User kabhi bhi cross-questioning aur help le sakta hai ( _"Ye 2nd checklist item kaise karu?"_ , _"Kis type ki photo chalegi?"_ , _"Mere  paas sirf 15 min hain, shortcut plan do"_ ). 

   - Plain text walls ki jagah **embedded interactive UI  cards** render hote hain (Checklist items, Countdown pill, Proof Dropzone, Verification Stepper, Confidence Bar). 

- **Pane 3 — Live Execution & Urgency Panel (Right):** 

   - **Live Checklist Counter:** Exact count ( <mark>`X / Y Done` )</mark> aur  har task ka live status 

      - ( <mark>`Pending` ,</mark> <mark>`In Verification` ,</mark> <mark>`Verified` ,</mark> <mark>`Reward Held` ,</mark> <mark>`Forfeited` )</mark> . 

   - **Dynamic Countdown Timer:** Real-time countdown showing  task prove karne ke liye kitna waqt bacha hai. Task complete hote hi automatically next task ya next day ke cutoff par update ho jaata hai. 

- **Session Vault & Progress Journal:** Is specific goal ka locked/unlocked/held paisa aur verified proofs se auto-generated revision/progress log. 

## **5. End-to-End Functional Workflows** 

### **Flow A: New Goal Onboarding & Practicality Gate** 

Jab user <mark>`+ New Goal Session`</mark> click karta hai, toh LLM  blind approval nahi deta — ek strict 3-step flow chalta hai: 

1. **Structured Discovery:** Chat step-by-step 4 concrete  cheezein poochta hai: 

   - **Goal:** Exactly kya achieve karna hai? 

   - **Timeframe:** Kitne din/hafton ka target hai? 

   - **Daily Dedication:** Roz realistically kitna time de  sakte ho? 

   - **Money Allocation:** Is specific session ke liye kitna  simulated stake lock karna hai (e.g., ₹200)? 

2. **Practicality Score Gate (** **<mark>`Sarvam Prism`</mark> +** **<mark>`Sarvam 105B` )</mark> :** 

   - System **Practicality Score (0–100%)** calculate karta  hai aur chat mein **Practicality Meter Card** dikhata hai. 

   - **Score < 50% (Unrealistic) → Hard Reject:** Example: _"1 mahine mein gym karke Khali jaisi body bana do"_ → AI seedha mana karta hai  ( _"Practicality: 12% — Biologically impossible in 30 days"_ ) aur realistic  counter-proposal deta hai ( _"30 din mein 45 min/day ke saath 20-workout streak aur beginner strength baseline set karein?"_ ). 

   - **Score ≥ 50% (Realistic) → Lock & Generate:** AI ek **comprehensive,  detailed plan** generate karta hai, use daily actionable checklist  mein todta hai, session ka stake lock karta hai, aur Pane 3 ka live countdown timer start kar deta hai. 

### **Flow B: Active Execution, Cross-Questioning & First-Step Helper** 

- User jab bhi chat mein doubt pooche ya procrastinate kare ( _"Aaj book padhne ka mann nahi ho raha"_ ya _"Is exercise ka form nahi aata"_ ): 

   - **First-Step Kickstart:** AI task ka pehla 15–20% khud  solve kar deta hai (e.g., boring PDF ka 45-second regional audio brief bana dena via <mark>`Document AI`</mark> + <mark>`Bulbul` ,</mark> ya 5-minute ka micro-starter checklist create  kar dena). 

   - **Smart Downscale (** **<mark>`Sarvam Prism` )</mark> :** Agar user genuine  overload bataye (fever, exam, travel), toh Prism _Genuine Overload vs. Pure  Avoidance_ score nikalta hai. Genuine case mein goal temporarily shrink karke partial reward unlock (e.g., ₹20 → ₹10) offer karta hai taaki streak na toote. 

### **Flow C: Strict 3-Stage Sequential Proof Verification Pipeline** 

Proof upload, visual check, cross-questioning, aur final verdict **strictly alag sequential stages** mein chalenge — kabhi mix nahi honge: 

#### **Stage 1: Image / Proof Triage & Instant Reject Gate** 

- User chat ya side panel se task select karke proof submit karta hai (Photo / Text / Both). 

- Backend deterministically + visually verify karta hai: 

   - **Duplicate Hash (** **<mark>`dHash` )</mark> :** Purani ya repeated photo turant  block. 

   - **Visual Practicality (** **<mark>`Clef`</mark> — Vision Decisions API):** Base64 image ko goal aur checklist item ke against score karta hai. 

   - **OCR / Handwriting (** **<mark>`Document AI` )</mark> :** Agar task study/book/notes  ka hai toh handwritten summary ya highlighted text extract karta hai. 

- **Gate Decision:** 

   - **Impractical / Irrelevant / Fake Image** (jaise _Gym_ ke  task mein _book_ ya _blank desk_ ki photo bhej di, ya recycled image upload ki)  → **INSTANT HARD REJECT.** Koi follow-up question nahi poocha jayega. Chat mein red rejection card aata hai aur timer chalta rehta hai. 

   - **Practical & Valid Image** → Stage 1 **PASS** hota hai. System  image se concrete visual/text context extract karke Stage 2 mein bhejta hai. 

**Stage 2: Image-Grounded Cross-Questioning (Max 1–2 Questions)** 

   - Stage 1 pass hone ke **baad hi** <mark>`Sarvam 105B`</mark> us exact  photo ke analysis ke base par **1 ya maximum 2 specific context questions** poochta hai: 

         - _Gym photo example:_ **"Photo mein jo cable/bench exercise  dikh rahi hai, iska exact naam kya hai, kitne sets/reps kiye, aur iska proper form 2 lines mein explain karo."** 

         - _Book/Notes photo example:_ **"Page par jo 2nd point highlight/likha  hai, uska main concept apni language mein batao."** 

   - User text ya voice note ( <mark>`Saaras` )</mark> ke through exact  context explain karta hai. 

- **Stage 3: Context Evaluation, Confidence Score & Conditional Reward Unlock** 

   - Backend **<mark>`Sarvam Prism`</mark>** ko teen cheezein structured JSON  mein bhejta hai: 

         - Original Task Requirement 

         - Stage 1 Visual / OCR Findings 

         - Stage 2 User ke Context Answers 

   - System ek transparent **Confidence Score (0–100%)** return  karta hai aur chat mein 

      - **Confidence Gauge Card** render hota hai: 

         - **High Confidence (≥ 80%) → Reward Unlocked:** 

            - Session vault se aaj ka reward share (e.g., <mark>`+₹20` )</mark> unlock hota hai. 

            - Pane 3 ka checklist item automatically **Verified/Done** mark hota hai aur countdown timer agle task/din par update ho jaata hai. 

   - Verified summary/log automatically session ke **Progress Vault** mein save ho jaata hai. 

- **Low Confidence (< 80%) → Reward Held Back:** 

   - AI reward **apne paas hold rakhta hai** (unlock nahi karta). 

   - Clear reason show karta hai (e.g., _"Confidence 46%:  Photo mein lat_ 

      - _pulldown machine dikh rahi hai, par tumne bicep curl explain kiya"_ ). 

   - Jab tak countdown timer bacha hai, user fresh valid proof ya exact clarification de sakta hai; timer expire hone par us din ka share forfeit ho jaata hai. 

## **6. Technical Architecture & State Machine** 

### **Per-Session Backend State Machine** 

Har <mark>`goal`</mark> `_` <mark>`session`</mark> independently apni state track karta  hai: 

None [1. ONBOARDING_DISCOVERY]  -> Collect Goal, Timeframe, Daily Hours, Allocated Stake | v [2. PRACTICALITY_GATE]     -> Prism + 105B Practicality Score (0-100%) |-- (< 50%)  --> REJECT + Propose Realistic Counter-Goal (loop back) |-- (>= 50%) --> Generate Plan + Checklist + Lock Stake + Start Timer v [3. ACTIVE_WORKSPACE]      -> Isolated Context Chat (Q&A, Help, First-Step, Downscale) |                + Pane 3 Synced (Checklist Counter + Live Countdown) v [4. PROOF_STAGE_1_TRIAGE]  -> Upload Photo/Text -> dHash + Clef (Vision) + Doc AI |-- (Invalid)--> INSTANT REJECT (Stay in State 3, Timer keeps running) |-- (Valid)  --> Save Visual/OCR Context -> Move to State 5 v [5. PROOF_STAGE_2_ASK]     -> 105B asks 1-2 image-grounded context questions |                User replies via Text or Saaras Voice v [6. PROOF_STAGE_3_VERDICT] -> Prism computes Confidence Score (0-100%) |-- (>= 80%) --> UNLOCK REWARD (+₹20) + Check off Pane 3 + Save Progress |-- (< 80%)  --> HOLD REWARD + Show Gap Reason (Retry if timer left) 

### **Sarvam AI Product Stack (7 Products + 10 Indian Languages)** 

|**Sarvam Product**|**Role in System**|**Engineering**<br>**Implementation Note**|
|---|---|---|
|**`Sarvam 105B`**<br>**( ****`-conversations`)**|Goal discovery, realistic<br>plan generation, full-context<br>cross-questioning,<br>First-Step starters, aur<br>Stage 2 ke image-specific<br>1–2 questions.|Fast interactive responses<br>ke liye `-conversations`<br>variant use karna taaki<br>reasoning tokens latency na<br>badhayein.|
|**`Clef` (Decisions API —**<br>**Vision)**|**Stage 1 Triage Gate:**<br>Base64 image ko goal ke<br>against score karna<br>(practical/relevant vs.<br>fake/irrelevant).|Images ko hamesha<br>**Base64 JPEG**format mein<br>bhejna (raw video ya<br>external URL unsupported).|
|**`Document AI` (Sarvam**<br>**Vision)**|**Stage 1 OCR + First-Step**<br>**Helper:**Handwritten<br>notebook summaries,<br>highlighted book pages, aur<br>study PDFs extract karna.|Stage 2 questions exact<br>extracted text par grounded<br>rahenge.|
|**`Sarvam Prism` (Decisions**<br>**API — Text)**|**3 Strict Numeric Gates:**<br>(1) Onboarding Practicality<br>Score, (2) Genuine<br>Overload vs. Avoidance, (3)<br>Stage 3 Final Confidence<br>Score (Unlock vs. Hold).|Text-only model hai;<br>hamesha structured JSON<br>telemetry dena. High speed<br>+ ₹0 output token cost.|
|**`Saaras v4` (STT)**|Hinglish/regional voice<br>messages — goal setup,<br>chat doubts, aur Stage 2 ke|10+ Indian languages<br>natively supported.|



||spoken context answers ke<br>liye.||
|---|---|---|
|**`Bulbul v4 Flash` (TTS)**|Playable audio briefs<br>(First-Step Agent) aur crisp<br>voice nudges inside chat<br>bubbles.|Generated WAVs ko SHA-1<br>hash se cache karna taaki<br>repeat plays instant aur<br>zero-cost hon.|
|**`Mayura / Sarvam`**<br>**`Translate`**|Dynamic UI, plans,<br>verification explanations,<br>aur progress cards across<br>**10 Indian languages**(+20<br>leaderboard points).|Hindi, Marathi, Tamil,<br>Telugu, Bengali, Gujarati,<br>Kannada, Malayalam,<br>Punjabi, Odia.|



### **Recommended Tech Stack** 

- **Frontend:** Next.js (App Router) + TypeScript + Tailwind  CSS + Framer Motion (deployed live on Vercel). 

- **Backend:** Next.js API Routes (single monorepo, zero  CORS friction). 

- **Database:** Supabase (PostgreSQL) ya SQLite/Prisma (with  instant zero-login seeded demo state). 

- **Deterministic Anti-Cheat:** Lightweight JS/TS <mark>`dHash`</mark> image fingerprinting + strict server-side timer & ledger math. 

## **7. Multi-Session Database Schema (6 Clean Tables)** 

Har table <mark>`goal`</mark> `_` <mark>`session`</mark> `_` <mark>`id`</mark> par partitioned hai taaki  data aur LLM context kabhi leak ya mix na ho: 

1. **<mark>`goal`</mark>** **`_`** **<mark>`sessions`</mark>** (Har "Note" / Workspace): 

   - `id` , <mark>`title` ,</mark> <mark>`category`</mark> ( <mark>`gym | reading | cleaning | study  | custom` )</mark> , 

      - <mark>`status`</mark> ( <mark>`onboarding | active | completed` )</mark> , <mark>`active`</mark> `_` <mark>`state` ,</mark> 

      - <mark>`practicality`</mark> `_` <mark>`score` ,</mark> <mark>`plan`</mark> `_` <mark>`json` ,</mark> <mark>`allocated`</mark> `_` <mark>`inr` ,</mark> <mark>`unlocked`</mark> `_` <mark>`inr` ,</mark> 

      - <mark>`held`</mark> `_` <mark>`inr` ,</mark> <mark>`forfeited`</mark> `_` <mark>`inr` ,</mark> <mark>`daily`</mark> `_` <mark>`stake`</mark> `_` <mark>`inr` ,</mark> <mark>`daily`</mark> `_` <mark>`deadline`</mark> `_` <mark>`at` ,</mark> 

      - <mark>`preferred`</mark> `_` <mark>`language` ,</mark> <mark>`created`</mark> `_` <mark>`at` .</mark> 

2. **<mark>`checklist`</mark>** **`_`** **<mark>`items`</mark>** (Per-Session Tasks): 

   - `id` , <mark>`goal`</mark> `_` <mark>`session`</mark> `_` <mark>`id` ,</mark> <mark>`day`</mark> `_` <mark>`number` ,</mark> <mark>`title` ,</mark> <mark>`proof`</mark> `_` <mark>`requirement` ,</mark> <mark>`status`</mark> ( <mark>`pending | verifying | verified | held | forfeited` )</mark> , <mark>`due`</mark> `_` <mark>`at` .</mark> 

3. **<mark>`session`</mark>** **`_`** **<mark>`messages`</mark>** (Strictly Isolated Chat History): 

   - `id` , <mark>`goal`</mark> `_` <mark>`session`</mark> `_` <mark>`id` ,</mark> <mark>`role`</mark> ( <mark>`user | assistant` )</mark> , <mark>`content` ,</mark> <mark>`audio`</mark> `_` <mark>`url` ,</mark> 

      - <mark>`widget`</mark> `_` <mark>`type`</mark> ( <mark>`practicality`</mark> `_` <mark>`card | plan`</mark> `_` <mark>`checklist |  first`</mark> `_` <mark>`step | proof`</mark> `_` <mark>`upload | stage`</mark> `_` <mark>`stepper | confidence`</mark> `_` <mark>`verdict` )</mark> , <mark>`widget`</mark> `_` <mark>`payload`</mark> `_` <mark>`json` ,</mark> <mark>`created`</mark> `_` <mark>`at` .</mark> 

4. **<mark>`proof`</mark>** **`_`** **<mark>`attempts`</mark>** (3-Stage Audit Record): 

   - `id` , <mark>`goal`</mark> `_` <mark>`session`</mark> `_` <mark>`id` ,</mark> <mark>`checklist`</mark> `_` <mark>`item`</mark> `_` <mark>`id` ,</mark> <mark>`image`</mark> `_` <mark>`dhash` ,</mark> 

      - <mark>`stage1`</mark> `_` <mark>`clef`</mark> `_` <mark>`json` ,</mark> <mark>`stage1`</mark> `_` <mark>`ocr`</mark> `_` <mark>`text` ,</mark> <mark>`stage1`</mark> `_` <mark>`passed` ,</mark> 

      - <mark>`stage2`</mark> `_` <mark>`questions`</mark> `_` <mark>`json` ,</mark> <mark>`stage2`</mark> `_` <mark>`user`</mark> `_` <mark>`answers`</mark> `_` <mark>`json` ,</mark> 

      - <mark>`stage3`</mark> `_` <mark>`confidence`</mark> `_` <mark>`score` ,</mark> <mark>`stage3`</mark> `_` <mark>`verdict`</mark> ( <mark>`unlocked  | held | rejected` )</mark> , <mark>`created`</mark> `_` <mark>`at` .</mark> 

5. **<mark>`vault`</mark>** **`_`** **<mark>`ledger`</mark>** (Tamper-Evident Money Log): 

   - `id` , <mark>`goal`</mark> `_` <mark>`session`</mark> `_` <mark>`id` ,</mark> <mark>`event`</mark> `_` <mark>`type`</mark> ( <mark>`allocate | unlock  | hold | forfeit | downscale`</mark> `_` <mark>`unlock` )</mark> , <mark>`amount`</mark> `_` <mark>`inr` ,</mark> <mark>`reason` ,</mark> <mark>`prev`</mark> `_` <mark>`hash` ,</mark> <mark>`entry`</mark> `_` <mark>`hash` ,</mark> <mark>`created`</mark> `_` <mark>`at` .</mark> 

6. **<mark>`progress`</mark>** **`_`** **<mark>`vault`</mark>** (Auto-Compiled Knowledge/History): 

○ `id` , <mark>`goal`</mark> `_` <mark>`session`</mark> `_` <mark>`id` ,</mark> <mark>`proof`</mark> `_` <mark>`attempt`</mark> `_` <mark>`id` ,</mark> <mark>`summary`</mark> `_` <mark>`title` ,</mark> 

<mark>`extracted`</mark> `_` <mark>`insights` ,</mark> <mark>`created`</mark> `_` <mark>`at` .</mark> 

## **8. Zero-Login Judge Demo Mode (Pre-Loaded Notes Workspace)** 

Live Vercel URL kholte hi bina login ke judges ko left sidebar mein **3 pre-loaded isolated** 

**sessions** dikhenge — 60 seconds mein poora product  verify karne ke liye: 

1. **Session 1 —** **<mark>`Gym Consistency`</mark> (₹200 Allocated | 2/5  Checklist Done | Live Countdown Running):** 

   - _1-Click Demo A (Stage 1 Instant Reject):_ Upload a **Book photo** for a Gym task → <mark>`Clef`</mark> immediately rejects at Stage 1 without asking  any question. 

   - _1-Click Demo B (Full 3-Stage Pass):_ Upload a **Real  Gym photo** → Stage 1 passes → Stage 2 asks exact exercise name & form → Judge submits answer → Stage 3 <mark>`Prism`</mark> scores **92% Confidence** → **+₹20 Unlocked** & checklist updates live. 

   - _1-Click Demo C (Stage 3 Low Confidence Hold):_ Upload  valid gym photo, par galat exercise explain karo → **44% Confidence → Reward  Held Back** . 

2. **Session 2 —** **<mark>`Daily Book Reading`</mark> (₹150 Allocated | Separate  Context & Vault):** 

   - Judges click karke turant verify kar sakte hain ki chat history, checklist, timer, aur vault balance Gym session se 100% isolated hain. 

   - Includes **First-Step Agent** demo (PDF → 30-sec audio  brief) aur **Handwritten Summary** ( <mark>`Document AI` )</mark> verification flow. 

3. **Session 3 —** **<mark>`+ Test Unrealistic Goal`</mark> (1-Click Practicality  Rejection):** 

- Pre-fills _"1 mahine mein gym karke Khali bana do"_ → AI shows **Practicality Score: 12% (Rejected)** aur realistic 30-day plan suggest  karta hai. 

## **9. Remaining Sprint Plan (Dec 27 Night – Dec 29 Cutoff)** 

**Hard Cutoff:** Dec 30, 12:00 AM IST ( **Dec 29 night 9:00  PM IST** internal submission target). 

- **Team Split:** 

   - **Dev A (Backend, State Machine & Sarvam Pipeline):** Multi-session DB schema, Practicality Gate API, Isolated Context Chat API, 3-Stage Proof Pipeline ( <mark>`dHash`</mark> + <mark>`Clef`</mark> + <mark>`Document AI`</mark> + <mark>`105B`</mark> + <mark>`Prism` )</mark> , <mark>`Saaras` /</mark> <mark>`Bulbul` /</mark> <mark>`Mayura`</mark> integration, aur <mark>`/evals`</mark> test script. 

   - **Dev B (3-Pane Frontend UI & Demo Flow):** Notes-style  Left Sidebar, Center Interactive Chat + Inline Widgets, Right Live Checklist + Countdown Timer + Session Vault, Voice/Camera widgets, 10-language switcher, Demo Presets, aur 90-second demo video. 

- **Timeline:** 

   - **Tonight (Dec 27 Night):** Lock schema + 3-Pane layout  shell + Session Switcher working with isolated state; wire Practicality Gate + Stage 1 ( <mark>`Clef` /</mark> <mark>`dHash` )</mark> . Push commit to maintain daily streak. 

   - **Day 1 (Dec 28 — Core Build Day):** Complete full 3-Stage  Proof Pipeline (Stage 1 Instant Reject → Stage 2 1–2 Questions → Stage 3 Prism Confidence → Unlock/Hold), sync Pane 3 Live Checklist + Countdown Timer, add First-Step Helper + 10 Indian languages <mark>(</mark> <mark>`Mayura`</mark> + <mark>`Bulbul`</mark> + <mark>`Saaras` )</mark> .  Submit **"Building"** leaderboard update + social posts. 

   - **Day 2 (Dec 29 — Polish, Evals & Ship):** 

      - Wire the 3 zero-login Judge Demo presets + verify <mark>`/evals`</mark> suite (0% false unlock on mismatched/duplicate images, Practicality Gate reject accuracy, 10-language smoke check). 

      - Finalize <mark>`README.md`</mark> (architecture diagram, Sarvam products  table, <mark>`/evals`</mark> results, setup steps). 

      - Record crisp **90-second demo video** showing: Multi-session  switching → Unrealistic Goal Rejection → Stage 1 Instant Reject → Full 3-Stage Pass (+₹20 Unlock) → Voice/Language switch. 

      - Fill Sarvam product feedback form (+10 pts), submit **"Shipped"** leaderboard update, and complete official Discord final submission form by **9:00 PM IST** . 

## **10. Hackathon Scoring Alignment Checklist** 

- **Does It Work (0–10):** Zero-login live Vercel app with  3 pre-loaded demo sessions and 

   - working end-to-end 3-stage pipeline. 

- **Sarvam Depth (0–10 + Uncapped Pts):** 7 Sarvam products genuinely orchestrating distinct roles ( <mark>`105B` ,</mark> <mark>`Clef` ,</mark> <mark>`Document AI` ,</mark> <mark>`Prism` ,</mark> <mark>`Saaras` ,</mark> <mark>`Bulbul` ,</mark> <mark>`Mayura` )</mark> . 

- **Usefulness (0–10):** Solves real multi-goal procrastination  with isolated workspaces, realistic planning, First-Step help, and micro-stake enforcement. 

- **Originality (0–10):** Notes-app multi-session isolation  + Practicality Hard-Reject Gate + Strict 3-Stage Image-Grounded Verification + Conditional Reward Hold. 

- **Polish & Bonus Points:** 10 working Indian languages (+20 pts), daily GitHub commits, <mark>`/evals`</mark> automated proof metrics, clean README (+5 pts),  live URL (+10 pts), 90-sec demo video (+10 pts), feedback form (+10 pts), and daily social posts. 

