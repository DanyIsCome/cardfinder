import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { ApiError, fetchCard } from './api.ts'
import { API, server } from './test/server.ts'

describe('api', () => {
  it('turns the backend error envelope into an ApiError', async () => {
    server.use(
      http.get(`${API}/cards`, () => HttpResponse.json({ error: { code: 'not_found', message: 'Card not found.' } }, { status: 404 })),
    )
    await expect(fetchCard('Nope')).rejects.toMatchObject({ status: 404, code: 'not_found', message: 'Card not found.' })
  })

  it('rejects a successful response without data', async () => {
    server.use(http.get(`${API}/cards`, () => new HttpResponse('<html>proxy page</html>', { status: 200 })))
    await expect(fetchCard('Sol Ring')).rejects.toBeInstanceOf(ApiError)
    await expect(fetchCard('Sol Ring')).rejects.toMatchObject({ code: 'bad_response' })
  })

  it('reports an unreachable server as a network error', async () => {
    server.use(http.get(`${API}/cards`, () => HttpResponse.error()))
    await expect(fetchCard('Sol Ring')).rejects.toMatchObject({ status: 0, code: 'network_error' })
  })
})

// VITE_API_URL is read at build time, so each case loads a fresh copy of the module.
describe('api base URL', () => {
  beforeEach(() => vi.resetModules())
  afterEach(() => vi.unstubAllEnvs())

  it('calls the backend on another URL when VITE_API_URL is set (split deployment)', async () => {
    vi.stubEnv('VITE_API_URL', 'https://be.cardfinder.com')
    server.use(http.get('https://be.cardfinder.com/api/cards', () => HttpResponse.json({ data: { name: 'Remote' } })))
    const api = await import('./api.ts')

    await expect(api.fetchCard('Sol Ring')).resolves.toMatchObject({ name: 'Remote' })
  })

  it('uses relative /api paths when VITE_API_URL is empty (same-origin proxy)', async () => {
    vi.stubEnv('VITE_API_URL', '')
    server.use(http.get(`${API}/cards`, () => HttpResponse.json({ data: { name: 'Proxied' } })))
    const api = await import('./api.ts')

    await expect(api.fetchCard('Sol Ring')).resolves.toMatchObject({ name: 'Proxied' })
  })
})
