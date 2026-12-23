import { GraphQLResolveInfo } from 'graphql';
import { UserInputError } from 'apollo-server-express';
import { db, CACHE_TTL } from '../database/connection';
import { mapOperation, mapTransaction } from '../utils/mappers';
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

function resolvePreset(preset: string): { startTime: string; endTime: string } {
  const now = new Date();
  switch (preset) {
    case 'LAST_HOUR':
      return { startTime: new Date(now.getTime() - 60 * 60 * 1000).toISOString(), endTime: now.toISOString() };
    case 'LAST_DAY':
      return { startTime: new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString(), endTime: now.toISOString() };
    case 'LAST_WEEK':
      return { startTime: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString(), endTime: now.toISOString() };
    case 'LAST_MONTH':
      return { startTime: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString(), endTime: now.toISOString() };
    default:
      return { startTime: new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString(), endTime: now.toISOString() };
  }
}

export interface ResolverContext {
  loaders: ApiLoaders;
}

const TRANSACTION_SORT_FIELDS = new Map<string, string>([
  ['createdAt', 'created_at'],
  ['feeCharged', 'fee_charged'],
  ['maxFee', 'max_fee'],
  ['operationCount', 'operation_count'],
  ['ledger', 'ledger_sequence'],
  ['successful', 'successful'],
]);

interface TransactionCursor {
  createdAt: string;
  id: string;
}

function toCursorTimestamp(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return String(value ?? '');
}

function transactionCursorValue(row: Record<string, any>): string {
  return JSON.stringify({
    createdAt: toCursorTimestamp(row.created_at ?? row.createdAt),
    id: String(row.id ?? ''),
  });
}

function serializeTransactionCursor(row: Record<string, any>): string {
  return encodeCursor(transactionCursorValue(row));
}

async function parseTransactionCursor(
  cursor: string,
  field: 'after' | 'before'
): Promise<TransactionCursor> {
  const decoded = decodeCursor(cursor);
  try {
    const parsed = JSON.parse(decoded) as Partial<TransactionCursor>;
    if (typeof parsed.createdAt === 'string' && typeof parsed.id === 'string') {
      return { createdAt: parsed.createdAt, id: parsed.id };
    }
  } catch {
    // Fall through to the legacy paging-token lookup below.
  }

  const legacyRow = await db.queryOne<{ created_at: string; id: string }>(
    `SELECT created_at, id FROM transactions
     WHERE paging_token = $1 OR id = $1
     LIMIT 1`,
    [decoded]
  );
  if (!legacyRow) {
    throw new UserInputError(`Invalid ${field} cursor for transactions.`);
  }
  return { createdAt: String(legacyRow.created_at), id: String(legacyRow.id) };
}

async function resolveBaseFee(
  parent: Record<string, any>,
  context: ResolverContext | undefined
): Promise<number> {
  const directBaseFee = parent.baseFee ?? parent.base_fee;
  if (directBaseFee !== undefined && directBaseFee !== null && directBaseFee !== '') {
    const parsed = Number(directBaseFee);
    if (Number.isFinite(parsed)) return parsed;
  }

  const ledgerSequence = parent.ledger ?? parent.ledger_sequence;
  if (ledgerSequence !== undefined && context?.loaders?.ledgerLoader) {
    const ledger = await context.loaders.ledgerLoader.load(Number(ledgerSequence));
    const mappedFee = Number((ledger as any)?.baseFeeInStroops ?? (ledger as any)?.base_fee_in_stroops);
    if (Number.isFinite(mappedFee)) return mappedFee;
  }

  return 0;
}

function buildFeeBumpDetails(parent: Record<string, any>) {
  const isFeeBump = Boolean(parent.feeBumpTransaction ?? parent.fee_bump_transaction);
  if (!isFeeBump) return null;
  if (parent.feeBumpDetails != null) return parent.feeBumpDetails;
  const innerSignatures =
    parent.innerTransactionSignatures ?? parent.inner_transaction_signatures;
  return {
    feeAccount: parent.feeAccount ?? parent.fee_account ?? null,
    feeCharged: Number(parent.feeCharged ?? parent.fee_charged ?? 0),
    maxFee: Number(parent.maxFee ?? parent.max_fee ?? 0),
    innerTransactionHash:
      parent.innerTransactionHash ?? parent.inner_transaction_hash ?? null,
    innerTransactionSignatures: Array.isArray(innerSignatures)
      ? innerSignatures.map((item: unknown) => String(item))
      : [],
  };
}

