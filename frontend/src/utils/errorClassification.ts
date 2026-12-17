/**
 * Transient API error classification (issue #317)
 *
 * The dashboard offers a retry button only when retrying can actually help.
 * Network failures, timeouts, rate limits and 5xx responses are transient;
 * validation and authentication errors are not, so the UI points the user at
 * recovery steps instead of an endless retry loop.
 */

export type FetchErrorReason =
  | 'network'
  | 'timeout'
  | 'server'
  | 'rate-limit'
  | 'client'
  | 'unknown';

export interface FetchErrorClassification {
  transient: boolean;
  reason: FetchErrorReason;
}

const TRANSIENT_CODES = new Set([
  'INTERNAL_SERVER_ERROR',
  'SERVICE_UNAVAILABLE',
  'RATE_LIMITED',
  'TIMEOUT',
  'UPSTREAM_ERROR',
]);

const PERMANENT_CODES = new Set([
  'VALIDATION_ERROR',
  'BAD_USER_INPUT',
  'UNAUTHENTICATED',
  'UNAUTHORIZED',
  'FORBIDDEN',
  'NOT_FOUND',
  'GRAPHQL_VALIDATION_FAILED',
]);

const NETWORK_MESSAGE =
  /failed to fetch|networkerror|network error|load failed|fetch failed|econnrefused|econnreset|etimedout|socket hang up/i;
const TIMEOUT_MESSAGE = /timeout|timed out|aborted/i;

function codeOf(graphQLError: any): string | undefined {
  return graphQLError?.extensions?.code ?? graphQLError?.code;
}

export function classifyFetchError(error: unknown): FetchErrorClassification {
  const candidate = error as any;

  const networkError = candidate?.networkError;
  if (networkError) {
    const status = networkError.statusCode ?? networkError.response?.status;
    if (typeof status === 'number') {
      if (status === 429) return { transient: true, reason: 'rate-limit' };
      if (status >= 500) return { transient: true, reason: 'server' };
      if (status >= 400) return { transient: false, reason: 'client' };
    }
    const networkMessage = String(networkError.message ?? '');
    if (TIMEOUT_MESSAGE.test(networkMessage)) {
      return { transient: true, reason: 'timeout' };
    }
    return { transient: true, reason: 'network' };
  }

  const graphQLErrors: any[] = Array.isArray(candidate?.graphQLErrors)
    ? candidate.graphQLErrors
    : [];
  if (graphQLErrors.length > 0) {
    const codes = graphQLErrors.map(codeOf).filter(Boolean) as string[];
    if (codes.some((code) => PERMANENT_CODES.has(code))) {
      return { transient: false, reason: 'client' };
    }
    if (codes.some((code) => TRANSIENT_CODES.has(code))) {
      return codes.includes('RATE_LIMITED')
        ? { transient: true, reason: 'rate-limit' }
        : { transient: true, reason: 'server' };
    }
  }

  const message = String(candidate?.message ?? '');
  if (NETWORK_MESSAGE.test(message)) {
    return { transient: true, reason: 'network' };
  }
  if (TIMEOUT_MESSAGE.test(message)) {
    return { transient: true, reason: 'timeout' };
  }

  // Unknown failures default to retryable: a manual retry is harmless, while
  // hiding the button would leave the user stuck.
  return { transient: true, reason: 'unknown' };
}

export function isTransientFetchError(error: unknown): boolean {
  return classifyFetchError(error).transient;
}
