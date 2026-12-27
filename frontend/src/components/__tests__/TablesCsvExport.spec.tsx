import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LedgersList } from '../LedgersList';
import { TransactionsList } from '../TransactionsList';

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

vi.mock('../../hooks/useLedgerAddedSubscription', () => ({
  useLedgerAddedSubscription: vi.fn(),
}));

vi.mock('../../hooks/useDataFreshness', () => ({
  useDataFreshness: () => ({ data: null, loading: false, error: null }),
}));

vi.mock('../TransactionDetailModal', () => ({
  TransactionDetailModal: () => null,
}));

beforeEach(() => {
  useQueryMock.mockReset();
  exportToCSVMock.mockReset();
  exportToCSVMock.mockResolvedValue(undefined);
});

describe('table CSV exports', () => {
  it('exports the visible ledger rows', async () => {
    useQueryMock.mockReturnValue({
      data: {
        ledgers: {
          edges: [
            {
              cursor: 'cursor-1',
              node: {
                id: 'ledger-1',
                sequence: 42,
                successfulTransactionCount: 3,
                failedTransactionCount: 1,
                operationCount: 7,
                closedAt: '2026-01-01T00:00:00Z',
              },
            },
          ],
          pageInfo: { hasNextPage: false, endCursor: null },
          totalCount: 1,
        },
      },
      loading: false,
      error: undefined,
      refetch: vi.fn(),
    });

    const user = userEvent.setup();
    render(<LedgersList />);
    await user.click(screen.getByRole('button', { name: 'Export CSV' }));

    await waitFor(() => {
      expect(exportToCSVMock).toHaveBeenCalledWith(
        [
          {
            sequence: 42,
            successfulTransactionCount: 3,
            failedTransactionCount: 1,
            operationCount: 7,
            closedAt: '2026-01-01T00:00:00Z',
          },
        ],
        'ledgers'
      );
    });
  });

  it('exports the visible transaction rows', async () => {
    const hash = 'a'.repeat(64);
    const sourceAccount = `G${'A'.repeat(55)}`;
    useQueryMock.mockReturnValue({
      data: {
        transactions: {
          edges: [
            {
              cursor: 'cursor-1',
              node: {
                id: 'tx-1',
                hash,
                successful: true,
                ledger: 42,
                createdAt: '2026-01-01T00:00:00Z',
                sourceAccount,
                feeCharged: 100,
                operationCount: 2,
              },
            },
          ],
          pageInfo: { hasNextPage: false, endCursor: null },
          totalCount: 1,
        },
      },
      loading: false,
      error: undefined,
      refetch: vi.fn(),
    });

    const user = userEvent.setup();
    render(<TransactionsList />);
    await user.click(screen.getByRole('button', { name: 'Export CSV' }));

    await waitFor(() => {
      expect(exportToCSVMock).toHaveBeenCalledWith(
        [
          {
            id: 'tx-1',
            hash,
            successful: true,
            ledger: 42,
            createdAt: '2026-01-01T00:00:00Z',
            sourceAccount,
            feeCharged: 100,
            operationCount: 2,
          },
        ],
        'transactions'
      );
    });
  });
});
