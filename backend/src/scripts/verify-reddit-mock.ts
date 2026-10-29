import { RedditMockAdapter, DETERMINISTIC_REDDIT_FIXTURES } from '../ingestion/sources/reddit.mock-adapter';
import { RedditAdapter, RedditConfigurationError } from '../ingestion/sources/reddit.adapter';
import { IngestionService } from '../ingestion/ingestion.service';
import { ContentMapper } from '../ingestion/mappers/content.mapper';
import { IngestionValidator } from '../ingestion/validators/ingestion.validator';
import { ExternalRecord } from '../ingestion/types';
import { RawPostMessage } from '../kafka/kafka.types';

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

async function runMockVerificationTests() {
  console.log('======================================================================');
  console.log('[verify-reddit-mock] Phase 11B Reddit Demonstration & Mock Tests');
  console.log('  Deterministic, Provenance-Preserving, Offline Test Suite');
  console.log('======================================================================\n');

  // TEST 1: Deterministic fixture generation without any network calls
  try {
    const mockAdapter = new RedditMockAdapter();
    const records = await mockAdapter.fetchRecords(5);

    assert(records.length === 5, `Test 1a: Generated exactly requested 5 fixtures, got ${records.length}`);
    assert(records[0]?.externalId === 'reddit_mock_sub_101', 'Test 1b: First fixture has deterministic ID reddit_mock_sub_101');
    assert(records[1]?.externalId === 'reddit_mock_cmt_102', 'Test 1c: Second fixture has deterministic ID reddit_mock_cmt_102');
  } catch (err: any) {
    assert(false, 'Test 1', err.message);
  }

  // TEST 2: Explicit simulation markers and provenance tagging
  try {
    const mockAdapter = new RedditMockAdapter();
    const records = await mockAdapter.fetchRecords(2);

    for (const record of records) {
      assert(record.source === 'reddit', `Test 2a: Source is strictly "reddit" on ${record.externalId}`);
      assert(record.ingestionMode === 'mock', `Test 2b: Ingestion mode is "mock" on ${record.externalId}`);
      assert(record.isSimulated === true, `Test 2c: isSimulated flag is true on ${record.externalId}`);
      assert(record.metadata?.isSimulated === true, `Test 2d: Metadata preserves isSimulated on ${record.externalId}`);
      assert(record.metadata?.ingestionMode === 'mock', `Test 2e: Metadata preserves ingestionMode on ${record.externalId}`);
      assert(record.metadata?.syntheticFixture === true, `Test 2f: Metadata explicitly notes syntheticFixture on ${record.externalId}`);
      assert(Boolean(record.author && record.author.startsWith('mock_user_')), `Test 2g: Author is synthetic (${record.author})`);
      assert(Boolean(record.url && record.url.includes('mock.reddit.local')), `Test 2h: URL is synthetic mock domain (${record.url})`);
      assert(Boolean(record.title && record.title.includes('[SIMULATED DEMO]')), `Test 2i: Title has explicit [SIMULATED DEMO] label`);
    }
  } catch (err: any) {
    assert(false, 'Test 2', err.message);
  }

  // TEST 3: Content types correctly distinguish submissions from comments
  try {
    const mockAdapter = new RedditMockAdapter();
    const records = await mockAdapter.fetchRecords(4);

    const submission = records.find((r) => r.contentType === 'submission');
    const comment = records.find((r) => r.contentType === 'comment');

    assert(Boolean(submission), 'Test 3a: Contains submission record');
    assert(Boolean(comment), 'Test 3b: Contains comment record');
    assert(comment?.metadata?.parentId === 't3_mock_sub_101', 'Test 3c: Comment links to parent submission ID');
    assert(comment?.metadata?.submissionId === 'mock_sub_101', 'Test 3d: Comment links to submissionId');
  } catch (err: any) {
    assert(false, 'Test 3', err.message);
  }

  // TEST 4: ContentMapper preserves simulation provenance into IPost schema
  try {
    const mockAdapter = new RedditMockAdapter();
    const [subRecord] = await mockAdapter.fetchRecords(1);
    if (!subRecord) throw new Error('Failed to generate record');

    const postData = ContentMapper.mapToPost(subRecord);
    assert(postData.source === 'reddit', 'Test 4a: Mapped post has source reddit');
    assert(postData.externalId === 'reddit_mock_sub_101', 'Test 4b: Mapped post has synthetic externalId');
    assert(postData.ingestionMode === 'mock', 'Test 4c: Mapped post preserves ingestionMode: "mock"');
    assert(postData.isSimulated === true, 'Test 4d: Mapped post preserves isSimulated: true');
    assert(IngestionValidator.isValid(postData), 'Test 4e: Synthetic post satisfies IngestionValidator');
  } catch (err: any) {
    assert(false, 'Test 4', err.message);
  }

  // TEST 5: ContentMapper preserves simulation provenance into Kafka RawPostMessage
  try {
    const mockAdapter = new RedditMockAdapter();
    const [subRecord] = await mockAdapter.fetchRecords(1);
    if (!subRecord) throw new Error('Failed to generate record');

    const kafkaMsg: RawPostMessage = ContentMapper.mapToKafkaMessage(subRecord);
    assert(kafkaMsg.source === 'reddit', 'Test 5a: Kafka payload source is reddit');
    assert(kafkaMsg.externalId === 'reddit_mock_sub_101', 'Test 5b: Kafka payload externalId matches synthetic ID');
    assert(kafkaMsg.ingestionMode === 'mock', 'Test 5c: Kafka payload carries ingestionMode: "mock"');
    assert(kafkaMsg.isSimulated === true, 'Test 5d: Kafka payload carries isSimulated: true');
    assert((kafkaMsg as any)._id === undefined, 'Test 5e: Kafka payload has no MongoDB internal _id');
  } catch (err: any) {
    assert(false, 'Test 5', err.message);
  }

  // TEST 6: Strict absence of automatic fallback from official API to mock
  try {
    const unconfiguredOfficialAdapter = new RedditAdapter({
      clientId: '',
      clientSecret: '',
      userAgent: '',
      enabled: false,
    });

    let threwOfficialError = false;
    try {
      await unconfiguredOfficialAdapter.fetchRecords(5);
    } catch (err: any) {
      if (err instanceof RedditConfigurationError) {
        threwOfficialError = true;
      }
    }
    assert(threwOfficialError, 'Test 6a: Official RedditAdapter with missing credentials throws RedditConfigurationError (NO fallback)');

    // Test IngestionService with mode: 'official_api'
    const service = new IngestionService();
    let serviceThrewError = false;
    try {
      await service.runIngestionCycle(5, undefined, 'reddit', 'official_api');
    } catch (err: any) {
      if (err instanceof RedditConfigurationError) {
        serviceThrewError = true;
      }
    }
    assert(serviceThrewError, 'Test 6b: IngestionService running source=reddit without mode=mock throws error (NO silent fallback)');
  } catch (err: any) {
    assert(false, 'Test 6', err.message);
  }

  // TEST 7: IngestionService properly routes mode: 'mock' and source: 'reddit-mock'
  try {
    const service = new IngestionService();
    const mockRecords = await service.getRedditMockAdapter().fetchRecords(3);
    assert(mockRecords.length === 3, `Test 7a: getRedditMockAdapter() returns 3 fixtures, got ${mockRecords.length}`);
    assert(mockRecords[0]?.isSimulated === true, 'Test 7b: getRedditMockAdapter() records are tagged isSimulated: true');
  } catch (err: any) {
    assert(false, 'Test 7', err.message);
  }

  // TEST 8: Pagination clamping and cycling
  try {
    const mockAdapter = new RedditMockAdapter();
    const clampedRecords = await mockAdapter.fetchRecords(12);
    assert(clampedRecords.length === 12, `Test 8a: Successfully produced 12 records with unique cycle IDs, got ${clampedRecords.length}`);
    assert(clampedRecords[0]?.externalId === 'reddit_mock_sub_101', 'Test 8b: First cycle has base ID');
    assert(clampedRecords[5]?.externalId === 'reddit_mock_sub_101_c1', 'Test 8c: Second cycle has _c1 suffix to ensure uniqueness');
  } catch (err: any) {
    assert(false, 'Test 8', err.message);
  }

  console.log('\n======================================================================');
  console.log(`[verify-reddit-mock] Summary: ${passedCount} passed, ${failedCount} failed`);
  console.log('======================================================================');

  if (failedCount > 0) {
    process.exit(1);
  }
}

runMockVerificationTests().catch((err) => {
  console.error('[verify-reddit-mock] Fatal error running mock tests:', err);
  process.exit(1);
});
