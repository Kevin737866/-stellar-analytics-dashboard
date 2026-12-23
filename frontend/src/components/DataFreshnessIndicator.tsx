/**
 * DataFreshnessIndicator component (issue #242, #309)
 *
 * Displays when the last data update occurred for a dashboard section.
 * Shows a human-readable "time ago" format with visual indicators
 * based on data freshness (green for fresh, yellow for stale, red for very stale).
 * The relative label refreshes while mounted so it stays live between polls.
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

interface DataFreshnessIndicatorProps {
  lastUpdated: string | Date | null;
  label?: string;
  className?: string;
}

type FreshnessState = 'fresh' | 'stale' | 'very-stale';

function parseTimestamp(value: string | Date | null): Date | null {
  if (!value) return null;
  const parsed = value instanceof Date ? value : new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function DataFreshnessIndicator({
  lastUpdated,
  label,
  className,
}: DataFreshnessIndicatorProps) {
  const { t } = useTranslation();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!lastUpdated) return;
    setNow(Date.now());
    const interval = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(interval);
  }, [lastUpdated]);

  const updated = parseTimestamp(lastUpdated);
  if (!updated) return null;

  const diffMs = Math.max(0, now - updated.getTime());
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  let timeAgo: string;
  let freshnessColor: string;
  let freshnessState: FreshnessState;

  if (diffMins < 1) {
    timeAgo = t('freshness.justNow');
    freshnessColor = 'var(--color-success)';
    freshnessState = 'fresh';
  } else if (diffMins < 60) {
    timeAgo = t('freshness.minutesAgo', { count: diffMins });
    freshnessColor = diffMins < 5 ? 'var(--color-success)' : 'var(--color-warning)';
    freshnessState = diffMins < 5 ? 'fresh' : 'stale';
  } else if (diffHours < 24) {
    timeAgo = t('freshness.hoursAgo', { count: diffHours });
    freshnessColor = diffHours < 2 ? 'var(--color-warning)' : 'var(--color-error)';
    freshnessState = diffHours < 2 ? 'stale' : 'very-stale';
  } else {
    timeAgo = t('freshness.daysAgo', { count: diffDays });
    freshnessColor = 'var(--color-error)';
    freshnessState = 'very-stale';
  }

  const fullTimestamp = updated.toLocaleString();
  const accessibleLabel = `${label ? `${label}: ` : ''}${timeAgo} (${fullTimestamp})`;

  return (
    <div
      className={className}
      data-freshness={freshnessState}
      aria-label={accessibleLabel}
      title={accessibleLabel}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
        fontSize: '12px',
        color: 'var(--color-text-secondary)',
      }}
    >
      <span
        aria-hidden="true"
        style={{
          display: 'inline-block',
          width: '8px',
          height: '8px',
          borderRadius: '50%',
          backgroundColor: freshnessColor,
          animation: 'pulse 2s infinite',
        }}
      />
      {label && <span>{label}:</span>}
      <time dateTime={updated.toISOString()}>{timeAgo}</time>
      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.5; }
        }
      `}</style>
    </div>
  );
}
