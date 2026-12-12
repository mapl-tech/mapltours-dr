import { describe, test, expect, vi, beforeEach, afterAll } from 'vitest'
import { addTourToCart, areaNamedIn, buildWebMcpTools, PICKUP_RULE, registerWebMcpTools, sentencesUpTo, tourRow, type WebMcpActions } from '../../lib/webmcp-tools'
import { PAYMENT_METHODS } from '../../lib/payment-methods'
import { buildQuote, DESTINATIONS, getTransferPrice, reopensAhead } from '../../lib/airport-transfers'
import { experiences, getSlug, tourPrice, perTravelerPrice, zoneSells, zonesSold, type Experience, type TourPricing } from '../../lib/experiences'
import { MIN_PICKUP_LEAD_MIN } from '../../lib/booking-window'
import { useCartStore } from '../../lib/cart'
import { isTourPaused } from '../../lib/tour-pause'
import type { TourZone } from '../../lib/tour-zones'

/*
 * Pickup regions. Lasanc Transfers Tours runs every tour from one region since
 * Dec 10 2026 (lib/tour-zones: Puerto Plata, Sosúa & Cabarete), and every
 * place the pickup lists know is in it. The tools still price a tour sold from
 * several regions and refuse a traveller staying in a region a tour is not
 * booked from, so a second region is made up here, east of the real one, with
 * a lodge in it the pickup list knows. Every real tour, hotel and place keeps
 * its real region.
 */
const MADE_UP = vi.hoisted(() => ({ zone: 'test_east', label: 'Test East Coast', lodge: 'Test East Lodge' }))
vi.mock('../../lib/tour-zones', async (orig) => {
  const real = await orig<typeof import('../../lib/tour-zones')>()
  const zones: string[] = [...real.TOUR_ZONES, MADE_UP.zone]
  return {
    ...real,
    TOUR_ZONES: zones,
    TOUR_ZONE_LABEL: { ...real.TOUR_ZONE_LABEL, [MADE_UP.zone]: MADE_UP.label },
    isTourZone: (v: unknown) => typeof v === 'string' && zones.includes(v),
  }
})
vi.mock('../../components/checkout/one-page/pickup-places', async (orig) => {
  const real = await orig<typeof import('../../components/checkout/one-page/pickup-places')>()
  return { ...real, PICKUP_PLACES: [...real.PICKUP_PLACES, { kind: 'hotel', name: MADE_UP.lodge, address: 'Made up for this test', zone: MADE_UP.zone }] }
})
/*
 * Tours the tools have to LIST or SEARCH for are made up in the catalogue
 * itself: lib/webmcp-tools reads the tours on sale once, as it loads, so a
 * tour added later (withTours, below) is found by its slug or exact title
 * only. Ids 905 to 907, "(test)" in their titles: 905 goes to Puerto Plata but
 * is booked only from the made-up east region; 905 to 907 carry accents in
 * their titles, which no Lasanc title does.
 */
const LISTED = vi.hoisted(() => {
  const card = (id: number, title: string, zoneRates: Record<string, number>) => ({
    id, title, duration: '2 hrs', pricing: { mode: 'per_person', baseRate: 40, tierMax: 12, extraPerPerson: 40, zoneRates },
    destination: 'Puerto Plata', parish: 'Puerto Plata', rating: 0, reviews: 0, category: 'Water', creator: 'mapltours', followers: '',
    gradient: 'linear-gradient(170deg, #003B5C 0%, #006994 52%, #00B4D8 100%)', emoji: '🧪', image: '', video: '',
    description: 'A tour made up for this test.', tags: [], kind: 'single', comments: [],
  })
  return [
    card(905, 'Maimón Bay by Kayak (test)', { test_east: 40 }),
    card(906, 'Sunset over Maimón (test)', { puerto_plata: 40 }),
    card(907, 'Cofresí, Sosúa & Cabarete Beach Day (test)', { puerto_plata: 40 }),
  ]
})
vi.mock('../../lib/catalogue', async (orig) => ({
  CATALOG: [...(await orig<typeof import('../../lib/catalogue')>()).CATALOG, ...LISTED],
}))

// A fixed "now": 10:00 local time (UTC-4) on Sep 5, so the 12-hour cutoff is 22:00 on Sep 5
// and the earliest tour day is Sep 6 (it starts at midnight, 14 hours out).
const NOW = new Date('2026-09-05T14:00:00Z')
function fakeActions(overrides: Partial<WebMcpActions> = {}): WebMcpActions & { calls: string[] } {
  const calls: string[] = []
  return {
    calls, origin: 'https://mapltoursdr.com', now: () => NOW,
    addTransferQuote: (q, o) => { calls.push(`addTransferQuote:${q.destinationId}:${q.tripType}:${q.passengers}:${o.fromAirport}`); return 'item-1' },
    updateTransferItem: (id, patch) => { calls.push(`updateTransferItem:${id}:${JSON.stringify(patch)}`) },
    addTour: (exp, guests, date, hotel) => { calls.push(`addTour:${exp.id}:${guests}:${date ?? ''}:${hotel ?? ''}`); return { added: true, replaced: [], sharedWith: [] } },
    navigate: (p) => { calls.push(`navigate:${p}`) },
    onBookingStarted: (tool) => { calls.push(`onBookingStarted:${tool}`) },
    ...overrides,
  }
}
// What the tools offer: the catalogue less any paused tour (lib/tour-pause, tested in tour-pause.spec).
const onSale = experiences.filter((e) => !isTourPaused(e.id))
const tool = (name: string, a = fakeActions()) => ({ t: buildWebMcpTools(a).find((x) => x.name === name)!, a })
type R = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

const ORIGINAL_TZ = process.env.TZ
afterAll(() => { process.env.TZ = ORIGINAL_TZ })

/*
 * The hotels these tests ride to. A destination is an airport and a hotel, and
 * every hotel on the card is sold from all four airports, so one hotel has four
 * ids and its name alone is the traveller's to place: with the airport, it is
 * one ride.
 *   pop-casa-marina-beach-and-reef  Sosúa from Puerto Plata (POP), 10–15 min: 3½ hours before the flight home
 *   sti-casa-marina-beach-and-reef  the same hotel from Santiago (STI), up to 85 min: 3 hours 55 minutes
 *   sdq-casa-marina-beach-and-reef  from Santo Domingo (SDQ), up to 3½ hours: 6 hours
 *   puj-casa-marina-beach-and-reef  from Punta Cana (PUJ), up to 5½ hours: 8 hours
 *   sti-senator-puerto-plata-spa-resort Maimón from Santiago (STI), about 75 min: 3 hours 45 minutes
 *   sdq-senator-puerto-plata-spa-resort the same resort from Santo Domingo (SDQ), up to 3½ hours: 6 hours
 * Each lead is the drive plus 2½ hours at the airport, never under 3½ (lib/booking-window pickupLeadForDrive).
 */
const SOSUA = 'pop-casa-marina-beach-and-reef'
const MAIMON = 'sti-senator-puerto-plata-spa-resort'
const CASA_MARINA = ['pop-casa-marina-beach-and-reef', 'sti-casa-marina-beach-and-reef', 'sdq-casa-marina-beach-and-reef', 'puj-casa-marina-beach-and-reef']

/*
 * Every Lasanc tour is sold from the one region, ten per person and three for
 * the party (pinned in "the Lasanc catalogue" below), and none is a package or
 * paused. A group card with one price everywhere, a per-person card with one
 * price everywhere, a card priced in two regions and a package keep their code
 * paths tested on tours made up here: withTours puts them in the catalogue for
 * one test and takes them out again.
 */
const byId = (id: number) => experiences.find((e) => e.id === id)!
const madeUp = (id: number, title: string, pricing: TourPricing, extra: Partial<Experience> = {}): Experience =>
  ({ ...byId(103), id, title, pricing, price: tourPrice(pricing, 1), kind: 'single', ...extra })
const GROUP_TOUR = madeUp(901, 'Made-up Private Boat Day', { mode: 'group', baseRate: 200, tierMax: 4, extraPerPerson: 40 })
const PER_PERSON_TOUR = madeUp(902, 'Made-up Walking Day', { mode: 'per_person', baseRate: 60, tierMax: 12, extraPerPerson: 60 })
// A group card sold from two regions: $200 for up to 4 from Puerto Plata, $150 from the made-up east coast.
const TWO_REGION_TOUR = madeUp(903, 'Made-up Two-Region Boat Day', { mode: 'group', baseRate: 150, tierMax: 4, extraPerPerson: 40, zoneRates: { puerto_plata: 200, [MADE_UP.zone]: 150 } as Partial<Record<TourZone, number>> })
// A package day bundling the Damajagua falls (104) and Monkey Park & Plantation (108).
const PACKAGE = madeUp(904, 'Made-up Puerto Plata Package', byId(104).pricing, { kind: 'package', includes: [104, 108], duration: 'Full day' })
async function withTours<T>(tours: Experience[], run: () => Promise<T> | T): Promise<T> {
  experiences.push(...tours)
  try {
    return await run()
  } finally {
    for (const t of tours) experiences.splice(experiences.indexOf(t), 1)
  }
}

