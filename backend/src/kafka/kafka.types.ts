export interface RawPostMessage {
  externalId: string;
  source: string;
  title?: string | undefined;
  text?: string | undefined;
  url?: string | undefined;
  author?: string | undefined;
  timestamp: string; // ISO 8601 string representation of date
  ingestionMode?: string | undefined;
  isSimulated?: boolean | undefined;
}

export interface KafkaPublishRecordResult {
  externalId: string;
  success: boolean;
  topic: string;
  partition?: number | undefined;
  offset?: string | undefined;
  error?: string | undefined;
}

export interface KafkaPublishBatchResult {
  publishedCount: number;
  failedCount: number;
  results: KafkaPublishRecordResult[];
}
