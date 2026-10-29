import { config } from '../config';
import { ingestionService } from '../ingestion/ingestion.service';
import { YouTubeQuotaError, YouTubeAuthError, YouTubeConfigurationError } from '../ingestion/sources/youtube.adapter';
import { IngestionResult } from '../ingestion/types';

export interface YouTubeSchedulerStatus {
  enabled: boolean;
  configured: boolean;
  pollingActive: boolean;
  intervalSeconds: number;
  isRunning: boolean;
  lastAttempt: string | null;
  lastSuccess: string | null;
  nextRun: string | null;
  lastResult: IngestionResult | null;
  lastError: string | null;
  quotaExceeded: boolean;
  consecutiveFailures: number;
}

export class YouTubeScheduler {
  private timer: NodeJS.Timeout | null = null;
  private isRunning: boolean = false;
  private isStarted: boolean = false;
  private intervalMs: number = 300000;
  private lastAttempt: Date | null = null;
  private lastSuccess: Date | null = null;
  private nextRun: Date | null = null;
  private lastResult: IngestionResult | null = null;
  private lastError: string | null = null;
  private quotaExceeded: boolean = false;
  private consecutiveFailures: number = 0;

  constructor() {
    const configuredSeconds = config.youtubePollIntervalSeconds || 900;
    this.intervalMs = Math.max(10, configuredSeconds) * 1000;
  }

  /**
   * Starts the continuous YouTube polling scheduler if YouTube ingestion is enabled and configured.
   * Prevents starting duplicate timers if already running.
   */
  start(intervalSecondsOverride?: number): void {
    if (this.isStarted || this.timer !== null) {
      console.log('[youtube-scheduler] Scheduler is already started. Skipping duplicate start call.');
      return;
    }

    const isEnabled = config.youtubeEnabled;
    const isConfigured = Boolean(config.youtubeApiKey && config.youtubeApiKey.length > 0);

    if (!isEnabled || !isConfigured) {
      console.log(
        `[youtube-scheduler] YouTube ingestion not started (enabled: ${isEnabled}, configured: ${isConfigured}).`
      );
      return;
    }

    if (intervalSecondsOverride !== undefined) {
      this.intervalMs = Math.max(5, intervalSecondsOverride) * 1000;
    } else {
      const configuredSeconds = config.youtubePollIntervalSeconds || 900;
      this.intervalMs = Math.max(10, configuredSeconds) * 1000;
    }

    this.isStarted = true;
    this.quotaExceeded = false;
    this.nextRun = new Date(Date.now() + this.intervalMs);

    console.log(
      `[youtube-scheduler] Continuous ingestion scheduler activated (interval: ${this.intervalMs / 1000}s, next run: ${this.nextRun.toISOString()}).`
    );

    this.timer = setInterval(async () => {
      await this.runCycle();
    }, this.intervalMs);
  }

  /**
   * Cleanly stops the poller and clears all timers.
   */
  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.isStarted = false;
    this.nextRun = null;
    console.log('[youtube-scheduler] Continuous ingestion scheduler stopped.');
  }

  /**
   * Executes a single continuous polling cycle with concurrency protection, bounded error handling,
   * and quota-exhaustion backoff.
   */
  async runCycle(): Promise<IngestionResult | null> {
    if (this.isRunning) {
      console.warn('[youtube-scheduler] Previous YouTube ingestion cycle still in progress; skipping overlapping run.');
      return null;
    }

    if (this.quotaExceeded) {
      console.warn('[youtube-scheduler] YouTube API quota exceeded; skipping poll to prevent quota burn.');
      return null;
    }

    this.isRunning = true;
    this.lastAttempt = new Date();

    try {
      console.log(`[youtube-scheduler] Running scheduled YouTube ingestion (maxResults: ${config.youtubeMaxResults})...`);

      const result = await ingestionService.runIngestionCycle(
        config.youtubeMaxResults,
        undefined,
        'youtube'
      );

      this.lastSuccess = new Date();
      this.lastResult = result;
      this.lastError = null;
      this.consecutiveFailures = 0;

      if (result.fetched === result.duplicates && result.fetched > 0) {
        console.log(`[youtube-scheduler] Cycle completed: ${result.fetched} fetched, all ${result.duplicates} were previously seen duplicates. No new content.`);
      } else {
        console.log(
          `[youtube-scheduler] Cycle succeeded: ${result.fetched} fetched, ${result.inserted} newly inserted, ${result.duplicates} duplicates, ${result.kafkaPublished} published to Kafka.`
        );
      }

      return result;
    } catch (err: any) {
      if (err instanceof YouTubeQuotaError || (err.message && err.message.toLowerCase().includes('quota'))) {
        this.quotaExceeded = true;
        this.lastError = 'YouTube API quota exceeded';
        console.error(`[youtube-scheduler] Permanent quota error: ${err.message}. Poller paused to protect API quota.`);
      } else if (err instanceof YouTubeAuthError) {
        this.lastError = `YouTube authentication failure: ${err.message}`;
        console.error(`[youtube-scheduler] ${this.lastError}`);
      } else if (err instanceof YouTubeConfigurationError) {
        this.lastError = `YouTube configuration error: ${err.message}`;
        console.error(`[youtube-scheduler] ${this.lastError}`);
      } else {
        this.consecutiveFailures++;
        this.lastError = err.message || 'Unknown error during scheduled YouTube ingestion';
        console.warn(
          `[youtube-scheduler] Ingestion error (failure ${this.consecutiveFailures}): ${this.lastError}`
        );
      }
      return null;
    } finally {
      this.isRunning = false;
      if (this.timer) {
        this.nextRun = new Date(Date.now() + this.intervalMs);
      }
    }
  }

  /**
   * Allows triggering an immediate on-demand ingestion run through the scheduler,
   * respecting concurrency locks and updating scheduler status.
   */
  async triggerNow(): Promise<IngestionResult | null> {
    return await this.runCycle();
  }

  /**
   * Resets quota backoff state (e.g. for testing or after quota refresh).
   */
  resetQuotaState(): void {
    this.quotaExceeded = false;
    this.consecutiveFailures = 0;
    this.lastError = null;
  }

  /**
   * Returns safe health and status telemetry without exposing credentials or API keys.
   */
  getStatus(): YouTubeSchedulerStatus {
    return {
      enabled: config.youtubeEnabled,
      configured: Boolean(config.youtubeApiKey && config.youtubeApiKey.length > 0),
      pollingActive: this.isStarted && this.timer !== null,
      intervalSeconds: Math.floor(this.intervalMs / 1000),
      isRunning: this.isRunning,
      lastAttempt: this.lastAttempt ? this.lastAttempt.toISOString() : null,
      lastSuccess: this.lastSuccess ? this.lastSuccess.toISOString() : null,
      nextRun: this.nextRun ? this.nextRun.toISOString() : null,
      lastResult: this.lastResult,
      lastError: this.lastError,
      quotaExceeded: this.quotaExceeded,
      consecutiveFailures: this.consecutiveFailures,
    };
  }
}

export const youtubeScheduler = new YouTubeScheduler();
