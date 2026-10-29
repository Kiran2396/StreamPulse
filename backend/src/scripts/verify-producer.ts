import { kafkaService } from '../kafka';
import { RawPostMessage } from '../kafka/kafka.types';

async function main() {
  console.log('[verify-producer] Initializing Kafka connection...');
  await kafkaService.connect();

  const testMessage: RawPostMessage = {
    externalId: 'phase5-test-001',
    source: 'test',
    title: 'Kafka Phase 5 Test',
    text: 'Kafka Phase 5 Test message content',
    url: 'https://example.com/phase5-test',
    author: 'test-user',
    timestamp: new Date().toISOString(),
  };

  console.log('[verify-producer] Publishing test message:', JSON.stringify(testMessage, null, 2));
  const result = await kafkaService.publishRawPost(testMessage);

  console.log('[verify-producer] Publish result:', JSON.stringify(result, null, 2));

  await kafkaService.disconnect();

  if (!result.success) {
    console.error('[verify-producer] Producer verification failed!');
    process.exit(1);
  } else {
    console.log('[verify-producer] Producer verification succeeded!');
    process.exit(0);
  }
}

main().catch((err) => {
  console.error('[verify-producer] Uncaught error:', err);
  process.exit(1);
});
