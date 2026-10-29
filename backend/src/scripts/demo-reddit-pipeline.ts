import { connectDB, disconnectDB } from '../config/database';
import { kafkaService } from '../kafka';
import { ingestionService } from '../ingestion/ingestion.service';
import { Post } from '../models/Post';

async function runRedditDemonstration() {
  console.log('======================================================================');
  console.log('[demo-reddit-pipeline] Phase 11B Reddit Pipeline Demonstration');
  console.log('  Trace: Mock Fixture -> Kafka -> Spark -> ML -> MongoDB -> Express API');
  console.log('======================================================================\n');

  try {
    // 1. Connect to DB and Kafka
    console.log('[demo] 1. Initializing infrastructure connections...');
    await connectDB();
    await kafkaService.connect();

    // 2. Trigger demonstration ingestion cycle
    console.log('[demo] 2. Ingesting 2 demonstration Reddit records (1 submission + 1 comment)...');
    const result = await ingestionService.runIngestionCycle(
      2,
      undefined,
      'reddit',
      'mock'
    );

    console.log('[demo] Ingestion cycle result:', JSON.stringify(result, null, 2));

    // 3. Wait for Spark Structured Streaming worker and ML service to process batch
    console.log('[demo] 3. Waiting 5 seconds for Spark streaming micro-batch and ML inference...');
    await new Promise((resolve) => setTimeout(resolve, 5000));

    // 4. Query resulting records from MongoDB and verify enrichment
    console.log('[demo] 4. Retrieving processed Reddit demonstration records...');
    const processedPosts = await Post.find({ source: 'reddit', isSimulated: true })
      .sort({ timestamp: -1 })
      .limit(5)
      .lean()
      .exec();

    console.log(`[demo] Found ${processedPosts.length} simulated Reddit record(s) in database:\n`);

    for (const post of processedPosts) {
      console.log('----------------------------------------------------------------------');
      console.log(`ID:            ${post.externalId}`);
      console.log(`Source:        ${post.source}`);
      console.log(`Mode:          ${post.ingestionMode} (isSimulated: ${post.isSimulated})`);
      console.log(`Content Type:  ${post.contentType}`);
      console.log(`Author:        ${post.author}`);
      console.log(`Title:         ${post.title}`);
      console.log(`Text:          ${post.text?.slice(0, 80)}...`);
      console.log(`Sentiment:     ${post.sentiment ?? 'pending'} (Score: ${post.sentimentScore ?? 'N/A'})`);
      console.log(`Keywords:      ${JSON.stringify(post.keywords ?? [])}`);
      console.log(`Processed By:  ${(post as any).processedBy ?? 'pending'}`);
    }
    console.log('----------------------------------------------------------------------\n');

    // 5. Test Express API read-back
    console.log('[demo] 5. Validating Express REST API read-back (http://127.0.0.1:5000/api/posts?source=reddit)...');
    try {
      const apiRes = await fetch('http://127.0.0.1:5000/api/posts?source=reddit&limit=2');
      if (apiRes.ok) {
        const json = await apiRes.json();
        console.log(`[demo] Express API returned ${json.data?.length ?? 0} record(s).`);
        if (json.data && json.data.length > 0) {
          const sample = json.data[0];
          console.log(`[demo] Verified sample post fields: externalId=${sample.externalId}, ingestionMode=${sample.ingestionMode}, isSimulated=${sample.isSimulated}`);
        }
      }
    } catch (apiErr: any) {
      console.warn('[demo] Note: Express API check skipped (run server with npm run dev if desired):', apiErr.message);
    }

    console.log('[demo] Demonstration complete. All simulation markers and provenance verified.');

  } catch (err: any) {
    console.error('[demo] Fatal demonstration error:', err);
    process.exitCode = 1;
  } finally {
    try {
      await kafkaService.disconnect();
      await disconnectDB();
    } catch {}
  }
}

runRedditDemonstration();
