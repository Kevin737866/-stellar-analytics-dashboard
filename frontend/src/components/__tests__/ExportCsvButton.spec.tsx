import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ExportCsvButton } from '../ExportCsvButton';

const { exportToCSVMock } = vi.hoisted(() => ({ exportToCSVMock: vi.fn() }));

vi.mock('../../utils/exportUtils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../utils/exportUtils')>();
  return { ...actual, exportToCSV: exportToCSVMock };
});

beforeEach(() => {
  exportToCSVMock.mockReset();
  exportToCSVMock.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ExportCsvButton', () => {
  it('exports the supplied rows with a sanitized filename', async () => {
    const user = userEvent.setup();
    const rows = [
      { sequence: 1, closedAt: '2026-01-01T00:00:00Z' },
      { sequence: 2, closedAt: '2026-01-01T00:00:05Z' },
    ];

    render(<ExportCsvButton data={rows} filename="ledgers export" />);

    await user.click(screen.getByRole('button', { name: 'Export CSV' }));

    await waitFor(() => {
      expect(exportToCSVMock).toHaveBeenCalledWith(rows, 'ledgers-export');
    });
  });

  it('disables export when there are no rows', () => {
    render(<ExportCsvButton data={[]} filename="ledgers" />);

    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeDisabled();
  });

  it('surfaces an error when the download fails', async () => {
    const user = userEvent.setup();
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    exportToCSVMock.mockRejectedValueOnce(new Error('disk full'));

    render(<ExportCsvButton data={[{ sequence: 1 }]} filename="ledgers" />);
    await user.click(screen.getByRole('button', { name: 'Export CSV' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Export failed. Please try again.'
    );
    expect(consoleError).toHaveBeenCalled();
  });
});
