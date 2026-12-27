export type ThemeMood = 'passbook' | 'focus' | 'library';
export type ThemeBrightness = 'system' | 'light' | 'dark';
export type ResolvedBrightness = 'light' | 'dark';

export const MOOD_STORAGE_KEY = 'pakkakar_theme_mood';
export const BRIGHTNESS_STORAGE_KEY = 'pakkakar_theme_brightness';

export const VALID_MOODS: readonly ThemeMood[] = ['passbook', 'focus', 'library'];
export const VALID_BRIGHTNESS: readonly ThemeBrightness[] = ['system', 'light', 'dark'];

export const THEME_META_COLORS: Record<ThemeMood, Record<ResolvedBrightness, string>> = {
  passbook: { light: '#f7f3ea', dark: '#171922' },
  focus: { light: '#f3f2ee', dark: '#171d1a' },
  library: { light: '#f7eee7', dark: '#211a1d' },
};

export function isThemeMood(value: string | null | undefined): value is ThemeMood {
  return value === 'passbook' || value === 'focus' || value === 'library';
}

export function isThemeBrightness(value: string | null | undefined): value is ThemeBrightness {
  return value === 'system' || value === 'light' || value === 'dark';
}

export function resolveBrightness(
  pref: ThemeBrightness,
  systemPrefersDark: boolean
): ResolvedBrightness {
  if (pref === 'light' || pref === 'dark') return pref;
  return systemPrefersDark ? 'dark' : 'light';
}

export function readStoredThemePreferences(): {
  mood: ThemeMood;
  brightness: ThemeBrightness;
} {
  if (typeof window === 'undefined') {
    return { mood: 'passbook', brightness: 'system' };
  }
  try {
    const rawMood = window.localStorage.getItem(MOOD_STORAGE_KEY);
    const rawBrightness = window.localStorage.getItem(BRIGHTNESS_STORAGE_KEY);
    return {
      mood: isThemeMood(rawMood) ? rawMood : 'passbook',
      brightness: isThemeBrightness(rawBrightness) ? rawBrightness : 'system',
    };
  } catch {
    return { mood: 'passbook', brightness: 'system' };
  }
}

export function applyThemeToDocument(
  mood: ThemeMood,
  brightness: ThemeBrightness
): ResolvedBrightness {
  const prefersDark =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  const resolved = resolveBrightness(brightness, prefersDark);

  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.dataset.mood = mood;
    root.dataset.brightness = resolved;
    root.style.colorScheme = resolved;
    const themeColorMeta = document.querySelector('meta[name="theme-color"]');
    if (themeColorMeta) {
      themeColorMeta.setAttribute('content', THEME_META_COLORS[mood][resolved]);
    }
  }
  return resolved;
}

export function persistThemePreferences(
  mood: ThemeMood,
  brightness: ThemeBrightness
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MOOD_STORAGE_KEY, mood);
    window.localStorage.setItem(BRIGHTNESS_STORAGE_KEY, brightness);
  } catch {
    // Ignore storage quota errors
  }
}

// Blocking inline script prevents any light/dark or mood flash before hydration
export const THEME_PREPAINT_SCRIPT = `(() => {
  try {
    var m = localStorage.getItem('${MOOD_STORAGE_KEY}');
    var b = localStorage.getItem('${BRIGHTNESS_STORAGE_KEY}');
    var mood = (m === 'passbook' || m === 'focus' || m === 'library') ? m : 'passbook';
    var pref = (b === 'system' || b === 'light' || b === 'dark') ? b : 'system';
    var dark = pref === 'dark' || (pref === 'system' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    var res = dark ? 'dark' : 'light';
    var d = document.documentElement;
    d.dataset.mood = mood;
    d.dataset.brightness = res;
    d.style.colorScheme = res;
  } catch (e) {}
})();`;
