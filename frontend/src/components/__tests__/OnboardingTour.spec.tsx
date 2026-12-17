import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { OnboardingTour, ONBOARDING_STORAGE_KEY } from '../OnboardingTour';

describe('OnboardingTour', () => {
  it('walks through the steps and records completion', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<OnboardingTour open onClose={onClose} />);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Network at a glance')).toBeInTheDocument();
    expect(screen.getByText('Step 1 of 6')).toBeInTheDocument();

    for (let step = 0; step < 5; step += 1) {
      await user.click(screen.getByRole('button', { name: 'Next' }));
    }

    expect(screen.getByText('Make it yours')).toBeInTheDocument();
    expect(screen.getByText('Step 6 of 6')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Done' }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(ONBOARDING_STORAGE_KEY)).toBe('1');
  });

  it('closes on Escape and marks the tour complete', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<OnboardingTour open onClose={onClose} />);

    await user.keyboard('{Escape}');

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(ONBOARDING_STORAGE_KEY)).toBe('1');
  });

  it('supports going back to the previous step', async () => {
    const user = userEvent.setup();
    render(<OnboardingTour open onClose={vi.fn()} />);

    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Switch views')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByText('Network at a glance')).toBeInTheDocument();
  });
});
