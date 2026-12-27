# PakkaKar mascot and agent presence

**Recommendation — Bhai (भाई).** A folded cloth index tab from a study ledger. It opens the page, notices when you need a smaller step, and settles beside a confirmed proof receipt. The shared Passbook Ledger type, simulated vault and proof controls carry the product's identity. Bhai gives them a voice and a visible sense of timing. See [[Design-Research]].

## What the research suggests

The checked-in desktop and mobile screenshots show legible Hindi, a clear vault and a useful composer. The centered 760 px shell leaves both desktop gutters empty, and its vertical rails make the chat feel boxed. The current app already has pending-action kinds, microphone and playback state, a localized splash gate and a slow-request label. Use those signals to drive a single mascot state. Scope is research and implementation guidance. [Desktop screenshot](screenshots/desktop-chat.png) · [Mobile screenshot](screenshots/mobile-chat.png)

- **OpenAI Voice and Copilot Mico, 2025.** ChatGPT puts voice alongside the transcript. Mico uses an expressive visual presence during voice. Keep Bhai near the mic or active reply, and give recording and playback distinct cues. Text and Stop or Pause controls stay visible. [OpenAI Voice FAQ](https://help.openai.com/en/articles/8400625-voice-mode-faq) · [Microsoft Mico announcement](https://www.microsoft.com/en-us/microsoft-copilot/blog/2025/10/23/human-centered-ai/)
- **Claude Code and Meta Muse, 2025–26.** The Clawd discussion in Anthropic's repository shows recognition even in small terminal art. Meta introduces a personal agent with a customizable character, and reporting identifies its mascot Jolly. Give Bhai one recognizable silhouette from favicon to desktop, and allow its presence to become quiet in Focus. [Claude Code community discussion](https://github.com/anthropics/claude-code/issues/8536) · [Meta Muse](https://about.fb.com/news/2026/09/introducing-muse-personal-ai-agent/) · [Axios on Jolly](https://www.axios.com/2026/09/25/ai-doom-meta-muse-mascot)
- **Cursor, Manus and ChatGPT agent, 2025–26.** Cursor makes plans editable. Manus distinguishes chat from task execution. ChatGPT agent asks for confirmation on consequential actions. Apply those patterns as editable draft suggestions, a named current action while awaiting results, and explicit confirmation for downscale acceptance or proof submission. [Cursor Plan Mode](https://prod.cursor.com/blog/plan-mode) · [Manus modes](https://help.manus.im/en/articles/17768086-what-are-the-differences-between-chat-mode-and-agent-mode) · [OpenAI confirmations](https://deploymentsafety.openai.com/chatgpt-agent/user-confirmations)
- **Pi, Finch and Duolingo.** Pi's product listing emphasizes conversation. Finch starts with approachable goals. Duolingo's 2025 update uses motion at streak milestones. Borrow short, warm questions and one animation when the server confirms a meaningful outcome. Skip pet maintenance, emotional pressure and rewards for tapping the mascot. [Inflection Pi](https://play.google.com/store/apps/details?id=ai.inflection.pi) · [Finch approach, 2025](https://help.finchcare.com/hc/en-us/articles/37935669335309-Our-Approach-to-Self-Care) · [Duolingo highlights, 2025](https://blog.duolingo.com/product-highlights/)
- **Indian consumer identity.** Instamart's marketing lead describes a recognizable communication style and visual identity. CRED describes typography and composition as brand tools. PakkaKar can use familiar stationery and natural Hindi imperatives, with one coherent type palette across modes. No religious iconography or decorative regional stereotypes are needed. [Instamart interview, 2026](https://www.impactonnet.com/interview/into-the-swiggy-verse-14907.html) · [CRED brand, 2026](https://newsroom.cred.club/brand/)

## Three original concepts

| Concept | Form and materials | Personality and fit | Motion and trade-off |
| --- | --- | --- | --- |
| **Bhai · भाई** | Cloth ledger tab, diagonal page fold and a single stitch. Indigo cloth `#243D73` with cream fold `#F6E7CB`. Dark uses powder-indigo `#AFC4FF` and cool paper `#DCE5FA`. | Quiet study companion who keeps the place and makes the next action clear. The fold echoes a ruled passbook and a finished receipt. | Three SVG groups for cloth, fold and face. CSS transforms suggest a page opening, listening and settling. Risk of reading as a generic bookmark. Keep the diagonal fold asymmetric and retain its stitch at medium sizes. |
| **Nok · नोक** | A squared fountain-pen nib with an off-center slit and ink well, modeled as enameled metal. Light uses deep teal `#24534A` and brass `#E9D2A1`. Dark uses mint `#96D1BC` and ochre `#D6AC70`. | Curious and precise. A nib suits handwritten proof and can visually underline the next step. | Rotate the nib slightly and traverse one short ruled line with CSS transforms. Risk of resembling a map pin or an edit button. Use the squared shoulders and a separate labeled interaction. |
| **Dori · डोरी** | A cotton binding thread that loops through two holes in a small ruled tab. Light uses aubergine `#74394F` and paper `#F0D4BE`. Dark uses rose `#E9B3CB` and muted cloth `#5A3449`. | Patient and practical. A thread holds pages together and fits returning after a missed day. | Use two fixed SVG loop shapes cross-faded between poses, plus a subtle transform for the tail. Risk of thin strokes at small sizes and visual similarity to attachment icons. Use the tab silhouette for the favicon. |

Choose **Bhai**. Its fold gives a useful motion vocabulary and stays visible as a tiny static mark. Illustrate it with flat stationery shapes. Avoid borrowing another product's fur, silhouette, colors or animation signature.

## Bhai personality dictionary

**Name and origin.** Bhai (भाई, pronounced *bhai* like the Hindi word for brother) is a friendly study companion folded from a ledger index tab. The fictional tab found its way from a family account book to a student's notebook. Its job is to keep the place, help pick the next step, and mark genuine progress when PakkaKar confirms it. The story belongs in the optional introduction.

**Traits and tone.** Observant, practical, steady, quietly pleased when work lands. Speak in one or two short sentences and ask one question at a time. Use respectful Hindi imperatives and natural code-mixing only when it suits the user's language. Use the existing Bulbul reply path when a user taps Play, with text always available. Treat a missed day as planning information. Never invent a feeling, deadline, bank transfer, reward estimate or verification outcome.

| Moment | English | हिन्दी |
| --- | --- | --- |
| Hello | “What’s one thing you want to finish today?” | “आज कौन-सा एक काम पूरा करना है?” |
| Signature nudge | “One small step. What can you do in five minutes?” | “एक छोटा कदम। पाँच मिनट में क्या कर सकते हैं?” |
| Overload | “Want to make today’s goal smaller?” | “आज का लक्ष्य थोड़ा छोटा करें?” |
| Listening | “Recording. Tap Stop when ready.” | “रिकॉर्डिंग चालू है। बोलने के बाद रोकें।” |
| Waiting | “Your reply is being prepared…” | “जवाब तैयार हो रहा है…” |
| Verified | “Proof verified. ₹{amount} unlocked.” | “प्रमाण मंज़ूर हुआ। ₹{amount} अनलॉक हुए।” |
| Rejected | “Proof wasn’t accepted. See why.” | “प्रमाण मंज़ूर नहीं हुआ। वजह देखें।” |
| Reconnect | “Couldn’t connect. Try again.” | “कनेक्शन नहीं हो पाया। फिर कोशिश करें।” |
| Waking | “Opening your passbook…” | “आपका पासबुक खुल रहा है…” |

**Anatomy.** Draw on a 48×48 viewBox. Body is a 23×33 vertical tab with a slightly slanted upper edge, an offset cream fold at its lower-right and one stitch along the left edge. Put two narrow ink eyes on the paper, with a short ruled mouth for expressions. Use a ~2 px visual stroke at 48 px. At 16 px keep body and fold only. Motion groups are `tab`, `fold`, `face` and an optional `cue` (rule or ripple). Keep the reading face legible at each size and swap token values for dark mode. Keep outside space clear for status text.

### State map

| State | Trigger and placement | Motion budget | Reduced-motion pose or cue |
| --- | --- | --- | --- |
| Idle | Ready in desktop rail, or first-run mark on mobile | One 1.6 s, 2 px ease-out breath on entering view, then still. | Open eyes on upright tab. |
| Greeting | First successful boot into empty chat or user opens “Meet Bhai” | One 420 ms fold lift and 3° nod. | Open fold next to greeting. |
| Listening | Browser confirms recording has started in composer or follow-up | Two gentle 1.1 s line ripples, then a static recording cue. Optional opt-in level motion only during active recording. | Open fold, mic icon, “Recording”, and the existing Stop action. |
| Thinking / working | Submitted chat, proof or transcription is pending | One 600 ms pencil-rule sweep, then one 1.3 s breath if still pending. Slow copy may change once. | Half-open fold and an operation-specific status. |
| Speaking | Existing audio element emits `playing` | Mouth line softly shifts for up to 2 s. Stop transform on pause, end or error. | Static speaking expression and visible playback controls. |
| Encouraging | User asks for a first step or deliberately opens a suggestion | One 240 ms tilt toward the action. | Open pose beside the editable prompt. |
| Celebrating verified | New `verification_result` is verified and the response confirms the outcome | Fold lifts 4 px and lands beside the receipt in 320 ms. Fire once per submission ID on a new result. | Static check seal, exact amount and reason. |
| Rejected | New server rejection | Fold lowers 2 px in 220 ms. Keep a neutral, sympathetic face, with no tear or frown at the user. | Resting tab, rejection label and reason. |
| Concerned / overload | Server offers a downscale or asks for a clearer check | One 240 ms tilt back. | Thoughtful eyes and a visible choice or instruction. |
| Sleepy / offline | Confirmed connectivity loss or failed boot/API request | One 260 ms close; hold still. | Closed fold, distinct connection message and Retry. |
| Cold-start waking | Initial bootstrap is still pending | Opening the Passbook sequence below. | Open ledger symbol and localized loading status. |

**State ownership.** Render one React `<Mascot state placement animate />` from lifecycle events and server card payloads. Use boot/error for the splash, current recording/playback/pending for active work, then a one-shot outcome and idle. The rail can mirror text while the inline figure animates. Play at most one attention-drawing animation at a time. A staged illustration is decorative. Checkmarks represent actual returned checks, and a receipt amount comes from the API response. Apply `prefers-reduced-motion`, pause when the page is hidden, and stop automatic motion after its brief entrance.

**Interactions.** Hover or keyboard focus can briefly tilt the rail tab by 3°. The labeled “Ask Bhai” button opens a small keyboard-accessible panel with a goal-aware prompt, e.g. “Help me start” or “Make today’s goal smaller”. Selecting one fills the composer for review. A later desktop-only drag can elastic-return within ±8 px on release and perform no action. Launch without drag. Optional voice-reactivity uses the already-authorized recorder stream, smoothed amplitude at 12 Hz and a 3 px cap. Skip mic-level motion when reduced motion is on. Stop and clean up when recording ends. Mic, photo, and stake-changing actions retain explicit controls and permissions.

## Agentic UI and layout

- **Desktop at 1440 px.** Use one full-width canvas with a centered, ~1,280 px grid. At ≥1,200 px place a ~216 px companion rail, a flexible reading column up to 704 px and a ~236 px context rail, with ~32 px gaps. The left shows Bhai, current status and one helpful action. The right shows today's selected goal, funded amount or “No stake today”, and the next allowed action. Secondary rows can show the current streak and a link to Notes. Hide a rail when it has no useful content. Let rails scroll within the available height when needed and preserve top-level Vault and Notes access.
- **Chat and reflow.** Remove desktop vertical shell rules and set one continuous background. A subdued 72 px canvas-to-surround fade can sit in each desktop gutter behind the rail. Keep text, controls and proof cards outside any mask. Use open assistant turns, a pale user bubble, and a flat paper surface for actionable or financial cards. At 900–1,199 px keep one companion rail and move the context into a collapsed goal row. At 390 px use chat only with 16 px gutters, 44 px controls and safe-area composer padding. Bhai appears at 48 px in the empty view, 20–24 px in the active pending row and optional static receipt mark. Keep the mobile keyboard and last message unobstructed.
- **Splash — Opening the Passbook.** Center a static ledger with Bhai as its index tab. After ~150 ms of pending boot, the fold opens and one ruled line appears over 560 ms. If still waiting, use two slow breaths of 1.3 s, then hold. Show “Opening your passbook…” and switch once after ~8 s to “Still connecting. The server may be waking up.” That delay is a copy threshold. Render Free services can take about a minute to spin up after idle. Keep waiting or show retry based on the actual fetch outcome. On failure show the current language's Retry alongside the closed tab. No percentage or fabricated stages. [Render Free service behavior](https://render.com/docs/free)
- **Localization and display.** Bundle the handful of splash and failure strings for all supported locales so first paint and recovery do not depend on the translation API. Reuse the persisted locale and current UI dictionary for other text. Keep name display paired with the selected locale and use the existing per-script Noto stack. Render words outside SVG. Translate intent (friendly and short) with native review, and keep visually similar state vocabulary distinct for recording, waiting and speaking. Maintain Indic wrapping at 390 px and browser zoom. The account contract keeps `od-IN` for Odia.
- **Personalization priorities.** Start with one anchor question about the actual goal, one editable quick reply and one small next action. Prefer “Which page will you start with?” when the app knows the task is reading. On return, offer a check-in in the rail only if an actionable goal exists. Show “Try five minutes” without changing deadlines or vault data. For overload, present the real downscale card and require acceptance. For proofs, show the generated follow-up, then show the verdict and reason from the server. Streak motion fires only on a confirmed increase, once per update. Deduplicate repeated nudges and preserve the user's draft. Leave automatic notifications and new memory systems outside the first build.
- **Placement and asset rules.** Use a 72–96 px figure in the desktop rail or splash. The empty state gets a smaller greeting. Pending gets one mascot and status row. The verification receipt keeps the API outcome first. Error states offer Recovery or Retry beside the resting mark. Consider a static fold silhouette for favicon and maskable PWA icon after readability checks, with the artwork inside the icon safe area. Keep the current wordmark and SVG anatomy consistent across modes.

## Theme modes

Use one Appearance panel in the header overflow: **Passbook**, **Focus**, **Library** as mood presets, plus **System / Light / Dark** for brightness. Default to Passbook + System. Persist locally and apply the theme before paint. Focus quiets decorative motion and secondary tips. **Library is a warm coffee palette** (latte/cream light, espresso/mocha dark, coffee-brown/caramel accent) while preserving component layout. Dark versions keep matte surfaces and semantic labels. Keep Source Serif 4 and IBM Plex Sans, the **`Pakkaकर` half-Devanagari/half-Latin wordmark with mini Bhai**, rupee alignment, fold anatomy and outcome wording across modes.

| Mode | Background / surface / ink | Accent / on-accent | Verified / rejected / clarify | Mascot cloth / fold / stitch | Control border |
| --- | --- | --- | --- | --- | --- |
| Passbook light | `#F7F3EA` / `#FFFCF7` / `#222018` | `#243D73` / `#FFFFFF` | `#1F6845` / `#96332C` / `#815313` | `#243D73` / `#F6E7CB` / `#A34E42` | `#8E7F70` |
| Passbook dark | `#171922` / `#222633` / `#F4F1E8` | `#AFC4FF` / `#171A24` | `#8AD7AA` / `#FFAAA0` / `#F0C783` | `#AFC4FF` / `#DCE5FA` / `#B56355` | `#778398` |
| Focus light | `#F3F2EE` / `#FBFAF6` / `#222820` | `#345B46` / `#FFFFFF` | `#206244` / `#8F332C` / `#7D5218` | `#345B46` / `#D6E5DA` / `#8C5341` | `#707B72` |
| Focus dark | `#171D1A` / `#243029` / `#EDF4EE` | `#9BCDAD` / `#171A24` | `#8AD7AA` / `#FFAAA0` / `#F0C783` | `#9BCDAD` / `#C9E5D3` / `#A66F50` | `#738B7C` |
| Library light (coffee) | `#F3E9DD` / `#FBF4EA` / `#2B1E17` | `#6F4E37` / `#FFFFFF` | `#2E6B4F` / `#9B3A2E` / `#8A5A1F` | `#6F4E37` / `#E8D3BC` / `#A0522D` | `#8C7463` |
| Library dark (espresso) | `#1B1410` / `#271C16` / `#F5E9DC` | `#D9A066` / `#1E140F` | `#8FD3A8` / `#FFA79C` / `#E8C07A` | `#D9A066` / `#F0D9BE` / `#B5653A` | `#9A7F6B` |

**Contrast and access.** At full opacity, the lowest calculated ratios are 5.77:1 for listed ink, accent and state text on their respective backgrounds or surfaces, 7.69:1 for on-accent text and 3.50:1 for control borders. Recheck any washes, alpha blends, focus rings and disabled states in the browser. Use explicit status text and icons, one polite live status for asynchronous work, visible focus and 44 px targets. SVG is decorative when the status is adjacent. Provide a labeled real button for interactions. Keep the mode picker keyboard-operable and preserve contrast at 200% zoom, including for Hindi and Odia. [WCAG 2.2](https://www.w3.org/TR/WCAG22/)

**Build order.** First wire static poses, one-shot splash, mobile pending and desktop rails to existing state. Then add modes and editable suggestion chips. Add optional level-based voice motion after accessibility and latency checks. Review the first-run, funded proof, rejected result, permission denial and slow boot at 390 and 1440 px in light, dark and reduced motion. Run the project Impeccable detector on the implementation.

## TL;DR for Antigravity

1. Use **Bhai (भाई, bhai)**, a folded cloth ledger tab with a paper face and one stitch.
2. Keep the voice warm and brief. Ask one question and offer one editable next step.
3. Draw one scalable SVG with fixed anatomy. Use existing mic, audio, pending and receipt events.
4. Open the Passbook on boot, then hold a localized status. Use no staged percentages or invented checkmarks.
5. At 1440 px put Bhai on the left and today's funded goal and next action on the right.
6. At 390 px use one open chat column. Keep Bhai small and the composer clear of the keyboard.
7. React to real verified, rejected and overload states. Never change the stake through a mascot interaction.
8. Offer **Passbook**, **Focus** and **Library** plus System/Light/Dark, with shared geometry and semantic states.
9. Preserve 44 px targets, live text, keyboard access, localized startup and static reduced-motion poses.
10. Ship the state and layout first. Add optional voice-level motion only after the real flows pass.
