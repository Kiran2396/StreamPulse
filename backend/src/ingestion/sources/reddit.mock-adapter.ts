import { DataSourceAdapter, ExternalRecord } from '../types';

export interface RedditMockItemDefinition {
  id: string;
  kind: 't3' | 't1';
  title: string;
  text: string;
  author: string;
  subreddit: string;
  score: number;
  upvoteRatio?: number;
  numComments?: number;
  parentId?: string;
  submissionId?: string;
}

/**
 * Deterministic synthetic demonstration fixtures.
 * Explicitly labeled as simulated mock content.
 * Does NOT contain real user handles, live URLs, or scraped data.
 */
export const DETERMINISTIC_REDDIT_FIXTURES: RedditMockItemDefinition[] = [
  // Item 1: High throughput streaming submission (positive/constructive tech sentiment)
  {
    id: 'mock_sub_101',
    kind: 't3',
    title: '[SIMULATED DEMO] High-Throughput Stream Processing with Kafka and Apache Spark 3.5',
    text: '[SIMULATED DEMO] Exploring distributed streaming architectures using Kafka KRaft mode and Spark Structured Streaming. Excellent performance gains and reliable stateful micro-batches observed across nodes.',
    author: 'mock_user_datapipe',
    subreddit: 'technology',
    score: 342,
    upvoteRatio: 0.94,
    numComments: 8,
  },
  // Item 2: Comment on Item 1
  {
    id: 'mock_cmt_102',
    kind: 't1',
    title: 'Comment on: [SIMULATED DEMO] High-Throughput Stream Processing with Kafka and Apache Spark 3.5',
    text: '[SIMULATED DEMO] Outstanding performance benchmarks! The end-to-end latency reduction under heavy burst traffic is truly impressive.',
    author: 'mock_user_distributed',
    subreddit: 'technology',
    score: 45,
    parentId: 't3_mock_sub_101',
    submissionId: 'mock_sub_101',
  },
  // Item 3: NLP Inference Pipeline submission (neutral/technical sentiment)
  {
    id: 'mock_sub_103',
    kind: 't3',
    title: '[SIMULATED DEMO] Real-Time Microservice Sentiment Inference Pipeline Architecture',
    text: '[SIMULATED DEMO] Technical report on decoupling streaming workers from Python VADER NLP inference containers using asynchronous HTTP endpoints.',
    author: 'mock_user_mleng',
    subreddit: 'programming',
    score: 185,
    upvoteRatio: 0.88,
    numComments: 3,
  },
  // Item 4: Comment on Item 3 (critical/negative sentiment for sentiment contrast)
  {
    id: 'mock_cmt_104',
    kind: 't1',
    title: 'Comment on: [SIMULATED DEMO] Real-Time Microservice Sentiment Inference Pipeline Architecture',
    text: '[SIMULATED DEMO] Unfortunate bottleneck observed under prolonged network timeouts. Error handling and bounded retries must be strictly maintained.',
    author: 'mock_user_sre',
    subreddit: 'programming',
    score: 12,
    parentId: 't3_mock_sub_103',
    submissionId: 'mock_sub_103',
  },
  // Item 5: Edge Collector synchronization submission
  {
    id: 'mock_sub_105',
    kind: 't3',
    title: '[SIMULATED DEMO] Durable SQLite Buffering for Edge Gateway Collection',
    text: '[SIMULATED DEMO] Architectural demonstration of edge telemetry queuing with WAL-mode SQLite buffering during broker outages.',
    author: 'mock_user_edgeiot',
    subreddit: 'technology',
    score: 95,
    upvoteRatio: 0.91,
    numComments: 2,
  },
];

export class RedditMockAdapter implements DataSourceAdapter {
  private fixtures: RedditMockItemDefinition[];

  constructor(customFixtures?: RedditMockItemDefinition[]) {
    this.fixtures = customFixtures || DETERMINISTIC_REDDIT_FIXTURES;
  }

  /**
   * Generates deterministic, synthetic Reddit-shaped submissions and comments.
   * Every record is explicitly tagged with `ingestionMode: 'mock'` and `isSimulated: true`.
   * Absolutely NO external HTTP requests or scraping are performed.
   */
  async fetchRecords(limit: number = 10): Promise<ExternalRecord[]> {
    const targetLimit = Math.max(1, Math.min(limit, 50));
    const records: ExternalRecord[] = [];
    const baseDate = new Date('2026-10-29T12:00:00.000Z');

    for (let i = 0; i < targetLimit; i++) {
      const fixture = this.fixtures[i % this.fixtures.length]!;
      // Provide unique sequential external ID if limit exceeds fixture array length
      const cycle = Math.floor(i / this.fixtures.length);
      const uniqueSuffix = cycle > 0 ? `_c${cycle}` : '';
      const isSubmission = fixture.kind === 't3';
      const recordId = isSubmission
        ? `reddit_mock_sub_${fixture.id.replace('mock_sub_', '')}${uniqueSuffix}`
        : `reddit_mock_cmt_${fixture.id.replace('mock_cmt_', '')}${uniqueSuffix}`;

      // Increment timestamp slightly per item for deterministic chronological ordering
      const itemTimestamp = new Date(baseDate.getTime() + i * 60000);

      const canonicalUrl = isSubmission
        ? `https://mock.reddit.local/r/${fixture.subreddit}/comments/${fixture.id}/synthetic_discussion/`
        : `https://mock.reddit.local/r/${fixture.subreddit}/comments/${fixture.submissionId || 'sub'}/#${fixture.id}`;

      records.push({
        externalId: recordId,
        source: 'reddit',
        author: fixture.author,
        title: fixture.title,
        text: fixture.text,
        url: canonicalUrl,
        timestamp: itemTimestamp,
        publishedAt: itemTimestamp,
        ingestedAt: new Date(),
        contentType: isSubmission ? 'submission' : 'comment',
        ingestionMode: 'mock',
        isSimulated: true,
        metadata: {
          subreddit: fixture.subreddit,
          score: fixture.score,
          upvoteRatio: fixture.upvoteRatio,
          numComments: fixture.numComments,
          parentId: fixture.parentId,
          submissionId: fixture.submissionId,
          isSimulated: true,
          ingestionMode: 'mock',
          syntheticFixture: true,
          notice: 'Demonstration synthetic record. Not from live Reddit API.',
        },
      });
    }

    return records;
  }
}

export const redditMockAdapter = new RedditMockAdapter();
