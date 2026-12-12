import { describe, test, expect, vi } from 'vitest'
import { experiences, zonesSold, type CatalogEntry, type Experience } from '../../lib/experiences'
import { parseDurationHours, DAILY_HOUR_LIMIT, STOP_HOURS, stopHoursFor, useCartStore } from '../../lib/cart'
import { isFullDay } from '../../lib/day-hours'
import { computeDayScore } from '../../lib/day-score'
import { ZONES } from '../../lib/airport-transfers'
import { AIRPORTS, AIRPORT_CODES } from '../../lib/airports'
import { TOUR_ZONES, TOUR_ZONE_LABEL, TOUR_ZONE_OF_AREA, type TourZone } from '../../lib/tour-zones'
import { GET } from '../../app/llms.txt/route'
import { buildWebMcpTools, type WebMcpActions } from '../../lib/webmcp-tools'

/**
 * Tour times. A tour's `duration` here is the whole outing, hotel pickup to
 * drop-off, as our tour partner states it rounded up to the hour ("4 or 5
 * hours" is "5 hrs"), or "Full day" past eight hours; `fromHotel` says where
 * it picks up.
 * (MAPL Tours Jamaica's durations are the time AT the activity, with a
 * separate "Allow ... from your hotel" line; neither convention applies
 * here.) The duration feeds the 8-hour daily cap in the cart and at checkout,
 * so what each one counts is pinned here: a change to a label must not move a
 * tour's weight in the day by accident.
 */
const COUNTS: Record<number, number> = {
  // Puerto Plata, Sosúa & Cabarete, the one region since Dec 10 2026
  101: 4, 102: 5, 103: 2, 104: 4, 105: 3, 106: 4, 107: 5, 108: 2, 109: 3, 110: 4, 111: 4, 112: 5, 113: 5,
}

const byId = (id: number) => experiences.find((e) => e.id === id)!

/**
 * A made-up ready-made day, built as MAPL Tours Jamaica's packages are: two
 * single tours sold as one "Full day". The catalogue has none.
 */
const pkg = (id: number, title: string, includes: number[]): Experience => ({
  ...byId(includes[0]), id, title, includes, kind: 'package', duration: 'Full day',
})
/**
 * Made-up tours that fill a day: "Full day", and 8 hrs. No tour runs that
 * long since Dec 10 2026 (the longest is 5 hrs, hotel to hotel).
 */
const FULL_DAY: Experience = { ...byId(104), id: 951, title: 'A Full Day Out (test)', duration: 'Full day' }
const EIGHT_HOURS: Experience = { ...byId(104), id: 952, title: 'An Eight-Hour Day (test)', duration: '8 hrs' }

