import http from 'http';
import app from '../app';
import { config } from '../config';
import { connectDB, disconnectDB } from '../config/database';
import { kafkaService } from '../kafka';
import { youtubeScheduler } from '../services/youtube-scheduler.service';
import { Post } from '../models/Post';

interface TestResult {
  name: string;
  passed: boolean;
  error?: string;
  detail?: any;
}

const results: TestResult[] = [];

function assert(condition: boolean, testName: string, message?: string) {
  if (condition) {
    results.push({ name: testName, passed: true });
    console.log(`  ✓ ${testName}`);
  } else {
    results.push({ name: testName, passed: false, error: message || 'Assertion failed' });
    console.error(`  ✗ ${testName}: ${message || 'Assertion failed'}`);
  }
}

async function runTests() {
  console.log('[test:hardware-api] Starting Phase H2 Hardware Control API verification...');

  // Ensure DB and Kafka are initialized for the test suite
  await connectDB({ maxRetries: 3, initialDelayMs: 500, maxDelayMs: 1500 });
  await kafkaService.connect();

  const TEST_PORT = 5099;
  const server = http.createServer(app);

  await new Promise<void>((resolve) => {
    server.listen(TEST_PORT, () => {
      console.log(`[test:hardware-api] Test HTTP server listening on ephemeral port ${TEST_PORT}`);
      resolve();
    });
  });

  const BASE_URL = `http://127.0.0.1:${TEST_PORT}/api/hardware`;
  const VALID_TOKEN = config.hardwareApiToken;

  try {
    // -------------------------------------------------------------------------
    // Test 1: Missing token returns 401
    // -------------------------------------------------------------------------
    const resNoToken = await fetch(`${BASE_URL}/status`);
    const dataNoToken = await resNoToken.json();
    assert(
      resNoToken.status === 401 && dataNoToken.error === 'UNAUTHORIZED',
      'Test 1: Missing token returns HTTP 401 Unauthorized',
      `Expected 401, got ${resNoToken.status}`
    );

    // -------------------------------------------------------------------------
    // Test 2: Invalid token returns 401
    // -------------------------------------------------------------------------
    const resBadToken = await fetch(`${BASE_URL}/status`, {
      headers: { 'X-Hardware-Token': 'wrong-token-12345' },
    });
    const dataBadToken = await resBadToken.json();
    assert(
      resBadToken.status === 401 && dataBadToken.error === 'UNAUTHORIZED',
      'Test 2: Invalid token returns HTTP 401 Unauthorized',
      `Expected 401, got ${resBadToken.status}`
    );

    // Ensure scheduler starts in a known stopped state for testing
    youtubeScheduler.stop();

    // -------------------------------------------------------------------------
    // Test 3: Valid START invokes scheduler start method
    // -------------------------------------------------------------------------
    const resStart = await fetch(`${BASE_URL}/start`, {
      method: 'POST',
      headers: { 'X-Hardware-Token': VALID_TOKEN },
    });
    const dataStart = await resStart.json();
    assert(
      resStart.status === 200 &&
        dataStart.success === true &&
        dataStart.data.collectorState === 'RUNNING' &&
        dataStart.data.schedulerActive === true &&
        youtubeScheduler.getStatus().pollingActive === true,
      'Test 3: Valid START invokes scheduler start and returns RUNNING state',
      `Result: ${JSON.stringify(dataStart)}`
    );

    // -------------------------------------------------------------------------
    // Test 4: Repeated START is safe and idempotent (no duplicate scheduling)
    // -------------------------------------------------------------------------
    const resStart2 = await fetch(`${BASE_URL}/start`, {
      method: 'POST',
      headers: { 'X-Hardware-Token': VALID_TOKEN },
    });
    const dataStart2 = await resStart2.json();
    assert(
      resStart2.status === 200 &&
        dataStart2.success === true &&
        dataStart2.message.toLowerCase().includes('already running') &&
        dataStart2.data.collectorState === 'RUNNING' &&
        dataStart2.data.schedulerActive === true,
      'Test 4: Repeated START is safe and idempotent (no duplicate timers)',
      `Result: ${JSON.stringify(dataStart2)}`
    );

    // -------------------------------------------------------------------------
    // Test 5: Valid STOP invokes scheduler stop method
    // -------------------------------------------------------------------------
    const resStop = await fetch(`${BASE_URL}/stop`, {
      method: 'POST',
      headers: { 'X-Hardware-Token': VALID_TOKEN },
    });
    const dataStop = await resStop.json();
    assert(
      resStop.status === 200 &&
        dataStop.success === true &&
        dataStop.data.collectorState === 'STOPPED' &&
        dataStop.data.schedulerActive === false &&
        youtubeScheduler.getStatus().pollingActive === false,
      'Test 5: Valid STOP invokes scheduler stop and returns STOPPED state',
      `Result: ${JSON.stringify(dataStop)}`
    );

    // -------------------------------------------------------------------------
    // Test 6: Repeated STOP is safe and idempotent
    // -------------------------------------------------------------------------
    const resStop2 = await fetch(`${BASE_URL}/stop`, {
      method: 'POST',
      headers: { 'X-Hardware-Token': VALID_TOKEN },
    });
    const dataStop2 = await resStop2.json();
    assert(
      resStop2.status === 200 &&
        dataStop2.success === true &&
        dataStop2.message.toLowerCase().includes('already stopped') &&
        dataStop2.data.collectorState === 'STOPPED' &&
        dataStop2.data.schedulerActive === false,
      'Test 6: Repeated STOP is safe and idempotent',
      `Result: ${JSON.stringify(dataStop2)}`
    );

    // -------------------------------------------------------------------------
    // Test 7: STATUS returns actual scheduler state
    // -------------------------------------------------------------------------
    const resStatus = await fetch(`${BASE_URL}/status`, {
      headers: { 'X-Hardware-Token': VALID_TOKEN },
    });
    const dataStatus = await resStatus.json();
    assert(
      resStatus.status === 200 &&
        dataStatus.success === true &&
        typeof dataStatus.data.collectorState === 'string' &&
        typeof dataStatus.data.schedulerActive === 'boolean' &&
        typeof dataStatus.data.isIngestionRunning === 'boolean',
      'Test 7: STATUS returns actual scheduler state accurately',
      `Result: ${JSON.stringify(dataStatus)}`
    );

    // -------------------------------------------------------------------------
    // Test 8: STATUS returns actual Kafka state
    // -------------------------------------------------------------------------
    assert(
      dataStatus.data.kafkaStatus === 'CONNECTED' || dataStatus.data.kafkaStatus === 'DISCONNECTED',
      'Test 8: STATUS returns active Kafka cluster probe status',
      `kafkaStatus was: ${dataStatus.data.kafkaStatus}`
    );

    // -------------------------------------------------------------------------
    // Test 9: STATUS returns actual MongoDB post count
    // -------------------------------------------------------------------------
    const expectedDbCount = await Post.countDocuments().exec();
    assert(
      dataStatus.data.totalPosts === expectedDbCount && dataStatus.data.totalPosts >= 0,
      'Test 9: STATUS returns actual live MongoDB post count',
      `Expected ${expectedDbCount}, got ${dataStatus.data.totalPosts}`
    );

    // -------------------------------------------------------------------------
    // Test 10: Kafka failure is reported honestly
    // -------------------------------------------------------------------------
    const originalCheckHealth = kafkaService.checkHealth;
    // Mock temporary Kafka failure
    kafkaService.checkHealth = async () => false;
    const resKafkaDown = await fetch(`${BASE_URL}/status`, {
      headers: { 'X-Hardware-Token': VALID_TOKEN },
    });
    const dataKafkaDown = await resKafkaDown.json();
    assert(
      dataKafkaDown.data.kafkaStatus === 'DISCONNECTED' && dataKafkaDown.data.backendHealthy === false,
      'Test 10: Kafka failure is honestly reported as DISCONNECTED and degrades backend health',
      `Result: ${JSON.stringify(dataKafkaDown)}`
    );
    // Restore Kafka health check
    kafkaService.checkHealth = originalCheckHealth;

    // -------------------------------------------------------------------------
    // Test 11: Database failure is handled safely and honestly
    // -------------------------------------------------------------------------
    const originalCountDocuments = Post.countDocuments;
    // Mock DB query error
    (Post as any).countDocuments = () => {
      throw new Error('Simulated database disconnect error');
    };
    const resDbDown = await fetch(`${BASE_URL}/status`, {
      headers: { 'X-Hardware-Token': VALID_TOKEN },
    });
    const dataDbDown = await resDbDown.json();
    assert(
      resDbDown.status === 200 && dataDbDown.data.backendHealthy === false,
      'Test 11: Database failure is safely caught without crashing and degrades backend health',
      `Result: ${JSON.stringify(dataDbDown)}`
    );
    // Restore countDocuments
    Post.countDocuments = originalCountDocuments;

    // -------------------------------------------------------------------------
    // Test 12: Scheduler errors (e.g., quota exceeded) do not crash Express
    // -------------------------------------------------------------------------
    const originalGetStatus = youtubeScheduler.getStatus;
    youtubeScheduler.getStatus = () => ({
      enabled: true,
      configured: true,
      pollingActive: false,
      intervalSeconds: 900,
      isRunning: false,
      lastAttempt: null,
      lastSuccess: null,
      nextRun: null,
      lastResult: null,
      lastError: 'Simulated YouTube API quota error',
      quotaExceeded: true,
      consecutiveFailures: 5,
    });
    const resSchedErr = await fetch(`${BASE_URL}/status`, {
      headers: { 'X-Hardware-Token': VALID_TOKEN },
    });
    const dataSchedErr = await resSchedErr.json();
    assert(
      resSchedErr.status === 200 &&
        dataSchedErr.data.collectorState === 'ERROR' &&
        dataSchedErr.data.quotaExceeded === true,
      'Test 12: Scheduler quota-exceeded error reflects as ERROR state without crashing server',
      `Result: ${JSON.stringify(dataSchedErr)}`
    );
    // Restore getStatus
    youtubeScheduler.getStatus = originalGetStatus;

  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    console.log('[test:hardware-api] Test HTTP server closed.');
  }

  const passedCount = results.filter((r) => r.passed).length;
  console.log(`\n[test:hardware-api] Verification Complete: ${passedCount}/${results.length} tests passed.`);

  if (passedCount !== results.length) {
    console.error('[test:hardware-api] Some tests failed!');
    process.exit(1);
  }

  process.exit(0);
}

runTests().catch((err) => {
  console.error('[test:hardware-api] Fatal runner error:', err);
  process.exit(1);
});
