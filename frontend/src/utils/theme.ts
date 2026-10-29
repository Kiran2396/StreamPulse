export type Theme = 'dark' | 'light';

export const THEME_STORAGE_KEY = 'theme';

/**
 * Resolves the theme to apply based on saved preference and system preferences.
 *
 * Rules:
 * 1. If a valid saved preference ('dark' | 'light') exists, it takes precedence.
 * 2. If no saved preference exists, respects the system color preference.
 * 3. Defaults safely to 'dark' if preferences cannot be determined.
 */
export function resolveThemePreference(
  savedPreference?: string | null,
  systemPrefersDark: boolean = true
): Theme {
  if (savedPreference === 'dark' || savedPreference === 'light') {
    return savedPreference;
  }
  return systemPrefersDark ? 'dark' : 'light';
}

/**
 * Returns the opposite theme for toggling.
 */
export function getNextTheme(current: Theme): Theme {
  return current === 'dark' ? 'light' : 'dark';
}

/**
 * Safely reads the theme from localStorage with fallback.
 */
export function getStoredTheme(): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(THEME_STORAGE_KEY);
    }
  } catch {
    // Storage access restricted (e.g. sandboxed iframe or private browsing)
  }
  return null;
}

/**
 * Safely writes the theme to localStorage.
 */
export function setStoredTheme(theme: Theme): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    }
  } catch {
    // Storage access restricted
  }
}

/**
 * Updates DOM root classList and data-theme attribute.
 */
export function applyThemeToElement(element: HTMLElement, theme: Theme): void {
  if (!element) return;
  if (theme === 'dark') {
    element.classList.add('dark');
  } else {
    element.classList.remove('dark');
  }
  element.setAttribute('data-theme', theme);
}
