import type { ComponentProps } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ChartControls } from '../ChartControls';

type ChartControlsProps = ComponentProps<typeof ChartControls>;

function createProps(overrides: Partial<ChartControlsProps> = {}): ChartControlsProps {
  return {
    selectedRange: '24H',
    onSelectRange: vi.fn(),
    metricType: 'volume',
    onToggleMetric: vi.fn(),
    ...overrides,
  };
}

describe('ChartControls', () => {
  it('exposes selected ranges and metrics through aria-pressed', () => {
    render(
      <ChartControls
        {...createProps({ selectedRange: '7D', metricType: 'tvl' })}
      />
    );

    expect(screen.getByRole('button', { name: 'Show data for past 7D' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.getByRole('button', { name: 'Show data for past 24H' })).toHaveAttribute(
      'aria-pressed',
      'false'
    );
    expect(screen.getByRole('button', { name: 'Toggle Total Value Locked metric view' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.getByRole('button', { name: 'Toggle Volume metric view' })).toHaveAttribute(
      'aria-pressed',
      'false'
    );
  });

  it('makes range and metric controls keyboard focusable and operable', async () => {
    const user = userEvent.setup();
    const props = createProps();
    render(<ChartControls {...props} />);

    await user.tab();
    const range24 = screen.getByRole('button', { name: 'Show data for past 24H' });
    expect(range24).toHaveFocus();
    expect(range24).toHaveClass('chart-control-button');

    await user.tab();
    const range7d = screen.getByRole('button', { name: 'Show data for past 7D' });
    expect(range7d).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(props.onSelectRange).toHaveBeenCalledWith('7D');

    await user.keyboard('{Tab}{Tab}{Tab}');
    const volumeToggle = screen.getByRole('button', { name: 'Toggle Volume metric view' });
    expect(volumeToggle).toHaveFocus();
    await user.keyboard(' ');
    expect(props.onToggleMetric).toHaveBeenCalledWith('volume');
  });
});
