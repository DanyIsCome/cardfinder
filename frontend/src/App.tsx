import { SearchBox } from './components/SearchBox.tsx'
import { CardView } from './components/CardView.tsx'
import { useCardParam } from './useCardParam.ts'

export function App() {
  const [cardName, selectCard] = useCardParam()

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-5 sm:flex-row sm:items-center">
          <h1 className="text-xl font-bold whitespace-nowrap text-indigo-700">CardFinder</h1>
          <SearchBox value={cardName} onSelect={selectCard} />
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8">
        {cardName ? (
          // key: a new card resets the selected printing.
          <CardView key={cardName} cardName={cardName} />
        ) : (
          <section className="mx-auto max-w-xl py-16 text-center">
            <h2 className="mb-3 text-2xl font-semibold text-slate-900">Compare Magic card prices</h2>
            <p className="text-slate-600">
              Search a card to see every printing with live CardTrader offers next to the daily Cardmarket
              reference price.
            </p>
          </section>
        )}
      </main>

      <footer className="mx-auto max-w-6xl px-4 pb-8 text-xs text-slate-500">
        Card data and Cardmarket reference prices from Scryfall. Offers from the CardTrader API. Not affiliated with
        Wizards of the Coast, Cardmarket or CardTrader.
      </footer>
    </div>
  )
}
