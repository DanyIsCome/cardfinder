import { useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ApiError, fetchCard } from '../api.ts'
import { cheapestPrint } from '../printSort.ts'
import { CardNotFound } from './CardNotFound.tsx'
import { PrintList } from './PrintList.tsx'
import { PrintPrices } from './PrintPrices.tsx'
import { Alert, AlertDescription } from '@/components/ui/alert.tsx'
import { Skeleton } from '@/components/ui/skeleton.tsx'

interface CardViewProps {
  cardName: string
  onNavigate: (cardName: string) => void
}

export function CardView({ cardName, onNavigate }: CardViewProps) {
  const { data: card, error, isPending } = useQuery({
    queryKey: ['card', cardName.toLowerCase()],
    queryFn: ({ signal }) => fetchCard(cardName, signal),
  })
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // CardTrader language filter; null means every language. Kept across printings.
  const [language, setLanguage] = useState<string | null>(null)
  const pricesRef = useRef<HTMLDivElement>(null)

  // Picking a printing far down the list brings its prices back into view.
  function selectPrint(printId: string) {
    setSelectedId(printId)
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    pricesRef.current?.scrollIntoView?.({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'nearest' })
  }

  if (isPending) return <CardSkeleton />
  if (error instanceof ApiError && error.status === 404) {
    return <CardNotFound cardName={cardName} onNavigate={onNavigate} />
  }
  if (error) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{error.message}</AlertDescription>
      </Alert>
    )
  }

  // Default: the cheapest printing on Cardmarket, so the page opens on the best price. Only the
  // Cardmarket reference decides it: it arrives with the card, while CardTrader prices load later
  // and must not switch the printing under the user. Without any price: the newest printing.
  const selected =
    card.prints.find((print) => print.id === selectedId) ?? cheapestPrint(card.prints, 'eur') ?? card.prints[0]

  return (
    // Mobile: a small image next to the name and printing, so the prices show on the first screen.
    // md and up: the large image stays in its own sticky column, the name bar sticks on scroll.
    <article className="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-4 gap-y-6 md:grid-cols-[280px_minmax(0,1fr)] md:gap-x-8">
      <div className="md:sticky md:top-6 md:row-span-2 md:self-start">
        {(selected?.image_url ?? card.image_url) && (
          <img
            src={selected?.image_url ?? card.image_url ?? undefined}
            alt={`${card.name}${selected ? ` (${selected.set_name})` : ''}`}
            className="w-full rounded-[4.75%/3.5%] shadow-lg"
          />
        )}
      </div>

      <header className="card-title-bar self-center md:sticky md:top-0 md:z-[5] md:-mx-3 md:self-start md:bg-background/95 md:px-3 md:py-3 md:backdrop-blur">
        <h2 className="text-2xl font-bold md:text-3xl">{card.name}</h2>
        <p className="text-muted-foreground">
          {selected && `${selected.set_name} · #${selected.collector_number} · `}
          {card.type_line}
        </p>
      </header>

      <div className="col-span-2 min-w-0 space-y-6 md:col-span-1 md:col-start-2">
        <div ref={pricesRef} className="scroll-mt-6 md:scroll-mt-28">
          {selected ? <PrintPrices print={selected} cardName={card.name} language={language} onLanguageChange={setLanguage} /> : <p>No paper printings found.</p>}
        </div>

        <PrintList prints={card.prints} cardName={card.name} selectedId={selected?.id} onSelect={selectPrint} />
      </div>
    </article>
  )
}

// Placeholder with the same shape as the card page, so the real content
// replaces it without the layout jumping.
function CardSkeleton() {
  return (
    <div role="status" className="grid gap-8 md:grid-cols-[280px_1fr]">
      <span className="sr-only">Loading card…</span>
      <Skeleton className="aspect-[63/88] rounded-[4.75%/3.5%]" />
      <div className="space-y-6">
        <div className="space-y-2">
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-5 w-32" />
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-56 rounded-xl" />
          <Skeleton className="h-56 rounded-xl" />
        </div>
        <div className="space-y-2">
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className="h-9" />
          ))}
        </div>
      </div>
    </div>
  )
}
