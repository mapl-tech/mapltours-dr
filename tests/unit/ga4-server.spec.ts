import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest'

// This site has no GA4 property yet (lib/region ANALYTICS is all null); a stand-in stream keeps the
// reading and sending tested. Never MAPL Tours Jamaica's (tests/unit/region.spec.ts).
vi.mock('../../lib/region', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/region')>()),
  ANALYTICS: { ga4: 'G-TEST0STREAM', googleAds: null, metaPixel: null, hotjar: null },
}))
import { buildPurchasePayload, reportServerPurchase } from '../../lib/ga4-server'
import { AIRPORT_CODES, airportLabel } from '../../lib/airports'

const booking = {
  id: '9a93bc39-d254-463c-9eb5-26d911b4ef51',
  booking_type: 'transfer',
  total_paid: '199.00',
  currency: 'usd',
  // As the ride checkout writes them: the airport's label, then the rate-card hotel.
  pickup: 'Gregorio Luperón International Airport (POP)',
  dropoff: 'Senator Puerto Plata Spa Resort',
  paid_at: '2026-09-07T15:00:00.000Z',
  attribution: { source: 'google', medium: 'cpc', gclid: 'abc', ga_client_id: '1234567890.1725000000', ga_session_id: '1747323152' },
}
const NOW = Date.parse('2026-09-07T15:00:30Z')

