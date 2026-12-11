import { useEffect, useState } from 'react'
import { withViewTransition } from './viewTransition.ts'

const PARAM = 'card'

function readParam() {
  return new URLSearchParams(window.location.search).get(PARAM) ?? ''
}

// Keeps the selected card in the URL (?card=Sol+Ring): shareable links and
// working back/forward buttons without a router dependency.
// An empty name means the home page.
export function useCardParam() {
  const [cardName, setCardName] = useState(readParam)

  useEffect(() => {
    const onPopState = () => withViewTransition(() => setCardName(readParam()))
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  function navigate(name: string) {
    if (name === readParam()) return // no duplicate history entries
    const url = new URL(window.location.href)
    if (name) url.searchParams.set(PARAM, name)
    else url.searchParams.delete(PARAM)
    window.history.pushState(null, '', url)
    withViewTransition(() => setCardName(name))
  }

  return [cardName, navigate] as const
}
