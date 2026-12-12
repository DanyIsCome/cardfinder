import { useQuery } from '@tanstack/react-query'
import { SearchX } from 'lucide-react'
import { fetchAutocomplete } from '../api.ts'

const MAX_SUGGESTIONS = 5
// Scryfall autocomplete needs at least two characters.
const MIN_QUERY_LENGTH = 2

interface CardNotFoundProps {
  cardName: string
  onNavigate: (cardName: string) => void
}

// The backend already asks Scryfall for a fuzzy match, which returns a single card: if it
// had found one, the user would be looking at it. Here several candidates help more, so the
// suggestions come from Scryfall autocomplete, first on the whole name, then on its first
// word ("Sol Rign" -> "Sol").
async function similarNames(cardName: string, signal: AbortSignal): Promise<string[]> {
  const query = cardName.trim()
  const names = await fetchAutocomplete(query, signal)
  if (names.length > 0) return names

  const [firstWord = ''] = query.split(/\s+/)
  if (firstWord === query || firstWord.length < MIN_QUERY_LENGTH) return []
  return fetchAutocomplete(firstWord, signal)
}

// Not an error: a neutral message, with similar names when Scryfall knows some.
export function CardNotFound({ cardName, onNavigate }: CardNotFoundProps) {
  const { data: suggestions, isPending } = useQuery({
    queryKey: ['suggestions', cardName.toLowerCase()],
    queryFn: ({ signal }) => similarNames(cardName, signal),
  })

  return (
    <div role="status" className="flex flex-col items-center gap-3 rounded-xl bg-card px-6 py-10 text-center ring-1 ring-foreground/10">
      <SearchX aria-hidden="true" className="size-8 text-muted-foreground" />
      <p className="text-lg font-semibold">No card named “{cardName}”.</p>
      {!isPending && suggestions && suggestions.length > 0 && (
        <>
          <p className="text-muted-foreground">Did you mean:</p>
          <ul className="flex flex-wrap justify-center gap-2">
            {suggestions.slice(0, MAX_SUGGESTIONS).map((name) => (
              <li key={name}>
                <button
                  type="button"
                  onClick={() => onNavigate(name)}
                  className="rounded-lg bg-secondary px-3 py-1.5 text-sm font-medium text-secondary-foreground hover:bg-secondary/70 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  {name}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {!isPending && suggestions?.length === 0 && (
        <p className="text-muted-foreground">Check the spelling, or search for part of the name.</p>
      )}
    </div>
  )
}