describe('server-side GA4 purchase', () => {
  beforeEach(() => { process.env.GA4_API_SECRET = 'test-secret' })
  afterEach(() => { delete process.env.GA4_API_SECRET; vi.restoreAllMocks() })

  test('builds the same transaction id the confirm page fires, on the same client and session', () => {
    const p = buildPurchasePayload(booking, NOW)
    expect('skipped' in p).toBe(false)
    if ('skipped' in p) return
    expect(p.url).toBe('https://www.google-analytics.com/mp/collect?measurement_id=G-TEST0STREAM&api_secret=test-secret')
    expect(p.body.client_id).toBe('1234567890.1725000000')
    expect(p.body.timestamp_micros).toBe(Date.parse('2026-09-07T15:00:00.000Z') * 1000)
    const ev = (p.body.events as { name: string; params: Record<string, unknown> }[])[0]
    expect(ev.name).toBe('purchase')
    expect(ev.params).toMatchObject({ transaction_id: 'MAPL-9A93BC39', value: 199, currency: 'USD', session_id: '1747323152', engagement_time_msec: 1 })
    expect(ev.params.items).toEqual([{ item_id: 'airport-transfer', item_name: 'Airport transfer: Gregorio Luperón International Airport (POP) to Senator Puerto Plata Spa Resort', item_category: 'transfer', price: 199, quantity: 1 }])
  })

  test('skips rather than guesses: no secret, no client id, no amount, stale timestamp', () => {
    delete process.env.GA4_API_SECRET
    expect(buildPurchasePayload(booking, NOW)).toEqual({ skipped: 'GA4_API_SECRET not set' })
    process.env.GA4_API_SECRET = 's'
    expect(buildPurchasePayload({ ...booking, attribution: { source: 'google' } }, NOW)).toMatchObject({ skipped: expect.stringMatching(/client id/) })
    expect(buildPurchasePayload({ ...booking, attribution: null }, NOW)).toMatchObject({ skipped: expect.stringMatching(/client id/) })
    expect(buildPurchasePayload({ ...booking, total_paid: null }, NOW)).toMatchObject({ skipped: expect.stringMatching(/total_paid/) })
    const old = buildPurchasePayload({ ...booking, paid_at: '2026-09-01T00:00:00Z' }, NOW)
    expect('skipped' in old ? null : old.body.timestamp_micros).toBeUndefined()
  })

  test('honours the visitor tracking opt-out recorded at checkout, even with a _ga cookie from an earlier visit', async () => {
    const optedOut = { ...booking, attribution: { ...booking.attribution, dnt: '1' } }
    expect(buildPurchasePayload(optedOut, NOW)).toEqual({ skipped: 'visitor opted out of tracking' })
    const fetchMock = vi.fn().mockResolvedValue({ ok: true })
    expect(await reportServerPurchase(optedOut, fetchMock as unknown as typeof fetch)).toBe('skipped')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  test('tours are reported as a tour line', () => {
    const p = buildPurchasePayload({ ...booking, booking_type: 'tour', total_paid: 306 }, NOW)
    if ('skipped' in p) throw new Error(p.skipped)
    expect((p.body.events as { params: { items: unknown[] } }[])[0].params.items).toEqual([{ item_id: 'tour', item_name: 'Tour booking', item_category: 'tour', price: 306, quantity: 1 }])
  })

  test('sends once and never throws, whatever the network does', async () => {
    const ok = vi.fn(async () => ({ ok: true, status: 204 })) as unknown as typeof fetch
    expect(await reportServerPurchase(booking, ok)).toBe('sent')
    expect(ok).toHaveBeenCalledTimes(1)
    const body = JSON.parse((ok as unknown as { mock: { calls: [string, { body: string }][] } }).mock.calls[0][1].body)
    expect(body.events[0].params.transaction_id).toBe('MAPL-9A93BC39')
    const rejected = vi.fn(async () => ({ ok: false, status: 400 })) as unknown as typeof fetch
    expect(await reportServerPurchase(booking, rejected)).toBe('failed')
    const boom = vi.fn(async () => { throw new Error('ECONNRESET') }) as unknown as typeof fetch
    expect(await reportServerPurchase(booking, boom)).toBe('failed')
    delete process.env.GA4_API_SECRET
    const never = vi.fn() as unknown as typeof fetch
    expect(await reportServerPurchase(booking, never)).toBe('skipped')
    expect(never).not.toHaveBeenCalled()
  })
})

describe('a ride to a guest\'s own place (lib/unlisted-place)', () => {
  beforeEach(() => { process.env.GA4_API_SECRET = 'test-secret' })
  afterEach(() => { delete process.env.GA4_API_SECRET })
  test('GA never receives where a guest is staying: only a listed hotel or the airport is ever named', () => {
    const p = buildPurchasePayload({ ...booking, pickup: 'Gregorio Luperón International Airport (POP)', dropoff: 'Villa Serenity, Calle Pedro Clisante, Sosúa' }, NOW)
    if ('skipped' in p) throw new Error('skipped')
    const ev = (p.body.events as { params: { items: Array<{ item_name: string }> } }[])[0]
    expect(ev.params.items[0].item_name).toBe('Airport transfer')
    expect(JSON.stringify(p.body)).not.toContain('Villa Serenity')
    const named = (pickup: string, dropoff: string) => {
      const r = buildPurchasePayload({ ...booking, pickup, dropoff }, NOW)
      if ('skipped' in r) throw new Error('skipped')
      return (r.body.events as { params: { items: Array<{ item_name: string }> } }[])[0].params.items[0].item_name
    }
    expect(named('Gregorio Luperón International Airport (POP)', 'Senator Puerto Plata Spa Resort'))
      .toBe('Airport transfer: Gregorio Luperón International Airport (POP) to Senator Puerto Plata Spa Resort')
    // Each of the four airports is named, and a ride home runs hotel to airport.
    for (const code of AIRPORT_CODES) {
      expect(named(airportLabel(code), 'Senator Puerto Plata Spa Resort'), code).toBe(`Airport transfer: ${airportLabel(code)} to Senator Puerto Plata Spa Resort`)
    }
    expect(named('Casa Marina Beach & Reef', 'Las Américas International Airport (SDQ)'))
      .toBe('Airport transfer: Casa Marina Beach & Reef to Las Américas International Airport (SDQ)')
    // A name that is not on this site's list (another site's airport) is not either.
    expect(named('Sangster International Airport (MBJ)', 'Senator Puerto Plata Spa Resort')).toBe('Airport transfer')
    // Nor an airport or a hotel that left the card on Dec 10 2026.
    expect(named('La Romana International Airport (LRM)', 'Senator Puerto Plata Spa Resort')).toBe('Airport transfer')
    expect(named('Punta Cana International Airport (PUJ)', 'Barceló Bávaro Palace')).toBe('Airport transfer')
  })
})
