import { Client } from 'pg';
import { EVENTS, pubsub } from './pubsub';
import {
  normalizeLedgerAddedEvent,
  type LedgerAddedEventPayload,
} from './utils/ledger-events';

const DEFAULT_RECONNECT_BASE_DELAY_MS = 1_000;
const DEFAULT_RECONNECT_MAX_DELAY_MS = 30_000;
const LEDGER_EVENTS_CHANNEL = 'ledger_events';

export interface LedgerEventListenerClient {
  connect: () => Promise<void>;
  query: (queryText: string) => Promise<unknown>;
  end: () => Promise<void>;
  on: (event: string, listener: (...args: any[]) => void) => unknown;
}

export interface LedgerEventListenerLogger {
  info: (message: string) => void;
  warn: (message: string, error?: unknown) => void;
  error: (message: string, error?: unknown) => void;
}

export interface LedgerEventListenerOptions {
  createClient?: (connectionString: string) => LedgerEventListenerClient;
  publish?: (
    channel: string,
    payload: { ledgerAdded: LedgerAddedEventPayload }
  ) => Promise<void> | void;
  logger?: LedgerEventListenerLogger;
  reconnectBaseDelayMs?: number;
  reconnectMaxDelayMs?: number;
}

export interface LedgerEventListenerHandle {
  /** Gracefully stop listening and close the connection. */
  stop: () => Promise<void>;
}

/**
 * Dedicated (non-pooled) PostgreSQL connection that LISTENs for
 * `ledger_events` notifications emitted by the indexer after each committed
 * ledger write (see indexer/src/loader.ts), and republishes them on the
 * in-process PubSub bus for GraphQL `ledgerAdded` subscriptions.
 *
 * LISTEN/NOTIFY is connection-scoped, so it cannot share the query pool used
 * for request handling. If the connection drops, the listener reconnects with
 * exponential backoff instead of silently going dark.
 */
export function startLedgerEventListener(
  connectionString: string,
  options: LedgerEventListenerOptions = {}
): LedgerEventListenerHandle {
  const createClient =
    options.createClient ??
    ((url: string) =>
      new Client({ connectionString: url }) as unknown as LedgerEventListenerClient);
  const publish =
    options.publish ??
    ((channel: string, payload: { ledgerAdded: LedgerAddedEventPayload }) =>
      pubsub.publish(channel, payload));
  const logger = options.logger ?? {
    info: (message: string) => console.log(`[api] ${message}`),
    warn: (message: string, error?: unknown) => console.warn(`[api] ${message}`, error ?? ''),
    error: (message: string, error?: unknown) => console.error(`[api] ${message}`, error ?? ''),
  };
  const reconnectBaseDelayMs = options.reconnectBaseDelayMs ?? DEFAULT_RECONNECT_BASE_DELAY_MS;
  const reconnectMaxDelayMs = options.reconnectMaxDelayMs ?? DEFAULT_RECONNECT_MAX_DELAY_MS;

  let client: LedgerEventListenerClient | null = null;
  let stopped = false;
  let reconnectAttempt = 0;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  const scheduleReconnect = () => {
    if (stopped || reconnectTimer) return;
    const delay = Math.min(
      reconnectBaseDelayMs * 2 ** reconnectAttempt,
      reconnectMaxDelayMs
    );
    reconnectAttempt += 1;
    logger.warn(`ledger event listener reconnecting in ${delay}ms`);
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      void connect();
    }, delay);
  };

  const connect = async (): Promise<void> => {
    let newClient: LedgerEventListenerClient | null = null;
    try {
      const connectedClient = createClient(connectionString);
      newClient = connectedClient;

      // Postgres emits 'error' on unexpected connection issues; without a
      // handler here, an unhandled EventEmitter error would crash the process.
      connectedClient.on('error', (error: unknown) => {
        logger.error('ledger event listener connection error', error);
      });

      connectedClient.on('end', () => {
        if (client === connectedClient) client = null;
        if (stopped) return;
        logger.warn('ledger event listener connection ended unexpectedly');
        scheduleReconnect();
      });

      connectedClient.on('notification', (message: unknown) => {
        const notification = message as { channel?: string; payload?: string } | undefined;
        if (notification?.channel !== LEDGER_EVENTS_CHANNEL || !notification.payload) return;

        let parsed: unknown;
        try {
          parsed = JSON.parse(notification.payload);
        } catch (error) {
          logger.warn('failed to parse ledger_events payload', error);
          return;
        }

        const event = normalizeLedgerAddedEvent(parsed);
        if (!event) {
          logger.warn('ignored malformed ledger_events payload');
          return;
        }

        Promise.resolve(publish(EVENTS.LEDGER_ADDED, { ledgerAdded: event })).catch((error) =>
          logger.error('failed to publish ledgerAdded event', error)
        );
      });

      await connectedClient.connect();
      await connectedClient.query(`LISTEN ${LEDGER_EVENTS_CHANNEL}`);

      if (stopped) {
        await connectedClient.end().catch(() => undefined);
        return;
      }

      client = connectedClient;
      reconnectAttempt = 0;
      logger.info('listening for ledger_events notifications');
    } catch (error) {
      logger.error('ledger event listener connection failed', error);
      if (newClient) {
        await newClient.end().catch(() => undefined);
      }
      scheduleReconnect();
    }
  };

  void connect();

  return {
    stop: async () => {
      stopped = true;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }

      const activeClient = client;
      client = null;
      if (activeClient) {
        try {
          await activeClient.query(`UNLISTEN ${LEDGER_EVENTS_CHANNEL}`);
        } catch {
          // The connection may already be dead; ignore during shutdown.
        }
        await activeClient.end().catch(() => undefined);
      }
      logger.info('ledger event listener stopped');
    },
  };
}
