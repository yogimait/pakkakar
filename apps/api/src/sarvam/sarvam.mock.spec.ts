import {
  buildCounterProposal,
  looksMeaningful,
  mockAnalyzeMessage,
  mockAnalyzeOnboarding,
  mockClef,
  mockGeneratePlan,
  mockOverloadCheck,
  mockPracticalityCheck,
  mockPrismVerdict,
  MOCK_HANDWRITTEN_TEXT,
} from './sarvam.mock';
import { verdictFromScore } from '../vault/ledger.logic';

describe('mock chat analysis guards', () => {
  it('treats gibberish as not meaningful and does not diagnose or extract a goal', () => {
    const result = mockAnalyzeOnboarding(['asdkjh qweqwe zxcv'], 1);
    expect(result.meaningful).toBe(false);
    expect(result.goal).toBeNull();
    expect(result.diagnosis).toBeNull();
    expect(looksMeaningful('asdkjh qweqwe')).toBe(false);
    expect(looksMeaningful('I want to read 10 pages today')).toBe(true);
    expect(looksMeaningful('मुझे आज 10 पन्ने पढ़ने हैं')).toBe(true);
  });

  it('advances meaningful onboarding and completes diagnosis on turn 3', () => {
    const turns = ['I want to read 10 pages for 10 days', 'My phone distracts me, I can give 30 minutes daily', 'I really want to finish today'];
    expect(mockAnalyzeOnboarding(turns.slice(0, 1), 1).diagnosis).toBeNull();
    expect(mockAnalyzeOnboarding(turns.slice(0, 2), 2).diagnosis).toBeNull();
    const done = mockAnalyzeOnboarding(turns, 3);
    expect(done.meaningful).toBe(true);
    expect(done.goal?.title).toBeTruthy();
    expect(done.diagnosis?.procrastinationType).toBe('distraction_loop');
    expect(done.discovery).toEqual({ timeframeDays: 10, dailyMinutes: 30 });
  });

  it('asks for missing timeframe/minutes instead of assuming defaults', () => {
    const missingMinutes = mockAnalyzeOnboarding(
      ['I want to lose weight in 10 days', 'No gym access', 'No gym access'],
      3,
    );
    expect(missingMinutes.missing).toEqual(['dailyMinutes']);
    expect(missingMinutes.diagnosis).toBeNull();
    expect(missingMinutes.discovery).toBeNull();
    const missingBoth = mockAnalyzeOnboarding(['I want to start gym', 'I do not know how', 'No gym access'], 3);
    expect(missingBoth.missing).toEqual(['timeframeDays', 'dailyMinutes']);
    const twoMonths = mockAnalyzeOnboarding(
      ['I want to lose weight in 10 days', 'No gym access', 'make the plan for 2 months', 'I can give 20 minutes daily'],
      3,
    );
    expect(twoMonths.discovery).toEqual({ timeframeDays: 60, dailyMinutes: 20 });
    expect(twoMonths.goal?.title).toMatch(/2 months/i);
  });

  it('classifies gibberish, excuse and stuck messages after onboarding', () => {
    const base = { history: [], goalTitle: 'Read 10 pages', diagnosisType: 'overwhelm', language: 'en-IN' };
    expect(mockAnalyzeMessage({ ...base, userText: 'asdfgh qwrtp' }).intent).toBe('gibberish');
    expect(mockAnalyzeMessage({ ...base, userText: 'asdfgh qwrtp' }).meaningful).toBe(false);
    const excuse = mockAnalyzeMessage({ ...base, userText: 'Kal exam hai, 10 page nahi ho payenge.' });
    expect(excuse.intent).toBe('excuse');
    expect(excuse.miniGoal).toContain('2 pages');
    expect(mockAnalyzeMessage({ ...base, userText: 'I feel stuck and bored starting' }).intent).toBe('stuck');
  });

  it('answers goal and unlocked-amount questions from session vault context', () => {
    const base = {
      history: [],
      goalTitle: 'Review algebra notebook',
      diagnosisType: 'distraction_loop',
      language: 'en-IN',
      streak: 1,
      unlockedInr: 20,
      lockedInr: 180,
    };
    expect(mockAnalyzeMessage({ ...base, userText: 'What are my current goals?' }).reply).toContain('Review algebra notebook');
    expect(mockAnalyzeMessage({ ...base, userText: 'How much did I unlock today?' }).reply).toContain('₹20');
  });
});

