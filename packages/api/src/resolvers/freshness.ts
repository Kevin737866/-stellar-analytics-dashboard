import { db } from '../database/connection';
import { withResolverLogging } from '../utils/resolver-error';

function toIso(value: string | Date | null | undefined): string | null {
  return value ? new Date(value).toISOString() : null;
}

export const freshnessResolvers = {
  Query: {
    /**
     * Data freshness timestamps (issue #242) — the most recent write for each
     * dashboard section, plus the newest of the three for the dashboard badge.
     */
    dataFreshness: withResolverLogging('Query.dataFreshness', async () => {
      const [ledgers, transactions, operations] = await Promise.all([
        db.queryOne<{ last_updated: string | Date | null }>(
          'SELECT MAX(created_at) AS last_updated FROM ledgers'
        ),
        db.queryOne<{ last_updated: string | Date | null }>(
          'SELECT MAX(created_at) AS last_updated FROM transactions'
        ),
        db.queryOne<{ last_updated: string | Date | null }>(
          'SELECT MAX(created_at) AS last_updated FROM operations'
        ),
      ]);

      const ledgersLastUpdated = toIso(ledgers?.last_updated);
      const transactionsLastUpdated = toIso(transactions?.last_updated);
      const operationsLastUpdated = toIso(operations?.last_updated);

      const timestamps = [
        ledgersLastUpdated,
        transactionsLastUpdated,
        operationsLastUpdated,
      ].filter((value): value is string => value !== null);

      return {
        ledgersLastUpdated,
        transactionsLastUpdated,
        operationsLastUpdated,
        dashboardLastUpdated: timestamps.length
          ? timestamps.reduce((latest, value) => (value > latest ? value : latest))
          : null,
      };
    }),
  },
};
