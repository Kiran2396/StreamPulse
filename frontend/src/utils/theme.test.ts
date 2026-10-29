import {
  resolveThemePreference,
  getNextTheme,
  applyThemeToElement,
  THEME_STORAGE_KEY,
} from './theme.ts';

function assertEqual<T>(actual: T, expected: T, message?: string) {
  const actualStr = JSON.stringify(actual);
  const expectedStr = JSON.stringify(expected);
  if (actualStr !== expectedStr) {
    throw new Error(`Assertion failed: ${message || ''}\nExpected: ${expectedStr}\nActual:   ${actualStr}`);
  }
}

function assertTrue(condition: boolean, message?: string) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message || ''}`);
  }
}

console.log('[test:theme] Running theme utility verification tests...');

// 1. Storage key
assertEqual(THEME_STORAGE_KEY, 'theme', 'Storage key is "theme"');
console.log('✓ Test 1: Storage key constant defined');

// 2. Saved preference takes precedence
assertEqual(resolveThemePreference('dark', false), 'dark', 'Saved dark overrides system light');
assertEqual(resolveThemePreference('light', true), 'light', 'Saved light overrides system dark');
console.log('✓ Test 2: Saved user preference takes precedence over system');

// 3. System preference respected when no saved choice exists
assertEqual(resolveThemePreference(null, true), 'dark', 'System dark applied when no saved preference');
assertEqual(resolveThemePreference(null, false), 'light', 'System light applied when no saved preference');
assertEqual(resolveThemePreference(undefined, true), 'dark', 'Undefined saved preference defaults to system dark');
assertEqual(resolveThemePreference(undefined, false), 'light', 'Undefined saved preference defaults to system light');
console.log('✓ Test 3: System preference respected on first visit');

// 4. Invalid saved string gracefully falls back to system preference
assertEqual(resolveThemePreference('invalid-theme', true), 'dark', 'Invalid saved string falls back to system dark');
assertEqual(resolveThemePreference('', false), 'light', 'Empty string falls back to system light');
console.log('✓ Test 4: Invalid storage values fall back safely');

// 5. Toggle behavior
assertEqual(getNextTheme('dark'), 'light', 'Dark toggles to light');
assertEqual(getNextTheme('light'), 'dark', 'Light toggles to dark');
console.log('✓ Test 5: Next theme toggles reciprocally');

// 6. DOM element class and attribute application mock
class MockClassList {
  classes = new Set<string>();
  add(cls: string) { this.classes.add(cls); }
  remove(cls: string) { this.classes.delete(cls); }
  contains(cls: string) { return this.classes.has(cls); }
}

class MockElement {
  classList = new MockClassList();
  attributes: Record<string, string> = {};
  setAttribute(k: string, v: string) { this.attributes[k] = v; }
  getAttribute(k: string) { return this.attributes[k]; }
}

const mockEl = new MockElement() as any;

applyThemeToElement(mockEl, 'dark');
assertTrue(mockEl.classList.contains('dark'), 'Dark class applied to element');
assertEqual(mockEl.getAttribute('data-theme'), 'dark', 'data-theme attribute set to dark');

applyThemeToElement(mockEl, 'light');
assertTrue(!mockEl.classList.contains('dark'), 'Dark class removed from element in light mode');
assertEqual(mockEl.getAttribute('data-theme'), 'light', 'data-theme attribute set to light');
console.log('✓ Test 6: DOM class and attribute updates correctly for both themes');

console.log('[test:theme] All 6 theme tests PASSED successfully!');
