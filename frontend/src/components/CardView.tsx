import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ApiError, fetchCard, type Print } from '../api.ts'
import { formatEuroString } from '../format.ts'
import { PrintPrices } from './PrintPrices.tsx'

interface CardViewProps {
  cardName: string
}

export function CardView({ cardName }: CardViewProps) {
  const { data: card, error, isPending } = useQuery({
    queryKey: ['card', cardName.toLowerCase()],
    queryFn: ({ signal }) => fetchCard(cardName, signal),
  })
  const [selectedId, setSelectedId] = useState<string | null>(null)

  if (isPending) return <p className="text-slate-500" role="status">Loading card…</p>
  if (error) {
    const message = error instanceof ApiError && error.status === 404 ? `No card found for “${cardName}”.` : error.message
    return <p role="alert" className="rounded-lg bg-red-50 p-4 text-red-800">{message}</p>
  }

  // Default: newest printing that has a price (brand-new promos often have none yet).
  const selected =
    card.prints.find((print) => print.id === selectedId) ??
    card.prints.find((print) => print.cardmarket.eur || print.cardmarket.eur_foil) ??
    card.prints[0]

  return (
    <article className="grid gap-8 md:grid-cols-[280px_1fr]">
      <div className="md:sticky md:top-6 md:self-start">
        {(selected?.image_url ?? card.image_url) && (
          <img
            src={selected?.image_url ?? card.image_url ?? undefined}
            alt={`${card.name}${selected ? ` (${selected.set_name})` : ''}`}
            className="w-full rounded-[4.75%/3.5%] shadow-lg"
          />
        )}
      </div>

      <div className="min-w-0 space-y-6">
        <header>
          <h2 className="text-3xl font-bold text-slate-900">{card.name}</h2>
          <p className="text-slate-600">{card.type_line}</p>
        </header>

        {selected ? <PrintPrices print={selected} /> : <p>No paper printings found.</p>}

        <PrintList prints={card.prints} selectedId={selected?.id} onSelect={setSelectedId} />
      </div>
    </article>
  )
}

interface PrintListProps {
  prints: Print[]
  selectedId: string | undefined
  onSelect: (printId: string) => void
}

function PrintList({ prints, selectedId, onSelect }: PrintListProps) {
  return (
    <section aria-labelledby="prints-heading">
      <h3 id="prints-heading" className="mb-2 text-lg font-semibold text-slate-900">
        Printings <span className="font-normal text-slate-500">({prints.length})</span>
      </h3>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">Set</th>
              <th scope="col" className="px-3 py-2 font-medium">#</th>
              <th scope="col" className="px-3 py-2 font-medium">Released</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Cardmarket ref.</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Foil ref.</th>
            </tr>
          </thead>
          <tbody>
            {prints.map((print) => {
              const isSelected = print.id === selectedId
              return (
                <tr key={print.id} className={isSelected ? 'bg-indigo-50' : 'hover:bg-slate-50'}>
                  <td className="px-3 py-2">
                    <button
                      type="button"
                      onClick={() => onSelect(print.id)}
                      aria-pressed={isSelected}
                      className="text-left font-medium text-indigo-700 hover:underline"
                    >
                      {print.set_name}
                    </button>
                    <span className="ml-2 text-xs uppercase text-slate-400">{print.set_code}</span>
                  </td>
                  <td className="px-3 py-2 text-slate-600">{print.collector_number}</td>
                  <td className="px-3 py-2 text-slate-600">{print.released_at}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatEuroString(print.cardmarket.eur) ?? '—'}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatEuroString(print.cardmarket.eur_foil) ?? '—'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
