import { useEffect, useState } from 'react'

const PARAM = 'card'

function readParam() {
  return new URLSearchParams(window.location.search).get(PARAM) ?? ''
}

// Keeps the selected card in the URL (?card=Sol+Ring): shareable links and
// working back/forward buttons without a router dependency.
export function useCardParam() {
  const [cardName, setCardName] = useState(readParam)

  useEffect(() => {
    const onPopState = () => setCardName(readParam())
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  function selectCard(name: string) {
    if (name === readParam()) return // no duplicate history entries
    const url = new URL(window.location.href)
    url.searchParams.set(PARAM, name)
    window.history.pushState(null, '', url)
    setCardName(name)
  }

  return [cardName, selectCard] as const
}
