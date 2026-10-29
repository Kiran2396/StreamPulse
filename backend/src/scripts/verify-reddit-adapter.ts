import {
  RedditAdapter,
  RedditConfigurationError,
  RedditRateLimitError,
  RedditAuthError,
} from '../ingestion/sources/reddit.adapter';
import { YouTubeAdapter } from '../ingestion/sources/youtube.adapter';
import { HackerNewsAdapter } from '../ingestion/sources/hackernews.adapter';
import { ContentMapper } from '../ingestion/mappers/content.mapper';
import { IngestionValidator } from '../ingestion/validators/ingestion.validator';
import { ExternalRecord } from '../ingestion/types';
import { RawPostMessage } from '../kafka/kafka.types';

// ============================================================================
// Deterministic Mock Fixtures for Offline Credential-Free Testing
// ============================================================================

const MOCK_TOKEN_SUCCESS = {
  access_token: 'mock_reddit_bearer_token_xyz123',
  token_type: 'bearer',
  expires_in: 3600,
  scope: '*',
};

const MOCK_TOKEN_AUTH_FAILURE = {
  error: 'invalid_grant',
  message: 'Invalid credentials provided.',
};

const MOCK_SUBMISSIONS_RESPONSE = {
  kind: 'Listing',
  data: {
    after: 't3_mock_sub_002',
    dist: 3,
    children: [
      {
        kind: 't3',
        data: {
          id: 'mock_sub_001',
          name: 't3_mock_sub_001',
          title: 'Distributed Stream Processing with Kafka and Spark',
          selftext: 'Deep dive into stream-table duality and exactly-once processing semantics.',
          author: 'stream_architect',
          subreddit: 'technology',
          score: 842,
          upvote_ratio: 0.96,
          num_comments: 18,
          permalink: '/r/technology/comments/mock_sub_001/distributed_stream_processing/',
          created_utc: 1729850000,
          is_self: true,
          over_18: false,
          domain: 'self.technology',
        },
      },
      {
        kind: 't3',
        data: {
          id: 'mock_sub_002',
          name: 't3_mock_sub_002',
          title: 'Breakthrough in Real-Time NLP Sentiment Models',
          selftext: '',
          author: 'nlp_researcher',
          subreddit: 'technology',
          score: 412,
          upvote_ratio: 0.91,
          num_comments: 4,
          permalink: '/r/technology/comments/mock_sub_002/breakthrough_in_real_time_nlp/',
          created_utc: 1729853600,
          is_self: false,
          over_18: false,
          domain: 'arxiv.org',
        },
      },
      // Deleted/removed item - should be cleanly filtered out
      {
        kind: 't3',
        data: {
          id: 'mock_sub_deleted',
          name: 't3_mock_sub_deleted',
          title: '[deleted]',
          selftext: '[deleted]',
          author: '[deleted]',
          subreddit: 'technology',
          score: 0,
          upvote_ratio: 0.5,
          num_comments: 0,
          permalink: '/r/technology/comments/mock_sub_deleted/deleted/',
          created_utc: 1729854000,
          is_self: true,
          over_18: false,
        },
      },
    ],
  },
};

const MOCK_COMMENTS_SUB1_RESPONSE = [
  // Listing [0]: Submission post
  {
    kind: 'Listing',
    data: {
      children: [
        {
          kind: 't3',
          data: {
            id: 'mock_sub_001',
            title: 'Distributed Stream Processing with Kafka and Spark',
          },
        },
      ],
    },
  },
  // Listing [1]: Top-level comments
  {
    kind: 'Listing',
    data: {
      children: [
        {
          kind: 't1',
          data: {
            id: 'mock_cmt_201',
            name: 't1_mock_cmt_201',
            body: 'The throughput benchmark graphs in this writeup are phenomenal.',
            author: 'dataguy99',
            subreddit: 'technology',
            score: 73,
            created_utc: 1729851200,
            parent_id: 't3_mock_sub_001',
            link_id: 't3_mock_sub_001',
            permalink: '/r/technology/comments/mock_sub_001/distributed_stream_processing/mock_cmt_201/',
          },
        },
        // Removed comment body - should be filtered out
        {
          kind: 't1',
          data: {
            id: 'mock_cmt_removed',
            name: 't1_mock_cmt_removed',
            body: '[removed]',
            author: '[deleted]',
            subreddit: 'technology',
            score: 1,
            created_utc: 1729851300,
            parent_id: 't3_mock_sub_001',
            link_id: 't3_mock_sub_001',
          },
        },
        // 'more' stub - should be safely ignored
        {
          kind: 'more',
          data: {
            count: 12,
            children: ['mock_cmt_202', 'mock_cmt_203'],
          },
        },
      ],
    },
  },
];

