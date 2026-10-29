export interface ExternalRecord {
  externalId: string;
  source: string;
  author?: string;
  title?: string;
  text?: string;
  url?: string;
  timestamp: Date;
  publishedAt?: Date;
  ingestedAt?: Date;
  contentType?: 'video' | 'comment' | 'post' | 'story' | string;
  metadata?: Record<string, any>;
  ingestionMode?: 'official_api' | 'mock' | 'imported_data' | string;
  isSimulated?: boolean;
}

export interface DataSourceAdapter {
  fetchRecords(limit?: number): Promise<ExternalRecord[]>;
}

export interface IngestionResult {
  fetched: number;
  inserted: number;
  duplicates: number;
  failed: number;
  kafkaPublished: number;
  kafkaFailed: number;
}
