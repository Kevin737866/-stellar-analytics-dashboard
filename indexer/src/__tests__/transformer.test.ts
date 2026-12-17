/**
 * Issue #324 – Indexer transformer edge case tests.
 *
 * The transformer is the boundary between untrusted Horizon payloads and the
 * database, so these tests pin down how it behaves for empty, duplicated and
 * malformed input.
 */

import {
  dedupeByKey,
  normalizeLedger,
  normalizeOperations,
  normalizePayments,
  normalizeTransactions,
} from '../transformer.js';
import type { IngestedData } from '../ingester.js';

function makeLedger(overrides: Record<string, unknown> = {}) {
  return {
    id: 'ledger-id',
    paging_token: '1000',
    hash: 'ledger-hash',
    prev_hash: 'prev-hash',
    sequence: 1000,
    successful_transaction_count: 3,
    failed_transaction_count: 1,
    operation_count: 5,
    tx_set_operation_count: 5,
    closed_at: '2026-01-01T00:00:00Z',
    total_coins: '1000.0000000',
    fee_pool: '1.0000000',
    base_fee_in_stroops: 100,
    base_reserve_in_stroops: 5000000,
    max_tx_set_size: 100,
    protocol_version: 20,
    header_xdr: 'xdr',
    ...overrides,
  } as any;
}

function makeTransaction(overrides: Record<string, unknown> = {}) {
  return {
    id: 'tx-1',
    hash: 'hash-1',
    ledger: 1000,
    source_account: 'GSOURCE',
    fee_charged: '100',
    successful: true,
    ...overrides,
  } as any;
}

function makeOperation(overrides: Record<string, unknown> = {}) {
  return {
    id: 'op-1',
    transaction_hash: 'hash-1',
    type: 'payment',
    source_account: 'GSOURCE',
    created_at: '2026-01-01T00:00:00Z',
    ...overrides,
  } as any;
}

function makeIngestedData(overrides: Partial<IngestedData> = {}): IngestedData {
  return {
    ledger: makeLedger(),
    transactions: [],
    operations: [],
    ...overrides,
  } as IngestedData;
}

describe('normalizeLedger', () => {
  it('maps a Horizon ledger to the ledger row shape', () => {
    expect(normalizeLedger(makeIngestedData())).toEqual({
      sequence: 1000,
      hash: 'ledger-hash',
      close_time: '2026-01-01T00:00:00Z',
      tx_count: 3,
    });
  });

  it('defaults tx_count to 0 when the count is missing', () => {
    const data = makeIngestedData({
      ledger: makeLedger({ successful_transaction_count: undefined }),
    });

    expect(normalizeLedger(data).tx_count).toBe(0);
  });

  it('rejects a ledger with no payload', () => {
    const data = makeIngestedData({ ledger: undefined as any });

    expect(() => normalizeLedger(data)).toThrow('Malformed ledger row: no ledger payload');
  });

  it.each(['sequence', 'hash', 'closed_at'])('rejects a ledger missing %s', (field) => {
    const data = makeIngestedData({ ledger: makeLedger({ [field]: null }) });

    expect(() => normalizeLedger(data)).toThrow(
      `Malformed ledger row: missing required field "${field}"`
    );
  });
});

describe('normalizeTransactions', () => {
  it('maps transactions to the transaction row shape', () => {
    expect(
      normalizeTransactions(
        makeIngestedData({
          transactions: [makeTransaction()],
        })
      )
    ).toEqual([
      {
        hash: 'hash-1',
        ledger_seq: 1000,
        source_account: 'GSOURCE',
        fee_charged: '100',
      },
    ]);
  });

  it('returns an empty array when there are no transactions', () => {
    expect(normalizeTransactions(makeIngestedData())).toEqual([]);
  });

  it('tolerates a missing transactions array', () => {
    const data = makeIngestedData();
    delete (data as any).transactions;

    expect(normalizeTransactions(data)).toEqual([]);
  });

  it('keeps only the first copy of a replayed transaction', () => {
    const transactions = normalizeTransactions(
      makeIngestedData({
        transactions: [
          makeTransaction({ fee_charged: '100' }),
          makeTransaction({ fee_charged: '999' }),
        ],
      })
    );

    expect(transactions).toHaveLength(1);
    expect(transactions[0].fee_charged).toBe('100');
  });

  it('keeps transactions that have distinct hashes', () => {
    const transactions = normalizeTransactions(
      makeIngestedData({
        transactions: [makeTransaction({ hash: 'hash-1' }), makeTransaction({ hash: 'hash-2' })],
      })
    );

    expect(transactions.map((tx) => tx.hash)).toEqual(['hash-1', 'hash-2']);
  });
});

