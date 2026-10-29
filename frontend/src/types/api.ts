export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  message?: string;
  warning?: string;
  pagination?: PaginationInfo;
}

export interface ApiError {
  success: boolean;
  message: string;
}

export interface HealthResponse {
  status: string;
  service: string;
  database: 'connected' | 'disconnected';
  kafka: 'connected' | 'disconnected';
  mlService?: 'connected' | 'disconnected';
  mlModel?: string;
  spark?: 'connected' | 'disconnected';
  edgeCollector?: {
    status: string;
    lastSeen?: string;
    probe?: string;
  };
  sources?: {
    youtube?: {
      enabled: boolean;
      configured: boolean;
      scheduler?: {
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
      };
    };
    reddit?: {
      enabled: boolean;
      configured: boolean;
      liveApiEnabled?: boolean;
      mockAvailable?: boolean;
    };
  };
}

export interface PostItem {
  id: string;
  source: string;
  author?: string;
  text?: string;
  title?: string;
  timestamp: string;
  externalId?: string;
  cleanedText?: string;
  sentiment?: 'positive' | 'neutral' | 'negative';
  confidence?: number;
  sentimentScore?: number;
  keywords?: string[];
  topic?: string;
  modelName?: string;
  modelVersion?: string;
  createdAt?: string;
}

export interface PaginationInfo {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface GetPostsParams {
  page?: number;
  limit?: number;
  source?: string;
  sentiment?: string;
  search?: string;
}

export interface IngestionResult {
  fetched: number;
  inserted: number;
  duplicates: number;
  failed: number;
  kafkaPublished: number;
  kafkaFailed: number;
}

export interface AnalyticsStats {
  total: number;
  sentiment: {
    positive: number;
    neutral: number;
    negative: number;
    unclassified: number;
  };
  sources: Array<{ source: string; count: number }>;
  topics: Array<{ topic: string; count: number }>;
  topKeywords: Array<{ keyword: string; count: number }>;
}
