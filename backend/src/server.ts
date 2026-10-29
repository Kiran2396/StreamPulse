import app from './app';
import { config } from './config';
import { connectDB, disconnectDB } from './config/database';
import { kafkaService } from './kafka';
import { youtubeScheduler } from './services/youtube-scheduler.service';

const startServer = async () => {
  try {
    await connectDB();
    await kafkaService.connect();
    
    // Start continuous YouTube polling if configured and enabled
    youtubeScheduler.start();

    const server = app.listen(config.port, () => {
      console.log(`[server]: Backend is running in ${config.env} mode on port ${config.port}`);
    });

    const gracefulShutdown = async (signal: string) => {
      console.log(`[server]: Received ${signal}, shutting down gracefully...`);
      youtubeScheduler.stop();
      server.close(async () => {
        try {
          await kafkaService.disconnect();
          await disconnectDB();
          console.log('[server]: Clean shutdown complete.');
          process.exit(0);
        } catch (err) {
          console.error('[server]: Error during shutdown:', err);
          process.exit(1);
        }
      });
    };

    process.on('SIGINT', () => gracefulShutdown('SIGINT'));
    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));

  } catch (error) {
    console.error(`[server]: Error starting server`, error);
    process.exit(1);
  }
};

startServer();

