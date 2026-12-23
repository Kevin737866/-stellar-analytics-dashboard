/**
 * ExportControls component
 *
 * Provides UI for:
 * - Export format selection (CSV/JSON/PDF/Image)
 * - Date range selection
 * - Export button with progress indicator
 */
import { useState } from 'react';
import { ExportFormat, exportData, generateFilename, exportAsImage } from '../utils/exportUtils';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../contexts/ThemeContext';

interface ExportControlsProps {
  data: any[];
  baseFilename: string;
  disabled?: boolean;
  stats?: any;
}

interface DateRange {
  start: Date;
  end: Date;
}

export function ExportControls({ data, baseFilename, disabled = false, stats }: ExportControlsProps) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [format, setFormat] = useState<ExportFormat>('csv');
  const [dateRange, setDateRange] = useState<DateRange>({
    start: new Date(Date.now() - 24 * 60 * 60 * 1000), // 24 hours ago
    end: new Date(),
  });
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);

  const handleExport = async () => {
    if (format === 'pdf') {
      window.print();
      return;
    }

    if (format === 'image') {
      if (!stats) return;
      setIsExporting(true);
      try {
        await exportAsImage(stats, theme === 'dark');
      } catch (error) {
        console.error('Image export failed:', error);
        alert(t('errors.exportFailed'));
      } finally {
        setIsExporting(false);
      }
      return;
    }

    if (data.length === 0) return;

    setIsExporting(true);
    setExportProgress(0);

    try {
      // Filter data by date range if timestamp field exists
      let filteredData = data;
      if (data[0]?.timestamp) {
        filteredData = data.filter((item: any) => {
          const itemDate = new Date(item.timestamp);
          return itemDate >= dateRange.start && itemDate <= dateRange.end;
        });
      }

      const filename = generateFilename(baseFilename);

      await exportData(filteredData, {
        format,
        filename,
        onProgress: (progress) => setExportProgress(progress),
      });
    } catch (error) {
      console.error('Export failed:', error);
      alert(t('errors.exportFailed'));
    } finally {
      setIsExporting(false);
      setExportProgress(0);
    }
  };

  const isDataEmpty = data.length === 0 && format !== 'pdf' && format !== 'image';

  return (
    <div className="export-controls" style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
      {/* Format selection */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <label style={{ fontSize: '12px', color: 'var(--color-text-secondary)', fontWeight: 500 }}>
          {t('export.format')}:
        </label>
        <select
          value={format}
          onChange={(e) => setFormat(e.target.value as ExportFormat)}
          disabled={isExporting || disabled}
          style={{
            padding: '6px 10px',
            borderRadius: '6px',
            border: '1px solid var(--color-border)',
            fontSize: '13px',
            cursor: isExporting || disabled ? 'not-allowed' : 'pointer',
            background:
              isExporting || disabled ? 'var(--color-input-disabled)' : 'var(--color-input-bg)',
            color: 'var(--color-text-primary)',
          }}
        >
          <option value="csv">CSV</option>
          <option value="json">JSON</option>
          {baseFilename === 'dashboard-metrics' && (
            <>
              <option value="pdf">PDF</option>
              <option value="image">PNG Card</option>
            </>
          )}
        </select>
      </div>

      {/* Date range selection */}
      {format !== 'pdf' && format !== 'image' && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <label style={{ fontSize: '12px', color: 'var(--color-text-secondary)', fontWeight: 500 }}>
            {t('export.from')}:
          </label>
          <input
            type="datetime-local"
            value={dateRange.start.toISOString().slice(0, 16)}
            onChange={(e) => setDateRange({ ...dateRange, start: new Date(e.target.value) })}
            disabled={isExporting || disabled}
            style={{
              padding: '6px 10px',
              borderRadius: '6px',
              border: '1px solid var(--color-border)',
              fontSize: '13px',
              cursor: isExporting || disabled ? 'not-allowed' : 'pointer',
              background: 'var(--color-input-bg)',
              color: 'var(--color-text-primary)',
            }}
          />
          <label style={{ fontSize: '12px', color: 'var(--color-text-secondary)', fontWeight: 500 }}>
            {t('export.to')}:
          </label>
          <input
            type="datetime-local"
            value={dateRange.end.toISOString().slice(0, 16)}
            onChange={(e) => setDateRange({ ...dateRange, end: new Date(e.target.value) })}
            disabled={isExporting || disabled}
            style={{
              padding: '6px 10px',
              borderRadius: '6px',
              border: '1px solid var(--color-border)',
              fontSize: '13px',
              cursor: isExporting || disabled ? 'not-allowed' : 'pointer',
              background: 'var(--color-input-bg)',
              color: 'var(--color-text-primary)',
            }}
          />
        </div>
      )}

      {/* Export button */}
      <button
        onClick={handleExport}
        disabled={isExporting || disabled || isDataEmpty}
        style={{
          padding: '6px 16px',
          borderRadius: '6px',
          border: '1px solid var(--color-primary)',
          background: isExporting ? 'var(--color-primary-light)' : 'var(--color-primary)',
          color: 'var(--color-on-primary)',
          fontSize: '13px',
          fontWeight: 500,
          cursor: isExporting || disabled || isDataEmpty ? 'not-allowed' : 'pointer',
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
        }}
      >
        {isExporting ? (
          <>
            <span style={{ display: 'inline-block', animation: 'spin 1s linear infinite' }}>↻</span>
            {t('export.exporting')} {exportProgress}%
          </>
        ) : (
          format === 'pdf' ? t('export.pdfReport') :
          format === 'image' ? t('export.shareableImage') :
          format === 'csv' ? t('export.exportCsv') : t('export.exportData')
        )}
      </button>

      {/* Progress bar */}
      {isExporting && format !== 'pdf' && format !== 'image' && (
        <div
          style={{
            width: '100px',
            height: '6px',
            background: 'var(--color-progress-bg)',
            borderRadius: '3px',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              width: `${exportProgress}%`,
              height: '100%',
              background: 'var(--color-primary)',
              transition: 'width 0.3s ease',
            }}
          />
        </div>
      )}

      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}
