'use client';

import React from 'react';
import { FreshnessIndicator } from './FreshnessIndicator';
import { DashboardFreshnessIndicator } from './DashboardFreshnessIndicator';

interface DashboardHeaderProps {
  title: string;
  lastUpdated: Date;
  onRefresh: () => void;
  refreshing: boolean;
  ledgersLastUpdated?: string | null;
  transactionsLastUpdated?: string | null;
}

export function DashboardHeader({
  title,
  lastUpdated,
  onRefresh,
  refreshing,
  ledgersLastUpdated,
  transactionsLastUpdated,
}: DashboardHeaderProps) {
  const hasIndexerFreshness =
    ledgersLastUpdated !== undefined || transactionsLastUpdated !== undefined;

  return (
    <div
      className="dashboard-header"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '16px',
        paddingBottom: '24px',
        marginBottom: '24px',
        borderBottom: '1px solid var(--color-border-light)',
      }}
    >
      <div>
        <h1 style={{ margin: 0, fontSize: '24px', fontWeight: 700, color: 'var(--color-text-primary)' }}>
          {title}
        </h1>
        <p style={{ margin: '6px 0 0', fontSize: '14px', color: 'var(--color-text-secondary)' }}>
          Real-time telemetry and analytics overview for Stellar network.
        </p>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
        {hasIndexerFreshness && (
          <DashboardFreshnessIndicator
            ledgersLastUpdated={ledgersLastUpdated ?? null}
            transactionsLastUpdated={transactionsLastUpdated ?? null}
          />
        )}
        <FreshnessIndicator lastUpdated={lastUpdated} onRefresh={onRefresh} refreshing={refreshing} />
      </div>
    </div>
  );
}
