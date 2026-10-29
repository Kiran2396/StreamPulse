import { Producer, RecordMetadata, Partitioners } from 'kafkajs';
import { kafka } from './kafka.client';
import { kafkaConfig } from './kafka.config';
import { RawPostMessage, KafkaPublishRecordResult } from './kafka.types';

export class KafkaProducerManager {
  private producer: Producer;
  private connected: boolean = false;
  private connecting: Promise<void> | null = null;
  private lastConnectFailureTime: number = 0;
  private readonly CONNECT_COOLDOWN_MS = 10000;

  constructor() {
    this.producer = kafka.producer({
      allowAutoTopicCreation: false,
      transactionTimeout: 30000,
      createPartitioner: Partitioners.DefaultPartitioner,
    });

    this.producer.on(this.producer.events.DISCONNECT, () => {
      this.connected = false;
    });
  }

  public isConnected(): boolean {
    return this.connected;
  }

  public setConnected(status: boolean): void {
    this.connected = status;
    if (status) {
      this.lastConnectFailureTime = 0;
    }
  }

  public async connect(): Promise<void> {
    if (this.connected) return;

    if (this.connecting) {
      return this.connecting;
    }

    this.connecting = (async () => {
      try {
        console.log(`[kafka-producer] Connecting to broker(s): ${kafkaConfig.brokers.join(', ')}...`);
        await this.producer.connect();
        this.connected = true;
        this.lastConnectFailureTime = 0;
        console.log('[kafka-producer] Successfully connected to Kafka broker.');
      } catch (error) {
        this.connected = false;
        this.lastConnectFailureTime = Date.now();
        console.error('[kafka-producer] Failed to connect to Kafka broker:', error);
        throw error;
      } finally {
        this.connecting = null;
      }
    })();

    return this.connecting;
  }

  public async disconnect(): Promise<void> {
    if (!this.connected) return;

    try {
      console.log('[kafka-producer] Disconnecting from Kafka...');
      await this.producer.disconnect();
      this.connected = false;
      console.log('[kafka-producer] Disconnected successfully.');
    } catch (error) {
      console.error('[kafka-producer] Error disconnecting from Kafka:', error);
    }
  }

  public async publish(
    message: RawPostMessage,
    topic: string = kafkaConfig.topic
  ): Promise<KafkaPublishRecordResult> {
    if (!this.connected) {
      if (Date.now() - this.lastConnectFailureTime < this.CONNECT_COOLDOWN_MS) {
        return {
          externalId: message.externalId,
          success: false,
          topic,
          error: 'Kafka producer connection failed: broker currently unreachable',
        };
      }

      try {
        await this.connect();
      } catch (connError: any) {
        this.lastConnectFailureTime = Date.now();
        return {
          externalId: message.externalId,
          success: false,
          topic,
          error: connError.message || 'Kafka producer connection failed',
        };
      }
    }

    try {
      const serializedValue = JSON.stringify(message);
      const recordMeta: RecordMetadata[] = await this.producer.send({
        topic,
        messages: [
          {
            key: message.externalId,
            value: serializedValue,
          },
        ],
      });

      const meta = recordMeta[0];
      if (!meta) {
        return {
          externalId: message.externalId,
          success: true,
          topic,
        };
      }

      return {
        externalId: message.externalId,
        success: true,
        topic: meta.topicName,
        partition: meta.partition,
        offset: meta.baseOffset,
      };
    } catch (sendError: any) {
      console.error(`[kafka-producer] Failed to publish message (key=${message.externalId}):`, sendError);
      this.connected = false;
      return {
        externalId: message.externalId,
        success: false,
        topic,
        error: sendError.message || 'Failed to send message to Kafka',
      };
    }
  }

  public async publishBatch(
    messages: RawPostMessage[],
    topic: string = kafkaConfig.topic
  ): Promise<KafkaPublishRecordResult[]> {
    if (messages.length === 0) return [];

    if (!this.connected) {
      try {
        await this.connect();
      } catch (connError: any) {
        return messages.map((m) => ({
          externalId: m.externalId,
          success: false,
          topic,
          error: connError.message || 'Kafka producer connection failed',
        }));
      }
    }

    try {
      const kafkaMessages = messages.map((m) => ({
        key: m.externalId,
        value: JSON.stringify(m),
      }));

      const recordMeta = await this.producer.send({
        topic,
        messages: kafkaMessages,
      });

      const meta = recordMeta[0];
      return messages.map((m, idx) => ({
        externalId: m.externalId,
        success: true,
        topic: meta ? meta.topicName : topic,
        partition: meta ? meta.partition : undefined,
        offset: meta?.baseOffset ? (BigInt(meta.baseOffset) + BigInt(idx)).toString() : undefined,
      }));
    } catch (sendError: any) {
      console.error(`[kafka-producer] Batch send failed (${messages.length} messages):`, sendError);
      this.connected = false;
      return messages.map((m) => ({
        externalId: m.externalId,
        success: false,
        topic,
        error: sendError.message || 'Batch send failed',
      }));
    }
  }
}

export const kafkaProducer = new KafkaProducerManager();
