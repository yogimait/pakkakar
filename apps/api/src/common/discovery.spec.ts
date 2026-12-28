import { hasExplicitDiscoveryMention, parseExplicitDiscovery } from './discovery';

describe('explicit discovery parsing (never assume)', () => {
  it('extracts only explicitly stated durations and minutes', () => {
    expect(parseExplicitDiscovery('I want to read 10 pages for 10 days with 20 minutes daily')).toEqual({
      timeframeDays: 10,
      dailyMinutes: 20,
    });
    expect(parseExplicitDiscovery('make the plan for 2 months')).toEqual({ timeframeDays: 60 });
    expect(parseExplicitDiscovery('help me start gym in 2 weeks for 30 focused minutes')).toEqual({
      timeframeDays: 14,
      dailyMinutes: 30,
    });
    expect(parseExplicitDiscovery('do it for half an hour for ek mahina')).toEqual({
      timeframeDays: 30,
      dailyMinutes: 30,
    });
    expect(parseExplicitDiscovery('1.5 hours daily for 90 days')).toEqual({
      timeframeDays: 90,
      dailyMinutes: 90,
    });
  });

  it('parses non-ASCII Indic scripts with proper Unicode word boundaries', () => {
    expect(parseExplicitDiscovery('10 दिन तक रोज 20 मिनट पढ़ूंगा')).toEqual({
      timeframeDays: 10,
      dailyMinutes: 20,
    });
    expect(parseExplicitDiscovery('10 ਦਿਨ ਲਈ ਰੋਜ਼ 20 ਮਿੰਟ ਪੜ੍ਹਾਂਗਾ')).toEqual({
      timeframeDays: 10,
      dailyMinutes: 20,
    });
    expect(parseExplicitDiscovery('2 महीने के लिए रोज आधा घंटा')).toEqual({
      timeframeDays: 60,
      dailyMinutes: 30,
    });
    expect(parseExplicitDiscovery('रोज़ 5 पेज पढ़ना है')).toEqual({});
  });

  it('returns no duration or minutes when the user did not state them', () => {
    expect(parseExplicitDiscovery('No gym access')).toEqual({});
    expect(parseExplicitDiscovery('I want to start gym but idk how, help me start it')).toEqual({});
    expect(parseExplicitDiscovery('Lose weight in 10 days')).toEqual({ timeframeDays: 10 });
    expect(parseExplicitDiscovery('I can give 20 minutes daily')).toEqual({ dailyMinutes: 20 });
  });

  it('detects explicit mentions without treating vague words as minutes/timeline', () => {
    expect(hasExplicitDiscoveryMention('make the plan for 2 months', 'timeframeDays')).toBe(true);
    expect(hasExplicitDiscoveryMention('make the plan for 2 months', 'dailyMinutes')).toBe(false);
    expect(hasExplicitDiscoveryMention('20 focused minutes daily', 'dailyMinutes')).toBe(true);
    expect(hasExplicitDiscoveryMention('No gym access', 'timeframeDays')).toBe(false);
    expect(hasExplicitDiscoveryMention('No gym access', 'dailyMinutes')).toBe(false);
  });

  it('ignores timeframes beyond 90 days instead of silently changing the user timeline', () => {
    expect(parseExplicitDiscovery('make the plan for 6 months')).toEqual({});
  });
});
