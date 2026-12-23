/**
 * DashboardPage (issue #49)
 *
 * Replaces stub data with real API calls via useDashboardData.
 * Handles loading states, API errors, and retry logic.
 * Now includes paginated list views for ledgers and transactions.
 * Includes data freshness indicators (issue #242).
 */
import { TransactionsChart } from '../components/TransactionsChart';
import { NetworkComparisonChart } from '../components/NetworkComparisonChart';
import { NetworkPerformanceTrendChart } from '../components/NetworkPerformanceTrendChart';
import { ExportControls } from '../components/ExportControls';
import { ThemeToggle } from '../components/ThemeToggle';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { useDashboardData } from '../hooks/useDashboardData';
import { useDataFreshness } from '../hooks/useDataFreshness';
import { DashboardFreshnessIndicator } from '../components/DashboardFreshnessIndicator';
import { statsToArray } from '../utils/exportUtils';
import { LedgersList } from '../components/LedgersList';
import { TransactionsList } from '../components/TransactionsList';
import { CardSkeleton } from '../components/Skeleton';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Breadcrumbs } from '../components/Breadcrumbs';
import { NetworkStatusIndicator } from '../components/NetworkStatusIndicator';
import { AccountComparisonView } from '../components/AccountComparisonView';
import { AccountExplorer } from '../components/AccountExplorer';
import { AccountDetailView } from '../components/AccountDetailView';
import { ContrastToggle } from '../components/ContrastToggle';
import { OnboardingTour, hasCompletedOnboarding } from '../components/OnboardingTour';
import { TransientErrorNotice } from '../components/TransientErrorNotice';
import { useTheme } from '../contexts/ThemeContext';
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts';

type DashboardTab = 'dashboard' | 'ledgers' | 'transactions' | 'comparison' | 'accounts';

