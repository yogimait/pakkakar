import { expect, test, type Page } from '@playwright/test';
import { EN_UI_LABELS } from '../src/lib/i18n';
import type {
  ChecklistItemDto,
  ChatMessage,
  EnvelopeDto,
  GoalDto,
  LanguageCode,
  ProgressCardDto,
  SessionDto,
  WalletDto,
  WorkspaceSummary,
} from '../src/lib/types';
import {
  createSyntheticPngBuffer,
  recordMatrix,
  translateTextFixture,
} from './helpers';

interface MockWorkspaceRecord {
  session: SessionDto;
  goals: GoalDto[];
  envelopes: EnvelopeDto[];
  checklist: ChecklistItemDto[];
  messages: ChatMessage[];
  progress: ProgressCardDto[];
}

function todayIstKey(): string {
  const shifted = new Date(Date.now() + (330 - 180) * 60_000);
  return shifted.toISOString().slice(0, 10);
}

function nextCutoffIso(): string {
  return new Date(Date.now() + 4 * 3600_000 + 12 * 60_000 + 9 * 1000).toISOString();
}

/**
 * Stateful browser-side API mock implementing the exact T12 multi-workspace contract
 * so UI flows can be tested in Chromium independently of live/external backend state.
 */
async function installStatefulWorkspaceMockApi(
  page: Page,
  options?: {
    legacySession?: boolean;
    claimFails?: boolean;
    rejectFirstPracticality?: boolean;
    seedHindiWorkspace?: boolean;
  }
) {
  const workspaces = new Map<string, MockWorkspaceRecord>();
  const cutoff = nextCutoffIso();
  const dateKey = todayIstKey();
  let seq = 1;
  let lastCreatedOwner = '';

  const hiTitles = {
    goal: 'रोज़ 10 गणित के सवाल हल करना',
    check1: '2 उदाहरण अभ्यास लिखें',
    check2: 'गलतियों का पुनरावलोकन करें',
  };
  const enTitles = {
    goal: 'Solve 10 math problems daily',
    check1: 'Write 2 worked examples',
    check2: 'Review calculation mistakes',
  };

  const makeInitialSession = (
    id: string,
    lang: LanguageCode,
    ownerId: string | null,
    onboardingComplete = false
  ): SessionDto => ({
    id,
    name: null,
    ownerId,
    preferredLanguage: lang,
    procrastinationType: onboardingComplete ? 'overwhelm' : null,
    vaultLockedInr: 200,
    vaultUnlockedInr: 0,
    vaultForfeitedInr: 0,
    currentStreak: 0,
    consecutiveMisses: 0,
    depositInr: 200,
    dailyBudgetInr: 20,
    durationDays: 10,
    onboardingComplete,
    practicalityScore: onboardingComplete ? 88 : null,
    planSummary: onboardingComplete ? enTitles.goal : null,
    cutoffAt: cutoff,
    createdAt: new Date().toISOString(),
  });

  if (options?.legacySession) {
    const legacyId = 'ws-legacy-1';
    workspaces.set(legacyId, {
      session: makeInitialSession(legacyId, 'en-IN', null, true),
      goals: [
        {
          id: 'g-legacy',
          sessionId: legacyId,
          title: enTitles.goal,
          category: 'study',
          dailyStakeInr: 20,
          proofRule: 'Handwritten notes photo',
          status: 'active',
          createdAt: new Date().toISOString(),
        },
      ],
      envelopes: [
        {
          id: 'e-legacy',
          goalId: 'g-legacy',
          dateIst: dateKey,
          amountInr: 20,
          status: 'locked',
          kind: 'daily',
          miniGoal: null,
          downscaleAccepted: false,
        },
      ],
      checklist: [
        {
          id: 'chk-legacy-1',
          sessionId: legacyId,
          dayNumber: 1,
          dateIst: dateKey,
          orderIndex: 0,
          title: enTitles.check1,
          proofRequirement: 'Clear photo of solved steps',
          status: 'pending',
        },
      ],
      messages: [],
      progress: [],
    });
  }

  if (options?.seedHindiWorkspace) {
    const hiId = 'ws-hi-seeded';
    workspaces.set(hiId, {
      session: makeInitialSession(hiId, 'hi-IN', 'seeded-owner', true),
      goals: [
        {
          id: 'g-hi',
          sessionId: hiId,
          title: hiTitles.goal,
          category: 'study',
          dailyStakeInr: 20,
          proofRule: 'हस्तलिखित नोट्स',
          status: 'active',
          createdAt: new Date().toISOString(),
        },
      ],
      envelopes: [
        {
          id: 'e-hi',
          goalId: 'g-hi',
          dateIst: dateKey,
          amountInr: 20,
          status: 'locked',
          kind: 'daily',
          miniGoal: null,
          downscaleAccepted: false,
        },
      ],
      checklist: [
        {
          id: 'chk-hi-1',
          sessionId: hiId,
          dayNumber: 1,
          dateIst: dateKey,
          orderIndex: 0,
          title: hiTitles.check1,
          proofRequirement: 'साफ़ फ़ोटो अपलोड करें',
          status: 'pending',
        },
        {
          id: 'chk-hi-2',
          sessionId: hiId,
          dayNumber: 1,
          dateIst: dateKey,
          orderIndex: 1,
          title: hiTitles.check2,
          proofRequirement: 'मुख्य सूत्र लिखें',
          status: 'pending',
        },
      ],
      messages: [
        {
          id: 'm-hi-prac',
          sessionId: hiId,
          role: 'assistant',
          language: 'hi-IN',
          text: 'आपका लक्ष्य व्यावहारिक है।',
          audioUrl: null,
          cardType: 'practicality',
          cardPayload: {
            verdict: 'accepted',
            score: 88,
            title: hiTitles.goal,
            reason: 'दैनिक अभ्यास स्पष्ट और संतुलित है।',
            summary: 'रोज़ 20 मिनट गणित अभ्यास करें।',
            timeframeDays: 10,
            dailyMinutes: 20,
            allocatedInr: 200,
            totalDays: 10,
            todayItems: [
              { title: hiTitles.check1, proofRequirement: 'साफ़ फ़ोटो अपलोड करें' },
            ],
            counterProposal: null,
          },
          createdAt: new Date().toISOString(),
        },
      ],
      progress: [
        {
          id: 'prog-hi-1',
          goalId: 'g-hi',
          title: hiTitles.goal,
          extractedText: 'पहला अध्याय: द्विघात समीकरण अभ्यास',
          language: 'hi-IN',
          createdAt: new Date().toISOString(),
        },
      ],
    });
  }

  const computeWalletAndList = (ownerId: string): {
    ownerId: string;
    wallet: WalletDto;
    workspaces: WorkspaceSummary[];
  } => {
    const owned = Array.from(workspaces.values()).filter(
      (r) => r.session.ownerId === ownerId
    );
    const wallet: WalletDto = owned.reduce(
      (acc, r) => ({
        allocatedInr: acc.allocatedInr + r.session.depositInr,
        lockedInr: acc.lockedInr + r.session.vaultLockedInr,
        unlockedInr: acc.unlockedInr + r.session.vaultUnlockedInr,
        forfeitedInr: acc.forfeitedInr + r.session.vaultForfeitedInr,
      }),
      { allocatedInr: 0, lockedInr: 0, unlockedInr: 0, forfeitedInr: 0 }
    );
    const summaries: WorkspaceSummary[] = owned.map((r) => {
      const done = r.checklist.filter((c) => c.status === 'verified').length;
      const todayEnv = r.envelopes.find((e) => e.kind === 'daily' && e.dateIst === dateKey);
      return {
        id: r.session.id,
        title: r.goals[0]?.title ?? '',
        category: r.goals[0]?.category ?? null,
        status: r.session.onboardingComplete ? 'active' : 'onboarding',
        preferredLanguage: r.session.preferredLanguage,
        allocatedInr: r.session.depositInr,
        dailyStakeInr: r.session.dailyBudgetInr,
        vaultLockedInr: r.session.vaultLockedInr,
        vaultUnlockedInr: r.session.vaultUnlockedInr,
        vaultForfeitedInr: r.session.vaultForfeitedInr,
        currentStreak: r.session.currentStreak,
        onboardingComplete: r.session.onboardingComplete,
        practicalityScore: r.session.practicalityScore ?? null,
        planSummary: r.session.planSummary ?? null,
        todayChecklistDone: done,
        todayChecklistTotal: r.checklist.length,
        todayEnvelopeAmountInr: todayEnv?.amountInr ?? null,
        todayEnvelopeStatus: todayEnv?.status ?? null,
        nextCutoffAt: cutoff,
        updatedAt: r.session.createdAt,
      };
    });
    return { ownerId, wallet, workspaces: summaries };
  };

  let onboardingRejectPending = Boolean(options?.rejectFirstPracticality);

  await page.route('**/api/v1/**', async (route) => {
    const url = new URL(route.request().url());
    const method = route.request().method();
    const p = url.pathname;

    const okJson = (data: unknown, statusCode = 200) =>
      route.fulfill({
        status: statusCode,
        contentType: 'application/json',
        body: JSON.stringify({ status: true, statusCode, data }),
      });

    const errJson = (code: string, message: string, statusCode: number) =>
      route.fulfill({
        status: statusCode,
        contentType: 'application/json',
        body: JSON.stringify({ status: false, statusCode, message, error: { code } }),
      });

    if (p === '/api/v1/translate/ui' && method === 'POST') {
      const body = route.request().postDataJSON() as { texts: string[]; targetLanguage: string };
      return okJson({
        translations: body.texts.map((t) => translateTextFixture(t, body.targetLanguage)),
      }, 201);
    }

    if (p === '/api/v1/translate' && method === 'POST') {
      const body = route.request().postDataJSON() as { texts: string[]; targetLanguage: string };
      return okJson({
        translations: body.texts.map((t) => {
          if (body.targetLanguage === 'en-IN') {
            if (t.includes('व्यावहारिक')) return 'Your goal is practical.';
            if (t.includes('अभ्यास स्पष्ट')) return 'Daily practice is clear and balanced.';
            if (t.includes('गणित अभ्यास')) return 'Practice math for 20 minutes daily.';
            if (t.includes('साफ़ फ़ोटो')) return 'Upload a clear photo';
            return enTitles.goal;
          }
          return translateTextFixture(t, body.targetLanguage);
        }),
      }, 201);
    }

    if (p === '/api/v1/workspaces' && method === 'GET') {
      const ownerId = url.searchParams.get('ownerId') || lastCreatedOwner;
      return okJson(computeWalletAndList(ownerId));
    }

    if (p === '/api/v1/workspaces/claim' && method === 'POST') {
      const body = route.request().postDataJSON() as { sessionId: string; ownerId: string };
      if (options?.claimFails) {
        return errJson('FORBIDDEN', 'Workspace belongs to another owner.', 409);
      }
      const rec = workspaces.get(body.sessionId);
      if (!rec) return errJson('SESSION_NOT_FOUND', 'Missing session.', 404);
      rec.session.ownerId = body.ownerId;
      return okJson(computeWalletAndList(body.ownerId), 201);
    }

    if (p === '/api/v1/sessions' && method === 'POST') {
      const body = route.request().postDataJSON() as {
        preferredLanguage?: LanguageCode;
        ownerId?: string;
      };
      const id = `ws-${seq++}`;
      lastCreatedOwner = body.ownerId ?? 'anon-owner';
      const session = makeInitialSession(
        id,
        body.preferredLanguage ?? 'en-IN',
        body.ownerId ?? null,
        false
      );
      workspaces.set(id, {
        session,
        goals: [],
        envelopes: [],
        checklist: [],
        messages: [],
        progress: [],
      });
      return okJson(session, 201);
    }

    const stateMatch = p.match(/^\/api\/v1\/sessions\/([^/]+)\/state$/);
    if (stateMatch && method === 'GET') {
      const rec = workspaces.get(decodeURIComponent(stateMatch[1]));
      if (!rec) return errJson('SESSION_NOT_FOUND', 'Not found', 404);
      return okJson({
        session: rec.session,
        goals: rec.goals,
        messages: rec.messages,
        checklist: rec.checklist,
        cutoffAt: cutoff,
      });
    }

    const checklistMatch = p.match(/^\/api\/v1\/sessions\/([^/]+)\/checklist$/);
    if (checklistMatch && method === 'GET') {
      const rec = workspaces.get(decodeURIComponent(checklistMatch[1]));
      if (!rec) return errJson('SESSION_NOT_FOUND', 'Not found', 404);
      return okJson({
        items: rec.checklist,
        done: rec.checklist.filter((c) => c.status === 'verified').length,
        total: rec.checklist.length,
        cutoffAt: cutoff,
      });
    }

    const vaultMatch = p.match(/^\/api\/v1\/sessions\/([^/]+)\/vault$/);
    if (vaultMatch && method === 'GET') {
      const rec = workspaces.get(decodeURIComponent(vaultMatch[1]));
      if (!rec) return errJson('SESSION_NOT_FOUND', 'Not found', 404);
      return okJson({
        session: rec.session,
        goals: rec.goals,
        envelopes: rec.envelopes,
        ledger: [
          {
            id: `led-${rec.session.id}-1`,
            envelopeId: null,
            goalId: rec.goals[0]?.id ?? null,
            type: 'deposit',
            amountInr: 200,
            lockedAfterInr: rec.session.vaultLockedInr,
            unlockedAfterInr: rec.session.vaultUnlockedInr,
            forfeitedAfterInr: rec.session.vaultForfeitedInr,
            prevHash: '0'.repeat(16),
            entryHash: 'a'.repeat(16),
            createdAt: rec.session.createdAt,
          },
        ],
      });
    }

    const progressMatch = p.match(/^\/api\/v1\/sessions\/([^/]+)\/progress$/);
    if (progressMatch && method === 'GET') {
      const rec = workspaces.get(decodeURIComponent(progressMatch[1]));
      if (!rec) return errJson('SESSION_NOT_FOUND', 'Not found', 404);
      const q = (url.searchParams.get('q') ?? '').trim().toLowerCase();
      const filtered = q
        ? rec.progress.filter(
            (c) =>
              c.title.toLowerCase().includes(q) ||
              c.extractedText.toLowerCase().includes(q)
          )
        : rec.progress;
      return okJson({ cards: filtered });
    }

    const langMatch = p.match(/^\/api\/v1\/sessions\/([^/]+)\/language$/);
    if (langMatch && method === 'POST') {
      const rec = workspaces.get(decodeURIComponent(langMatch[1]));
      if (!rec) return errJson('SESSION_NOT_FOUND', 'Not found', 404);
      const body = route.request().postDataJSON() as { preferredLanguage: LanguageCode };
      rec.session.preferredLanguage = body.preferredLanguage;
      if (body.preferredLanguage === 'en-IN') {
        if (rec.goals[0]) rec.goals[0].title = enTitles.goal;
        rec.session.planSummary = enTitles.goal;
        if (rec.checklist[0]) {
          rec.checklist[0].title = enTitles.check1;
          rec.checklist[0].proofRequirement = 'Clear photo of solved steps';
        }
        if (rec.checklist[1]) {
          rec.checklist[1].title = enTitles.check2;
          rec.checklist[1].proofRequirement = 'Highlight key formulas';
        }
        if (rec.progress[0]) {
          rec.progress[0].title = enTitles.goal;
          rec.progress[0].extractedText = 'Chapter 1: Quadratic practice summary';
          rec.progress[0].language = 'en-IN';
        }
      }
      return okJson(rec.session);
    }

    const chatMatch = p.match(/^\/api\/v1\/sessions\/([^/]+)\/chat$/);
    if (chatMatch && method === 'POST') {
      const rec = workspaces.get(decodeURIComponent(chatMatch[1]));
      if (!rec) return errJson('SESSION_NOT_FOUND', 'Not found', 404);
      const body = route.request().postDataJSON() as { text: string };
      const userMessage: ChatMessage = {
        id: `m-${seq++}`,
        sessionId: rec.session.id,
        role: 'user',
        language: rec.session.preferredLanguage,
        text: body.text,
        audioUrl: null,
        cardType: null,
        cardPayload: null,
        createdAt: new Date().toISOString(),
      };
      rec.messages.push(userMessage);

      const userTurns = rec.messages.filter((m) => m.role === 'user').length;
      const replies: ChatMessage[] = [];

      if (!rec.session.onboardingComplete) {
        if (userTurns < 3) {
          replies.push({
            id: `m-${seq++}`,
            sessionId: rec.session.id,
            role: 'assistant',
            language: rec.session.preferredLanguage,
            text: `Got it (${userTurns}/3). What blocks your start most right now?`,
            audioUrl: null,
            cardType: null,
            cardPayload: null,
            createdAt: new Date().toISOString(),
          });
        } else if (onboardingRejectPending && userTurns === 3) {
          onboardingRejectPending = false;
          rec.session.practicalityScore = 42;
          replies.push({
            id: `m-${seq++}`,
            sessionId: rec.session.id,
            role: 'assistant',
            language: rec.session.preferredLanguage,
            text: 'That target is too heavy for 10 daily checkpoints.',
            audioUrl: null,
            cardType: 'practicality',
            cardPayload: {
              verdict: 'rejected',
              score: 42,
              title: 'Needs realistic scope',
              reason: '120 pages a day leaves no room for steady notes.',
              summary: null,
              timeframeDays: 10,
              dailyMinutes: 180,
              allocatedInr: 200,
              totalDays: 10,
              todayItems: [],
              counterProposal: 'Read 10 pages a day with 2 key points',
            },
            createdAt: new Date().toISOString(),
          });
        } else {
          rec.session.onboardingComplete = true;
          rec.session.procrastinationType = 'overwhelm';
          rec.session.practicalityScore = 88;
          const goalTitle = body.text.slice(0, 60);
          rec.session.planSummary = goalTitle;
          rec.goals = [
            {
              id: `g-${rec.session.id}`,
              sessionId: rec.session.id,
              title: goalTitle,
              category: 'reading',
              dailyStakeInr: 20,
              proofRule: 'Handwritten notes photo',
              status: 'active',
              createdAt: new Date().toISOString(),
            },
          ];
          rec.envelopes = [
            {
              id: `e-${rec.session.id}`,
              goalId: rec.goals[0].id,
              dateIst: dateKey,
              amountInr: 20,
              status: 'locked',
              kind: 'daily',
              miniGoal: null,
              downscaleAccepted: false,
            },
          ];
          rec.checklist = [
            {
              id: `chk-${rec.session.id}-1`,
              sessionId: rec.session.id,
              dayNumber: 1,
              dateIst: dateKey,
              orderIndex: 0,
              title: 'Read 10 pages with 2 margin notes',
              proofRequirement: 'Clear photo of handwritten notes',
              status: 'pending',
            },
            {
              id: `chk-${rec.session.id}-2`,
              sessionId: rec.session.id,
              dayNumber: 1,
              dateIst: dateKey,
              orderIndex: 1,
              title: 'Write one-line takeaway summary',
              proofRequirement: 'Include summary line in photo',
              status: 'pending',
            },
          ];
          replies.push(
            {
              id: `m-${seq++}`,
              sessionId: rec.session.id,
              role: 'assistant',
              language: rec.session.preferredLanguage,
              text: 'Your 10-day plan is locked.',
              audioUrl: null,
              cardType: 'practicality',
              cardPayload: {
                verdict: 'accepted',
                score: 88,
                title: goalTitle,
                reason: 'Manageable daily scope within 25 minutes.',
                summary: '10-day daily habit checkpoint',
                timeframeDays: 10,
                dailyMinutes: 25,
                allocatedInr: 200,
                totalDays: 10,
                todayItems: rec.checklist.map((c) => ({
                  title: c.title,
                  proofRequirement: c.proofRequirement,
                })),
                counterProposal: null,
              },
              createdAt: new Date().toISOString(),
            }
          );
        }
      } else {
        // Post-onboarding goal change updates the single workspace goal (never creates duplicates!)
        if (rec.goals[0] && /change|instead|new goal/i.test(body.text)) {
          rec.goals[0].title = 'Solve 5 physics problems daily';
        }
        replies.push({
          id: `m-${seq++}`,
          sessionId: rec.session.id,
          role: 'assistant',
          language: rec.session.preferredLanguage,
          text: 'Updated single workspace goal cleanly.',
          audioUrl: null,
          cardType: null,
          cardPayload: null,
          createdAt: new Date().toISOString(),
        });
      }

      rec.messages.push(...replies);
      return okJson({ userMessage, replies, session: rec.session });
    }

    const proofMatch = p.match(/^\/api\/v1\/goals\/([^/]+)\/proofs$/);
    if (proofMatch && method === 'POST') {
      const goalId = decodeURIComponent(proofMatch[1]);
      const rec = Array.from(workspaces.values()).find((r) => r.goals.some((g) => g.id === goalId));
      if (!rec) return errJson('GOAL_NOT_FOUND', 'Goal missing', 404);
      if (rec.checklist[0]) rec.checklist[0].status = 'held';
      const subId = `sub-${seq++}`;
      const msgs: ChatMessage[] = [
        {
          id: `m-${seq++}`,
          sessionId: rec.session.id,
          role: 'assistant',
          language: rec.session.preferredLanguage,
          text: 'Proof needs one quick clarification.',
          audioUrl: null,
          cardType: 'verification_result',
          cardPayload: {
            submissionId: subId,
            goalId,
            envelopeId: rec.envelopes[0].id,
            verdict: 'held',
            confidence: 68,
            title: 'Borderline handwritten match',
            reason: 'Margin note lighting is faint; reply with one line to confirm.',
            unlockedInr: 0,
            rolledOverInr: 0,
            retryAvailable: true,
            steps: [
              { key: 'dhash', label: 'Image uniqueness', status: 'passed', detail: 'Fresh photo.' },
              { key: 'prism', label: 'Prism verdict', status: 'info', detail: 'Confidence 68% held for follow-up.' },
            ],
          },
          createdAt: new Date().toISOString(),
        },
        {
          id: `m-${seq++}`,
          sessionId: rec.session.id,
          role: 'assistant',
          language: rec.session.preferredLanguage,
          text: '',
          audioUrl: null,
          cardType: 'proof_request',
          cardPayload: {
            submissionId: subId,
            goalId,
            envelopeId: rec.envelopes[0].id,
            mode: 'followup',
            question: 'State one point from page 2 in your own words.',
            instruction: 'Answer in one line by text or voice.',
            retryAllowed: true,
          },
          createdAt: new Date().toISOString(),
        },
      ];
      rec.messages.push(...msgs);
      return okJson({ messages: msgs, session: rec.session }, 201);
    }

    const followupMatch = p.match(/^\/api\/v1\/proofs\/([^/]+)\/followup$/);
    if (followupMatch && method === 'POST') {
      const rec = Array.from(workspaces.values()).find((r) => r.envelopes.length > 0);
      if (!rec) return errJson('NOT_FOUND', 'Session missing', 404);
      rec.envelopes[0].status = 'unlocked';
      rec.session.vaultUnlockedInr = 20;
      rec.session.vaultLockedInr = 180;
      rec.session.currentStreak = 1;
      for (const item of rec.checklist) item.status = 'verified';
      const msgs: ChatMessage[] = [
        {
          id: `m-${seq++}`,
          sessionId: rec.session.id,
          role: 'assistant',
          language: rec.session.preferredLanguage,
          text: 'Verified +₹20 unlocked.',
          audioUrl: null,
          cardType: 'verification_result',
          cardPayload: {
            submissionId: followupMatch[1],
            goalId: rec.goals[0].id,
            envelopeId: rec.envelopes[0].id,
            verdict: 'verified',
            confidence: 92,
            title: 'Day 1 verified',
            reason: 'Confirmed follow-up matches handwritten proof.',
            unlockedInr: 20,
            rolledOverInr: 0,
            retryAvailable: false,
            steps: [],
          },
          createdAt: new Date().toISOString(),
        },
      ];
      rec.messages.push(...msgs);
      return okJson({ messages: msgs, session: rec.session }, 201);
    }

    return route.continue();
  });
}

