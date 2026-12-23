/**
 * Backend integration tests for pubsub event delivery (#328)
 *
 * Covers the live-update path from indexer database writes -> RealtimePublisher
 * polling -> PubSub bus -> GraphQL Subscription resolvers, plus rate-limit guards.
 */

import { db } from '../database/connection';
import {
  pubsub,
  EVENTS,
  SUBSCRIPTION_RATE_LIMIT,
  checkSubscriptionRateLimit,
  checkEventRateLimit,
} from '../pubsub';
import { RealtimePublisher } from '../services/realtime-publisher';
import { resolvers } from '../resolvers';

jest.mock('../database/connection', () => ({
  db: {
    query: jest.fn(),
    queryOne: jest.fn(),
    cacheGet: jest.fn(),
    cacheSet: jest.fn(),
  },
}));

const mockDb = db as jest.Mocked<typeof db>;

function nextEvent<T>(iterator: AsyncIterator<T>, timeoutMs = 1500): Promise<IteratorResult<T>> {
  return Promise.race([
    iterator.next(),
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(`Timed out waiting for pubsub event after ${timeoutMs}ms`)), timeoutMs)
    ),
  ]);
}

describe('PubSub Event Delivery Integration (#328)', () => {
  let publisher: RealtimePublisher;

  beforeEach(() => {
    jest.clearAllMocks();
    publisher = new RealtimePublisher(20);
  });

  afterEach(() => {
    publisher.stop();
  });

  it('delivers newly indexed ledgers from RealtimePublisher to ledgerAdded subscribers', async () => {
    let ledgerPolls = 0;

    mockDb.queryOne.mockImplementation(async (sql: string) => {
      if (sql.includes('FROM ledgers')) return { sequence: 100 };
      if (sql.includes('FROM transactions')) return { id: 'tx-100' };
      return null;
    });

    mockDb.query.mockImplementation(async (sql: string) => {
      if (sql.includes('FROM ledgers')) {
        ledgerPolls += 1;
        if (ledgerPolls === 1) {
          return [
            {
              id: 'ledger-101',
              sequence: 101,
              successful_transaction_count: 12,
              failed_transaction_count: 1,
              operation_count: 25,
              tx_set_operation_count: 26,
              closed_at: '2026-12-17T00:00:00.000Z',
              total_coins: '100000000000',
              fee_pool: '123456',
              base_fee_in_stroops: 100,
              base_reserve_in_stroops: 5000000,
              max_tx_set_size: 500,
              protocol_version: 21,
              header_xdr: 'AAAA',
              created_at: '2026-12-17T00:00:00.000Z',
              updated_at: '2026-12-17T00:00:00.000Z',
            },
          ];
        }
        return [];
      }
      return [];
    });

    const iterator = resolvers.Subscription.ledgerAdded.subscribe() as AsyncIterator<{
      ledgerAdded: Record<string, unknown>;
    }>;

    try {
      await publisher.start();
      const result = await nextEvent(iterator);

      expect(result.done).toBe(false);
      const resolved = resolvers.Subscription.ledgerAdded.resolve(result.value);
      expect(resolved).toMatchObject({
        id: 'ledger-101',
        sequence: 101,
        transactionCount: 13,
        closeTime: '2026-12-17T00:00:00.000Z',
        successfulTransactionCount: 12,
        failedTransactionCount: 1,
        operationCount: 25,
        closedAt: '2026-12-17T00:00:00.000Z',
      });
    } finally {
      await iterator.return?.();
    }
  });

  it('normalizes ledgerAdded payloads from raw rows and projected events', () => {
    const fromRawRow = resolvers.Subscription.ledgerAdded.resolve({
      ledgerAdded: {
        sequence: 42,
        successful_transaction_count: 7,
        failed_transaction_count: 3,
        closed_at: '2026-12-17T00:05:00.000Z',
      },
    });
    expect(fromRawRow).toMatchObject({
      sequence: 42,
      transactionCount: 10,
      closeTime: '2026-12-17T00:05:00.000Z',
    });

    const fromEvent = resolvers.Subscription.ledgerAdded.resolve({
      ledgerAdded: {
        sequence: 43,
        transactionCount: 4,
        closeTime: '2026-12-17T00:05:05.000Z',
      },
    });
    expect(fromEvent).toEqual({
      sequence: 43,
      transactionCount: 4,
      closeTime: '2026-12-17T00:05:05.000Z',
    });
  });

  it('delivers newly indexed transactions to global and per-account subscribers without leaking to other accounts', async () => {
    let txPolls = 0;
    const targetAccount = 'GABC1234567890TARGET';
    const otherAccount = 'GXYZ9876543210OTHER';

    mockDb.queryOne.mockImplementation(async (sql: string) => {
      if (sql.includes('FROM ledgers')) return { sequence: 200 };
      if (sql.includes('FROM transactions')) return { id: 'tx-200' };
      return null;
    });

    mockDb.query.mockImplementation(async (sql: string) => {
      if (sql.includes('FROM transactions')) {
        txPolls += 1;
        if (txPolls === 1) {
          return [
            {
              id: 'tx-201',
              paging_token: '201-1',
              successful: true,
              hash: 'hash-201',
              ledger_sequence: 201,
              created_at: '2026-12-17T00:01:00.000Z',
              source_account: targetAccount,
              source_account_sequence: '42',
              fee_account: null,
              fee_charged: 100,
              max_fee: 200,
              operation_count: 2,
              envelope_xdr: 'ENV',
              result_xdr: 'RES',
              result_meta_xdr: 'META',
              fee_meta_xdr: 'FEEMETA',
              memo_type: 'text',
              memo: 'hello',
              signatures: JSON.stringify(['sig-1']),
            },
          ];
        }
        return [];
      }
      return [];
    });

    const globalIterator = resolvers.Subscription.transactionAdded.subscribe() as AsyncIterator<any>;
    const accountIterator = resolvers.Subscription.transactionsForAccount.subscribe(null, {
      accountId: targetAccount,
    }) as AsyncIterator<any>;
    const otherAccountIterator = resolvers.Subscription.transactionsForAccount.subscribe(null, {
      accountId: otherAccount,
    }) as AsyncIterator<any>;

    try {
      await publisher.start();

      const [globalEvent, accountEvent] = await Promise.all([
        nextEvent(globalIterator),
        nextEvent(accountIterator),
      ]);

      const globalTx = resolvers.Subscription.transactionAdded.resolve(globalEvent.value);
      const accountTx = resolvers.Subscription.transactionsForAccount.resolve(accountEvent.value);

      expect(globalTx).toMatchObject({
        id: 'tx-201',
        hash: 'hash-201',
        ledger: 201,
        sourceAccount: targetAccount,
        signatures: ['sig-1'],
      });
      expect(accountTx).toEqual(globalTx);

      // Other account channel should not receive events for targetAccount
      const otherReceived = await Promise.race([
        otherAccountIterator.next().then(() => true),
        new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 80)),
      ]);
      expect(otherReceived).toBe(false);
    } finally {
      await Promise.all([
        globalIterator.return?.(),
        accountIterator.return?.(),
        otherAccountIterator.return?.(),
      ]);
    }
  });

  it('recovers gracefully after transient database failures and resumes publishing', async () => {
    let attempts = 0;

    mockDb.queryOne.mockRejectedValueOnce(new Error('DB starting up'));
    mockDb.query.mockImplementation(async (sql: string) => {
      if (sql.includes('FROM ledgers')) {
        attempts += 1;
        if (attempts === 1) {
          throw new Error('Transient connection reset');
        }
        if (attempts === 2) {
          return [
            {
              id: 'ledger-301',
              sequence: 301,
              successful_transaction_count: 5,
              failed_transaction_count: 0,
              operation_count: 10,
              tx_set_operation_count: 10,
              closed_at: '2026-12-17T00:02:00.000Z',
              total_coins: '100000000000',
              fee_pool: '1000',
              base_fee_in_stroops: 100,
              base_reserve_in_stroops: 5000000,
              max_tx_set_size: 500,
              protocol_version: 21,
              header_xdr: 'BBBB',
              created_at: '2026-12-17T00:02:00.000Z',
              updated_at: '2026-12-17T00:02:00.000Z',
            },
          ];
        }
      }
      return [];
    });

    const iterator = resolvers.Subscription.ledgerAdded.subscribe() as AsyncIterator<any>;

    try {
      await publisher.start();
      const result = await nextEvent(iterator);
      const ledger = resolvers.Subscription.ledgerAdded.resolve(result.value);
      expect(ledger.sequence).toBe(301);
    } finally {
      await iterator.return?.();
    }
  });

  it('routes operation and network metrics events to their respective subscription channels', async () => {
    const opIterator = resolvers.Subscription.operationAdded.subscribe() as AsyncIterator<any>;
    const opByAccountIterator = resolvers.Subscription.operationsForAccount.subscribe(null, {
      accountId: 'GACCOUNT1',
    }) as AsyncIterator<any>;
    const opByTypeIterator = resolvers.Subscription.operationsForType.subscribe(null, {
      type: 'payment',
    }) as AsyncIterator<any>;
    const metricsIterator = resolvers.Subscription.networkMetricsUpdated.subscribe() as AsyncIterator<any>;

    try {
      const sampleOp = { id: 'op-1', type: 'payment', sourceAccount: 'GACCOUNT1' };
      const sampleMetrics = { transactionCount: 420, successRate: 99.1 };

      await pubsub.publish(EVENTS.OPERATION_ADDED, { operationAdded: sampleOp });
      await pubsub.publish(`${EVENTS.OPERATION_ADDED}.account.GACCOUNT1`, { operationAdded: sampleOp });
      await pubsub.publish(`${EVENTS.OPERATION_ADDED}.type.payment`, { operationAdded: sampleOp });
      await pubsub.publish(EVENTS.NETWORK_METRICS_UPDATED, { networkMetricsUpdated: sampleMetrics });

      const [opEvt, opAccEvt, opTypeEvt, metricsEvt] = await Promise.all([
        nextEvent(opIterator),
        nextEvent(opByAccountIterator),
        nextEvent(opByTypeIterator),
        nextEvent(metricsIterator),
      ]);

      expect(resolvers.Subscription.operationAdded.resolve(opEvt.value)).toEqual(sampleOp);
      expect(resolvers.Subscription.operationsForAccount.resolve(opAccEvt.value)).toEqual(sampleOp);
      expect(resolvers.Subscription.operationsForType.resolve(opTypeEvt.value)).toEqual(sampleOp);
      expect(resolvers.Subscription.networkMetricsUpdated.resolve(metricsEvt.value)).toEqual(sampleMetrics);
    } finally {
      await Promise.all([
        opIterator.return?.(),
        opByAccountIterator.return?.(),
        opByTypeIterator.return?.(),
        metricsIterator.return?.(),
      ]);
    }
  });

  it('enforces per-IP subscription and event rate limits', () => {
    const subIp = `10.0.0.${Math.floor(Math.random() * 200) + 1}`;
    for (let i = 0; i < SUBSCRIPTION_RATE_LIMIT.MAX_SUBSCRIPTIONS_PER_IP; i++) {
      expect(checkSubscriptionRateLimit(subIp)).toBe(true);
    }
    expect(checkSubscriptionRateLimit(subIp)).toBe(false);

    const eventIp = `10.0.1.${Math.floor(Math.random() * 200) + 1}`;
    for (let i = 0; i < SUBSCRIPTION_RATE_LIMIT.MAX_EVENTS_PER_SECOND; i++) {
      expect(checkEventRateLimit(eventIp)).toBe(true);
    }
    expect(checkEventRateLimit(eventIp)).toBe(false);
  });
});
