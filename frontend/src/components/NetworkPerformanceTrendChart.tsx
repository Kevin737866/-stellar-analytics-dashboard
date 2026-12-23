/**
 * NetworkPerformanceTrendChart (issue #306)
 *
 * Shows transaction volume, ledger close time, and average fee trends for
 * Stellar mainnet and testnet over the last 24 hours. Data comes from the
 * live Horizon ledger endpoints through fetchHorizonNetworkMetrics.
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  fetchHorizonNetworkMetrics,
  type HorizonMetricPoint,
} from '../utils/fetchHorizonNetworkMetrics';
import { formatChartAxisDate, formatChartTime } from '../utils/formatChartDate';
import { ChartSkeleton } from './Skeleton';

type Network = 'mainnet' | 'testnet';
type PerformanceMetricKey = 'transactionCount' | 'averageCloseTime' | 'averageFee';
type SummaryMode = 'total' | 'average';

interface NetworkSeries {
  network: Network;
  metrics: HorizonMetricPoint[];
}

function summarize(values: number[], mode: SummaryMode): number {
  if (values.length === 0) return 0;
  if (mode === 'total') {
    return values.reduce((sum, value) => sum + value, 0);
  }
  const samples = values.some((value) => value > 0)
    ? values.filter((value) => value > 0)
    : values;
  return samples.reduce((sum, value) => sum + value, 0) / samples.length;
}

export function NetworkPerformanceTrendChart() {
  const { t, i18n } = useTranslation();
  const [mainnetMetrics, setMainnetMetrics] = useState<HorizonMetricPoint[]>([]);
  const [testnetMetrics, setTestnetMetrics] = useState<HorizonMetricPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    async function load() {
      setLoading(true);
      setError(null);
      const now = new Date();
      const range = {
        startTime: new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString(),
        endTime: now.toISOString(),
      };

      try {
        const [mainnet, testnet] = await Promise.all([
          fetchHorizonNetworkMetrics('mainnet', range, { signal: controller.signal }),
          fetchHorizonNetworkMetrics('testnet', range, { signal: controller.signal }),
        ]);
        if (cancelled) return;
        setMainnetMetrics(mainnet);
        setTestnetMetrics(testnet);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err : new Error(String(err)));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    const interval = setInterval(() => {
      void load();
    }, 30_000);
    return () => {
      cancelled = true;
      controller.abort();
      clearInterval(interval);
    };
  }, [refreshTick]);

  const refetch = () => setRefreshTick((tick) => tick + 1);
  const hasData = mainnetMetrics.length > 0 || testnetMetrics.length > 0;

  const title = t('chart.networkPerformance.title');

  if (loading && !hasData) {
    return (
      <section
        className="card"
        aria-busy="true"
        aria-label={t('chart.networkPerformance.loading')}
      >
        <h3 style={{ margin: '0 0 12px', fontSize: 16, fontWeight: 700 }}>{title}</h3>
        <ChartSkeleton height="220px" />
      </section>
    );
  }

  if (error && !hasData) {
    return (
      <section className="card" role="alert">
        <h3 style={{ margin: '0 0 8px', fontSize: 16, fontWeight: 700 }}>{title}</h3>
        <p style={{ margin: '0 0 12px', fontSize: 13, color: 'var(--color-error)' }}>
          {error.message}
        </p>
        <button
          onClick={refetch}
          style={{
            background: 'var(--color-input-disabled)',
            border: '1px solid var(--color-border)',
            borderRadius: '6px',
            padding: '6px 12px',
            cursor: 'pointer',
            fontSize: '13px',
            color: 'var(--color-text-primary)',
          }}
        >
          {t('app.retry')}
        </button>
      </section>
    );
  }

  if (!hasData) {
    return (
      <section className="card">
        <h3 style={{ margin: '0 0 8px', fontSize: 16, fontWeight: 700 }}>{title}</h3>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-tertiary)' }}>
          {t('chart.noData')}
        </p>
      </section>
    );
  }

  const networks: NetworkSeries[] = [
    { network: 'mainnet', metrics: mainnetMetrics },
    { network: 'testnet', metrics: testnetMetrics },
  ];
  const networkColors: Record<Network, string> = {
    mainnet: 'var(--color-primary)',
    testnet: 'var(--color-warning)',
  };
  const metrics: Array<{
    key: PerformanceMetricKey;
    label: string;
    summaryMode: SummaryMode;
    formatValue: (value: number) => string;
  }> = [
    {
      key: 'transactionCount',
      label: t('chart.networkPerformance.transactionVolume'),
      summaryMode: 'total',
      formatValue: (value) => value.toLocaleString(i18n.language),
    },
    {
      key: 'averageCloseTime',
      label: t('chart.networkPerformance.ledgerCloseTime'),
      summaryMode: 'average',
      formatValue: (value) =>
        `${value.toFixed(1)} ${t('chart.networkPerformance.closeTimeUnit')}`,
    },
    {
      key: 'averageFee',
      label: t('chart.networkPerformance.feeTrend'),
      summaryMode: 'average',
      formatValue: (value) =>
        `${Math.round(value).toLocaleString(i18n.language)} ${t('chart.networkPerformance.feeUnit')}`,
    },
  ];

  const timestamps = [...mainnetMetrics, ...testnetMetrics]
    .map((point) => point.timestamp)
    .sort();
  const firstTimestamp = timestamps[0] ?? new Date().toISOString();
  const lastTimestamp = timestamps[timestamps.length - 1] ?? firstTimestamp;

  return (
    <section className="card" data-testid="network-performance-trend-chart">
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: '12px',
          flexWrap: 'wrap',
          marginBottom: '16px',
        }}
      >
        <div>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>{title}</h3>
          <p
            style={{
              margin: '4px 0 0',
              fontSize: '12px',
              color: 'var(--color-text-secondary)',
            }}
          >
            {t('chart.networkPerformance.subtitle')}
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {loading && (
            <span style={{ fontSize: '11px', color: 'var(--color-text-tertiary)' }}>
              ↻ {t('chart.updating')}
            </span>
          )}
          <button
            onClick={refetch}
            disabled={loading}
            aria-label={t('chart.refreshChart')}
            style={{
              background: 'transparent',
              border: '1px solid var(--color-border)',
              borderRadius: '6px',
              padding: '4px 8px',
              cursor: loading ? 'not-allowed' : 'pointer',
              fontSize: '12px',
              color: 'var(--color-text-secondary)',
            }}
          >
            ↻
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" style={{ margin: '0 0 12px', fontSize: '12px', color: 'var(--color-error)' }}>
          {error.message}
        </p>
      )}

      <div style={{ display: 'flex', gap: '16px', marginBottom: '16px', fontSize: '12px' }}>
        {networks.map(({ network }) => (
          <div key={network} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span
              aria-hidden="true"
              style={{
                width: '12px',
                height: '12px',
                borderRadius: '2px',
                background: networkColors[network],
                display: 'inline-block',
              }}
            />
            <span style={{ color: 'var(--color-text-secondary)', textTransform: 'capitalize' }}>
              {network}
            </span>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        {metrics.map((metric) => {
          const allValues = networks.flatMap(({ metrics: series }) =>
            series.map((point) => point[metric.key])
          );
          const maxValue = Math.max(...allValues, 1);

          return (
            <div key={metric.key}>
              <h4
                style={{
                  margin: '0 0 8px',
                  fontSize: '12px',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  color: 'var(--color-text-secondary)',
                }}
              >
                {metric.label}
              </h4>
              <div role="img" aria-label={metric.label} style={{ display: 'grid', gap: '10px' }}>
                {networks.map(({ network, metrics: series }) => {
                  const values = series.map((point) => point[metric.key]);
                  const summary = summarize(values, metric.summaryMode);
                  return (
                    <div key={network}>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: '11px',
                          color: 'var(--color-text-tertiary)',
                          marginBottom: '4px',
                        }}
                      >
                        <span style={{ textTransform: 'capitalize' }}>{network}</span>
                        <span>
                          {metric.summaryMode === 'total'
                            ? t('chart.networkPerformance.total')
                            : t('chart.networkPerformance.average')}
                          : {metric.formatValue(summary)}
                        </span>
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'flex-end',
                          gap: '2px',
                          height: '64px',
                          padding: '0 2px',
                          borderBottom: '1px solid var(--color-border)',
                        }}
                      >
                        {series.length === 0 ? (
                          <span style={{ fontSize: '11px', color: 'var(--color-text-tertiary)' }}>
                            {t('chart.noData')}
                          </span>
                        ) : (
                          series.map((point, index) => {
                            const value = point[metric.key];
                            const heightPct = Math.min(100, (value / maxValue) * 100);
                            return (
                              <div
                                key={`${network}-${metric.key}-${point.timestamp}-${index}`}
                                data-testid={`network-performance-bar-${network}-${metric.key}-${index}`}
                                data-value={value}
                                title={`${network} · ${formatChartTime(point.timestamp, i18n.language)} · ${metric.formatValue(value)}`}
                                style={{
                                  flex: 1,
                                  height: `${Math.max(heightPct, 2)}%`,
                                  background: networkColors[network],
                                  borderRadius: '2px 2px 0 0',
                                  minWidth: '2px',
                                  opacity: 0.8,
                                }}
                              />
                            );
                          })
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '12px' }}>
        <span style={{ fontSize: '10px', color: 'var(--color-text-tertiary)' }}>
          {formatChartAxisDate(firstTimestamp, i18n.language, 'UTC')}
        </span>
        <span style={{ fontSize: '10px', color: 'var(--color-text-tertiary)' }}>
          {formatChartAxisDate(lastTimestamp, i18n.language, 'UTC')}
        </span>
      </div>
      <p style={{ margin: '8px 0 0', fontSize: '10px', color: 'var(--color-text-disabled)' }}>
        {Math.max(mainnetMetrics.length, testnetMetrics.length)} data points per network ·{' '}
        {t('chart.autoRefresh')}
      </p>
    </section>
  );
}
