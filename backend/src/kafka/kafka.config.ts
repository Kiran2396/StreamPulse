import { config } from '../config';

export const kafkaConfig = {
  clientId: config.kafkaClientId,
  brokers: config.kafkaBroker.split(',').map((b) => b.trim()),
  topic: config.kafkaTopic,
  connectionTimeout: 5000,
  requestTimeout: 10000,
  retry: {
    initialRetryTime: 300,
    retries: 3,
  },
};
