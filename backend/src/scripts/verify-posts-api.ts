import { connectDB, checkDatabaseHealth, disconnectDB } from '../config/database';
import { postService } from '../services/post.service';

async function runVerification() {
  console.log('[verify-posts-api] Starting Step 1 verification...');

  // 1. Database Connection & Health Probe
  console.log('[verify-posts-api] 1. Testing database connection with bounded retry/backoff...');
  const connected = await connectDB({ maxRetries: 3, initialDelayMs: 500, maxDelayMs: 1500 });
  if (!connected) {
    console.error('[verify-posts-api] Database connection failed.');
    process.exit(1);
  }
  console.log('[verify-posts-api] Initial connection: SUCCESS');

  console.log('[verify-posts-api] 2. Testing active database health check (admin.ping)...');
  const isHealthy = await checkDatabaseHealth(2000);
  console.log(`[verify-posts-api] Active DB health probe result: ${isHealthy ? 'PASSED (healthy)' : 'FAILED'}`);
  if (!isHealthy) {
    console.error('[verify-posts-api] DB health check probe failed.');
    process.exit(1);
  }

  // 2. Default Pagination Query
  console.log('[verify-posts-api] 3. Testing default pagination (page=1, limit=20)...');
  const defaultPage = await postService.getPosts();
  console.log(`[verify-posts-api] Returned ${defaultPage.posts.length} posts. Total count: ${defaultPage.pagination.total}, Total pages: ${defaultPage.pagination.totalPages}`);
  if (defaultPage.posts.length === 0 && defaultPage.pagination.total > 0) {
    throw new Error('Default pagination returned 0 posts while total > 0');
  }

  // 3. Custom Pagination
  console.log('[verify-posts-api] 4. Testing custom pagination (page=2, limit=5)...');
  const page2 = await postService.getPosts({ page: 2, limit: 5 });
  console.log(`[verify-posts-api] Page 2 returned ${page2.posts.length} posts (limit: ${page2.pagination.limit}, page: ${page2.pagination.page})`);
  if (page2.pagination.page !== 2 || page2.pagination.limit !== 5) {
    throw new Error('Custom pagination metadata mismatch');
  }

  // 4. Source Filtering
  console.log('[verify-posts-api] 5. Testing source filtering (source=hacker-news)...');
  const hnPosts = await postService.getPosts({ source: 'hacker-news', limit: 5 });
  console.log(`[verify-posts-api] Found ${hnPosts.pagination.total} hacker-news posts`);
  for (const post of hnPosts.posts) {
    if (post.source.toLowerCase() !== 'hacker-news') {
      throw new Error(`Expected source hacker-news, got ${post.source}`);
    }
  }

  // 5. Search Filtering
  console.log('[verify-posts-api] 6. Testing text search query...');
  const searchResult = await postService.getPosts({ search: 'e', limit: 3 });
  console.log(`[verify-posts-api] Text search for "e" matched ${searchResult.pagination.total} records`);

  // 6. Enrichment fields inspection (handling missing/present fields)
  console.log('[verify-posts-api] 7. Inspecting document enrichment fields...');
  const sample = defaultPage.posts[0];
  if (sample) {
    console.log('[verify-posts-api] Sample post fields:', {
      id: sample._id,
      source: sample.source,
      hasText: !!sample.text,
      hasSentiment: sample.sentiment !== undefined,
      hasKeywords: sample.keywords !== undefined,
    });
  }

  // 7. Clean Shutdown
  console.log('[verify-posts-api] 8. Testing clean database disconnect...');
  await disconnectDB();
  console.log('[verify-posts-api] Disconnected cleanly.');

  console.log('[verify-posts-api] All Step 1 verification checks PASSED successfully!');
  process.exit(0);
}

runVerification().catch((err) => {
  console.error('[verify-posts-api] Verification error:', err);
  process.exit(1);
});
