/**
 * The connector's tools against the in-browser WebMCP tools: same refusals,
 * same rides, and links that reopen to exactly what was validated.
 */
import { describe, expect, test, vi } from 'vitest'
import { buildConnectorTools } from '@/lib/agent/connector'
import type { AgentPayDeps } from '@/lib/agent/agent-pay'
import { PICKUP_RULE } from '@/lib/webmcp-tools'
import { parseHandoff } from '@/lib/agent/booking-link'
import { capturingTools, rideHandoff, toolNamed } from '@/lib/agent/capture'
import { DESTINATIONS } from '@/lib/airport-transfers'
import { AIRPORT_CODES } from '@/lib/airports'
import { CANCELLATION_SUMMARY } from '@/lib/refund-pricing'

/*
 * Lasanc Transfers Tours runs every tour from one region since Dec 10 2026
 * (lib/tour-zones), so no traveller is staying in a region a tour is not
 * booked from. The tools still refuse that, so a second region is made up
 * here, with a lodge in it that the checkout's pickup list knows.
 */
const TEST = vi.hoisted(() => ({ zone: 'test_east', label: 'Test East Coast', lodge: 'Test East Lodge' }))
vi.mock('@/lib/tour-zones', async (orig) => {
  const real = await orig<typeof import('@/lib/tour-zones')>()
  const zones: string[] = [...real.TOUR_ZONES, TEST.zone]
  return {
    ...real,
    TOUR_ZONES: zones,
    TOUR_ZONE_LABEL: { ...real.TOUR_ZONE_LABEL, [TEST.zone]: TEST.label },
    isTourZone: (v: unknown) => typeof v === 'string' && zones.includes(v),
  }
})
vi.mock('@/components/checkout/one-page/pickup-places', async (orig) => {
  const real = await orig<typeof import('@/components/checkout/one-page/pickup-places')>()
  return { ...real, PICKUP_PLACES: [...real.PICKUP_PLACES, { kind: 'hotel', name: TEST.lodge, address: 'Made up for this test', zone: TEST.zone }] }
})

const NOW = new Date('2026-10-01T12:00:00Z')
const now = () => NOW
const O = 'https://mapltoursdr.com'
const tools = buildConnectorTools({ origin: O, via: 'muse', now })
const tool = (name: string) => tools.find((t) => t.name === name)!

// Casa Marina Beach & Reef in Sosúa, from Puerto Plata's airport (POP). Every hotel on the card is sold from
// all four airports, so a name needs the airport the traveller lands at.
const HOTEL = 'pop-casa-marina-beach-and-reef'
// Monkey Park & Plantation: picks up at hotels from Maimón to Cabarete, Puerto Plata airport and the cruise terminals.
const TOUR = 'monkey-park-and-plantation'

// A spread of real hotels from all four airports and across the areas, an area
// fallback among them; then an id, a name with the airport the traveller lands
// at, the same name without one (sold from four airports: ambiguous), a resort
// off the north coast (Punta Cana: quoted by email), and nothing at all.
const SPREAD = DESTINATIONS.filter((_, i) => i % 23 === 0)
const rides: Array<Record<string, unknown>> = [
  ...SPREAD.map((d) => ({ destination: d.id })),
  { destination: HOTEL },
  { destination: 'Riu Bachata', airport: 'STI' },
  { destination: 'Riu Bachata' },
  { destination: 'Barceló Bávaro Palace' },
  { destination: 'nowhere at all' },
]
const shapes: Array<Record<string, unknown>> = [
  { trip_type: 'round_trip', arrival_at: '2027-03-05T14:30', arrival_flight: 'AA1234', departure_flight_at: '2027-03-12T16:05', departure_flight: 'AA1235' },
  { trip_type: 'round_trip', arrival_at: '2027-03-05T14:30', departure_at: '2027-03-12T09:00' },
  { trip_type: 'round_trip' },
  { trip_type: 'one_way', direction: 'airport_to_hotel', arrival_at: '2027-03-05T23:59', arrival_flight: 'b6 77' },
  { trip_type: 'one_way', direction: 'hotel_to_airport', departure_flight_at: '2027-03-12T06:00', departure_flight: 'WS2600' },
  { trip_type: 'one_way' },
  { trip_type: 'one_way', direction: 'airport_to_hotel', departure_at: '2027-03-12T09:00' },
  { trip_type: 'round_trip', arrival_at: '2027-03-12T10:00', departure_at: '2027-03-05T10:00' },
  { trip_type: 'round_trip', arrival_at: '2026-10-02T06:00' },
  { trip_type: 'round_trip', arrival_at: '2027-02-30T10:00' },
  { trip_type: 'round_trip', arrival_at: '2027-03-05' },
  { trip_type: 'sideways' },
]
const parties = [0, 1, 4, 5, 7, 8]

