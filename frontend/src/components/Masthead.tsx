import type { MouseEvent } from 'react'
import { SearchBox } from './SearchBox.tsx'

interface MastheadProps {
  cardName: string
  onNavigate: (cardName: string) => void
}

// One header for both states, so the search input is never remounted:
// a full-screen hero on the home page, a compact bar once a card is shown.
// The switch is animated by the View Transition started in useCardParam.
export function Masthead({ cardName, onNavigate }: MastheadProps) {
  const isHome = !cardName

  function goHome(event: MouseEvent<HTMLAnchorElement>) {
    // Let modified clicks open a new tab as usual.
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    onNavigate('')
  }

  return (
    <header className="masthead text-white">
      {isHome && <div aria-hidden="true" className="card-drift" />}
      <div
        className={
          isHome
            ? 'mx-auto flex min-h-dvh max-w-3xl flex-col items-center justify-center gap-6 px-4 py-16 text-center'
            : 'mx-auto flex max-w-6xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:gap-8'
        }
      >
        <h1 className="vt-logo leading-none">
          <a
            href="/"
            onClick={goHome}
            className={`block tracking-[-0.045em] whitespace-nowrap ${
              isHome ? 'text-6xl sm:text-8xl lg:text-[7.5rem]' : 'text-3xl'
            }`}
          >
            <span className="font-medium">Card</span>
            <span className="font-extrabold">Finder</span>
          </a>
        </h1>
        {isHome && <span aria-hidden="true" className="h-1.5 w-18 bg-signal" />}
        {isHome && (
          <p className="max-w-xl text-lg text-balance text-white/85 sm:text-xl">
            Live CardTrader offers next to the daily Cardmarket reference price.
          </p>
        )}
        <div className={`vt-search w-full ${isHome ? 'max-w-2xl' : 'max-w-xl'}`}>
          <SearchBox value={cardName} onSelect={onNavigate} variant={isHome ? 'hero' : 'bar'} />
        </div>
      </div>
    </header>
  )
}
