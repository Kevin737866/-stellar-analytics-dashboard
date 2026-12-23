import { GraphQLResolveInfo } from 'graphql';
import { UserInputError } from 'apollo-server-express';
import { db, CACHE_TTL } from '../database/connection';
import { mapLedger } from '../utils/mappers';
import type { ApiLoaders } from '../loaders';
import { ValidationService } from '../services/validation';
import { withResolverLogging, NotFoundError } from '../utils/resolver-error';
import {
  Connection,
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  PaginationArgs,
  createConnection,
  decodeCursor,
  encodeCursor,
  normalizePaginationArgs,
} from '../utils/pagination';
import { buildCacheKey } from '../database/cached-query';
import { buildOrderByClause, OrderByClause } from '../utils/sorting';

const LEDGER_SORT_FIELDS = new Map<string, string>([
  ['sequence', 'sequence'],
  ['closedAt', 'closed_at'],
  ['successfulTransactionCount', 'successful_transaction_count'],
  ['failedTransactionCount', 'failed_transaction_count'],
  ['operationCount', 'operation_count'],
  ['createdAt', 'created_at'],
]);

type MappedLedger = ReturnType<typeof mapLedger> & {
  id: string;
  sequence: number;
};

function parseSequenceCursor(cursor: string, field: 'after' | 'before'): number {
  const decoded = decodeCursor(cursor);
  const sequence = Number(decoded);
  if (!Number.isInteger(sequence)) {
    throw new UserInputError(`Invalid ${field} cursor for ledgers.`);
  }
  return sequence;
}

export const ledgerResolvers = {
  Query: {
    ledgers: withResolverLogging(
      'Query.ledgers',
      async (
        parent: any,
        args: {
          pagination?: PaginationArgs;
          timeRange?: { startTime?: string; endTime?: string };
          orderBy?: OrderByClause[];
        },
        context: any,
        info: GraphQLResolveInfo
      ): Promise<Connection<any>> => {
        ValidationService.validatePagination(args.pagination || {});
        const pagination = normalizePaginationArgs(args.pagination || {}, {
          defaultLimit: DEFAULT_PAGE_SIZE,
          maxLimit: MAX_PAGE_SIZE,
        });
        const { startTime, endTime } = args.timeRange || {};

        const orderByClause = buildOrderByClause(
          args.orderBy,
          LEDGER_SORT_FIELDS,
          'ORDER BY sequence DESC'
        );

        const cacheKey = buildCacheKey('ledgers', {
          startTime,
          endTime,
          orderBy: args.orderBy,
          pagination,
        });

        const cached = await db.cacheGet<Connection<any>>(cacheKey);
        if (cached) {
          return cached;
        }

        let whereClause = 'WHERE 1=1';
        const baseParams: unknown[] = [];
        let paramIndex = 1;

        if (startTime) {
          whereClause += ` AND closed_at >= $${paramIndex++}`;
          baseParams.push(startTime);
        }
        if (endTime) {
          whereClause += ` AND closed_at <= $${paramIndex++}`;
          baseParams.push(endTime);
        }

        const selectColumns = `
          id, sequence, successful_transaction_count, failed_transaction_count,
          operation_count, tx_set_operation_count, closed_at, total_coins,
          fee_pool, base_fee_in_stroops, base_reserve_in_stroops,
          max_tx_set_size, protocol_version, header_xdr, created_at, updated_at
        `;

        // Custom ordering cannot be safely mapped to a sequence-based keyset
        // cursor, so paginate the ordered dataset after loading it.
        if (args.orderBy && args.orderBy.length > 0) {
          const rows = await db.query(
            `SELECT ${selectColumns} FROM ledgers ${whereClause} ${orderByClause}`,
            baseParams
          );
          const result = createConnection(
            rows.map((row) => mapLedger(row) as MappedLedger),
            pagination,
            (item) => item.sequence.toString()
          );
          await db.cacheSet(cacheKey, result, CACHE_TTL.LEDGER_DATA);
          return result;
        }

        const backward = pagination.last !== undefined;
        const limit = pagination.last ?? pagination.first ?? DEFAULT_PAGE_SIZE;
        const cursorParams = [...baseParams];
        let cursorClause = '';
        let cursorParamIndex = paramIndex;

        if (pagination.after !== undefined) {
          cursorClause += ` AND sequence < $${cursorParamIndex++}`;
          cursorParams.push(parseSequenceCursor(pagination.after, 'after'));
        }
        if (pagination.before !== undefined) {
          cursorClause += ` AND sequence > $${cursorParamIndex++}`;
          cursorParams.push(parseSequenceCursor(pagination.before, 'before'));
        }

        const countResult = await db.queryOne<{ total: string | number }>(
          `SELECT COUNT(*) AS total FROM ledgers ${whereClause}`,
          baseParams
        );
        const totalCount = Number(countResult?.total ?? 0);

        const orderDirection = backward ? 'ASC' : 'DESC';
        const rows = await db.query(
          `SELECT ${selectColumns}
           FROM ledgers
           ${whereClause}
           ${cursorClause}
           ORDER BY sequence ${orderDirection}
           LIMIT $${cursorParamIndex}`,
          [...cursorParams, limit + 1]
        );

        const hasExtra = rows.length > limit;
        const pageRows = hasExtra ? rows.slice(0, limit) : rows;
        const orderedRows = backward ? [...pageRows].reverse() : pageRows;
        const mappedRows = orderedRows.map((row) => mapLedger(row) as MappedLedger);
        const edges = mappedRows.map((ledger) => ({
          cursor: encodeCursor(ledger.sequence.toString()),
          node: ledger,
        }));
        const firstEdge = edges[0];
        const lastEdge = edges[edges.length - 1];

        const hasNextPage = backward
          ? Boolean(pagination.before)
          : hasExtra || Boolean(pagination.before);
        const hasPreviousPage = backward
          ? Boolean(pagination.after) || hasExtra
          : Boolean(pagination.after);

        const result: Connection<any> = {
          edges,
          pageInfo: {
            hasNextPage,
            hasPreviousPage,
            startCursor: firstEdge ? firstEdge.cursor : null,
            endCursor: lastEdge ? lastEdge.cursor : null,
          },
          totalCount,
        };

        await db.cacheSet(cacheKey, result, CACHE_TTL.LEDGER_DATA);
        return result;
      }
    ),

    ledger: withResolverLogging(
      'Query.ledger',
      async (
        parent: unknown,
        args: { sequence: number },
        context: { loaders: ApiLoaders },
        _info: GraphQLResolveInfo
      ) => {
        const cacheKey = `ledger:${args.sequence}`;

        const cached = await db.cacheGet(cacheKey);
        if (cached) {
          return cached;
        }

        const ledgerData = await db.queryOne(
          `SELECT 
            id, sequence, successful_transaction_count, failed_transaction_count,
            operation_count, tx_set_operation_count, closed_at, total_coins,
            fee_pool, base_fee_in_stroops, base_reserve_in_stroops,
            max_tx_set_size, protocol_version, header_xdr, created_at, updated_at
          FROM ledgers WHERE sequence = $1`,
          [args.sequence]
        );

        if (!ledgerData) {
          throw new NotFoundError('Ledger', args.sequence);
        }

        const result = {
          ...mapLedger(ledgerData),
        };

        await db.cacheSet(cacheKey, result, CACHE_TTL.LEDGER_DATA);
        return result;
      }
    ),
  },
};