describe('mock overload heuristics', () => {
  it('treats exam tomorrow and Hinglish exam pressure as genuine overload', () => {
    expect(mockOverloadCheck('I have an exam tomorrow and need the evening to revise.', 'Read 10 pages').verdict).toBe('genuine_overload');
    expect(mockOverloadCheck('Kal exam hai, 10 page nahi ho payenge. Bahut pressure hai.', 'Read 10 pages').verdict).toBe('genuine_overload');
    expect(mockOverloadCheck('I have a fever and need to rest.', 'Read 10 pages').verdict).toBe('genuine_overload');
  });

  it('treats avoidance phrasing as avoidance', () => {
    expect(mockOverloadCheck('I am bored and feeling lazy.', 'Read 10 pages').verdict).toBe('avoidance');
    expect(mockOverloadCheck('Baad me karunga.', 'Read 10 pages').verdict).toBe('avoidance');
    expect(mockOverloadCheck('I want to keep scrolling reels on my phone.', 'Read 10 pages').verdict).toBe('avoidance');
  });

  it('shrinks a counted goal to a smaller page target', () => {
    const result = mockOverloadCheck('Kal exam hai, 10 page nahi ho payenge.', 'Read 10 pages of History');
    expect(result.miniGoal).toContain('2 pages');
  });
});

describe('mock Prism verdict heuristic', () => {
  const base = {
    goalTitle: 'Write biology notes',
    proofRule: 'Fresh photo of notes',
    extractedText: MOCK_HANDWRITTEN_TEXT,
    followupQuestion: 'Explain the second point you wrote in your own words in one line.',
    clef: mockClef(),
    isRetake: false,
    retakeCount: 0,
  };

  it('verifies a grounded long answer', () => {
    const result = mockPrismVerdict({ ...base, followupAnswer: 'The second point says to explain the main idea with one example.' });
    expect(result.score).toBeGreaterThanOrEqual(85);
    expect(verdictFromScore(result.score)).toBe('verified');
  });

  it('does not verify an unrelated long answer (zero false unlock)', () => {
    const result = mockPrismVerdict({ ...base, followupAnswer: 'My favorite pizza topping is pineapple.' });
    expect(result.score).toBeLessThan(60);
    expect(verdictFromScore(result.score)).toBe('rejected');
  });

  it('keeps short answers below the 80 unlock gate', () => {
    const result = mockPrismVerdict({ ...base, followupAnswer: 'idk' });
    expect(result.score).toBeGreaterThanOrEqual(60);
    expect(result.score).toBeLessThan(80);
    expect(verdictFromScore(result.score)).toBe('clarify');
  });

  it('practicality gate accepts normal goals and rejects unrealistic ones', () => {
    const normal = mockPracticalityCheck('Read 10 pages daily', { timeframeDays: 10, dailyMinutes: 30 });
    expect(normal.score).toBeGreaterThanOrEqual(50);
    expect(normal.verdict).toBe('accepted');
    const extreme = mockPracticalityCheck('1 month gym khali body like Bollywood star', { timeframeDays: 30, dailyMinutes: 30 });
    expect(extreme.score).toBeLessThan(50);
    expect(extreme.verdict).toBe('rejected');
    expect(extreme.counterProposal).toBeTruthy();
    expect(extreme.counterTitle).toBeTruthy();
    expect(extreme.counterMinutes).toBe(20);
  });

  it('builds a genuinely smaller counter-proposal target and minutes', () => {
    const pages = buildCounterProposal('I want to read 1000 pages overnight', { timeframeDays: 1, dailyMinutes: 600 });
    expect(pages.counterTitle).toContain('10 pages');
    expect(pages.counterTitle).toContain('daily');
    expect(pages.counterTitle).not.toContain('overnight');
    expect(pages.counterMinutes).toBe(20);
    expect(pages.counterDays).toBe(10);
    expect(pages.counterProposal).toContain('10 pages');
    const hindi = buildCounterProposal('रोज़ 10 पेज इतिहास की किताब पढ़ना', { timeframeDays: 10, dailyMinutes: 20 });
    expect(hindi.counterTitle).toContain('5 पेज');
    expect(hindi.counterMinutes).toBe(15);
  });

  it('generates a 10-day English plan with checklist items and proof rule', () => {
    const plan = mockGeneratePlan('Read 10 pages daily', 'reading', 'Fresh photo of notes plus one answer.');
    expect(plan.days).toHaveLength(10);
    expect(plan.days[0].items.length).toBeGreaterThanOrEqual(2);
    expect(plan.proofRule).toContain('Fresh photo');
  });
});
