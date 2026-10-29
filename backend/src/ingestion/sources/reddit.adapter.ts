import { DataSourceAdapter, ExternalRecord } from '../types';
import { config } from '../../config';

export class RedditConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RedditConfigurationError';
  }
}

export class RedditRateLimitError extends Error {
  public resetSeconds?: number | undefined;

  constructor(message: string, resetSeconds?: number | undefined) {
    super(message);
    this.name = 'RedditRateLimitError';
    this.resetSeconds = resetSeconds;
  }
}

export class RedditAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RedditAuthError';
  }
}

export interface RedditRateLimitInfo {
  remaining?: number | undefined;
  resetSeconds?: number | undefined;
  used?: number | undefined;
}

export interface RedditAdapterOptions {
  clientId?: string | undefined;
  clientSecret?: string | undefined;
  userAgent?: string | undefined;
  username?: string | undefined;
  password?: string | undefined;
  enabled?: boolean | undefined;
  subreddits?: string[] | undefined;
  limit?: number | undefined;
  fetchComments?: boolean | undefined;
  maxCommentsPerSubmission?: number | undefined;
  fetchFn?: typeof fetch | undefined;
  maxRetries?: number | undefined;
  initialRetryDelayMs?: number | undefined;
  timeoutMs?: number | undefined;
}

export class RedditAdapter implements DataSourceAdapter {
  private clientId: string | undefined;
  private clientSecret: string | undefined;
  private userAgent: string | undefined;
  private username: string | undefined;
  private password: string | undefined;
  private enabled: boolean | undefined;
  private subreddits: string[];
  private limit: number;
  private fetchComments: boolean;
  private maxCommentsPerSubmission: number;
  private fetchFn: typeof fetch;
  private maxRetries: number;
  private initialRetryDelayMs: number;
  private timeoutMs: number;

  // In-memory token caching
  private cachedAccessToken: string | null = null;
  private tokenExpiresAt: number | null = null;
  private lastRateLimitInfo: RedditRateLimitInfo = {};

  private authBaseUrl = 'https://www.reddit.com/api/v1';
  private apiBaseUrl = 'https://oauth.reddit.com';

  constructor(options: RedditAdapterOptions = {}) {
    this.clientId = options.clientId;
    this.clientSecret = options.clientSecret;
    this.userAgent = options.userAgent;
    this.username = options.username;
    this.password = options.password;
    this.enabled = options.enabled;
    this.subreddits = options.subreddits || config.redditSubreddits || ['technology', 'programming', 'artificial'];
    this.limit = options.limit || config.redditLimit || 10;
    this.fetchComments = options.fetchComments !== undefined ? options.fetchComments : config.redditFetchComments;
    this.maxCommentsPerSubmission = options.maxCommentsPerSubmission !== undefined
      ? options.maxCommentsPerSubmission
      : config.redditMaxCommentsPerSubmission;
    this.fetchFn = options.fetchFn || fetch;
    this.maxRetries = options.maxRetries !== undefined ? options.maxRetries : 2;
    this.initialRetryDelayMs = options.initialRetryDelayMs || 500;
    this.timeoutMs = options.timeoutMs || 8000;
  }

