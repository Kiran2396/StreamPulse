import {
  YouTubeAdapter,
  YouTubeConfigurationError,
  YouTubeQuotaError,
  YouTubeAuthError,
  CommentsDisabledError,
} from '../ingestion/sources/youtube.adapter';
import { HackerNewsAdapter } from '../ingestion/sources/hackernews.adapter';
import { ContentMapper } from '../ingestion/mappers/content.mapper';
import { HackerNewsMapper } from '../ingestion/mappers/hackernews.mapper';
import { IngestionValidator } from '../ingestion/validators/ingestion.validator';
import { ExternalRecord } from '../ingestion/types';
import { RawPostMessage } from '../kafka/kafka.types';

// Deterministic mock fixtures for offline testing
const MOCK_SEARCH_RESPONSE = {
  items: [
    {
      id: { kind: 'youtube#video', videoId: 'mock_vid_001' },
      snippet: {
        title: 'Mock Autonomous Streaming Systems',
        description: 'Comprehensive overview of distributed streaming architectures using Kafka and Spark.',
        channelTitle: 'Tech Architecture Network',
        channelId: 'UC_tech_001',
        publishedAt: '2026-10-20T10:00:00Z',
        liveBroadcastContent: 'none',
      },
    },
    {
      id: { kind: 'youtube#video', videoId: 'mock_vid_002' },
      snippet: {
        title: 'High Throughput Real-Time NLP',
        description: 'Deep dive into stream-based sentiment analysis microservices.',
        channelTitle: 'Data Engineering Pro',
        channelId: 'UC_data_002',
        publishedAt: '2026-10-21T11:00:00Z',
        liveBroadcastContent: 'none',
      },
    },
  ],
};

const MOCK_COMMENTS_VID1_RESPONSE = {
  items: [
    {
      id: 'thread_cmt_101',
      snippet: {
        videoId: 'mock_vid_001',
        topLevelComment: {
          id: 'mock_cmt_101',
          snippet: {
            authorDisplayName: 'Jane Streamer',
            textDisplay: 'Fantastic explanation of distributed backpressure and exactly-once processing!',
            publishedAt: '2026-10-20T12:00:00Z',
            likeCount: 42,
            authorChannelUrl: 'http://youtube.com/@janestreamer',
          },
        },
      },
    },
  ],
};

const MOCK_COMMENTS_DISABLED_RESPONSE = {
  error: {
    errors: [
      {
        domain: 'youtube.commentThread',
        reason: 'commentsDisabled',
        message: 'The video identified by videoId parameter has disabled comments.',
      },
    ],
    code: 403,
    message: 'The video identified by videoId parameter has disabled comments.',
  },
};

const MOCK_QUOTA_ERROR_RESPONSE = {
  error: {
    errors: [
      {
        domain: 'youtube.quota',
        reason: 'quotaExceeded',
        message: 'The request cannot be completed because you have exceeded your quota.',
      },
    ],
    code: 403,
    message: 'Quota exceeded',
  },
};

