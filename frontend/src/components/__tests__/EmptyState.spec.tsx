import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { EmptyState } from '../EmptyState';

describe('EmptyState', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders the primary message inside a status region', () => {
    render(<EmptyState message="No transactions found" />);

    const status = screen.getByRole('status');
    expect(status).toBeInTheDocument();
    expect(screen.getByText('No transactions found')).toBeInTheDocument();
  });

  it('renders the optional hint when provided', () => {
    render(
      <EmptyState
        message="No ledgers available"
        hint="Try adjusting your filters or refreshing the page."
      />
    );

    expect(screen.getByText('No ledgers available')).toBeInTheDocument();
    expect(
      screen.getByText('Try adjusting your filters or refreshing the page.')
    ).toBeInTheDocument();
  });

  it('does not render a second paragraph when hint is omitted', () => {
    const { container } = render(<EmptyState message="Empty dataset" />);

    const paragraphs = container.querySelectorAll('p');
    expect(paragraphs).toHaveLength(1);
    expect(paragraphs[0]).toHaveTextContent('Empty dataset');
  });

  it('marks the decorative icon as aria-hidden', () => {
    const { container } = render(<EmptyState message="Nothing to display" />);

    const svg = container.querySelector('svg');
    expect(svg).toBeInTheDocument();
    expect(svg).toHaveAttribute('aria-hidden', 'true');
  });
});
