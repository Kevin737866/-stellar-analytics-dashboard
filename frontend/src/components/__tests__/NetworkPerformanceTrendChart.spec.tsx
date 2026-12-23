import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { NetworkPerformanceTrendChart } from '../NetworkPerformanceTrendChart';
import {
  fetchHorizonNetworkMetrics,
  type HorizonMetricPoint,
} from '../../utils/fetchHorizonNetworkMetrics';

vi.mock('../../utils/fetchHorizonNetworkMetrics', () => ({
  fetchHorizonNetworkMetrics: vi.fn(),
}));

const mockFetchHorizonNetworkMetrics = vi.mocked(fetchHorizonNetworkMetrics);

const mainnetPoint: HorizonMetricPoint = {
  timestamp: '2026-12-22T10:00:00.000Z',
  transactionCount: 1000,
  operationCount: 2500,
  averageFee: 120,
  averageCloseTime: 5,
  successRate: 99,
};

const testnetPoint: HorizonMetricPoint = {
  timestamp: '2026-12-22T10:00:00.000Z',
  transactionCount: 250,
  operationCount: 600,
  averageFee: 100,
  averageCloseTime: 6,
  successRate: 98,
};

describe('NetworkPerformanceTrendChart (#306)', () => {
  beforeEach(() => {
    mockFetchHorizonNetworkMetrics.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it('shows a loading state while fetching both networks', () => {
    mockFetchHorizonNetworkMetrics.mockReturnValue(new Promise(() => undefined));

    render(<NetworkPerformanceTrendChart />);

    const loadingRegion = screen.getByLabelText('Loading network performance trends');
    expect(loadingRegion).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByText('Network Performance Trends')).toBeInTheDocument();
    expect(mockFetchHorizonNetworkMetrics).toHaveBeenCalledWith(
      'mainnet',
      expect.objectContaining({ startTime: expect.any(String), endTime: expect.any(String) }),
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
    expect(mockFetchHorizonNetworkMetrics).toHaveBeenCalledWith(
      'testnet',
      expect.any(Object),
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
  });

  it('renders transaction volume, close time, and fee trends for both networks', async () => {
    mockFetchHorizonNetworkMetrics.mockImplementation((network) =>
      Promise.resolve(network === 'mainnet' ? [mainnetPoint] : [testnetPoint])
    );

    render(<NetworkPerformanceTrendChart />);

    expect(await screen.findByTestId('network-performance-trend-chart')).toBeInTheDocument();
    expect(screen.getByText('Transaction Volume')).toBeInTheDocument();
    expect(screen.getByText('Ledger Close Time')).toBeInTheDocument();
    expect(screen.getByText('Fee Trend')).toBeInTheDocument();

    expect(
      screen.getByTestId('network-performance-bar-mainnet-transactionCount-0')
    ).toHaveAttribute('data-value', '1000');
    expect(
      screen.getByTestId('network-performance-bar-testnet-averageCloseTime-0')
    ).toHaveAttribute('data-value', '6');
    expect(
      screen.getByTestId('network-performance-bar-mainnet-averageFee-0')
    ).toHaveAttribute('data-value', '120');
    expect(screen.getByText('1,000')).toBeInTheDocument();
    expect(screen.getByText('6.0 s')).toBeInTheDocument();
    expect(screen.getByText('120 stroops')).toBeInTheDocument();
  });

  it('renders an empty state when Horizon returns no ledgers', async () => {
    mockFetchHorizonNetworkMetrics.mockResolvedValue([]);

    render(<NetworkPerformanceTrendChart />);

    expect(
      await screen.findByText('No data available yet. The indexer may still be syncing.')
    ).toBeInTheDocument();
  });

  it('renders an error state and retries the fetch', async () => {
    mockFetchHorizonNetworkMetrics
      .mockRejectedValueOnce(new Error('Horizon unavailable'))
      .mockRejectedValueOnce(new Error('Horizon unavailable'))
      .mockResolvedValue([]);

    render(<NetworkPerformanceTrendChart />);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Horizon unavailable');
    expect(mockFetchHorizonNetworkMetrics).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    await waitFor(() => expect(mockFetchHorizonNetworkMetrics).toHaveBeenCalledTimes(4));
    expect(
      await screen.findByText('No data available yet. The indexer may still be syncing.')
    ).toBeInTheDocument();
  });

  it('refreshes data when the refresh button is clicked', async () => {
    mockFetchHorizonNetworkMetrics.mockResolvedValue([mainnetPoint]);

    render(<NetworkPerformanceTrendChart />);
    await screen.findByTestId('network-performance-trend-chart');

    fireEvent.click(screen.getByRole('button', { name: 'Refresh chart' }));

    await waitFor(() => expect(mockFetchHorizonNetworkMetrics).toHaveBeenCalledTimes(4));
  });
});
