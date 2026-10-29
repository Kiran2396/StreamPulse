/**
 * Supported source identifiers recognized by the capstone ingestion pipeline and API.
 */
export const SUPPORTED_SOURCES = [
  'hacker-news',
  'youtube',
  'reddit',
  'edge-collector',
] as const;

export type SupportedSource = (typeof SUPPORTED_SOURCES)[number];

export interface SourceCount {
  source: string;
  count?: number;
}

/**
 * Derives the list of selectable source filters for the dashboard.
 *
 * Rules:
 * 1. Only supported application sources ('hacker-news', 'youtube', 'reddit', 'edge-collector') are returned.
 * 2. Unrecognized or test-harness source names (e.g. 'test-runner', 'nlp-test-harness') are strictly excluded.
 * 3. When database stats are available, only supported sources with count > 0 are shown.
 * 4. When stats are not yet loaded (null/empty), defaults to the full supported source list.
 * 5. Returns sources in stable, canonical order.
 */
export function getAvailableSources(
  statsSources?: SourceCount[] | null
): string[] {
  if (!statsSources || statsSources.length === 0) {
    return [...SUPPORTED_SOURCES];
  }

  const supportedSet = new Set<string>(SUPPORTED_SOURCES);

  // Collect normalized source names from stats that are supported and have records (> 0)
  const activeSupported = new Set<string>();
  for (const item of statsSources) {
    if (!item || !item.source) continue;
    const normalized = item.source.toLowerCase().trim();
    if (supportedSet.has(normalized)) {
      if (item.count === undefined || item.count > 0) {
        activeSupported.add(normalized);
      }
    }
  }

  // Filter SUPPORTED_SOURCES to preserve canonical ordering and only include active sources
  const filtered = SUPPORTED_SOURCES.filter((src) => activeSupported.has(src));

  // If no supported sources have data yet (e.g. fresh database), fallback to configured sources
  return filtered.length > 0 ? filtered : [...SUPPORTED_SOURCES];
}
