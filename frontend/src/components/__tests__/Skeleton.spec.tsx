import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import {
  CardSkeleton,
  ChartSkeleton,
  TableRowSkeleton,
  TextLineSkeleton,
} from '../Skeleton';

describe('Skeleton components', () => {
  afterEach(() => {
    cleanup();
  });

  describe('CardSkeleton', () => {
    it('renders 4 skeleton cards by default with aria-busy', () => {
      const { container } = render(<CardSkeleton />);

      const grid = container.querySelector('.skeleton-grid');
      expect(grid).toBeInTheDocument();
      expect(grid).toHaveAttribute('aria-busy', 'true');
      expect(container.querySelectorAll('.skeleton-card')).toHaveLength(4);
    });

    it('supports custom count and className', () => {
      const { container } = render(<CardSkeleton count={6} className="custom-cards" />);

      const grid = container.querySelector('.skeleton-grid');
      expect(grid).toHaveClass('custom-cards');
      expect(container.querySelectorAll('.skeleton-card')).toHaveLength(6);
    });
  });

  describe('TableRowSkeleton', () => {
    it('renders 5 rows with 5 columns each by default', () => {
      const { container } = render(<TableRowSkeleton />);

      const table = container.querySelector('.skeleton-table');
      expect(table).toBeInTheDocument();
      expect(table).toHaveAttribute('aria-busy', 'true');

      const rows = container.querySelectorAll('.skeleton-row');
      expect(rows).toHaveLength(5);
      rows.forEach((row) => {
        expect(row.querySelectorAll('.skeleton-cell')).toHaveLength(5);
      });
    });

    it('supports custom row count, column count, and className', () => {
      const { container } = render(
        <TableRowSkeleton count={3} columns={4} className="custom-table" />
      );

      const table = container.querySelector('.skeleton-table');
      expect(table).toHaveClass('custom-table');

      const rows = container.querySelectorAll('.skeleton-row');
      expect(rows).toHaveLength(3);
      rows.forEach((row) => {
        expect(row.querySelectorAll('.skeleton-cell')).toHaveLength(4);
      });
    });
  });

  describe('ChartSkeleton', () => {
    it('renders with default height and aria-busy', () => {
      const { container } = render(<ChartSkeleton />);

      const chart = container.querySelector('.skeleton-chart');
      expect(chart).toBeInTheDocument();
      expect(chart).toHaveAttribute('aria-busy', 'true');
      expect(chart).toHaveStyle({ height: '120px' });
      expect(container.querySelector('.skeleton-chart-bar')).toBeInTheDocument();
    });

    it('supports custom height and className', () => {
      const { container } = render(<ChartSkeleton height="240px" className="custom-chart" />);

      const chart = container.querySelector('.skeleton-chart');
      expect(chart).toHaveClass('custom-chart');
      expect(chart).toHaveStyle({ height: '240px' });
    });
  });

  describe('TextLineSkeleton', () => {
    it('renders with default dimensions', () => {
      const { container } = render(<TextLineSkeleton />);

      const line = container.querySelector('.skeleton-line');
      expect(line).toBeInTheDocument();
      expect(line).toHaveStyle({ width: '100%', height: '14px' });
    });

    it('supports custom width, height, and className', () => {
      const { container } = render(
        <TextLineSkeleton width="60%" height="20px" className="custom-line" />
      );

      const line = container.querySelector('.skeleton-line');
      expect(line).toHaveClass('custom-line');
      expect(line).toHaveStyle({ width: '60%', height: '20px' });
    });
  });
});
