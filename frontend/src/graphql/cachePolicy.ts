/**
 * Apollo cache merge helpers for cursor-paginated connections (issue #307).
 *
 * Each pagination request has its own cache key (the `pagination` argument is
 * part of `keyArgs`), so subsequent pages must never be merged into an earlier
 * page's result. First-page refreshes still fold newly indexed rows onto the
 * front of the cached page while keeping the page bounded by its `first` limit.
 */

export interface PaginatedEdge<T = unknown> {
  cursor: string;
  node: T;
}

export interface PaginatedConnection<T = unknown> {
  edges: PaginatedEdge<T>[];
  pageInfo: Record<string, unknown>;
  totalCount: number;
}

export interface PaginationMergeOptions {
  args?: Record<string, unknown> | null;
}

interface PaginationArgsLike {
  first?: number | null;
  after?: string | null;
  last?: number | null;
  before?: string | null;
}

export function mergePaginatedConnection<T = unknown>(
  existing: PaginatedConnection<T> | undefined,
  incoming: PaginatedConnection<T> | undefined,
  options?: PaginationMergeOptions
): PaginatedConnection<T> {
  const fallback: PaginatedConnection<T> = existing ?? {
    edges: [],
    pageInfo: {},
    totalCount: 0,
  };
  if (!incoming) {
    return fallback;
  }

  const pagination = (options?.args?.pagination ?? null) as PaginationArgsLike | null;
  if (pagination?.after || pagination?.before) {
    return incoming;
  }

  const existingEdges = existing?.edges ?? [];
  const incomingEdges = incoming.edges ?? [];
  const incomingCursors = new Set(incomingEdges.map((edge) => edge.cursor));
  const mergedEdges = [
    ...incomingEdges,
    ...existingEdges.filter((edge) => !incomingCursors.has(edge.cursor)),
  ];
  const limit = pagination?.first ?? pagination?.last;
  const edges =
    typeof limit === 'number' && limit > 0 ? mergedEdges.slice(0, limit) : mergedEdges;

  return {
    ...incoming,
    edges,
    pageInfo: incoming.pageInfo ?? fallback.pageInfo,
    totalCount: incoming.totalCount ?? fallback.totalCount,
  };
}