  getClientId(): string {
    if (this.clientId !== undefined) {
      return this.clientId.trim().replace(/^["']|["']$/g, '');
    }
    return (process.env.REDDIT_CLIENT_ID || config.redditClientId || '').trim().replace(/^["']|["']$/g, '');
  }

  getClientSecret(): string {
    if (this.clientSecret !== undefined) {
      return this.clientSecret.trim().replace(/^["']|["']$/g, '');
    }
    return (process.env.REDDIT_CLIENT_SECRET || config.redditClientSecret || '').trim().replace(/^["']|["']$/g, '');
  }

  getUserAgent(): string {
    if (this.userAgent !== undefined) {
      return this.userAgent.trim().replace(/^["']|["']$/g, '');
    }
    return (process.env.REDDIT_USER_AGENT || config.redditUserAgent || 'web:capstone-nlp-pipeline:v1.0.0 (by /u/developer)').trim().replace(/^["']|["']$/g, '');
  }

  isEnabled(): boolean {
    if (this.enabled !== undefined) {
      return this.enabled;
    }
    const raw = (process.env.REDDIT_ENABLED || '').trim().toLowerCase();
    return raw === 'true' || raw === '1' || raw === 'yes' || config.redditEnabled;
  }

  isConfigured(): boolean {
    const id = this.getClientId();
    const secret = this.getClientSecret();
    const ua = this.getUserAgent();
    return Boolean(id && id.length > 0 && secret && secret.length > 0 && ua && ua.length > 0);
  }

  getRateLimitInfo(): RedditRateLimitInfo {
    return { ...this.lastRateLimitInfo };
  }

  /**
   * Resilient, cached OAuth2 token acquisition using Reddit's official Application-Only flow.
   * Basic authentication is constructed using Client ID and Secret without logging credentials.
   */
  async getOrFetchAccessToken(): Promise<string> {
    if (this.cachedAccessToken && this.tokenExpiresAt && Date.now() < this.tokenExpiresAt - 60000) {
      return this.cachedAccessToken;
    }

    const clientId = this.getClientId();
    const clientSecret = this.getClientSecret();
    const userAgent = this.getUserAgent();

    if (!clientId || !clientSecret) {
      throw new RedditConfigurationError(
        'Missing Reddit OAuth credentials. REDDIT_CLIENT_ID and REDDIT_CLIENT_SECRET are required.'
      );
    }

    const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
    const tokenUrl = `${this.authBaseUrl}/access_token`;

    // Support password grant if explicit username and password provided; otherwise default to application-only client_credentials
    const formParams = new URLSearchParams();
    const username = this.username || config.redditUsername;
    const password = this.password || config.redditPassword;

    if (username && password) {
      formParams.append('grant_type', 'password');
      formParams.append('username', username);
      formParams.append('password', password);
    } else {
      formParams.append('grant_type', 'client_credentials');
    }

    let response: Response;
    try {
      response = await this.fetchFn(tokenUrl, {
        method: 'POST',
        headers: {
          'Authorization': `Basic ${credentials}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': userAgent,
        },
        body: formParams.toString(),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err: any) {
      throw new RedditAuthError(`Failed to reach Reddit OAuth token endpoint: ${err.message}`);
    }

    if (!response.ok) {
      const status = response.status;
      if (status === 401 || status === 403) {
        throw new RedditAuthError(`Reddit OAuth authentication failed (HTTP ${status}): Invalid client ID or secret.`);
      }
      if (status === 429) {
        throw new RedditRateLimitError(`Reddit OAuth rate limit exceeded on token endpoint (HTTP 429).`);
      }
      throw new RedditAuthError(`Reddit OAuth token request failed (HTTP ${status}): ${response.statusText}`);
    }

    let data: any;
    try {
      data = await response.json();
    } catch {
      throw new RedditAuthError('Invalid non-JSON response from Reddit OAuth token endpoint.');
    }

    if (data.error) {
      throw new RedditAuthError(`Reddit OAuth token rejected: ${data.error} - ${data.message || ''}`);
    }

    if (!data.access_token) {
      throw new RedditAuthError('Reddit OAuth response did not contain an access_token.');
    }

    const expiresInSec = typeof data.expires_in === 'number' ? data.expires_in : 3600;
    this.cachedAccessToken = data.access_token;
    this.tokenExpiresAt = Date.now() + expiresInSec * 1000;

    return data.access_token;
  }

  /**
   * Resilient HTTP GET wrapper with rate limit tracking, bounded exponential backoff, and jitter.
   * Strips all authorization tokens before logging.
   */
  private async fetchWithRetry(url: string, token: string): Promise<any> {
    const userAgent = this.getUserAgent();
    let lastError: any = null;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        const response = await this.fetchFn(url, {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${token}`,
            'User-Agent': userAgent,
            'Accept': 'application/json',
          },
          signal: AbortSignal.timeout(this.timeoutMs),
        });

        // Track official Reddit rate-limit headers
        const remaining = response.headers.get('x-ratelimit-remaining');
        const reset = response.headers.get('x-ratelimit-reset');
        const used = response.headers.get('x-ratelimit-used');
        if (remaining !== null) {
          this.lastRateLimitInfo = {
            remaining: parseFloat(remaining),
            resetSeconds: reset ? parseFloat(reset) : undefined,
            used: used ? parseInt(used, 10) : undefined,
          };
        }

        if (response.ok) {
          return await response.json();
        }

        const status = response.status;
        let errorBody: any = null;
        try {
          errorBody = await response.json();
        } catch {}

        const errorMessage = errorBody?.message || errorBody?.error || response.statusText;

        // Rate limiting (HTTP 429) - permanent for this request
        if (status === 429) {
          const resetSec = this.lastRateLimitInfo.resetSeconds;
          throw new RedditRateLimitError(
            `Reddit API rate limit exceeded: ${errorMessage}. Reset in ${resetSec ?? 'unknown'} seconds.`,
            resetSec
          );
        }

        // Authentication or Authorization failure
        if (status === 401 || status === 403) {
          throw new RedditAuthError(
            `Reddit API request unauthorized (HTTP ${status}): ${errorMessage}`
          );
        }

        // Missing resource / private subreddit
        if (status === 404) {
          return null;
        }

        // Transient errors eligible for retry (408, 500, 502, 503, 504)
        const isTransient = status === 408 || status >= 500;
        if (!isTransient || attempt === this.maxRetries) {
          throw new Error(`Reddit API request failed (HTTP ${status}): ${errorMessage}`);
        }

        lastError = new Error(`HTTP ${status}: ${errorMessage}`);
      } catch (err: any) {
        if (
          err instanceof RedditConfigurationError ||
          err instanceof RedditRateLimitError ||
          err instanceof RedditAuthError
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

    throw lastError || new Error(`Reddit API request failed after ${this.maxRetries} retries`);
  }

  /**
   * Fetches public Reddit submissions and eligible top-level comments across configured subreddits.
   */
  async fetchRecords(limit: number = 10, customSubreddits?: string[]): Promise<ExternalRecord[]> {
    if (!this.isEnabled() || !this.isConfigured()) {
      throw new RedditConfigurationError(
        'Reddit ingestion is not enabled or REDDIT_CLIENT_ID / REDDIT_CLIENT_SECRET / REDDIT_USER_AGENT are not configured. ' +
        'Please set REDDIT_ENABLED=true and provide valid credentials in your environment.'
      );
    }

    const token = await this.getOrFetchAccessToken();
    const subreddits = customSubreddits && customSubreddits.length > 0 ? customSubreddits : this.subreddits;
    const records: ExternalRecord[] = [];
    const targetLimit = Math.min(limit, 100);

    for (const sub of subreddits) {
      if (records.length >= targetLimit) break;

      const remainingNeeded = targetLimit - records.length;
      const subUrl = `${this.apiBaseUrl}/r/${encodeURIComponent(sub)}/hot.json?limit=${Math.min(remainingNeeded, 25)}`;

      try {
        const listingData = await this.fetchWithRetry(subUrl, token);
        const children = listingData?.data?.children || [];

        for (const child of children) {
          if (records.length >= targetLimit) break;
          if (child.kind !== 't3' || !child.data) continue;

          const item = child.data;
          const submissionId = item.id;
          if (!submissionId) continue;

          // Handle deleted or removed submissions cleanly
          const title = (item.title || '').trim();
          const rawSelftext = (item.selftext || '').trim();
          const isDeleted = title === '[deleted]' || rawSelftext === '[deleted]' || item.author === '[deleted]';
          const isRemoved = title === '[removed]' || rawSelftext === '[removed]';

          if (isDeleted && isRemoved) continue;
          if (!title || title === '[deleted]' || title === '[removed]') continue;

          const text = rawSelftext && rawSelftext !== '[removed]' && rawSelftext !== '[deleted]'
            ? `${title}\n\n${rawSelftext}`
            : title;

          const author = item.author && item.author !== '[deleted]' ? item.author : 'anonymous';
          const pubDate = item.created_utc ? new Date(item.created_utc * 1000) : new Date();
          const canonicalUrl = item.permalink
            ? `https://www.reddit.com${item.permalink}`
            : (item.url || `https://www.reddit.com/r/${sub}/comments/${submissionId}`);

          // Add submission record
          records.push({
            externalId: `reddit_submission_${submissionId}`,
            source: 'reddit',
            author,
            title,
            text,
            url: canonicalUrl,
            timestamp: pubDate,
            publishedAt: pubDate,
            ingestedAt: new Date(),
            contentType: 'submission',
            metadata: {
              subreddit: item.subreddit || sub,
              score: item.score ?? 0,
              upvoteRatio: item.upvote_ratio,
              numComments: item.num_comments ?? 0,
              isSelf: Boolean(item.is_self),
              over18: Boolean(item.over_18),
              domain: item.domain,
            },
          });

          // Fetch eligible top-level comments if configured
          if (this.fetchComments && records.length < targetLimit && (item.num_comments ?? 0) > 0) {
            const commentsUrl = `${this.apiBaseUrl}/r/${encodeURIComponent(sub)}/comments/${encodeURIComponent(submissionId)}.json?limit=${this.maxCommentsPerSubmission}&depth=1`;
            try {
              const commentResponse = await this.fetchWithRetry(commentsUrl, token);
              // Reddit returns array [submissionListing, commentsListing]
              const commentListing = Array.isArray(commentResponse) && commentResponse.length > 1
                ? commentResponse[1]?.data?.children || []
                : [];

              for (const cChild of commentListing) {
                if (records.length >= targetLimit) break;
                if (cChild.kind !== 't1' || !cChild.data) continue;

                const cmt = cChild.data;
                const commentId = cmt.id;
                const commentBody = (cmt.body || '').trim();

                // Skip deleted or empty comments
                if (!commentId || !commentBody || commentBody === '[deleted]' || commentBody === '[removed]') {
                  continue;
                }

                const commentAuthor = cmt.author && cmt.author !== '[deleted]' ? cmt.author : 'anonymous';
                const commentPubDate = cmt.created_utc ? new Date(cmt.created_utc * 1000) : pubDate;
                const canonicalCommentUrl = cmt.permalink
                  ? `https://www.reddit.com${cmt.permalink}`
                  : `${canonicalUrl}${commentId}/`;

                records.push({
                  externalId: `reddit_comment_${commentId}`,
                  source: 'reddit',
                  author: commentAuthor,
                  title: `Comment on: ${title}`,
                  text: commentBody,
                  url: canonicalCommentUrl,
                  timestamp: commentPubDate,
                  publishedAt: commentPubDate,
                  ingestedAt: new Date(),
                  contentType: 'comment',
                  metadata: {
                    subreddit: cmt.subreddit || sub,
                    score: cmt.score ?? 0,
                    parentId: cmt.parent_id,
                    linkId: cmt.link_id,
                    submissionId,
                  },
                });
              }
            } catch (commentErr: any) {
              if (commentErr instanceof RedditRateLimitError || commentErr instanceof RedditAuthError) {
                throw commentErr;
              }
              // Non-fatal for comments; continue with next submission
              console.warn(`[reddit-adapter] Could not fetch comments for submission ${submissionId}: ${commentErr.message}`);
            }
          }
        }
      } catch (subErr: any) {
        if (subErr instanceof RedditRateLimitError || subErr instanceof RedditAuthError) {
          throw subErr;
        }
        console.warn(`[reddit-adapter] Subreddit query '${sub}' failed: ${subErr.message}`);
      }
    }

    return records;
  }
}
