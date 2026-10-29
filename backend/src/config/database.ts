import mongoose from 'mongoose';
import { config } from './index';

export interface DatabaseRetryOptions {
  maxRetries?: number | undefined;
  initialDelayMs?: number | undefined;
  maxDelayMs?: number | undefined;
}

const DEFAULT_RETRIES = 5;
const DEFAULT_INITIAL_DELAY_MS = 1000;
const DEFAULT_MAX_DELAY_MS = 5000;

let listenersAttached = false;
let isConnecting = false;
let reconnectTimer: NodeJS.Timeout | null = null;

/**
 * Sanitizes MongoDB URI for logging by redacting password/credentials.
 */
export const sanitizeMongoUri = (uri: string): string => {
  try {
    return uri.replace(/(mongodb(?:\+srv)?:\/\/[^:]+:)[^@]+(@.+)/i, '$1***$2');
  } catch {
    return '[sanitized-uri]';
  }
};

/**
 * Registers Mongoose connection event listeners once.
 */
const initConnectionListeners = (): void => {
  if (listenersAttached) return;

  const conn = mongoose.connection;

  conn.on('connected', () => {
    console.log(`[database]: MongoDB connected successfully (host: ${conn.host}, database: ${conn.name})`);
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  });

  conn.on('disconnected', () => {
    console.warn('[database]: MongoDB connection lost (disconnected).');
    scheduleReconnect();
  });

  conn.on('reconnected', () => {
    console.log(`[database]: MongoDB reconnected successfully (host: ${conn.host}).`);
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  });

  conn.on('error', (err) => {
    console.error('[database]: MongoDB connection error:', err?.message || err);
  });

  conn.on('close', () => {
    console.log('[database]: MongoDB connection closed.');
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  });

  listenersAttached = true;
};

/**
 * Schedules a single background reconnect attempt if disconnected and not already connecting.
 */
const scheduleReconnect = (delayMs: number = 5000): void => {
  if (reconnectTimer || isConnecting) return;
  if (mongoose.connection.readyState === 1 || mongoose.connection.readyState === 2) return;

  reconnectTimer = setTimeout(async () => {
    reconnectTimer = null;
    if (mongoose.connection.readyState === 1 || mongoose.connection.readyState === 2) return;

    console.log('[database]: Attempting background reconnection to MongoDB...');
    try {
      isConnecting = true;
      await mongoose.connect(config.mongoUri, {
        serverSelectionTimeoutMS: 5000,
      });
    } catch (err: any) {
      console.warn(`[database]: Background reconnection attempt failed: ${err.message}. Will retry on next cycle.`);
      scheduleReconnect(delayMs);
    } finally {
      isConnecting = false;
    }
  }, delayMs);
};

/**
 * Connects to MongoDB with bounded exponential backoff during server startup.
 */
export const connectDB = async (options?: DatabaseRetryOptions): Promise<boolean> => {
  initConnectionListeners();

  if (mongoose.connection.readyState === 1) {
    return true;
  }

  if (isConnecting) {
    return false;
  }

  const maxRetries: number = typeof options?.maxRetries === 'number' ? options.maxRetries : DEFAULT_RETRIES;
  const initialDelayMs: number = typeof options?.initialDelayMs === 'number' ? options.initialDelayMs : DEFAULT_INITIAL_DELAY_MS;
  const maxDelayMs: number = typeof options?.maxDelayMs === 'number' ? options.maxDelayMs : DEFAULT_MAX_DELAY_MS;
  isConnecting = true;

  const sanitized = sanitizeMongoUri(config.mongoUri);
  console.log(`[database]: Connecting to MongoDB at ${sanitized}...`);

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      await mongoose.connect(config.mongoUri, {
        serverSelectionTimeoutMS: 5000,
      });
      isConnecting = false;
      return true;
    } catch (error: any) {
      const delay = Math.min(initialDelayMs * Math.pow(2, attempt - 1), maxDelayMs);
      console.warn(
        `[database]: Connection attempt ${attempt}/${maxRetries} failed: ${error.message}`
      );

      if (attempt < maxRetries) {
        console.log(`[database]: Retrying connection in ${delay}ms...`);
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }

  isConnecting = false;
  console.error(
    `[database]: All ${maxRetries} initial connection attempts failed. Server starting in degraded mode; background auto-reconnect active.`
  );
  scheduleReconnect(5000);
  return false;
};

/**
 * Actively checks database responsiveness using admin().ping().
 */
export const checkDatabaseHealth = async (timeoutMs: number = 2000): Promise<boolean> => {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    return false;
  }
  let timer: NodeJS.Timeout | null = null;
  try {
    const pingPromise = mongoose.connection.db.admin().ping();
    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('DB ping timeout')), timeoutMs);
    });

    await Promise.race([pingPromise, timeoutPromise]);
    return true;
  } catch {
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
};

/**
 * Disconnects from MongoDB cleanly and clears any pending timers.
 */
export const disconnectDB = async (): Promise<void> => {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
  }
};

