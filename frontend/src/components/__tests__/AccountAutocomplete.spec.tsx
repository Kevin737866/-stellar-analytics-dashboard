import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useState } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AccountAutocomplete } from '../AccountAutocomplete';
import { accountAlias, clearKnownAccounts, rememberKnownAccount } from '../../hooks/useKnownAccounts';

const { useQueryMock } = vi.hoisted(() => ({ useQueryMock: vi.fn() }));

vi.mock('@apollo/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@apollo/client')>();
  return { ...actual, useQuery: useQueryMock };
});

const KNOWN_ACCOUNT = `G${'A'.repeat(55)}`;
const API_ACCOUNT = `G${'B'.repeat(55)}`;

function Harness({ onSelect }: { onSelect: (accountId: string) => void }) {
  const [value, setValue] = useState('');
  return (
    <AccountAutocomplete
      value={value}
      onChange={setValue}
      onSelect={onSelect}
      label="Account ID or alias"
    />
  );
}

function renderAutocomplete(onSelect = vi.fn()) {
  render(<Harness onSelect={onSelect} />);
  return { onSelect, input: screen.getByRole('combobox', { name: 'Account ID or alias' }) };
}

describe('AccountAutocomplete', () => {
  beforeEach(() => {
    clearKnownAccounts();
    useQueryMock.mockReset();
    useQueryMock.mockReturnValue({ data: undefined, loading: false });
  });

  it('suggests known accounts by alias and selects them', async () => {
    const user = userEvent.setup();
    rememberKnownAccount(KNOWN_ACCOUNT, 'Treasury');
    const { onSelect, input } = renderAutocomplete();

    await user.click(input);
    await user.type(input, 'Treas');

    const option = await screen.findByRole('option', { name: /Treasury/ });
    await user.click(option);

    expect(onSelect).toHaveBeenCalledWith(KNOWN_ACCOUNT);
  });

  it('shows account ID prefix results from the API', async () => {
    const user = userEvent.setup();
    useQueryMock.mockReturnValue({
      data: {
        accounts: {
          edges: [
            {
              node: {
                accountId: API_ACCOUNT,
                balance: '1234.5000000',
                assetType: 'native',
              },
            },
          ],
          totalCount: 1,
        },
      },
      loading: false,
    });

    const { onSelect, input } = renderAutocomplete();
    await user.click(input);
    await user.type(input, 'GAB');

    const option = await screen.findByRole('option', { name: new RegExp(accountAlias(API_ACCOUNT)) });
    await waitFor(() =>
      expect(useQueryMock).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ variables: { filter: { accountIdPrefix: 'GAB' } } })
      )
    );

    await user.click(option);
    expect(onSelect).toHaveBeenCalledWith(API_ACCOUNT);
  });

  it('allows selecting a complete account ID with the keyboard', async () => {
    const user = userEvent.setup();
    const { onSelect, input } = renderAutocomplete();

    await user.click(input);
    await user.type(input, KNOWN_ACCOUNT);

    await waitFor(() => expect(screen.getByRole('listbox')).toBeInTheDocument());
    await user.keyboard('{ArrowDown}{Enter}');

    expect(onSelect).toHaveBeenCalledWith(KNOWN_ACCOUNT);
  });

  it('reports when no accounts match', async () => {
    const user = userEvent.setup();
    const { input } = renderAutocomplete();

    await user.click(input);
    await user.type(input, 'GZZ');

    expect(await screen.findByText('No matching accounts found.')).toBeInTheDocument();
  });
});
