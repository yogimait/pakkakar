import { parseJsonObject } from './json';

describe('parseJsonObject (105B structured output)', () => {
  it('parses plain JSON', () => {
    expect(parseJsonObject<{ reply: string }>('{"reply":"नमस्ते"}')).toEqual({ reply: 'नमस्ते' });
  });

  it('ignores trailing prose after the first object (the phone production bug)', () => {
    const raw = '{"intent":"general","reply":"ok"} Hope this helps!';
    expect(parseJsonObject<{ intent: string; reply: string }>(raw)).toEqual({ intent: 'general', reply: 'ok' });
  });

  it('returns the first object when the model emits two JSON objects', () => {
    const raw = '{"reply":"first"}{"reply":"second"}';
    expect(parseJsonObject<{ reply: string }>(raw)).toEqual({ reply: 'first' });
  });

  it('handles code fences, braces inside strings, and escaped quotes', () => {
    const raw = '```json\n{"reply":"Use {braces} and say \\"hi\\"","suggestions":["a","b"]}\n```';
    expect(parseJsonObject<{ reply: string; suggestions: string[] }>(raw)).toEqual({
      reply: 'Use {braces} and say "hi"',
      suggestions: ['a', 'b'],
    });
  });

  it('throws when no valid object exists', () => {
    expect(() => parseJsonObject('not json at all')).toThrow();
    expect(() => parseJsonObject('{"broken": ')).toThrow();
  });
});
