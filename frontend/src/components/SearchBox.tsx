import { useEffect, useId, useState, type FormEvent, type KeyboardEvent } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { fetchAutocomplete } from '../api.ts'
import { useDebouncedValue } from '../useDebouncedValue.ts'

const MIN_QUERY_LENGTH = 2
const DEBOUNCE_MS = 250

interface SearchBoxProps {
  /** Card currently shown (from the URL): the input follows it on back/forward. */
  value: string
  onSelect: (cardName: string) => void
}

// Accessible combobox (WAI-ARIA 1.2 pattern) backed by Scryfall autocomplete.
export function SearchBox({ value, onSelect }: SearchBoxProps) {
  const [input, setInput] = useState(value)
  // Adjust state while rendering when the prop changes (no effect needed).
  const [syncedValue, setSyncedValue] = useState(value)
  if (value !== syncedValue) {
    setSyncedValue(value)
    setInput(value)
  }
  const [isOpen, setIsOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const query = useDebouncedValue(input.trim(), DEBOUNCE_MS)
  const listId = useId()

  const { data: suggestions = [] } = useQuery({
    queryKey: ['autocomplete', query.toLowerCase()],
    queryFn: ({ signal }) => fetchAutocomplete(query, signal),
    enabled: query.length >= MIN_QUERY_LENGTH,
    placeholderData: keepPreviousData,
  })
  const showList = isOpen && query.length >= MIN_QUERY_LENGTH && suggestions.length > 0
  // A shorter list may arrive while an option is highlighted: never point past its end.
  const activeOption = showList && activeIndex < suggestions.length ? activeIndex : -1
  const activeOptionId = activeOption >= 0 ? `${listId}-${activeOption}` : undefined

  useEffect(() => {
    if (activeOptionId) document.getElementById(activeOptionId)?.scrollIntoView?.({ block: 'nearest' })
  }, [activeOptionId])

  function choose(name: string) {
    setInput(name)
    setIsOpen(false)
    setActiveIndex(-1)
    onSelect(name)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setIsOpen(true)
      setActiveIndex((i) => Math.min(i + 1, suggestions.length - 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((i) => Math.max(i - 1, 0))
    } else if (event.key === 'Escape') {
      setIsOpen(false)
      setActiveIndex(-1)
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    // Highlighted suggestion first, otherwise the typed text (the backend matches fuzzily).
    const name = activeOption >= 0 ? suggestions[activeOption] : input.trim()
    if (name) choose(name)
  }

  return (
    <form role="search" onSubmit={handleSubmit} className="relative w-full">
      <label htmlFor={`${listId}-input`} className="sr-only">
        Search a Magic card
      </label>
      <input
        id={`${listId}-input`}
        type="search"
        role="combobox"
        autoComplete="off"
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls={listId}
        aria-activedescendant={activeOptionId}
        placeholder="Search a card, e.g. Sol Ring"
        value={input}
        onChange={(event) => {
          setInput(event.target.value)
          setIsOpen(true)
          setActiveIndex(-1)
        }}
        onFocus={() => setIsOpen(true)}
        onBlur={() => setIsOpen(false)}
        onKeyDown={handleKeyDown}
        className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base shadow-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200"
      />
      {showList && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Card suggestions"
          // Keep focus on the input so clicks (options, scrollbar) are not lost to onBlur.
          onMouseDown={(event) => event.preventDefault()}
          className="absolute z-10 mt-1 max-h-80 w-full overflow-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg"
        >
          {suggestions.map((name, index) => (
            <li
              key={name}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === activeOption}
              onClick={() => choose(name)}
              className={`cursor-pointer px-4 py-2 ${index === activeOption ? 'bg-indigo-50 text-indigo-900' : 'hover:bg-slate-50'}`}
            >
              {name}
            </li>
          ))}
        </ul>
      )}
    </form>
  )
}
