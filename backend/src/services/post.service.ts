import { Post, IPost } from '../models/Post';

export interface GetPostsOptions {
  page?: number | undefined;
  limit?: number | undefined;
  source?: string | undefined;
  sentiment?: string | undefined;
  search?: string | undefined;
}

export interface PaginatedPostsResult {
  posts: Array<Record<string, any>>;
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

const escapeRegex = (str: string): string => {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

export const postService = {
  async createPost(data: Partial<IPost>): Promise<IPost> {
    const post = new Post(data);
    return await post.save();
  },

  async getPosts(options: GetPostsOptions = {}): Promise<PaginatedPostsResult> {
    const page = Math.max(1, Math.floor(options.page || 1));
    const limit = Math.min(100, Math.max(1, Math.floor(options.limit || 20)));
    const skip = (page - 1) * limit;

    const filter: Record<string, any> = {};

    if (options.source && options.source.trim()) {
      filter.source = new RegExp(`^${escapeRegex(options.source.trim())}$`, 'i');
    }

    if (options.sentiment && options.sentiment.trim()) {
      filter.sentiment = new RegExp(`^${escapeRegex(options.sentiment.trim())}$`, 'i');
    }

    if (options.search && options.search.trim()) {
      const searchRegex = new RegExp(escapeRegex(options.search.trim()), 'i');
      filter.$or = [
        { text: searchRegex },
        { author: searchRegex },
        { externalId: searchRegex },
      ];
    }

    const [rawPosts, total] = await Promise.all([
      Post.find(filter)
        .sort({ timestamp: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean()
        .exec(),
      Post.countDocuments(filter).exec(),
    ]);

    const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

    return {
      posts: rawPosts,
      pagination: {
        total,
        page,
        limit,
        totalPages,
      },
    };
  },

  async getStats(): Promise<Record<string, any>> {
    const [
      total,
      positive,
      neutral,
      negative,
      sources,
      topics,
      recentPosts,
    ] = await Promise.all([
      Post.countDocuments().exec(),
      Post.countDocuments({ sentiment: 'positive' }).exec(),
      Post.countDocuments({ sentiment: 'neutral' }).exec(),
      Post.countDocuments({ sentiment: 'negative' }).exec(),
      Post.aggregate([
        { $group: { _id: '$source', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]).exec(),
      Post.aggregate([
        { $match: { topic: { $exists: true, $ne: null } } },
        { $group: { _id: '$topic', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]).exec(),
      Post.find()
        .sort({ timestamp: -1 })
        .limit(100)
        .select('keywords timestamp')
        .lean()
        .exec(),
    ]);

    const unclassified = Math.max(0, total - (positive + neutral + negative));

    // Aggregate keywords
    const keywordCounts: Record<string, number> = {};
    for (const post of recentPosts) {
      if (Array.isArray(post.keywords)) {
        for (const kw of post.keywords) {
          if (kw && typeof kw === 'string') {
            const clean = kw.toLowerCase().trim();
            if (clean.length > 2) {
              keywordCounts[clean] = (keywordCounts[clean] || 0) + 1;
            }
          }
        }
      }
    }

    const topKeywords = Object.entries(keywordCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 20)
      .map(([keyword, count]) => ({ keyword, count }));

    return {
      total,
      sentiment: {
        positive,
        neutral,
        negative,
        unclassified,
      },
      sources: sources.map((s: any) => ({ source: s._id || 'unknown', count: s.count })),
      topics: topics.map((t: any) => ({ topic: t._id, count: t.count })),
      topKeywords,
    };
  },
};

