import { DataSourceAdapter, ExternalRecord } from '../types';
import { config } from '../../config';

export class YouTubeConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'YouTubeConfigurationError';
  }
}

export class YouTubeQuotaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'YouTubeQuotaError';
  }
}

export class YouTubeAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'YouTubeAuthError';
  }
}

export class CommentsDisabledError extends Error {
  constructor(videoId: string) {
    super(`Comments are disabled for video: ${videoId}`);
    this.name = 'CommentsDisabledError';
  }
}

export interface YouTubeAdapterOptions {
  apiKey?: string | undefined;
  enabled?: boolean | undefined;
  searchQueries?: string[] | undefined;
  maxResults?: number | undefined;
  order?: string | undefined;
  fetchComments?: boolean | undefined;
  maxCommentsPerVideo?: number | undefined;
  fetchFn?: typeof fetch | undefined;
  maxRetries?: number | undefined;
  initialRetryDelayMs?: number | undefined;
  timeoutMs?: number | undefined;
}

export class YouTubeAdapter implements DataSourceAdapter {
  private apiKey: string | undefined;
  private enabled: boolean | undefined;
  private searchQueries: string[];
  private maxResults: number;
  private order: string;
  private fetchComments: boolean;
  private maxCommentsPerVideo: number;
  private fetchFn: typeof fetch;
  private maxRetries: number;
  private initialRetryDelayMs: number;
  private timeoutMs: number;
  private baseUrl = 'https://www.googleapis.com/youtube/v3';

  constructor(options: YouTubeAdapterOptions = {}) {
    this.apiKey = options.apiKey;
    this.enabled = options.enabled;
    this.searchQueries = options.searchQueries || config.youtubeSearchQueries || ['technology'];
    this.maxResults = options.maxResults || config.youtubeMaxResults || 10;
    this.order = options.order !== undefined ? options.order : (config.youtubeOrder || 'date');
    this.fetchComments = options.fetchComments !== undefined ? options.fetchComments : config.youtubeFetchComments;
    this.maxCommentsPerVideo = options.maxCommentsPerVideo || 5;
    this.fetchFn = options.fetchFn || fetch;
    this.maxRetries = options.maxRetries !== undefined ? options.maxRetries : 2;
    this.initialRetryDelayMs = options.initialRetryDelayMs || 500;
    this.timeoutMs = options.timeoutMs || 8000;
  }

