import { Request, Response, NextFunction } from 'express';
import { ingestionService } from '../ingestion/ingestion.service';
import {
  YouTubeConfigurationError,
  YouTubeQuotaError,
  YouTubeAuthError,
} from '../ingestion/sources/youtube.adapter';
import {
  RedditConfigurationError,
  RedditRateLimitError,
  RedditAuthError,
} from '../ingestion/sources/reddit.adapter';

export const runIngestion = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const limit = parseInt((req.query.limit as string) || (req.body?.limit as string) || '10', 10);
    const source = ((req.query.source as string) || (req.body?.source as string) || 'hacker-news').trim().toLowerCase();
    const mode = ((req.query.mode as string) || (req.body?.mode as string) || 'official_api').trim().toLowerCase();
    const customRecords = req.body?.records;

    const isMock = source === 'reddit-mock' || (source === 'reddit' && mode === 'mock');
    const effectiveSource = isMock ? 'reddit' : source;
    const effectiveMode = isMock ? 'mock' : mode;
    
    const result = await ingestionService.runIngestionCycle(
      isNaN(limit) ? 10 : limit,
      customRecords,
      source,
      mode
    );
    
    const hasKafkaFailures = result.kafkaFailed > 0;
    const hasDbFailures = result.failed > 0;
    const isFullSuccess = !hasKafkaFailures && !hasDbFailures;

    let warning: string | undefined = undefined;
    if (hasKafkaFailures && result.inserted > 0) {
      warning = `Partial failure: ${result.inserted} record(s) persisted to MongoDB, but ${result.kafkaFailed} record(s) failed to publish to Kafka broker.`;
    } else if (hasKafkaFailures) {
      warning = `Kafka publishing failed for ${result.kafkaFailed} record(s).`;
    }

    res.status(isFullSuccess ? 200 : 207).json({
      success: isFullSuccess,
      source: effectiveSource,
      ingestionMode: effectiveMode,
      isSimulated: isMock,
      data: result,
      ...(warning ? { warning } : {}),
      ...(result.duplicates === result.fetched && result.fetched > 0 ? { message: 'All fetched records are duplicates; none republished.' } : {}),
    });
  } catch (error: any) {
    if (error instanceof YouTubeConfigurationError || error instanceof RedditConfigurationError) {
      res.status(400).json({
        success: false,
        error: 'CONFIGURATION_ERROR',
        message: error.message,
      });
      return;
    }

    if (error instanceof YouTubeQuotaError || error instanceof RedditRateLimitError) {
      res.status(429).json({
        success: false,
        error: error instanceof RedditRateLimitError ? 'RATE_LIMIT_EXCEEDED' : 'QUOTA_EXCEEDED',
        message: error.message,
      });
      return;
    }

    if (error instanceof YouTubeAuthError || error instanceof RedditAuthError) {
      res.status(401).json({
        success: false,
        error: 'AUTHENTICATION_ERROR',
        message: error.message,
      });
      return;
    }

    // Known source/network failure, respond cleanly without crashing
    res.status(502).json({
      success: false,
      message: error.message || 'Data source unavailable',
    });
  }
};
