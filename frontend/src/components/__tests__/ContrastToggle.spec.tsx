import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '../../contexts/ThemeContext';
import { ContrastToggle } from '../ContrastToggle';

describe('ContrastToggle', () => {
  it('toggles high contrast mode and exposes its pressed state', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <ContrastToggle />
      </ThemeProvider>
    );

    const button = await screen.findByRole('button', { name: /enable high contrast/i });
    expect(button).toHaveAttribute('aria-pressed', 'false');

    await user.click(button);

    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(button).toHaveAccessibleName(/disable high contrast/i);
    expect(document.documentElement.getAttribute('data-contrast')).toBe('high');
  });
});
