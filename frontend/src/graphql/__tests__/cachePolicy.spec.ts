import { describe, expect, it } from 'vitest';
import {
  mergePaginatedConnection,
  type PaginatedConnection,
} from '../cachePolicy';

function connection(
  ids: string[],
  totalCount = ids.length
): PaginatedConnection<string> {
  return {
    edges: ids.map((id) => ({ cursor: `cursor-${id}`, node: id })),
    pageInfo: {
      hasNextPage: true,
      hasPreviousPage: false,
      startCursor: ids[0] ? `cursor-${ids[0]}` : null,
      endCursor: ids[ids.length - 1] ? `cursor-${ids[ids.length - 1]}` : null,
    },
    totalCount,
  };
}

describe('mergePaginatedConnection (#307)', () => {
  it('prepends newly received first-page items, dedupes, and keeps the page bounded', () => {
    const existing = connection(['50', '49', '48'], 100);
    const incoming = connection(['51', '50', '49'], 101);

    const merged = mergePaginatedConnection(existing, incoming, {
      args: { pagination: { first: 3, after: null } },
    });

    expect(merged.edges.map((edge) => edge.node)).toEqual(['51', '50', '49']);
    expect(merged.totalCount).toBe(101);
    expect(merged.pageInfo).toEqual(incoming.pageInfo);
  });

  it('returns the incoming page untouched when a cursor is provided', () => {
    const existing = connection(['49', '48', '47'], 100);
    const incoming = connection(['46', '45', '44'], 100);

    const merged = mergePaginatedConnection(existing, incoming, {
      args: { pagination: { first: 3, after: 'cursor-47' } },
    });

    expect(merged).toBe(incoming);
  });

  it('uses incoming metadata and preserves a usable result when existing is empty', () => {
    const incoming = connection(['10', '9'], 2);

    const merged = mergePaginatedConnection(undefined, incoming, {
      args: { pagination: { first: 10 } },
    });

    expect(merged.edges.map((edge) => edge.node)).toEqual(['10', '9']);
    expect(merged.pageInfo.hasNextPage).toBe(true);
    expect(merged.totalCount).toBe(2);
  });

  it('falls back to the existing connection when incoming is missing', () => {
    const existing = connection(['3', '2'], 2);

    expect(mergePaginatedConnection(existing, undefined)).toBe(existing);
  });
});
