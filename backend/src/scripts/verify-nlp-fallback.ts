import { kafkaService } from '../kafka';
import { connectDB, disconnectDB } from '../config/database';
import { Post } from '../models/Post';
import { RawPostMessage } from '../kafka/kafka.types';

async function runFallbackVerification() {
  console.log('===============================================================');
  console.log('[verify-nlp-fallback] Testing Pipeline Behavior When NLP Service is Down');
  console.log('===============================================================');

  await connectDB();
  await kafkaService.connect();

  const uniqueId = `nlp-fallback-${Date.now()}`;
  const testMessage: RawPostMessage = {
    externalId: uniqueId,
    source: 'nlp-fallback-test',
    title: 'Testing Graceful Degradation When ML Service Is Offline',
    text: '<p>This critical post should be stored deterministically without false positive or false neutral sentiment classification.</p>',
    author: 'reliability-tester',
    url: 'https://example.com/fallback',
    timestamp: new Date().toISOString(),
  };

  console.log(`Publishing test record to Kafka [key=${uniqueId}] while ML service is stopped...`);
  const pubRes = await kafkaService.publishRawPost(testMessage);
  if (!pubRes.success) {
    throw new Error(`Kafka publish failed: ${pubRes.error}`);
  }
  console.log(`Kafka publication confirmed (offset: ${pubRes.offset})`);

  console.log('Polling MongoDB to verify document is processed with graceful fallback...');
  let foundDoc: any = null;
  const maxAttempts = 15;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    await new Promise((r) => setTimeout(r, 1500));
    foundDoc = await Post.findOne({ source: 'nlp-fallback-test', externalId: uniqueId }).lean().exec();

    if (foundDoc && foundDoc.processedBy) {
      console.log(`Fallback record detected in MongoDB on attempt ${attempt}!`);
      break;
    }
    console.log(`Attempt ${attempt}/${maxAttempts}: Waiting for Spark processing...`);
  }

  if (!foundDoc) {
    throw new Error('Record was not saved in MongoDB during ML service downtime.');
  }

  console.log('Examining persisted record:');
  console.log('  - processedBy:', foundDoc.processedBy);
  console.log('  - cleanedText:', foundDoc.cleanedText);
  console.log('  - sentiment:', foundDoc.sentiment ?? '(omitted / unclassified)');
  console.log('  - confidence:', foundDoc.confidence ?? '(omitted)');
  console.log('  - sentimentScore:', foundDoc.sentimentScore ?? '(omitted)');
  console.log('  - topic:', foundDoc.topic ?? '(omitted)');

  // Verify that it is NOT falsely classified as positive/neutral/negative by ML service
  if (foundDoc.processedBy === 'spark+ml-service') {
    throw new Error('Record falsely claimed to be processed by spark+ml-service while service was offline!');
  }

  if (foundDoc.sentiment !== undefined && foundDoc.sentiment !== null) {
    throw new Error(`Record falsely contains sentiment '${foundDoc.sentiment}' despite ML service downtime!`);
  }

  if (foundDoc.processedBy !== 'spark-structured-streaming-3.5.1') {
    throw new Error(`Expected processedBy === 'spark-structured-streaming-3.5.1', got: ${foundDoc.processedBy}`);
  }

  console.log('✓ Graceful degradation confirmed: Spark saved deterministic features without false sentiment inference.');

  await kafkaService.disconnect();
  await disconnectDB();

  console.log('===============================================================');
  console.log('✓ NLP Failure Fallback Verification PASSED!');
  console.log('===============================================================');
  process.exit(0);
}

runFallbackVerification().catch(async (err) => {
  console.error('\n✗ Fallback verification FAILED:', err);
  try {
    await kafkaService.disconnect();
    await disconnectDB();
  } catch {}
  process.exit(1);
});