describe('normalizeOperations', () => {
  it('maps operations to the operation row shape', () => {
    expect(
      normalizeOperations(
        makeIngestedData({
          operations: [makeOperation()],
        })
      )
    ).toEqual([
      {
        id: 'op-1',
        tx_hash: 'hash-1',
        type: 'payment',
        source_account: 'GSOURCE',
        created_at: '2026-01-01T00:00:00Z',
      },
    ]);
  });

  it('returns an empty array when there are no operations', () => {
    expect(normalizeOperations(makeIngestedData())).toEqual([]);
  });

  it('tolerates a missing operations array', () => {
    const data = makeIngestedData();
    delete (data as any).operations;

    expect(normalizeOperations(data)).toEqual([]);
  });

  it('drops duplicate operation records from a redelivered ledger event', () => {
    const operations = normalizeOperations(
      makeIngestedData({
        operations: [
          makeOperation({ id: 'op-1' }),
          makeOperation({ id: 'op-2' }),
          makeOperation({ id: 'op-1' }),
          makeOperation({ id: 'op-2' }),
        ],
      })
    );

    expect(operations.map((op) => op.id)).toEqual(['op-1', 'op-2']);
  });

  it('is idempotent when the same event is normalized twice', () => {
    const data = makeIngestedData({
      operations: [makeOperation({ id: 'op-1' }), makeOperation({ id: 'op-1' })],
    });

    expect(normalizeOperations(data)).toEqual(normalizeOperations(data));
  });

  it('keeps non-payment operations such as account merges', () => {
    const operations = normalizeOperations(
      makeIngestedData({
        operations: [makeOperation({ id: 'op-merge', type: 'account_merge' })],
      })
    );

    expect(operations.map((op) => op.type)).toEqual(['account_merge']);
  });
});

describe('normalizePayments', () => {
  it('returns an empty array when there are no operations', () => {
    expect(normalizePayments(makeIngestedData())).toEqual([]);
  });

  it('ignores non-payment operation types', () => {
    const payments = normalizePayments(
      makeIngestedData({
        operations: [
          makeOperation({ id: 'op-offer', type: 'manage_sell_offer' }),
          makeOperation({ id: 'op-merge', type: 'account_merge' }),
        ],
      })
    );

    expect(payments).toEqual([]);
  });

  it('supports every payment operation type', () => {
    const payments = normalizePayments(
      makeIngestedData({
        operations: [
          makeOperation({ id: 'op-1', type: 'payment' }),
          makeOperation({ id: 'op-2', type: 'path_payment_strict_receive' }),
          makeOperation({ id: 'op-3', type: 'path_payment_strict_send' }),
        ],
      })
    );

    expect(payments.map((payment) => payment.id)).toEqual(['op-1', 'op-2', 'op-3']);
  });

  it('maps the native asset to XLM and keeps credit asset codes', () => {
    const payments = normalizePayments(
      makeIngestedData({
        operations: [
          makeOperation({ id: 'op-native', asset_type: 'native' }),
          makeOperation({
            id: 'op-credit',
            asset_type: 'credit_alphanum4',
            asset_code: 'USDC',
          }),
        ],
      })
    );

    expect(payments.map((payment) => payment.asset)).toEqual(['XLM', 'USDC']);
  });

  it('falls back to the operation source account when from/to are missing', () => {
    const [payment] = normalizePayments(
      makeIngestedData({ operations: [makeOperation({ source_account: 'GSRC' })] })
    );

    expect(payment.from).toBe('GSRC');
    expect(payment.to).toBe('GSRC');
  });

  it('uses explicit from/to and a default amount when values are absent', () => {
    const [payment] = normalizePayments(
      makeIngestedData({
        operations: [makeOperation({ from: 'GFROM', to: 'GTO', amount: undefined })],
      })
    );

    expect(payment.from).toBe('GFROM');
    expect(payment.to).toBe('GTO');
    expect(payment.amount).toBe('0');
  });

  it('does not emit the same payment twice', () => {
    const payments = normalizePayments(
      makeIngestedData({
        operations: [
          makeOperation({ id: 'op-1' }),
          makeOperation({ id: 'op-1' }),
          makeOperation({ id: 'op-2' }),
        ],
      })
    );

    expect(payments.map((payment) => payment.id)).toEqual(['op-1', 'op-2']);
  });
});

describe('dedupeByKey', () => {
  it('preserves order and keeps the first occurrence', () => {
    const items = [
      { id: 'b', value: 1 },
      { id: 'a', value: 2 },
      { id: 'b', value: 3 },
    ];

    expect(dedupeByKey(items, (item) => item.id)).toEqual([
      { id: 'b', value: 1 },
      { id: 'a', value: 2 },
    ]);
  });

  it('keeps records that have no usable key', () => {
    const items = [{ id: null }, { id: '' }, { id: undefined }, { id: 'x' }];

    expect(dedupeByKey(items, (item) => item.id as any)).toHaveLength(4);
  });

  it('returns an empty array for empty input', () => {
    expect(dedupeByKey([], (item: unknown) => String(item))).toEqual([]);
  });
});
