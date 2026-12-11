import { describe, expect, it } from 'vitest'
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
