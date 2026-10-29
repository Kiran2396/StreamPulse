import { Router } from 'express';
import { createPost, getPosts, getPostStats } from '../controllers/post.controller';

const router = Router();

router.get('/stats', getPostStats);
router.route('/').post(createPost).get(getPosts);

export default router;