let passedCount = 0;
let failedCount = 0;

function assert(condition: boolean, testName: string, detail: string = '') {
  if (condition) {
    console.log(`[PASS] ${testName}`);
    passedCount++;
  } else {
    console.error(`[FAIL] ${testName} - ${detail}`);
    failedCount++;
  }
}

async function runAllTests() {
  console.log('======================================================================');
  console.log('[verify-reddit-adapter] Phase 11 Reddit API Integration Tests');
  console.log('  Deterministic, Credential-Free, Offline Unit & Integration Test Suite');
  console.log('======================================================================\n');

  // TEST 1: Default configuration is disabled & unconfigured without credentials
  try {
    const defaultAdapter = new RedditAdapter({
      clientId: '',
      clientSecret: '',
      userAgent: '',
      enabled: false,
    });
    assert(!defaultAdapter.isEnabled(), 'Test 1a: Adapter is disabled by default');
    assert(!defaultAdapter.isConfigured(), 'Test 1b: Adapter is unconfigured without credentials');
  } catch (err: any) {
    assert(false, 'Test 1', err.message);
  }

  // TEST 2: Enabled ingestion without credentials throws clear RedditConfigurationError
  try {
    const unconfiguredAdapter = new RedditAdapter({
      clientId: '',
      clientSecret: '',
      userAgent: '',
      enabled: true,
    });
    let threwExpected = false;
    try {
      await unconfiguredAdapter.fetchRecords(10);
    } catch (err: any) {
      if (err instanceof RedditConfigurationError) {
        threwExpected = true;
      }
    }
    assert(threwExpected, 'Test 2: Enabled ingestion without credentials throws RedditConfigurationError cleanly');
  } catch (err: any) {
    assert(false, 'Test 2', err.message);
  }

  // TEST 3: OAuth token acquisition failure with invalid credentials throws RedditAuthError
  try {
    const mockAuthFailFetch: typeof fetch = async (input: RequestInfo | URL) => {
      const url = input.toString();
      if (url.includes('/api/v1/access_token')) {
        return new Response(JSON.stringify(MOCK_TOKEN_AUTH_FAILURE), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({}), { status: 404 });
    };

    const authFailAdapter = new RedditAdapter({
      clientId: 'invalid_client',
      clientSecret: 'invalid_secret',
      userAgent: 'test-agent',
      enabled: true,
      fetchFn: mockAuthFailFetch,
    });

    let threwAuthError = false;
    try {
      await authFailAdapter.getOrFetchAccessToken();
    } catch (err: any) {
      if (err instanceof RedditAuthError) {
        threwAuthError = true;
      }
    }
    assert(threwAuthError, 'Test 3: OAuth token endpoint 401 throws RedditAuthError without crashing');
  } catch (err: any) {
    assert(false, 'Test 3', err.message);
  }

  // TEST 4: OAuth token caching works (does not re-request token on second call)
  try {
    let tokenRequests = 0;
    const mockAuthSuccessFetch: typeof fetch = async (input: RequestInfo | URL) => {
      const url = input.toString();
      if (url.includes('/api/v1/access_token')) {
        tokenRequests++;
        return new Response(JSON.stringify(MOCK_TOKEN_SUCCESS), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({}), { status: 404 });
    };

    const cachingAdapter = new RedditAdapter({
      clientId: 'mock_client_id',
      clientSecret: 'mock_client_secret',
      userAgent: 'test-agent',
      enabled: true,
      fetchFn: mockAuthSuccessFetch,
    });

    const token1 = await cachingAdapter.getOrFetchAccessToken();
    const token2 = await cachingAdapter.getOrFetchAccessToken();

    assert(token1 === 'mock_reddit_bearer_token_xyz123', 'Test 4a: First token request returns valid bearer token');
    assert(token2 === token1, 'Test 4b: Second token request returns identical cached token');
    assert(tokenRequests === 1, `Test 4c: Only 1 HTTP request made for token (cached in-memory), got ${tokenRequests}`);
  } catch (err: any) {
    assert(false, 'Test 4', err.message);
  }

  // TEST 5: Mocked fetch parses and normalizes Reddit submissions & comments correctly
  try {
    const mockApiFetch: typeof fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = input.toString();
      if (url.includes('/api/v1/access_token')) {
        return new Response(JSON.stringify(MOCK_TOKEN_SUCCESS), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/r/technology/hot.json')) {
        return new Response(JSON.stringify(MOCK_SUBMISSIONS_RESPONSE), {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'x-ratelimit-remaining': '598.0',
            'x-ratelimit-reset': '580',
            'x-ratelimit-used': '2',
          },
        });
      }
      if (url.includes('/comments/mock_sub_001.json')) {
        return new Response(JSON.stringify(MOCK_COMMENTS_SUB1_RESPONSE), {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'x-ratelimit-remaining': '597.0',
            'x-ratelimit-reset': '579',
          },
        });
      }
      if (url.includes('/comments/mock_sub_002.json')) {
        return new Response(JSON.stringify([{}, { kind: 'Listing', data: { children: [] } }]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ kind: 'Listing', data: { children: [] } }), { status: 200 });
    };

    const adapter = new RedditAdapter({
      clientId: 'mock_client_id',
      clientSecret: 'mock_client_secret',
      userAgent: 'web:capstone:v1.0.0 (by /u/tester)',
      enabled: true,
      fetchFn: mockApiFetch,
      subreddits: ['technology'],
      limit: 10,
      fetchComments: true,
      maxCommentsPerSubmission: 5,
    });

    const records = await adapter.fetchRecords(10);

    // Filtered out deleted submission and removed comment, leaving:
    // 2 valid submissions + 1 valid comment = 3 total records
    assert(records.length === 3, `Test 5a: Fetched 3 items (2 submissions + 1 eligible comment), got ${records.length}`);

    // Verify submission 1 structure
    const sub1 = records.find((r) => r.externalId === 'reddit_submission_mock_sub_001');
    assert(Boolean(sub1), 'Test 5b: Found sub1 with externalId reddit_submission_mock_sub_001');
    assert(sub1?.source === 'reddit', 'Test 5c: Submission source is reddit');
    assert(sub1?.contentType === 'submission', 'Test 5d: Submission contentType is "submission"');
    assert(sub1?.author === 'stream_architect', 'Test 5e: Author mapped correctly');
    assert(sub1?.title === 'Distributed Stream Processing with Kafka and Spark', 'Test 5f: Title mapped correctly');
    assert(Boolean(sub1?.text && sub1.text.includes('stream-table duality')), 'Test 5g: Text includes title and selftext');
    assert(sub1?.url === 'https://www.reddit.com/r/technology/comments/mock_sub_001/distributed_stream_processing/', 'Test 5h: Canonical URL is valid');
    assert(sub1?.timestamp instanceof Date, 'Test 5i: Created timestamp parsed as Date');
    assert(sub1?.metadata?.subreddit === 'technology', 'Test 5j: Metadata contains subreddit');
    assert(sub1?.metadata?.score === 842, 'Test 5k: Metadata contains score');
    assert(sub1?.metadata?.upvoteRatio === 0.96, 'Test 5l: Metadata contains upvote ratio');

    // Verify comment structure
    const cmt1 = records.find((r) => r.externalId === 'reddit_comment_mock_cmt_201');
    assert(Boolean(cmt1), 'Test 5m: Found comment with externalId reddit_comment_mock_cmt_201');
    assert(cmt1?.source === 'reddit', 'Test 5n: Comment source is reddit');
    assert(cmt1?.contentType === 'comment', 'Test 5o: Comment contentType is "comment"');
    assert(cmt1?.author === 'dataguy99', 'Test 5p: Comment author mapped correctly');
    assert(cmt1?.text === 'The throughput benchmark graphs in this writeup are phenomenal.', 'Test 5q: Comment text mapped from body');
    assert(cmt1?.title === 'Comment on: Distributed Stream Processing with Kafka and Spark', 'Test 5r: Comment title references parent submission');
    assert(cmt1?.metadata?.parentId === 't3_mock_sub_001', 'Test 5s: Comment metadata links parentId');

    // Check rate limit header parsing
    const rateLimit = adapter.getRateLimitInfo();
    assert(rateLimit.remaining === 597.0, `Test 5t: Parsed x-ratelimit-remaining header (${rateLimit.remaining})`);

  } catch (err: any) {
    assert(false, 'Test 5', err.message);
  }

  // TEST 6: Deleted and removed content is cleanly skipped
  try {
    const mockDeleteFetch: typeof fetch = async (input: RequestInfo | URL) => {
      const url = input.toString();
      if (url.includes('/api/v1/access_token')) {
        return new Response(JSON.stringify(MOCK_TOKEN_SUCCESS), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      return new Response(
        JSON.stringify({
          kind: 'Listing',
          data: {
            children: [
              {
                kind: 't3',
                data: {
                  id: 'del_1',
                  title: '[removed]',
                  selftext: '[removed]',
                  author: '[deleted]',
                },
              },
            ],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    const delAdapter = new RedditAdapter({
      clientId: 'mock_id',
      clientSecret: 'mock_secret',
      userAgent: 'test-agent',
      enabled: true,
      fetchFn: mockDeleteFetch,
      fetchComments: false,
    });

    const records = await delAdapter.fetchRecords(5);
    assert(records.length === 0, `Test 6: Deleted/removed submission was cleanly ignored (0 records), got ${records.length}`);
  } catch (err: any) {
    assert(false, 'Test 6', err.message);
  }

  // TEST 7: Rate limit HTTP 429 throws RedditRateLimitError with reset duration
  try {
    const mockRateLimitFetch: typeof fetch = async (input: RequestInfo | URL) => {
      const url = input.toString();
      if (url.includes('/api/v1/access_token')) {
        return new Response(JSON.stringify(MOCK_TOKEN_SUCCESS), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      return new Response(JSON.stringify({ message: 'Too Many Requests', error: 429 }), {
        status: 429,
        headers: {
          'Content-Type': 'application/json',
          'x-ratelimit-remaining': '0.0',
          'x-ratelimit-reset': '120',
        },
      });
    };

    const rateLimitedAdapter = new RedditAdapter({
      clientId: 'mock_id',
      clientSecret: 'mock_secret',
      userAgent: 'test-agent',
      enabled: true,
      fetchFn: mockRateLimitFetch,
    });

    let threwRateLimit = false;
    let resetTime: number | undefined;
    try {
      await rateLimitedAdapter.fetchRecords(5);
    } catch (err: any) {
      if (err instanceof RedditRateLimitError) {
        threwRateLimit = true;
        resetTime = err.resetSeconds;
      }
    }
    assert(threwRateLimit, 'Test 7a: HTTP 429 throws RedditRateLimitError without continuous retry');
    assert(resetTime === 120, `Test 7b: RedditRateLimitError captured resetSeconds=120, got ${resetTime}`);
  } catch (err: any) {
    assert(false, 'Test 7', err.message);
  }

  // TEST 8: Transient HTTP 503 recovers with exponential backoff
  try {
    let attempts = 0;
    const mockRetryFetch: typeof fetch = async (input: RequestInfo | URL) => {
      const url = input.toString();
      if (url.includes('/api/v1/access_token')) {
        return new Response(JSON.stringify(MOCK_TOKEN_SUCCESS), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      attempts++;
      if (attempts === 1) {
        return new Response(JSON.stringify({ message: 'Service Unavailable' }), { status: 503 });
      }
      return new Response(
        JSON.stringify({
          kind: 'Listing',
          data: {
            children: [
              {
                kind: 't3',
                data: {
                  id: 'recovered_sub_01',
                  title: 'Stream Processing After 503 Recovery',
                  selftext: 'Successfully processed after backoff.',
                  author: 'resilient_dev',
                  permalink: '/r/technology/comments/recovered/',
                  created_utc: 1729855000,
                },
              },
            ],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    const retryAdapter = new RedditAdapter({
      clientId: 'mock_id',
      clientSecret: 'mock_secret',
      userAgent: 'test-agent',
      enabled: true,
      fetchFn: mockRetryFetch,
      subreddits: ['technology'],
      maxRetries: 2,
      initialRetryDelayMs: 20, // fast backoff for tests
      fetchComments: false,
    });

    const records = await retryAdapter.fetchRecords(5);
    assert(attempts === 2, `Test 8a: Retried after initial 503 (attempt count 2), got ${attempts}`);
    assert(records.length === 1, 'Test 8b: Successfully recovered and retrieved submission');
    assert(records[0]?.externalId === 'reddit_submission_recovered_sub_01', 'Test 8c: Mapped recovered submission ID correctly');
  } catch (err: any) {
    assert(false, 'Test 8', err.message);
  }

  // TEST 9: ContentMapper maps Reddit ExternalRecord to IPost and validates schema
  try {
    const sampleRedditRecord: ExternalRecord = {
      externalId: 'reddit_submission_test99',
      source: 'reddit',
      title: 'Real-Time Sentiment Classification',
      text: 'Streaming pipeline architecture using Kafka and Spark Structured Streaming.',
      url: 'https://www.reddit.com/r/technology/comments/test99/',
      author: 'stream_dev',
      timestamp: new Date('2026-10-25T14:00:00Z'),
      publishedAt: new Date('2026-10-25T14:00:00Z'),
      ingestedAt: new Date('2026-10-28T09:00:00Z'),
      contentType: 'submission',
      metadata: { subreddit: 'technology', score: 320 },
    };

    const postData = ContentMapper.mapToPost(sampleRedditRecord);
    assert(postData.externalId === 'reddit_submission_test99', 'Test 9a: ContentMapper mapped externalId');
    assert(postData.source === 'reddit', 'Test 9b: ContentMapper mapped source to reddit');
    assert(postData.title === 'Real-Time Sentiment Classification', 'Test 9c: ContentMapper mapped title');
    assert(postData.url === 'https://www.reddit.com/r/technology/comments/test99/', 'Test 9d: ContentMapper mapped URL');
    assert(postData.contentType === 'submission', 'Test 9e: ContentMapper mapped contentType');
    assert(IngestionValidator.isValid(postData), 'Test 9f: IngestionValidator confirms mapped post is valid');
  } catch (err: any) {
    assert(false, 'Test 9', err.message);
  }

  // TEST 10: ContentMapper maps Reddit ExternalRecord to Kafka message payload
  try {
    const sampleRecord: ExternalRecord = {
      externalId: 'reddit_comment_cmt888',
      source: 'reddit',
      title: 'Comment on: Real-Time Pipelines',
      text: 'VADER sentiment model performs remarkably well on conversational Reddit comments.',
      url: 'https://www.reddit.com/r/technology/comments/test99/cmt888/',
      author: 'ml_practitioner',
      timestamp: new Date('2026-10-26T15:00:00Z'),
      contentType: 'comment',
      metadata: { parentId: 't3_test99' },
    };

    const kafkaMsg: RawPostMessage = ContentMapper.mapToKafkaMessage(sampleRecord);
    assert(kafkaMsg.externalId === 'reddit_comment_cmt888', 'Test 10a: Kafka message has externalId');
    assert(kafkaMsg.source === 'reddit', 'Test 10b: Kafka message has source reddit');
    assert(kafkaMsg.timestamp === '2026-10-26T15:00:00.000Z', 'Test 10c: Kafka message timestamp is ISO string');
    assert(kafkaMsg.title === 'Comment on: Real-Time Pipelines', 'Test 10d: Kafka message has title');
    assert(Boolean(kafkaMsg.text && kafkaMsg.text.includes('conversational Reddit')), 'Test 10e: Kafka message has text');
    // Ensure internal or sensitive fields are not published to Kafka
    assert((kafkaMsg as any)._id === undefined, 'Test 10f: Kafka message has no internal _id');
    assert((kafkaMsg as any).accessToken === undefined, 'Test 10g: Kafka message has no accessToken');
  } catch (err: any) {
    assert(false, 'Test 10', err.message);
  }

  // TEST 11: Regression - Hacker News and YouTube adapters still construct and function
  try {
    const hn = new HackerNewsAdapter();
    assert(Boolean(hn), 'Test 11a: HackerNewsAdapter instantiates cleanly without regression');

    const yt = new YouTubeAdapter({ apiKey: '', enabled: false });
    assert(Boolean(yt), 'Test 11b: YouTubeAdapter instantiates cleanly without regression');
    assert(!yt.isEnabled(), 'Test 11c: YouTubeAdapter retains its disabled-by-default behavior');
  } catch (err: any) {
    assert(false, 'Test 11', err.message);
  }

  // TEST 12: Limit clamping and multi-subreddit pagination
  try {
    const mockMultiSubFetch: typeof fetch = async (input: RequestInfo | URL) => {
      const url = input.toString();
      if (url.includes('/api/v1/access_token')) {
        return new Response(JSON.stringify(MOCK_TOKEN_SUCCESS), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      const sub = url.includes('/r/programming') ? 'programming' : 'technology';
      return new Response(
        JSON.stringify({
          kind: 'Listing',
          data: {
            children: [
              {
                kind: 't3',
                data: {
                  id: `${sub}_post_1`,
                  title: `Top Post in r/${sub}`,
                  selftext: 'Content here',
                  author: 'dev',
                  permalink: `/r/${sub}/comments/${sub}_post_1/`,
                  created_utc: 1729856000,
                },
              },
            ],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    const multiAdapter = new RedditAdapter({
      clientId: 'mock_id',
      clientSecret: 'mock_secret',
      userAgent: 'test-agent',
      enabled: true,
      fetchFn: mockMultiSubFetch,
      subreddits: ['technology', 'programming'],
      fetchComments: false,
    });

    const records = await multiAdapter.fetchRecords(2);
    assert(records.length === 2, `Test 12a: Successfully fetched across multiple subreddits up to limit 2, got ${records.length}`);
    assert(records[0]?.metadata?.subreddit === 'technology', 'Test 12b: First record from r/technology');
    assert(records[1]?.metadata?.subreddit === 'programming', 'Test 12c: Second record from r/programming');
  } catch (err: any) {
    assert(false, 'Test 12', err.message);
  }

  console.log('\n======================================================================');
  console.log(`[verify-reddit-adapter] Summary: ${passedCount} passed, ${failedCount} failed`);
  console.log('======================================================================');

  if (failedCount > 0) {
    process.exit(1);
  }
}

runAllTests().catch((err) => {
  console.error('[verify-reddit-adapter] Fatal error running tests:', err);
  process.exit(1);
});
