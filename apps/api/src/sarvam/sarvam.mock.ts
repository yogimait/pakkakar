import { parseExplicitDiscovery } from '../common/discovery';
import {
  ClefResult,
  DiagnosisResult,
  DiscoveryField,
  FirstStepPlan,
  GoalCategory,
  GoalDiscovery,
  GoalExtraction,
  GoalPlan,
  ExcuseAnalysis,
  MessageAnalysis,
  MessageAnalysisInput,
  OnboardingTurnResult,
  OverloadResult,
  PracticalityResult,
  PrismInput,
  PrismVerdictResult,
  ProcrastinationType,
} from './sarvam.types';

export const MOCK_HANDWRITTEN_TEXT =
  'Handwritten notes: Today I studied the first two pages and wrote three key points. Point 1: define the main idea. Point 2: explain it with one example. Point 3: revise it once before sleeping.';

export const MOCK_PDF_TEXT =
  'Chapter summary: The chapter explains how small daily habits compound over time. It covers the cue-routine-reward loop, the two-minute rule for starting, and why environment design beats motivation. Key terms: habit loop, micro-start, consistency.';

/** Mock-only meaningful-text heuristic: random consonant runs and symbols are treated as gibberish. */
export function looksMeaningful(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length < 2) return false;
  if (/[\u0900-\u0DFF]/.test(trimmed)) return trimmed.length >= 2;
  const words = trimmed.toLowerCase().match(/[a-z]+/g) ?? [];
  const longWords = words.filter((word) => word.length >= 3);
  if (!longWords.length) return false;
  // Mock-only gibberish check: random runs ("asdkjh", "zxcv") fail vowel/consonant-cluster checks.
  // Five-consonant threshold keeps real words like "months" valid.
  return longWords.every((word) => /[aeiouy]/.test(word) && !/[bcdfghjklmnpqrstvwxz]{5,}/.test(word));
}

function updateDurationText(text: string, latestText: string): string {
  const duration =
    latestText.match(/\b(?:in|for)\s+\d+\s*(?:days?|weeks?|months?)\b/i)?.[0] ??
    latestText.match(/\b\d+\s*(?:days?|weeks?|months?)\b/i)?.[0];
  if (!duration) return text;
  const phrase = /^(?:in|for)\s+/i.test(duration) ? duration : `for ${duration}`;
  if (/\b(?:in|for)\s+\d+\s*(?:days?|weeks?|months?)\b/i.test(text)) {
    return text.replace(/\b(?:in|for)\s+\d+\s*(?:days?|weeks?|months?)\b/i, phrase);
  }
  if (/\b\d+\s*(?:days?|weeks?|months?)\b/i.test(text)) {
    return text.replace(/\b\d+\s*(?:days?|weeks?|months?)\b/i, duration);
  }
  return `${text.replace(/[.!?]+$/g, '')} ${phrase}`;
}

export function buildCounterProposal(
  goalTitle: string,
  discovery: GoalDiscovery,
  contextText = '',
): { counterProposal: string; counterTitle: string; counterMinutes: number; counterDays: number } {
  const counterDays = Math.max(10, Math.min(90, Math.round(discovery.timeframeDays || 10)));
  const unitPattern = /(\d+)(\s*(?:pages?|पेज|पृष्ठ|chapters?|अध्याय|problems?|सवाल(?:ों)?|sums?))/i;
  let source = goalTitle;
  let match = source.match(unitPattern);
  if (!match) {
    const fromContext = `${contextText}`.match(unitPattern);
    if (fromContext) {
      match = fromContext;
      source = fromContext[0];
    }
  }
  let counterTitle = goalTitle.trim();
  if (match) {
    const count = Number(match[1]);
    const reduced =
      count >= 100 ? 10 : count >= 8 ? Math.max(2, Math.ceil(count / 2)) : Math.max(1, Math.floor(count / 2));
    counterTitle = goalTitle.replace(unitPattern, (whole, _n, unit) =>
      whole.startsWith(match![0]) ? `${reduced}${unit}` : whole,
    );
  }
  counterTitle = counterTitle
    .replace(/\b(?:overnight|in\s+a\s+day|in\s+one\s+day|tomorrow)\b/gi, 'daily')
    .replace(/\b(in|for)\s+\d+\s*(?:days?|weeks?|months?)\b/i, `$1 ${counterDays} days`)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
  const counterMinutes = Math.max(10, Math.min(20, Math.round((discovery.dailyMinutes * 0.75) / 5) * 5));
  return {
    counterTitle,
    counterMinutes,
    counterDays,
    counterProposal: `Try a ${counterDays}-day plan with a smaller daily target: "${counterTitle}" for ${counterMinutes} focused minutes daily, plus one proof photo per day.`,
  };
}

