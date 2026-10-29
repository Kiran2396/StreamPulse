import { kafkaService } from '../kafka';
import { RawPostMessage } from '../kafka/kafka.types';

async function runTests() {
  console.log('[test:kafka] Starting Kafka verification tests...');

  // Test 1: Active broker health check
  console.log('[test:kafka] 1. Checking active broker health...');
  const isHealthy = await kafkaService.checkHealth(3000);
  console.log(`[test:kafka] Broker active health check: ${isHealthy ? 'PASSED (reachable)' : 'FAILED (unreachable)'}`);
  if (!isHealthy) {
    console.error('[test:kafka] Cannot proceed with producer test: broker is not reachable.');
    process.exit(1);
  }

  // Test 2: Producer connect & publish test message
  console.log('[test:kafka] 2. Publishing verified test record...');
  await kafkaService.connect();

  const testRecord: RawPostMessage = {
    externalId: `health-verify-${Date.now()}`,
    source: 'test-runner',
    title: 'Kafka Health Verification Post',
    text: 'Automated health verification test content',
    url: 'https://example.com/test-health',
    author: 'health-bot',
    timestamp: new Date().toISOString(),
  };

  const publishRes = await kafkaService.publishRawPost(testRecord);
  console.log('[test:kafka] Publish result:', JSON.stringify(publishRes, null, 2));

  await kafkaService.disconnect();

  if (!publishRes.success) {
    console.error('[test:kafka] Publish failed!');
    process.exit(1);
  }

  console.log(`[test:kafka] Successfully confirmed delivery to ${publishRes.topic} [partition: ${publishRes.partition}, offset: ${publishRes.offset}]`);
  console.log('[test:kafka] All Kafka verification tests PASSED.');
  process.exit(0);
}

runTests().catch((err) => {
  console.error('[test:kafka] Test runner error:', err);
  process.exit(1);
});