describe('tour times', () => {
  test('every tour counts what it should toward the daily cap, and none is a package', () => {
    expect(experiences.map((e) => e.id).sort((a, b) => a - b)).toEqual(Object.keys(COUNTS).map(Number).sort((a, b) => a - b))
    for (const e of experiences) expect(parseDurationHours(e.duration), `${e.id} ${e.title}: "${e.duration}"`).toBe(COUNTS[e.id])
    expect(experiences.filter((e) => e.kind === 'package')).toEqual([])
  })

  test('a duration is the whole outing: whole hours up to eight, or "Full day"', () => {
    for (const e of experiences) expect(e.duration, e.title).toMatch(/^(1 hr|[2-8] hrs|Full day)$/)
  })

  test('every tour says where it picks up, in its own region', () => {
    // The places of each region as guests read them: the region's own label
    // and the ride card's areas in it.
    const places = Object.fromEntries(
      TOUR_ZONES.map((z) => [z, new Set(TOUR_ZONE_LABEL[z].split(/,|&/).map((w) => w.trim()).filter(Boolean))]),
    ) as Record<TourZone, Set<string>>
    for (const info of Object.values(ZONES)) {
      const zone = TOUR_ZONE_OF_AREA[info.area]
      if (zone) for (const w of info.label.split(/,|&/).map((x) => x.trim()).filter(Boolean)) places[zone].add(w)
    }
    // Our tour partner's pages state a pickup for every tour.
    expect(experiences.filter((e) => !e.fromHotel).map((e) => e.id)).toEqual([])
    for (const e of experiences.filter((x) => x.fromHotel)) {
      const line = e.fromHotel!
      const [zone] = zonesSold(e.pricing)
      expect(line, e.title).toMatch(/^(Pickup|Hotel pickup)\b/)
      expect(Array.from(places[zone]).some((w) => line.includes(w)), `${e.title}: "${line}" names no place in ${TOUR_ZONE_LABEL[zone]}`).toBe(true)
      for (const other of TOUR_ZONES.filter((z) => z !== zone)) {
        for (const w of Array.from(places[other])) expect(line, `${e.title} names ${w}`).not.toContain(w)
      }
      // Nor the town of an airport outside its region (rides start there; tours do not pick up there).
      for (const town of AIRPORT_CODES.map((c) => AIRPORTS[c].city).filter((t) => !places[zone].has(t))) {
        expect(line, `${e.title} names ${town}`).not.toContain(town)
      }
      expect(line, e.title).not.toMatch(/—/)
      // Not MAPL Tours Jamaica's door-to-door line: the duration already runs hotel to hotel.
      expect(line, e.title).not.toMatch(/^Allow /)
    }
  })

  test('a full day leaves no room for another tour that day; two short ones in one region still fit', () => {
    const shortest = Math.min(...experiences.map((e) => parseDurationHours(e.duration)))
    // "Full day", and 8 hrs, fill the day. No tour does today, so the two made-up ones stand in.
    expect(experiences.filter((e) => isFullDay(e.duration))).toEqual([])
    const full = [FULL_DAY, EIGHT_HOURS]
    for (const e of full) {
      expect(isFullDay(e.duration), e.title).toBe(true)
      expect(parseDurationHours(e.duration) + shortest, e.title).toBeGreaterThan(DAILY_HOUR_LIMIT)
    }
    const byTitle = (t: string) => experiences.find((e) => e.title === t)!
    const day = ['Damajagua Falls: Climb, Jump & Slide', 'Puerto Plata City Tour'].map(byTitle)
    expect(day.reduce((n, e) => n + parseDurationHours(e.duration), 0)).toBeLessThanOrEqual(DAILY_HOUR_LIMIT)
  })

  test('a full day keeps its first food stop free; any further stop counts', () => {
    // The made-up "Full day" and 8-hour days are full days; Damajagua Falls is 4 hrs.
    expect(stopHoursFor([FULL_DAY], 1)).toBe(0)
    expect(stopHoursFor([FULL_DAY], 2)).toBe(STOP_HOURS)
    expect(stopHoursFor([EIGHT_HOURS], 1)).toBe(0)
    expect(stopHoursFor([byId(104)], 1)).toBe(STOP_HOURS)
    // In the store: a full day with its lunch stop is a payable 8-hour day.
    // The made-up full day, with lunch in Puerto Plata (a made-up stop: the
    // Dominican day has no food stops yet).
    const stop = { name: 'Lunch spot', town: 'Puerto Plata', parish: 'Puerto Plata', knownFor: '', image: '', mapsQuery: '', afterId: FULL_DAY.id }
    useCartStore.setState({ items: [{ ...FULL_DAY, travelers: 2, date: '2026-10-20' }], stops: [stop] })
    expect(useCartStore.getState().hoursByDate()).toEqual({ '2026-10-20': 8 })
    expect(useCartStore.getState().isDayOverLimit()).toBe(false)
    useCartStore.setState({ stops: [stop, { ...stop, name: 'Second stop' }] })
    expect(useCartStore.getState().isDayOverLimit()).toBe(true)
    useCartStore.getState().clearCart()
  })

  test('a package replaces any other package: no two fit in the one day a checkout books', () => {
    // Two made-up packages that share no tour.
    const first = pkg(901, 'Cable Car + Monkey Park Day (test)', [109, 108])
    const second = pkg(902, 'Falls + City Tour Day (test)', [104, 106])
    const cart = useCartStore.getState()
    cart.clearCart()
    cart.addItem(first)
    expect(useCartStore.getState().conflictsInCart(second).map((i) => i.id)).toEqual([901])
    useCartStore.getState().addItem(second)
    expect(useCartStore.getState().items.map((i) => i.id)).toEqual([902])
    useCartStore.getState().clearCart()
  })

  test('the day builder counts hours of tours, and a one-item full day says so', () => {
    const line = (e: Experience) => ({ ...e, travelers: 2, date: '2026-10-20' })
    // The cable car up Mount Isabel de Torres, 3 hrs.
    expect(computeDayScore([line(byId(109))]).nudge).toBe('Room for 5 hrs more in your day, drives included, or book it as it is')
    expect(computeDayScore([line(pkg(901, 'Cable Car + Monkey Park Day (test)', [109, 108]))]).nudge).toBe('This package fills your day')
    expect(computeDayScore([line(FULL_DAY)]).nudge).toBe('This tour fills your day')
    expect(computeDayScore([line(EIGHT_HOURS)]).nudge).toBe('This tour fills your day')
  })

  test('llms.txt and get_tour say the duration runs hotel to hotel, and where the tour picks up', async () => {
    const body = await GET().text()
    // The buggy ride, 3 hrs. (The cable car tour until Dec 12 2026: paused while the cable car is rebuilt, llms.txt
    // names it only under "Not sold online", and get_tour answers why it is paused.)
    const buggy = byId(105)
    const pickup = 'Pickup at hotels in Puerto Plata, Playa Dorada, Cofresí, Maimón, Sosúa and Cabarete, at Gregorio Luperón airport (POP), and at the Amber Cove and Taino Bay cruise terminals.'
    // Its line: the price for the party it names, then the hours (Dec 12 2026: where it goes is in its title).
    expect(body).toMatch(/\[Countryside Buggy Ride for Two\]\(https:\/\/mapltoursdr\.com\/experience\/countryside-buggy-ride-for-two\): \$\d+ for up to 2 people\. About 3 hrs, hotel to hotel\./)
    // The pickup every tour shares is said once, above the list.
    expect(body.split(pickup).length - 1).toBe(1)
    expect(body).not.toContain('From your hotel and back')
    // A full day reads as one. No tour runs a full day today, so a made-up ready-made day (a package: the blog's
    // shore excursion guide reads every single tour's hours, and refuses "Full day") is added to the catalogue of a
    // fresh copy of the page, which reads the catalogue when it loads.
    vi.resetModules()
    vi.doMock('../../lib/catalogue', async (importOriginal) => {
      const real = await importOriginal<typeof import('../../lib/catalogue')>()
      const base = real.CATALOG.find((e) => e.id === 104)!
      const fullDay: CatalogEntry = { ...base, id: 951, title: 'A Full Day Out (test)', kind: 'package', includes: [104, 106], duration: 'Full day' }
      return { ...real, CATALOG: [...real.CATALOG, fullDay] }
    })
    try {
      const fresh = await (await import('../../app/llms.txt/route')).GET().text()
      expect(fresh).toMatch(/\[A Full Day Out \(test\)\]\([^)]+\): [^\n]*\. A full day, hotel to hotel\./)
      const freshFull = await (await import('../../app/llms-full.txt/route')).GET().text()
      expect(freshFull).toContain('- Where and how long: Damajagua, Puerto Plata. Water. A full day, hotel to hotel.')
    } finally {
      vi.doUnmock('../../lib/catalogue')
      vi.resetModules()
    }
    const actions: WebMcpActions = {
      origin: 'https://mapltoursdr.com', now: () => new Date('2026-10-05T15:00:00Z'),
      addTransferQuote: () => 'x', updateTransferItem: () => {}, addTour: () => ({ added: true, replaced: [], sharedWith: [] }),
      navigate: () => {}, onBookingStarted: () => {},
    }
    const get = buildWebMcpTools(actions).find((t) => t.name === 'get_tour')!
    const r = (await get.execute({ tour: buggy.title })) as Record<string, unknown>
    expect(r.duration).toBe('3 hrs')
    expect(r.fromHotelAndBack).toBe(buggy.fromHotel)
    expect(r.fromHotelAndBack).toBe(pickup)
  })
})
