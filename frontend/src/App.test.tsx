import { describe, expect, it, vi } from 'vitest'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { App } from './App.tsx'
import { renderWithClient } from './test/render.tsx'
import { API, cmrOffers, server, solRing } from './test/server.ts'

async function searchSolRing() {
  renderWithClient(<App />)
  await userEvent.type(screen.getByRole('combobox'), 'sol')
  await userEvent.click(await screen.findByRole('option', { name: 'Sol Ring' }))
}

describe('App', () => {
  it('shows the data sources and the Wizards of the Coast Fan Content notice in the footer', () => {
    renderWithClient(<App />)

    const footer = screen.getByRole('contentinfo')
    expect(footer).toHaveTextContent('Not affiliated with Scryfall, Cardmarket or CardTrader.')
    expect(footer).toHaveTextContent(
      'CardFinder is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. ' +
        'Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.',
    )
    expect(within(footer).getByRole('link', { name: 'Fan Content Policy' })).toHaveAttribute(
      'href',
      'https://company.wizards.com/en/legal/fancontentpolicy',
    )
  })

  it('shows a card, its printings and both prices for the cheapest printing', async () => {
    await searchSolRing()

    expect(await screen.findByRole('heading', { name: 'Sol Ring' })).toBeInTheDocument()
    expect(window.location.search).toBe('?card=Sol+Ring')
    expect(screen.getByRole('button', { name: 'Commander Legends' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Commander Legends · #472 · Artifact')).toBeInTheDocument()

    const prices = screen.getByRole('region', { name: 'Prices for Commander Legends' })
    expect(within(prices).getByText('Daily reference price')).toBeInTheDocument()
    expect(within(prices).getAllByText('€1.20').length).toBeGreaterThan(0)
    expect(within(prices).getByText('Live offers')).toBeInTheDocument()
    expect(await within(prices).findByText('Cheapest offer')).toBeInTheDocument()
    expect(within(prices).getAllByText('€0.95').length).toBeGreaterThan(0)
    expect(within(prices).getByRole('link', { name: 'Buy on CardTrader' })).toHaveAttribute(
      'href',
      'https://www.cardtrader.com/cards/55',
    )
    expect(within(prices).getByRole('link', { name: 'Search on Cardmarket' })).toHaveAttribute(
      'href',
      expect.stringContaining('cardmarket.com'),
    )
  })

  it('switches printing and explains when it is not on CardTrader', async () => {
    await searchSolRing()

    await userEvent.click(await screen.findByRole('button', { name: 'Limited Edition Alpha' }))

    const prices = screen.getByRole('region', { name: 'Prices for Limited Edition Alpha' })
    expect(await within(prices).findByText('Not found on CardTrader')).toBeInTheDocument()
    // CardTrader's site search finds nothing without a login: no link.
    expect(within(prices).queryByRole('link', { name: /search/i })).not.toBeInTheDocument()
    expect(screen.getByText('Limited Edition Alpha · #270 · Artifact')).toBeInTheDocument()
    expect(within(prices).getAllByText('€1,500.00').length).toBeGreaterThan(0)
  })

  it('says the first CardTrader request for a set can be slow, after a few seconds of waiting', async () => {
    server.use(http.get(`${API}/prints/print-lea/cardtrader`, () => delay('infinite')))
    await searchSolRing()
    await screen.findByRole('region', { name: 'Prices for Commander Legends' })
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      await userEvent.click(screen.getByRole('button', { name: 'Limited Edition Alpha' }))
      const slowHint = /the first time can take up to 30 seconds/
      expect(screen.queryByText(slowHint)).not.toBeInTheDocument()

      act(() => vi.advanceTimersByTime(3000))

      expect(screen.getByText(slowHint)).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('filters CardTrader offers by language, and shows all of them again when none is selected', async () => {
    await searchSolRing()
    const prices = await screen.findByRole('region', { name: 'Prices for Commander Legends' })
    const english = await within(prices).findByRole('button', { name: 'EN · €1.10' })
    expect(english).toHaveAttribute('aria-pressed', 'false')

    await userEvent.click(english)
    expect(english).toHaveAttribute('aria-pressed', 'true')
    expect(await within(prices).findByText('Near Mint · EN')).toBeInTheDocument()
    expect(within(prices).getByText(/2 offers in EN/)).toBeInTheDocument()

    await userEvent.click(english)
    expect(english).toHaveAttribute('aria-pressed', 'false')
    expect(await within(prices).findByText('Slightly Played · IT')).toBeInTheDocument()
  })

  it('says "1 offer" in the singular', async () => {
    server.use(
      http.get(`${API}/prints/print-cmr/cardtrader`, () => HttpResponse.json({ data: { ...cmrOffers, offers_count: 1 } })),
    )
    await searchSolRing()
    const prices = await screen.findByRole('region', { name: 'Prices for Commander Legends' })

    expect(await within(prices).findByText(/Real listings: 1 offer currently on CardTrader/)).toBeInTheDocument()
  })

  it('keeps Cardmarket prices visible when the server has no CardTrader token', async () => {
    server.use(
      http.get(`${API}/prints/:id/cardtrader`, () =>
        HttpResponse.json({ error: { code: 'cardtrader_not_configured', message: 'disabled' } }, { status: 503 }),
      ),
    )
    await searchSolRing()

    expect(await screen.findByText(/CardTrader prices are disabled/)).toBeInTheDocument()
    expect(screen.getAllByText('€1.20').length).toBeGreaterThan(0)
  })

  it('offers a retry when CardTrader is rate limited', async () => {
    server.use(
      http.get(`${API}/prints/:id/cardtrader`, () =>
        HttpResponse.json({ error: { code: 'rate_limited', message: 'Too many requests' } }, { status: 503 }),
        { once: true },
      ),
    )
    await searchSolRing()

    await userEvent.click(await screen.findByRole('button', { name: 'Retry' }))

    expect(await screen.findByText('Cheapest offer')).toBeInTheDocument()
  })

  it('opens a shared link and follows the browser history', async () => {
    window.history.replaceState(null, '', '/?card=Sol+Ring')
    renderWithClient(<App />)

    expect(await screen.findByRole('heading', { name: 'Sol Ring' })).toBeInTheDocument()
    expect(screen.getByRole('combobox')).toHaveValue('Sol Ring')

    act(() => {
      window.history.pushState(null, '', '/')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })

    expect(await screen.findByText(/Live CardTrader offers next to/)).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Sol Ring' })).not.toBeInTheDocument()
    expect(screen.getByRole('combobox')).toHaveValue('')
  })

  it('sorts the printings by Cardmarket reference price with accessible headers', async () => {
    await searchSolRing()
    await screen.findByRole('heading', { name: 'Sol Ring' })
    const printings = screen.getByRole('region', { name: /Printings/ })
    const setNames = () =>
      within(printings)
        .getAllByRole('row')
        .slice(1)
        .map((row) => within(row).getAllByRole('button')[0].textContent)

    const released = within(printings).getByRole('columnheader', { name: 'Released' })
    const price = within(printings).getByRole('columnheader', { name: 'Cardmarket' })
    expect(released).toHaveAttribute('aria-sort', 'descending')
    expect(price).toHaveAttribute('aria-sort', 'none')

    await userEvent.click(within(price).getByRole('button', { name: 'Cardmarket' }))
    expect(price).toHaveAttribute('aria-sort', 'ascending')
    expect(released).toHaveAttribute('aria-sort', 'none')
    expect(setNames()).toEqual(['Commander Legends', 'Limited Edition Alpha'])

    await userEvent.click(within(price).getByRole('button', { name: 'Cardmarket' }))
    expect(price).toHaveAttribute('aria-sort', 'descending')
    expect(setNames()).toEqual(['Limited Edition Alpha', 'Commander Legends'])
  })

  it('shows the printings as cards with a "Sort by" control on narrow screens', async () => {
    window.innerWidth = 375
    await searchSolRing()
    await screen.findByRole('heading', { name: 'Sol Ring' })
    const printings = screen.getByRole('region', { name: /Printings/ })
    const setNames = () =>
      within(printings)
        .getAllByRole('listitem')
        .map((item) => within(item).getByRole('button').querySelector('[data-slot=set-name]')?.textContent)

    expect(within(printings).queryByRole('table')).not.toBeInTheDocument()
    expect(setNames()).toEqual(['Commander Legends', 'Limited Edition Alpha'])
    const alpha = within(printings).getByRole('button', { name: /^Limited Edition Alpha/ })
    expect(alpha).toHaveTextContent('1993-08-05')
    expect(alpha).toHaveTextContent('€1,500.00')

    await userEvent.selectOptions(within(printings).getByLabelText('Sort by'), 'Cardmarket')
    expect(setNames()).toEqual(['Commander Legends', 'Limited Edition Alpha'])

    await userEvent.click(within(printings).getByRole('button', { name: 'Sort direction: ascending' }))
    expect(setNames()).toEqual(['Limited Edition Alpha', 'Commander Legends'])

    await userEvent.click(alpha)
    expect(screen.getByRole('region', { name: 'Prices for Limited Edition Alpha' })).toBeInTheDocument()
  })

  it('shows the foil Cardmarket price, marked as foil, when a printing has no non-foil price', async () => {
    const secretLair = {
      ...solRing.prints[1],
      id: 'print-sld',
      set_name: 'Secret Lair Drop',
      cardmarket: { eur: null, eur_foil: '38.36', url: null },
    }
    server.use(http.get(`${API}/cards`, () => HttpResponse.json({ data: { ...solRing, prints: [...solRing.prints, secretLair] } })))
    await searchSolRing()
    const table = await screen.findByRole('table')

    const row = within(table).getByRole('button', { name: 'Secret Lair Drop' }).closest('tr')
    expect(row).toHaveTextContent('€38.36foil')
    await userEvent.click(within(table).getByRole('button', { name: 'Cardmarket' }))
    const order = within(table).getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('button')[0].textContent)
    expect(order).toEqual(['Commander Legends', 'Secret Lair Drop', 'Limited Edition Alpha'])
  })

  it('starts the quick check on opening a card, without asking twice for the selected printing', async () => {
    const requested: string[] = []
    server.events.on('request:start', ({ request }) => {
      if (request.url.includes('/cardtrader')) requested.push(new URL(request.url).pathname)
    })
    await searchSolRing()
    const table = await screen.findByRole('table')

    // Commander Legends is both the selected printing and first in the queue: the queue waits for
    // the panel's request instead of sending its own.
    await waitFor(() => expect(within(table).getByText('Not found on CardTrader')).toBeInTheDocument())
    expect(within(table).getByText('€0.95')).toBeInTheDocument()
    expect(requested).toEqual(['/api/prints/print-cmr/cardtrader', '/api/prints/print-lea/cardtrader/cheapest'])
  })

  it('stops the queue of the previous card when another card opens', async () => {
    const solRingPrints = Array.from({ length: 10 }, (_, index) => ({
      ...solRing.prints[1],
      id: `sol-${index}`,
      set_name: `Sol Set ${index}`,
      cardmarket: { eur: (index + 1).toFixed(2), eur_foil: null, url: null },
    }))
    const simulacrum = { ...solRing, name: 'Solemn Simulacrum', prints: [{ ...solRing.prints[1], id: 'sim-1', set_name: 'Simulacrum Set' }] }
    const requested: string[] = []
    server.use(
      http.get(`${API}/cards`, ({ request }) =>
        HttpResponse.json({ data: new URL(request.url).searchParams.get('name') === 'Solemn Simulacrum' ? simulacrum : { ...solRing, prints: solRingPrints } }),
      ),
      http.get(`${API}/prints/:id/cardtrader*`, async ({ params }) => {
        requested.push(String(params.id))
        await delay(100)
        return HttpResponse.json({ data: null })
      }),
    )
    await searchSolRing()
    await waitFor(() => expect(requested.length).toBeGreaterThanOrEqual(3))

    const search = screen.getByRole('combobox')
    await userEvent.clear(search)
    await userEvent.type(search, 'solem')
    await userEvent.click(await screen.findByRole('option', { name: 'Solemn Simulacrum' }))
    await screen.findByRole('heading', { name: 'Solemn Simulacrum' })
    const solRingRequests = requested.filter((id) => id.startsWith('sol-')).length
    await waitFor(() => expect(requested).toContain('sim-1'))
    await act(() => delay(500))

    // At most the request already in flight finished; no new Sol Ring printing was asked.
    expect(requested.filter((id) => id.startsWith('sol-')).length).toBe(solRingRequests)
    expect(solRingRequests).toBeLessThan(solRingPrints.length)
  })

  it('checks the printings cheapest on Cardmarket first, and marks the lowest price of each column', async () => {
    const secretLair = { ...solRing.prints[1], id: 'print-sld', set_name: 'Secret Lair Drop', cardmarket: { eur: null, eur_foil: '38.36', url: null } }
    server.use(
      http.get(`${API}/cards`, () => HttpResponse.json({ data: { ...solRing, prints: [...solRing.prints, secretLair] } })),
      http.get(`${API}/prints/print-sld/cardtrader/cheapest`, () => HttpResponse.json({ data: { ...cmrOffers, cheapest: { ...cmrOffers.cheapest!, price_cents: 3000 } } })),
    )
    const requested: string[] = []
    server.events.on('request:start', ({ request }) => {
      if (request.url.includes('/cardtrader')) requested.push(new URL(request.url).pathname)
    })
    await searchSolRing()
    const table = await screen.findByRole('table')

    // Commander Legends: Cardmarket €1.20 and CardTrader €0.95, both the lowest of their column.
    await waitFor(() => expect(within(table).getAllByText('Lowest')).toHaveLength(2))
    const cells = within(table).getAllByText('Lowest').map((pill) => pill.closest('td')?.textContent)
    expect(cells).toEqual(['Lowest€1.20', 'Lowest€0.95'])
    // Commander Legends came from the panel; the queue asked the rest by Cardmarket price (€38.36, then €1,500).
    expect(requested).toEqual(['/api/prints/print-cmr/cardtrader', '/api/prints/print-sld/cardtrader/cheapest', '/api/prints/print-lea/cardtrader/cheapest'])
    expect(screen.queryByText(/Loading CardTrader prices/)).not.toBeInTheDocument()
  })

  it('tells apart every state of a CardTrader cell, in the table and in the cards', async () => {
    const extra = (id: string, set_name: string, eur: string) => ({ ...solRing.prints[1], id, set_name, cardmarket: { eur, eur_foil: null, url: null } })
    server.use(
      http.get(`${API}/cards`, () =>
        HttpResponse.json({ data: { ...solRing, prints: [...solRing.prints, extra('print-none', 'No Offers Set', '2.00'), extra('print-err', 'Broken Set', '3.00')] } }),
      ),
      http.get(`${API}/prints/print-none/cardtrader/cheapest`, () => HttpResponse.json({ data: { ...cmrOffers, offers_count: 0, cheapest: null } })),
      http.get(`${API}/prints/print-err/cardtrader/cheapest`, () => HttpResponse.json({ error: { code: 'bad_request', message: 'x' } }, { status: 400 })),
      http.get(`${API}/prints/print-lea/cardtrader/cheapest`, async () => {
        await delay(50)
        return HttpResponse.json({ data: null })
      }),
    )
    await searchSolRing()
    const table = await screen.findByRole('table')
    const cardtraderCell = (setName: string) => within(table).getByRole('button', { name: setName }).closest('tr')?.cells[4]
    // The quick check starts by itself: Alpha (delayed) shows its spinner first.
    expect(await within(table).findAllByText('Loading')).not.toHaveLength(0)
    await waitFor(() => expect(cardtraderCell('Commander Legends')).toHaveTextContent('€0.95'))

    await waitFor(() => expect(cardtraderCell('Limited Edition Alpha')).toHaveTextContent('Not found on CardTrader'))
    expect(within(cardtraderCell('Limited Edition Alpha')!).queryByRole('link')).not.toBeInTheDocument()
    expect(cardtraderCell('No Offers Set')).toHaveTextContent('No offers')
    expect(cardtraderCell('Broken Set')).toHaveTextContent('Unavailable')
  })

  it('shows the same CardTrader states in the cards on narrow screens', async () => {
    window.innerWidth = 375
    await searchSolRing()
    const alpha = await screen.findByRole('button', { name: /^Limited Edition Alpha/ })
    await waitFor(() => expect(alpha).toHaveTextContent('CardTrader Not found on CardTrader'))
    expect(within(screen.getByRole('list')).getByRole('button', { name: /^Commander Legends/ })).toHaveTextContent('CardTrader Lowest€0.95')
  })

  it('quick-checks the 20 printings with the lowest reference price by itself, and loads the rest on request', async () => {
    const many = Array.from({ length: 25 }, (_, index) => ({
      ...solRing.prints[1],
      id: `print-${index}`,
      set_name: `Set ${index}`,
      released_at: `2000-01-${String(index + 1).padStart(2, '0')}`,
      cardmarket: { eur: (index + 1).toFixed(2), eur_foil: null, url: null },
    }))
    const requested: string[] = []
    server.use(
      http.get(`${API}/cards`, () => HttpResponse.json({ data: { ...solRing, prints: many } })),
      http.get(`${API}/prints/:id/cardtrader/cheapest`, ({ params }) => {
        requested.push(String(params.id))
        // CardTrader is cheapest on Set 7, eighth on Cardmarket.
        const cents = params.id === 'print-7' ? 50 : 900
        return HttpResponse.json({ data: { url: 'https://www.cardtrader.com/cards/1', currency: 'EUR', cheapest: { ...cmrOffers.cheapest!, price_cents: cents } } })
      }),
      http.get(`${API}/prints/:id/cardtrader`, () => HttpResponse.json({ data: cmrOffers })),
    )
    await searchSolRing()

    // While it runs: the progress, Stop and what the quick check is. Cardmarket only orders the
    // queue, so no CardTrader loading text names it.
    expect(await screen.findByText(/^Loading CardTrader prices: \d+ of 20 printings…$/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument()
    const note = screen.getByText('The quick check asks CardTrader about the 20 printings most likely to be cheapest, based on their reference price.')
    expect(note.parentElement).not.toHaveTextContent(/Cardmarket/)
    // Nineteen requests in a row: more than the default 1 s on a slow CI machine.
    const queueTimeout = { timeout: 5000 }
    expect(
      await screen.findByRole('button', { name: 'Set 7 · €0.50 on CardTrader (20 of 25 printings checked)' }, queueTimeout),
    ).toBeInTheDocument()
    // Set 0 came from its price panel; the queue asked the next 19 in Cardmarket order and stopped.
    expect(requested).toEqual(many.slice(1, 20).map((print) => print.id))
    expect(screen.getAllByText('Not loaded')).toHaveLength(5)
    expect(screen.getByRole('group', { name: 'Load CardTrader prices:' })).not.toHaveTextContent(/Cardmarket/)
    expect(screen.getByRole('button', { name: 'All 25 printings (~10 s)' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'All 25 printings (~10 s)' }))
    expect(await screen.findByRole('button', { name: 'Set 7 · €0.50 on CardTrader' }, queueTimeout)).toBeInTheDocument()
    expect(requested).toHaveLength(24)
  })

  it('stops loading CardTrader prices on request', async () => {
    server.use(http.get(`${API}/prints/print-lea/cardtrader/cheapest`, () => delay('infinite')))
    await searchSolRing()
    const table = await screen.findByRole('table')

    // The quick check started by itself. Alpha never answers, so the progress stays on screen.
    expect(await screen.findByText('Loading CardTrader prices: 1 of 2 printings…')).toBeInTheDocument()
    expect(within(table).getByText('€0.95')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Stop' }))

    expect(screen.queryByText(/Loading CardTrader prices/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^All \d+ printings/ })).toBeInTheDocument()
    expect(within(table).getByText('€0.95')).toBeInTheDocument()
  })

  it('asks nothing beyond the panel and explains the empty column when the server has no token', async () => {
    const requested: string[] = []
    server.use(
      http.get(`${API}/prints/:id/cardtrader*`, ({ request }) => {
        requested.push(new URL(request.url).pathname)
        return HttpResponse.json({ error: { code: 'cardtrader_not_configured', message: 'CardTrader prices are disabled.' } }, { status: 503 })
      }),
    )
    await searchSolRing()

    expect(await screen.findByText('CardTrader prices are disabled.', { selector: 'p[role=status]' })).toBeInTheDocument()
    expect(requested).toEqual(['/api/prints/print-cmr/cardtrader'])
  })

  it('opens on the cheapest printing on Cardmarket, not the newest', async () => {
    const newest = { ...solRing.prints[0], id: 'print-new', set_name: 'Brand New Set', released_at: '2026-01-01', cardmarket: { eur: '9.00', eur_foil: null, url: null } }
    server.use(http.get(`${API}/cards`, () => HttpResponse.json({ data: { ...solRing, prints: [newest, ...solRing.prints] } })))
    await searchSolRing()

    expect(await screen.findByRole('region', { name: 'Prices for Commander Legends' })).toBeInTheDocument()
  })

  it('opens on the newest printing when no printing has a Cardmarket price', async () => {
    const unpriced = solRing.prints.map((print) => ({ ...print, cardmarket: { eur: null, eur_foil: null, url: null } }))
    server.use(http.get(`${API}/cards`, () => HttpResponse.json({ data: { ...solRing, prints: [...unpriced].reverse() } })))
    await searchSolRing()

    expect(await screen.findByRole('region', { name: 'Prices for Limited Edition Alpha' })).toBeInTheDocument()
  })

  it('sums up the best price of each source and selects its printing on click', async () => {
    await searchSolRing()
    await screen.findByRole('region', { name: 'Prices for Commander Legends' })
    expect(screen.queryByRole('button', { name: /on CardTrader$/ })).not.toBeInTheDocument()

    // Opening Alpha loads its offers (not found): every printing is known, so CardTrader joins the
    // summary, and the selection stays where the user put it.
    await userEvent.click(screen.getByRole('button', { name: 'Limited Edition Alpha' }))
    const cardtraderBest = await screen.findByRole('button', { name: 'Commander Legends · €0.95 on CardTrader' })
    expect(screen.getByRole('region', { name: 'Prices for Limited Edition Alpha' })).toBeInTheDocument()

    await userEvent.click(cardtraderBest)
    expect(screen.getByRole('region', { name: 'Prices for Commander Legends' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Limited Edition Alpha' }))
    await userEvent.click(screen.getByRole('button', { name: 'Commander Legends · €1.20 (Cardmarket ref.)' }))
    expect(screen.getByRole('region', { name: 'Prices for Commander Legends' })).toBeInTheDocument()
  })

  it('shows the printings as a grid of images and selects one from it', async () => {
    await searchSolRing()
    await screen.findByRole('heading', { name: 'Sol Ring' })

    await userEvent.click(screen.getByRole('radio', { name: 'Grid' }))

    const printings = screen.getByRole('region', { name: /Printings/ })
    const grid = within(printings).getByRole('list')
    const commanderLegends = within(grid).getByRole('button', { name: /^Commander Legends/ })
    // The thumbnail is decorative (alt=""): the set name names the button.
    expect(commanderLegends.querySelector('img')).toHaveAttribute('src', 'https://cards.scryfall.io/small/sol-ring-cmr.jpg')
    expect(within(printings).queryByRole('table')).not.toBeInTheDocument()

    await userEvent.click(within(grid).getByRole('button', { name: /Limited Edition Alpha/ }))

    expect(screen.getByRole('region', { name: 'Prices for Limited Edition Alpha' })).toBeInTheDocument()
    expect(within(grid).getByRole('button', { name: /Limited Edition Alpha/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('goes back to the home page from the logo', async () => {
    await searchSolRing()
    await screen.findByRole('heading', { name: 'Sol Ring' })

    await userEvent.click(screen.getByRole('link', { name: 'CardFinder' }))

    expect(window.location.search).toBe('')
    expect(screen.getByText(/Live CardTrader offers next to/)).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Sol Ring' })).not.toBeInTheDocument()
  })

  it('shows a loading skeleton until the card data arrives', async () => {
    server.use(
      http.get(`${API}/cards`, async () => {
        await delay(150)
        return HttpResponse.json({ data: solRing })
      }),
    )
    await searchSolRing()

    expect(screen.getByRole('status')).toHaveTextContent('Loading card…')
    expect(await screen.findByRole('heading', { name: 'Sol Ring' })).toBeInTheDocument()
  })

  it('tells the user when a card does not exist, as a neutral state rather than an error', async () => {
    server.use(
      http.get(`${API}/cards`, () => HttpResponse.json({ error: { code: 'not_found', message: 'nope' } }, { status: 404 })),
    )
    renderWithClient(<App />)

    await userEvent.type(screen.getByRole('combobox'), 'zzzz{Enter}')

    const notFound = await screen.findByRole('status')
    expect(notFound).toHaveTextContent('No card named “zzzz”.')
    expect(await within(notFound).findByText(/Check the spelling/)).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('suggests similar card names and opens one', async () => {
    server.use(
      http.get(`${API}/cards`, ({ request }) =>
        new URL(request.url).searchParams.get('name') === 'Sol Rign'
          ? HttpResponse.json({ error: { code: 'not_found', message: 'nope' } }, { status: 404 })
          : HttpResponse.json({ data: solRing }),
      ),
    )
    renderWithClient(<App />)
    await userEvent.type(screen.getByRole('combobox'), 'Sol Rign{Enter}')

    // "sol rign" matches nothing, so the suggestions come from the first word, "sol".
    const notFound = await screen.findByRole('status')
    await userEvent.click(await within(notFound).findByRole('button', { name: 'Sol Ring' }))

    expect(await screen.findByRole('heading', { name: 'Sol Ring' })).toBeInTheDocument()
    expect(window.location.search).toBe('?card=Sol+Ring')
  })

  it('puts the closest name first, even when autocomplete lists it second', async () => {
    server.use(
      http.get(`${API}/cards`, () => HttpResponse.json({ error: { code: 'not_found', message: 'nope' } }, { status: 404 })),
      // Prefix order, as Scryfall returns it for "sol".
      http.get(`${API}/cards/autocomplete`, ({ request }) =>
        HttpResponse.json({ data: new URL(request.url).searchParams.get('q') === 'Sol' ? ['Soliton', 'Sol Ring'] : [] }),
      ),
    )
    renderWithClient(<App />)
    await userEvent.type(screen.getByRole('combobox'), 'Sol Rnig{Enter}')

    const notFound = await screen.findByRole('status')
    expect(await within(notFound).findByText(/Did you mean/)).toHaveTextContent('Did you mean: Sol Ring?')
    expect(within(notFound).getAllByRole('button').map((button) => button.textContent)).toEqual(['Sol Ring', 'Soliton'])
  })
})
