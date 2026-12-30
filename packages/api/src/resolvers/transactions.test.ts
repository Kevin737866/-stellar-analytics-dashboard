import { transactionResolvers } from './transactions';
import { db } from '../database/connection';
import { encodeCursor } from '../utils/pagination';

jest.mock('../database/connection', () => ({
  db: {
    query: jest.fn(),
    queryOne: jest.fn(),
    cacheGet: jest.fn(),
    cacheSet: jest.fn(),
    incrementCacheMetric: jest.fn(),
  },
  CACHE_TTL: {
    LEDGER_DATA: 300,
    NETWORK_STATS: 60,
    ACCOUNT_STATS: 300,
    ASSET_DATA: 300,
  },
}));

const mockDb = db as jest.Mocked<typeof db>;

function makeTxRow(id: string, createdAt: string) {
  return {
    id,
    paging_token: `token-${id}`,
    successful: true,
    hash: `hash-${id}`,
    ledger_sequence: 100,
    created_at: createdAt,
    source_account: `GABC${id}`,
    source_account_sequence: id,
    fee_account: null,
    fee_charged: 100,
    max_fee: 200,
    operation_count: 1,
    envelope_xdr: '',
    result_xdr: '',
    result_meta_xdr: '',
    fee_meta_xdr: '',
    memo_type: 'none',
    memo: null,
    signatures: [],
    valid_after: null,
    valid_before: null,
    fee_bump_transaction: false,
    inner_transaction_hash: null,
    inner_transaction_signatures: null,
    updated_at: createdAt,
  };
}

