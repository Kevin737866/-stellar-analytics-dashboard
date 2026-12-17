import { describe, expect, it } from 'vitest';
import { classifyFetchError, isTransientFetchError } from '../errorClassification';

function apolloError(overrides: Record<string, unknown>) {
  return { message: 'Response not successful', ...overrides } as Error;
}

describe('classifyFetchError', () => {
  it('treats a network failure without a status code as transient', () => {
    const error = apolloError({ networkError: new Error('Failed to fetch') });

    expect(classifyFetchError(error)).toEqual({ transient: true, reason: 'network' });
  });

  it('treats 5xx responses as transient server errors', () => {
    const error = apolloError({
      networkError: Object.assign(new Error('Internal Server Error'), { statusCode: 503 }),
    });

    expect(classifyFetchError(error)).toEqual({ transient: true, reason: 'server' });
  });

  it('treats 429 responses as transient rate limiting', () => {
    const error = apolloError({
      networkError: Object.assign(new Error('Too Many Requests'), { statusCode: 429 }),
    });

    expect(classifyFetchError(error)).toEqual({ transient: true, reason: 'rate-limit' });
  });

  it('treats 4xx responses as permanent client errors', () => {
    const error = apolloError({
      networkError: Object.assign(new Error('Bad Request'), { statusCode: 400 }),
    });

    expect(classifyFetchError(error)).toEqual({ transient: false, reason: 'client' });
  });

  it('detects timeouts reported as network errors', () => {
    const error = apolloError({ networkError: new Error('Request timeout') });

    expect(classifyFetchError(error)).toEqual({ transient: true, reason: 'timeout' });
  });

  it('treats GraphQL server-side error codes as transient', () => {
    const error = apolloError({
      graphQLErrors: [{ message: 'boom', extensions: { code: 'INTERNAL_SERVER_ERROR' } }],
    });

    expect(classifyFetchError(error)).toEqual({ transient: true, reason: 'server' });
  });

  it('treats GraphQL rate limiting as transient', () => {
    const error = apolloError({
      graphQLErrors: [{ message: 'slow down', extensions: { code: 'RATE_LIMITED' } }],
    });

    expect(classifyFetchError(error)).toEqual({ transient: true, reason: 'rate-limit' });
  });

  it('treats validation and auth errors as permanent', () => {
    for (const code of ['VALIDATION_ERROR', 'UNAUTHORIZED', 'NOT_FOUND']) {
      const error = apolloError({
        graphQLErrors: [{ message: 'nope', extensions: { code } }],
      });

      expect(classifyFetchError(error)).toEqual({ transient: false, reason: 'client' });
    }
  });

  it('classifies a plain "Failed to fetch" error as transient', () => {
    expect(classifyFetchError(new TypeError('Failed to fetch'))).toEqual({
      transient: true,
      reason: 'network',
    });
  });

  it('defaults unknown failures to retryable', () => {
    expect(classifyFetchError(new Error('something odd'))).toEqual({
      transient: true,
      reason: 'unknown',
    });
  });

  it('handles non-Error values without throwing', () => {
    expect(classifyFetchError(undefined)).toEqual({ transient: true, reason: 'unknown' });
    expect(classifyFetchError('boom')).toEqual({ transient: true, reason: 'unknown' });
  });
});

describe('isTransientFetchError', () => {
  it('returns false only for permanent errors', () => {
    const permanent = apolloError({
      graphQLErrors: [{ message: 'bad', extensions: { code: 'BAD_USER_INPUT' } }],
    });

    expect(isTransientFetchError(permanent)).toBe(false);
    expect(isTransientFetchError(new Error('Failed to fetch'))).toBe(true);
  });
});
