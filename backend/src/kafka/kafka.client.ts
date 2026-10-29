import { Kafka, logLevel } from 'kafkajs';
import { kafkaConfig } from './kafka.config';

export const kafka = new Kafka({
  clientId: kafkaConfig.clientId,
  brokers: kafkaConfig.brokers,
  connectionTimeout: kafkaConfig.connectionTimeout,
  requestTimeout: kafkaConfig.requestTimeout,
  retry: kafkaConfig.retry,
  logLevel: logLevel.WARN,
});

/**
 * Dedicated client for active health checks with fast failure (0 retries, 2s timeout).
 * Used by kafka.service.ts checkHealth() to probe the broker without blocking.
 */
export const healthKafka = new Kafka({
  clientId: `${kafkaConfig.clientId}-health`,
  brokers: kafkaConfig.brokers,
  connectionTimeout: 2000,
  requestTimeout: 2000,
  retry: { retries: 0 },
  logLevel: logLevel.NOTHING,
});