describe('start_transfer_booking matches the in-browser tool case for case', () => {
  test('the spread rides from every airport, and has area fallbacks in it', () => {
    expect(new Set(SPREAD.map((d) => d.airport))).toEqual(new Set(AIRPORT_CODES))
    expect(SPREAD.some((d) => d.id.endsWith('-other'))).toBe(true)
  })

  const cases = rides.flatMap((ride) => shapes.flatMap((shape) => parties.map((passengers) => ({ ...ride, passengers, ...shape }))))
  test(`${cases.length} combinations`, async () => {
    let ok = 0
    for (const input of cases) {
      const { tools: browser, captured } = capturingTools(O, now)
      const expected = await toolNamed(browser, 'start_transfer_booking').execute(input)
      const got = await tool('start_transfer_booking').execute(input)
      if (typeof expected.error === 'string') {
        expect(got, JSON.stringify(input)).toEqual(expected)
        continue
      }
      ok++
      expect(got.status).toBe('booking_link_ready')
      expect(got.ride).toEqual(expected.ride)
      const parsed = parseHandoff(new URL(String(got.bookingUrl)).searchParams, NOW)
      expect(parsed, JSON.stringify(input)).toEqual({ ok: true, handoff: rideHandoff(captured) })
    }
    // The matrix must exercise both outcomes, or it proves nothing.
    expect(ok).toBeGreaterThan(50)
    expect(ok).toBeLessThan(cases.length)
  })
})

describe('start_tour_booking', () => {
  test('requires a date, so checkout never opens on a day nobody chose', async () => {
    const r = await tool('start_tour_booking').execute({ tour: TOUR, guests: 2 })
    expect(String(r.error)).toContain('date is required')
  })

  test('refuses what the in-browser tool refuses', async () => {
    for (const input of [
      { tour: 'zzz', guests: 2, date: '2027-03-07' },
      { tour: TOUR, guests: 13, date: '2027-03-07' },
      { tour: TOUR, guests: 2, date: '2026-10-01' },
      { tour: TOUR, guests: 2, date: '07/03/2027' },
      // A Puerto Plata tour for a traveller staying in the made-up east region: not booked online from there.
      { tour: TOUR, guests: 2, date: '2027-03-07', pickup_hotel: TEST.lodge },
    ]) {
      const { tools: browser } = capturingTools(O, now)
      const expected = await toolNamed(browser, 'start_tour_booking').execute(input)
      expect(expected.error, JSON.stringify(input)).toBeTruthy()
      expect(await tool('start_tour_booking').execute(input), JSON.stringify(input)).toEqual(expected)
    }
  })

  test('a tour link reopens to the tour, date, party and pickup', async () => {
    const r = await tool('start_tour_booking').execute({ tour: 'Damajagua jump and slide', guests: 4, date: '2027-03-09', pickup_hotel: 'Casa Marina Beach & Reef' })
    expect(r.status).toBe('booking_link_ready')
    const parsed = parseHandoff(new URL(String(r.bookingUrl)).searchParams, NOW)
    expect(parsed).toEqual({ ok: true, handoff: { kind: 'tour', slug: 'damajagua-falls-climb-jump-and-slide', guests: 4, date: '2027-03-09', pickupHotel: 'Casa Marina Beach & Reef' } })
  })
})

describe('get_booking_terms', () => {
  test('states the live cancellation policy and the 12-hour rule', async () => {
    const r = await tool('get_booking_terms').execute({})
    expect(r.cancellation).toEqual({ summary: CANCELLATION_SUMMARY.short, detail: CANCELLATION_SUMMARY.detail })
    expect(JSON.stringify(r)).not.toContain('Free to cancel')
    expect(JSON.stringify(r)).toContain("12 hours' notice")
    expect(JSON.stringify(r)).not.toMatch(/[–—]/)
    // The flight home's rule is the short one the tools share, never a list of every zone.
    expect((r.rides as Record<string, unknown>).flightHome).toBe(PICKUP_RULE)
  })
})