export function mockPracticalityCheck(goalTitle: string, discovery: GoalDiscovery, contextText = ''): PracticalityResult {
  const text = `${goalTitle} ${contextText}`.toLowerCase();
  const unrealistic =
    /khali|impossible|overnight|10\s*hours?|1000\s*pages?|30\s*days?.*(bollywood|khali|abs|six pack)|1\s*month.*gym.*(khali|abs)|marathon.*tomorrow/.test(text) ||
    discovery.dailyMinutes > 180 ||
    discovery.timeframeDays < 2;
  const score = unrealistic ? 18 : 84;
  if (score >= 50) {
    return {
      score,
      verdict: 'accepted',
      reason: `Realistic for ${discovery.timeframeDays} days at ${discovery.dailyMinutes} focused minutes per day.`,
      counterProposal: null,
    };
  }
  return {
    score,
    verdict: 'rejected',
    reason: `Too ambitious for ${discovery.timeframeDays} days at ${discovery.dailyMinutes} minutes per day.`,
    ...buildCounterProposal(goalTitle, discovery, contextText),
  };
}

export function mockGeneratePlan(
  goalTitle: string,
  category: GoalCategory,
  proofRule: string,
  timeframeDays = 10,
): GoalPlan {
  const lower = goalTitle.toLowerCase();
  const dayCount = Math.max(1, Math.min(90, Math.round(timeframeDays || 10)));
  const templates: Record<GoalCategory, string[]> = {
    reading: ['Read the planned pages', 'Write 3 key points in your own words', 'Say the main idea in one line'],
    study: ['Revise the first topic', 'Write 3 rough notes or formulas', 'Explain one concept aloud'],
    fitness: ['5-minute warm-up', 'Complete the main workout sets', 'Log reps and take a gym photo'],
    cleaning: ['Clear one surface for 5 minutes', 'Finish the main cleaning zone', 'Put everything back in place'],
    custom: ['Do the first 5-minute step', 'Finish the main task for today', 'Review what you completed'],
  };
  const base = templates[category] ?? templates.custom;
  const days = Array.from({ length: dayCount }, (_, index) => {
    const day = index + 1;
    const focus = lower ? `Day ${day}: ${goalTitle}` : `Day ${day} focus`;
    return {
      day,
      focus,
      items: base.map((title, order) => ({
        title:
          day === 1
            ? `${title} for "${goalTitle.slice(0, 72)}"`
            : `${title} (day ${day})`,
        proofRequirement:
          order === base.length - 1
            ? proofRule || 'Send one fresh photo of today\'s finished work and answer one grounded question.'
            : title,
      })),
    };
  });
  const summary = `${dayCount}-day action plan for "${goalTitle}": ${base.join(', ')}.`;
  return {
    summary,
    proofRule: proofRule || 'Send one fresh photo of today\'s finished work and answer one grounded question.',
    days,
  };
}

