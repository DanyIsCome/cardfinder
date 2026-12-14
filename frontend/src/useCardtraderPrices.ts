import { useState } from 'react'
import { skipToken, useQueries, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { fetchCardtraderCheapest, fetchCardtraderOffers, type ApiError, type CardtraderCheapest, type Print } from './api.ts'
import { sortPrints, type CardtraderPrices } from './printSort.ts'
import { isPermanentError } from './queryClient.ts'

// CardTrader allows 1 offers request per second; the server spaces them 1.1 s apart.
export const SECONDS_PER_REQUEST = 1.1
const QUEUE_KEY = 'cardtrader-cheapest'
// The quick check, which starts by itself when a card opens, loads only the printings cheapest on
// Cardmarket: the best CardTrader offer is usually among them, in a few seconds instead of minutes.
// Known limit: a fixed count; a smarter cut-off (e.g. within 2x the cheapest) if 20 proves too few.
export const QUICK_COUNT = 20

export type QueueScope = 'cheapest' | 'all'

// How many printings a scope covers and how many of them have an answer.
export interface QueueProgress {
  size: number
  loaded: number
}

// The server refuses a request that would wait more than 5 seconds for its slot,
// so the printings are asked one at a time, never all together.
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

// What a CardTrader cell shows: not requested yet, waiting in the queue, not found on CardTrader,
// on CardTrader without offers, request failed, or the cheapest offer.
export type CardtraderCell =
  | { status: 'idle' | 'loading' | 'not_found' | 'no_offers' | 'failed' }
  | { status: 'price'; cents: number }

export interface CardtraderColumn {
  cells: Readonly<Record<string, CardtraderCell>>
  // Prices for sorting and the Lowest pill: null when the printing has no offer, undefined when unknown.
  cents: CardtraderPrices
  currency: string | null
  // Answers (price, no offers, not found or a failed request) among the QUICK_COUNT printings
  // cheapest on Cardmarket, and among all of them.
  progress: Record<QueueScope, QueueProgress>
  // The scope being loaded, or null when the queue is idle or stopped.
  running: QueueScope | null
  start: (scope: QueueScope) => void
  stop: () => void
  // Set when CardTrader is disabled on the server (no token) or rejects the token.
  error: ApiError | null
}

// Cheapest CardTrader offer of every printing. Opening a card starts the quick check (at most
// QUICK_COUNT requests, one per second, kept an hour by the server); every printing only on
// start('all'): a card can have over 100 printings, which would keep CardTrader's API busy for minutes.
export function useCardtraderPrices(prints: readonly Print[]): CardtraderColumn {
  const queryClient = useQueryClient()
  // The queue belongs to one card: opening another card drops this choice, its queries unmount
  // and the printings still waiting are aborted.
  const cardKey = prints.map((print) => print.id).join()
  // The user's choice for this card: a scope, or null once stopped. No choice yet: the quick check.
  const [choice, setChoice] = useState<{ card: string; scope: QueueScope | null } | null>(null)
  const running = choice?.card === cardKey ? choice.scope : 'cheapest'

  // Cheapest on Cardmarket first: the printings most likely to be the best deal arrive first.
  const queueOrder = sortPrints(prints, { key: 'eur', direction: 'ascending' })
  const fromQueue = useQueries({
    queries: queueOrder.map((print, index) => ({
      // Own key: the price panel of the selected printing must not wait behind this queue.
      queryKey: [QUEUE_KEY, print.id],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        oneAtATime(() => {
          // Stopped, or the card changed, while this printing was waiting: skip it.
          signal.throwIfAborted()
          return fromPanelOrFetch(queryClient, print.id, signal)
        }),
      enabled: running === 'all' || (running === 'cheapest' && index < QUICK_COUNT),
    })),
  })
  // Offers the price panel loaded (every language) also fill the column, without a request.
  const fromPanel = useQueries({
    queries: queueOrder.map((print) => ({ queryKey: ['cardtrader', print.id, null], queryFn: skipToken })),
  })

  const offers = queueOrder.map((print, index) => {
    const queue = fromQueue[index]
    const panel = fromPanel[index]
    // skipToken queries carry no type: the panel stores CardtraderOffers (a superset) or null here.
    const data = queue.data !== undefined ? queue.data : (panel.data as CardtraderCheapest | null | undefined)
    return { id: print.id, data, cell: cellFor(data, queue.isError, queue.isFetching || panel.isFetching) }
  })
  const cells = Object.fromEntries(offers.map(({ id, cell }) => [id, cell]))
  const cents: CardtraderPrices = Object.fromEntries(
    offers.map(({ id, data }) => [id, data === undefined ? undefined : (data?.cheapest?.price_cents ?? null)]),
  )
  const answered = offers.map(({ cell }) => cell.status !== 'idle' && cell.status !== 'loading')
  const progressOf = (size: number): QueueProgress => ({ size, loaded: answered.slice(0, size).filter(Boolean).length })
  return {
    cells,
    cents,
    currency: offers.find(({ data }) => data)?.data?.currency ?? null,
    progress: { cheapest: progressOf(Math.min(QUICK_COUNT, prints.length)), all: progressOf(prints.length) },
    running,
    start: (scope) => setChoice({ card: cardKey, scope }),
    stop: () => {
      setChoice({ card: cardKey, scope: null })
      // Aborts the printings still waiting; the ones already loaded stay.
      void queryClient.cancelQueries({ queryKey: [QUEUE_KEY] })
    },
    error: fromQueue.map((result) => result.error).find(isPermanentError) ?? null,
  }
}

// The selected printing's panel asks for its offers (every language) as the card opens, and it is
// usually first in the queue: reuse its answer, or wait for its request, rather than ask twice.
// A permanent error there (no token) stops the queue before it sends anything.
// Known limit: only the panel's unfiltered key; a panel filtered by language is asked again.
function fromPanelOrFetch(queryClient: QueryClient, printId: string, signal: AbortSignal): Promise<CardtraderCheapest | null> {
  const queryKey = ['cardtrader', printId, null]
  const panel = queryClient.getQueryState<CardtraderCheapest | null>(queryKey)
  if (panel?.data !== undefined) return Promise.resolve(panel.data)
  if (isPermanentError(panel?.error)) return Promise.reject(panel.error)
  if (panel?.fetchStatus === 'fetching') {
    // fetchQuery joins the request already in flight instead of starting one.
    return queryClient.fetchQuery({ queryKey, queryFn: () => fetchCardtraderOffers(printId, null, signal) })
  }
  return fetchCardtraderCheapest(printId, signal)
}

function cellFor(data: CardtraderCheapest | null | undefined, failed: boolean, fetching: boolean): CardtraderCell {
  if (data === null) return { status: 'not_found' }
  if (data) return data.cheapest ? { status: 'price', cents: data.cheapest.price_cents } : { status: 'no_offers' }
  if (fetching) return { status: 'loading' }
  return { status: failed ? 'failed' : 'idle' }
}
