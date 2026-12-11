import { flushSync } from 'react-dom'

// Animates a React state update with the browser's View Transitions API:
// the browser snapshots the page, React renders synchronously (flushSync),
// and elements sharing a view-transition-name morph between the two layouts.
// Without browser support the update simply happens without animation.
export function withViewTransition(update: () => void): void {
  if (!document.startViewTransition) {
    update()
    return
  }
  document.startViewTransition(() => flushSync(update))
}
