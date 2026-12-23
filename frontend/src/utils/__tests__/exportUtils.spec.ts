import { afterEach, describe, expect, it, vi } from 'vitest';
import { arrayToCSV, exportToCSV } from '../exportUtils';

const originalCreateObjectURL = URL.createObjectURL;
const originalRevokeObjectURL = URL.revokeObjectURL;

afterEach(() => {
  vi.restoreAllMocks();

  if (originalCreateObjectURL) {
    URL.createObjectURL = originalCreateObjectURL;
  } else {
    delete (URL as any).createObjectURL;
  }

  if (originalRevokeObjectURL) {
    URL.revokeObjectURL = originalRevokeObjectURL;
  } else {
    delete (URL as any).revokeObjectURL;
  }
});

describe('arrayToCSV', () => {
  it('returns an empty string for empty data', () => {
    expect(arrayToCSV([])).toBe('');
  });

  it('uses the union of row keys and escapes commas, quotes, and newlines', () => {
    const csv = arrayToCSV([
      { sequence: 1, note: 'hello, "world"' },
      { sequence: 2, note: 'line1\nline2', successful: true },
    ]);

    expect(csv).toBe(
      'sequence,note,successful\n1,"hello, ""world""",\n2,"line1\nline2",true'
    );
  });

  it('renders null and undefined values as empty fields', () => {
    const csv = arrayToCSV([{ a: null, b: undefined, c: 0, d: false }]);

    expect(csv).toBe('a,b,c,d\n,,0,false');
  });
});

describe('exportToCSV', () => {
  it('downloads a UTF-8 CSV with the requested filename and reports progress', async () => {
    const createObjectURL = vi.fn((_blob: Blob) => 'blob:test-url');
    const revokeObjectURL = vi.fn((_url: string) => undefined);
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: createObjectURL,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: revokeObjectURL,
    });

    let downloadedFilename = '';
    let downloadedHref = '';
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {
        const link = document.querySelector<HTMLAnchorElement>('a[download="ledgers.csv"]');
        downloadedFilename = link?.download ?? '';
        downloadedHref = link?.getAttribute('href') ?? '';
      });
    const onProgress = vi.fn((_progress: number) => undefined);

    await exportToCSV([{ sequence: 1, closedAt: '2026-01-01T00:00:00Z' }], 'ledgers', onProgress);

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(createObjectURL.mock.calls[0][0].type).toBe('text/csv;charset=utf-8;');
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(downloadedFilename).toBe('ledgers.csv');
    expect(downloadedHref).toBe('blob:test-url');
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:test-url');
    expect(onProgress.mock.calls.map(([progress]) => progress)).toEqual([10, 50, 80, 100]);
  });
});