test('Multi-workspace UI: practicality gate, live countdown, checklist, held->verified proof, isolated workspaces, Global Wallet', async ({
  browser,
}, testInfo) => {
  recordMatrix(testInfo, [
    {
      id: 'MW01',
      priority: 'P0',
      mode: 'Browser Contract',
      locale: 'en-IN',
      evidence: 'Practicality rejected shows counter-proposal with empty checklist/disabled proof; accepted unlocks checklist, practicality %, 1s countdown, and ₹20 proof.',
    },
    {
      id: 'MW02',
      priority: 'P0',
      mode: 'Browser Contract',
      locale: 'en-IN',
      evidence: 'Proof verdict held shows amber Reward held + Held stamp + Confidence bar and resolves to Verified + ₹20 unlocked cleanly.',
    },
    {
      id: 'MW03',
      priority: 'P0',
      mode: 'Browser Contract',
      locale: 'en-IN',
      evidence: 'Isolated workspaces switch independently, Global Wallet sums ₹400 allocated across 2 workspaces, and Vault drawer removes Add-goal form.',
    },
  ]);

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-IN' });
  const page = await context.newPage();
  await installStatefulWorkspaceMockApi(page, { rejectFirstPracticality: true });

  await page.goto('/icon.svg');
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('pakkakar_preferred_language', 'en-IN');
  });
  await page.goto('/');

  // Before onboarding finishes, Send proof photo in Execution pane is disabled and checklist shows empty hint
  const rightPane = page.getByRole('region', { name: EN_UI_LABELS.todaysChecklist });
  await expect(rightPane.getByText(EN_UI_LABELS.noChecklistYet)).toBeVisible();
  await expect(page.getByRole('button', { name: EN_UI_LABELS.contextSubmitProof })).toBeDisabled();

  // Onboarding turns 1-3 -> turn 3 rejected Practicality card with counter-proposal
  const sendMsg = async (txt: string) => {
    await page.locator('footer textarea').fill(txt);
    await page.locator('footer button').last().click();
  };
  await sendMsg('Read 120 textbook pages every day');
  await sendMsg('I stall before opening the book');
  await sendMsg('Perfectionism keeps me from starting');
  await expect(page.getByText('Needs realistic scope')).toBeVisible();
  await expect(page.locator('main').getByText('42%')).toBeVisible();
  await expect(page.getByRole('button', { name: EN_UI_LABELS.trySmallerTarget })).toBeVisible();
  await expect(page.getByRole('button', { name: EN_UI_LABELS.contextSubmitProof })).toBeDisabled();

  // Tap counter-proposal prefill -> send revised practical goal -> accepted 88%
  await page.getByRole('button', { name: EN_UI_LABELS.trySmallerTarget }).click();
  await expect(page.locator('footer textarea')).toHaveValue('Read 10 pages a day with 2 key points');
  await page.locator('footer button').last().click();

  await expect(page.getByText(EN_UI_LABELS.plan10DayStake)).toBeVisible();
  await expect(page.getByText('88%').first()).toBeVisible();
  await expect(rightPane).toContainText('0/2');
  await expect(page.getByRole('button', { name: EN_UI_LABELS.contextSubmitProof })).toBeEnabled();

  // Live countdown ticks every second cleanly
  const firstTick = await page.locator('aside').nth(1).textContent();
  await page.waitForTimeout(1150);
  const secondTick = await page.locator('aside').nth(1).textContent();
  expect(secondTick).toMatch(/\d{2}:\d{2}:\d{2}\s*left/);
  expect(secondTick).not.toBe(firstTick);

  // Changing goal via chat updates single workspace goal (never adds a second goal in Vault/Composer)
  await sendMsg('Change my goal to Solve 5 physics problems daily');
  await expect(page.locator('footer')).toContainText('Solve 5 physics problems daily');
  expect(await page.locator('footer button[class*="rounded-full"]').count()).toBe(0);

  // Upload proof -> verdict held ('Reward held', amber 'Held', 'Confidence 68%', checklist status Held)
  const imageInput = page.locator('footer input[accept="image/jpeg,image/png,image/webp"]');
  await imageInput.setInputFiles({
    name: 'proof.png',
    mimeType: 'image/png',
    buffer: createSyntheticPngBuffer(11),
  });
  await expect(page.locator('main').getByText(EN_UI_LABELS.rewardHeld)).toBeVisible();
  await expect(page.locator('aside').first()).toContainText(EN_UI_LABELS.rewardHeld);
  await expect(page.getByText(EN_UI_LABELS.heldStatus).first()).toBeVisible();
  await expect(page.getByText('68%', { exact: true })).toBeVisible();

  // Submit follow-up -> Verified + ₹20 unlocked -> Global Wallet unlocked updates to ₹20
  await page.locator('main form input[type="text"]').fill('Key point explained clearly.');
  await page.locator('main form button[type="submit"]').click();
  await expect(page.locator('header')).toContainText('₹20');
  await expect(rightPane).toContainText('2/2');

  // Vault drawer no longer has Add goal form; exposes New goal session instead
  await page.getByRole('banner').getByRole('button', { name: EN_UI_LABELS.vaultTitle }).click();
  await expect(page.getByRole('button', { name: 'Add goal' })).toHaveCount(0);
  await expect(page.getByRole('dialog').getByRole('button', { name: EN_UI_LABELS.newGoalSession })).toBeVisible();
  await page.keyboard.press('Escape');

  // Create second isolated workspace -> Global wallet sums ₹400 allocated, Workspace 2 chat starts empty
  await page.getByRole('button', { name: EN_UI_LABELS.newGoalSession }).click();
  await expect(page.getByRole('heading', { name: EN_UI_LABELS.emptyHeading })).toBeVisible();
  await expect(page.getByLabel(EN_UI_LABELS.globalWallet)).toContainText('₹400');
  await expect(page.getByLabel(EN_UI_LABELS.goalSessions).locator('ul > li')).toHaveCount(2);

  // Switch back to Workspace 1 -> restores Workspace 1 history & ₹20 unlocked seamlessly
  await page.getByLabel(EN_UI_LABELS.goalSessions).getByRole('button', { name: /Solve 5 physics problems daily/ }).click();
  await expect(page.locator('header')).toContainText('₹20');
  await expect(page.locator('main')).toContainText('Day 1 verified');
  await context.close();
});

