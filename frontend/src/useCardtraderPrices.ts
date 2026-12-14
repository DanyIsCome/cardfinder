import { useQueries } from '@tanstack/react-query'
import { fetchCardtraderOffers, type ApiError, type Print } from './api.ts'
import type { CardtraderPrices } from './printSort.ts'
import { isPermanentError } from './queryClient.ts'

// CardTrader allows 1 offers request per second, and the server refuses a request that would
// wait more than 5 seconds. So the printings are asked one at a time, never all together.
let tail: Promise<unknown> = Promise.resolve()
let queued = 0
// A missing or rejected token fails every request the same way: stop asking until the queue empties.
let stopError: ApiError | null = null

function oneAtATime<T>(task: () => Promise<T>): Promise<T> {
  queued += 1
  const run = tail
    .then(() => {
      if (stopError) throw stopError
      return task()
    })
    .catch((error: unknown) => {
      if (isPermanentError(error)) stopError = error
      throw error
    })
    .finally(() => {
      queued -= 1
      if (queued === 0) stopError = null
    })
  tail = run.catch(() => undefined)
  return run
}

export interface CardtraderColumn {
  cents: CardtraderPrices
  currency: string | null
  loaded: number
  isComplete: boolean
  // Set when CardTrader is disabled on the server (no token) or rejects the token.
  error: ApiError | null
}

// Cheapest CardTrader offer of every printing, in Scryfall order, filled in as they arrive.
// Own query key: the price panel of the selected printing must not wait behind this queue.
// The server caches offers for 10 minutes, so the panel's own request then costs no quota.
export function useCardtraderPrices(prints: readonly Print[]): CardtraderColumn {
  const results = useQueries({
    queries: prints.map((print) => ({
      queryKey: ['cardtrader-cheapest', print.id],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        oneAtATime(() => {
          // The card changed while this printing was waiting: skip it.
          signal.throwIfAborted()
          return fetchCardtraderOffers(print.id, null, signal)
        }),
    })),
  })

  const cents = Object.fromEntries(
    prints.map((print, index) => {
      const { isPending, data } = results[index]
      return [print.id, isPending ? undefined : (data?.cheapest?.price_cents ?? null)]
    }),
  )
  const loaded = results.filter((result) => !result.isPending).length
  return {
    cents,
    currency: results.find((result) => result.data)?.data?.currency ?? null,
    loaded,
    isComplete: loaded === prints.length,
    error: results.map((result) => result.error).find(isPermanentError) ?? null,
  }
}
