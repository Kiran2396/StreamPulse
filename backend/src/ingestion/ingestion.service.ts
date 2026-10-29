import { HackerNewsAdapter } from './sources/hackernews.adapter';
import { YouTubeAdapter, YouTubeConfigurationError, YouTubeQuotaError, YouTubeAuthError } from './sources/youtube.adapter';
import { RedditAdapter, RedditConfigurationError, RedditRateLimitError, RedditAuthError } from './sources/reddit.adapter';
import { RedditMockAdapter } from './sources/reddit.mock-adapter';
import { ContentMapper } from './mappers/content.mapper';
import { IngestionValidator } from './validators/ingestion.validator';
import { Post } from '../models/Post';
import { ExternalRecord, IngestionResult, DataSourceAdapter } from './types';
import { kafkaService } from '../kafka';

export class IngestionService {
  private hnAdapter: HackerNewsAdapter;
  private youtubeAdapter: YouTubeAdapter;
  private redditAdapter: RedditAdapter;
  private redditMockAdapter: RedditMockAdapter;
  private activeSourceLocks: Set<string> = new Set();

  constructor(options?: {
    hnAdapter?: HackerNewsAdapter;
    youtubeAdapter?: YouTubeAdapter;
    redditAdapter?: RedditAdapter;
    redditMockAdapter?: RedditMockAdapter;
  }) {
    this.hnAdapter = options?.hnAdapter || new HackerNewsAdapter();
    this.youtubeAdapter = options?.youtubeAdapter || new YouTubeAdapter();
    this.redditAdapter = options?.redditAdapter || new RedditAdapter();
    this.redditMockAdapter = options?.redditMockAdapter || new RedditMockAdapter();
  }

  getHackerNewsAdapter(): HackerNewsAdapter {
    return this.hnAdapter;
  }

  getYouTubeAdapter(): YouTubeAdapter {
    return this.youtubeAdapter;
  }

  getRedditAdapter(): RedditAdapter {
    return this.redditAdapter;
  }

  getRedditMockAdapter(): RedditMockAdapter {
    return this.redditMockAdapter;
  }

  async runIngestionCycle(
    limit: number = 20,
    customRecords?: ExternalRecord[],
    sourceName: string = 'hacker-news',
    mode?: string
  ): Promise<IngestionResult> {
    const result: IngestionResult = {
      fetched: 0,
      inserted: 0,
      duplicates: 0,
      failed: 0,
      kafkaPublished: 0,
      kafkaFailed: 0,
    };

    const normalizedSource = sourceName.trim().toLowerCase();
    const normalizedMode = (mode || 'official_api').trim().toLowerCase();
    const isMockReddit = normalizedSource === 'reddit-mock' || (normalizedSource === 'reddit' && normalizedMode === 'mock');
    const lockKey = `${normalizedSource}:${isMockReddit ? 'mock' : normalizedMode}`;

    if (this.activeSourceLocks.has(lockKey)) {
      console.warn(`[ingestion] Ingestion cycle for '${lockKey}' is already active. Skipping overlapping run.`);
      return result;
    }

    this.activeSourceLocks.add(lockKey);

    console.log(`[ingestion] Starting ingestion cycle for source: '${normalizedSource}' (mode: ${isMockReddit ? 'mock' : normalizedMode})...`);

    try {
      let rawRecords: ExternalRecord[];

      if (customRecords && customRecords.length > 0) {
        rawRecords = customRecords;
      } else if (normalizedSource === 'youtube') {
        rawRecords = await this.youtubeAdapter.fetchRecords(limit);
      } else if (isMockReddit) {
        rawRecords = await this.redditMockAdapter.fetchRecords(limit);
      } else if (normalizedSource === 'reddit') {
        rawRecords = await this.redditAdapter.fetchRecords(limit);
      } else {
        rawRecords = await this.hnAdapter.fetchRecords(limit);
      }

      const records = rawRecords.map((r) => {
        const isSim = r.isSimulated !== undefined ? r.isSimulated : isMockReddit;
        const ingMode = r.ingestionMode || (isSim ? 'mock' : 'official_api');
        return {
          ...r,
          timestamp: r.timestamp instanceof Date ? r.timestamp : new Date(r.timestamp),
          ingestionMode: ingMode,
          isSimulated: isSim,
        };
      });

      result.fetched = records.length;
      console.log(`[ingestion] Fetched ${result.fetched} records from source '${normalizedSource}'.`);

      for (const record of records) {
        try {
          const postData = ContentMapper.mapToPost(record);
          
          if (!IngestionValidator.isValid(postData)) {
            result.failed++;
            continue;
          }

          // Source-qualified duplicate check (source + externalId)
          const filter: any = {
            source: postData.source,
            externalId: postData.externalId,
          };
          const existing = await Post.findOne(filter).exec();

          if (existing) {
            result.duplicates++;
            continue;
          }

          // Step 1: Persist newly accepted record to MongoDB
          try {
            const newPost = new Post(postData);
            await newPost.save();
            result.inserted++;
          } catch (dbErr) {
            console.error(`[ingestion] Failed to persist record ${record.externalId} to MongoDB:`, dbErr);
            result.failed++;
            continue; // Skip Kafka publishing if database insertion failed
          }

          // Step 2: Publish newly inserted record to Kafka raw-posts topic
          const kafkaMessage = ContentMapper.mapToKafkaMessage(record);
          const kafkaRes = await kafkaService.publishRawPost(kafkaMessage);

          if (kafkaRes.success) {
            result.kafkaPublished++;
          } else {
            result.kafkaFailed++;
            console.error(
              `[ingestion] Partial failure: Record ${record.externalId} persisted to MongoDB, but failed to publish to Kafka: ${kafkaRes.error}`
            );
          }
          
        } catch (err) {
          console.warn(`[ingestion] Failed to process/save record ${record.externalId}:`, err);
          result.failed++;
        }
      }

      console.log(
        `[ingestion] Cycle completed for '${normalizedSource}'. Inserted: ${result.inserted}, Duplicates: ${result.duplicates}, KafkaPublished: ${result.kafkaPublished}, KafkaFailed: ${result.kafkaFailed}, Failed: ${result.failed}`
      );
      return result;
      
    } catch (error) {
      if (
        error instanceof YouTubeConfigurationError ||
        error instanceof YouTubeQuotaError ||
        error instanceof YouTubeAuthError ||
        error instanceof RedditConfigurationError ||
        error instanceof RedditRateLimitError ||
        error instanceof RedditAuthError
      ) {
        throw error;
      }
      console.error(`[ingestion] Critical failure during ingestion cycle for '${normalizedSource}':`, error);
      throw error;
    } finally {
      this.activeSourceLocks.delete(lockKey);
    }
  }
}

export const ingestionService = new IngestionService();