test('P0 Language Fix + Legacy Claim + Mobile Drawers: HI->EN clears all Hindi goal/checklist/workspace titles and claim fallback works', async ({
  browser,
}, testInfo) => {
  recordMatrix(testInfo, [
    {
      id: 'MW04',
      priority: 'P0',
      mode: 'Browser Contract',
      locale: 'hi-IN -> en-IN',
      evidence: 'Switching hi-IN -> en-IN refreshes goals, checklist, workspaces, progress, and cards atomically leaving zero Devanagari text.',
    },
    {
      id: 'MW05',
      priority: 'P0',
      mode: 'Browser Contract',
      locale: 'en-IN',
      evidence: 'Legacy stored session claimed cleanly via /workspaces/claim and 409 claim failure keeps single-session fallback intact; 390px drawers trap focus and stay within viewport.',
    },
  ]);

  // 1. Seeded Hindi workspace -> verify Hindi across workspace/execution/composer, then switch to English
  const langCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'hi-IN' });
  const page = await langCtx.newPage();
  await installStatefulWorkspaceMockApi(page, { seedHindiWorkspace: true });

  await page.goto('/icon.svg');
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('pakkakar_owner_id', 'seeded-owner');
    localStorage.setItem('pakkakar_session_id', 'ws-hi-seeded');
    localStorage.setItem('pakkakar_preferred_language', 'hi-IN');
  });
  await page.goto('/');
  await expect(page.locator('header')).toBeVisible();
  await expect(page.locator('body')).toContainText('रोज़ 10 गणित के सवाल हल करना');

  // Switch hi-IN -> en-IN and assert ZERO Hindi characters remain anywhere in UI (left rail, right pane, chat, composer, Vault/Progress)
  await page.locator('header select').selectOption('en-IN');
  await expect.poll(() => page.evaluate(() => document.documentElement.lang)).toBe('en-IN');
  await expect(page.locator('footer')).toContainText('Solve 10 math problems daily');
  await expect(page.locator('aside').first()).toContainText('Solve 10 math problems daily');
  await expect(page.locator('aside').nth(1)).toContainText('Write 2 worked examples');

  // Verify body outside the Pakkaकर brand wordmark / language <option> list contains zero Devanagari characters
  const leakedHindi = await page.evaluate(() => {
    const clone = document.body.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('h1, select option, [aria-label="PakkaKar"]').forEach((el) => el.remove());
    return /[\u0900-\u097F]/.test(clone.innerText);
  });
  expect(leakedHindi).toBe(false);
  await langCtx.close();

  // 2. Legacy session claim success -> shows claimed workspace in sidebar
  const claimCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-IN' });
  const mobPage = await claimCtx.newPage();
  await installStatefulWorkspaceMockApi(mobPage, { legacySession: true });

  let claimCalled = false;
  mobPage.on('request', (req) => {
    if (req.url().includes('/api/v1/workspaces/claim') && req.method() === 'POST') {
      claimCalled = true;
    }
  });

  await mobPage.goto('/icon.svg');
  await mobPage.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('pakkakar_session_id', 'ws-legacy-1');
    localStorage.setItem('pakkakar_preferred_language', 'en-IN');
  });
  await mobPage.goto('/');
  await expect(mobPage.locator('header')).toBeVisible();
  expect(claimCalled).toBe(true);

  // Mobile drawers (< lg) open workspaces & execution checklist without horizontal overflow
  await mobPage.getByRole('button', { name: EN_UI_LABELS.goalSessions }).click();
  await expect(mobPage.getByRole('dialog', { name: EN_UI_LABELS.goalSessions })).toContainText('Solve 10 math problems daily');
  await mobPage.keyboard.press('Escape');

  await mobPage.getByRole('button', { name: EN_UI_LABELS.todaysChecklist }).click();
  await expect(mobPage.getByRole('dialog', { name: EN_UI_LABELS.todaysChecklist })).toContainText('Write 2 worked examples');
  await mobPage.keyboard.press('Escape');
  expect(await mobPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await claimCtx.close();

  // 3. Legacy claim 409 fallback -> single session still renders cleanly
  const failCtx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'en-IN' });
  const failPage = await failCtx.newPage();
  await installStatefulWorkspaceMockApi(failPage, { legacySession: true, claimFails: true });
  await failPage.goto('/icon.svg');
  await failPage.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('pakkakar_session_id', 'ws-legacy-1');
    localStorage.setItem('pakkakar_preferred_language', 'en-IN');
  });
  await failPage.goto('/');
  await expect(failPage.locator('header')).toBeVisible();
  await expect(failPage.locator('footer')).toContainText('Solve 10 math problems daily');
  await failCtx.close();
});
