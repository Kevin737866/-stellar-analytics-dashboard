import { UserInputError } from 'apollo-server-express';

export interface PaginationArgs {
  first?: number;
  after?: string;
  last?: number;
  before?: string;
}

export interface Edge<T> {
  cursor: string;
  node: T;
}

export interface PageInfo {
  hasNextPage: boolean;
  hasPreviousPage: boolean;
  startCursor: string | null;
  endCursor: string | null;
}

export interface Connection<T> {
  edges: Edge<T>[];
  pageInfo: PageInfo;
  totalCount: number;
}

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;
const RAW_CURSOR_PATTERN = /^[A-Za-z0-9_.:-]+$/;

/** Encode an opaque cursor value for transport through GraphQL. */
export function encodeCursor(value: string): string {
  return Buffer.from(value, 'utf8').toString('base64');
}

/**
 * Decode a cursor returned by the API.
 *
 * Raw numeric/paging-token cursors are accepted as a fallback so clients that
 * cached a cursor from an older API build keep working after deployment.
 */
export function decodeCursor(cursor: string): string {
  if (!cursor) {
    throw new UserInputError('Cursor must not be empty.');
  }

  if (BASE64_PATTERN.test(cursor) && cursor.length % 4 === 0) {
    const decoded = Buffer.from(cursor, 'base64').toString('utf8');
    const isPrintable = /^[\x20-\x7E]+$/.test(decoded);
    const roundTrips = Buffer.from(decoded, 'utf8').toString('base64') === cursor;
    if (decoded && isPrintable && roundTrips) {
      return decoded;
    }
  }

  if (RAW_CURSOR_PATTERN.test(cursor)) {
    return cursor;
  }

  throw new UserInputError(`Invalid cursor: "${cursor}".`);
}

/**
 * Validate pagination arguments and optionally apply a default page size.
 * The returned object always contains the normalized arguments that should be
 * used for cache keys and SQL queries.
 */
export function normalizePaginationArgs(
  args: PaginationArgs = {},
  options: { defaultLimit?: number; maxLimit?: number } = {}
): PaginationArgs {
  const { defaultLimit, maxLimit = MAX_PAGE_SIZE } = options;
  const { first, after, last, before } = args;

  if (first !== undefined && last !== undefined) {
    throw new UserInputError('Cannot use `first` and `last` simultaneously.');
  }
  if (after !== undefined && before !== undefined) {
    throw new UserInputError('Cannot use `after` and `before` simultaneously.');
  }

  const validateLimit = (name: 'first' | 'last', value: number | undefined) => {
    if (value === undefined) return;
    if (!Number.isInteger(value) || value < 1) {
      throw new UserInputError(`\`${name}\` must be a positive integer.`);
    }
    if (value > maxLimit) {
      throw new UserInputError(`\`${name}\` must be less than or equal to ${maxLimit}.`);
    }
  };

  validateLimit('first', first);
  validateLimit('last', last);

  if (after !== undefined) decodeCursor(after);
  if (before !== undefined) decodeCursor(before);

  const normalized: PaginationArgs = {};
  if (first !== undefined) {
    normalized.first = first;
  } else if (last === undefined && defaultLimit !== undefined) {
    normalized.first = defaultLimit;
  }
  if (after !== undefined) normalized.after = after;
  if (last !== undefined) normalized.last = last;
  if (before !== undefined) normalized.before = before;
  return normalized;
}

/**
 * Creates a Relay-style cursor-paginated connection from a dataset while
 * preserving the server-wide total count.
 */
export function createConnection<T>(
  data: T[],
  args: PaginationArgs,
  getCursor: (item: T) => string
): Connection<T> {
  const pagination = normalizePaginationArgs(args);
  const edges: Edge<T>[] = data.map((node) => ({
    node,
    cursor: encodeCursor(getCursor(node)),
  }));
  const totalCount = edges.length;

  if (totalCount === 0) {
    return {
      edges: [],
      pageInfo: {
        hasNextPage: false,
        hasPreviousPage: false,
        startCursor: null,
        endCursor: null,
      },
      totalCount: 0,
    };
  }

  let startIndex = 0;
  let endIndex = totalCount;
  let hasPreviousPage = false;
  let hasNextPage = false;

  if (pagination.after !== undefined) {
    const afterValue = decodeCursor(pagination.after);
    const afterIndex = edges.findIndex((edge) => decodeCursor(edge.cursor) === afterValue);
    if (afterIndex === -1) {
      throw new UserInputError(`Invalid after cursor: "${pagination.after}".`);
    }
    startIndex = afterIndex + 1;
    hasPreviousPage = true;
  }

  if (pagination.before !== undefined) {
    const beforeValue = decodeCursor(pagination.before);
    const beforeIndex = edges.findIndex((edge) => decodeCursor(edge.cursor) === beforeValue);
    if (beforeIndex === -1) {
      throw new UserInputError(`Invalid before cursor: "${pagination.before}".`);
    }
    endIndex = Math.min(endIndex, beforeIndex);
    hasNextPage = true;
  }

  if (pagination.first !== undefined) {
    const candidateEnd = Math.min(endIndex, startIndex + pagination.first);
    if (candidateEnd < endIndex) {
      hasNextPage = true;
    }
    endIndex = candidateEnd;
  }

  if (pagination.last !== undefined) {
    const candidateStart = Math.max(startIndex, endIndex - pagination.last);
    if (candidateStart > startIndex) {
      hasPreviousPage = true;
    }
    startIndex = candidateStart;
  }

  const pageEdges = edges.slice(startIndex, endIndex);
  const firstEdge = pageEdges[0];
  const lastEdge = pageEdges[pageEdges.length - 1];

  return {
    edges: pageEdges,
    pageInfo: {
      hasNextPage,
      hasPreviousPage,
      startCursor: firstEdge ? firstEdge.cursor : null,
      endCursor: lastEdge ? lastEdge.cursor : null,
    },
    totalCount,
  };
}
