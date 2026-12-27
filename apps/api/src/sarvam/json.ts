export function stripCodeFences(text: string): string {
  return text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
}

/**
 * Extracts the first valid JSON object from model output. Tolerant of code fences,
 * leading/trailing prose, or a second object/explanation after the first value.
 */
export function parseJsonObject<T>(raw: string): T {
  const cleaned = stripCodeFences(raw);
  for (let start = cleaned.indexOf('{'); start >= 0; start = cleaned.indexOf('{', start + 1)) {
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let index = start; index < cleaned.length; index += 1) {
      const char = cleaned[index];
      if (inString) {
        if (escaped) escaped = false;
        else if (char === '\\') escaped = true;
        else if (char === '"') inString = false;
        continue;
      }
      if (char === '"') {
        inString = true;
      } else if (char === '{') {
        depth += 1;
      } else if (char === '}') {
        depth -= 1;
        if (depth === 0) {
          try {
            const parsed = JSON.parse(cleaned.slice(start, index + 1)) as unknown;
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as T;
          } catch {
            // try the next candidate object start
          }
          break;
        }
      }
    }
  }
  throw new Error('No valid JSON object in model output.');
}