export function mockAnalyzeOnboarding(
  turns: string[],
  turnNumber: number,
  previousRejection?: { goalTitle: string; counterProposal: string } | null,
): OnboardingTurnResult {
  const latest = turns[turns.length - 1] ?? '';
  if (!turns.length || !looksMeaningful(latest)) {
    return {
      meaningful: false,
      reply: "I didn't understand that. Tell me one goal you want to finish today, in any language you like.",
      suggestions: ['Read 10 pages', 'Clear my desk'],
      goal: null,
      diagnosis: null,
    };
  }
  const explicit = parseExplicitDiscovery(turns.join(' '));
  const missing: DiscoveryField[] = [];
  if (!explicit.timeframeDays) missing.push('timeframeDays');
  if (!explicit.dailyMinutes) missing.push('dailyMinutes');
  const discovery =
    missing.length === 0
      ? { timeframeDays: explicit.timeframeDays!, dailyMinutes: explicit.dailyMinutes! }
      : null;
  const correction = [...turns]
    .reverse()
    .find(
      (turn) =>
        looksMeaningful(turn) &&
        /\b(?:actually|instead|rather|correction|sorry)\b/i.test(turn) &&
        /\b(?:want\s+to|wanna|practice|practise|read|study|clean|workout|learn|solve|finish|start|goal)\b/i.test(turn),
    );
  const durationUpdateTurn = [...turns]
    .reverse()
    .find(
      (turn) =>
        /\b(?:make|change|update|set|extend|shorten|give\s+me)\b[\s\S]{0,30}\b(?:plan|goal|timeline|duration)\b[\s\S]{0,40}\b\d+\s*(?:days?|weeks?|months?)\b/i.test(
          turn,
        ) ||
        /^(?:please\s+)?(?:make|change|update|set)\b[\s\S]{0,25}\b(?:for|to)\s+\d+\s*(?:days?|weeks?|months?)\b/i.test(turn),
    );
  const baseGoal = correction ?? turns.find((turn) => looksMeaningful(turn)) ?? turns[0];
  const priorGoalTurn = durationUpdateTurn
    ? [...turns]
        .reverse()
        .find(
          (turn) =>
            turn !== durationUpdateTurn &&
            looksMeaningful(turn) &&
            /\b(?:want|goal|lose|gain|read|study|clean|workout|run|learn|finish|start|stop|quit|practice|solve)\b/i.test(turn) &&
            !/\b(?:no\s+gym|gym\s+access|don'?t\s+have|do\s+not\s+have)\b/i.test(turn),
        )
    : undefined;
  const goalSource = durationUpdateTurn
    ? [updateDurationText(correction ?? priorGoalTurn ?? baseGoal, durationUpdateTurn)]
    : previousRejection
      ? [latest]
      : [baseGoal];
  if (turnNumber < 3) {
    return {
      meaningful: true,
      reply: turnNumber === 1
        ? 'Namaste! I am PakkaKar. Tell me one goal you want to finish today, and by when.'
        : 'Got it. How many minutes can you give daily, and what usually stops you when you sit down to start: blank mind, too much pressure, phone distraction, or wanting it perfect?',
      suggestions: turnNumber === 1 ? ['Read 10 pages daily', 'Clear my desk daily'] : ['Phone distraction', 'Too much pressure'],
      goal: mockExtractGoal(goalSource),
      diagnosis: null,
      discovery,
      missing: missing.length ? missing : undefined,
    };
  }
  if (missing.length) {
    return {
      meaningful: true,
      reply: 'I still need your timeframe and daily minutes before building the plan.',
      suggestions: [],
      goal: mockExtractGoal(goalSource),
      diagnosis: null,
      discovery: null,
      missing,
    };
  }
  return {
    meaningful: true,
    reply: 'Thanks. I found your pattern and built a small daily plan for you.',
    suggestions: ['How do I send proof?'],
    goal: mockExtractGoal(goalSource),
    diagnosis: mockDiagnose(previousRejection ? [latest] : correction ? [correction, latest] : turns),
    discovery,
  };
}

export function mockAnalyzeMessage(input: MessageAnalysisInput): MessageAnalysis {
  const text = input.userText.trim();
  if (!looksMeaningful(text)) {
    return {
      intent: 'gibberish',
      meaningful: false,
      reply: "I didn't understand that. Tell me your goal, or say if the task feels too heavy today.",
      suggestions: ['How do I send proof?', 'I feel stuck'],
    };
  }
  const lower = text.toLowerCase();
  const goalTitle = input.goalTitle ?? 'your goal';
  if (
    input.goalTitle &&
    /what proof|which proof|proof do you want|proof chahiye|proof kya|proof kaise|kaisa proof|कैसा प्रमाण|क्या प्रमाण/.test(lower)
  ) {
    return {
      intent: 'proof_help',
      meaningful: true,
      reply: input.proofRule
        ? `Proof needed: ${input.proofRule}`
        : 'Send one fresh photo of the finished work, then answer one short question about it.',
      suggestions: ['How do I send proof?', 'I feel stuck'],
      newGoal: null,
    };
  }
  if (/\b(stuck|boring|bore|freeze|frozen|can'?t start|how to start|kahan se|confus|help me start|blank)\b/i.test(lower)) {
    return {
      intent: 'stuck',
      meaningful: true,
      reply: 'Here is a tiny first step. Do just step one now.',
      suggestions: ['I finished it', 'Kal exam hai'],
      newGoal: null,
    };
  }
  const genuineKeywords = [
    'exam', 'fever', 'sick', 'ill', 'bimar', 'hospital', 'travel', 'trip',
    'wedding', 'shaadi', 'emergency', 'overwhelmed', 'too much', 'pressure',
    'not able', 'nahi ho paye', 'nahi ho payenge', 'cant', "can't", 'family', 'kal exam',
  ];
  const avoidanceKeywords = ['lazy', 'bored', 'mood', 'baad me', 'later', 'abhi nahi', 'man nahi', 'reels', 'scroll'];
  if ([...genuineKeywords, ...avoidanceKeywords].some((keyword) => lower.includes(keyword))) {
    const overload = mockOverloadCheck(text, goalTitle);
    return {
      intent: 'excuse',
      meaningful: true,
      reply: overload.reason,
      suggestions: ['How do I send proof?', 'I feel stuck'],
      overload: overload.verdict === 'genuine_overload' ? 'genuine' : 'avoidance',
      reason: overload.reason,
      miniGoal: overload.miniGoal,
      newGoal: null,
    };
  }
  const explicitDiscovery = parseExplicitDiscovery(text);
  const planDurationChange =
    Boolean(input.goalTitle) &&
    (/\b(?:change|update|set|extend|shorten|make|give\s+me)\b[\s\S]{0,35}\b(?:plan|goal|timeline|duration)\b[\s\S]{0,35}\b(?:days?|weeks?|months?)\b/i.test(lower) ||
      /\bmake the plan for\b/i.test(lower) ||
      /\b(?:for|to)\s+\d+\s*(?:days?|weeks?|months?)\b/i.test(lower) && /\b(?:plan|goal)\b/i.test(lower));
  const namedGoalChange = /\b(change (?:my )?goal|update (?:my )?goal|new goal|add goal|another goal|instead)\b/i.test(lower);
  if (namedGoalChange || planDurationChange) {
    const durationOnly = planDurationChange && !namedGoalChange;
    const newGoal = durationOnly
      ? mockExtractGoal([updateDurationText(goalTitle, text)])
      : mockExtractGoal([text]);
    return {
      intent: 'goal_change',
      meaningful: true,
      reply: durationOnly
        ? `Goal timeline updated to ${explicitDiscovery.timeframeDays ?? 'your new timeframe'} days. Today's plan and checklist have been regenerated.`
        : "Goal updated. I regenerated today's plan and checklist for your new goal. Send a fresh proof photo when you finish.",
      suggestions: ['How do I send proof?'],
      newGoal,
      timeframeDays: explicitDiscovery.timeframeDays ?? null,
      dailyMinutes: explicitDiscovery.dailyMinutes ?? null,
    };
  }
  const asksGoal =
    Boolean(input.goalTitle) &&
    /\b(goal|goals|target|progress)\b/i.test(lower) &&
    /(?:\?|what|which|show|list|kya|kaun|क्या|कौन|ਕੀ|ਕਿਹੜ)/i.test(lower);
  const asksAmount =
    /\b(unlock|unlocked|vault|streak|earned|savings?|how much)\b/i.test(lower) ||
    /₹|rupees|paisa|kitna|कितना|कितने|ਕਿੰਨੇ|ਕਿੰਨਾ/i.test(text);
  if (asksGoal || asksAmount) {
    const parts: string[] = [];
    if (asksGoal) parts.push(`Your current goal today is "${input.goalTitle}". Take one tiny step now.`);
    if (asksAmount) {
      parts.push(
        `You have unlocked ₹${input.unlockedInr ?? 0} so far, with ₹${input.lockedInr ?? 0} still locked and a ${input.streak ?? 0}-day streak.`,
      );
    }
    return {
      intent: 'general',
      meaningful: true,
      reply: parts.join(' '),
      suggestions: ['How do I send proof?', 'I feel stuck'],
      newGoal: null,
    };
  }
  return {
    intent: 'general',
    meaningful: true,
    reply: mockChatReply(text, Boolean(input.goalTitle)),
    suggestions: ['How do I send proof?', 'I feel stuck'],
    newGoal: null,
  };
}

export function mockClassifyExcuse(text: string, goalTitle: string): ExcuseAnalysis {
  const overload = mockOverloadCheck(text, goalTitle);
  const genuine = overload.verdict === 'genuine_overload';
  return {
    overload: genuine ? 'genuine' : 'avoidance',
    reply: overload.reason,
    reason: overload.reason,
    miniGoal: overload.miniGoal,
    suggestions: ['How do I send proof?', 'I feel stuck'],
  };
}

export function mockDiagnose(turns: string[]): DiagnosisResult {
  const text = turns.join(' ').toLowerCase();
  const rules: { type: ProcrastinationType; title: string; behavior: string; keywords: string[] }[] = [
    {
      type: 'overwhelm',
      title: 'Overwhelm',
      behavior: 'I will slice your goal into a 10-minute checkpoint every day.',
      keywords: ['overwhelm', 'too much', 'bahut', 'huge', 'big', 'syllabus', 'pressure', "can't start", 'cant start'],
    },
    {
      type: 'distraction_loop',
      title: 'Distraction Loop',
      behavior: 'I will run short timed sprints with live-proof check-ins.',
      keywords: ['phone', 'instagram', 'reels', 'scroll', 'distract', 'youtube', 'notification', 'tv'],
    },
    {
      type: 'perfectionism',
      title: 'Perfectionism',
      behavior: 'I will reward rough drafts. Three messy bullet points are enough.',
      keywords: ['perfect', 'best', 'flawless', 'messy', 'not good enough', 'fear', 'sharma'],
    },
    {
      type: 'blank_page_freeze',
      title: 'Blank-Page Freeze',
      behavior: 'I will draft the first micro-step for you every day.',
      keywords: ['blank', 'empty', 'stuck', 'where to start', 'kahan se', 'confus', "don't know"],
    },
  ];
  const matched = rules.find((rule) => rule.keywords.some((keyword) => text.includes(keyword)));
  const picked = matched ?? rules[3];
  return {
    procrastinationType: picked.type,
    title: picked.title,
    summary: `Your answers point to ${picked.title.toLowerCase()}: starting feels heavy until the first step is tiny and clear.`,
    dailyBehavior: picked.behavior,
    confidence: matched ? 0.84 : 0.68,
  };
}

export function mockExtractGoal(turns: string[]): GoalExtraction {
  const meaningful = turns.filter(looksMeaningful);
  const combined = (meaningful.length ? meaningful : turns)
    .join(' ')
    .replace(/\s+/g, ' ')
    .replace(/^(?:please\s+)?(?:actually\s+)?(?:change|update)\s+(?:my\s+)?goal\s+to\s+/i, '')
    .trim();
  const firstSentence = combined.split(/[.!?\n]/).map((part) => part.trim()).find(Boolean) ?? 'Daily goal';
  const title = firstSentence.length > 72 ? `${firstSentence.slice(0, 69)}...` : firstSentence;
  const lower = combined.toLowerCase();
  let category: GoalCategory = 'custom';
  if (/(read|book|pdf|chapter|page)/.test(lower)) category = 'reading';
  else if (/(clean|room|desk|tidy|laundry|dish)/.test(lower)) category = 'cleaning';
  else if (/(gym|workout|run|walk|exercise|fitness|yoga|bike|cycle|weight|diet|lose fat|muscle)/.test(lower)) category = 'fitness';
  else if (/(study|assignment|exam|homework|revise|revision|notes|code|project|physics|maths?|science|chemistry|biology|geometry|algebra|problem)/.test(lower)) category = 'study';
  return {
    title,
    category,
    proofRule: 'Send one fresh photo of today\'s finished work and answer one grounded question.',
  };
}

export function mockOverloadCheck(text: string, goalTitle: string): OverloadResult {
  const lower = text.toLowerCase();
  const genuineKeywords = [
    'exam', 'fever', 'sick', 'ill', 'bimar', 'hospital', 'travel', 'trip',
    'wedding', 'shaadi', 'emergency', 'overwhelmed', 'too much', 'pressure',
    'not able', 'nahi ho paye', 'nahi ho payenge', 'cant', "can't", 'family',
  ];
  const genuine = genuineKeywords.some((keyword) => lower.includes(keyword));
  // A concrete constraint (exam tomorrow, fever, travel) wins over stray avoidance words like "tomorrow".
  const isGenuine = genuine;
  const numbers = `${text} ${goalTitle}`.match(/(\d+)\s*(page|pages|chapter|chapters|sum|sums|problem|problems)/i);
  let miniGoal = `Do only the first 10 minutes of "${goalTitle}" today.`;
  if (numbers) {
    const count = Number(numbers[1]);
    const unit = numbers[2].toLowerCase();
    const unitLabel = unit.startsWith('chapter') ? 'chapters' : unit.startsWith('sum') ? 'sums' : unit.startsWith('problem') ? 'problems' : 'pages';
    const reduced = count >= 8 ? 2 : Math.max(1, Math.floor(count / 2));
    miniGoal = `Do only ${reduced} ${unitLabel} of "${goalTitle}" today.`;
  }
  return {
    verdict: isGenuine ? 'genuine_overload' : 'avoidance',
    score: isGenuine ? 0.82 : 0.2,
    miniGoal,
    reason: isGenuine
      ? 'Real life pressure detected, not avoidance. Shrinking today\'s goal keeps the streak alive.'
      : `This sounds like avoidance, not a real emergency. No smaller goal today — do just 2 minutes of "${goalTitle}" right now, then send proof if you finish.`,
  };
}

export function mockFirstStep(sourceText: string, goalTitle: string): FirstStepPlan {
  const clean = sourceText.replace(/\s+/g, ' ').trim();
  const summary = clean.length > 240 ? `${clean.slice(0, 237)}...` : clean || `Quick start plan for ${goalTitle}.`;
  const topic = goalTitle || 'this task';
  const steps = [
    { title: `Open the material for "${topic}" and read only the first page or slide.`, minutes: 10 },
    { title: 'Write three rough bullet points in your own words. Messy is fine.', minutes: 10 },
    { title: 'Say one line out loud explaining the main idea, then mark today done.', minutes: 5 },
  ];
  const briefScript = `Here is your quick start for ${topic}. Do not try to finish everything right now. Step one: open the material and read only the first page. Step two: write three rough bullet points in your own words. Step three: explain the main idea in one line. That is enough to break the freeze. Start with step one now.`;
  return { summary, briefScript, steps };
}

export function mockFollowupQuestion(ocrText: string): string {
  if (ocrText.trim().length >= 12) {
    return 'Explain the second point you wrote in your own words in one line.';
  }
  return 'Tell me one concrete thing you finished for this goal, in one line.';
}

export function mockChatReply(userText: string, hasGoal: boolean): string {
  const lower = userText.toLowerCase();
  if (/(hi|hello|hey|namaste|namaskar)\b/.test(lower) && userText.length < 30) {
    return 'Namaste! Tell me one goal you want to finish today, and what usually stops you from starting.';
  }
  if (!hasGoal) {
    return 'Got it. What usually happens when you sit down to start: blank mind, too much pressure, phone distraction, or wanting it perfect?';
  }
  if (/(done|finished|kar liya|ho gaya)/.test(lower)) {
    return 'Great. Send a fresh photo as proof, or tap the proof button so I can verify and unlock today\'s reward.';
  }
  return 'I hear you. Pick the smallest next step: send a fresh proof photo when done, or tell me if today feels too heavy and I will check a smaller goal.';
}

export function mockClef(): ClefResult {
  return { relevance: 0.86, authenticity: 0.9, raw: { mock: true } };
}

const MOCK_STOPWORDS = new Set([
  'that', 'this', 'with', 'from', 'have', 'your', 'yours', 'into', 'about', 'what', 'when',
  'where', 'which', 'then', 'than', 'them', 'they', 'their', 'there', 'here', 'just', 'very',
  'really', 'also', 'some', 'more', 'most', 'only', 'over', 'been', 'being', 'were', 'will',
  'would', 'could', 'should', 'does', 'did', 'done', 'make', 'makes', 'made', 'explain',
  'wrote', 'write', 'written', 'words', 'word', 'line', 'own', 'say', 'says', 'one', 'two',
  'three', 'first', 'third',
]);

function contentTokens(text: string): Set<string> {
  const tokens = text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  return new Set(tokens.filter((token) => token.length >= 4 && !MOCK_STOPWORDS.has(token)));
}

export function mockPrismVerdict(input: PrismInput): PrismVerdictResult {
  const ocrLength = input.extractedText.trim().length;
  const answer = input.followupAnswer.trim();
  let score = 30;
  if (ocrLength >= 8) score += 15;
  if (answer.length >= 8) score += 25;
  if (input.clef.relevance >= 0.7) score += 15;
  if (input.clef.authenticity >= 0.7) score += 15;
  if (input.retakeClef && input.retakeClef.relevance >= 0.7) score += 5;
  if (input.isRetake) score += 5;
  let reasoning = 'Mock Prism heuristic score from OCR, answer overlap, and Clef signals.';
  if (answer.length >= 8) {
    const reference = contentTokens(`${input.extractedText} ${input.followupQuestion}`);
    const hasOverlap = [...contentTokens(answer)].some((token) => reference.has(token));
    if (!hasOverlap) {
      score = Math.min(score, 45);
      reasoning = 'Mock Prism: answer shares no content with the proof or follow-up question.';
    }
  }
  score = Math.max(0, Math.min(100, score));
  return { score, reasoning, raw: { mock: true } };
}

export function mockTranscribe(): string {
  return 'Maine aaj do page padhe aur teen notes banaye.';
}

function synthesizeToneWav(): Buffer {
  const sampleRate = 16000;
  const seconds = 2.4;
  const sampleCount = Math.floor(sampleRate * seconds);
  const dataSize = sampleCount * 2;
  const buffer = Buffer.alloc(44 + dataSize);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);
  const notes = [523.25, 659.25, 783.99, 659.25];
  for (let i = 0; i < sampleCount; i += 1) {
    const t = i / sampleRate;
    const noteIndex = Math.min(notes.length - 1, Math.floor(t / 0.6));
    const local = t - noteIndex * 0.6;
    const envelope = Math.min(1, local * 12) * Math.max(0, 1 - local / 0.62);
    const sample = Math.sin(2 * Math.PI * notes[noteIndex] * t) * 0.22 * envelope;
    buffer.writeInt16LE(Math.round(sample * 32767), 44 + i * 2);
  }
  return buffer;
}

let cachedToneWav: Buffer | null = null;

export function mockToneWav(): Buffer {
  if (!cachedToneWav) cachedToneWav = synthesizeToneWav();
  return cachedToneWav;
}

export function mockDocumentText(mimeType: string): string {
  return mimeType.includes('pdf') ? MOCK_PDF_TEXT : MOCK_HANDWRITTEN_TEXT;
}
