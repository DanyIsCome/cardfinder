import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { fetchAutocomplete } from '../api.ts'
import { useDebouncedValue } from '../useDebouncedValue.ts'

const MIN_QUERY_LENGTH = 2
const DEBOUNCE_MS = 250

interface SearchBoxProps {
  /** Card currently shown (from the URL): the input follows it on back/forward. */
  value: string
  onSelect: (cardName: string) => void
  /** 'hero': large field centred on the home page; 'bar': compact field in the header. */
  variant?: 'hero' | 'bar'
}

// Right padding leaves room for the clear and search buttons inside the field.
const INPUT_SIZE = {
  hero: 'h-14 rounded-2xl pl-5 pr-28 text-lg shadow-[0_20px_50px_rgb(30_0_60_/_0.35)]',
  bar: 'h-11 rounded-xl pl-4 pr-20 text-base',
} as const

const BUTTON_SIZE = {
  hero: 'right-2 size-10 rounded-xl',
  bar: 'right-1.5 size-8 rounded-lg',
} as const

const CLEAR_BUTTON_SIZE = {
  hero: 'right-13 size-10 rounded-xl',
  bar: 'right-10 size-8 rounded-lg',
} as const

// Accessible combobox (WAI-ARIA 1.2 pattern) backed by Scryfall autocomplete.
export function SearchBox({ value, onSelect, variant = 'bar' }: SearchBoxProps) {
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
  const inputRef = useRef<HTMLInputElement>(null)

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

  function clear() {
    setInput('')
    setActiveIndex(-1)
    inputRef.current?.focus()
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
        ref={inputRef}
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
        className={`w-full bg-white text-slate-900 placeholder:text-slate-500 outline-none focus:ring-4 focus:ring-white/40 ${INPUT_SIZE[variant]}`}
      />
      {input && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={clear}
          className={`absolute top-1/2 grid -translate-y-1/2 place-items-center text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus-visible:ring-4 focus-visible:ring-violet-300 focus-visible:outline-none ${CLEAR_BUTTON_SIZE[variant]}`}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" className="size-1/2" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      )}
      <button
        type="submit"
        aria-label="Search"
        className={`absolute top-1/2 grid -translate-y-1/2 place-items-center bg-gradient-to-br from-violet-600 to-fuchsia-600 text-white transition hover:brightness-110 focus-visible:ring-4 focus-visible:ring-violet-300 focus-visible:outline-none ${BUTTON_SIZE[variant]}`}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-1/2" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-4-4" />
        </svg>
      </button>
      {showList && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Card suggestions"
          // Keep focus on the input so clicks (options, scrollbar) are not lost to onBlur.
          onMouseDown={(event) => event.preventDefault()}
          className="absolute z-10 mt-2 max-h-80 w-full overflow-auto rounded-xl border border-slate-200 bg-white py-1 text-left text-slate-800 shadow-xl"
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
