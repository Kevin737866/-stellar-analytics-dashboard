import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AccountExplorer } from '../AccountExplorer';
import { clearKnownAccounts } from '../../hooks/useKnownAccounts';

const { useQueryMock } = vi.hoisted(() => ({ useQueryMock: vi.fn() }));

vi.mock('@apollo/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@apollo/client')>();
  return { ...actual, useQuery: useQueryMock };
});

const ACCOUNT_ID = `G${'A'.repeat(55)}`;

describe('AccountExplorer', () => {
  beforeEach(() => {
    clearKnownAccounts();
    useQueryMock.mockReset();
    useQueryMock.mockReturnValue({ data: undefined, loading: false });
  });

  it('rejects an incomplete account ID', async () => {
    const user = userEvent.setup();
    render(<AccountExplorer onSelect={vi.fn()} />);

    await user.type(screen.getByRole('combobox', { name: 'Account ID or alias' }), 'GABC');
    await user.click(screen.getByRole('button', { name: 'View account' }));

    expect(
      screen.getByText('Enter a valid Stellar account ID (56 characters starting with G).')
    ).toBeInTheDocument();
  });

  it('opens the detail view for a valid account ID', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<AccountExplorer onSelect={onSelect} />);

    await user.type(screen.getByRole('combobox', { name: 'Account ID or alias' }), ACCOUNT_ID);
    await user.click(screen.getByRole('button', { name: 'View account' }));

    expect(onSelect).toHaveBeenCalledWith(ACCOUNT_ID);
  });
});
