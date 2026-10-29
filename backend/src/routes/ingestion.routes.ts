import { Router, Request, Response } from 'express';
import { runIngestion } from '../controllers/ingestion.controller';
import { youtubeScheduler } from '../services/youtube-scheduler.service';

const router = Router();

router.post('/run', runIngestion);

router.get('/status', (req: Request, res: Response) => {
  res.json({
    success: true,
    data: {
      youtube: youtubeScheduler.getStatus(),
    },
  });
});

export default router;
