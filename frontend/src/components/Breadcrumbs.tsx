import { useTranslation } from 'react-i18next';

type BreadcrumbTab = 'dashboard' | 'ledgers' | 'transactions' | 'comparison' | 'accounts';

interface BreadcrumbsProps {
  activeTab: BreadcrumbTab;
  onNavigate: (tab: BreadcrumbTab) => void;
  drillDownRange: { startTime: string; endTime: string } | null;
  onClearFilter?: () => void;
  accountId?: string | null;
  onClearAccount?: () => void;
}

export function Breadcrumbs({
  activeTab,
  onNavigate,
  drillDownRange,
  onClearFilter,
  accountId,
  onClearAccount,
}: BreadcrumbsProps) {
  const { t } = useTranslation();

  const handleHomeClick = (e: React.MouseEvent) => {
    e.preventDefault();
    onNavigate('dashboard');
  };

  const handleTabClick = (tab: BreadcrumbTab) => (e: React.MouseEvent) => {
    e.preventDefault();
    onNavigate(tab);
  };

  const formatShortTime = (isoString: string) => {
    try {
      const date = new Date(isoString);
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return isoString;
    }
  };

  return (
    <nav 
      aria-label="breadcrumb" 
      className="breadcrumbs-nav"
      style={{ 
        marginBottom: '16px', 
        fontSize: '13px',
        background: 'var(--color-card-background)',
        border: '1px solid var(--color-card-border)',
        borderRadius: '8px',
        padding: '8px 16px',
        display: 'inline-block',
      }}
    >
      <ol style={{ display: 'flex', listStyle: 'none', padding: 0, margin: 0, alignItems: 'center', gap: '8px' }}>
        <li>
          <a
            href="#home"
            onClick={handleHomeClick}
            style={{
              color: 'var(--color-primary)',
              textDecoration: 'none',
              fontWeight: activeTab === 'dashboard' ? 600 : 400,
            }}
          >
            {t('breadcrumbs.home')}
          </a>
        </li>
        
        {activeTab !== 'dashboard' && (
          <>
            <span style={{ color: '#9ca3af' }}>/</span>
            <li>
              <a
                href="#dashboard"
                onClick={handleHomeClick}
                style={{ color: 'var(--color-primary)', textDecoration: 'none' }}
              >
                {t('breadcrumbs.dashboard')}
              </a>
            </li>
            <span style={{ color: '#9ca3af' }}>/</span>
            <li>
              <span
                style={{
                  color: drillDownRange ? 'var(--color-primary)' : 'var(--color-text-primary)',
                  fontWeight: !drillDownRange ? 600 : 400,
                  cursor: drillDownRange ? 'pointer' : 'default',
                  textDecoration: drillDownRange ? 'underline' : 'none',
                }}
                onClick={drillDownRange ? handleTabClick('transactions') : undefined}
              >
                {activeTab === 'ledgers'
                  ? t('breadcrumbs.ledgers')
                  : activeTab === 'comparison'
                    ? t('breadcrumbs.comparison')
                    : activeTab === 'accounts'
                      ? t('breadcrumbs.accounts')
                      : t('breadcrumbs.transactions')}
              </span>
            </li>
          </>
        )}

        {activeTab === 'accounts' && accountId && (
          <>
            <span style={{ color: '#9ca3af' }}>/</span>
            <li style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span
                style={{
                  color: 'var(--color-text-primary)',
                  fontWeight: 600,
                  fontFamily: 'monospace',
                  fontSize: '12px',
                }}
              >
                {accountId.length > 20 ? `${accountId.slice(0, 8)}…${accountId.slice(-6)}` : accountId}
              </span>
              {onClearAccount && (
                <button
                  onClick={onClearAccount}
                  title={t('accountDetails.back')}
                  aria-label={t('accountDetails.back')}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    cursor: 'pointer',
                    fontSize: '12px',
                    color: 'var(--color-error)',
                    padding: '2px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  ✕
                </button>
              )}
            </li>
          </>
        )}

        {activeTab === 'transactions' && drillDownRange && (
          <>
            <span style={{ color: '#9ca3af' }}>/</span>
            <li style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ color: 'var(--color-text-primary)', fontWeight: 600 }}>
                {t('breadcrumbs.filtered')}: {formatShortTime(drillDownRange.startTime)} - {formatShortTime(drillDownRange.endTime)}
              </span>
              {onClearFilter && (
                <button
                  onClick={onClearFilter}
                  title={t('transactions.clearFilter')}
                  aria-label={t('transactions.clearFilter')}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    cursor: 'pointer',
                    fontSize: '12px',
                    color: 'var(--color-error)',
                    padding: '2px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  ✕
                </button>
              )}
            </li>
          </>
        )}
      </ol>
    </nav>
  );
}
