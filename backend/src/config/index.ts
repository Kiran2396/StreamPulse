import dotenv from 'dotenv';
import path from 'path';

// Attempt to load .env from root workspace, backend directory, or current working directory
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config();

const rawYoutubeEnabled = (process.env.YOUTUBE_ENABLED || '').trim().toLowerCase();
const parsedYoutubeEnabled = rawYoutubeEnabled === 'true' || rawYoutubeEnabled === '1' || rawYoutubeEnabled === 'yes';
const cleanYoutubeApiKey = (process.env.YOUTUBE_API_KEY || '').trim().replace(/^["']|["']$/g, '');

const rawRedditEnabled = (process.env.REDDIT_ENABLED || '').trim().toLowerCase();
const parsedRedditEnabled = rawRedditEnabled === 'true' || rawRedditEnabled === '1' || rawRedditEnabled === 'yes';
const cleanRedditClientId = (process.env.REDDIT_CLIENT_ID || '').trim().replace(/^["']|["']$/g, '');
const cleanRedditClientSecret = (process.env.REDDIT_CLIENT_SECRET || '').trim().replace(/^["']|["']$/g, '');
const cleanRedditUserAgent = (process.env.REDDIT_USER_AGENT || '').trim().replace(/^["']|["']$/g, '');
const cleanRedditUsername = (process.env.REDDIT_USERNAME || '').trim().replace(/^["']|["']$/g, '');
const cleanRedditPassword = (process.env.REDDIT_PASSWORD || '').trim().replace(/^["']|["']$/g, '');

const cleanHardwareApiToken = (process.env.HARDWARE_API_TOKEN || '').trim().replace(/^["']|["']$/g, '');

export const config = {
  env: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '5000', 10),
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  mongoUri: process.env.MONGODB_URI || 'mongodb://localhost:27017/capstone',
  dataSourceUrl: process.env.DATA_SOURCE_URL || 'https://hacker-news.firebaseio.com/v0',
  kafkaBroker: process.env.KAFKA_BROKER || 'localhost:9092',
  kafkaClientId: process.env.KAFKA_CLIENT_ID || 'capstone-backend',
  kafkaTopic: process.env.KAFKA_TOPIC || 'raw-posts',

  // YouTube Data API v3 (Phase 10)
  youtubeApiKey: cleanYoutubeApiKey,
  youtubeEnabled: parsedYoutubeEnabled,
  youtubeSearchQueries: (process.env.YOUTUBE_SEARCH_QUERIES || 'technology,programming,ai')
    .split(',')
    .map((q) => q.trim().replace(/^["']|["']$/g, ''))
    .filter(Boolean),
  youtubeMaxResults: Math.max(1, Math.min(50, parseInt(process.env.YOUTUBE_MAX_RESULTS || '10', 10))),
  youtubePollIntervalSeconds: parseInt(process.env.YOUTUBE_POLL_INTERVAL_SECONDS || '900', 10),
  youtubeOrder: (process.env.YOUTUBE_ORDER || 'date').trim().replace(/^["']|["']$/g, ''),
  youtubeFetchComments: process.env.YOUTUBE_FETCH_COMMENTS !== 'false',

  // Reddit Data API (Phase 11)
  redditClientId: cleanRedditClientId,
  redditClientSecret: cleanRedditClientSecret,
  redditUserAgent: cleanRedditUserAgent || 'web:capstone-nlp-pipeline:v1.0.0 (by /u/developer)',
  redditEnabled: parsedRedditEnabled,
  redditUsername: cleanRedditUsername,
  redditPassword: cleanRedditPassword,
  redditSubreddits: (process.env.REDDIT_SUBREDDITS || 'technology,programming,artificial')
    .split(',')
    .map((s) => s.trim().replace(/^["']|["']$/g, ''))
    .filter(Boolean),
  redditLimit: Math.max(1, Math.min(100, parseInt(process.env.REDDIT_LIMIT || '10', 10))),
  redditPollIntervalSeconds: parseInt(process.env.REDDIT_POLL_INTERVAL_SECONDS || '300', 10),
  redditFetchComments: process.env.REDDIT_FETCH_COMMENTS !== 'false',
  redditMaxCommentsPerSubmission: Math.max(0, Math.min(25, parseInt(process.env.REDDIT_MAX_COMMENTS_PER_SUBMISSION || '5', 10))),

  // Hardware Control API (Phase H2 - ESP32 Integration)
  hardwareApiToken: cleanHardwareApiToken,
};
