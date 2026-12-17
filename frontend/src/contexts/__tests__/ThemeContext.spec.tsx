import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider, useTheme } from '../ThemeContext';

function Probe() {
  const { theme, highContrast, toggleTheme, toggleHighContrast } = useTheme();
  return (
    <div>
      <span data-testid="theme">{theme}</span>
      <span data-testid="contrast">{String(highContrast)}</span>
      <button type="button" onClick={toggleTheme}>
        theme
      </button>
      <button type="button" onClick={toggleHighContrast}>
        contrast
      </button>
    </div>
  );
}

describe('ThemeContext high contrast mode', () => {
  it('applies and persists the high contrast preference', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>
    );

    expect(await screen.findByTestId('contrast')).toHaveTextContent('false');
    expect(document.documentElement.getAttribute('data-contrast')).toBe('normal');

    await user.click(screen.getByRole('button', { name: 'contrast' }));

    expect(screen.getByTestId('contrast')).toHaveTextContent('true');
    expect(document.documentElement.getAttribute('data-contrast')).toBe('high');
    expect(localStorage.getItem('stellar-analytics-high-contrast')).toBe('true');
  });

  it('restores a saved high contrast preference', async () => {
    localStorage.setItem('stellar-analytics-high-contrast', 'true');
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>
    );

    expect(await screen.findByTestId('contrast')).toHaveTextContent('true');
    expect(document.documentElement.getAttribute('data-contrast')).toBe('high');
  });
});
