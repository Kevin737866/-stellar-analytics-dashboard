// Issue #350: Network overview card for total daily payment volume
import React, { useEffect, useState } from 'react';

export interface NetworkOverviewCardProps {
  /** Current daily payment volume in XLM */
  dailyVolume: number | null;
  /** Previous period volume for comparison */
  previousVolume: number | null;
  /** Loading state */
  isLoading?: boolean;
}

export const NetworkOverviewCard: React.FC<NetworkOverviewCardProps> = ({
  dailyVolume,
  previousVolume,
  isLoading,
}) => {
  const [trend, setTrend] = useState<number | null>(null);

  useEffect(() => {
    if (dailyVolume != null && previousVolume != null && previousVolume > 0) {
      setTrend(((dailyVolume - previousVolume) / previousVolume) * 100);
    } else {
      setTrend(null);
    }
  }, [dailyVolume, previousVolume]);

  const formatVolume = (vol: number | null) => {
    if (vol == null) return '—';
    if (vol >= 1_000_000) return `${(vol / 1_000_000).toFixed(2)}M XLM`;
    if (vol >= 1_000) return `${(vol / 1_000).toFixed(2)}K XLM`;
    return `${vol.toFixed(2)} XLM`;
  };

  return (
    <div className="card network-overview-card" data-readonly="true">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
        <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 600, color: 'var(--color-text-secondary)' }}>
          Daily Payment Volume
        </h3>
        <span style={{ fontSize: '12px', color: 'var(--color-text-tertiary)' }}>Network Overview</span>
      </div>

      {isLoading ? (
        <div aria-busy="true">
          <div style={{ height: '32px', width: '50%', background: 'var(--color-skeleton-start)', borderRadius: '6px', marginBottom: '8px' }} />
          <div style={{ height: '16px', width: '33%', background: 'var(--color-skeleton-start)', borderRadius: '6px' }} />
        </div>
      ) : (
        <>
          <div style={{ fontSize: '30px', fontWeight: 700, color: 'var(--color-text-primary)', marginBottom: '8px' }}>
            {formatVolume(dailyVolume)}
          </div>
          {trend != null && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '14px' }}>
              <span style={{ color: trend >= 0 ? 'var(--color-success)' : 'var(--color-error)' }}>
                {trend >= 0 ? '▲' : '▼'} {Math.abs(trend).toFixed(1)}%
              </span>
              <span style={{ color: 'var(--color-text-tertiary)' }}>vs previous period</span>
            </div>
          )}
        </>
      )}
    </div>
  );
};
