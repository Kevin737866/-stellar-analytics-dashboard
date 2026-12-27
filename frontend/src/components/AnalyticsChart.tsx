'use client';

import { formatChartAxisDate, formatChartTooltipDate } from '../utils/formatChartDate';
import { ExportCsvButton } from './ExportCsvButton';

interface DataPoint {
  timestamp: string | number | Date;
  value: number;
}

interface AnalyticsChartProps {
  data: DataPoint[];
  title: string;
}

/**
 * AnalyticsChart Component (#441)
 * Displays time-series data with localized X-axis and tooltip dates.
 * Rendered as a dependency-free SVG so themes and offline builds stay lightweight.
 */
export function AnalyticsChart({ data, title }: AnalyticsChartProps) {
  const width = 640;
  const height = 240;
  const paddingX = 36;
  const paddingY = 28;
  const values = data.map((point) => point.value);
  const minValue = Math.min(...values, 0);
  const maxValue = Math.max(...values, 1);
  const valueRange = maxValue - minValue || 1;

  const points = data.map((point, index) => {
    const x =
      data.length === 1
        ? width / 2
        : paddingX + (index / (data.length - 1)) * (width - paddingX * 2);
    const y =
      height - paddingY - ((point.value - minValue) / valueRange) * (height - paddingY * 2);
    return { x, y, point };
  });

  const linePath = points
    .map(({ x, y }, index) => `${index === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${height - paddingY} L ${points[0].x.toFixed(1)} ${height - paddingY} Z`
      : '';
  const exportRows = data.map((point) => ({
    timestamp: point.timestamp instanceof Date ? point.timestamp.toISOString() : point.timestamp,
    value: point.value,
  }));

  return (
    <section className="card analytics-chart" aria-label={title}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          flexWrap: 'wrap',
          marginBottom: '16px',
        }}
      >
        <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: 'var(--color-text-primary)' }}>
          {title}
        </h3>
        <ExportCsvButton data={exportRows} filename={`${title}-analytics`} title={title} />
      </div>
      {data.length === 0 ? (
        <p style={{ margin: 0, fontSize: '13px', color: 'var(--color-text-tertiary)' }}>
          No data available yet.
        </p>
      ) : (
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`${title}: ${data.length} data points`}
          style={{ display: 'block', width: '100%', height: 'auto' }}
        >
          {[0, 0.5, 1].map((tick) => {
            const y = paddingY + tick * (height - paddingY * 2);
            return (
              <line
                key={tick}
                x1={paddingX}
                x2={width - paddingX}
                y1={y}
                y2={y}
                style={{ stroke: 'var(--color-border-light)' }}
              />
            );
          })}
          {areaPath && (
            <path
              d={areaPath}
              style={{ fill: 'var(--color-primary-light)', opacity: 0.35 }}
            />
          )}
          <path
            d={linePath}
            fill="none"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ stroke: 'var(--color-primary)' }}
          />
          {points.map(({ x, y, point }, index) => (
            <circle
              key={`${point.timestamp}-${index}`}
              cx={x}
              cy={y}
              r="3.5"
              style={{ fill: 'var(--color-card-background)', stroke: 'var(--color-primary)', strokeWidth: 2 }}
            >
              <title>
                {formatChartTooltipDate(point.timestamp)}: {point.value}
              </title>
            </circle>
          ))}
          <text
            x={paddingX}
            y={height - 8}
            fontSize="10"
            style={{ fill: 'var(--color-text-tertiary)' }}
          >
            {formatChartAxisDate(data[0].timestamp)}
          </text>
          <text
            x={width - paddingX}
            y={height - 8}
            fontSize="10"
            textAnchor="end"
            style={{ fill: 'var(--color-text-tertiary)' }}
          >
            {formatChartAxisDate(data[data.length - 1].timestamp)}
          </text>
        </svg>
      )}
    </section>
  );
}
