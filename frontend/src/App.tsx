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

      <footer className="mx-auto max-w-6xl space-y-1 px-4 py-8 text-xs text-muted-foreground">
        <p>
          Card data, images and Cardmarket reference prices from Scryfall. Offers from the CardTrader API. Not
          affiliated with Scryfall, Cardmarket or CardTrader.
        </p>
        {/* Wording required by the Wizards of the Coast Fan Content Policy; the README has the same text. */}
        <p>
          CardFinder is unofficial Fan Content permitted under the{' '}
          <a href="https://company.wizards.com/en/legal/fancontentpolicy" className="underline hover:text-ink">
            Fan Content Policy
          </a>
          . Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast.
          ©Wizards of the Coast LLC.
        </p>
      </footer>
    </div>
  )
}
