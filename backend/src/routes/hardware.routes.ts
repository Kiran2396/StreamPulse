import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import mongoose from 'mongoose';
import { config } from '../config';
import { youtubeScheduler } from '../services/youtube-scheduler.service';
import { kafkaService } from '../kafka';
import { checkDatabaseHealth } from '../config/database';
import { Post } from '../models/Post';

const router = Router();

/**
 * Timing-safe token comparison to prevent timing attacks.
 */
function safeCompareTokens(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  const providedBuffer = Buffer.from(provided, 'utf-8');
  const expectedBuffer = Buffer.from(expected, 'utf-8');
  if (providedBuffer.length !== expectedBuffer.length) {
    return false;
  }
  return crypto.timingSafeEqual(providedBuffer, expectedBuffer);
}

/**
 * Hardware authentication middleware.
 * Expects the shared hardware API token in the 'X-Hardware-Token' request header.
 */
export function requireHardwareAuth(req: Request, res: Response, next: NextFunction): void {
  const configuredToken = config.hardwareApiToken;

  // Fail safely if token is not configured on the server
  if (!configuredToken || configuredToken.trim().length === 0) {
    console.warn('[hardware-auth] Rejected request: HARDWARE_API_TOKEN is not configured on server.');
    res.status(401).json({
      success: false,
      error: 'UNAUTHORIZED',
      message: 'Hardware authentication token is not configured on server',
    });
    return;
  }

  const rawHeader = req.header('x-hardware-token') || req.header('X-Hardware-Token');
  const providedToken = (rawHeader || '').trim();

  if (!providedToken || !safeCompareTokens(providedToken, configuredToken)) {
    res.status(401).json({
      success: false,
      error: 'UNAUTHORIZED',
      message: 'Missing or invalid hardware authentication token',
    });
    return;
  }

  next();
}

// Apply authentication middleware to all hardware control routes
router.use(requireHardwareAuth);

/**
 * POST /api/hardware/start
 * Idempotently starts the YouTube social-media collection scheduler.
 * Does NOT trigger immediate ingestion to conserve API quota.
 */
router.post('/start', (req: Request, res: Response) => {
  const currentStatus = youtubeScheduler.getStatus();

  if (currentStatus.pollingActive) {
    res.status(200).json({
      success: true,
      message: 'Collection scheduler is already running',
      data: {
        collectorState: 'RUNNING',
        schedulerActive: true,
      },
    });
    return;
  }

  youtubeScheduler.start();
  const updatedStatus = youtubeScheduler.getStatus();

  if (!updatedStatus.pollingActive) {
    res.status(200).json({
      success: false,
      message: 'Collection scheduler could not be started (YouTube source disabled or API key unconfigured)',
      data: {
        collectorState: 'STOPPED',
        schedulerActive: false,
      },
    });
    return;
  }

  res.status(200).json({
    success: true,
    message: 'Collection scheduler started',
    data: {
      collectorState: 'RUNNING',
      schedulerActive: true,
    },
  });
});

/**
 * POST /api/hardware/stop
 * Idempotently stops the YouTube social-media collection scheduler.
 * Does NOT terminate active HTTP/Kafka/Spark infrastructure.
 */
router.post('/stop', (req: Request, res: Response) => {
  const currentStatus = youtubeScheduler.getStatus();

  if (!currentStatus.pollingActive && !currentStatus.isRunning) {
    res.status(200).json({
      success: true,
      message: 'Collection scheduler is already stopped',
      data: {
        collectorState: 'STOPPED',
        schedulerActive: false,
      },
    });
    return;
  }

  youtubeScheduler.stop();

  res.status(200).json({
    success: true,
    message: 'Collection scheduler stopped',
    data: {
      collectorState: 'STOPPED',
      schedulerActive: false,
    },
  });
});

/**
 * GET /api/hardware/status
 * Returns compact, live telemetry and component health for ESP32 LCD status display.
 */
router.get('/status', async (req: Request, res: Response) => {
  const sched = youtubeScheduler.getStatus();

  // Active health checks with bounded timeouts across all pipeline subsystems
  const [isKafkaConnected, isDbConnected, sparkActive, nlpOnline] = await Promise.all([
    kafkaService.checkHealth(1500).catch(() => false),
    checkDatabaseHealth(1500).catch(() => false),
    fetch(process.env.SPARK_UI_URL || 'http://127.0.0.1:8080', { signal: AbortSignal.timeout(1500) })
      .then((r) => r.ok)
      .catch(() => false),
    fetch(process.env.ML_SERVICE_URL || 'http://127.0.0.1:8000/health', { signal: AbortSignal.timeout(1500) })
      .then((r) => r.ok)
      .catch(() => false),
  ]);

  // Live MongoDB stored post count
  let totalPosts = 0;
  let dbHealthy = isDbConnected;
  if (isDbConnected) {
    try {
      totalPosts = await Post.countDocuments().exec();
    } catch {
      totalPosts = 0;
      dbHealthy = false;
    }
  }

  const kafkaStatus: 'CONNECTED' | 'DISCONNECTED' = isKafkaConnected ? 'CONNECTED' : 'DISCONNECTED';
  const databaseStatus: 'CONNECTED' | 'DISCONNECTED' = dbHealthy ? 'CONNECTED' : 'DISCONNECTED';
  const sparkStatus: 'ACTIVE' | 'OFFLINE' = sparkActive ? 'ACTIVE' : 'OFFLINE';
  const nlpStatus: 'ONLINE' | 'OFFLINE' = nlpOnline ? 'ONLINE' : 'OFFLINE';

  // Derive collector state
  let collectorState: 'RUNNING' | 'STOPPED' | 'ERROR' = 'STOPPED';
  if (sched.quotaExceeded || (sched.lastError && sched.consecutiveFailures >= 3)) {
    collectorState = 'ERROR';
  } else if (sched.pollingActive || sched.isRunning) {
    collectorState = 'RUNNING';
  } else {
    collectorState = 'STOPPED';
  }

  // Derive system and backend status
  const backendHealthy = Boolean(dbHealthy && isKafkaConnected);
  const backendStatus: 'OK' | 'DOWN' = 'OK';
  let systemStatus: 'ONLINE' | 'DEGRADED' | 'ERROR' = 'ONLINE';
  if (!dbHealthy || !isKafkaConnected) {
    systemStatus = 'ERROR';
  } else if (!sparkActive || !nlpOnline) {
    systemStatus = 'DEGRADED';
  } else {
    systemStatus = 'ONLINE';
  }

  res.status(200).json({
    success: true,
    data: {
      collectorState,
      schedulerActive: sched.pollingActive,
      isIngestionRunning: sched.isRunning,
      kafkaStatus,
      databaseStatus,
      sparkStatus,
      nlpStatus,
      systemStatus,
      backendStatus,
      totalPosts,
      backendHealthy,
      quotaExceeded: sched.quotaExceeded,
      lastError: sched.lastError,
      timestamp: new Date().toISOString(),
    },
  });
});

export default router;
