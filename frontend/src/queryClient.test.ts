import { describe, expect, it } from 'vitest'
import { ApiError } from './api.ts'
import { shouldRetry } from './queryClient.ts'

describe('shouldRetry', () => {
  it('retries network and server errors a limited number of times', () => {
    expect(shouldRetry(0, new ApiError(0, 'network_error', ''))).toBe(true)
    expect(shouldRetry(0, new ApiError(502, 'upstream_error', ''))).toBe(true)
    expect(shouldRetry(2, new ApiError(502, 'upstream_error', ''))).toBe(false)
  })

  it('does not retry client errors or a missing token', () => {
    expect(shouldRetry(0, new ApiError(404, 'not_found', ''))).toBe(false)
    expect(shouldRetry(0, new ApiError(503, 'cardtrader_not_configured', ''))).toBe(false)
  })
})
