const SCRIPT_RANGES: Record<string, [number, number]> = {
  'hi-IN': [0x0900, 0x097f],
  'mr-IN': [0x0900, 0x097f],
  'bn-IN': [0x0980, 0x09ff],
  'pa-IN': [0x0a00, 0x0a7f],
  'gu-IN': [0x0a80, 0x0aff],
  'od-IN': [0x0b00, 0x0b7f],
  'ta-IN': [0x0b80, 0x0bff],
  'te-IN': [0x0c00, 0x0c7f],
  'kn-IN': [0x0c80, 0x0cff],
  'ml-IN': [0x0d00, 0x0d7f],
};

const ORDERED_LANGUAGES = ['hi-IN', 'mr-IN', 'bn-IN', 'pa-IN', 'gu-IN', 'od-IN', 'ta-IN', 'te-IN', 'kn-IN', 'ml-IN'];

export function detectLanguageFromText(text: string): string {
  if (!text) return 'en-IN';
  for (const lang of ORDERED_LANGUAGES) {
    const range = SCRIPT_RANGES[lang];
    if (!range) continue;
    for (let code = range[0]; code <= range[1]; code += 1) {
      if (code === 0x0964 || code === 0x0965) continue;
      if (text.includes(String.fromCharCode(code))) return lang;
    }
  }
  return 'en-IN';
}

/** Rough check that text is already in the target language's script (avoids paid translation calls). */
export function looksLikeLanguage(text: string, language: string): boolean {
  if (!text || !text.trim()) return true;
  if (language === 'en-IN') return !/[\u0900-\u0DFF]/.test(text) && /[A-Za-z]/.test(text);
  const range = SCRIPT_RANGES[language];
  if (!range) return false;
  let targetChars = 0;
  for (let code = range[0]; code <= range[1]; code += 1) {
    if (text.includes(String.fromCharCode(code))) targetChars += 1;
  }
  if (targetChars === 0) return false;
  for (const [lang, other] of Object.entries(SCRIPT_RANGES)) {
    if (lang === language) continue;
    if (other[0] === range[0] && other[1] === range[1]) continue;
    for (let code = other[0]; code <= other[1]; code += 1) {
      if (code === 0x0964 || code === 0x0965) continue;
      if (text.includes(String.fromCharCode(code))) return false;
    }
  }
  return true;
}
