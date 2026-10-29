import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { postService } from '../services/post.service';

export const createPost = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { source, author, text, timestamp, externalId } = req.body;
    
    if (!text || typeof text !== 'string' || text.trim() === '') {
      res.status(400).json({
        success: false,
        message: 'Validation Error: "text" is required and cannot be empty.',
      });
      return;
    }
    
    if (!source || typeof source !== 'string' || source.trim() === '') {
      res.status(400).json({
        success: false,
        message: 'Validation Error: "source" is required.',
      });
      return;
    }

    if (!timestamp || isNaN(Date.parse(timestamp))) {
      res.status(400).json({
        success: false,
        message: 'Validation Error: "timestamp" must be a valid ISO Date string.',
      });
      return;
    }

    const post = await postService.createPost({
      source: source.trim(),
      author: typeof author === 'string' ? author.trim() : author,
      text: text.trim(),
      timestamp: new Date(timestamp),
      externalId: typeof externalId === 'string' ? externalId.trim() : externalId,
    });

    res.status(201).json({
      success: true,
      data: {
        id: post._id,
        source: post.source,
        author: post.author,
        text: post.text,
        timestamp: post.timestamp,
        ...(post.externalId ? { externalId: post.externalId } : {}),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getPosts = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      res.status(503).json({
        success: false,
        message: 'Database is currently unavailable. Please try again later.',
      });
      return;
    }

    const { page, limit, source, sentiment, search, q } = req.query;

    let parsedPage = 1;
    if (page !== undefined) {
      parsedPage = parseInt(page as string, 10);
      if (isNaN(parsedPage) || parsedPage < 1) {
        res.status(400).json({
          success: false,
          message: 'Invalid query parameter: "page" must be a positive integer greater than or equal to 1.',
        });
        return;
      }
    }

    let parsedLimit = 20;
    if (limit !== undefined) {
      parsedLimit = parseInt(limit as string, 10);
      if (isNaN(parsedLimit) || parsedLimit < 1 || parsedLimit > 100) {
        res.status(400).json({
          success: false,
          message: 'Invalid query parameter: "limit" must be an integer between 1 and 100.',
        });
        return;
      }
    }

    const searchQuery = (search as string) || (q as string) || undefined;
    if (searchQuery && searchQuery.length > 200) {
      res.status(400).json({
        success: false,
        message: 'Invalid query parameter: "search" must not exceed 200 characters.',
      });
      return;
    }

    if (source && (typeof source !== 'string' || source.trim().length > 100)) {
      res.status(400).json({
        success: false,
        message: 'Invalid query parameter: "source" must not exceed 100 characters.',
      });
      return;
    }

    if (sentiment && (typeof sentiment !== 'string' || sentiment.trim().length > 50)) {
      res.status(400).json({
        success: false,
        message: 'Invalid query parameter: "sentiment" must not exceed 50 characters.',
      });
      return;
    }

    const result = await postService.getPosts({
      page: parsedPage,
      limit: parsedLimit,
      source: source ? (source as string).trim() : undefined,
      sentiment: sentiment ? (sentiment as string).trim() : undefined,
      search: searchQuery ? searchQuery.trim() : undefined,
    });

    const data = result.posts.map((post: any) => {
      const item: Record<string, any> = {
        id: post._id ? post._id.toString() : post.id,
        source: post.source,
        author: post.author,
        text: post.text,
        timestamp: post.timestamp,
      };

      if (post.externalId) item.externalId = post.externalId;
      if (post.title) item.title = post.title;
      if (post.url) item.url = post.url;
      if (post.contentType) item.contentType = post.contentType;
      if (post.publishedAt) item.publishedAt = post.publishedAt;
      if (post.ingestedAt) item.ingestedAt = post.ingestedAt;
      if (post.metadata && Object.keys(post.metadata).length > 0) item.metadata = post.metadata;
      if (post.cleanedText) item.cleanedText = post.cleanedText;
      if (post.sentiment) item.sentiment = post.sentiment;
      if (post.confidence !== undefined && post.confidence !== null) item.confidence = post.confidence;
      if (post.sentimentScore !== undefined && post.sentimentScore !== null) item.sentimentScore = post.sentimentScore;
      if (Array.isArray(post.keywords) && post.keywords.length > 0) item.keywords = post.keywords;
      if (post.topic) item.topic = post.topic;
      if (post.modelName) item.modelName = post.modelName;
      if (post.modelVersion) item.modelVersion = post.modelVersion;
      if (post.createdAt) item.createdAt = post.createdAt;
      if (post.ingestionMode) item.ingestionMode = post.ingestionMode;
      if (post.isSimulated !== undefined) item.isSimulated = post.isSimulated;

      return item;
    });

    res.json({
      success: true,
      data,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

export const getPostStats = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      res.status(503).json({
        success: false,
        message: 'Database is currently unavailable.',
      });
      return;
    }
    const stats = await postService.getStats();
    res.json({
      success: true,
      data: stats,
    });
  } catch (error) {
    next(error);
  }
};

