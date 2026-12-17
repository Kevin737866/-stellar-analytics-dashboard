import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MockedProvider, type MockedProviderProps } from '@apollo/client/testing';
import {
  TransactionDetailModal,
  collectRelatedAccounts,
  extractAssetChanges,
  type TransactionDetail,
  type TransactionOperation,
} from '../TransactionDetailModal';
import { TRANSACTION_DETAIL_QUERY } from '../../graphql/queries';

const HASH = 'a'.repeat(64);
const SOURCE = `G${'A'.repeat(55)}`;
const FEE_ACCOUNT = `G${'A'.repeat(54)}B`;
const DESTINATION = `G${'B'.repeat(55)}`;
const ISSUER = `G${'C'.repeat(55)}`;

function operation(overrides: Partial<TransactionOperation> = {}): TransactionOperation {
  return {
    id: 'op-1',
    type: 'payment',
    sourceAccount: SOURCE,
    operationIndex: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    details: {
      asset_type: 'credit_alphanum4',
      asset_code: 'USDC',
      asset_issuer: ISSUER,
      amount: '10.5',
      from: SOURCE,
      to: DESTINATION,
    },
    ...overrides,
  };
}

function transaction(overrides: Partial<TransactionDetail> = {}): TransactionDetail {
  return {
    id: 'tx-1',
    hash: HASH,
    successful: true,
    ledger: 123,
    createdAt: '2026-01-01T00:00:00.000Z',
    sourceAccount: SOURCE,
    feeAccount: FEE_ACCOUNT,
    feeCharged: 100,
    maxFee: 200,
    operationCount: 1,
    memoType: 'text',
    memo: 'hello',
    operations: [operation()],
    ...overrides,
  };
}

function withTypenames(tx: TransactionDetail) {
  return {
    __typename: 'Transaction',
    ...tx,
    operations: tx.operations.map((op) => ({ __typename: 'Operation', ...op })),
  };
}

function renderModal(
  hash: string | null,
  mocks: MockedProviderProps['mocks'],
  onClose = vi.fn(),
  onAccountClick?: (account: string) => void
) {
  return {
    onClose,
    ...render(
      <MockedProvider mocks={mocks}>
        <TransactionDetailModal
          hash={hash}
          onClose={onClose}
          onAccountClick={onAccountClick}
        />
      </MockedProvider>
    ),
  };
}

describe('TransactionDetailModal', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders memo, operation details, asset changes and related accounts', async () => {
    const mocks = [
      {
        request: { query: TRANSACTION_DETAIL_QUERY, variables: { hash: HASH } },
        result: { data: { transaction: withTypenames(transaction()) } },
      },
    ];

    renderModal(HASH, mocks);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Transaction details')).toBeInTheDocument();
    expect(await screen.findByText('hello (text)')).toBeInTheDocument();
    expect(screen.getByText('#123')).toBeInTheDocument();
    expect(screen.getByText('#0 payment')).toBeInTheDocument();
    expect(screen.getAllByText('10.5').length).toBeGreaterThan(0);
    expect(screen.getAllByText('USDC (GCCC…CCCC)').length).toBeGreaterThan(0);
    expect(screen.getByText('Related accounts')).toBeInTheDocument();
  });

  it('calls onAccountClick when an account link is followed', async () => {
    const mocks = [
      {
        request: { query: TRANSACTION_DETAIL_QUERY, variables: { hash: HASH } },
        result: { data: { transaction: withTypenames(transaction()) } },
      },
    ];
    const onAccountClick = vi.fn();

    renderModal(HASH, mocks, vi.fn(), onAccountClick);

    await screen.findByText('hello (text)');
    fireEvent.click(screen.getAllByTitle(SOURCE)[0]);

    expect(onAccountClick).toHaveBeenCalledWith(SOURCE);
  });

  it('closes when the close button is clicked', async () => {
    const mocks = [
      {
        request: { query: TRANSACTION_DETAIL_QUERY, variables: { hash: HASH } },
        result: { data: { transaction: withTypenames(transaction()) } },
      },
    ];
    const { onClose } = renderModal(HASH, mocks);

    await screen.findByText('hello (text)');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(onClose).toHaveBeenCalled();
  });

  it('closes on Escape', async () => {
    const mocks = [
      {
        request: { query: TRANSACTION_DETAIL_QUERY, variables: { hash: HASH } },
        result: { data: { transaction: withTypenames(transaction()) } },
      },
    ];
    const { onClose } = renderModal(HASH, mocks);

    await screen.findByText('hello (text)');
    fireEvent.keyDown(document, { key: 'Escape' });

    expect(onClose).toHaveBeenCalled();
  });

  it('shows an error message when the query fails', async () => {
    const mocks = [
      {
        request: { query: TRANSACTION_DETAIL_QUERY, variables: { hash: HASH } },
        error: new Error('boom'),
      },
    ];

    renderModal(HASH, mocks);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Unable to load transaction details.'
      );
    });
  });

  it('renders nothing when no hash is selected', () => {
    const { container } = renderModal(null, []);

    expect(container).toBeEmptyDOMElement();
  });
});

describe('extractAssetChanges', () => {
  it('derives a payment asset movement', () => {
    const changes = extractAssetChanges([operation()]);

    expect(changes).toEqual([
      {
        account: SOURCE,
        asset: 'USDC (GCCC…CCCC)',
        amount: '10.5',
        direction: 'out',
      },
      {
        account: DESTINATION,
        asset: 'USDC (GCCC…CCCC)',
        amount: '10.5',
        direction: 'in',
      },
    ]);
  });

  it('derives both legs of a path payment', () => {
    const changes = extractAssetChanges([
      operation({
        type: 'path_payment_strict_receive',
        details: {
          source_asset_type: 'native',
          source_amount: '20',
          destination_asset_type: 'credit_alphanum4',
          destination_asset_code: 'USDC',
          destination_asset_issuer: ISSUER,
          amount: '10',
          to: DESTINATION,
        },
      }),
    ]);

    expect(changes).toEqual([
      { account: SOURCE, asset: 'XLM', amount: '20', direction: 'out' },
      {
        account: DESTINATION,
        asset: 'USDC (GCCC…CCCC)',
        amount: '10',
        direction: 'in',
      },
    ]);
  });

  it('ignores operations without asset information', () => {
    expect(extractAssetChanges([operation({ type: 'set_options', details: {} })])).toEqual([]);
  });
});

describe('collectRelatedAccounts', () => {
  it('returns unique valid accounts from the transaction and its operations', () => {
    const accounts = collectRelatedAccounts(
      transaction({
        operations: [
          operation(),
          operation({ id: 'op-2', sourceAccount: SOURCE, details: { from: SOURCE, to: 'not-an-account' } }),
        ],
      })
    );

    expect(accounts).toEqual([SOURCE, FEE_ACCOUNT, DESTINATION]);
  });
});