  getApiKey(): string {
    if (this.apiKey !== undefined) {
      return this.apiKey.trim().replace(/^["']|["']$/g, '');
    }
    return (process.env.YOUTUBE_API_KEY || config.youtubeApiKey || '').trim().replace(/^["']|["']$/g, '');
  }

  isEnabled(): boolean {
    if (this.enabled !== undefined) {
      return this.enabled;
    }
    const raw = (process.env.YOUTUBE_ENABLED || '').trim().toLowerCase();
    return raw === 'true' || raw === '1' || raw === 'yes' || config.youtubeEnabled;
  }

  isConfigured(): boolean {
    const key = this.getApiKey();
    return Boolean(key && key.length > 0);
  }

  /**
   * Sanitizes URLs for safe logging by redacting API keys.
   */
  private sanitizeUrl(url: string): string {
    return url.replace(/([?&]key=)[^&]+/gi, '$1[REDACTED]');
  }

  /**
   * Resilient HTTP GET wrapper with bounded retries, exponential backoff, and jitter.
   * Never logs raw API keys or sensitive authorization tokens.
   */
  private async fetchWithRetry(url: string): Promise<any> {
    let lastError: any = null;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        const response = await this.fetchFn(url, {
          signal: AbortSignal.timeout(this.timeoutMs),
          headers: {
            'Accept': 'application/json',
          },
        });

        if (response.ok) {
          return await response.json();
        }

        const status = response.status;
        let errorBody: any = null;
        try {
          errorBody = await response.json();
        } catch {
          // Response body was not JSON
        }

        const errorReason = errorBody?.error?.errors?.[0]?.reason || '';
        const errorMessage = errorBody?.error?.message || response.statusText;

        // Permanent Quota Error
        if (status === 403 && (errorReason === 'quotaExceeded' || errorMessage.toLowerCase().includes('quota'))) {
          throw new YouTubeQuotaError(`YouTube API quota exceeded: ${errorMessage}`);
        }

        // Comments Disabled on Specific Video (non-fatal for commentThread endpoint)
        if (status === 403 && (errorReason === 'commentsDisabled' || errorMessage.toLowerCase().includes('disabled comments'))) {
          throw new CommentsDisabledError(url);
        }

        // Permanent Authentication / Key Errors
        if (status === 400 && (errorReason === 'keyInvalid' || errorMessage.toLowerCase().includes('api key not valid'))) {
          throw new YouTubeAuthError(`Invalid YouTube API key provided: ${errorMessage}`);
        }
        if (status === 403 && (errorReason === 'accessNotConfigured' || errorReason === 'API_KEY_INVALID')) {
          throw new YouTubeAuthError(`YouTube Data API v3 not configured or key unauthorized: ${errorMessage}`);
        }

        // Transient errors eligible for retry
        const isTransient = status === 408 || status === 429 || status >= 500;
        if (!isTransient || attempt === this.maxRetries) {
          throw new Error(`YouTube API request failed (HTTP ${status}): ${errorMessage}`);
        }

        lastError = new Error(`HTTP ${status}: ${errorMessage}`);
      } catch (err: any) {
        // Re-throw permanent / specific errors immediately without retrying
        if (
          err instanceof YouTubeConfigurationError ||
          err instanceof YouTubeQuotaError ||
          err instanceof YouTubeAuthError ||
          err instanceof CommentsDisabledError
        ) {
          throw err;
        }

        lastError = err;
        if (attempt === this.maxRetries) {
          break;
        }
      }

      // Exponential backoff with jitter
      const backoff = this.initialRetryDelayMs * Math.pow(2, attempt) + Math.random() * 100;
      await new Promise((resolve) => setTimeout(resolve, backoff));
    }

    throw lastError || new Error(`YouTube API request failed after ${this.maxRetries} retries`);
  }

  /**
   * Fetches public video records and eligible comments matching configured topics/queries.
   */
  async fetchRecords(limit: number = 10, customQueries?: string[]): Promise<ExternalRecord[]> {
    if (!this.isEnabled() || !this.isConfigured()) {
      throw new YouTubeConfigurationError(
        'YouTube ingestion is not enabled or YOUTUBE_API_KEY is not configured. ' +
        'Please set YOUTUBE_ENABLED=true and provide a valid YOUTUBE_API_KEY in your environment.'
      );
    }

    const activeApiKey = this.getApiKey();
    const queries = customQueries && customQueries.length > 0 ? customQueries : this.searchQueries;
    const records: ExternalRecord[] = [];
    const targetLimit = Math.min(limit, 50);

    for (const query of queries) {
      if (records.length >= targetLimit) break;

      const remainingNeeded = targetLimit - records.length;
      const orderParam = this.order ? `&order=${encodeURIComponent(this.order)}` : '&order=date';
      const searchUrl = `${this.baseUrl}/search?part=snippet&type=video&q=${encodeURIComponent(query)}&maxResults=${Math.min(remainingNeeded, 25)}${orderParam}&key=${encodeURIComponent(activeApiKey)}`;

      try {
        const searchData = await this.fetchWithRetry(searchUrl);
        const items = searchData?.items || [];

        for (const item of items) {
          if (records.length >= targetLimit) break;

          const videoId = item?.id?.videoId;
          if (!videoId) continue;

          const snippet = item.snippet || {};
          const title = snippet.title || 'Untitled Video';
          const description = snippet.description || '';
          const text = description.trim().length > 0 ? `${title}\n\n${description}` : title;
          const author = snippet.channelTitle || snippet.channelId || 'unknown';
          const pubDate = snippet.publishedAt ? new Date(snippet.publishedAt) : new Date();
          const canonicalVideoUrl = `https://www.youtube.com/watch?v=${videoId}`;

          // Add video record
          records.push({
            externalId: `yt_video_${videoId}`,
            source: 'youtube',
            author,
            title,
            text,
            url: canonicalVideoUrl,
            timestamp: pubDate,
            publishedAt: pubDate,
            ingestedAt: new Date(),
            contentType: 'video',
            metadata: {
              channelId: snippet.channelId,
              channelTitle: snippet.channelTitle,
              liveBroadcastContent: snippet.liveBroadcastContent,
              searchQuery: query,
            },
          });

          // Fetch eligible top-level comments if configured and quota permits
          if (this.fetchComments && records.length < targetLimit) {
            const commentsUrl = `${this.baseUrl}/commentThreads?part=snippet&videoId=${encodeURIComponent(videoId)}&maxResults=${this.maxCommentsPerVideo}&key=${encodeURIComponent(activeApiKey)}`;
            try {
              const commentData = await this.fetchWithRetry(commentsUrl);
              const commentItems = commentData?.items || [];

              for (const thread of commentItems) {
                if (records.length >= targetLimit) break;

                const topComment = thread.snippet?.topLevelComment;
                if (!topComment) continue;

                const commentId = topComment.id || thread.id;
                const commentSnippet = topComment.snippet || {};
                const commentText = commentSnippet.textDisplay || commentSnippet.textOriginal || '';
                if (!commentText.trim()) continue;

                const commentAuthor = commentSnippet.authorDisplayName || 'anonymous';
                const commentPubDate = commentSnippet.publishedAt ? new Date(commentSnippet.publishedAt) : pubDate;
                const canonicalCommentUrl = `https://www.youtube.com/watch?v=${videoId}&lc=${commentId}`;

                records.push({
                  externalId: `yt_comment_${commentId}`,
                  source: 'youtube',
                  author: commentAuthor,
                  title: `Comment on: ${title}`,
                  text: commentText,
                  url: canonicalCommentUrl,
                  timestamp: commentPubDate,
                  publishedAt: commentPubDate,
                  ingestedAt: new Date(),
                  contentType: 'comment',
                  metadata: {
                    videoId,
                    likeCount: commentSnippet.likeCount || 0,
                    authorChannelUrl: commentSnippet.authorChannelUrl,
                  },
                });
              }
            } catch (commentErr: any) {
              if (commentErr instanceof CommentsDisabledError) {
                // Expected when a creator disables comments; non-fatal, proceed with next item
                continue;
              }
              // If comments fail for any other reason, log and continue with remaining videos
              console.warn(`[youtube-adapter] Could not fetch comments for video ${videoId}: ${commentErr.message}`);
            }
          }
        }
      } catch (searchErr: any) {
        // Quota or Auth errors are fatal for the entire run
        if (searchErr instanceof YouTubeQuotaError || searchErr instanceof YouTubeAuthError) {
          throw searchErr;
        }
        console.warn(`[youtube-adapter] Search query '${query}' failed: ${searchErr.message}`);
      }
    }

    return records;
  }
}
