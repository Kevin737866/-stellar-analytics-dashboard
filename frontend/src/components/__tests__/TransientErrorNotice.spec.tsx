import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';
import { TransientErrorNotice } from '../TransientErrorNotice';

function networkError() {
  return Object.assign(new Error('Response not successful'), {
    networkError: new Error('Failed to fetch'),
  });
}

function validationError() {
  return Object.assign(new Error('Invalid query'), {
    graphQLErrors: [{ message: 'Invalid query', extensions: { code: 'VALIDATION_ERROR' } }],
  });
}

describe('TransientErrorNotice', () => {
  it('shows a retry button and recovery steps for a transient error', async () => {
    const onRetry = vi.fn();
    render(<TransientErrorNotice error={networkError()} onRetry={onRetry} />);

    const alert = screen.getByRole('alert');
    expect(alert).toHaveAttribute('data-error-kind', 'transient');
    expect(screen.getByText('Connection problem')).toBeInTheDocument();
    expect(screen.getByText('How to recover')).toBeInTheDocument();
    expect(
      screen.getByText('Check that you are still connected to the internet.')
    ).toBeInTheDocument();
    expect(screen.getByText(/Response not successful/)).toBeInTheDocument();

    const retry = screen.getByRole('button', { name: 'Retry' });
    await userEvent.click(retry);

    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('explains rate limiting instead of telling the user to retry immediately', () => {
    render(
      <TransientErrorNotice
        error={Object.assign(new Error('Too Many Requests'), {
          networkError: Object.assign(new Error('Too Many Requests'), { statusCode: 429 }),
        })}
        onRetry={() => undefined}
      />
    );

    expect(screen.getByText(/Wait about a minute before retrying/)).toBeInTheDocument();
  });

  it('hides the retry button for a permanent error', () => {
    render(<TransientErrorNotice error={validationError()} onRetry={() => undefined} />);

    expect(screen.getByRole('alert')).toHaveAttribute('data-error-kind', 'permanent');
    expect(screen.getByText('Request rejected')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('disables the retry button and announces progress while retrying', () => {
    render(<TransientErrorNotice error={networkError()} onRetry={() => undefined} retrying />);

    const retry = screen.getByRole('button', { name: 'Retrying…' });
    expect(retry).toBeDisabled();
    expect(retry).toHaveAttribute('aria-busy', 'true');
  });

  it('renders a compact inline variant above stale data', () => {
    render(
      <TransientErrorNotice error={networkError()} onRetry={() => undefined} variant="inline" />
    );

    const alert = screen.getByRole('alert');
    expect(alert).toHaveAttribute('data-error-kind', 'transient');
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});