const MOCK_AUTH_ERROR_RESPONSE = {
  error: {
    errors: [
      {
        domain: 'usageLimits',
        reason: 'keyInvalid',
        message: 'API key not valid. Please pass a valid API key.',
      },
    ],
    code: 400,
    message: 'API key not valid.',
  },
};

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
  console.log('[verify-youtube-adapter] Phase 10 YouTube Data API Integration Tests');
  console.log('  Deterministic, Credential-Free, Offline Unit & Integration Test Suite');
  console.log('======================================================================\n');

  // TEST 1: Default configuration is disabled & unconfigured without API key
  try {
    const defaultAdapter = new YouTubeAdapter({ apiKey: '', enabled: false });
    assert(!defaultAdapter.isEnabled(), 'Test 1a: Adapter is disabled by default');
    assert(!defaultAdapter.isConfigured(), 'Test 1b: Adapter is unconfigured without API key');
  } catch (err: any) {
    assert(false, 'Test 1', err.message);
  }

  // TEST 2: Enabled ingestion without key throws clear configuration error without crashing
  try {
    const unconfiguredAdapter = new YouTubeAdapter({ apiKey: '', enabled: true });
    let threwExpected = false;
    try {
      await unconfiguredAdapter.fetchRecords(10);
    } catch (err: any) {
      if (err instanceof YouTubeConfigurationError) {
        threwExpected = true;
      }
    }
    assert(threwExpected, 'Test 2: Enabled ingestion without key throws YouTubeConfigurationError cleanly');
  } catch (err: any) {
    assert(false, 'Test 2', err.message);
  }

  // TEST 3: Mocked fetch parses and normalizes video records correctly
  try {
    const mockFetch: typeof fetch = async (input: RequestInfo | URL) => {
      const url = input.toString();
      if (url.includes('/search')) {
        return new Response(JSON.stringify(MOCK_SEARCH_RESPONSE), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (url.includes('/commentThreads') && url.includes('mock_vid_001')) {
        return new Response(JSON.stringify(MOCK_COMMENTS_VID1_RESPONSE), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (url.includes('/commentThreads') && url.includes('mock_vid_002')) {
        return new Response(JSON.stringify(MOCK_COMMENTS_DISABLED_RESPONSE), { status: 403, headers: { 'Content-Type': 'application/json' } });
      }
      return new Response(JSON.stringify({ items: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };

    const adapter = new YouTubeAdapter({
      apiKey: 'mock_test_key',
      enabled: true,
      fetchFn: mockFetch,
      searchQueries: ['distributed streaming'],
      maxResults: 10,
      fetchComments: true,
    });

    const records = await adapter.fetchRecords(10);
    
    // Check that records were produced
    assert(records.length === 3, `Test 3a: Fetched 3 items (2 videos + 1 eligible comment), got ${records.length}`);

    // Verify video record structure
    const video1 = records.find((r) => r.externalId === 'yt_video_mock_vid_001');
    assert(Boolean(video1), 'Test 3b: Found video1 with externalId yt_video_mock_vid_001');
    assert(video1?.source === 'youtube', 'Test 3c: Video source is youtube');
    assert(video1?.contentType === 'video', 'Test 3d: Video contentType is "video"');
    assert(video1?.url === 'https://www.youtube.com/watch?v=mock_vid_001', 'Test 3e: Canonical video URL is valid');
    assert(video1?.author === 'Tech Architecture Network', 'Test 3f: Channel title mapped to author');
    assert(Boolean(video1?.text && video1.text.includes('Kafka')), 'Test 3g: Text contains description');
    assert(video1?.timestamp instanceof Date, 'Test 3h: Published timestamp parsed as Date');

    // TEST 4: Verify comment record structure and canonical linking
    const comment1 = records.find((r) => r.externalId === 'yt_comment_mock_cmt_101');
    assert(Boolean(comment1), 'Test 4a: Found comment1 with externalId yt_comment_mock_cmt_101');
    assert(comment1?.source === 'youtube', 'Test 4b: Comment source is youtube');
    assert(comment1?.contentType === 'comment', 'Test 4c: Comment contentType is "comment"');
    assert(comment1?.url === 'https://www.youtube.com/watch?v=mock_vid_001&lc=mock_cmt_101', 'Test 4d: Comment URL has canonical &lc= anchor');
    assert(comment1?.author === 'Jane Streamer', 'Test 4e: Comment author mapped correctly');
    assert(comment1?.title === 'Comment on: Mock Autonomous Streaming Systems', 'Test 4f: Comment title references parent video');

    // TEST 5: Comments disabled on video 2 did not abort the run
    const video2 = records.find((r) => r.externalId === 'yt_video_mock_vid_002');
    assert(Boolean(video2), 'Test 5: Video with disabled comments was safely preserved and run continued');

  } catch (err: any) {
    assert(false, 'Test 3/4/5', err.message);
  }

  // TEST 6: ContentMapper maps ExternalRecord to valid IPost schema
  try {
    const sampleRecord: ExternalRecord = {
      externalId: 'yt_video_test123',
      source: 'youtube',
      title: 'Real-Time Pipelines',
      text: 'Streaming pipeline architecture with Kafka and Spark.',
      url: 'https://www.youtube.com/watch?v=test123',
      author: 'Stream Academy',
      timestamp: new Date('2026-10-25T14:00:00Z'),
      publishedAt: new Date('2026-10-25T14:00:00Z'),
      ingestedAt: new Date('2026-10-28T09:00:00Z'),
      contentType: 'video',
      metadata: { channelId: 'UC123' },
    };

    const postData = ContentMapper.mapToPost(sampleRecord);
    assert(postData.externalId === 'yt_video_test123', 'Test 6a: ContentMapper mapped externalId');
    assert(postData.source === 'youtube', 'Test 6b: ContentMapper mapped source');
    assert(postData.title === 'Real-Time Pipelines', 'Test 6c: ContentMapper mapped title');
    assert(postData.url === 'https://www.youtube.com/watch?v=test123', 'Test 6d: ContentMapper mapped url');
    assert(postData.contentType === 'video', 'Test 6e: ContentMapper mapped contentType');
    assert(IngestionValidator.isValid(postData), 'Test 6f: IngestionValidator confirms mapped post is valid');
  } catch (err: any) {
    assert(false, 'Test 6', err.message);
  }

  // TEST 7: ContentMapper produces Kafka message adhering to RawPostMessage
  try {
    const sampleRecord: ExternalRecord = {
      externalId: 'yt_comment_c456',
      source: 'youtube',
      title: 'Comment on Video',
      text: 'Great insights on stream processing.',
      url: 'https://www.youtube.com/watch?v=vid1&lc=c456',
      author: 'Commenter X',
      timestamp: new Date('2026-10-26T15:00:00Z'),
      contentType: 'comment',
    };

    const kafkaMsg: RawPostMessage = ContentMapper.mapToKafkaMessage(sampleRecord);
    assert(kafkaMsg.externalId === 'yt_comment_c456', 'Test 7a: Kafka message has externalId');
    assert(kafkaMsg.source === 'youtube', 'Test 7b: Kafka message has source youtube');
    assert(kafkaMsg.timestamp === '2026-10-26T15:00:00.000Z', 'Test 7c: Kafka message timestamp is ISO string');
    assert(kafkaMsg.url === 'https://www.youtube.com/watch?v=vid1&lc=c456', 'Test 7d: Kafka message includes URL');
    assert(kafkaMsg.title === 'Comment on Video', 'Test 7e: Kafka message includes title');
    // Ensure no sensitive or internal properties leaked
    assert(!('metadata' in kafkaMsg), 'Test 7f: Kafka message excludes platform-specific metadata');
  } catch (err: any) {
    assert(false, 'Test 7', err.message);
  }

  // TEST 8: Quota error (HTTP 403 quotaExceeded) throws YouTubeQuotaError and does not retry infinitely
  try {
    let callCount = 0;
    const quotaMockFetch: typeof fetch = async () => {
      callCount++;
      return new Response(JSON.stringify(MOCK_QUOTA_ERROR_RESPONSE), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    const quotaAdapter = new YouTubeAdapter({
      apiKey: 'mock_key',
      enabled: true,
      fetchFn: quotaMockFetch,
      maxRetries: 3,
    });

    let threwQuota = false;
    try {
      await quotaAdapter.fetchRecords(5);
    } catch (err: any) {
      if (err instanceof YouTubeQuotaError) {
        threwQuota = true;
      }
    }

    assert(threwQuota, 'Test 8a: Quota exceeded threw YouTubeQuotaError');
    assert(callCount === 1, `Test 8b: Quota error was NOT retried (callCount: ${callCount})`);
  } catch (err: any) {
    assert(false, 'Test 8', err.message);
  }

  // TEST 9: Invalid Key error (HTTP 400 keyInvalid) throws YouTubeAuthError and does not retry infinitely
  try {
    let callCount = 0;
    const authMockFetch: typeof fetch = async () => {
      callCount++;
      return new Response(JSON.stringify(MOCK_AUTH_ERROR_RESPONSE), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    const authAdapter = new YouTubeAdapter({
      apiKey: 'invalid_key',
      enabled: true,
      fetchFn: authMockFetch,
      maxRetries: 3,
    });

    let threwAuth = false;
    try {
      await authAdapter.fetchRecords(5);
    } catch (err: any) {
      if (err instanceof YouTubeAuthError) {
        threwAuth = true;
      }
    }

    assert(threwAuth, 'Test 9a: Invalid key threw YouTubeAuthError');
    assert(callCount === 1, `Test 9b: Auth error was NOT retried (callCount: ${callCount})`);
  } catch (err: any) {
    assert(false, 'Test 9', err.message);
  }

  // TEST 10: Transient failure (HTTP 503) is retried within configured limits then succeeds
  try {
    let callCount = 0;
    const transientMockFetch: typeof fetch = async () => {
      callCount++;
      if (callCount === 1) {
        return new Response('Service Unavailable', { status: 503 });
      }
      return new Response(JSON.stringify(MOCK_SEARCH_RESPONSE), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    const transientAdapter = new YouTubeAdapter({
      apiKey: 'mock_key',
      enabled: true,
      fetchFn: transientMockFetch,
      searchQueries: ['single_query'],
      maxRetries: 2,
      initialRetryDelayMs: 20,
      fetchComments: false,
    });

    const records = await transientAdapter.fetchRecords(5);
    assert(records.length === 2, 'Test 10a: Recovered after transient 503 and fetched records');
    assert(callCount === 2, `Test 10b: Retried exactly once after transient failure (callCount: ${callCount})`);
  } catch (err: any) {
    assert(false, 'Test 10', err.message);
  }

  // TEST 11: Limit clamping respects requested limit
  try {
    const paginationMockFetch: typeof fetch = async () => {
      return new Response(JSON.stringify(MOCK_SEARCH_RESPONSE), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    const paginationAdapter = new YouTubeAdapter({
      apiKey: 'mock_key',
      enabled: true,
      fetchFn: paginationMockFetch,
      searchQueries: ['single_query'],
      fetchComments: false,
    });

    // Request limit of 1
    const records = await paginationAdapter.fetchRecords(1);
    assert(records.length === 1, `Test 11: Clamped to limit=1 (got ${records.length})`);
  } catch (err: any) {
    assert(false, 'Test 11', err.message);
  }

  // TEST 12: HackerNewsAdapter regression test (HackerNewsMapper backwards compatibility)
  try {
    const hnRecord: ExternalRecord = {
      externalId: '998877',
      source: 'hacker-news',
      title: 'HN Story Title',
      text: 'Story content discussion text.',
      author: 'hn_user',
      timestamp: new Date('2026-10-25T10:00:00Z'),
    };

    const hnPost = HackerNewsMapper.mapToPost(hnRecord);
    const hnKafka = HackerNewsMapper.mapToKafkaMessage(hnRecord);

    assert(hnPost.externalId === '998877', 'Test 12a: HackerNewsMapper mapToPost externalId preserved');
    assert(hnPost.source === 'hacker-news', 'Test 12b: HackerNewsMapper mapToPost source preserved');
    assert(hnKafka.externalId === '998877', 'Test 12c: HackerNewsMapper mapToKafkaMessage externalId preserved');
    assert(hnKafka.timestamp === '2026-10-25T10:00:00.000Z', 'Test 12d: HackerNewsMapper timestamp format preserved');
  } catch (err: any) {
    assert(false, 'Test 12', err.message);
  }

  console.log('\n======================================================================');
  console.log(`Results: ${passedCount} PASSED, ${failedCount} FAILED out of ${passedCount + failedCount} assertions`);
  console.log('======================================================================');

  if (failedCount > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runAllTests().catch((err) => {
  console.error('[verify-youtube-adapter] Unhandled error during test run:', err);
  process.exit(1);
});
