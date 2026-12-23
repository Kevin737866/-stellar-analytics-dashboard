/**
 * OnboardingTour
 *
 * Lightweight guided tour for first-time visitors. Each step highlights a
 * dashboard section (via `data-tour` attributes) and explains what it does.
 * Completion is stored locally so the tour only opens automatically once.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';

export const ONBOARDING_STORAGE_KEY = 'stellar-analytics-onboarding-complete';

export function hasCompletedOnboarding(): boolean {
  try {
    return localStorage.getItem(ONBOARDING_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markOnboardingComplete() {
  try {
    localStorage.setItem(ONBOARDING_STORAGE_KEY, '1');
  } catch {
    // Ignore storage failures (private mode); the tour still closes.
  }
}

const TOUR_STEPS = [
  { id: 'metrics', target: '[data-tour="metrics"]' },
  { id: 'tabs', target: '[data-tour="tabs"]' },
  { id: 'transactions', target: '[data-tour="transactions-chart"]' },
  { id: 'network', target: '[data-tour="network-comparison"]' },
  { id: 'accounts', target: '[data-tour="accounts-tab"]' },
  { id: 'appearance', target: '[data-tour="header-controls"]' },
] as const;

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
  bottom: number;
}

export interface OnboardingTourProps {
  open: boolean;
  onClose: () => void;
}

export function OnboardingTour({ open, onClose }: OnboardingTourProps) {
  const { t } = useTranslation();
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<Rect | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  const step = TOUR_STEPS[stepIndex];
  const isLastStep = stepIndex === TOUR_STEPS.length - 1;

  const updateTargetRect = useCallback(() => {
    if (!open) return;
    const element = document.querySelector(TOUR_STEPS[stepIndex].target);
    if (!element) {
      setTargetRect(null);
      return;
    }
    element.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
    const rect = element.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      setTargetRect(null);
      return;
    }
    setTargetRect({
      top: rect.top,
      left: rect.left,
      width: rect.width,
      height: rect.height,
      bottom: rect.bottom,
    });
  }, [open, stepIndex]);

  useEffect(() => {
    if (!open) return;
    setStepIndex(0);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    updateTargetRect();
    dialogRef.current?.focus();

    const handleViewportChange = () => updateTargetRect();
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);
    return () => {
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [open, updateTargetRect]);

  const dismiss = useCallback(() => {
    markOnboardingComplete();
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        dismiss();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        setStepIndex((index) => Math.min(index + 1, TOUR_STEPS.length - 1));
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        setStepIndex((index) => Math.max(index - 1, 0));
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, dismiss]);

  const tooltipStyle = useMemo<CSSProperties>(() => {
    const width = 340;
    if (typeof window === 'undefined' || !targetRect) {
      return {
        position: 'fixed',
        left: '50%',
        top: '50%',
        transform: 'translate(-50%, -50%)',
        width: `min(${width}px, calc(100vw - 32px))`,
      };
    }

    const margin = 16;
    const left = Math.min(
      Math.max(margin, targetRect.left),
      Math.max(margin, window.innerWidth - width - margin)
    );
    const below = targetRect.bottom + 12;
    const placeBelow = below + 220 < window.innerHeight;
    const top = placeBelow
      ? below
      : Math.max(margin, targetRect.top - 220);

    return {
      position: 'fixed',
      left,
      top,
      width: `min(${width}px, calc(100vw - 32px))`,
    };
  }, [targetRect]);

  if (!open) return null;

  return (
    <>
      {targetRect ? (
        <div
          aria-hidden="true"
          data-testid="tour-highlight"
          style={{
            position: 'fixed',
            top: targetRect.top - 6,
            left: targetRect.left - 6,
            width: targetRect.width + 12,
            height: targetRect.height + 12,
            borderRadius: '10px',
            border: '2px solid var(--color-primary)',
            boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.55)',
            pointerEvents: 'none',
            zIndex: 1000,
          }}
        />
      ) : (
        <div
          aria-hidden="true"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.55)',
            zIndex: 1000,
          }}
        />
      )}

      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-title"
        aria-describedby="onboarding-body"
        tabIndex={-1}
        style={{
          ...tooltipStyle,
          zIndex: 1001,
          background: 'var(--color-card-background)',
          color: 'var(--color-text-primary)',
          border: '1px solid var(--color-card-border)',
          borderRadius: '12px',
          padding: '20px',
          boxShadow: '0 20px 50px rgba(0, 0, 0, 0.35)',
        }}
      >
        <p
          style={{
            margin: '0 0 4px',
            fontSize: '11px',
            fontWeight: 600,
            letterSpacing: '0.04em',
            textTransform: 'uppercase',
            color: 'var(--color-text-secondary)',
          }}
        >
          {t('onboarding.progress', { current: stepIndex + 1, total: TOUR_STEPS.length })}
        </p>
        <h2 id="onboarding-title" style={{ margin: '0 0 8px', fontSize: '17px' }}>
          {t(`onboarding.steps.${step.id}.title`)}
        </h2>
        <p
          id="onboarding-body"
          style={{ margin: '0 0 16px', fontSize: '13px', lineHeight: 1.5, color: 'var(--color-text-secondary)' }}
        >
          {t(`onboarding.steps.${step.id}.body`)}
        </p>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
          <button
            type="button"
            onClick={dismiss}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--color-text-secondary)',
              cursor: 'pointer',
              fontSize: '12px',
              padding: '6px 0',
              textDecoration: 'underline',
            }}
          >
            {t('onboarding.skip')}
          </button>

          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              onClick={() => setStepIndex((index) => Math.max(index - 1, 0))}
              disabled={stepIndex === 0}
              style={{
                padding: '7px 14px',
                borderRadius: '8px',
                border: '1px solid var(--color-border)',
                background: 'var(--color-card-background)',
                color: 'var(--color-text-primary)',
                cursor: stepIndex === 0 ? 'not-allowed' : 'pointer',
                opacity: stepIndex === 0 ? 0.5 : 1,
                fontSize: '12px',
              }}
            >
              {t('onboarding.back')}
            </button>
            <button
              type="button"
              onClick={() => {
                if (isLastStep) {
                  dismiss();
                } else {
                  setStepIndex((index) => Math.min(index + 1, TOUR_STEPS.length - 1));
                }
              }}
              style={{
                padding: '7px 14px',
                borderRadius: '8px',
                border: 'none',
                background: 'var(--color-primary)',
                color: 'var(--color-on-primary)',
                cursor: 'pointer',
                fontSize: '12px',
                fontWeight: 600,
              }}
            >
              {isLastStep ? t('onboarding.done') : t('onboarding.next')}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
