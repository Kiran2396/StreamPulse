import { config } from '../config';
import type {
  ApiResponse,
  HealthResponse,
  PostItem,
  PaginationInfo,
  GetPostsParams,
  IngestionResult,
  AnalyticsStats,
} from '../types/api';

export const apiService = {
  /**
   * Probes active system health across Backend, MongoDB, Kafka, ML service, Spark, and Edge.
   */
  async getHealth(): Promise<ApiResponse<HealthResponse>> {
    try {
      const response = await fetch(`${config.apiBaseUrl}/health`, {
        headers: { 'Accept': 'application/json' },
      });
      if (!response.ok) {
        throw new Error(`Health check returned HTTP ${response.status}`);
      }
      return await response.json();
    } catch (error) {
      console.error('API Service Error (getHealth):', error);
      throw error;
    }
  },

  /**
   * Fetches paginated, filtered, and searchable posts from the backend.
   */
  async getPosts(params: GetPostsParams = {}): Promise<{ data: PostItem[]; pagination: PaginationInfo }> {
    try {
      const query = new URLSearchParams();
      if (params.page !== undefined) query.set('page', params.page.toString());
      if (params.limit !== undefined) query.set('limit', params.limit.toString());
      if (params.source) query.set('source', params.source);
      if (params.sentiment) query.set('sentiment', params.sentiment);
      if (params.search) query.set('search', params.search);

      const qs = query.toString();
      const url = `${config.apiBaseUrl}/posts${qs ? `?${qs}` : ''}`;

      const response = await fetch(url, {
        headers: { 'Accept': 'application/json' },
      });

      if (!response.ok) {
        const errorJson = await response.json().catch(() => ({}));
        throw new Error(errorJson.message || `Failed to fetch posts (HTTP ${response.status})`);
      }

      const json = await response.json();
      return {
        data: json.data || [],
        pagination: json.pagination || { total: 0, page: 1, limit: 20, totalPages: 0 },
      };
    } catch (error) {
      console.error('API Service Error (getPosts):', error);
      throw error;
    }
  },

  /**
   * Fetches database-wide aggregated metrics, sentiments, topics, and top keywords.
   */
  async getStats(): Promise<ApiResponse<AnalyticsStats>> {
    try {
      const response = await fetch(`${config.apiBaseUrl}/posts/stats`, {
        headers: { 'Accept': 'application/json' },
      });
      if (!response.ok) {
        throw new Error(`Failed to fetch stats (HTTP ${response.status})`);
      }
      return await response.json();
    } catch (error) {
      console.error('API Service Error (getStats):', error);
      throw error;
    }
  },

  /**
   * Triggers an ingestion cycle for the specified source with configurable limit.
   */
  async runIngestion(
    limit: number = 10,
    source: string = 'hacker-news',
    mode?: string
  ): Promise<ApiResponse<IngestionResult>> {
    try {
      const query = new URLSearchParams({ limit: limit.toString(), source });
      if (mode) query.set('mode', mode);
      const response = await fetch(`${config.apiBaseUrl}/ingestion/run?${query.toString()}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify({ limit, source, mode }),
      });

      const json = await response.json();
      if (!response.ok && response.status !== 207) {
        throw new Error(json.message || `Ingestion failed with HTTP ${response.status}`);
      }

      return json;
    } catch (error) {
      console.error('API Service Error (runIngestion):', error);
      throw error;
    }
  },
};
