'use client';

import React, { useState, useEffect } from 'react';

interface FreshnessIndicatorProps {
  lastUpdated: Date;
  onRefresh?: () => void;
  refreshing?: boolean;
}

/**
 * FreshnessIndicator Component (#444)
 * Displays relative time since last data fetch and updates on a 1-second timer.
 */
export function FreshnessIndicator({ lastUpdated, onRefresh, refreshing = false }: FreshnessIndicatorProps) {
  const [secondsAgo, setSecondsAgo] = useState<number>(0);

  useEffect(() => {
    const calculateSeconds = () => {
      const diff = Math.floor((new Date().getTime() - lastUpdated.getTime()) / 1000);
      setSecondsAgo(Math.max(0, diff));
    };

    calculateSeconds();
    const interval = setInterval(calculateSeconds, 1000);
    return () => clearInterval(interval);
  }, [lastUpdated]);

  const formatRelativeTime = (secs: number) => {
    if (secs < 60) return `${secs}s ago`;
    const mins = Math.floor(secs / 60);
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    return `${hours}h ago`;
  };

  return (
    <div
      className="freshness-indicator"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        padding: '6px 12px',
        borderRadius: '6px',
        border: '1px solid var(--color-card-border)',
        background: 'var(--color-card-background)',
        color: 'var(--color-text-secondary)',
        fontSize: '12px',
      }}
    >
      <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
        <span
          aria-hidden="true"
          style={{
            width: '8px',
            height: '8px',
            borderRadius: '50%',
            background: refreshing ? 'var(--color-warning)' : 'var(--color-success)',
          }}
        />
        <span>Updated {formatRelativeTime(secondsAgo)}</span>
      </span>
      {onRefresh && (
        <button
          type="button"
          className="freshness-refresh-button"
          onClick={onRefresh}
          disabled={refreshing}
          style={{
            border: 'none',
            background: 'transparent',
            color: 'var(--color-primary)',
            fontWeight: 600,
            cursor: refreshing ? 'not-allowed' : 'pointer',
            opacity: refreshing ? 0.5 : 1,
          }}
          title="Refresh data now"
        >
          {refreshing ? 'Refreshing...' : 'Refresh'}
        </button>
      )}
    </div>
  );
}
