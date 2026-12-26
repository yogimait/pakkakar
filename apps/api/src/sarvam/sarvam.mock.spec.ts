import { mockClef, mockOverloadCheck, mockPrismVerdict, MOCK_HANDWRITTEN_TEXT } from './sarvam.mock';
import { verdictFromScore } from '../vault/ledger.logic';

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

  it('keeps short answers borderline', () => {
    const result = mockPrismVerdict({ ...base, followupAnswer: 'idk' });
    expect(result.score).toBeGreaterThanOrEqual(60);
    expect(result.score).toBeLessThan(85);
    expect(verdictFromScore(result.score)).toBe('clarify');
  });
});
