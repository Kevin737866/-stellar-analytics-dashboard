/**
 * ContrastToggle component
 *
 * Enables the high contrast accessibility theme. The preference is
 * persisted by ThemeProvider and applied through the `data-contrast`
 * attribute on the document root.
 */
import { useTheme } from '../contexts/ThemeContext';
import { useTranslation } from 'react-i18next';

export function ContrastToggle() {
  const { highContrast, toggleHighContrast } = useTheme();
  const { t } = useTranslation();

  const label = highContrast ? t('app.disableHighContrast') : t('app.enableHighContrast');

  return (
    <button
      type="button"
      onClick={toggleHighContrast}
      aria-label={label}
      aria-pressed={highContrast}
      title={label}
      style={{
        background: 'var(--color-card-background)',
        border: '1px solid var(--color-border)',
        borderRadius: '8px',
        padding: '8px',
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        transition: 'all 0.3s ease',
        color: 'var(--color-text-primary)',
      }}
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" stroke="none" />
      </svg>
    </button>
  );
}
