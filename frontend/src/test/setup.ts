import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterAll, afterEach, beforeAll } from 'vitest'
import { server } from './server.ts'

const REM_PX = 16
const JSDOM_WIDTH = 1024

// jsdom has no matchMedia. min-width queries are answered from window.innerWidth (1024 by
// default, the desktop layout); a test renders the mobile layout by setting innerWidth first.
window.matchMedia = (query: string) => {
  const minWidth = /\(min-width:\s*([\d.]+)rem\)/.exec(query)
  return {
    matches: minWidth ? window.innerWidth >= Number(minWidth[1]) * REM_PX : false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }
}

// 'error': any request without a handler fails the test, so nothing reaches a real API.
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterEach(() => {
  cleanup()
  server.resetHandlers()
  server.events.removeAllListeners()
  window.innerWidth = JSDOM_WIDTH
  window.history.replaceState(null, '', '/')
})
afterAll(() => server.close())
