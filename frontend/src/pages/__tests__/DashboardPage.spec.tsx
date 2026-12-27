import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '../../contexts/ThemeContext';
import { DashboardPage } from '../DashboardPage';

const { useDashboardDataMock, useDataFreshnessMock } = vi.hoisted(() => ({
  useDashboardDataMock: vi.fn(),
  useDataFreshnessMock: vi.fn(),
}));

vi.mock('../../hooks/useDashboardData', () => ({
  useDashboardData: useDashboardDataMock,
}));
vi.mock('../../hooks/useDataFreshness', () => ({
  useDataFreshness: useDataFreshnessMock,
}));
vi.mock('../../hooks/useKeyboardShortcuts', () => ({
  useKeyboardShortcuts: vi.fn(),
}));
vi.mock('../../components/TransactionsChart', () => ({
  TransactionsChart: () => null,
}));
vi.mock('../../components/NetworkComparisonChart', () => ({
  NetworkComparisonChart: () => null,
}));
vi.mock('../../components/ExportControls', () => ({
  ExportControls: () => null,
}));
vi.mock('../../components/LanguageSwitcher', () => ({
  LanguageSwitcher: () => null,
}));
vi.mock('../../components/DashboardFreshnessIndicator', () => ({
  DashboardFreshnessIndicator: () => null,
}));
vi.mock('../../components/Breadcrumbs', () => ({
  Breadcrumbs: () => null,
}));
vi.mock('../../components/LedgersList', () => ({
  LedgersList: () => null,
}));
vi.mock('../../components/TransactionsList', () => ({
  TransactionsList: () => null,
}));
vi.mock('../../components/AccountComparisonView', () => ({
  AccountComparisonView: () => null,
}));
vi.mock('../../components/AccountExplorer', () => ({
  AccountExplorer: () => null,
}));
vi.mock('../../components/AccountDetailView', () => ({
  AccountDetailView: () => null,
}));
vi.mock('../../components/OnboardingTour', () => ({
  OnboardingTour: () => null,
  hasCompletedOnboarding: () => true,
}));

beforeEach(() => {
  useDashboardDataMock.mockReset();
  useDataFreshnessMock.mockReset();
  useDashboardDataMock.mockReturnValue({
    data: {
      network: 'testnet',
      totalLedgers: 100,
      totalTransactions: 200,
      totalOperations: 300,
      totalAccounts: 40,
      totalAssets: 5,
      activeAccounts24h: 10,
      volume24h: '1234.50',
      averageFee24h: 100,
      successRate24h: 99.5,
      latestLedger: 12345,
      latestLedgerTime: '2026-01-01T00:00:00Z',
    },
    loading: false,
    error: null,
    retry: vi.fn(),
  });
  useDataFreshnessMock.mockReturnValue({
    data: {
      ledgersLastUpdated: '2026-01-01T00:00:00Z',
      transactionsLastUpdated: '2026-01-01T00:00:00Z',
      operationsLastUpdated: null,
      dashboardLastUpdated: null,
    },
    loading: false,
    error: null,
  });
});

afterEach(() => {
  document.documentElement.removeAttribute('data-theme');
  document.documentElement.removeAttribute('data-contrast');
  document.documentElement.style.removeProperty('color-scheme');
});

describe('DashboardPage keyboard navigation', () => {
  it('keeps read-only metric cards out of the tab order', () => {
    const { container } = render(
      <ThemeProvider>
        <DashboardPage />
      </ThemeProvider>
    );

    const metricCards = container.querySelectorAll('article.card[data-readonly="true"]');
    expect(metricCards).toHaveLength(8);
    metricCards.forEach((card) => {
      expect(card).not.toHaveAttribute('tabindex');
    });
  });

  it('activates dashboard tabs with Enter and Space', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <DashboardPage />
      </ThemeProvider>
    );

    const ledgersTab = screen.getByRole('tab', { name: /Ledgers/ });
    ledgersTab.focus();
    await user.keyboard('{Enter}');
    expect(ledgersTab).toHaveAttribute('aria-selected', 'true');

    const transactionsTab = screen.getByRole('tab', { name: /Transactions/ });
    transactionsTab.focus();
    await user.keyboard(' ');
    expect(transactionsTab).toHaveAttribute('aria-selected', 'true');
  });
});
