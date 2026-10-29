import { kafkaProducer } from './kafka.producer';
import { RawPostMessage, KafkaPublishRecordResult } from './kafka.types';
import { kafkaConfig } from './kafka.config';
import { healthKafka } from './kafka.client';

export class KafkaService {
  async connect(): Promise<void> {
    try {
      await kafkaProducer.connect();
    } catch (error) {
      console.error('[kafka-service] Could not connect producer during initialization:', error);
      // Not re-throwing to avoid crashing the server on startup if Kafka is temporarily unavailable
    }
  }

  async disconnect(): Promise<void> {
    await kafkaProducer.disconnect();
  }

  isConnected(): boolean {
    return kafkaProducer.isConnected();
  }

  /**
   * Performs an active probe to the Kafka broker cluster using admin.describeCluster().
   * Accurately distinguishes an available, responding broker from a disconnected or unreachable broker.
   * Does NOT rely on stale in-memory flags.
   */
  async checkHealth(timeoutMs: number = 2500): Promise<boolean> {
    const admin = healthKafka.admin();
    let timer: NodeJS.Timeout | null = null;

    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('Kafka health check probe timed out')), timeoutMs);
    });

    try {
      await Promise.race([
        (async () => {
          await admin.connect();
          await admin.describeCluster();
          await admin.disconnect();
        })(),
        timeoutPromise,
      ]);
      return true;
    } catch (error) {
      try {
        await admin.disconnect();
      } catch {
        // Disconnect may fail if connection was never established
      }
      kafkaProducer.setConnected(false);
      return false;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async publishRawPost(message: RawPostMessage): Promise<KafkaPublishRecordResult> {
    return await kafkaProducer.publish(message, kafkaConfig.topic);
  }

  async publishRawPosts(messages: RawPostMessage[]): Promise<KafkaPublishRecordResult[]> {
    return await kafkaProducer.publishBatch(messages, kafkaConfig.topic);
  }
}

export const kafkaService = new KafkaService();
