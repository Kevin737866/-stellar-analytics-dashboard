import { describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { LEDGER_ADDED_SUBSCRIPTION } from '../../graphql/queries';
import {
  useLedgerAddedSubscription,
  type LedgerAddedEvent,
} from '../useLedgerAddedSubscription';

const { useSubscriptionMock } = vi.hoisted(() => ({
  useSubscriptionMock: vi.fn(),
}));

vi.mock('@apollo/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@apollo/client')>();
  return {
    ...actual,
    useSubscription: (...args: unknown[]) => useSubscriptionMock(...args),
  };
});

const ledgerEvent: LedgerAddedEvent = {
  sequence: 123,
  transactionCount: 4,
  closeTime: '2026-12-23T10:00:00.000Z',
};

describe('useLedgerAddedSubscription (#308)', () => {
  it('subscribes to ledgerAdded and forwards normalized events to the callback', () => {
    let onData: ((result: any) => void) | undefined;
    useSubscriptionMock.mockImplementation((_query: unknown, options: any) => {
      onData = options?.onData;
      return { data: undefined, loading: true };
    });
    const onLedgerAdded = vi.fn();

    renderHook(() => useLedgerAddedSubscription(onLedgerAdded));

    expect(useSubscriptionMock).toHaveBeenCalledWith(
      LEDGER_ADDED_SUBSCRIPTION,
      expect.objectContaining({ onData: expect.any(Function) })
    );

    onData?.({ data: { data: { ledgerAdded: ledgerEvent } } });
    expect(onLedgerAdded).toHaveBeenCalledTimes(1);
    expect(onLedgerAdded).toHaveBeenCalledWith(ledgerEvent);

    onData?.({ data: { data: {} } });
    expect(onLedgerAdded).toHaveBeenCalledTimes(1);
  });

  it('returns the underlying Apollo subscription result', () => {
    const subscriptionResult = { loading: false, data: { ledgerAdded: ledgerEvent } };
    useSubscriptionMock.mockReturnValue(subscriptionResult);

    const { result } = renderHook(() => useLedgerAddedSubscription(vi.fn()));

    expect(result.current).toBe(subscriptionResult);
  });
});
