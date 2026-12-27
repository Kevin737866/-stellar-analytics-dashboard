/**
 * ExportCsvButton (issue #310)
 *
 * One-step CSV download action for analytics charts and ledger/transaction
 * table results. Uses the shared client-side export utility so output remains
 * properly escaped and works offline without an API round-trip.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { exportToCSV } from '../utils/exportUtils';

export interface ExportCsvButtonProps {
  data: Record<string, any>[];
  filename: string;
  disabled?: boolean;
  title?: string;
}

export function ExportCsvButton({
  data,
  filename,
  disabled = false,
  title,
}: ExportCsvButtonProps) {
  const { t } = useTranslation();
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isEmpty = data.length === 0;
  const isDisabled = disabled || isEmpty || isExporting;

  const handleExport = async () => {
    if (isDisabled) return;
    setIsExporting(true);
    setError(null);
    try {
      const safeFilename = filename.replace(/\.csv$/i, '').replace(/[^a-zA-Z0-9._-]+/g, '-');
      await exportToCSV(data, safeFilename || 'export');
    } catch (exportError) {
      console.error('CSV export failed:', exportError);
      setError(t('errors.exportFailed'));
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <span className="export-csv-control" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
      <button
        type="button"
        className="export-csv-button"
        onClick={handleExport}
        disabled={isDisabled}
        aria-busy={isExporting}
        aria-label={t('export.exportCsv')}
        title={title ?? t('export.exportCsv')}
        style={{
          padding: '6px 12px',
          borderRadius: '6px',
          border: '1px solid var(--color-primary)',
          background: isDisabled ? 'var(--color-input-disabled)' : 'var(--color-primary)',
          color: isDisabled ? 'var(--color-text-disabled)' : 'var(--color-on-primary)',
          fontSize: '12px',
          fontWeight: 600,
          cursor: isDisabled ? 'not-allowed' : 'pointer',
          whiteSpace: 'nowrap',
        }}
      >
        {isExporting ? t('export.exporting') : t('export.exportCsv')}
      </button>
      {error && (
        <span role="alert" style={{ fontSize: '11px', color: 'var(--color-error)' }}>
          {error}
        </span>
      )}
    </span>
  );
}