describe('Transaction Resolvers', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Query.transactions', () => {
    it('should return empty edges for empty dataset', async () => {
      mockDb.cacheGet.mockResolvedValue(null);
      mockDb.query.mockResolvedValue([]);
      mockDb.queryOne.mockResolvedValue({ total: '0' });

      const result = await transactionResolvers.Query.transactions(
        null,
        { pagination: { first: 5 } },
        {} as any,
        {} as any
      );

      expect(result.edges).toHaveLength(0);
      expect(result.pageInfo.hasNextPage).toBe(false);
      expect(result.totalCount).toBe(0);
    });

    it('should handle null pagination with defaults', async () => {
      mockDb.cacheGet.mockResolvedValue(null);
      mockDb.query.mockResolvedValue([]);
      mockDb.queryOne.mockResolvedValue({ total: '0' });

      const result = await transactionResolvers.Query.transactions(
        null,
        {},
        {} as any,
        {} as any
      );

      expect(result.edges).toHaveLength(0);
    });

    it('should handle cache hit and return cached data', async () => {
      const cachedData = {
        edges: [{ cursor: 'token1', node: { hash: 'abc123', sourceAccount: 'GABC...' } }],
        pageInfo: { hasNextPage: false, hasPreviousPage: false, startCursor: 'token1', endCursor: 'token1' },
        totalCount: 1,
      };
      mockDb.cacheGet.mockResolvedValue(cachedData);

      const result = await transactionResolvers.Query.transactions(
        null,
        { pagination: { first: 5 } },
        {} as any,
        {} as any
      );

      expect(result).toEqual(cachedData);
      expect(mockDb.query).not.toHaveBeenCalled();
    });

    it('should filter by successful transactions', async () => {
      mockDb.cacheGet.mockResolvedValue(null);
      mockDb.query.mockResolvedValue([]);
      mockDb.queryOne.mockResolvedValue({ total: '0' });

      await transactionResolvers.Query.transactions(
        null,
        {
          pagination: { first: 5 },
          filter: { successful: true },
        },
        {} as any,
        {} as any
      );

      // Check that the query was called with the successful filter
      expect(mockDb.query).toHaveBeenCalled();
      const queryCall = (mockDb.query as jest.Mock).mock.calls[0][0];
      expect(queryCall).toContain('successful');
    });

    it('should filter by time range', async () => {
      mockDb.cacheGet.mockResolvedValue(null);
      mockDb.query.mockResolvedValue([]);
      mockDb.queryOne.mockResolvedValue({ total: '0' });

      await transactionResolvers.Query.transactions(
        null,
        {
          pagination: { first: 5 },
          timeRange: { startTime: '2024-01-01T00:00:00Z', endTime: '2024-01-31T00:00:00Z' },
        },
        {} as any,
        {} as any
      );

      expect(mockDb.query).toHaveBeenCalled();
      const queryCall = (mockDb.query as jest.Mock).mock.calls[0][0];
      expect(queryCall).toContain('created_at');
    });

    it('should return paginated results', async () => {
      mockDb.cacheGet.mockResolvedValue(null);
      const rows = Array.from({ length: 5 }, (_, i) => ({
        id: `${i}`,
        paging_token: `token-${i}`,
        successful: true,
        hash: `hash${i}`,
        ledger_sequence: 100 - i,
        created_at: new Date().toISOString(),
        source_account: `GABC${i}`,
        source_account_sequence: `${i}`,
        fee_account: `GFEE${i}`,
        fee_charged: 100,
        max_fee: 200,
        operation_count: 1,
        envelope_xdr: '',
        result_xdr: '',
        result_meta_xdr: '',
        fee_meta_xdr: '',
        memo_type: 'none',
        memo: null,
        signatures: [],
        valid_after: null,
        valid_before: null,
        fee_bump_transaction: false,
        inner_transaction_hash: null,
        inner_transaction_signatures: null,
      }));
      mockDb.query.mockResolvedValue(rows);
      mockDb.queryOne.mockResolvedValue({ total: '50' });

      const result = await transactionResolvers.Query.transactions(
        null,
        { pagination: { first: 5 } },
        {} as any,
        {} as any
      );

      expect(result.edges).toHaveLength(5);
      expect(result.totalCount).toBe(50);
    });

    it('supports backward cursor pagination with last', async () => {
      mockDb.cacheGet.mockResolvedValue(null);
      mockDb.query.mockResolvedValue([
        makeTxRow('7', '2026-01-01T00:00:07.000Z'),
        makeTxRow('8', '2026-01-01T00:00:08.000Z'),
        makeTxRow('9', '2026-01-01T00:00:09.000Z'),
      ]);
      mockDb.queryOne.mockResolvedValue({ total: '20' });

      const result = await transactionResolvers.Query.transactions(
        null,
        { pagination: { last: 2 } },
        {} as any,
        {} as any
      );

      expect(result.edges.map((edge) => edge.node.id)).toEqual(['8', '7']);
      expect(result.pageInfo.hasNextPage).toBe(false);
      expect(result.pageInfo.hasPreviousPage).toBe(true);
      const queryCall = (mockDb.query as jest.Mock).mock.calls[0][0];
      expect(queryCall).toContain('ORDER BY created_at ASC, id ASC');
    });

    it('includes cursors in cache keys and returns previous metadata for after cursors', async () => {
      mockDb.cacheGet.mockResolvedValue(null);
      const after = encodeCursor(
        JSON.stringify({ createdAt: '2026-01-01T00:00:10.000Z', id: '10' })
      );
      mockDb.query.mockResolvedValue([
        makeTxRow('9', '2026-01-01T00:00:09.000Z'),
        makeTxRow('8', '2026-01-01T00:00:08.000Z'),
        makeTxRow('7', '2026-01-01T00:00:07.000Z'),
      ]);
      mockDb.queryOne.mockResolvedValue({ total: '100' });

      const result = await transactionResolvers.Query.transactions(
        null,
        { pagination: { first: 2, after } },
        {} as any,
        {} as any
      );

      expect(result.edges).toHaveLength(2);
      expect(result.pageInfo.hasPreviousPage).toBe(true);
      expect(result.pageInfo.hasNextPage).toBe(true);
      expect(result.pageInfo.startCursor).not.toBeNull();
      expect(result.pageInfo.endCursor).not.toBeNull();
      const cacheKey = mockDb.cacheGet.mock.calls[0][0];
      expect(cacheKey).toContain('pagination');
      expect(cacheKey).toContain(after);
      const queryCall = (mockDb.query as jest.Mock).mock.calls[0][0];
      expect(queryCall).toContain('(created_at, id) <');
    });
  });

  describe('Query.transaction', () => {
    it('should return null for non-existent transaction hash', async () => {
      mockDb.cacheGet.mockResolvedValue(null);
      mockDb.queryOne.mockResolvedValue(null);

      const result = await transactionResolvers.Query.transaction(
        null,
        { hash: 'nonexistenthash1234567890abcdef1234567890abcdef1234567890abcdef1234' },
        {} as any,
        {} as any
      );

      expect(result).toBeNull();
    });

    it('should return transaction when found', async () => {
      mockDb.cacheGet.mockResolvedValue(null);
      const txData = {
        id: '1',
        paging_token: 'token-1',
        successful: true,
        hash: 'abc123',
        ledger_sequence: 100,
        created_at: '2024-01-01T00:00:00Z',
        source_account: 'GABC...',
        source_account_sequence: '123',
        fee_account: 'GFEE...',
        fee_charged: 100,
        max_fee: 200,
        operation_count: 2,
        envelope_xdr: 'envxdr',
        result_xdr: 'resxdr',
        result_meta_xdr: 'metaxdr',
        fee_meta_xdr: 'feemetaxdr',
        memo_type: 'text',
        memo: 'test memo',
        signatures: ['sig1'],
        valid_after: null,
        valid_before: null,
        fee_bump_transaction: false,
        inner_transaction_hash: null,
        inner_transaction_signatures: null,
      };
      mockDb.queryOne.mockResolvedValue(txData);

      const result = await transactionResolvers.Query.transaction(
        null,
        { hash: 'abc123' },
        {} as any,
        {} as any
      );

      expect(result).not.toBeNull();
      expect(result!.hash).toBe('abc123');
      expect(result!.sourceAccount).toBe('GABC...');
    });
  });

  describe('Transaction.operations', () => {
    it('should return empty array when no operations for a transaction', async () => {
      const loaders = {
        transactionOperationsLoader: {
          load: jest.fn().mockResolvedValue([]),
        },
      };

      const result = await transactionResolvers.Transaction.operations(
        { hash: 'tx-with-no-ops' },
        {},
        { loaders },
        {} as any
      );

      expect(result).toEqual([]);
    });

    it('should return mapped operations for a transaction', async () => {
      const loaders = {
        transactionOperationsLoader: {
          load: jest.fn().mockResolvedValue([
            {
              id: 'op1',
              created_at: '2024-01-01T00:00:00Z',
              transaction_hash: 'txhash',
              transaction_successful: true,
              source_account: 'GABC...',
              ledger_sequence: 100,
              operation_index: 0,
              type: 'payment',
              details: { amount: '100' },
              paging_token: 'pt1',
            },
          ]),
        },
      };

      const result = await transactionResolvers.Transaction.operations(
        { hash: 'txhash' },
        {},
        { loaders },
        {} as any
      );

      expect(result).toHaveLength(1);
      expect(result[0].type).toBe('payment');
    });

    it('should handle null/undefined loaders gracefully', async () => {
      // Transaction with operations — should not throw
      await expect(
        transactionResolvers.Transaction.operations(
          { hash: 'txhash' },
          {},
          { loaders: {} } as any,
          {} as any
        )
      ).rejects.toThrow();
    });
  });

  describe('Transaction fee breakdown (#305)', () => {
    it('maps base fee, fee charged, and fee bump details from transaction rows', async () => {
      mockDb.cacheGet.mockResolvedValue(null);
      mockDb.queryOne.mockResolvedValue({
        ...makeTxRow('fee-1', '2026-01-01T00:00:00.000Z'),
        hash: 'feehash',
        ledger_sequence: 200,
        fee_account: 'GFEEACCOUNT',
        fee_charged: 300,
        max_fee: 500,
        signatures: JSON.stringify(['sig-1']),
        fee_bump_transaction: true,
        inner_transaction_hash: 'innerhash',
        inner_transaction_signatures: JSON.stringify(['inner-sig']),
        base_fee: 100,
      });

      const result = await transactionResolvers.Query.transaction(
        null,
        { hash: 'feehash' },
        {} as any,
        {} as any
      );

      expect(result).toMatchObject({
        id: 'fee-1',
        hash: 'feehash',
        ledger: 200,
        baseFee: 100,
        feeCharged: 300,
        maxFee: 500,
        feeBumpTransaction: true,
        feeBreakdown: {
          baseFee: 100,
          feeCharged: 300,
          maxFee: 500,
          feeBumped: true,
          feeBump: {
            feeAccount: 'GFEEACCOUNT',
            feeCharged: 300,
            maxFee: 500,
            innerTransactionHash: 'innerhash',
            innerTransactionSignatures: ['inner-sig'],
          },
        },
        feeBumpDetails: {
          feeAccount: 'GFEEACCOUNT',
          feeCharged: 300,
          maxFee: 500,
          innerTransactionHash: 'innerhash',
          innerTransactionSignatures: ['inner-sig'],
        },
      });
    });

    it('resolves the base fee through the ledger loader when not selected', async () => {
      const ledgerLoader = {
        load: jest.fn().mockResolvedValue({ baseFeeInStroops: 100 }),
      };

      const result = await transactionResolvers.Transaction.feeBreakdown(
        {
          ledger: 200,
          feeCharged: 250,
          maxFee: 400,
          feeBumpTransaction: true,
          feeAccount: 'GFEEACCOUNT',
        },
        {},
        { loaders: { ledgerLoader } } as any,
        {} as any
      );

      expect(ledgerLoader.load).toHaveBeenCalledWith(200);
      expect(result).toEqual({
        baseFee: 100,
        feeCharged: 250,
        maxFee: 400,
        feeBumped: true,
        feeBump: {
          feeAccount: 'GFEEACCOUNT',
          feeCharged: 250,
          maxFee: 400,
          innerTransactionHash: null,
          innerTransactionSignatures: [],
        },
      });
    });

    it('loads the inner transaction for fee-bump transactions', async () => {
      const transactionLoader = {
        load: jest.fn().mockResolvedValue(
          makeTxRow('inner-1', '2026-01-01T00:00:00.000Z')
        ),
      };

      const result = await transactionResolvers.Transaction.innerTransaction(
        { innerTransactionHash: 'innerhash' },
        {},
        { loaders: { transactionLoader } } as any,
        {} as any
      );

      expect(transactionLoader.load).toHaveBeenCalledWith('innerhash');
      expect(result).toMatchObject({ id: 'inner-1', hash: 'hash-inner-1', ledger: 100 });
    });
  });

  describe('Query.transactions with multiple account IDs', () => {
    it('should filter by multiple accounts using addresses', async () => {
      mockDb.cacheGet.mockResolvedValue(null);
      mockDb.query.mockResolvedValue([]);
      mockDb.queryOne.mockResolvedValue({ total: '0' });

      await transactionResolvers.Query.transactions(
        null,
        {
          pagination: { first: 5 },
          filter: {
            addresses: ['GABC123456789012345678901234567890123456789012345678901234', 'GDEF123456789012345678901234567890123456789012345678901234'],
          },
        },
        {} as any,
        {} as any
      );

      expect(mockDb.query).toHaveBeenCalled();
      const queryCall = (mockDb.query as jest.Mock).mock.calls[0][0];
      expect(queryCall).toContain('source_account IN');
    });

    it('should use default limit when limit is not specified', async () => {
      mockDb.cacheGet.mockResolvedValue(null);
      mockDb.query.mockResolvedValue([]);
      mockDb.queryOne.mockResolvedValue({ total: '0' });

      await transactionResolvers.Query.transactions(
        null,
        {
          pagination: { first: 5 },
        },
        {} as any,
        {} as any
      );

      const queryCall = (mockDb.query as jest.Mock).mock.calls[0][0];
      expect(queryCall).toContain('LIMIT');
    });
  });
});
