import { kafkaService } from '../kafka';
import { connectDB, disconnectDB } from '../config/database';
import { Post } from '../models/Post';
import { RawPostMessage } from '../kafka/kafka.types';

async function runVerification() {
  console.log('[verify-spark-pipeline] Starting Phase 6 Spark Structured Streaming verification...');

  // Step 1: Connect to MongoDB and Kafka
  await connectDB();
  await kafkaService.connect();

  const uniqueId = `spark-verify-${Date.now()}`;
  const testMessage: RawPostMessage = {
    externalId: uniqueId,
    source: 'spark-test-harness',
    title: 'Distributed Stream Processing with Apache Spark and Kafka',
    text: '<p>Apache Spark Structured Streaming provides scalable fault-tolerant stream processing with exactly-once semantics.</p>',
    author: 'spark-tester',
    url: 'https://spark.apache.org',
    timestamp: new Date().toISOString(),
  };

  console.log(`[verify-spark-pipeline] 1. Publishing unique test record to Kafka [key=${uniqueId}]...`);
  const pubRes = await kafkaService.publishRawPost(testMessage);
  if (!pubRes.success) {
    throw new Error(`Failed to publish test message to Kafka: ${pubRes.error}`);
  }
  console.log(`[verify-spark-pipeline] Kafka publication confirmed (partition: ${pubRes.partition}, offset: ${pubRes.offset})`);

  // Step 2: Poll MongoDB until Spark processes the record
  console.log('[verify-spark-pipeline] 2. Polling MongoDB for Spark-enriched record...');
  let foundDoc: any = null;
  const maxAttempts = 15;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    await new Promise((r) => setTimeout(r, 1500));
    foundDoc = await Post.findOne({ source: 'spark-test-harness', externalId: uniqueId }).lean().exec();

    if (foundDoc && foundDoc.processedBy) {
      console.log(`[verify-spark-pipeline] Record detected in MongoDB on attempt ${attempt}!`);
      break;
    }
    console.log(`[verify-spark-pipeline] Attempt ${attempt}/${maxAttempts}: Waiting for Spark processing...`);
  }

  if (!foundDoc || !foundDoc.processedBy) {
    throw new Error(`Spark streaming did not process record ${uniqueId} within timeout.`);
  }

  console.log('[verify-spark-pipeline] 3. Verifying Spark-added enrichment fields:');
  console.log('   - processedBy:', foundDoc.processedBy);
  console.log('   - cleanedText:', foundDoc.cleanedText);
  console.log('   - keywords:', foundDoc.keywords);
  console.log('   - textLength:', foundDoc.textLength);
  console.log('   - wordCount:', foundDoc.wordCount);

  if (!foundDoc.cleanedText || foundDoc.cleanedText.includes('<p>')) {
    throw new Error('CleanedText contains unstripped HTML tags.');
  }

  if (!Array.isArray(foundDoc.keywords) || foundDoc.keywords.length === 0) {
    throw new Error('Keywords array is missing or empty.');
  }

  // Step 3: Test Idempotence / Duplicate Suppression
  console.log('[verify-spark-pipeline] 4. Publishing the EXACT SAME message again to test idempotency...');
  await kafkaService.publishRawPost(testMessage);
  console.log('[verify-spark-pipeline] Re-published duplicate message. Waiting 4 seconds for processing...');
  await new Promise((r) => setTimeout(r, 4000));

  const count = await Post.countDocuments({ source: 'spark-test-harness', externalId: uniqueId }).exec();
  console.log(`[verify-spark-pipeline] Document count in MongoDB for ${uniqueId}: ${count}`);

  if (count !== 1) {
    throw new Error(`Expected exactly 1 document in MongoDB, but found ${count} (idempotency failure)!`);
  }
  console.log('[verify-spark-pipeline] Idempotent upsert confirmed: 0 duplicate documents created.');

  // Clean up
  await kafkaService.disconnect();
  await disconnectDB();

  console.log('[verify-spark-pipeline] Phase 6 Spark Structured Streaming verification PASSED successfully!');
  process.exit(0);
}

runVerification().catch(async (err) => {
  console.error('[verify-spark-pipeline] Verification FAILED:', err);
  try {
    await kafkaService.disconnect();
    await disconnectDB();
  } catch {}
  process.exit(1);
});