const TRANSACTION_SELECT = `
  id, paging_token, successful, hash, ledger_sequence, created_at,
  source_account, source_account_sequence, fee_account, fee_charged,
  max_fee, operation_count, envelope_xdr, result_xdr, result_meta_xdr,
  fee_meta_xdr, memo_type, memo, signatures, valid_after, valid_before,
  fee_bump_transaction, inner_transaction_hash, inner_transaction_signatures,
  updated_at,
  (SELECT base_fee_in_stroops FROM ledgers WHERE sequence = transactions.ledger_sequence) AS base_fee
`;

export const transactionResolvers = {
  Query: {
    transactions: withResolverLogging(
      'Query.transactions',
      async (
        parent: unknown,
        args: {
          pagination?: PaginationArgs;
          timeRange?: { startTime?: string; endTime?: string; preset?: string };
          filter?: {
            successful?: boolean;
            minFee?: number;
            maxFee?: number;
            hasMemo?: boolean;
            memoType?: string;
            addresses?: string[];
          };
          orderBy?: OrderByClause[];
        },
        context: ResolverContext,
        _info: GraphQLResolveInfo
      ): Promise<Connection<any>> => {
        ValidationService.validatePagination(args.pagination || {});
        const pagination = normalizePaginationArgs(args.pagination || {}, {
          defaultLimit: DEFAULT_PAGE_SIZE,
          maxLimit: MAX_PAGE_SIZE,
        });
        if (args.timeRange) {
          ValidationService.validateTimeRange(args.timeRange);
        }
        if (args.filter) {
          ValidationService.validateTransactionFilter(args.filter);
        }

        const { startTime, endTime, preset } = args.timeRange || {};
        const { successful, minFee, maxFee, hasMemo, memoType, addresses } = args.filter || {};

        const orderByClause = buildOrderByClause(
          args.orderBy,
          TRANSACTION_SORT_FIELDS,
          'ORDER BY created_at DESC'
        );

        const cacheKey = buildCacheKey('transactions', {
          startTime,
          endTime,
          preset,
          successful,
          minFee,
          maxFee,
          hasMemo,
          memoType,
          addresses,
          orderBy: args.orderBy,
          pagination,
        });

        const cached = await db.cacheGet<Connection<any>>(cacheKey);
        if (cached) {
          await db.incrementCacheMetric('transactions');
          return cached;
        }

        let whereClause = 'WHERE 1=1';
        const baseParams: unknown[] = [];
        let paramIndex = 1;

        if (preset) {
          const { startTime: presetStart, endTime: presetEnd } = resolvePreset(preset);
          whereClause += ` AND created_at >= $${paramIndex++}`;
          baseParams.push(presetStart);
          whereClause += ` AND created_at <= $${paramIndex++}`;
          baseParams.push(presetEnd);
        } else {
          if (startTime) {
            whereClause += ` AND created_at >= $${paramIndex++}`;
            baseParams.push(startTime);
          }
          if (endTime) {
            whereClause += ` AND created_at <= $${paramIndex++}`;
            baseParams.push(endTime);
          }
        }
        if (successful !== undefined) {
          whereClause += ` AND successful = $${paramIndex++}`;
          baseParams.push(successful);
        }
        if (minFee) {
          whereClause += ` AND fee_charged >= $${paramIndex++}`;
          baseParams.push(minFee);
        }
        if (maxFee) {
          whereClause += ` AND fee_charged <= $${paramIndex++}`;
          baseParams.push(maxFee);
        }
        if (hasMemo !== undefined) {
          whereClause += ` AND memo_type ${hasMemo ? '!=' : '='} $${paramIndex++}`;
          baseParams.push('none');
        }
        if (memoType) {
          whereClause += ` AND memo_type = $${paramIndex++}`;
          baseParams.push(memoType);
        }
        if (addresses && addresses.length > 0) {
          const placeholders = addresses.map((_, i) => `$${paramIndex + i}`).join(', ');
          whereClause += ` AND source_account IN (${placeholders})`;
          baseParams.push(...addresses);
          paramIndex += addresses.length;
        }

        // A custom sort cannot be combined safely with the default
        // (created_at, id) keyset cursor, so slice the ordered rows in memory.
        if (args.orderBy && args.orderBy.length > 0) {
          const rows = await db.query(
            `SELECT ${TRANSACTION_SELECT}
             FROM transactions
             ${whereClause}
             ${orderByClause}`,
            baseParams
          );
          const result = createConnection(
            rows.map(mapTransaction),
            pagination,
            transactionCursorValue
          );
          await db.cacheSet(cacheKey, result, CACHE_TTL.LEDGER_DATA);
          await db.incrementCacheMetric('transactions');
          return result;
        }

        const backward = pagination.last !== undefined;
        const limit = pagination.last ?? pagination.first ?? DEFAULT_PAGE_SIZE;
        const cursorParams = [...baseParams];
        let cursorClause = '';
        let cursorParamIndex = paramIndex;

        if (pagination.after !== undefined) {
          const afterCursor = await parseTransactionCursor(pagination.after, 'after');
          cursorClause += ` AND (created_at, id) < ($${cursorParamIndex++}, $${cursorParamIndex++})`;
          cursorParams.push(afterCursor.createdAt, afterCursor.id);
        }
        if (pagination.before !== undefined) {
          const beforeCursor = await parseTransactionCursor(pagination.before, 'before');
          cursorClause += ` AND (created_at, id) > ($${cursorParamIndex++}, $${cursorParamIndex++})`;
          cursorParams.push(beforeCursor.createdAt, beforeCursor.id);
        }

        const countResult = await db.queryOne<{ total: string | number }>(
          `SELECT COUNT(*) AS total FROM transactions ${whereClause}`,
          baseParams
        );
        const totalCount = Number(countResult?.total ?? 0);

        const orderDirection = backward ? 'ASC' : 'DESC';
        const rows = await db.query(
          `SELECT ${TRANSACTION_SELECT}
           FROM transactions
           ${whereClause}
           ${cursorClause}
           ORDER BY created_at ${orderDirection}, id ${orderDirection}
           LIMIT $${cursorParamIndex}`,
          [...cursorParams, limit + 1]
        );

        const hasExtra = rows.length > limit;
        const pageRows = hasExtra ? rows.slice(0, limit) : rows;
        const orderedRows = backward ? [...pageRows].reverse() : pageRows;
        const edges = orderedRows.map((row) => ({
          cursor: serializeTransactionCursor(row),
          node: mapTransaction(row),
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
        await db.incrementCacheMetric('transactions');
        return result;
      }
    ),

    transaction: withResolverLogging(
      'Query.transaction',
      async (
        parent: unknown,
        args: { hash: string },
        context: ResolverContext,
        _info: GraphQLResolveInfo
      ) => {
        const cacheKey = `transaction:${args.hash}`;

        const cached = await db.cacheGet(cacheKey);
        if (cached) {
          await db.incrementCacheMetric('transaction');
          return cached;
        }

        const transaction = await db.queryOne(
          `SELECT ${TRANSACTION_SELECT} FROM transactions WHERE hash = $1`,
          [args.hash]
        );

        if (!transaction) {
          throw new NotFoundError('Transaction', args.hash);
        }

        const result = mapTransaction(transaction);

        await db.cacheSet(cacheKey, result, CACHE_TTL.LEDGER_DATA);
        await db.incrementCacheMetric('transaction');
        return result;
      }
    ),
  },

  Transaction: {
    baseFee: async (
      parent: Record<string, any>,
      _args: unknown,
      context: ResolverContext
    ) => resolveBaseFee(parent, context),

    feeBreakdown: async (
      parent: Record<string, any>,
      _args: unknown,
      context: ResolverContext
    ) => {
      if (parent.feeBreakdown) return parent.feeBreakdown;
      const baseFee = await resolveBaseFee(parent, context);
      const feeBumped = Boolean(parent.feeBumpTransaction ?? parent.fee_bump_transaction);
      return {
        baseFee,
        feeCharged: Number(parent.feeCharged ?? parent.fee_charged ?? 0),
        maxFee: Number(parent.maxFee ?? parent.max_fee ?? 0),
        feeBumped,
        feeBump: buildFeeBumpDetails(parent),
      };
    },

    feeBumpDetails: (parent: Record<string, any>) => buildFeeBumpDetails(parent),

    innerTransaction: async (
      parent: Record<string, any>,
      _args: unknown,
      context: ResolverContext
    ) => {
      if (parent.innerTransaction) return parent.innerTransaction;
      const innerHash = parent.innerTransactionHash ?? parent.inner_transaction_hash;
      if (!innerHash || !context?.loaders?.transactionLoader) return null;
      const inner = await context.loaders.transactionLoader.load(innerHash);
      return inner ? mapTransaction(inner) : null;
    },

    operations: withResolverLogging(
      'Transaction.operations',
      async (
        parent: { hash: string },
        _args: unknown,
        context: ResolverContext,
        _info: GraphQLResolveInfo
      ) => {
        const operations = await context.loaders.transactionOperationsLoader.load(parent.hash);
        return operations.map((op) => mapOperation(op));
      }
    ),
  },
};
