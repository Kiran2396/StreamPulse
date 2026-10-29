import { getAvailableSources, SUPPORTED_SOURCES } from './sourceFilter.ts';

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

console.log('[test:source-filter] Running source filter verification tests...');

// 1. All supported sources defined
assertEqual(SUPPORTED_SOURCES, [
  'hacker-news',
  'youtube',
  'reddit',
  'edge-collector',
], 'Supported sources list matches canonical contract');
console.log('✓ Test 1: Supported sources list defined correctly');

// 2. Filters out test harness and unsupported sources
const pollutedStats = [
  { source: 'hacker-news', count: 174 },
  { source: 'youtube', count: 51 },
  { source: 'test-runner', count: 15 },
  { source: 'edge-collector', count: 12 },
  { source: 'nlp-test-harness', count: 6 },
  { source: 'spark-test-harness', count: 5 },
  { source: 'reddit', count: 2 },
  { source: 'test-harness', count: 2 },
  { source: 'test', count: 1 },
  { source: 'manual', count: 1 },
  { source: 'nlp-fallback-test', count: 1 },
];

const result = getAvailableSources(pollutedStats);

// Must only contain supported sources with data
assertEqual(result, [
  'hacker-news',
  'youtube',
  'reddit',
  'edge-collector',
], 'Result contains only active supported sources');
console.log('✓ Test 2: Test-harness sources (test-runner, nlp-test-harness, spark-test-harness, etc.) are strictly excluded');

// 3. Does not contain test sources
for (const testSrc of [
  'test-runner',
  'nlp-test-harness',
  'spark-test-harness',
  'test-harness',
  'test',
  'manual',
  'nlp-fallback-test',
]) {
  assertTrue(!result.includes(testSrc), `Should not include ${testSrc}`);
}
console.log('✓ Test 3: Verified absence of all test harness sources');

// 4. Case-insensitivity and whitespace trimming
const dirtyStats = [
  { source: ' HACKER-NEWS ', count: 10 },
  { source: 'YouTube', count: 2 },
];
assertEqual(getAvailableSources(dirtyStats), ['hacker-news', 'youtube'], 'Normalizes casing and whitespace');
console.log('✓ Test 4: Normalizes casing and whitespace cleanly');

// 5. Excludes supported sources with zero count when others are active
const partialStats = [
  { source: 'hacker-news', count: 5 },
  { source: 'youtube', count: 0 },
];
assertEqual(getAvailableSources(partialStats), ['hacker-news'], 'Excludes zero-count sources');
console.log('✓ Test 5: Excludes zero-count sources when other active sources exist');

// 6. Graceful fallback when stats is null or empty
assertEqual(getAvailableSources(null), [
  'hacker-news',
  'youtube',
  'reddit',
  'edge-collector',
], 'Fallback on null stats');
assertEqual(getAvailableSources([]), [
  'hacker-news',
  'youtube',
  'reddit',
  'edge-collector',
], 'Fallback on empty stats');
console.log('✓ Test 6: Graceful fallback to all supported sources when stats is null/empty');

console.log('[test:source-filter] All 6 source filter tests PASSED successfully!');
