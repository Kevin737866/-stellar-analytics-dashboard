import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TransactionsChart } from '../TransactionsChart';

const { useQueryMock, exportToCSVMock } = vi.hoisted(() => ({
  useQueryMock: vi.fn(),
  exportToCSVMock: vi.fn(),
}));

vi.mock('@apollo/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@apollo/client')>();
  return { ...actual, useQuery: useQueryMock };
});

vi.mock('../../utils/exportUtils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../utils/exportUtils')>();
  return { ...actual, exportToCSV: exportToCSVMock };
});

beforeEach(() => {
  useQueryMock.mockReset();
  exportToCSVMock.mockReset();
  exportToCSVMock.mockResolvedValue(undefined);
  useQueryMock.mockReturnValue({
    data: {
      networkMetrics: [
        {
          timestamp: '2026-01-01T00:00:00Z',
          transactionCount: 10,
          operationCount: 30,
          averageFee: 100,
          successRate: 99,
        },
        {
          timestamp: '2026-01-01T01:00:00Z',
          transactionCount: 20,
          operationCount: 60,
          averageFee: 120,
          successRate: 98,
        },
      ],
    },
    loading: false,
    error: undefined,
    refetch: vi.fn(),
  });
});

describe('TransactionsChart CSV export', () => {
  it('exports historical and forecast metric rows', async () => {
    const user = userEvent.setup();
    render(<TransactionsChart />);

    await user.click(screen.getByRole('button', { name: 'Export CSV' }));

    await waitFor(() => {
      expect(exportToCSVMock).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({
            timestamp: '2026-01-01T00:00:00Z',
            transactionCount: 10,
            operationCount: 30,
            averageFee: 100,
            successRate: 99,
            isForecast: false,
          }),
        ]),
        'transaction-metrics'
      );
    });

    const exportedRows = exportToCSVMock.mock.calls[0][0] as Array<Record<string, unknown>>;
    expect(exportedRows).toHaveLength(5);
    expect(exportedRows.some((row) => row.isForecast === true)).toBe(true);
  });
});
