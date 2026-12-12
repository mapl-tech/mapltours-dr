import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest'
import pointsFile from '@/lib/transfer-points.json'
import { readPlaceClaim, placeVerdict } from '@/lib/unlisted-place-server'

/**
 * /api/places/search and /api/places/quote: the two read-only routes behind
 * "Find where you're staying" on /transfers, over a fake Google. They answer
 * only this site's own pages, keep the key on the server, stay in the
 * Dominican Republic, and sign only a place within 3 km of a hotel we price
 * from the airport the guest flies into, which the quote requires.
 */

vi.mock('@/lib/rate-limit', () => ({ rateLimit: () => limited.value, getIp: () => '203.0.113.9' }))
const limited = vi.hoisted(() => ({ value: false }))

import { POST as search } from '@/app/api/places/search/route'
import { POST as quote } from '@/app/api/places/quote/route'

const KEY = 'test-google-key-123'
const SECRET = 'test-place-secret-0123456789'
const POINTS = pointsFile.points as Record<string, number[]>
const calls: Array<{ url: string; init: RequestInit }> = []
let google: (url: string, init: RequestInit) => Response | Promise<Response>

const req = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`http://localhost:3100${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'http://localhost:3100', ...headers },
    body: JSON.stringify(body),
  })
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
const details = (lat: number, lng: number, country = 'DO') => ({
  id: 'ChIJvillaPlaceId001',
  displayName: { text: 'Villa Serenity' },
  formattedAddress: 'Calle Pedro Clisante, Sosúa, Dominican Republic',
  location: { latitude: lat, longitude: lng },
  addressComponents: [{ longText: country === 'DO' ? 'Dominican Republic' : 'Elsewhere', shortText: country, types: ['country', 'political'] }],
})

beforeEach(() => {
  calls.length = 0
  limited.value = false
  vi.stubEnv('GOOGLE_PLACES_API_KEY', KEY)
  vi.stubEnv('CART_REMINDER_SECRET', SECRET)
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => { calls.push({ url: String(url), init }); return google(String(url), init) }))
  google = () => json(500, {})
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('POST /api/places/search', () => {
  test("answers only this site's own pages, as JSON", async () => {
    expect((await search(req('/api/places/search', { q: 'villa', session: 'abcdefgh12345678' }, { origin: 'https://evil.example' }))).status).toBe(403)
    expect((await search(req('/api/places/search', { q: 'villa', session: 'abcdefgh12345678' }, { 'content-type': 'text/plain' }))).status).toBe(403)
    const noOrigin = new Request('http://localhost:3100/api/places/search', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
    expect((await search(noOrigin)).status).toBe(403)
    expect(calls).toHaveLength(0)
  })

  test('a query too short or too long, or a bad session token, is refused before Google is asked', async () => {
    for (const body of [{ q: 'a', session: 'abcdefgh12345678' }, { q: 'x'.repeat(121), session: 'abcdefgh12345678' }, { q: 'villa', session: 'bad token!' }, { q: 'villa' }]) {
      expect((await search(req('/api/places/search', body))).status).toBe(400)
    }
    expect(calls).toHaveLength(0)
  })

  test('asks Google for the Dominican Republic only, in English, with the key in a header, and maps up to five places', async () => {
    google = () => json(200, {
      suggestions: [
        { placePrediction: { placeId: 'ChIJplaceAAAAAAAA1', structuredFormat: { mainText: { text: 'Villa Serenity' }, secondaryText: { text: 'Calle Pedro Clisante, Sosúa, Dominican Republic' } } } },
        { queryPrediction: { text: { text: 'villa serenity reviews' } } },
        { placePrediction: { placeId: 'bad id', structuredFormat: { mainText: { text: 'Bad' } } } },
        ...Array.from({ length: 6 }, (_, i) => ({ placePrediction: { placeId: `ChIJplaceBBBBBBBB${i}`, text: { text: `Place ${i}` } } })),
      ],
    })
    const res = await search(req('/api/places/search', { q: '  villa   serenity ', session: 'abcdefgh12345678' }))
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('no-store')
    const body = await res.json()
    expect(body.suggestions).toHaveLength(5)
    expect(body.suggestions[0]).toEqual({ placeId: 'ChIJplaceAAAAAAAA1', main: 'Villa Serenity', secondary: 'Calle Pedro Clisante, Sosúa, Dominican Republic' })
    expect(body.suggestions[1]).toEqual({ placeId: 'ChIJplaceBBBBBBBB0', main: 'Place 0', secondary: '' })
    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe('https://places.googleapis.com/v1/places:autocomplete')
    expect((calls[0].init.headers as Record<string, string>)['X-Goog-Api-Key']).toBe(KEY)
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ input: 'villa serenity', sessionToken: 'abcdefgh12345678', includedRegionCodes: ['do'], regionCode: 'do', languageCode: 'en' })
    expect(JSON.stringify(body)).not.toContain(KEY)
  })

  test('no key: 503; Google failing: 502; neither leaks anything', async () => {
    vi.stubEnv('GOOGLE_PLACES_API_KEY', '')
    const a = await search(req('/api/places/search', { q: 'villa', session: 'abcdefgh12345678' }))
    expect(a.status).toBe(503)
    expect(calls).toHaveLength(0)
    vi.stubEnv('GOOGLE_PLACES_API_KEY', KEY)
    google = () => json(403, { error: { message: `API key ${KEY} not valid` } })
    const b = await search(req('/api/places/search', { q: 'villa', session: 'abcdefgh12345678' }))
    expect(b.status).toBe(502)
    expect(JSON.stringify(await b.json())).not.toContain(KEY)
  })

  test('rate limited: 429, and Google is not asked', async () => {
    limited.value = true
    expect((await search(req('/api/places/search', { q: 'villa', session: 'abcdefgh12345678' }))).status).toBe(429)
    expect(calls).toHaveLength(0)
  })
})

describe('POST /api/places/quote', () => {
  // About 330 m south of Casa Marina Beach & Reef, in Sosúa, for a guest flying into Puerto Plata (POP).
  const at = { lat: POINTS['pop-casa-marina-beach-and-reef'][0] - 0.003, lng: POINTS['pop-casa-marina-beach-and-reef'][1] }

  test('a place within 3 km: the hotel, the distance, and a token for that hotel; the session closes on the details call', async () => {
    google = () => json(200, details(at.lat, at.lng))
    const res = await quote(req('/api/places/quote', { placeId: 'ChIJvillaPlaceId001', session: 'abcdefgh12345678', airport: 'POP' }))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.kind).toBe('priced')
    const v = placeVerdict(Math.round(at.lat * 1e5) / 1e5, Math.round(at.lng * 1e5) / 1e5, 'POP')
    expect(v).toEqual({ kind: 'priced', hotelId: body.hotel.id, distanceM: body.distanceM })
    expect(body.hotel.id.startsWith('pop-')).toBe(true)
    const claim = readPlaceClaim(body.token, SECRET, Date.now())!
    expect(claim.p).toBe('ChIJvillaPlaceId001')
    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe('https://places.googleapis.com/v1/places/ChIJvillaPlaceId001?languageCode=en&regionCode=do&sessionToken=abcdefgh12345678')
    expect((calls[0].init.headers as Record<string, string>)['X-Goog-FieldMask']).toBe('id,displayName,formattedAddress,location,addressComponents')
    expect(JSON.stringify(body)).not.toContain(KEY)
    // The place as the booking will name it: Google's address without the country.
    expect(body.place).toEqual({ id: 'ChIJvillaPlaceId001', name: 'Villa Serenity', address: 'Calle Pedro Clisante, Sosúa', label: 'Villa Serenity, Calle Pedro Clisante, Sosúa' })
  })

  test('the airport decides the hotel: the same villa from Santo Domingo is that airport\'s row of the resort, and a villa in Bávaro is priced by hand, even from Punta Cana', async () => {
    google = () => json(200, details(at.lat, at.lng))
    const fromPop = await (await quote(req('/api/places/quote', { placeId: 'ChIJvillaPlaceId001', airport: 'POP' }))).json()
    const fromSdq = await (await quote(req('/api/places/quote', { placeId: 'ChIJvillaPlaceId001', airport: 'SDQ' }))).json()
    expect(fromSdq.kind).toBe('priced')
    expect(fromSdq.hotel.id).toBe(fromPop.hotel.id.replace(/^pop-/, 'sdq-'))
    // About 330 m south of Barceló Bávaro Palace (its point on the card until Dec 10 2026, when Bávaro left it).
    google = () => json(200, { ...details(18.66369 - 0.003, -68.39605), formattedAddress: 'Avenida Alemania, Bávaro, Dominican Republic' })
    const fromPuj = await (await quote(req('/api/places/quote', { placeId: 'ChIJvillaPlaceId001', airport: 'PUJ' }))).json()
    expect(fromPuj.kind).toBe('too_far')
    expect(fromPuj).not.toHaveProperty('token')
  })

  test('further than 3 km: too_far, with no token', async () => {
    google = () => json(200, details(18.9096, -70.7447)) // Constanza
    const body = await (await quote(req('/api/places/quote', { placeId: 'ChIJvillaPlaceId001', airport: 'STI' }))).json()
    expect(body.kind).toBe('too_far')
    expect(body).not.toHaveProperty('token')
  })

  test('outside the Dominican Republic, by Google or by the map: outside, with no token', async () => {
    // Ouanaminthe, across the border in Haiti: inside the map's box, so Google's country decides.
    google = () => json(200, details(19.5486, -71.7244, 'HT'))
    expect(await (await quote(req('/api/places/quote', { placeId: 'ChIJvillaPlaceId001', airport: 'STI' }))).json()).toEqual({ kind: 'outside' })
    // San Juan, Puerto Rico, whatever Google says.
    google = () => json(200, details(18.4655, -66.1057))
    expect(await (await quote(req('/api/places/quote', { placeId: 'ChIJvillaPlaceId001', airport: 'PUJ' }))).json()).toEqual({ kind: 'outside' })
  })

  test('refusals come before Google: another site, a bad place id, no airport or one we do not serve, no signing key, no Google key', async () => {
    google = () => json(200, details(at.lat, at.lng))
    expect((await quote(req('/api/places/quote', { placeId: 'ChIJvillaPlaceId001', airport: 'POP' }, { origin: 'https://evil.example' }))).status).toBe(403)
    expect((await quote(req('/api/places/quote', { placeId: '../../x', airport: 'POP' }))).status).toBe(400)
    // The airport is required: every resort has a row per airport it is sold from, all on one point. La Romana's
    // (LRM) has not been one of ours since Dec 10 2026.
    for (const body of [{ placeId: 'ChIJvillaPlaceId001' }, { placeId: 'ChIJvillaPlaceId001', airport: 'MBJ' }, { placeId: 'ChIJvillaPlaceId001', airport: 'LRM' }, { placeId: 'ChIJvillaPlaceId001', airport: 'pop' }, { placeId: 'ChIJvillaPlaceId001', airport: '' }, { placeId: 'ChIJvillaPlaceId001', airport: ['POP'] }]) {
      const res = await quote(req('/api/places/quote', body))
      expect(res.status, JSON.stringify(body)).toBe(400)
      expect(await res.json()).toEqual({ error: 'invalid' })
    }
    vi.stubEnv('CART_REMINDER_SECRET', '')
    expect((await quote(req('/api/places/quote', { placeId: 'ChIJvillaPlaceId001', airport: 'POP' }))).status).toBe(503)
    vi.stubEnv('CART_REMINDER_SECRET', SECRET)
    vi.stubEnv('GOOGLE_PLACES_API_KEY', '')
    expect((await quote(req('/api/places/quote', { placeId: 'ChIJvillaPlaceId001', airport: 'POP' }))).status).toBe(503)
    expect(calls).toHaveLength(0)
  })

  test('Google failing or answering nonsense: no quote, no token', async () => {
    google = () => json(500, {})
    expect((await quote(req('/api/places/quote', { placeId: 'ChIJvillaPlaceId001', airport: 'POP' }))).status).toBe(502)
    google = () => json(200, { id: 'ChIJvillaPlaceId001', location: { latitude: 'x' } })
    expect((await quote(req('/api/places/quote', { placeId: 'ChIJvillaPlaceId001', airport: 'POP' }))).status).toBe(502)
    google = () => { throw new Error('network down') }
    expect((await quote(req('/api/places/quote', { placeId: 'ChIJvillaPlaceId001', airport: 'POP' }))).status).toBe(502)
  })
})
