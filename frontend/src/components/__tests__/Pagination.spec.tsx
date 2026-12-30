import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { Pagination, type PaginationProps } from '../Pagination';

vi.mock('react-i18next', () => ({
  useTranslation: () => {
    const messages: Record<string, string> = {
      'pagination.showing': 'Showing {{current}} of {{total}}',
      'pagination.pageOf': 'Page {{current}} of {{total}}',
    };
    return {
      t: (key: string, options?: Record<string, unknown>) => {
        const template = messages[key] ?? key;
        if (!options) return template;
        return template.replace(/{{(\w+)}}/g, (_, name: string) =>
          String(options[name] ?? '')
        );
      },
    };
  },
}));

describe('Pagination', () => {
  let observeMock: ReturnType<typeof vi.fn>;
  let disconnectMock: ReturnType<typeof vi.fn>;
  let intersectionCallback: IntersectionObserverCallback | null = null;

  beforeEach(() => {
    observeMock = vi.fn();
    disconnectMock = vi.fn();
    intersectionCallback = null;

    class MockIntersectionObserver implements IntersectionObserver {
      readonly root = null;
      readonly rootMargin = '';
      readonly thresholds = [];

      constructor(cb: IntersectionObserverCallback) {
        intersectionCallback = cb;
      }

      observe = observeMock;
      unobserve = vi.fn();
      disconnect = disconnectMock;
      takeRecords = () => [];
    }

    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  function createProps(overrides: Partial<PaginationProps> = {}): PaginationProps {
    return {
      totalCount: 100,
      pageInfo: {
        hasNextPage: true,
        hasPreviousPage: false,
        startCursor: 'cursor-1',
        endCursor: 'cursor-1',
      },
      pageSize: 10,
      onPageSizeChange: vi.fn(),
      onLoadNext: vi.fn(),
      onLoadPrevious: vi.fn(),
      currentCursor: null,
      previousCursors: [],
      onGoToPage: vi.fn(),
      ...overrides,
    };
  }

  it('displays item summary, page indicator, and page size options', () => {
    render(<Pagination {...createProps()} />);

    expect(screen.getByText('Showing 10 of 100')).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 10')).toBeInTheDocument();
    const select = screen.getByRole('combobox');
    expect(select).toHaveValue('10');
    expect(screen.getByRole('option', { name: '10' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: '25' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: '50' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: '100' })).toBeInTheDocument();
  });

  it('calls onPageSizeChange when selecting a new page size', () => {
    const props = createProps();
    render(<Pagination {...props} />);

    fireEvent.change(screen.getByRole('combobox'), { target: { value: '25' } });
    expect(props.onPageSizeChange).toHaveBeenCalledWith(25);
  });

  it('uses PageInfo.hasPreviousPage to enable and disable Previous', () => {
    const firstPageProps = createProps({
      previousCursors: [],
      pageInfo: {
        hasNextPage: true,
        hasPreviousPage: false,
        startCursor: 'cursor-1',
        endCursor: 'cursor-1',
      },
    });
    const { rerender } = render(<Pagination {...firstPageProps} />);

    const prevButton = screen.getByRole('button', { name: 'pagination.previous' });
    expect(prevButton).toBeDisabled();

    const secondPageProps = createProps({
      previousCursors: [''],
      pageInfo: {
        hasNextPage: true,
        hasPreviousPage: true,
        startCursor: 'cursor-2',
        endCursor: 'cursor-2',
      },
    });
    rerender(<Pagination {...secondPageProps} />);

    const enabledPrev = screen.getByRole('button', { name: 'pagination.previous' });
    expect(enabledPrev).toBeEnabled();
    fireEvent.click(enabledPrev);
    expect(secondPageProps.onLoadPrevious).toHaveBeenCalledTimes(1);
  });

  it('calls onLoadNext with endCursor and disables Next without a usable cursor', () => {
    const props = createProps({
      pageInfo: {
        hasNextPage: true,
        hasPreviousPage: false,
        startCursor: 'cursor-1',
        endCursor: 'cursor-next',
      },
    });
    const { rerender } = render(<Pagination {...props} />);

    const nextButton = screen.getByRole('button', { name: 'pagination.next' });
    expect(nextButton).toBeEnabled();
    fireEvent.click(nextButton);
    expect(props.onLoadNext).toHaveBeenCalledWith('cursor-next');

    rerender(
      <Pagination
        {...createProps({
          pageInfo: {
            hasNextPage: false,
            hasPreviousPage: true,
            startCursor: null,
            endCursor: null,
          },
        })}
      />
    );
    expect(screen.getByRole('button', { name: 'pagination.next' })).toBeDisabled();

    rerender(
      <Pagination
        {...createProps({
          pageInfo: {
            hasNextPage: true,
            hasPreviousPage: true,
            startCursor: null,
            endCursor: null,
          },
        })}
      />
    );
    expect(screen.getByRole('button', { name: 'pagination.next' })).toBeDisabled();
  });

  it('enables page numbers only for reachable cursor-paginated pages', () => {
    const props = createProps({
      totalCount: 100,
      pageSize: 10,
      previousCursors: [''],
      pageInfo: {
        hasNextPage: true,
        hasPreviousPage: true,
        startCursor: 'cursor-2',
        endCursor: 'cursor-2',
      },
    });
    render(<Pagination {...props} />);

    // currentPage = 2, totalPages = 10 -> renders pages 1..5
    expect(screen.getByRole('button', { name: '1' })).toBeEnabled();
    const currentPageButton = screen.getByRole('button', { name: '2' });
    expect(currentPageButton).toBeDisabled();
    expect(currentPageButton).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('button', { name: '3' })).toBeEnabled();
    expect(screen.getByRole('button', { name: '4' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '5' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: '6' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '1' }));
    expect(props.onGoToPage).toHaveBeenCalledWith(1);

    fireEvent.click(screen.getByRole('button', { name: '3' }));
    expect(props.onLoadNext).toHaveBeenCalledWith('cursor-2');
  });

  it('switches to infinite scroll mode and triggers onLoadNext on intersection', () => {
    const props = createProps({
      pageInfo: {
        hasNextPage: true,
        hasPreviousPage: false,
        startCursor: 'cursor-1',
        endCursor: 'cursor-scroll',
      },
    });
    render(<Pagination {...props} />);

    fireEvent.click(screen.getByRole('button', { name: 'pagination.enableInfiniteScroll' }));

    expect(observeMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'pagination.next' })).not.toBeInTheDocument();

    intersectionCallback?.(
      [{ isIntersecting: true } as IntersectionObserverEntry],
      {} as IntersectionObserver
    );
    expect(props.onLoadNext).toHaveBeenCalledWith('cursor-scroll');

    fireEvent.click(screen.getByRole('button', { name: 'pagination.switchToPageNav' }));
    expect(disconnectMock).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'pagination.next' })).toBeInTheDocument();
  });
});
