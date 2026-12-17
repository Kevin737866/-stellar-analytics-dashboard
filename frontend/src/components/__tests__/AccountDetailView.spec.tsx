import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AccountDetailView } from '../AccountDetailView';
import {
  ACCOUNT_OPERATION_STATS_QUERY,
  ACCOUNT_QUERY,
  ACCOUNT_TRUSTLINES_QUERY,
  TRANSACTIONS_QUERY,
} from '../../graphql/queries';
import { clearKnownAccounts } from '../../hooks/useKnownAccounts';

const { useQueryMock } = vi.hoisted(() => ({ useQueryMock: vi.fn() }));

vi.mock('@apollo/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@apollo/client')>();
  return { ...actual, useQuery: useQueryMock };
});

const ACCOUNT_ID = `G${'A'.repeat(55)}`;

describe('AccountDetailView', () => {
  beforeEach(() => {
    clearKnownAccounts();
    useQueryMock.mockReset();
    useQueryMock.mockImplementation((document) => {
      if (document === ACCOUNT_QUERY) {
        return {
          loading: false,
          error: undefined,
          data: {
            account: {
              accountId: ACCOUNT_ID,
              balance: '1000.0000000',
              buyingLiabilities: '1.0000000',
              sellingLiabilities: '2.0000000',
              numSubentries: 2,
              signers: '[]',
              lastModifiedLedger: 123456,
              createdAt: '2024-01-01T00:00:00Z',
              updatedAt: '2024-01-02T00:00:00Z',
            },
          },
        };
      }
      if (document === ACCOUNT_TRUSTLINES_QUERY) {
        return {
          loading: false,
          error: undefined,
          data: {
            accountTrustlines: [
              {
                assetType: 'credit_alphanum4',
                assetCode: 'USDC',
                assetIssuer: `G${'C'.repeat(55)}`,
                balance: '250.0000000',
                limit: '10000.0000000',
                buyingLiabilities: '0.0000000',
                sellingLiabilities: '0.0000000',
                isAuthorized: true,
                lastModifiedLedger: 123450,
                sponsor: null,
              },
            ],
          },
        };
      }
      if (document === ACCOUNT_OPERATION_STATS_QUERY) {
        return {
          loading: false,
          error: undefined,
          data: {
            accountOperationStats: {
              accountId: ACCOUNT_ID,
              total: 42,
              last24h: 3,
              last7d: 10,
              last30d: 25,
            },
          },
        };
      }
      if (document === TRANSACTIONS_QUERY) {
        return {
          loading: false,
          error: undefined,
          data: {
            transactions: {
              edges: [
                {
                  node: {
                    id: 'tx-1',
                    hash: 'abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890',
                    successful: true,
                    ledger: 123456,
                    createdAt: '2024-01-02T00:00:00Z',
                    feeCharged: 100,
                    operationCount: 2,
                  },
                },
              ],
            },
          },
        };
      }
      return { loading: false, error: undefined, data: undefined };
    });
  });

  it('renders balances, operation counts, trustlines, and recent transactions', () => {
    render(<AccountDetailView accountId={ACCOUNT_ID} onBack={vi.fn()} />);

    expect(screen.getByText('1,000 XLM')).toBeInTheDocument();
    expect(screen.getByText('42')).toBeInTheDocument();
    expect(screen.getByText('USDC')).toBeInTheDocument();
    expect(screen.getByText('Authorized')).toBeInTheDocument();
    expect(screen.getByText('abcdef1234…34567890')).toBeInTheDocument();
    expect(screen.getAllByText(/123456/).length).toBeGreaterThan(0);
  });

  it('saves a local alias for the account', async () => {
    const user = userEvent.setup();
    render(<AccountDetailView accountId={ACCOUNT_ID} onBack={vi.fn()} />);

    await user.type(screen.getByLabelText('Local alias'), 'Treasury');
    await user.click(screen.getByRole('button', { name: 'Save alias' }));

    expect(screen.getByText('Alias saved.')).toBeInTheDocument();
    const stored = JSON.parse(localStorage.getItem('stellar-analytics-known-accounts') || '[]');
    expect(stored[0]).toMatchObject({ accountId: ACCOUNT_ID, alias: 'Treasury' });
  });
});
