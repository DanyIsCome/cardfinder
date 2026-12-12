import { useQuery } from '@tanstack/react-query'
import { SearchX } from 'lucide-react'
import { fetchAutocomplete } from '../api.ts'
import { rankBySimilarity } from '../nameSimilarity.ts'

const MAX_SUGGESTIONS = 5
// Scryfall autocomplete needs at least two characters.
const MIN_QUERY_LENGTH = 2

interface CardNotFoundProps {
  cardName: string
  onNavigate: (cardName: string) => void
}

// This page only shows after Scryfall's fuzzy search (/cards/named?fuzzy=, called by the backend
// to load the card) has already failed, so asking it again would fail too. The candidates come
// from Scryfall autocomplete, on the whole name and then on its first word ("Sol Rnig" -> "Sol").
// Autocomplete lists them by prefix ("Soliton" before "Sol Ring"), so they are re-ranked by
// edit distance to what the user typed.
async function similarNames(cardName: string, signal: AbortSignal): Promise<string[]> {
  const query = cardName.trim()
  const names = await fetchAutocomplete(query, signal)
  if (names.length > 0) return rankBySimilarity(query, names)

  const [firstWord = ''] = query.split(/\s+/)
  if (firstWord === query || firstWord.length < MIN_QUERY_LENGTH) return []
  return rankBySimilarity(query, await fetchAutocomplete(firstWord, signal))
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
        <SuggestionList suggestions={suggestions.slice(0, MAX_SUGGESTIONS)} onNavigate={onNavigate} />
      )}
      {!isPending && suggestions?.length === 0 && (
        <p className="text-muted-foreground">Check the spelling, or search for part of the name.</p>
      )}
    </div>
  )
}

const suggestionClass =
  'rounded-lg px-3 py-1.5 text-sm font-medium focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none'

// The closest name as a question, the others as plain alternatives below it.
function SuggestionList({ suggestions, onNavigate }: { suggestions: string[]; onNavigate: (cardName: string) => void }) {
  const [closest, ...others] = suggestions
  return (
    <>
      <p className="text-muted-foreground">
        Did you mean:{' '}
        <button
          type="button"
          onClick={() => onNavigate(closest)}
          className={`${suggestionClass} bg-primary text-primary-foreground hover:bg-primary/90`}
        >
          {closest}
        </button>
        ?
      </p>
      {others.length > 0 && (
        <ul aria-label="Other similar names" className="flex flex-wrap justify-center gap-2">
          {others.map((name) => (
            <li key={name}>
              <button
                type="button"
                onClick={() => onNavigate(name)}
                className={`${suggestionClass} bg-secondary text-secondary-foreground hover:bg-secondary/70`}
              >
                {name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
