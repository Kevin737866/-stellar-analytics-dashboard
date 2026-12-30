import { EventEmitter } from 'events';
import {
  startLedgerEventListener,
  type LedgerEventListenerClient,
} from '../pg-listener';
import { EVENTS } from '../pubsub';

class FakePgClient extends EventEmitter {
  connect = jest.fn().mockResolvedValue(undefined);
  query = jest.fn().mockResolvedValue({});
  end = jest.fn().mockResolvedValue(undefined);
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

const silentLogger = {
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
};

describe('startLedgerEventListener', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('forwards ledger_events notifications to the ledgerAdded pubsub channel', async () => {
    const fakeClient = new FakePgClient();
    const publish = jest.fn().mockResolvedValue(undefined);

    const handle = startLedgerEventListener('postgres://test', {
      createClient: () => fakeClient as unknown as LedgerEventListenerClient,
      publish,
      logger: silentLogger,
    });

    await flush();
    expect(fakeClient.connect).toHaveBeenCalledTimes(1);
    expect(fakeClient.query).toHaveBeenCalledWith('LISTEN ledger_events');

    fakeClient.emit('notification', {
      channel: 'ledger_events',
      payload: JSON.stringify({
        sequence: 55,
        transactionCount: 4,
        closeTime: '2026-12-23T00:00:00.000Z',
      }),
    });
    await flush();

    expect(publish).toHaveBeenCalledWith(EVENTS.LEDGER_ADDED, {
      ledgerAdded: {
        sequence: 55,
        transactionCount: 4,
        closeTime: '2026-12-23T00:00:00.000Z',
      },
    });

    await handle.stop();
    expect(fakeClient.query).toHaveBeenCalledWith('UNLISTEN ledger_events');
    expect(fakeClient.end).toHaveBeenCalledTimes(1);
  });

  it('normalizes raw ledger rows and ignores malformed notifications', async () => {
    const fakeClient = new FakePgClient();
    const publish = jest.fn().mockResolvedValue(undefined);

    const handle = startLedgerEventListener('postgres://test', {
      createClient: () => fakeClient as unknown as LedgerEventListenerClient,
      publish,
      logger: silentLogger,
    });
    await flush();

    fakeClient.emit('notification', { channel: 'ledger_events', payload: '{not-json' });
    fakeClient.emit('notification', {
      channel: 'ledger_events',
      payload: JSON.stringify({ sequence: 'bad' }),
    });
    fakeClient.emit('notification', {
      channel: 'other_channel',
      payload: JSON.stringify({ sequence: 1, transactionCount: 1, closeTime: 'now' }),
    });
    await flush();
    expect(publish).not.toHaveBeenCalled();

    fakeClient.emit('notification', {
      channel: 'ledger_events',
      payload: JSON.stringify({
        sequence: 56,
        successful_transaction_count: 2,
        failed_transaction_count: 1,
        closed_at: '2026-12-23T00:00:05.000Z',
      }),
    });
    await flush();

    expect(publish).toHaveBeenCalledWith(EVENTS.LEDGER_ADDED, {
      ledgerAdded: expect.objectContaining({
        sequence: 56,
        transactionCount: 3,
        closeTime: '2026-12-23T00:00:05.000Z',
      }),
    });

    await handle.stop();
  });
});
