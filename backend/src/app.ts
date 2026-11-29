import express, { Request, Response } from 'express';
import cors from 'cors';
import { config } from './config';
import { errorHandler } from './middleware/error.middleware';
import { notFoundHandler } from './middleware/notFound.middleware';
import { kafkaService } from './kafka';
import { checkDatabaseHealth } from './config/database';
import { Post } from './models/Post';
import { youtubeScheduler } from './services/youtube-scheduler.service';
import postRoutes from './routes/post.routes';
import ingestionRoutes from './routes/ingestion.routes';
import hardwareRoutes from './routes/hardware.routes';

const app = express();

app.use(
  cors({
    origin: config.frontendUrl,
  })
);
app.use(express.json());

// Simple request logger
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// Health check endpoint
app.get('/api/health', async (req: Request, res: Response) => {
  const isDbConnected = await checkDatabaseHealth();
  const isKafkaConnected = await kafkaService.checkHealth();

  let mlStatus = 'disconnected';
  let mlModel: string | undefined = undefined;
  try {
    const mlRes = await fetch(process.env.ML_SERVICE_URL || 'http://127.0.0.1:8000/health', {
      signal: AbortSignal.timeout(1500),
    });
    if (mlRes.ok) {
      const mlJson: any = await mlRes.json();
      mlStatus = 'connected';
      if (mlJson.model_name) {
        mlModel = `${mlJson.model_name} v${mlJson.model_version || '1.0'}`;
      }
    }
  } catch {}

  let sparkStatus = 'disconnected';
  try {
    const sparkRes = await fetch(process.env.SPARK_UI_URL || 'http://127.0.0.1:8080', {
      signal: AbortSignal.timeout(2000),
    });
    if (sparkRes.ok) {
      sparkStatus = 'connected';
    }
  } catch (err: any) {
    // Spark Web UI offline or unreachable
  }

  let edgeStatus = 'not_configured';
  let edgeLastSeen: string | undefined = undefined;
  try {
    if (isDbConnected) {
      const latestEdge: any = await Post.findOne({ source: 'edge-collector' })
        .sort({ timestamp: -1 })
        .lean()
        .exec();
      if (latestEdge) {
        edgeStatus = 'active';
        edgeLastSeen = latestEdge.timestamp ? new Date(latestEdge.timestamp).toISOString() : undefined;
      }
    }
  } catch {}

  const isHealthy = isDbConnected && isKafkaConnected;

  res.json({
    success: true,
    data: {
      status: isHealthy ? 'ok' : 'degraded',
      service: 'backend',
      database: isDbConnected ? 'connected' : 'disconnected',
      kafka: isKafkaConnected ? 'connected' : 'disconnected',
      mlService: mlStatus,
      ...(mlModel ? { mlModel } : {}),
      spark: sparkStatus,
      edgeCollector: {
        status: edgeStatus,
        lastSeen: edgeLastSeen,
        probe: 'No HTTP endpoint (monitored via Kafka/DB activity)',
      },
      sources: {
        youtube: {
          enabled: config.youtubeEnabled,
          configured: Boolean(config.youtubeApiKey && config.youtubeApiKey.length > 0),
          scheduler: youtubeScheduler.getStatus(),
        },
        reddit: {
          enabled: config.redditEnabled,
          configured: Boolean(
            config.redditClientId &&
            config.redditClientId.length > 0 &&
            config.redditClientSecret &&
            config.redditClientSecret.length > 0 &&
            config.redditUserAgent &&
            config.redditUserAgent.length > 0
          ),
          liveApiEnabled: Boolean(
            config.redditEnabled &&
            config.redditClientId &&
            config.redditClientId.length > 0 &&
            config.redditClientSecret &&
            config.redditClientSecret.length > 0
          ),
          mockAvailable: true,
        },
      },
    },
  });
});

app.use('/api/posts', postRoutes);
app.use('/api/ingestion', ingestionRoutes);
app.use('/api/hardware', hardwareRoutes);

// Unknown routes
app.use(notFoundHandler);

// Global Error Handler
app.use(errorHandler);

export default app;
