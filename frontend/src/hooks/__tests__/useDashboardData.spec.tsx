import { describe, expect, it, vi } from 'vitest';
import { MockedProvider } from '@apollo/client/testing';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { STATS_QUERY } from '../../graphql/queries';
import { useDashboardData } from '../useDashboardData';

vi.mock('../useLedgerAddedSubscription', () => ({
  useLedgerAddedSubscription: () => ({}),
}));

let mocks: any[] = [];

function wrapper({ children }: { children: ReactNode }) {
  return <MockedProvider mocks={mocks}>{children}</MockedProvider>;
}

function renderDashboardHook(providerMocks: any[]) {
  mocks = providerMocks;
  return renderHook(() => useDashboardData(), { wrapper });
}

describe('useDashboardData', () => {
  it('returns null data plus the error when the first fetch fails', async () => {
    const { result } = renderDashboardHook([
      { request: { query: STATS_QUERY }, error: new Error('Failed to fetch') },
    ]);

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.data).toBeNull();
    expect(result.current.error).not.toBeNull();
  });

  it('maps stats from the API response', async () => {
    const { result } = renderDashboardHook([
      {
        request: { query: STATS_QUERY },
        result: {
          data: {
            stats: {
              __typename: 'NetworkStats',
              totalLedgers: 120,
              totalTransactions: 340,
              totalOperations: 560,
              totalAccounts: 78,
              totalAssets: 9,
              activeAccounts24h: 12,
              volume24h: '1000.5',
              averageFee24h: 100,
              successRate24h: 99.1,
              latestLedger: 120,
              latestLedgerTime: '2026-12-17T10:00:00.000Z',
            },
          },
        },
      },
    ]);

    await waitFor(() => expect(result.current.data).not.toBeNull());

    expect(result.current.data).toMatchObject({
      totalLedgers: 120,
      totalTransactions: 340,
      volume24h: '1000.5',
      latestLedger: 120,
    });
    expect(result.current.error).toBeNull();
  });
});
