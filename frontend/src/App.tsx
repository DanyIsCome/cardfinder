import { CardView } from './components/CardView.tsx'
import { Masthead } from './components/Masthead.tsx'
import { useCardParam } from './useCardParam.ts'

export function App() {
  const [cardName, navigate] = useCardParam()

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Masthead cardName={cardName} onNavigate={navigate} />

      {cardName && (
        <main className="mx-auto max-w-6xl px-4 py-8">
          {/* key: a new card resets the selected printing. */}
          <CardView key={cardName} cardName={cardName} onNavigate={navigate} />
        </main>
      )}

      <footer className="mx-auto max-w-6xl px-4 py-8 text-xs text-muted-foreground">
        Card data and Cardmarket reference prices from Scryfall. Offers from the CardTrader API. Not affiliated with
        Wizards of the Coast, Cardmarket or CardTrader.
      </footer>
    </div>
  )
}
