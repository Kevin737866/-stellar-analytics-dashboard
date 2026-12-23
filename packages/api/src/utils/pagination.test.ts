import {
  createConnection,
  decodeCursor,
  encodeCursor,
  normalizePaginationArgs,
} from './pagination';

const data = [{ id: '1' }, { id: '2' }, { id: '3' }, { id: '4' }, { id: '5' }];
const getCursor = (item: { id: string }) => item.id;
const ids = (connection: ReturnType<typeof createConnection<{ id: string }>>) =>
  connection.edges.map((edge) => edge.node.id);

describe('pagination utilities', () => {
  it('round-trips encoded cursors and accepts legacy raw cursors', () => {
    const encoded = encodeCursor('12345');
    expect(encoded).not.toBe('12345');
    expect(decodeCursor(encoded)).toBe('12345');
    expect(decodeCursor('12345')).toBe('12345');
    expect(decodeCursor('123-1')).toBe('123-1');
  });

  it('normalizes default page sizes and rejects invalid combinations', () => {
    expect(normalizePaginationArgs({}, { defaultLimit: 20 })).toEqual({ first: 20 });
    expect(normalizePaginationArgs({ last: 5 })).toEqual({ last: 5 });
    expect(() => normalizePaginationArgs({ first: 5, last: 5 })).toThrow();
    expect(() => normalizePaginationArgs({ after: 'a', before: 'b' })).toThrow();
    expect(() => normalizePaginationArgs({ first: 0 })).toThrow();
    expect(() => normalizePaginationArgs({ first: 101 })).toThrow();
    expect(() => normalizePaginationArgs({ after: 'not a cursor!' })).toThrow();
  });

  it('builds forward pages with accurate next/previous metadata', () => {
    const firstPage = createConnection(data, { first: 2 }, getCursor);
    expect(ids(firstPage)).toEqual(['1', '2']);
    expect(firstPage.totalCount).toBe(5);
    expect(firstPage.pageInfo).toMatchObject({
      hasNextPage: true,
      hasPreviousPage: false,
      startCursor: encodeCursor('1'),
      endCursor: encodeCursor('2'),
    });

    const secondPage = createConnection(
      data,
      { first: 2, after: firstPage.pageInfo.endCursor ?? undefined },
      getCursor
    );
    expect(ids(secondPage)).toEqual(['3', '4']);
    expect(secondPage.pageInfo).toMatchObject({
      hasNextPage: true,
      hasPreviousPage: true,
      startCursor: encodeCursor('3'),
      endCursor: encodeCursor('4'),
    });

    const lastPage = createConnection(
      data,
      { first: 2, after: secondPage.pageInfo.endCursor ?? undefined },
      getCursor
    );
    expect(ids(lastPage)).toEqual(['5']);
    expect(lastPage.pageInfo.hasNextPage).toBe(false);
    expect(lastPage.pageInfo.hasPreviousPage).toBe(true);
  });

  it('builds backward pages with last/before and accurate metadata', () => {
    const lastPage = createConnection(data, { last: 2 }, getCursor);
    expect(ids(lastPage)).toEqual(['4', '5']);
    expect(lastPage.pageInfo.hasNextPage).toBe(false);
    expect(lastPage.pageInfo.hasPreviousPage).toBe(true);

    const beforePage = createConnection(
      data,
      { last: 2, before: encodeCursor('4') },
      getCursor
    );
    expect(ids(beforePage)).toEqual(['2', '3']);
    expect(beforePage.pageInfo.hasNextPage).toBe(true);
    expect(beforePage.pageInfo.hasPreviousPage).toBe(true);
  });

  it('rejects cursors that are not present in the dataset', () => {
    expect(() =>
      createConnection(data, { first: 2, after: encodeCursor('999') }, getCursor)
    ).toThrow(/Invalid after cursor/);
    expect(() =>
      createConnection(data, { last: 2, before: encodeCursor('999') }, getCursor)
    ).toThrow(/Invalid before cursor/);
  });
});
