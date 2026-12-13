import { QueryClient } from '@tanstack/react-query'
import { ApiError } from './api.ts'

const MAX_RETRIES = 2
// Errors that retrying cannot fix, even though they are 5xx.
const PERMANENT_ERROR_CODES = new Set(['cardtrader_not_configured', 'upstream_unauthorized'])

export function isPermanentError(error: unknown): error is ApiError {
  return error instanceof ApiError && PERMANENT_ERROR_CODES.has(error.code)
}

export function shouldRetry(failureCount: number, error: Error): boolean {
  if (failureCount >= MAX_RETRIES) return false
  if (isPermanentError(error)) return false
  if (!(error instanceof ApiError)) return true
  // Retry network failures and server errors; 4xx (bad input, not found) are final.
  return error.status === 0 || error.status >= 500
}

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: shouldRetry,
        // Prices refresh at most every few minutes server-side; no need to refetch on focus.
        refetchOnWindowFocus: false,
        staleTime: 5 * 60_000,
      },
    },
  })
}
