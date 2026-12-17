import { freshnessResolvers } from './freshness';
import { db } from '../database/connection';

jest.mock('../database/connection', () => ({
  db: {
    query: jest.fn(),
    queryOne: jest.fn(),
    cacheGet: jest.fn(),
    cacheSet: jest.fn(),
  },
  CACHE_TTL: {
    NETWORK_STATS: 60,
    LEDGER_DATA: 300,
    ACCOUNT_STATS: 300,
    ASSET_DATA: 300,
  },
}));

jest.mock('../database/cached-query', () => ({
  buildCacheKey: jest.fn(),
  cachedQuery: jest.fn(async (_key: string, _ttl: number, fetcher: () => unknown) => fetcher()),
}));

const mockDb = db as jest.Mocked<typeof db>;

describe('Query.dataFreshness', () => {
  const resolve = () =>
    (freshnessResolvers.Query as any).dataFreshness(null, {}, {}, {} as any);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns the newest timestamp for each section and the dashboard overall', async () => {
    mockDb.queryOne
      .mockResolvedValueOnce({ last_updated: '2026-12-17T09:00:00.000Z' })
      .mockResolvedValueOnce({ last_updated: '2026-12-17T10:00:00.000Z' })
      .mockResolvedValueOnce({ last_updated: '2026-12-17T09:30:00.000Z' });

    await expect(resolve()).resolves.toEqual({
      ledgersLastUpdated: '2026-12-17T09:00:00.000Z',
      transactionsLastUpdated: '2026-12-17T10:00:00.000Z',
      operationsLastUpdated: '2026-12-17T09:30:00.000Z',
      dashboardLastUpdated: '2026-12-17T10:00:00.000Z',
    });
  });

  it('normalises Date instances to ISO strings', async () => {
    mockDb.queryOne
      .mockResolvedValueOnce({ last_updated: new Date('2026-12-17T09:00:00.000Z') })
      .mockResolvedValueOnce({ last_updated: null })
      .mockResolvedValueOnce({ last_updated: null });

    await expect(resolve()).resolves.toEqual({
      ledgersLastUpdated: '2026-12-17T09:00:00.000Z',
      transactionsLastUpdated: null,
      operationsLastUpdated: null,
      dashboardLastUpdated: '2026-12-17T09:00:00.000Z',
    });
  });

  it('returns null timestamps when no data has been indexed yet', async () => {
    mockDb.queryOne.mockResolvedValue(null);

    await expect(resolve()).resolves.toEqual({
      ledgersLastUpdated: null,
      transactionsLastUpdated: null,
      operationsLastUpdated: null,
      dashboardLastUpdated: null,
    });
  });
});
