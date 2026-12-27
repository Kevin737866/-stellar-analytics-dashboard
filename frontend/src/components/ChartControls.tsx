'use client';

import React from 'react';

export type TimeRange = '24H' | '7D' | '30D' | '1Y';
export type MetricType = 'volume' | 'tvl';

interface ChartControlsProps {
  selectedRange: TimeRange;
  onSelectRange: (range: TimeRange) => void;
  metricType: MetricType;
  onToggleMetric: (metric: MetricType) => void;
}

/**
 * ChartControls Component (#442)
 * Provides accessibly labeled time range selectors and metric toggles.
 */
export function ChartControls({ selectedRange, onSelectRange, metricType, onToggleMetric }: ChartControlsProps) {
  const ranges: TimeRange[] = ['24H', '7D', '30D', '1Y'];

  return (
    <div
      className="chart-controls"
      role="region"
      aria-label="Chart controls and filters"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '16px',
        marginBottom: '16px',
      }}
    >
      {/* Time Range Selector */}
      <div
        role="group"
        aria-label="Select time range filter"
        style={{
          display: 'flex',
          gap: '4px',
          padding: '4px',
          borderRadius: '6px',
          background: 'var(--color-input-disabled)',
        }}
      >
        {ranges.map((range) => {
          const isSelected = selectedRange === range;
          return (
            <button
              key={range}
              type="button"
              className="chart-control-button"
              aria-pressed={isSelected}
              aria-label={`Show data for past ${range}`}
              onClick={() => onSelectRange(range)}
              style={{
                padding: '4px 12px',
                borderRadius: '4px',
                border: '1px solid transparent',
                background: isSelected ? 'var(--color-card-background)' : 'transparent',
                color: isSelected ? 'var(--color-primary)' : 'var(--color-text-secondary)',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {range}
            </button>
          );
        })}
      </div>

      {/* Metric Toggle Group */}
      <div role="group" aria-label="Select metric view" style={{ display: 'flex', gap: '8px' }}>
        <button
          type="button"
          className="chart-control-button"
          aria-pressed={metricType === 'volume'}
          aria-label="Toggle Volume metric view"
          onClick={() => onToggleMetric('volume')}
          style={{
            padding: '4px 12px',
            borderRadius: '6px',
            border: `1px solid ${metricType === 'volume' ? 'var(--color-primary)' : 'var(--color-border)'}`,
            background: metricType === 'volume' ? 'var(--color-primary)' : 'var(--color-card-background)',
            color: metricType === 'volume' ? 'var(--color-on-primary)' : 'var(--color-text-secondary)',
            fontSize: '12px',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          Volume
        </button>
        <button
          type="button"
          className="chart-control-button"
          aria-pressed={metricType === 'tvl'}
          aria-label="Toggle Total Value Locked metric view"
          onClick={() => onToggleMetric('tvl')}
          style={{
            padding: '4px 12px',
            borderRadius: '6px',
            border: `1px solid ${metricType === 'tvl' ? 'var(--color-primary)' : 'var(--color-border)'}`,
            background: metricType === 'tvl' ? 'var(--color-primary)' : 'var(--color-card-background)',
            color: metricType === 'tvl' ? 'var(--color-on-primary)' : 'var(--color-text-secondary)',
            fontSize: '12px',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          TVL
        </button>
      </div>
    </div>
  );
}