describe('every tool', () => {
  // The payment tool is listed only with payments on; its description is held to the same rules.
  const withPay = buildConnectorTools({ origin: O, via: 'muse', now, pay: {} as AgentPayDeps })
  test('descriptions are plain, short, free of dashes the brand avoids, and sell no day packages', () => {
    expect(withPay.map((t) => t.name)).toContain('book_and_pay_transfer')
    for (const t of withPay) {
      expect(t.description.length, t.name).toBeLessThan(500)
      expect(t.description, t.name).not.toMatch(/[–—]/)
      expect(t.description, t.name).not.toMatch(/package/i)
      expect(t.title.length, t.name).toBeLessThan(40)
    }
  })

  test('a group too big to book online learns where to go before it asks', () => {
    // Through /mcp the SDK's schema check answers 8+ passengers with only "must be <= 7".
    expect(tool('get_transfer_quote').description).toContain('8 or more are quoted by email at contact@mapltoursdr.com')
  })

  test('nothing listed without the payment switch can charge', () => {
    expect(tools.map((t) => t.name)).not.toContain('book_and_pay_transfer')
    for (const t of tools) expect(t.annotations.readOnlyHint, t.name).toBe(true)
  })
})

describe('every result that hands over a booking link states the cancellation terms', () => {
  // Muse's policies: no non-refundable transaction without notice of the cancellation terms and penalties.
  test.each([
    ['get_transfer_quote', { destination: HOTEL, trip_type: 'round_trip', passengers: 2 }],
    ['start_transfer_booking', { destination: HOTEL, trip_type: 'round_trip', passengers: 2 }],
    ['start_tour_booking', { tour: TOUR, guests: 2, date: '2027-03-07' }],
  ])('%s', async (name, input) => {
    const r = await tool(name).execute(input)
    expect(typeof r.bookingUrl).toBe('string')
    expect(r.cancellation).toEqual({ summary: CANCELLATION_SUMMARY.short, detail: CANCELLATION_SUMMARY.detail })
    expect(CANCELLATION_SUMMARY.detail).toContain('non-refundable')
  })
})

describe('get_transfer_quote carries a booking link for exactly the quoted ride', () => {
  test.each([
    [{ destination: HOTEL }, { tripType: 'round_trip', passengers: 2, fromAirport: true }],
    [{ destination: 'Casa Marina Beach & Reef', airport: 'POP', trip_type: 'one_way', passengers: 3 }, { tripType: 'one_way', passengers: 3, fromAirport: true }],
    [{ destination: HOTEL, trip_type: 'one_way', direction: 'hotel_to_airport', passengers: 6 }, { tripType: 'one_way', passengers: 6, fromAirport: false }],
  ])('%o', async (input, want) => {
    const r = await tool('get_transfer_quote').execute(input)
    expect(typeof r.priceUsd).toBe('number')
    const parsed = parseHandoff(new URL(String(r.bookingUrl)).searchParams, NOW)
    expect(parsed).toEqual({ ok: true, handoff: { kind: 'ride', destinationId: HOTEL, ...want } })
    expect(new URL(String(r.bookingUrl)).searchParams.get('utm_content')).toBe('get_transfer_quote')
  })

  test('the same resort from another airport is another ride, and its link says so', async () => {
    const ids = ['pop-casa-marina-beach-and-reef', 'sti-casa-marina-beach-and-reef', 'sdq-casa-marina-beach-and-reef', 'puj-casa-marina-beach-and-reef']
    for (const id of ids) {
      const r = await tool('get_transfer_quote').execute({ destination: id })
      expect(parseHandoff(new URL(String(r.bookingUrl)).searchParams, NOW)).toEqual({ ok: true, handoff: { kind: 'ride', destinationId: id, tripType: 'round_trip', passengers: 2, fromAirport: true } })
    }
    // By name: the airport given picks the ride the link books; without one there is no link, only each airport's id.
    const named = await tool('get_transfer_quote').execute({ destination: 'Casa Marina Beach & Reef', airport: 'SDQ' })
    expect(parseHandoff(new URL(String(named.bookingUrl)).searchParams, NOW)).toMatchObject({ ok: true, handoff: { destinationId: 'sdq-casa-marina-beach-and-reef' } })
    const unsaid = await tool('get_transfer_quote').execute({ destination: 'Casa Marina Beach & Reef' })
    expect(unsaid.bookingUrl).toBeUndefined()
    expect((unsaid.matches as Array<{ id: string }>).map((m) => m.id)).toEqual(ids)
  })

  test('a refused quote has no link', async () => {
    const r = await tool('get_transfer_quote').execute({ destination: HOTEL, passengers: 9 })
    expect(r.error).toBeTruthy()
    expect(r.bookingUrl).toBeUndefined()
  })
})
