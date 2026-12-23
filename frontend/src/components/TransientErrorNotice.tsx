/**
 * TransientErrorNotice (issue #317)
 *
 * Shows a retry affordance plus concrete recovery guidance when a GraphQL
 * fetch fails. Transient failures (network, timeout, rate limit, 5xx) get a
 * Retry button; permanent ones (validation, auth) explain that retrying will
 * not help.
 */
import { useTranslation } from 'react-i18next';
import { classifyFetchError } from '../utils/errorClassification';

export interface TransientErrorNoticeProps {
  error: Error;
  onRetry: () => void;
  /** `blocking` replaces the content area; `inline` sits above stale data. */
  variant?: 'blocking' | 'inline';
  retrying?: boolean;
}

export function TransientErrorNotice({
  error,
  onRetry,
  variant = 'blocking',
  retrying = false,
}: TransientErrorNoticeProps) {
  const { t } = useTranslation();
  const { transient, reason } = classifyFetchError(error);

  const title = transient ? t('errors.transientTitle') : t('errors.permanentTitle');
  const body = transient ? t('errors.transientBody') : t('errors.permanentBody');

  const steps = transient
    ? [
        t('errors.transientStep1'),
        reason === 'rate-limit' ? t('errors.rateLimitStep') : t('errors.transientStep2'),
        t('errors.transientStep3'),
      ]
    : [t('errors.permanentStep1'), t('errors.permanentStep2')];

  const inline = variant === 'inline';

  return (
    <div
      role="alert"
      data-error-kind={transient ? 'transient' : 'permanent'}
      style={{
        background: 'var(--color-error-bg)',
        border: '1px solid var(--color-error-border)',
        borderRadius: inline ? '8px' : '12px',
        padding: inline ? '12px 16px' : '20px',
        marginBottom: '16px',
      }}
    >
      <h2
        style={{
          margin: inline ? '0 0 4px' : '0 0 8px',
          color: 'var(--color-error)',
          fontSize: inline ? '14px' : '16px',
        }}
      >
        {title}
      </h2>
      <p
        style={{
          margin: '0 0 8px',
          color: 'var(--color-text-secondary)',
          fontSize: '14px',
        }}
      >
        {body}
      </p>
      <p
        style={{
          margin: '0 0 12px',
          color: 'var(--color-text-secondary)',
          fontSize: '13px',
          wordBreak: 'break-word',
        }}
      >
        {error.message}
      </p>

      <p
        style={{
          margin: '0 0 4px',
          color: 'var(--color-text-secondary)',
          fontSize: '13px',
          fontWeight: 600,
        }}
      >
        {t('errors.recoveryHeading')}
      </p>
      <ol
        style={{
          margin: '0 0 12px',
          paddingLeft: '20px',
          color: 'var(--color-text-secondary)',
          fontSize: '13px',
        }}
      >
        {steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>

      {transient && (
        <button
          type="button"
          onClick={onRetry}
          disabled={retrying}
          aria-busy={retrying}
          title={`${t('app.retry')} (Alt+r)`}
          style={{
            background: 'var(--color-error)',
            color: 'var(--color-on-primary)',
            border: 'none',
            borderRadius: '8px',
            padding: '8px 16px',
            cursor: retrying ? 'progress' : 'pointer',
            fontSize: '14px',
            opacity: retrying ? 0.7 : 1,
          }}
        >
          {retrying ? t('errors.retrying') : t('app.retry')}
        </button>
      )}
    </div>
  );
}
