import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { DashboardFreshnessIndicator } from '../DashboardFreshnessIndicator';
import { DataFreshnessIndicator } from '../DataFreshnessIndicator';

vi.mock('react-i18next', () => {
  const translations: Record<string, string> = {
    'freshness.indexerFreshness': 'Indexer freshness',
    'freshness.ledgers': 'Ledgers',
    'freshness.transactions': 'Transactions',
    'freshness.noData': 'No data yet',
    'freshness.justNow': 'Just now',
  };

  return {
    useTranslation: () => ({
      t: (key: string, options?: { count?: number }) => {
        const count = options?.count ?? 0;
        if (key === 'freshness.minutesAgo') {
          return `${count} ${count === 1 ? 'min' : 'mins'} ago`;
        }
        if (key === 'freshness.hoursAgo') {
          return `${count} ${count === 1 ? 'hour' : 'hours'} ago`;
        }
        if (key === 'freshness.daysAgo') {
          return `${count} ${count === 1 ? 'day' : 'days'} ago`;
        }
        return translations[key] ?? key;
      },
    }),
  };
});

const NOW = new Date('2026-01-01T12:00:00.000Z');

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('DashboardFreshnessIndicator', () => {
  it('shows how recently ledgers and transactions were ingested', () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);

    render(
      <DashboardFreshnessIndicator
        ledgersLastUpdated={new Date(NOW.getTime() - 2 * 60_000).toISOString()}
        transactionsLastUpdated={new Date(NOW.getTime() - 3 * 60 * 60_000).toISOString()}
      />
    );

    const indicator = screen.getByRole('group', { name: 'Indexer freshness' });
    expect(indicator).toHaveTextContent('Ledgers: 2 mins ago');
    expect(indicator).toHaveTextContent('Transactions: 3 hours ago');
    expect(indicator.querySelector('[data-freshness="fresh"]')).toBeInTheDocument();
    expect(indicator.querySelector('[data-freshness="very-stale"]')).toBeInTheDocument();
  });

  it('renders an explicit no-data state for missing ingestion timestamps', () => {
    render(
      <DashboardFreshnessIndicator
        ledgersLastUpdated={null}
        transactionsLastUpdated={null}
      />
    );

    expect(screen.getByText('Ledgers: No data yet')).toBeInTheDocument();
    expect(screen.getByText('Transactions: No data yet')).toBeInTheDocument();
    expect(document.querySelector('[data-freshness]')).not.toBeInTheDocument();
  });
});

describe('DataFreshnessIndicator', () => {
  it('keeps the relative freshness label live while mounted', () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);

    render(
      <DataFreshnessIndicator
        lastUpdated={new Date(NOW.getTime() - 20_000).toISOString()}
        label="Ledgers"
      />
    );

    expect(screen.getByText('Just now')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(60_000);
    });

    expect(screen.getByText('1 min ago')).toBeInTheDocument();
    expect(document.querySelector('[data-freshness="fresh"]')).toBeInTheDocument();
  });

  it('does not render an invalid timestamp', () => {
    const { container } = render(<DataFreshnessIndicator lastUpdated="not-a-date" />);

    expect(container).toBeEmptyDOMElement();
  });
});
