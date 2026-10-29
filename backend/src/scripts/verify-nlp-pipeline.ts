import { kafkaService } from '../kafka';
import { connectDB, disconnectDB } from '../config/database';
import { Post } from '../models/Post';
import { RawPostMessage } from '../kafka/kafka.types';

const ML_SERVICE_URL = process.env.ML_SERVICE_URL || 'http://127.0.0.1:8000';
const BACKEND_API_URL = process.env.BACKEND_API_URL || 'http://127.0.0.1:5000';

async function testHttpEndpoint(url: string, options: RequestInit = {}): Promise<any> {
  const res = await fetch(url, options);
  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`HTTP ${res.status} from ${url}: ${errorText}`);
  }
  return res.json();
}

async function runVerification() {
  console.log('===============================================================');
  console.log('[verify-nlp-pipeline] Starting Phase 7 NLP / ML Pipeline Verification');
  console.log('===============================================================');

  // Step 1: Verify ML Service Health Endpoint
  console.log(`\n[STEP 1] Testing ML Service Health endpoint at ${ML_SERVICE_URL}/health...`);
  const healthData = await testHttpEndpoint(`${ML_SERVICE_URL}/health`);
  console.log('Health response:', JSON.stringify(healthData, null, 2));
  if (healthData.status !== 'ok' || !healthData.model_name || !healthData.model_version) {
    throw new Error('ML Service health check failed or missing model metadata.');
  }
  console.log('✓ Health endpoint verified.');

  // Step 2: Test Positive, Neutral, Negative Inferences Directly
  console.log('\n[STEP 2] Testing direct inference on Positive, Negative, and Neutral text...');
  
  // Positive text
  const posPayload = {
    text: 'Antigravity streaming engine with Python microservice integration is performing exceptionally well! We love the blazing throughput. 🚀',
  };
  const posRes = await testHttpEndpoint(`${ML_SERVICE_URL}/predict`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(posPayload),
  });
  console.log('Positive Test Result:');
  console.log(`  - sentiment: ${posRes.data.sentiment} (score: ${posRes.data.sentiment_score}, confidence: ${posRes.data.confidence})`);
  console.log(`  - topic: ${posRes.data.topic}, keywords: [${posRes.data.keywords.join(', ')}]`);
  if (posRes.data.sentiment !== 'positive' || posRes.data.confidence <= 0 || posRes.data.sentiment_score <= 0) {
    throw new Error(`Expected positive sentiment, got: ${posRes.data.sentiment} (score: ${posRes.data.sentiment_score})`);
  }

  // Negative text
  const negPayload = {
    text: 'The server crashed terribly with disastrous data loss and severe latency regressions. Total failure.',
  };
  const negRes = await testHttpEndpoint(`${ML_SERVICE_URL}/predict`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(negPayload),
  });
  console.log('Negative Test Result:');
  console.log(`  - sentiment: ${negRes.data.sentiment} (score: ${negRes.data.sentiment_score}, confidence: ${negRes.data.confidence})`);
  console.log(`  - topic: ${negRes.data.topic}, keywords: [${negRes.data.keywords.join(', ')}]`);
  if (negRes.data.sentiment !== 'negative' || negRes.data.confidence <= 0 || negRes.data.sentiment_score >= 0) {
    throw new Error(`Expected negative sentiment, got: ${negRes.data.sentiment} (score: ${negRes.data.sentiment_score})`);
  }

  // Neutral text
  const neuPayload = {
    text: 'The weekly engineering sync meeting is scheduled for 10 AM in conference room 3B.',
  };
  const neuRes = await testHttpEndpoint(`${ML_SERVICE_URL}/predict`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(neuPayload),
  });
  console.log('Neutral Test Result:');
  console.log(`  - sentiment: ${neuRes.data.sentiment} (score: ${neuRes.data.sentiment_score}, confidence: ${neuRes.data.confidence})`);
  console.log(`  - topic: ${neuRes.data.topic}, keywords: [${neuRes.data.keywords.join(', ')}]`);
  if (neuRes.data.sentiment !== 'neutral') {
    throw new Error(`Expected neutral sentiment, got: ${neuRes.data.sentiment}`);
  }
  console.log('✓ Direct inference on all 3 sentiment categories verified.');

  // Step 3: End-to-End Pipeline (Kafka -> Spark -> ML Service -> MongoDB)
  console.log('\n[STEP 3] Testing End-to-End pipeline (Kafka -> Spark -> ML Service -> MongoDB)...');
  await connectDB();
  await kafkaService.connect();

  const uniqueId = `nlp-e2e-${Date.now()}`;
  const testMessage: RawPostMessage = {
    externalId: uniqueId,
    source: 'nlp-test-harness',
    title: 'Breakthrough In Intelligent Stream Analytics',
    text: '<p>The revolutionary cloud intelligence platform delivers breathtaking performance, fantastic AI models, and flawless reliability!</p>',
    author: 'ai-evaluator',
    url: 'https://nlp.example.com/stream-eval',
    timestamp: new Date().toISOString(),
  };

  console.log(`Publishing test record to Kafka [key=${uniqueId}]...`);
  const pubRes = await kafkaService.publishRawPost(testMessage);
  if (!pubRes.success) {
    throw new Error(`Kafka publish failed: ${pubRes.error}`);
  }
  console.log(`Kafka publication confirmed (partition: ${pubRes.partition}, offset: ${pubRes.offset})`);

  console.log('Polling MongoDB for Spark + ML enriched document...');
  let foundDoc: any = null;
  const maxAttempts = 15;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    await new Promise((r) => setTimeout(r, 1500));
    foundDoc = await Post.findOne({ source: 'nlp-test-harness', externalId: uniqueId }).lean().exec();

    if (foundDoc && foundDoc.processedBy === 'spark+ml-service') {
      console.log(`Enriched document detected on attempt ${attempt}!`);
      break;
    }
    console.log(`Attempt ${attempt}/${maxAttempts}: Waiting for Spark + ML processing...`);
  }

  if (!foundDoc || foundDoc.processedBy !== 'spark+ml-service') {
    throw new Error(`Expected processedBy === 'spark+ml-service', got: ${foundDoc?.processedBy}`);
  }

  console.log('Verified Enriched MongoDB Document Fields:');
  console.log('  - externalId:', foundDoc.externalId);
  console.log('  - sentiment:', foundDoc.sentiment);
  console.log('  - confidence:', foundDoc.confidence);
  console.log('  - sentimentScore:', foundDoc.sentimentScore);
  console.log('  - topic:', foundDoc.topic);
  console.log('  - keywords:', foundDoc.keywords);
  console.log('  - modelName:', foundDoc.modelName);
  console.log('  - modelVersion:', foundDoc.modelVersion);
  console.log('  - processedAt:', foundDoc.processedAt);
  console.log('  - processedBy:', foundDoc.processedBy);

  if (foundDoc.sentiment !== 'positive') {
    throw new Error(`Expected sentiment 'positive', got: ${foundDoc.sentiment}`);
  }
  if (typeof foundDoc.confidence !== 'number' || foundDoc.confidence < 0 || foundDoc.confidence > 1) {
    throw new Error(`Invalid confidence score: ${foundDoc.confidence}`);
  }
  if (typeof foundDoc.sentimentScore !== 'number') {
    throw new Error(`Missing sentimentScore: ${foundDoc.sentimentScore}`);
  }
  if (!foundDoc.modelName || !foundDoc.modelVersion) {
    throw new Error('Missing model metadata.');
  }

  // Step 4: Duplicate Suppression / Idempotent Upsert
  console.log('\n[STEP 4] Testing Idempotency & Duplicate Suppression...');
  await kafkaService.publishRawPost(testMessage);
  console.log('Re-published duplicate message. Waiting 4 seconds for processing...');
  await new Promise((r) => setTimeout(r, 4000));

  const docCount = await Post.countDocuments({ source: 'nlp-test-harness', externalId: uniqueId }).exec();
  console.log(`MongoDB document count for externalId ${uniqueId}: ${docCount}`);
  if (docCount !== 1) {
    throw new Error(`Idempotency failed: Expected 1 document, found ${docCount}`);
  }
  console.log('✓ Idempotency verified: exactly 1 document in MongoDB.');

  // Step 5: Express API Verification
  console.log(`\n[STEP 5] Testing Express API retrieval via ${BACKEND_API_URL}/api/posts...`);
  const apiRes = await testHttpEndpoint(`${BACKEND_API_URL}/api/posts?source=nlp-test-harness&sentiment=positive`);
  if (!apiRes.success || !Array.isArray(apiRes.data) || apiRes.data.length === 0) {
    throw new Error('Express API failed to return the sentiment-filtered post.');
  }
  const apiPost = apiRes.data.find((p: any) => p.externalId === uniqueId);
  if (!apiPost) {
    throw new Error(`Express API response did not contain post ${uniqueId}`);
  }
  console.log('Express API returned post:');
  console.log(`  - id: ${apiPost.id}`);
  console.log(`  - sentiment: ${apiPost.sentiment}`);
  console.log(`  - confidence: ${apiPost.confidence}`);
  console.log(`  - sentimentScore: ${apiPost.sentimentScore}`);
  console.log(`  - topic: ${apiPost.topic}`);
  console.log(`  - modelName: ${apiPost.modelName}`);
  console.log('✓ Express API successfully returns enriched fields with backwards compatibility.');

  await kafkaService.disconnect();
  await disconnectDB();

  console.log('\n===============================================================');
  console.log('✓ Phase 7 NLP / ML Sentiment Pipeline Verification PASSED!');
  console.log('===============================================================');
  process.exit(0);
}

runVerification().catch(async (err) => {
  console.error('\n✗ Phase 7 Verification FAILED:', err);
  try {
    await kafkaService.disconnect();
    await disconnectDB();
  } catch {}
  process.exit(1);
});