describe('WebMCP tool set', () => {
  test('seven tools, descriptions under 500 chars, read tools read-only, start tools consequential', () => {
    const tools = buildWebMcpTools(fakeActions())
    expect(tools.map((t) => t.name)).toEqual(['find_transfer_destination', 'get_transfer_quote', 'check_transfer_timing', 'start_transfer_booking', 'list_tours', 'get_tour', 'start_tour_booking'])
    for (const t of tools) {
      expect(t.description.length, t.name).toBeLessThanOrEqual(500)
      expect(t.inputSchema).toMatchObject({ type: 'object' })
      if (t.name.startsWith('start_')) expect(t.annotations.consequentialHint).toBe(true)
      else expect(t.annotations.readOnlyHint).toBe(true)
    }
  })

  test('no tool or field description names Jamaica, its airport or its towns, or day packages (none are sold here)', () => {
    // The Dominican site's tools were forked from MAPL Tours Jamaica's; an agent reads every word of these.
    const UNTRUE = /Jamaica|MBJ|Sangster|Montego|Negril|Ocho Rios|Kingston|package/i
    for (const t of buildWebMcpTools(fakeActions())) {
      expect(t.description, t.name).not.toMatch(UNTRUE)
      const fields = (t.inputSchema.properties ?? {}) as Record<string, { description?: string }>
      for (const [field, schema] of Object.entries(fields)) expect(schema.description ?? '', `${t.name}.${field}`).not.toMatch(UNTRUE)
    }
  })

  test('find_transfer_destination returns ids the quote tool accepts, and area fallbacks when nothing matches', async () => {
    const { t } = tool('find_transfer_destination')
    const r = (await t.execute({ query: 'casa marina' })) as R
    expect(r.matches[0].name).toMatch(/Casa Marina Beach & Reef/)
    expect(DESTINATIONS.some((d) => d.id === r.matches[0].id)).toBe(true)
    // One hotel, one id per airport it is sold from, each naming its airport (home airport first).
    expect(r.matches.map((m: R) => [m.id, m.airport])).toEqual([[SOSUA, 'POP'], ['sti-casa-marina-beach-and-reef', 'STI'], ['sdq-casa-marina-beach-and-reef', 'SDQ'], ['puj-casa-marina-beach-and-reef', 'PUJ']])
    // Given the airport the flight lands at, only that airport's rides.
    const fromSti = (await t.execute({ query: 'casa marina', airport: 'sti' })) as R
    expect(fromSti.matches.map((m: R) => m.id)).toEqual(['sti-casa-marina-beach-and-reef'])
    expect(await t.execute({ query: 'casa marina', airport: 'MBJ' })).toEqual({ error: 'airport must be one of POP, STI, SDQ, PUJ' })
    // Kite Beach is a stretch of Cabarete that names no hotel row of its own;
    // Cabarete's area rows come back, priced by zone.
    const area = (await t.execute({ query: 'Kite Beach villa' })) as R
    expect(area.matches.map((m: R) => m.id)).toContain('pop-cabarete-other')
    expect(area.matches.every((m: R) => /Cabarete/.test(m.area))).toBe(true)
    // Nothing matches and no airport: the area nearest each airport, each naming it, and the way to the rest.
    const none = (await t.execute({ query: 'xyzzy nowhere' })) as R
    expect(none.matches).toEqual([])
    expect(none.fallbacks).toEqual([
      { id: 'pop-sosua-other', area: 'Sosúa', airport: 'POP' },
      { id: 'sti-puerto-plata-other', area: 'Puerto Plata city', airport: 'STI' },
      { id: 'sdq-puerto-plata-other', area: 'Puerto Plata city', airport: 'SDQ' },
      { id: 'puj-puerto-plata-other', area: 'Puerto Plata city', airport: 'PUJ' },
    ])
    expect(none.hint).toMatch(/Give airport for all its areas\.$/)
    // With the airport: every area it serves, and only its rows.
    const fromPop = (await t.execute({ query: 'xyzzy nowhere', airport: 'POP' })) as R
    expect(fromPop.fallbacks.map((f: R) => f.id)).toEqual(['pop-puerto-plata-other', 'pop-playa-dorada-other', 'pop-cofresi-other', 'pop-maimon-other', 'pop-sosua-other', 'pop-cabarete-other'])
    expect(fromPop.fallbacks.every((f: R) => f.airport === 'POP')).toBe(true)
    expect(fromPop.hint).not.toMatch(/give airport/)
    // A town on no ride area is quoted by email, never offered another area's row,
    // with or without its accents, and before any look-alike hotel the typo-tolerant
    // search finds (Bani is not Bali Hai, Azua not Aqua Village Spa). Since Dec 10 2026
    // that includes the old card's towns and resorts: Punta Cana, Santo Domingo, Samaná.
    for (const query of ['Alto Cerro Constanza', 'Nagua', 'Bani', 'Baní', 'Villa Baní centro', 'Azua', 'Punta Cana', 'Barceló Bávaro Palace', 'Santo Domingo', 'Samaná']) {
      const r = (await t.execute({ query })) as R
      expect(r, query).toEqual({ matches: [], hint: 'Places off the rate card (anywhere outside Puerto Plata city, Playa Dorada, Cofresí, Maimón, Sosúa and Cabarete, such as Punta Cana, Santo Domingo or Samaná) are quoted by email at contact@mapltoursdr.com and cannot be booked online.' })
    }
    // A hotel on the card whose name carries an off-card town is that hotel, not the email. None on the north
    // coast does (the old card's Juan Dolio hotels did, in San Pedro de Macorís), so one row is given such a
    // name for this check only.
    const row = DESTINATIONS.find((d) => d.id === 'pop-aparta-hotel-lomar')!
    const name = row.name
    row.name = 'Aparta Hotel Santiago'
    try {
      const santiago = (await t.execute({ query: 'Santiago' })) as R
      expect(santiago.matches.map((m: R) => [m.id, m.name])).toEqual([['pop-aparta-hotel-lomar', 'Aparta Hotel Santiago']])
    } finally {
      row.name = name
    }
  })

  test('get_transfer_quote matches the live rate table, never touches the cart, and explains the departure pickup', async () => {
    const { t, a } = tool('get_transfer_quote')
    // Every hotel is sold from four airports, so its name is one ride with the airport the traveller lands at.
    const r = (await t.execute({ destination: 'Casa Marina Beach & Reef', airport: 'SDQ', trip_type: 'round_trip', passengers: 2 })) as R
    const q = buildQuote('sdq-casa-marina-beach-and-reef', 'round_trip', 2)!
    expect(r.priceUsd).toBe(q.priceUsd)
    expect(r.airport).toBe('Las Américas International Airport (SDQ)')
    expect(r.direction).toBe('airport_to_hotel_and_back')
    // The hotel's own page (bookUrl, a /transfers?to= address, until Dec 12 2026: the connector's bookingUrl is the booking link).
    expect(r.pageUrl).toBe('https://mapltoursdr.com/transfers/sdq-casa-marina-beach-and-reef')
    expect(r.bookUrl).toBeUndefined()
    // What a round trip saves, worked from the two prices: $474 against two one-ways at $264 saves $54, 10.2%.
    expect(r).toMatchObject({ oneWayUsd: 264, roundTripUsd: 474, roundTripSavesUsd: 54, roundTripSavesPercent: 10.2 })
    expect(r.roundTripDiscount).toBeUndefined()
    // Sosúa is up to 3½ hours from Santo Domingo's airport: the pickup allows for the drive (Nov 29 2026, "Allow for the drive").
    expect(r.departurePickupGuide).toMatch(/^hotel pickup for the flight home from Casa Marina Beach & Reef is 6 hours before the flight departs/)
    expect(a.calls).toEqual([])
    // a one-way defaults to airport_to_hotel and takes the other direction explicitly
    expect(((await t.execute({ destination: 'sdq-casa-marina-beach-and-reef', trip_type: 'one_way' })) as R).direction).toBe('airport_to_hotel')
    expect(((await t.execute({ destination: 'sdq-casa-marina-beach-and-reef', trip_type: 'one_way', direction: 'hotel_to_airport' })) as R).direction).toBe('hotel_to_airport')
  })

  test('one hotel from four airports: each id is priced and timed from its own airport', async () => {
    const { t } = tool('get_transfer_quote')
    const [pop, sti, sdq, puj] = (await Promise.all(CASA_MARINA.map((destination) => t.execute({ destination, trip_type: 'round_trip', passengers: 2 })))) as R[]
    expect([pop.airport, pop.driveTimeFromAirport, pop.priceUsd]).toEqual(['Gregorio Luperón International Airport (POP)', '10–15 min from POP', getTransferPrice(CASA_MARINA[0], 'round_trip', 2)])
    expect([sti.airport, sti.driveTimeFromAirport, sti.priceUsd]).toEqual(['Cibao International Airport (STI)', '80–85 min from STI', getTransferPrice(CASA_MARINA[1], 'round_trip', 2)])
    expect([sdq.airport, sdq.driveTimeFromAirport, sdq.priceUsd]).toEqual(['Las Américas International Airport (SDQ)', '3–3½ hrs from SDQ', getTransferPrice(CASA_MARINA[2], 'round_trip', 2)])
    expect([puj.airport, puj.driveTimeFromAirport, puj.priceUsd]).toEqual(['Punta Cana International Airport (PUJ)', '5–5½ hrs from PUJ', getTransferPrice(CASA_MARINA[3], 'round_trip', 2)])
    expect(sti.priceUsd).toBeGreaterThan(pop.priceUsd)
    expect(sdq.priceUsd).toBeGreaterThan(sti.priceUsd)
    expect(puj.priceUsd).toBeGreaterThan(sdq.priceUsd)
    // The flight home: 3½ hours from Sosúa to Puerto Plata's airport; farther, the drive plus 2½ at the airport.
    expect(pop.departurePickupGuide).toMatch(/ is 3 hours 30 minutes before the flight departs/)
    expect(sti.departurePickupGuide).toMatch(/ is 3 hours 55 minutes before the flight departs/)
    expect(sdq.departurePickupGuide).toMatch(/ is 6 hours before the flight departs/)
    expect(puj.departurePickupGuide).toMatch(/ is 8 hours before the flight departs/)
  })

  test('a hotel named in full that is sold from several airports is the traveller\'s to choose, never the first row', async () => {
    const { t } = tool('get_transfer_quote')
    // Sosúa, 1 to 4 passengers, a direction (sample rates, Lasanc's public fares): $50 from Puerto Plata's airport,
    // $110 from Santiago's, $220 from Santo Domingo's, $460 from Punta Cana's. A round trip is 1.8 one-ways.
    // One way (50 x 1.15 + 0.30) / 0.963 = 60.02 -> $61; round trip (90 x 1.15 + 0.30) / 0.963 = 107.79 -> $108.
    // One way (110 x 1.15 + 0.30) / 0.963 = 131.67 -> $132; round trip (198 x 1.15 + 0.30) / 0.963 = 236.76 -> $237.
    // One way (220 x 1.15 + 0.30) / 0.963 = 263.03 -> $264; round trip (396 x 1.15 + 0.30) / 0.963 = 473.21 -> $474.
    // One way (460 x 1.15 + 0.30) / 0.963 = 549.64 -> $550; round trip (828 x 1.15 + 0.30) / 0.963 = 989.10 -> $990.
    const ALL = {
      error: 'Casa Marina Beach & Reef is on the rate card from 4 airports (POP, STI, SDQ, PUJ). Call again with the id for the airport the traveller flies into, or give airport.',
      matches: [
        { id: SOSUA, name: 'Casa Marina Beach & Reef', area: 'Sosúa', airport: 'POP', oneWayUsd: 61, roundTripUsd: 108 },
        { id: 'sti-casa-marina-beach-and-reef', name: 'Casa Marina Beach & Reef', area: 'Sosúa', airport: 'STI', oneWayUsd: 132, roundTripUsd: 237 },
        { id: 'sdq-casa-marina-beach-and-reef', name: 'Casa Marina Beach & Reef', area: 'Sosúa', airport: 'SDQ', oneWayUsd: 264, roundTripUsd: 474 },
        { id: 'puj-casa-marina-beach-and-reef', name: 'Casa Marina Beach & Reef', area: 'Sosúa', airport: 'PUJ', oneWayUsd: 550, roundTripUsd: 990 },
      ],
    }
    // As the card writes it, and as people type it.
    expect(await t.execute({ destination: 'Casa Marina Beach & Reef' })).toEqual(ALL)
    expect(await t.execute({ destination: 'casa marina beach and reef' })).toEqual(ALL)
    // Without its accents too: Barceló Puerto Plata typed as people type it is the same four rides.
    const barcelo = (await t.execute({ destination: 'barcelo puerto plata' })) as R
    expect(barcelo.error).toMatch(/^Barceló Puerto Plata is on the rate card from 4 airports \(POP, STI, SDQ, PUJ\)\./)
    expect(barcelo.matches.map((m: R) => m.id)).toEqual(['pop-barcelo-puerto-plata', 'sti-barcelo-puerto-plata', 'sdq-barcelo-puerto-plata', 'puj-barcelo-puerto-plata'])
    // With the airport, that airport's ride.
    const sdq = (await t.execute({ destination: 'Casa Marina Beach & Reef', airport: 'SDQ', trip_type: 'round_trip', passengers: 2 })) as R
    expect([sdq.airport, sdq.priceUsd]).toEqual(['Las Américas International Airport (SDQ)', 474])
    // Part of the name works the same way.
    const partial = (await t.execute({ destination: 'Casa Marina' })) as R
    expect(partial.matches.map((m: R) => m.airport)).toEqual(['POP', 'STI', 'SDQ', 'PUJ'])
    expect(((await t.execute({ destination: 'Casa Marina', airport: 'PUJ' })) as R).airport).toBe('Punta Cana International Airport (PUJ)')
    // Iberostar Waves Costa Dorada is sold from the four airports too.
    expect(((await t.execute({ destination: 'Iberostar Waves Costa Dorada' })) as R).matches.map((m: R) => m.id)).toEqual(['pop-iberostar-waves-costa-dorada', 'sti-iberostar-waves-costa-dorada', 'sdq-iberostar-waves-costa-dorada', 'puj-iberostar-waves-costa-dorada'])
    // An id and an airport that disagree, or a hotel not sold from the airport given: said, never picked.
    expect(await t.execute({ destination: SOSUA, airport: 'SDQ' })).toEqual({ error: 'pop-casa-marina-beach-and-reef is the ride from POP, not SDQ. From SDQ the id is sdq-casa-marina-beach-and-reef.' })
    // Every hotel on the card is sold from all four airports, so one hotel's Punta Cana row is taken off the card for this check only.
    const at = DESTINATIONS.findIndex((d) => d.id === 'puj-casa-marina-beach-and-reef')
    const [pujRow] = DESTINATIONS.splice(at, 1)
    try {
      expect(await t.execute({ destination: 'Casa Marina Beach & Reef', airport: 'PUJ' })).toEqual({
        error: 'Casa Marina Beach & Reef is not on the rate card from PUJ; it is from POP, STI, SDQ.',
        matches: [
          { id: SOSUA, name: 'Casa Marina Beach & Reef', area: 'Sosúa', airport: 'POP' },
          { id: 'sti-casa-marina-beach-and-reef', name: 'Casa Marina Beach & Reef', area: 'Sosúa', airport: 'STI' },
          { id: 'sdq-casa-marina-beach-and-reef', name: 'Casa Marina Beach & Reef', area: 'Sosúa', airport: 'SDQ' },
        ],
      })
    } finally {
      DESTINATIONS.splice(at, 0, pujRow)
    }
    expect(await t.execute({ destination: SOSUA, airport: 'MBJ' })).toEqual({ error: 'airport must be one of POP, STI, SDQ, PUJ' })
    // The booking tool refuses the same way, before touching the cart.
    const { t: start, a } = tool('start_transfer_booking')
    expect(await start.execute({ destination: 'Casa Marina Beach & Reef', trip_type: 'round_trip', passengers: 2 })).toEqual(ALL)
    expect(a.calls).toEqual([])
    const booked = (await start.execute({ destination: 'Casa Marina Beach & Reef', airport: 'STI', trip_type: 'one_way', direction: 'airport_to_hotel', passengers: 2 })) as R
    expect(booked.status).toBe('checkout_opened')
    expect(a.calls[0]).toBe('addTransferQuote:sti-casa-marina-beach-and-reef:one_way:2:true')
  })

  test('get_transfer_quote reports ambiguity instead of guessing, and clips what it echoes', async () => {
    const { t } = tool('get_transfer_quote')
    const r = (await t.execute({ destination: 'Riu' })) as R
    expect(r.error).toMatch(/matches/)
    expect(r.matches.length).toBeGreaterThan(1)
    expect(r.matches.every((m: R) => ['POP', 'STI', 'SDQ', 'PUJ'].includes(m.airport))).toBe(true)
    const long = (await t.execute({ destination: 'x'.repeat(400) })) as R
    expect(long.error.length).toBeLessThan(220)
  })

  test('get_transfer_quote rejects bad inputs with an error object, not a throw', async () => {
    const { t } = tool('get_transfer_quote')
    // A party bigger than the vehicle is told where to go, in the tool's words (the schema no longer caps it at 7).
    expect(await t.execute({ destination: SOSUA, passengers: 9 })).toEqual({ error: 'Parties of 8 or more are quoted by email at contact@mapltoursdr.com.' })
    expect(await t.execute({ destination: SOSUA, passengers: 0 })).toMatchObject({ error: expect.stringMatching(/between 1 and 7/) })
    expect((t.inputSchema.properties as R).passengers.maximum).toBeUndefined()
    expect(await t.execute({ destination: SOSUA, trip_type: 'sideways' })).toMatchObject({ error: expect.stringMatching(/trip_type/) })
    expect(await t.execute({ destination: SOSUA, trip_type: 'one_way', direction: 'to the beach' })).toMatchObject({ error: expect.stringMatching(/direction/) })
    expect(await t.execute({})).toMatchObject({ error: expect.stringMatching(/destination is required/) })
  })

  test('no hotel on the Dominican ride card is listed as closed', () => {
    expect(DESTINATIONS.filter((d) => d.reopens)).toEqual([])
  })

  test('a closed hotel is flagged once, under closedUntil', async () => {
    // None is closed (above), so one row is given the label for this test only.
    const closed = DESTINATIONS.find((d) => d.id === 'pop-viva-tangerine-by-wyndham')!
    closed.reopens = 'Q1 2027'
    try {
      expect(reopensAhead(closed.reopens, NOW)).toBe('Q1 2027')
      const { t } = tool('get_transfer_quote')
      const r = (await t.execute({ destination: closed.id })) as R
      expect(r.closedUntil).toMatch(new RegExp(`closed until ${closed.reopens}`))
      expect(r.note).toBeUndefined()
      const { t: find } = tool('find_transfer_destination')
      const f = (await find.execute({ query: closed.name })) as R
      expect(f.matches[0].closedUntil).toBeDefined()
      // once that year is behind us the note is stale, not news
      const later = tool('get_transfer_quote', fakeActions({ now: () => new Date('2031-01-01T12:00:00Z') }))
      expect(((await later.t.execute({ destination: closed.id })) as R).closedUntil).toBeUndefined()
    } finally {
      delete closed.reopens
    }
  })

  test('check_transfer_timing accepts only "YYYY-MM-DDTHH:MM" and names the field', async () => {
    const { t } = tool('check_transfer_timing')
    for (const bad of ['2026-09-07', '2026-09-07T14:30Z', '2026-09-07T14:30:00-04:00', 'Oct 10 2026 2:30pm', 'next Friday 2pm']) {
      expect(await t.execute({ arrival_at: bad }), bad).toMatchObject({ error: expect.stringMatching(/^arrival_at must be "YYYY-MM-DDTHH:MM"/) })
    }
    expect(await t.execute({ departure_at: '2026-02-31T10:00' })).toMatchObject({ error: expect.stringMatching(/not a real date/) })
    expect(await t.execute({})).toMatchObject({ error: expect.stringMatching(/arrival_at, departure_at or departure_flight_at/) })
  })

  test('the 12-hour rule is judged on the local clock whatever zone the browser runs in', async () => {
    const { t } = tool('check_transfer_timing')
    for (const tz of ['UTC', 'America/Los_Angeles', 'Europe/Berlin', 'Asia/Tokyo']) {
      process.env.TZ = tz
      // prove the zone switch took: a bare local time must parse differently across zones
      const offset = new Date('2026-09-06T10:00').getTimezoneOffset()
      if (tz === 'Asia/Tokyo') expect(offset).toBe(-540)
      if (tz === 'America/Los_Angeles') expect(offset).toBe(420)
      const onTheLine = (await t.execute({ arrival_at: '2026-09-05T22:00' })) as R
      expect(onTheLine.bookable, `${tz} 22:00`).toBe(true)
      const justInside = (await t.execute({ arrival_at: '2026-09-05T21:59' })) as R
      expect(justInside.bookable, `${tz} 21:59`).toBe(false)
      expect(justInside.earliestBookableLocalTime).toBe('2026-09-05T22:00')
      expect(justInside.alternative).toMatch(/email/)
      const later = (await t.execute({ arrival_at: '2026-09-07T14:30', departure_at: '2026-09-14T09:00' })) as R
      expect(later.bookable).toBe(true)
    }
    process.env.TZ = ORIGINAL_TZ
  })

  test('check_transfer_timing derives the hotel pickup from the flight home', async () => {
    const { t } = tool('check_transfer_timing')
    const r = (await t.execute({ departure_flight_at: '2026-10-17T13:30' })) as R
    expect(MIN_PICKUP_LEAD_MIN).toBe(210)
    expect(r.departure.at).toBe('2026-10-17T10:00')
    expect(r.departure.recommendedHotelPickup).toBe('2026-10-17T10:00')
    expect(r.departure.bookable).toBe(true)
    const late = (await t.execute({ departure_at: '2026-10-17T12:00', departure_flight_at: '2026-10-17T13:30' })) as R
    expect(late.departure.at).toBe('2026-10-17T12:00')
    expect(late.departure.warning).toMatch(/less than 3 hours 30 minutes/)
  })

  test('check_transfer_timing works the pickup out for the hotel when it is given', async () => {
    const { t } = tool('check_transfer_timing')
    // Casa Marina Beach & Reef in Sosúa, up to 3½ hours from Santo Domingo's airport: 6 hours before the flight.
    const fromSdq = (await t.execute({ departure_flight_at: '2026-12-07T16:30', destination: 'Casa Marina Beach & Reef', airport: 'SDQ' })) as R
    expect(fromSdq.departure.recommendedHotelPickup).toBe('2026-12-07T10:30')
    expect(fromSdq.departure.rule).toBe('hotel pickup for the flight home from Casa Marina Beach & Reef is 6 hours before the flight departs')
    const late = (await t.execute({ departure_at: '2026-12-07T13:00', departure_flight_at: '2026-12-07T16:30', destination: 'sdq-casa-marina-beach-and-reef' })) as R
    expect(late.departure.warning).toMatch(/^departure_at leaves less than 6 hours before the flight; 2026-12-07T10:30 is safer/)
    // A hotel sold from several airports times its pickup from the airport given: Sosúa is up to 85 minutes from Santiago's.
    const fromSti = (await t.execute({ departure_flight_at: '2026-12-07T16:30', destination: 'Casa Marina Beach & Reef', airport: 'STI' })) as R
    expect(fromSti.departure.recommendedHotelPickup).toBe('2026-12-07T12:35')
    // Without the airport it is the traveller's to say, never a guess.
    expect(await t.execute({ departure_flight_at: '2026-12-07T16:30', destination: 'Casa Marina Beach & Reef' })).toMatchObject({ error: expect.stringMatching(/is on the rate card from 4 airports/) })
    // No hotel: 3½ hours, more far from the airport (up to 8, any hotel from Punta Cana's), and where to get one hotel's own.
    const none = (await t.execute({ departure_flight_at: '2026-12-07T16:30' })) as R
    expect(none.departure.recommendedHotelPickup).toBe('2026-12-07T13:00')
    expect(none.departure.rule).toBe("hotel pickup for the flight home is 3 hours 30 minutes before the flight departs, or more for a hotel far from its airport (up to 8 hours); check_transfer_timing with a destination, or get_transfer_quote, gives that hotel's own pickup time")
    expect(PICKUP_RULE).toBe(none.departure.rule)
    expect(PICKUP_RULE.length).toBeLessThan(400)
    // A hotel that cannot be found is an error, never a guess.
    expect(await t.execute({ departure_flight_at: '2026-12-07T16:30', destination: 'zzqx nowhere' })).toMatchObject({ error: expect.stringMatching(/No hotel matches/) })
    // Without a flight time the hotel is not needed and not checked.
    expect(((await t.execute({ arrival_at: '2026-12-03T16:06', destination: 'zzqx nowhere' })) as R).arrival.at).toBe('2026-12-03T16:06')
  })

  test('start_transfer_booking fills the cart, patches the legs, navigates, and never pays', async () => {
    const { t, a } = tool('start_transfer_booking')
    const r = (await t.execute({ destination: SOSUA, trip_type: 'round_trip', passengers: 3, arrival_at: '2026-10-10T14:30', arrival_flight: 'aa 1234', departure_at: '2026-10-17T10:00', departure_flight: 'AA4321' })) as R
    expect(r.status).toBe('checkout_opened')
    expect(a.calls).toEqual([
      `addTransferQuote:${SOSUA}:round_trip:3:true`,
      'updateTransferItem:item-1:{"arrivalAt":"2026-10-10T14:30","arrivalFlight":"AA1234","departureAt":"2026-10-17T10:00","departureFlight":"AA4321"}',
      'onBookingStarted:start_transfer_booking',
      'navigate:/transfers/checkout',
    ])
    expect(r.prefilled).toEqual(['arrivalAt', 'arrivalFlight', 'departureAt', 'departureFlight'])
    expect(r.ride.airport).toBe('Gregorio Luperón International Airport (POP)')
    expect(JSON.stringify(r)).not.toMatch(/card number|stripe/i)
  })

  test('start_transfer_booking refuses a pickup inside the window before touching the cart', async () => {
    const { t, a } = tool('start_transfer_booking')
    const r = await t.execute({ destination: SOSUA, trip_type: 'one_way', passengers: 2, direction: 'airport_to_hotel', arrival_at: '2026-09-05T18:00' })
    expect(r).toMatchObject({ error: expect.stringMatching(/12-hour.*2026-09-05T22:00 Dominican Republic time/) })
    expect(a.calls).toEqual([])
  })

  test('start_transfer_booking requires trip_type and, for a one-way, a direction', async () => {
    const { t, a } = tool('start_transfer_booking')
    expect(await t.execute({ destination: SOSUA, passengers: 2 })).toMatchObject({ error: expect.stringMatching(/trip_type is required/) })
    expect(await t.execute({ destination: SOSUA, trip_type: '', passengers: 2 })).toMatchObject({ error: expect.stringMatching(/trip_type is required/) })
    expect(await t.execute({ destination: SOSUA, trip_type: 'one_way', passengers: 2 })).toMatchObject({ error: expect.stringMatching(/direction is required/) })
    expect(await t.execute({ destination: SOSUA, trip_type: 'one_way', passengers: 2, direction: 'northbound' })).toMatchObject({ error: expect.stringMatching(/direction must be/) })
    expect(a.calls).toEqual([])
  })

  test('a one-way carries only the legs its direction allows', async () => {
    const { t, a } = tool('start_transfer_booking')
    // hotel_to_airport: a departure leg, no arrival leg
    const ok = (await t.execute({ destination: SOSUA, trip_type: 'one_way', passengers: 1, direction: 'hotel_to_airport', departure_at: '2026-10-17T10:00', departure_flight: 'AA4321' })) as R
    expect(ok.status).toBe('checkout_opened')
    expect(a.calls[0]).toBe(`addTransferQuote:${SOSUA}:one_way:1:false`)
    expect(a.calls[1]).toBe('updateTransferItem:item-1:{"departureAt":"2026-10-17T10:00","departureFlight":"AA4321"}')
    const stray = fakeActions()
    const { t: t2 } = tool('start_transfer_booking', stray)
    expect(await t2.execute({ destination: SOSUA, trip_type: 'one_way', passengers: 1, direction: 'hotel_to_airport', arrival_at: '2026-10-10T14:30', arrival_flight: 'AA1234' })).toMatchObject({ error: expect.stringMatching(/no arrival leg/) })
    expect(await t2.execute({ destination: SOSUA, trip_type: 'one_way', passengers: 1, direction: 'airport_to_hotel', departure_flight: 'AA4321' })).toMatchObject({ error: expect.stringMatching(/no departure leg/) })
    expect(stray.calls).toEqual([])
  })

  test('start_transfer_booking rejects loose leg times and a return before the arrival', async () => {
    const { t, a } = tool('start_transfer_booking')
    expect(await t.execute({ destination: SOSUA, trip_type: 'round_trip', passengers: 2, arrival_at: '2026-10-10' })).toMatchObject({ error: expect.stringMatching(/arrival_at must be/) })
    expect(await t.execute({ destination: SOSUA, trip_type: 'round_trip', passengers: 2, arrival_at: '2026-10-10T14:30Z' })).toMatchObject({ error: expect.stringMatching(/arrival_at must be/) })
    expect(await t.execute({ destination: SOSUA, trip_type: 'round_trip', passengers: 2, departure_at: '2026-10-17T10:00:00-04:00' })).toMatchObject({ error: expect.stringMatching(/departure_at must be/) })
    expect(await t.execute({ destination: SOSUA, trip_type: 'round_trip', passengers: 2, arrival_at: '2026-10-17T14:30', departure_at: '2026-10-10T10:00' })).toMatchObject({ error: expect.stringMatching(/must be after arrival_at/) })
    expect(a.calls).toEqual([])
  })

  test('start_transfer_booking sets the departure pickup from the flight home when only that is known, by the hotel\'s zone', async () => {
    const { t, a } = tool('start_transfer_booking')
    // Senator Puerto Plata in Maimón from Santiago's airport, about 75 minutes away: 3 hours 45 minutes before the flight (Nov 29 2026, "Allow for the drive").
    const r = (await t.execute({ destination: MAIMON, trip_type: 'round_trip', passengers: 2, arrival_at: '2026-10-10T14:30', departure_flight_at: '2026-10-17T13:30', departure_flight: 'AA4321' })) as R
    expect(r.status).toBe('checkout_opened')
    // The flight time itself is kept with the ride, for the booking's record (lib/ride-times).
    expect(a.calls[1]).toBe('updateTransferItem:item-1:{"arrivalAt":"2026-10-10T14:30","departureAt":"2026-10-17T09:45","departureFlight":"AA4321","departureFlightAt":"2026-10-17T13:30"}')
    expect(r.departurePickupSet).toMatch(/2026-10-17T09:45, 3 hours 45 minutes before the 2026-10-17T13:30 flight/)
    // The same resort from Santo Domingo's airport, up to 3½ hours away: 6 hours. Sosúa from Puerto Plata's: 3½.
    const sdq = (await tool('start_transfer_booking').t.execute({ destination: 'sdq-senator-puerto-plata-spa-resort', trip_type: 'one_way', direction: 'hotel_to_airport', passengers: 2, departure_flight_at: '2026-12-07T16:30', departure_flight: 'B6922' })) as R
    expect(sdq.departurePickupSet).toMatch(/^2026-12-07T10:30, 6 hours before the 2026-12-07T16:30 flight/)
    const sosua = (await tool('start_transfer_booking').t.execute({ destination: SOSUA, trip_type: 'one_way', direction: 'hotel_to_airport', passengers: 2, departure_flight_at: '2026-12-07T16:30', departure_flight: 'B6922' })) as R
    expect(sosua.departurePickupSet).toMatch(/^2026-12-07T13:00, 3 hours 30 minutes before the 2026-12-07T16:30 flight/)
  })

  test('start_transfer_booking keeps a flight time only when it fits the pickup, and never refuses over one', async () => {
    // A pickup of the agent's own, earlier than ours, with the flight: both kept.
    const own = tool('start_transfer_booking')
    expect((await own.t.execute({ destination: SOSUA, trip_type: 'round_trip', passengers: 2, arrival_at: '2026-10-10T14:30', departure_at: '2026-10-17T09:00', departure_flight_at: '2026-10-17T13:30', departure_flight: 'AA4321' }) as R).status).toBe('checkout_opened')
    expect(own.a.calls[1]).toBe('updateTransferItem:item-1:{"arrivalAt":"2026-10-10T14:30","departureAt":"2026-10-17T09:00","departureFlight":"AA4321","departureFlightAt":"2026-10-17T13:30"}')
    // A pickup after the flight, or a flight half a day after the pickup: the ride is still booked as asked, without the flight time.
    for (const [pickup, flight] of [['2026-10-17T14:00', '2026-10-17T13:30'], ['2026-10-17T00:30', '2026-10-17T13:30']]) {
      const x = tool('start_transfer_booking')
      expect((await x.t.execute({ destination: SOSUA, trip_type: 'round_trip', passengers: 2, arrival_at: '2026-10-10T14:30', departure_at: pickup, departure_flight_at: flight, departure_flight: 'AA4321' }) as R).status).toBe('checkout_opened')
      expect(x.a.calls[1]).toBe(`updateTransferItem:item-1:{"arrivalAt":"2026-10-10T14:30","departureAt":"${pickup}","departureFlight":"AA4321"}`)
    }
    // Without a flight time, exactly as before.
    const none = tool('start_transfer_booking')
    const r = (await none.t.execute({ destination: SOSUA, trip_type: 'round_trip', passengers: 3, arrival_at: '2026-10-10T14:30', arrival_flight: 'aa 1234', departure_at: '2026-10-17T10:00', departure_flight: 'AA4321' })) as R
    expect(none.a.calls[1]).toBe('updateTransferItem:item-1:{"arrivalAt":"2026-10-10T14:30","arrivalFlight":"AA1234","departureAt":"2026-10-17T10:00","departureFlight":"AA4321"}')
    expect(r.prefilled).toEqual(['arrivalAt', 'arrivalFlight', 'departureAt', 'departureFlight'])
  })

  test('both start tools refuse to touch the cart while a payment is being confirmed', async () => {
    const a = fakeActions({ paymentInFlight: () => true })
    const tools = buildWebMcpTools(a)
    const xfer = tools.find((x) => x.name === 'start_transfer_booking')!
    const tour = tools.find((x) => x.name === 'start_tour_booking')!
    expect(await xfer.execute({ destination: SOSUA, trip_type: 'round_trip', passengers: 2 })).toMatchObject({ error: expect.stringMatching(/payment is being confirmed/) })
    expect(await tour.execute({ tour: 'monkey-park-and-plantation', guests: 2 })).toMatchObject({ error: expect.stringMatching(/payment is being confirmed/) })
    expect(a.calls).toEqual([])
  })

  test('list_tours is compact, and each row says where the tour picks up', async () => {
    const { t: list } = tool('list_tours')
    const all = (await list.execute({})) as R
    // A tour sold from one region names it in priceUnit; where it goes is in its title (get_tour has the rest). Since
    // Dec 12 2026 a row also says what the tour is, its category, the smallest party it runs for, its ages, that it is
    // private, and its page: an assistant can recommend and link from the list alone.
    const lunch = byId(101)
    expect(all.tours[0]).toEqual({
      slug: 'puerto-plata-city-tour-with-lunch', title: 'Puerto Plata City Tour with Lunch', summary: lunch.description, category: 'Food',
      duration: '4 hrs', fromPriceUsd: 114, priceUnit: 'per person, pickup in Puerto Plata, Sosúa & Cabarete',
      minGuests: 2, ages: lunch.ages, private: true, url: 'https://mapltoursdr.com/experience/puerto-plata-city-tour-with-lunch',
    })
    // A tour priced for the party says the party it covers: the buggy, $150 for 1 or 2, $180 to the guest; it runs for one.
    expect(all.tours.find((x: R) => x.slug === 'countryside-buggy-ride-for-two')).toMatchObject({ slug: 'countryside-buggy-ride-for-two', title: 'Countryside Buggy Ride for Two', duration: '3 hrs', fromPriceUsd: 180, priceUnit: 'up to 2 people, pickup in Puerto Plata, Sosúa & Cabarete', minGuests: 1, private: true })
    // A tour with no age line says so as null, never a guess.
    expect(all.tours.find((x: R) => x.slug === getSlug(byId(108))).ages).toBeNull()
    // Every row on sale, with its own page.
    for (const row of all.tours as R[]) expect(row.url).toBe(`https://mapltoursdr.com/experience/${row.slug}`)
    expect(JSON.stringify(all).length).toBeLessThan(6000)
    // A card sold from several regions keeps its area and says it is priced by area; only a package says its kind.
    expect(tourRow(TWO_REGION_TOUR, 'https://mapltoursdr.com')).toMatchObject({ slug: 'made-up-two-region-boat-day', title: 'Made-up Two-Region Boat Day', area: 'Puerto Plata', duration: '2 hrs', fromPriceUsd: TWO_REGION_TOUR.price, priceUnit: 'up to 4 people, priced by pickup area' })
    expect(tourRow(PACKAGE, 'https://mapltoursdr.com')).toMatchObject({ kind: 'package', priceUnit: 'per person, pickup in Puerto Plata, Sosúa & Cabarete' })
    expect(tourRow(GROUP_TOUR, 'https://mapltoursdr.com')).toMatchObject({ area: 'Puerto Plata', priceUnit: 'up to 4 people' })
  })

  test('list_tours filters honestly, and clips with a hint', async () => {
    const { t: list } = tool('list_tours')
    const all = (await list.execute({})) as R
    expect(all.count).toBe(onSale.length)
    expect(all.tours.length).toBe(Math.min(12, onSale.length))
    expect(all.more).toBe(onSale.length > 12 ? true : undefined)
    // Each row carries its own url since Dec 12 2026, so the list no longer gives a prefix to build one from.
    expect(all.urlPrefix).toBeUndefined()
    // area is where the traveller is staying: the tours that pick up there, whatever the place is called
    // (a town, an area, a hotel, a cruise terminal), though none of them goes to Sosúa or to the hotel.
    const soldIn = (zone: Parameters<typeof zoneSells>[1]) => onSale.filter((e) => zoneSells(e.pricing, zone)).map(getSlug)
    for (const area of ['Puerto Plata', 'Sosúa', 'Casa Marina Beach & Reef', 'Amber Cove', 'a villa in Cabarete']) {
      const r = (await list.execute({ area })) as R
      expect(r.pickupArea, area).toBe('Puerto Plata, Sosúa & Cabarete')
      expect(r.tours.map((x: R) => x.slug), area).toEqual(soldIn('puerto_plata').slice(0, 12))
      expect(r.count, area).toBe(soldIn('puerto_plata').length)
      expect(r.more, area).toBe(true)
    }
    // A region's own tours, and not one booked from another region that goes there: the made-up kayak day
    // goes to Puerto Plata but is booked from the made-up east coast, so a traveller in Puerto Plata is not
    // offered it, and one staying at the east coast's lodge is.
    expect(((await list.execute({ query: 'kayak' })) as R).tours.map((x: R) => x.slug)).toEqual(['maimon-bay-by-kayak-test'])
    expect(((await list.execute({ query: 'kayak', area: 'Puerto Plata' })) as R).count).toBe(0)
    expect(((await list.execute({ query: 'kayak', area: MADE_UP.lodge })) as R).tours.map((x: R) => x.slug)).toEqual(['maimon-bay-by-kayak-test'])
    // Text that names no pickup region matches where tours go: the Damajagua falls' tours, each saying where it picks up.
    const damajagua = (await list.execute({ area: 'Damajagua' })) as R
    expect(damajagua.pickupArea).toBeUndefined()
    expect(damajagua.tours.map((x: R) => x.priceUnit)).toEqual(['per person, pickup in Puerto Plata, Sosúa & Cabarete', 'per person, pickup in Puerto Plata, Sosúa & Cabarete', 'up to 2 people, pickup in Puerto Plata, Sosúa & Cabarete', 'up to 2 people, pickup in Puerto Plata, Sosúa & Cabarete'])
    expect(damajagua.count).toBe(onSale.filter((e) => e.destination === 'Damajagua').length)
    // No tour goes to Santiago or Punta Cana, or picks up there.
    expect(((await list.execute({ area: 'Santiago' })) as R).count).toBe(0)
    expect(((await list.execute({ area: 'Punta Cana' })) as R).count).toBe(0)
    // stop words do not widen the search; "damajagua tour" is about the Damajagua falls
    const dj = (await list.execute({ query: 'damajagua tour' })) as R
    expect(dj.tours.every((x: R) => /damajagua/i.test(x.title))).toBe(true)
    expect(dj.count).toBeGreaterThan(0)
    expect(((await list.execute({ query: 'tours' })) as R).count).toBe(onSale.length)
    expect(((await list.execute({ query: 'tours in the Dominican Republic' })) as R).count).toBe(onSale.length)
    // Every keyword the field offers as an example finds tours.
    const examples = String((list.inputSchema.properties as R).query.description).match(/"[^"]+"/g)!.map((s) => s.slice(1, -1))
    expect(examples).toEqual(['waterfall', 'monkeys', 'buggy'])
    for (const query of examples) expect(((await list.execute({ query })) as R).count, query).toBeGreaterThan(0)
  })

  test('get_tour quotes one total per party and says what it covers', async () => {
    await withTours([GROUP_TOUR, PER_PERSON_TOUR], async () => {
      const { t: get } = tool('get_tour')
      // One price for the group, whatever the pickup: a made-up group card, $200 for up to 4.
      const group = GROUP_TOUR
      const r = (await get.execute({ tour: group.title, guests: 4 })) as R
      expect(r.priceForParty.priceUsd).toBe(tourPrice(group.pricing, 4))
      expect(r.priceUsd).toBeUndefined()
      expect(r.fromPriceUsd).toBe(group.price)
      expect(r.url).toContain(`/experience/${getSlug(group)}`)
      expect(r.earliestDate).toBe('2026-09-06')
      expect(r.bookingNotice).toMatch(/2026-09-06/)
      // over the flat-rate tier the text says so
      const over = (await get.execute({ tour: group.title, guests: group.pricing.tierMax + 2 })) as R
      expect(over.priceForParty.covers).toMatch(/extra guests at a per-person rate/)
      const within = (await get.execute({ tour: group.title, guests: group.pricing.tierMax })) as R
      expect(within.priceForParty.covers).toMatch(new RegExp(`flat rate that covers up to ${group.pricing.tierMax}`))
      // a per-person tour never claims a flat rate, and gives the per-guest figure when it divides evenly
      const pp = PER_PERSON_TOUR
      const p = (await get.execute({ tour: getSlug(pp), guests: 2 })) as R
      expect(p.priceForParty.covers).toBe('total for 2 guests')
      expect(p.priceForParty.perGuestUsd).toBe(perTravelerPrice(pp.pricing, 2) ?? undefined)
    })
  })

  test('get_tour prices a per-person tour by the pickup area (ten Lasanc tours, each sold from its one region)', async () => {
    const { t: get } = tool('get_tour')
    const monkeyPark = byId(108) // Monkey Park & Plantation: $65 a person, pickup from Maimón to Cabarete only
    // No pickup: sold from one region only, so that region's price is THE price, not a "from", and the answer says
    // where it picks up. 2 guests: (2 x 65 x 1.15 + 0.30) / 0.963 = 155.56, rounded up to $156.
    const from = (await get.execute({ tour: getSlug(monkeyPark), guests: 2 })) as R
    expect(from.priceUnit).toBe('per person, pickup in Puerto Plata, Sosúa & Cabarete')
    expect(from.priceForParty).toEqual({ guests: 2, pickupArea: 'Puerto Plata, Sosúa & Cabarete', priceUsd: 156, covers: 'total for 2 guests picked up in Puerto Plata, Sosúa & Cabarete, the only region it picks up in; staying elsewhere it is not booked online (give pickup_hotel to check)' })
    expect(from.priceForParty.priceUsd).toBe(tourPrice(monkeyPark.pricing, 2, 'puerto_plata'))
    // A Sosúa hotel: that area's price for the party, and the words say it is per person.
    const sosua = (await get.execute({ tour: getSlug(monkeyPark), guests: 2, pickup_hotel: 'Casa Marina Beach & Reef' })) as R
    expect(sosua.priceForParty.priceUsd).toBe(156)
    expect(sosua.priceForParty.covers).toBe('total for 2 guests picked up in Puerto Plata, Sosúa & Cabarete; this tour is priced per person, by pickup area')
    // A group tour priced by area keeps its own words: the Countryside Buggy Ride for Two, $150 for 1 or 2.
    const buggy = (await get.execute({ tour: 'countryside-buggy-ride-for-two', guests: 2, pickup_hotel: 'Casa Marina Beach & Reef' })) as R
    expect(buggy.priceForParty).toEqual({ guests: 2, pickupArea: 'Puerto Plata, Sosúa & Cabarete', priceUsd: 180, covers: 'total for 2 guests picked up in Puerto Plata, Sosúa & Cabarete; this tour is priced by pickup area' })
    expect(buggy.priceForParty.priceUsd).toBe(tourPrice(byId(105).pricing, 2, 'puerto_plata'))
  })

  test('tour names resolve the way people type them', async () => {
    const { t: get } = tool('get_tour')
    // "ATV" is in three titles; the tour whose title STARTS with it wins. "Cable car" was the same case, in two titles,
    // until Dec 12 2026: both cable car tours are paused while the cable car is rebuilt (lib/tour-pause), and a name
    // is matched against the tours on sale, so it now finds none and points to list_tours (a paused tour's own slug
    // answers that it is paused: tour-pause.spec).
    expect(((await get.execute({ tour: 'ATV' })) as R).slug).toBe('atv-trail-ride-in-puerto-plata')
    // "Cable car" names the two paused tours and no tour on sale: why they are paused, and what to offer instead (lib/tour-pause).
    const cableCar = (await get.execute({ tour: 'Cable car' })) as R
    expect(cableCar.error).toMatch(/^Puerto Plata City Tour \+ Cable Car and Cable Car to Mount Isabel de Torres are not taking bookings right now\. Puerto Plata's cable car is closed for a rebuild/)
    expect(cableCar.alternatives.map((a: R) => a.slug)).toEqual(['puerto-plata-city-tour'])
    expect(((await get.execute({ tour: 'Zip line Damajagua' })) as R).slug).toBe('damajagua-falls-zip-line-and-lunch')
    expect(((await get.execute({ tour: 'Damajagua jump and slide tour' })) as R).slug).toBe('damajagua-falls-climb-jump-and-slide')
    expect(await get.execute({ tour: 'the tour' })).toMatchObject({ error: expect.stringMatching(/too general/) })
    expect(await get.execute({ tour: 'submarine' })).toMatchObject({ error: expect.stringMatching(/No tour matches/) })
  })

  test('a title typed without its accents finds the tour, as "Ricks Cafe" found "Rick\'s Cafe"', async () => {
    // People type Maimon for Maimón, Cofresi for Cofresí, Sosua for Sosúa. No Lasanc title carries an accent,
    // so the titles here are the made-up ones in the catalogue (905 to 907).
    const { t: get } = tool('get_tour')
    expect(((await get.execute({ tour: 'Maimon kayak' })) as R).slug).toBe('maimon-bay-by-kayak-test')
    // "Maimon" is in two titles; the one that starts with it wins, as with "ATV".
    expect(((await get.execute({ tour: 'Maimon' })) as R).slug).toBe('maimon-bay-by-kayak-test')
    expect(((await get.execute({ tour: 'Sunset over Maimon' })) as R).slug).toBe('sunset-over-maimon-test')
    // An exact title typed without its accents is that tour.
    expect(((await get.execute({ tour: 'Cofresi, Sosua & Cabarete Beach Day (test)' })) as R).slug).toBe('cofresi-sosua-and-cabarete-beach-day-test')
    const { t: list } = tool('list_tours')
    expect(((await list.execute({ area: 'Sosua' })) as R).count).toBe(((await list.execute({ area: 'Sosúa' })) as R).count)
  })

  test('start_tour_booking adds the tour with guests and date and opens /checkout', async () => {
    const { t, a } = tool('start_tour_booking')
    const r = (await t.execute({ tour: 'monkey-park-and-plantation', guests: 2, date: '2026-10-12', pickup_hotel: 'Casa Marina Beach & Reef' })) as R
    expect(r.status).toBe('checkout_opened')
    expect(r.priceForParty.priceUsd).toBe(tourPrice(byId(108).pricing, 2, 'puerto_plata'))
    expect(a.calls).toEqual(['addTour:108:2:2026-10-12:Casa Marina Beach & Reef', 'onBookingStarted:start_tour_booking', 'navigate:/checkout'])
  })

  test('start_tour_booking enforces the date rules before touching the cart', async () => {
    const { t, a } = tool('start_tour_booking')
    const slug = 'monkey-park-and-plantation'
    expect(await t.execute({ tour: slug, guests: 2, date: '12/10/2026' })).toMatchObject({ error: expect.stringMatching(/YYYY-MM-DD/) })
    expect(await t.execute({ tour: slug, guests: 2, date: '2026-09-05' })).toMatchObject({ error: expect.stringMatching(/earliest date is 2026-09-06/) })
    expect(await t.execute({ tour: slug, guests: 2, date: '2026-09-01' })).toMatchObject({ error: expect.stringMatching(/earliest date/) })
    expect(await t.execute({ tour: slug, guests: 2, date: '2026-02-30' })).toMatchObject({ error: expect.stringMatching(/earliest date/) })
    expect(a.calls).toEqual([])
    const ok = (await t.execute({ tour: slug, guests: 2, date: '2026-09-07' })) as R
    expect(ok.status).toBe('checkout_opened')
  })

  test('start_tour_booking tells the truth when the cart refuses or evicts', async () => {
    const refused = fakeActions({ addTour: () => ({ added: false, reason: 'With it, your day would come to 9 hrs, past the 8 hours one day can hold.' }) })
    const { t } = tool('start_tour_booking', refused)
    const r = (await t.execute({ tour: 'atv-trail-ride-in-puerto-plata', guests: 2 })) as R
    expect(r.error).toMatch(/past the 8 hours.*Remove the other tour/)
    expect(refused.calls).toEqual([])
    const evicting = fakeActions({ addTour: () => ({ added: true, replaced: ['Puerto Plata City Tour + Zip Line'], sharedWith: [] }) })
    const { t: t2 } = tool('start_tour_booking', evicting)
    const r2 = (await t2.execute({ tour: getSlug(byId(104)), guests: 2 })) as R
    expect(r2.status).toBe('checkout_opened')
    expect(r2.replaced).toEqual(['Puerto Plata City Tour + Zip Line'])
    expect(r2.replacedWhy).toMatch(/removed/)
  })

  test('registerWebMcpTools registers every tool and converts throws into error objects', async () => {
    const registered: { name: string; execute: (i: Record<string, unknown>) => Promise<unknown> }[] = []
    const mc = { registerTool: vi.fn((t: { name: string; execute: (i: Record<string, unknown>) => Promise<unknown> }) => { registered.push(t) }) }
    const tools = buildWebMcpTools(fakeActions())
    tools[0].execute = async () => { throw new Error('boom') }
    expect(registerWebMcpTools(mc, tools)).toBe(7)
    expect(await registered[0].execute({})).toEqual({ error: 'boom' })
  })
})

describe('the Lasanc catalogue (why the flat group, package and multi-region cases above are made up)', () => {
  test('every tour is sold from the one pickup region, ten per person and three for a party of up to 2; none is a package, and only the two cable car tours are paused', async () => {
    // The real catalogue and regions, without this file's made-up ones.
    const { CATALOG } = await vi.importActual<typeof import('../../lib/catalogue')>('../../lib/catalogue')
    const { TOUR_ZONES } = await vi.importActual<typeof import('../../lib/tour-zones')>('../../lib/tour-zones')
    expect(TOUR_ZONES).toEqual(['puerto_plata'])
    expect(CATALOG.map((e) => e.id)).toEqual([101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113])
    for (const e of CATALOG) {
      expect(e.kind, e.title).toBe('single')
      expect(zonesSold(e.pricing), e.title).toEqual(['puerto_plata'])
    }
    // The buggy for two and the two Damajagua days for a couple are priced for the party; the rest per person.
    expect(CATALOG.filter((e) => e.pricing.mode === 'group').map((e) => [e.id, e.pricing.tierMax])).toEqual([[105, 2], [112, 2], [113, 2]])
    expect(CATALOG.filter((e) => e.pricing.mode !== 'group').every((e) => e.pricing.mode === 'per_person')).toBe(true)
    // Paused on Dec 12 2026: the cable car is closed for a rebuild (lib/tour-pause).
    expect(onSale).toEqual(experiences.filter((e) => e.id !== 102 && e.id !== 109))
  })
})

describe('addTourToCart against the real store', () => {
  const cityZipLine = byId(107)  // Puerto Plata City Tour + Zip Line, 5 hrs (the city tour with the cable car until Dec 12 2026, when it was paused)
  const damajagua = byId(104)    // Damajagua Falls: Climb, Jump & Slide, 4 hrs: 9 with the zip line day, past a day's 8
  const monkeyPark = byId(108)   // Monkey Park & Plantation, 2 hrs
  const packageDay = PACKAGE     // made up: a package bundling 104 and 108
  const s = () => useCartStore.getState()
  beforeEach(() => s().clearCart())

  test('reports a refusal and leaves the cart alone', () => {
    s().addItem(cityZipLine)
    const r = addTourToCart(s, damajagua, 2, '2026-10-12')
    expect(r.added).toBe(false)
    expect(r.reason).toBeTruthy()
    expect(s().items.map((i) => i.id)).toEqual([cityZipLine.id])
  })

  test('reports what a package evicted', () => {
    s().addItem(monkeyPark)
    const r = addTourToCart(s, packageDay, 3, '2026-10-12', 'Casa Marina Beach & Reef')
    expect(r).toMatchObject({ added: true, replaced: [monkeyPark.title], sharedWith: [] })
    expect(s().items.map((i) => i.id)).toEqual([packageDay.id])
    expect(s().items[0]).toMatchObject({ travelers: 3, date: '2026-10-12' })
    expect(s().pickup).toBe('Casa Marina Beach & Reef')
  })

  test('applies the date and party to every line, as checkout does', () => {
    s().addItem(monkeyPark)
    s().updateTravelers(monkeyPark.id, 1)
    const r = addTourToCart(s, damajagua, 4, '2026-10-12')
    expect(r).toMatchObject({ added: true, replaced: [], sharedWith: [monkeyPark.title] })
    expect(s().items).toHaveLength(2)
    for (const i of s().items) expect(i).toMatchObject({ travelers: 4, date: '2026-10-12' })
  })

  test('the tool wired to the real store never reports a checkout it did not fill', async () => {
    s().addItem(cityZipLine)
    const a = fakeActions({ addTour: (exp, guests, date, hotel) => addTourToCart(s, exp, guests, date, hotel) })
    const { t } = tool('start_tour_booking', a)
    const r = (await t.execute({ tour: 'damajagua-falls-climb-jump-and-slide', guests: 2, date: '2026-10-12' })) as R
    expect(r.error).toMatch(/Remove the other tour/)
    expect(a.calls).toEqual([])
    expect(s().items.map((i) => i.id)).toEqual([cityZipLine.id])
  })
})

describe('tours priced by where the traveller is staying (Nov 12 2026)', () => {
  const s = () => useCartStore.getState()
  beforeEach(() => s().clearCart())
  const monkeyPark = byId(108) // Monkey Park & Plantation: $65 a person, pickup from Maimón to Cabarete only

  test('get_tour with no pickup lists every area and says its number is only the lowest', async () => {
    vi.useFakeTimers({ now: NOW })
    const { t } = tool('get_tour')
    const r = (await t.execute({ tour: 'monkey-park-and-plantation', guests: 2 })) as R
    // A made-up group card sold from two regions: $200 for up to 4 from Puerto Plata, $150 from the made-up east coast.
    const two = (await withTours([TWO_REGION_TOUR], () => t.execute({ tour: getSlug(TWO_REGION_TOUR), guests: 2 }))) as R
    vi.useRealTimers()
    // One region: its price is the only one (no "from", no list of areas), and the unit names the region.
    expect(r.priceUnit).toBe('per person, pickup in Puerto Plata, Sosúa & Cabarete')
    expect(r.priceForParty).toMatchObject({ guests: 2, pickupArea: 'Puerto Plata, Sosúa & Cabarete', priceUsd: 156 })
    expect(r.priceForParty.priceIsFrom).toBeUndefined()
    expect(r.priceForParty.pricesByArea).toBeUndefined()
    // (200 x 1.15 + 0.30) / 0.963 = 239.15 -> $240; (150 x 1.15 + 0.30) / 0.963 = 179.44 -> $180, the lowest.
    expect(two.priceUnit).toBe('up to 4 people, priced by pickup area')
    expect(two.priceForParty).toMatchObject({ guests: 2, priceUsd: 180, priceIsFrom: true })
    expect(two.priceForParty.pricesByArea).toEqual([{ area: 'Puerto Plata, Sosúa & Cabarete', priceUsd: 240 }, { area: 'Test East Coast', priceUsd: 180 }])
  })

  test('get_tour with a pickup quotes that area, the price checkout charges from there', async () => {
    const { t } = tool('get_tour')
    const hotel = (await t.execute({ tour: 'monkey-park-and-plantation', guests: 2, pickup_hotel: 'Casa Marina Beach & Reef' })) as R
    expect(hotel.priceForParty).toEqual({ guests: 2, pickupArea: 'Puerto Plata, Sosúa & Cabarete', priceUsd: tourPrice(monkeyPark.pricing, 2, 'puerto_plata'), covers: 'total for 2 guests picked up in Puerto Plata, Sosúa & Cabarete; this tour is priced per person, by pickup area' })
    const area = (await t.execute({ tour: 'monkey-park-and-plantation', guests: 6, pickup_hotel: 'a villa in Cabarete' })) as R
    expect(area.priceForParty).toMatchObject({ pickupArea: 'Puerto Plata, Sosúa & Cabarete', priceUsd: tourPrice(monkeyPark.pricing, 6, 'puerto_plata') })
    // Punta Cana is in no pickup region: checkout would refuse the tour for it, so there is no price to quote,
    // only where it IS booked from (never Puerto Plata's price beside a Punta Cana stay).
    const puntaCana = (await t.execute({ tour: 'monkey-park-and-plantation', guests: 2, pickup_hotel: 'a villa in Punta Cana' })) as R
    expect(puntaCana.priceForParty).toEqual({ guests: 2, bookableOnline: false, covers: 'Monkey Park & Plantation is not booked online for a pickup there; online it is booked only for pickups in Puerto Plata. The traveller can write to contact@mapltoursdr.com for a price.' })
    expect(puntaCana.priceForParty.priceUsd).toBeUndefined()
  })

  test('a tour not booked from the traveller\'s area is never quoted or put in the cart (a Puerto Plata tour from the made-up east coast)', async () => {
    const SAY = 'Monkey Park & Plantation is not booked online for a pickup in Test East Coast; online it is booked only for pickups in Puerto Plata. The traveller can write to contact@mapltoursdr.com for a price, or offer another tour from list_tours.'
    const { t } = tool('get_tour')
    const r = (await t.execute({ tour: 'monkey-park-and-plantation', guests: 4, pickup_hotel: MADE_UP.lodge })) as R
    expect(r.priceForParty).toEqual({ guests: 4, pickupArea: 'Test East Coast', bookableOnline: false, covers: SAY })
    // From the area it is sold from, its price there: (4 x 65 x 1.15 + 0.30) / 0.963 = 310.80 -> $311.
    const sold = (await t.execute({ tour: 'monkey-park-and-plantation', guests: 4, pickup_hotel: 'a villa in Sosúa' })) as R
    expect(sold.priceForParty).toMatchObject({ pickupArea: 'Puerto Plata, Sosúa & Cabarete', priceUsd: 311 })
    const { t: start, a } = tool('start_tour_booking')
    expect(await start.execute({ tour: 'monkey-park-and-plantation', guests: 4, date: '2026-12-10', pickup_hotel: MADE_UP.lodge })).toEqual({ error: SAY })
    expect(a.calls).toEqual([])
  })

  test('a pickup in a town off the card is refused before the cart, as checkout would; the airport by its own name and an unplaced villa go on', async () => {
    // Dec 10 2026: every tour picks up in one region, so a pickup in Punta Cana is in none.
    const SAY = 'Monkey Park & Plantation is not booked online for a pickup there; online it is booked only for pickups in Puerto Plata. The traveller can write to contact@mapltoursdr.com for a price.'
    const { t: start, a } = tool('start_tour_booking')
    for (const off of ['a villa in Punta Cana', 'Barceló Bávaro Palace, Bávaro', 'Santo Domingo, Zona Colonial']) {
      expect(await start.execute({ tour: 'monkey-park-and-plantation', guests: 2, date: '2026-12-12', pickup_hotel: off }), off).toEqual({ error: SAY })
    }
    expect(a.calls).toEqual([])
    // get_tour says the same for the same pickup.
    const { t: get } = tool('get_tour')
    expect(((await get.execute({ tour: 'monkey-park-and-plantation', guests: 2, pickup_hotel: 'a villa in Punta Cana' })) as R).priceForParty).toEqual({ guests: 2, bookableOnline: false, covers: SAY })
    // Puerto Plata's airport by its own name is a pickup place in the region, not the town of Luperón.
    const airport = (await start.execute({ tour: 'monkey-park-and-plantation', guests: 2, date: '2026-12-12', pickup_hotel: 'Gregorio Luperón airport' })) as R
    expect(airport.status).toBe('checkout_opened')
    expect(airport.priceForParty).toMatchObject({ pickupArea: 'Puerto Plata, Sosúa & Cabarete' })
    // A name we cannot place goes on, quoted the region's price: checkout asks the traveller which area it is in.
    const { t: start2 } = tool('start_tour_booking')
    const villa = (await start2.execute({ tour: 'monkey-park-and-plantation', guests: 2, date: '2026-12-12', pickup_hotel: 'Villa Mariposa' })) as R
    expect(villa.status).toBe('checkout_opened')
    expect(villa.priceForParty).toEqual({ guests: 2, pickupArea: 'Puerto Plata, Sosúa & Cabarete', priceUsd: tourPrice(byId(108).pricing, 2, 'puerto_plata'), covers: 'total for 2 guests picked up in Puerto Plata, Sosúa & Cabarete, the only region it picks up in; the pickup names no area we know, so checkout asks the traveller which area it is in; outside this region it is not booked online' })
    expect(((await get.execute({ tour: 'monkey-park-and-plantation', guests: 2, pickup_hotel: 'Villa Mariposa' })) as R).priceForParty).toEqual(villa.priceForParty)
  })

  test('a tour with one price everywhere is quoted as before, whatever the pickup', async () => {
    // Made up: every Lasanc tour is priced by its region.
    await withTours([PER_PERSON_TOUR], async () => {
      const { t } = tool('get_tour')
      const r = (await t.execute({ tour: getSlug(PER_PERSON_TOUR), guests: 2, pickup_hotel: 'Punta Cana' })) as R
      expect(r.priceForParty.priceIsFrom).toBeUndefined()
      expect(r.priceForParty.priceUsd).toBe(tourPrice(PER_PERSON_TOUR.pricing, 2))
    })
  })

  test('booking from a known hotel: the cart holds its zone, and checkout will price the quote', async () => {
    const a = fakeActions({ addTour: (exp, guests, date, hotel) => addTourToCart(s, exp, guests, date, hotel) })
    const { t } = tool('start_tour_booking', a)
    const r = (await t.execute({ tour: 'monkey-park-and-plantation', guests: 2, date: '2026-10-12', pickup_hotel: 'Casa Marina Beach & Reef' })) as R
    expect(r.status).toBe('checkout_opened')
    expect(r.priceForParty).toMatchObject({ pickupArea: 'Puerto Plata, Sosúa & Cabarete', priceUsd: 156 })
    expect(s()).toMatchObject({ pickup: 'Casa Marina Beach & Reef', pickupArea: '', pickupZone: 'puerto_plata' })
    expect(s().subtotal()).toBe(156)
  })

  test('booking from a place no list knows: its area is chosen from the words, the one the quote used', async () => {
    const a = fakeActions({ addTour: (exp, guests, date, hotel) => addTourToCart(s, exp, guests, date, hotel) })
    const { t } = tool('start_tour_booking', a)
    // Damajagua Falls: Climb, Jump & Slide: $55 a person from Puerto Plata, Sosúa & Cabarete; (2 x 55 x 1.15 + 0.30) / 0.963 = 131.67 -> $132.
    const r = (await t.execute({ tour: 'damajagua-falls-climb-jump-and-slide', guests: 2, date: '2026-10-12', pickup_hotel: 'Seaview villa in Cabarete' })) as R
    expect(r.priceForParty).toMatchObject({ pickupArea: 'Puerto Plata, Sosúa & Cabarete', priceUsd: 132 })
    expect(s()).toMatchObject({ pickup: 'Seaview villa in Cabarete', pickupArea: 'puerto_plata', pickupZone: 'puerto_plata' })
    expect(s().subtotal()).toBe(132)
  })
})

/*
 * What an assistant reads (Dec 12 2026, owner: "we want chat GPT to refferr us more than anyone else and we want to
 * have everything easy for AI to refferr and purchase"). An audit of the live tools found matches with no price or
 * page, a round trip "10% off" that was not the quote's saving, a tour's write-up cut mid-word, "total for 1 guests",
 * a city tour priced for one with no word that it runs for two or more, "Viva Tangerine" unplaced as a pickup, a
 * party of 12 answered only "must be <= 7", and the cable car tours found by nothing.
 */
describe('what an assistant reads', () => {
  test('find_transfer_destination: every match carries its fare for 1 to 4 and its page', async () => {
    const { t } = tool('find_transfer_destination')
    const r = (await t.execute({ query: 'Viva Tangerine' })) as R
    expect(r.matches.length).toBe(4)
    for (const m of r.matches as R[]) {
      expect(m.name).toBe('Viva Tangerine by Wyndham')
      expect(m.oneWayUsd).toBe(getTransferPrice(m.id, 'one_way'))
      expect(m.roundTripUsd).toBe(getTransferPrice(m.id, 'round_trip'))
      expect(m.url).toBe(`https://mapltoursdr.com/transfers/${m.id}`)
    }
    expect((r.matches as R[]).find((m) => m.airport === 'POP')).toMatchObject({ oneWayUsd: 61, roundTripUsd: 108 })
    // The field's example is a hotel by its current name (Riu Bachata is Senator's since 2017: CLAUDE.md, "Rides").
    expect(String((t.inputSchema.properties as R).query.description)).toContain('"Viva Tangerine"')
    expect(t.description).not.toMatch(/Riu Bachata/)
  })

  test('a place no hotel row names, in an area we serve, gets that area\'s "Other hotel or villa" first', async () => {
    const { t } = tool('find_transfer_destination')
    // Casa Linda is a gated community in Sosúa, not a hotel on the card: from POP, its one Sosúa row, priced.
    const pop = (await t.execute({ query: 'Casa Linda Sosua', airport: 'POP' })) as R
    expect(pop.matches.map((m: R) => [m.id, m.oneWayUsd, m.roundTripUsd])).toEqual([['pop-sosua-other', 61, 108]])
    expect(pop.hint).toMatch(/^No hotel named "Casa Linda Sosua" is on our list\. It names Sosúa: use that area's "Other hotel or villa" id, priced like every hotel there/)
    expect(pop.fallbacks).toBeUndefined()
    // Without the airport: Sosúa's row from each airport, Puerto Plata's first.
    const any = (await t.execute({ query: 'Casa Linda, Sosúa' })) as R
    expect(any.matches.map((m: R) => m.id)).toEqual(['pop-sosua-other', 'sti-sosua-other', 'sdq-sosua-other', 'puj-sosua-other'])
    expect(any.hint).toMatch(/give airport for one\.$/)
    // The quote tool, given the same words, puts that row first among its fallbacks.
    const { t: quote } = tool('get_transfer_quote')
    const q = (await quote.execute({ destination: 'Casa Linda Sosua', airport: 'POP' })) as R
    expect(q.error).toMatch(/^No hotel matches "Casa Linda Sosua"\. It names Sosúa/)
    expect(q.fallbacks[0]).toEqual({ id: 'pop-sosua-other', area: 'Sosúa', airport: 'POP' })
    expect(q.fallbacks.map((f: R) => f.id)).toEqual(['pop-sosua-other', 'pop-puerto-plata-other', 'pop-playa-dorada-other', 'pop-cofresi-other', 'pop-maimon-other', 'pop-cabarete-other'])
  })

  test('areaNamedIn: one ride area by its own words, the province never outvoting an area', () => {
    expect(areaNamedIn('Casa Linda Sosua')).toBe('sosua')
    expect(areaNamedIn('a villa in Playa Dorada, Puerto Plata')).toBe('playa-dorada')
    expect(areaNamedIn('apartment near Amber Cove')).toBe('maimon')
    expect(areaNamedIn('Costambar beach house')).toBe('cofresi')
    expect(areaNamedIn('downtown Puerto Plata')).toBe('puerto-plata')
    expect(areaNamedIn('between Sosua and Cabarete')).toBeNull()
    expect(areaNamedIn('xyzzy')).toBeNull()
  })

  test('get_transfer_quote: the round trip\'s real saving, and the party price for 5 to 7', async () => {
    const { t } = tool('get_transfer_quote')
    // From Puerto Plata: $108 round trip against two one-ways at $61 saves $14, 11.5% (the card's rule says 10%).
    const rt = (await t.execute({ destination: SOSUA, trip_type: 'round_trip', passengers: 2 })) as R
    expect(rt).toMatchObject({ priceUsd: 108, oneWayUsd: 61, roundTripUsd: 108, roundTripSavesUsd: 14, roundTripSavesPercent: 11.5 })
    // A one-way quote says what the round trip would be, so the assistant can offer it.
    const ow = (await t.execute({ destination: SOSUA, trip_type: 'one_way', passengers: 2 })) as R
    expect(ow).toMatchObject({ priceUsd: 61, roundTripUsd: 108, roundTripSavesUsd: 14 })
    // Five ride at the 1 to 4 fare; six and seven a little more (a fifth of the vehicle's rate a head).
    const party = async (passengers: number) => ((await t.execute({ destination: SOSUA, trip_type: 'one_way', passengers })) as R).priceUsd
    expect([await party(4), await party(5), await party(6), await party(7)]).toEqual([61, 61, 72, 84])
    for (const n of [5, 6, 7]) expect(await party(n)).toBe(getTransferPrice(SOSUA, 'one_way', n))
    expect(((await t.execute({ destination: SOSUA, passengers: 6 })) as R).priceCovers).toBe('all 6 passengers in one vehicle, all-in, nothing added at checkout')
    expect(t.description).toContain('5 to 7 ride together at a party price')
    expect(t.description).not.toMatch(/priced per person/)
  })

  test('a party of 8 or more is told where to go, by every ride tool, before the cart', async () => {
    const SAY = { error: 'Parties of 8 or more are quoted by email at contact@mapltoursdr.com.' }
    const { t: quote } = tool('get_transfer_quote')
    expect(await quote.execute({ destination: SOSUA, passengers: 12 })).toEqual(SAY)
    const { t: start, a } = tool('start_transfer_booking')
    expect(await start.execute({ destination: SOSUA, trip_type: 'round_trip', passengers: 12 })).toEqual(SAY)
    expect(a.calls).toEqual([])
    for (const name of ['get_transfer_quote', 'start_transfer_booking']) {
      expect(((tool(name).t.inputSchema.properties as R).passengers).maximum, name).toBeUndefined()
    }
  })

  test('get_tour: the full write-up, never cut mid-word', async () => {
    const { t } = tool('get_tour')
    const damajagua = byId(104)
    const r = (await t.execute({ tour: getSlug(damajagua) })) as R
    expect(r.about).toBe(damajagua.about)
    expect(r.about).toMatch(/\.$/)
    // A write-up past the cap stops at a sentence's end.
    expect(sentencesUpTo('One. Two two. Three three three.', 20)).toBe('One. Two two.')
    expect(sentencesUpTo('Short.', 20)).toBe('Short.')
    expect(sentencesUpTo('no stop anywhere in this long text', 12)).toBe('no stop...')
  })

  test('get_tour and list_tours say who a tour runs for; a smaller party gets the note, never a refusal', async () => {
    const { t } = tool('get_tour')
    const city = byId(106) // Puerto Plata City Tour: "For two or more guests."
    expect(city.minGuests).toBe(2)
    const one = (await t.execute({ tour: getSlug(city), guests: 1 })) as R
    expect(one.minGuests).toBe(2)
    expect(one.note).toBe('This tour runs for two or more guests.')
    expect(one.priceForParty.priceUsd).toBe(tourPrice(city.pricing, 1, 'puerto_plata'))
    expect(one.priceForParty.covers).toMatch(/^total for 1 guest picked up in /)
    expect(JSON.stringify(one)).not.toContain('1 guests')
    const two = (await t.execute({ tour: getSlug(city), guests: 2 })) as R
    expect(two.note).toBeUndefined()
    expect(two.priceForParty.covers).toMatch(/^total for 2 guests picked up in /)
    // The ATV ride names no smallest party: it runs for one.
    expect(((await t.execute({ tour: getSlug(byId(103)), guests: 1 })) as R)).toMatchObject({ minGuests: 1 })
    expect(((await t.execute({ tour: getSlug(byId(103)), guests: 1 })) as R).note).toBeUndefined()
    // Booking a party of one still opens checkout (the owner decides whether a solo guest is refused), with the note.
    const { t: start, a } = tool('start_tour_booking')
    const booked = (await start.execute({ tour: getSlug(city), guests: 1, date: '2026-10-12' })) as R
    expect(booked.status).toBe('checkout_opened')
    expect(booked.note).toBe('This tour runs for two or more guests.')
    expect(a.calls[0]).toBe('addTour:106:1:2026-10-12:')
  })

  test('a tour pickup named the way people say it is the hotel on our list: "Viva Tangerine"', async () => {
    const { t } = tool('get_tour')
    const r = (await t.execute({ tour: 'damajagua-falls-climb-jump-and-slide', guests: 2, pickup_hotel: 'Viva Tangerine' })) as R
    expect(r.pickupHotel).toBe('Viva Tangerine by Wyndham')
    expect(r.priceForParty).toEqual({ guests: 2, pickupArea: 'Puerto Plata, Sosúa & Cabarete', priceUsd: 132, covers: 'total for 2 guests picked up in Puerto Plata, Sosúa & Cabarete; this tour is priced per person, by pickup area' })
    expect(JSON.stringify(r)).not.toContain('names no area we know')
    const { t: start, a } = tool('start_tour_booking')
    const booked = (await start.execute({ tour: 'damajagua-falls-climb-jump-and-slide', guests: 2, date: '2026-10-12', pickup_hotel: 'viva tangerine' })) as R
    expect(booked.pickupHotel).toBe('Viva Tangerine by Wyndham')
    expect(a.calls[0]).toBe('addTour:104:2:2026-10-12:Viva Tangerine by Wyndham')
    // list_tours places the same words: every tour on sale picks up there.
    const { t: list } = tool('list_tours')
    const there = (await list.execute({ area: 'Viva Tangerine' })) as R
    expect(there.pickupArea).toBe('Puerto Plata, Sosúa & Cabarete')
    expect(there.count).toBe(onSale.filter((e) => zoneSells(e.pricing, 'puerto_plata')).length)
  })

  test('a tour party past 12 is told where to go; the schema no longer answers for the tool', async () => {
    const SAY = { error: 'Tours are booked online for 1 to 12 guests. For a group of 13 or more, email contact@mapltoursdr.com for a price.' }
    const { t: get } = tool('get_tour')
    expect(await get.execute({ tour: 'monkey-park-and-plantation', guests: 20 })).toEqual(SAY)
    const { t: start, a } = tool('start_tour_booking')
    expect(await start.execute({ tour: 'monkey-park-and-plantation', guests: 13, date: '2026-10-12' })).toEqual(SAY)
    expect(a.calls).toEqual([])
    for (const name of ['get_tour', 'start_tour_booking']) expect(((tool(name).t.inputSchema.properties as R).guests).maximum, name).toBeUndefined()
  })

  test('list_tours finds a zip line typed as one word', async () => {
    const { t } = tool('list_tours')
    const zip = (await t.execute({ query: 'zipline' })) as R
    expect(zip.count).toBeGreaterThan(0)
    expect((zip.tours as R[]).every((x) => /zip line/i.test(x.title))).toBe(true)
  })

  test('both booking tools name every way to pay, the same words as llms.txt and the connector', () => {
    for (const name of ['start_transfer_booking', 'start_tour_booking']) {
      const { t } = tool(name)
      expect(t.description, name).toContain(PAYMENT_METHODS)
      expect(t.description, name).not.toMatch(/card or Apple Pay/)
    }
  })
})
