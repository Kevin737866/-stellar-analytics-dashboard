import { afterEach, describe, it, expect, vi } from 'vitest';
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

afterEach(() => {
  document.documentElement.removeAttribute('data-theme');
  document.documentElement.removeAttribute('data-contrast');
  document.documentElement.style.removeProperty('color-scheme');
  vi.restoreAllMocks();
});

describe('ThemeContext dark theme', () => {
  it('toggles, applies, and persists the dark theme preference', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>
    );

    expect(await screen.findByTestId('theme')).toHaveTextContent('light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(document.documentElement.style.getPropertyValue('color-scheme')).toBe('light');

    await user.click(screen.getByRole('button', { name: 'theme' }));

    expect(screen.getByTestId('theme')).toHaveTextContent('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(document.documentElement.style.getPropertyValue('color-scheme')).toBe('dark');
    expect(localStorage.getItem('stellar-analytics-theme')).toBe('dark');
  });

  it('restores a saved dark theme preference', async () => {
    localStorage.setItem('stellar-analytics-theme', 'dark');
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>
    );

    expect(await screen.findByTestId('theme')).toHaveTextContent('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(document.documentElement.style.getPropertyValue('color-scheme')).toBe('dark');
  });

  it('uses the system dark preference when no saved theme exists', async () => {
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query: string) =>
        ({
          matches: query === '(prefers-color-scheme: dark)',
          media: query,
          onchange: null,
          addListener: vi.fn(),
          removeListener: vi.fn(),
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          dispatchEvent: vi.fn(),
        }) as MediaQueryList
    );

    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>
    );

    expect(await screen.findByTestId('theme')).toHaveTextContent('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });
});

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