export function DashboardPage() {
  const { data, loading, error, retry } = useDashboardData();
  const { data: freshnessData } = useDataFreshness();
  const [activeTab, setActiveTab] = useState<DashboardTab>('dashboard');
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [tourOpen, setTourOpen] = useState(() => !hasCompletedOnboarding());
  // Issue #230: chart drill-down — clicking a bar in TransactionsChart jumps
  // to the Transactions tab pre-filtered to that bar's time bucket.
  const [drillDownRange, setDrillDownRange] = useState<{ startTime: string; endTime: string } | null>(
    null
  );
  const { t } = useTranslation();
  const { toggleTheme } = useTheme();

  useKeyboardShortcuts({
    onDashboard: () => setActiveTab('dashboard'),
    onLedgers: () => setActiveTab('ledgers'),
    onTransactions: () => setActiveTab('transactions'),
    onAccounts: () => setActiveTab('accounts'),
    onRefresh: () => retry(),
    onToggleTheme: () => toggleTheme(),
  });

  const openAccountDetails = (accountId: string) => {
    setSelectedAccountId(accountId);
    setActiveTab('accounts');
  };

  const handleChartDrillDown = (range: { startTime: string; endTime: string }) => {
    setDrillDownRange(range);
    setActiveTab('transactions');
  };

  // ── Loading state ──────────────────────────────────────────────────────────
  if (loading && !data) {
    return (
      <main className="app">
        <h1>{t('app.title')}</h1>
        <CardSkeleton count={8} />
      </main>
    );
  }

  // ── Error state ────────────────────────────────────────────────────────────
  // Issue #317: a transient fetch failure gets a retry button plus recovery
  // guidance instead of a dead end.
  if (error && !data) {
    return (
      <main className="app">
        <h1>{t('app.title')}</h1>
        <TransientErrorNotice error={error} onRetry={retry} retrying={loading} />
      </main>
    );
  }

  // ── Empty response (no data, no error) ─────────────────────────────────────
  if (!data) {
    return (
      <main className="app">
        <h1>{t('app.title')}</h1>
        <CardSkeleton count={8} />
      </main>
    );
  }

  // ── Data state ─────────────────────────────────────────────────────────────
  const stats = data;

  const metrics = [
    { label: t('metrics.totalLedgers'), value: stats.totalLedgers.toLocaleString() },
    { label: t('metrics.totalTransactions'), value: stats.totalTransactions.toLocaleString() },
    { label: t('metrics.totalOperations'), value: stats.totalOperations.toLocaleString() },
    { label: t('metrics.totalAccounts'), value: stats.totalAccounts.toLocaleString() },
    { label: t('metrics.activeAccounts24h'), value: stats.activeAccounts24h.toLocaleString() },
    { label: t('metrics.volume24h'), value: stats.volume24h },
    { label: t('metrics.avgFee24h'), value: `${stats.averageFee24h.toFixed(0)} str` },
    { label: t('metrics.successRate24h'), value: `${stats.successRate24h.toFixed(1)}%` },
  ];

  return (
    <main className="app">
      <header
        className="dashboard-header"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '24px',
        }}
      >
        <div>
          <h1 style={{ margin: 0 }}>{t('app.title')}</h1>
          <p style={{ margin: '4px 0 0', color: 'var(--color-text-secondary)', fontSize: '14px' }}>
            {t('app.network')}:{' '}
            <strong style={{ textTransform: 'capitalize' }}>{stats.network}</strong>
            {stats.latestLedger !== null && (
              <>
                {' '}
                &nbsp;·&nbsp; {t('app.latestLedger')}: <strong>#{stats.latestLedger}</strong>
              </>
            )}
          </p>
        </div>

        <div
          className="dashboard-header-controls"
          data-tour="header-controls"
          style={{ display: 'flex', alignItems: 'center', gap: '16px' }}
        >
          {/* Language switcher */}
          <LanguageSwitcher />

          {/* Theme toggle */}
          <ThemeToggle />

          {/* High contrast accessibility mode (issue #315) */}
          <ContrastToggle />

          {/* Onboarding tour (issue #316) */}
          <button
            type="button"
            onClick={() => setTourOpen(true)}
            aria-label={t('onboarding.startTour')}
            title={t('onboarding.startTour')}
            style={{
              background: 'var(--color-card-background)',
              border: '1px solid var(--color-border)',
              borderRadius: '8px',
              padding: '8px 10px',
              cursor: 'pointer',
              fontSize: '12px',
              fontWeight: 600,
              color: 'var(--color-text-primary)',
            }}
          >
            ?
          </button>

          {/* Live indexer freshness (issue #309) */}
          <DashboardFreshnessIndicator
            ledgersLastUpdated={freshnessData?.ledgersLastUpdated ?? null}
            transactionsLastUpdated={freshnessData?.transactionsLastUpdated ?? null}
          />

          {/* Export controls for dashboard metrics */}
          <ExportControls
            data={statsToArray(stats)}
            baseFilename="dashboard-metrics"
            disabled={loading}
            stats={stats}
          />

          {/* Soft refresh indicator while polling */}
          {loading && (
            <span
              aria-label="Refreshing data"
              style={{ fontSize: '12px', color: 'var(--color-text-tertiary)' }}
            >
              ↻ {t('app.refreshing')}
            </span>
          )}
        </div>
      </header>

      {/* Issue #317: keep stale data visible, but offer a retry when the last
          refresh failed. */}
      {error && (
        <TransientErrorNotice
          error={error}
          onRetry={retry}
          retrying={loading}
          variant="inline"
        />
      )}

      {/* Breadcrumbs Navigation */}
      <Breadcrumbs
        activeTab={activeTab}
        onNavigate={(tab) => {
          setActiveTab(tab);
          if (tab !== 'accounts') {
            setSelectedAccountId(null);
          }
          if (tab !== 'transactions') {
            setDrillDownRange(null);
          }
        }}
        drillDownRange={drillDownRange}
        onClearFilter={() => setDrillDownRange(null)}
        accountId={activeTab === 'accounts' ? selectedAccountId : null}
        onClearAccount={() => setSelectedAccountId(null)}
      />

      {/* Tab Navigation */}
      <div
        className="tabs-nav-wrapper"
        data-tour="tabs"
        style={{ marginBottom: '24px', borderBottom: '1px solid var(--color-border-light)' }}
      >
        <div className="tabs-nav" role="tablist" style={{ display: 'flex', gap: '24px' }}>
          <button
            type="button"
            className="dashboard-tab"
            role="tab"
            aria-selected={activeTab === 'dashboard'}
            onClick={() => setActiveTab('dashboard')}
            style={{
              padding: '8px 0',
              border: 'none',
              background: 'transparent',
              borderBottom:
                activeTab === 'dashboard'
                  ? '2px solid var(--color-primary)'
                  : '2px solid transparent',
              cursor: 'pointer',
              fontSize: '14px',
              fontWeight: activeTab === 'dashboard' ? 600 : 400,
              color: activeTab === 'dashboard' ? 'var(--color-primary)' : 'var(--color-text-secondary)',
            }}
          >
            {t('tabs.dashboard')}{' '}
            <kbd style={{
              fontSize: '10px',
              opacity: 0.8,
              background: 'var(--color-input-disabled)',
              border: '1px solid var(--color-border)',
              borderRadius: '3px',
              padding: '1px 3px',
              marginLeft: '4px',
              fontFamily: 'monospace'
            }}>Alt+1</kbd>
          </button>
          <button
            type="button"
            className="dashboard-tab"
            role="tab"
            aria-selected={activeTab === 'ledgers'}
            onClick={() => setActiveTab('ledgers')}
            style={{
              padding: '8px 0',
              border: 'none',
              background: 'transparent',
              borderBottom:
                activeTab === 'ledgers'
                  ? '2px solid var(--color-primary)'
                  : '2px solid transparent',
              cursor: 'pointer',
              fontSize: '14px',
              fontWeight: activeTab === 'ledgers' ? 600 : 400,
              color: activeTab === 'ledgers' ? 'var(--color-primary)' : 'var(--color-text-secondary)',
            }}
          >
            {t('tabs.ledgers')}{' '}
            <kbd style={{
              fontSize: '10px',
              opacity: 0.8,
              background: 'var(--color-input-disabled)',
              border: '1px solid var(--color-border)',
              borderRadius: '3px',
              padding: '1px 3px',
              marginLeft: '4px',
              fontFamily: 'monospace'
            }}>Alt+2</kbd>
          </button>
          <button
            type="button"
            className="dashboard-tab"
            role="tab"
            aria-selected={activeTab === 'transactions'}
            onClick={() => setActiveTab('transactions')}
            style={{
              padding: '8px 0',
              border: 'none',
              background: 'transparent',
              borderBottom:
                activeTab === 'transactions'
                  ? '2px solid var(--color-primary)'
                  : '2px solid transparent',
              cursor: 'pointer',
              fontSize: '14px',
              fontWeight: activeTab === 'transactions' ? 600 : 400,
              color: activeTab === 'transactions' ? 'var(--color-primary)' : 'var(--color-text-secondary)',
            }}
          >
            {t('tabs.transactions')}{' '}
            <kbd style={{
              fontSize: '10px',
              opacity: 0.8,
              background: 'var(--color-input-disabled)',
              border: '1px solid var(--color-border)',
              borderRadius: '3px',
              padding: '1px 3px',
              marginLeft: '4px',
              fontFamily: 'monospace'
            }}>Alt+3</kbd>
          </button>
          <button
            type="button"
            className="dashboard-tab"
            role="tab"
            aria-selected={activeTab === 'comparison'}
            onClick={() => setActiveTab('comparison')}
            style={{
              padding: '8px 0',
              border: 'none',
              background: 'transparent',
              borderBottom:
                activeTab === 'comparison'
                  ? '2px solid var(--color-primary)'
                  : '2px solid transparent',
              cursor: 'pointer',
              fontSize: '14px',
              fontWeight: activeTab === 'comparison' ? 600 : 400,
              color: activeTab === 'comparison' ? 'var(--color-primary)' : 'var(--color-text-secondary)',
            }}
          >
            {t('tabs.comparison')}
          </button>
          <button
            type="button"
            className="dashboard-tab"
            role="tab"
            aria-selected={activeTab === 'accounts'}
            onClick={() => setActiveTab('accounts')}
            data-tour="accounts-tab"
            style={{
              padding: '8px 0',
              border: 'none',
              background: 'transparent',
              borderBottom:
                activeTab === 'accounts'
                  ? '2px solid var(--color-primary)'
                  : '2px solid transparent',
              cursor: 'pointer',
              fontSize: '14px',
              fontWeight: activeTab === 'accounts' ? 600 : 400,
              color: activeTab === 'accounts' ? 'var(--color-primary)' : 'var(--color-text-secondary)',
            }}
          >
            {t('tabs.accounts')}{' '}
            <kbd style={{
              fontSize: '10px',
              opacity: 0.8,
              background: 'var(--color-input-disabled)',
              border: '1px solid var(--color-border)',
              borderRadius: '3px',
              padding: '1px 3px',
              marginLeft: '4px',
              fontFamily: 'monospace'
            }}>Alt+4</kbd>
          </button>
        </div>
      </div>

      {/* Soft error banner (partial data available) */}
      {error && data && (
        <div
          role="alert"
          style={{
            background: 'var(--color-warning-bg)',
            border: '1px solid var(--color-warning-border)',
            borderRadius: '8px',
            padding: '10px 16px',
            marginBottom: '16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '13px',
          }}
        >
          <span style={{ color: 'var(--color-warning-text)' }}>
            {t('errors.couldNotRefresh')}: {error.message}
          </span>
          <button
            type="button"
            onClick={retry}
            title={`${t('app.retry')} (Alt+r)`}
            style={{
              background: 'transparent',
              border: '1px solid var(--color-warning-border)',
              borderRadius: '6px',
              padding: '4px 10px',
              cursor: 'pointer',
              color: 'var(--color-warning-text)',
              fontSize: '12px',
            }}
          >
            {t('app.retry')}
          </button>
        </div>
      )}

      {/* Tab Content — panel order/visibility driven by useDashboardLayout (issue #231) */}
      {activeTab === 'dashboard' && (
        <>
          <div className="grid" data-tour="metrics">
            {metrics.map(({ label, value }) => (
              <article key={label} className="card" data-readonly="true">
                <h3
                  style={{
                    margin: '0 0 8px',
                    fontSize: '12px',
                    fontWeight: 600,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    color: 'var(--color-text-secondary)',
                  }}
                >
                  {label}
                </h3>
                <p
                  style={{
                    margin: 0,
                    fontSize: '24px',
                    fontWeight: 700,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {value}
                </p>
              </article>
            ))}
          </div>

          <div className="grid" data-tour="transactions-chart" style={{ marginTop: '24px' }}>
            <TransactionsChart onDrillDown={handleChartDrillDown} />
          </div>

          <div className="grid" data-tour="network-comparison" style={{ marginTop: '24px' }}>
            <NetworkComparisonChart />
          </div>

          <div className="grid" data-tour="network-performance" style={{ marginTop: '24px' }}>
            <NetworkPerformanceTrendChart />
          </div>
        </>
      )}

      {activeTab === 'ledgers' && <LedgersList />}

      {activeTab === 'transactions' && (
        <TransactionsList
          initialTimeRange={drillDownRange}
          onClearTimeRange={() => setDrillDownRange(null)}
          onAccountClick={openAccountDetails}
        />
      )}

      {activeTab === 'comparison' && (
        <AccountComparisonView onViewAccount={openAccountDetails} />
      )}

      {activeTab === 'accounts' &&
        (selectedAccountId ? (
          <AccountDetailView
            accountId={selectedAccountId}
            onBack={() => setSelectedAccountId(null)}
          />
        ) : (
          <AccountExplorer onSelect={openAccountDetails} />
        ))}

      <OnboardingTour open={tourOpen} onClose={() => setTourOpen(false)} />
    </main>
  );
}
