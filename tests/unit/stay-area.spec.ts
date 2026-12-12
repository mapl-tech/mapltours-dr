import { describe, test, expect, beforeEach, beforeAll, afterAll, vi } from 'vitest'
import { useCartStore } from '../../lib/cart'
import { useTripNotice } from '../../lib/trip-notice'
import { addTourToTrip, addPackageToTrip } from '../../lib/add-to-trip'
import { experiences, singleExperiences, packageExperiences, isZonePriced, zonesSold, tourPrice, ZONE_TOWN, type Experience } from '../../lib/experiences'
import { TOUR_ZONES, type TourZone } from '../../lib/tour-zones'
import { zoneOfDestination, zoneOfPickup } from '../../lib/tour-zone-of'
import { DESTINATIONS } from '../../lib/airport-transfers'
import { AIRPORT_CODES, airportLabel } from '../../lib/airports'
import { areaPickups, isAreaPickup } from '../../lib/area-pickups'
import {
  shownPrice, orderForArea, needsAreaFirst, minutesFromArea, shownCheckoutZone,
  notSoldFromLine, askPriceHref, useAreaAsk, onlyZone, elsewhereHref,
} from '../../lib/stay-area'

/**
 * Where the guest is staying (lib/stay-area), as MAPL Tours Jamaica built it
 * on Nov 30 2026. Every tour here is booked from one region, so the site asks
 * once, at the first add of a tour whose price depends on where the guest is
 * staying, and every page then shows that region's own price, or says the
 * tour is not booked online from there; checkout still prices from the pickup.
 *
 * Since Dec 10 2026 there is one region, Puerto Plata, Sosúa & Cabarete, and
 * every tour is no drive from its town. The code still handles a tour sold
 * from several regions, an area a tour is not sold from, and tours at
 * different drives, so those run on four made-up regions beside the real one
 * and on made-up drives (both mocked in below, the regions switched on only
 * where a describe block says so); the rest runs on the real catalogue.
 */

/**
 * Four made-up pickup regions, switched on beside the real one by
 * withMadeUpRegions(): the regions this site sold tours from until Dec 10
 * 2026, the real region last, with the towns guests read them by
 * (lib/experiences ZONE_TOWN, which lib/stay-area calls AREA_TOWN).
 * Switched off, lib/tour-zones is exactly as it ships.
 */
const regions = vi.hoisted(() => ({
  on: false,
  towns: { punta_cana: 'Punta Cana', la_romana: 'La Romana', juan_dolio: 'Juan Dolio', samana: 'Samaná' } as Record<string, string>,
}))
vi.mock('@/lib/tour-zones', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/tour-zones')>()
  const zones = (): string[] => (regions.on ? [...Object.keys(regions.towns), ...real.TOUR_ZONES] : [...real.TOUR_ZONES])
  return {
    ...real,
    get TOUR_ZONES() { return zones() },
    isTourZone: (v: unknown) => typeof v === 'string' && zones().includes(v),
  }
})
function withMadeUpRegions() {
  const towns = ZONE_TOWN as Record<string, string>
  beforeAll(() => {
    regions.on = true
    Object.assign(towns, regions.towns)
  })
  afterAll(() => {
    regions.on = false
    for (const z of Object.keys(regions.towns)) delete towns[z]
  })
}

/**
 * Made-up drives, for the nearest-first order: each made-up tour below stands
 * at a made-up site this many minutes from the Puerto Plata town. Every other
 * point is measured by the real table.
 */
const drives = vi.hoisted(() => ({ fromPuertoPlata: { 961: 40, 962: 15, 963: 25, 965: 200, 966: 90 } as Record<number, number> }))
vi.mock('@/lib/drive-times', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/drive-times')>()
  const madeUp = (point: string | null) => (point?.startsWith('made-up:') ? Number(point.slice(8)) : null)
  return {
    ...real,
    tourPoint: (t: { id: number; destination: string }) => (t.id in drives.fromPuertoPlata ? `made-up:${t.id}` : real.tourPoint(t)),
    minutesBetween: (a: string | null, b: string | null) => {
      const id = madeUp(a) ?? madeUp(b)
      if (id === null) return real.minutesBetween(a, b)
      return (madeUp(a) === null ? a : b) === 'place:Puerto Plata' ? drives.fromPuertoPlata[id] : null
    },
  }
})

/** Rates and regions written on the made-up regions: lib/tour-zones' types know only the real one. */
const rates = (r: Record<string, number>) => r as Experience['pricing']['zoneRates']
const region = (z: string) => z as TourZone

const s = () => useCartStore.getState()
const byId = (id: number) => experiences.find((e) => e.id === id)!
/** Monkey Park & Plantation: $65 a person, booked from Puerto Plata, Sosúa & Cabarete only. */
const monkeyPark = byId(108)
/** Puerto Plata City Tour: the same region. (The cable car tour until Dec 12 2026, when the cable car's closure paused it.) */
const cityTour = byId(106)
/**
 * Test tours, for shapes no tour has (the last describe pins that): one price
 * everywhere, a rate from two regions, and a ready-made day. Each is a real
 * tour with another card, so the cart treats it as it would a real one.
 */
const testTour = (base: Experience, id: number, pricing: Experience['pricing'], extra: Partial<Experience> = {}): Experience =>
  ({ ...base, id, title: `Test tour ${id}`, pricing, price: tourPrice(pricing, 1), ...extra })
const flat = testTour(byId(103), 901, { mode: 'per_person', baseRate: 90, tierMax: 12, extraPerPerson: 90 })
/**
 * $95 a person from Puerto Plata, $85 from a made-up Samaná. Built while the
 * made-up regions are on, so its catalogue figure is the cheaper region's.
 */
const twoRegions = () => testTour(monkeyPark, 902, { mode: 'per_person', baseRate: 85, tierMax: 12, extraPerPerson: 85, zoneRates: rates({ puerto_plata: 95, samana: 85 }) })
const zonedDay = testTour(byId(104), 903, byId(104).pricing, { kind: 'package', includes: [103, 108] })
const fits = { allowed: true }

beforeEach(() => {
  s().clearCart()
  // clearCart keeps the area on purpose, so each test starts with none.
  useCartStore.setState({ stayArea: null })
  useTripNotice.getState().clear()
  useAreaAsk.getState().close()
})

describe('the price a page shows', () => {
  test('before the guest has said: a tour sold from one region shows its one price, with no From', () => {
    // Every tour picks up in one region, so its price IS the price (Dec 5 2026: the reel read "From $114",
    // as if the price moved; the line under it now says where it picks up, components/StayLine).
    for (const e of experiences) {
      expect(zonesSold(e.pricing), e.title).toHaveLength(1)
      expect(shownPrice(e, null)).toEqual({ amount: tourPrice(e.pricing, 1, zonesSold(e.pricing)[0]), exact: true, notSold: false })
      expect(shownPrice(e, null).amount).toBe(e.price)
    }
  })

  test("once they have: the area's own price, the one checkout charges for that party, with no From", () => {
    // $65 a person: ($65 x 1.15 + $0.30) / 0.963 = 77.93, so $78.
    expect(shownPrice(monkeyPark, 'puerto_plata')).toEqual({ amount: 78, exact: true, notSold: false })
    // $180 a person on the city tour with a double ATV: 207.30 / 0.963 = 215.26, so $216.
    expect(shownPrice(byId(110), 'puerto_plata')).toEqual({ amount: 216, exact: true, notSold: false })
    for (const e of experiences.filter((x) => isZonePriced(x.pricing))) {
      for (const z of zonesSold(e.pricing)) {
        expect(shownPrice(e, z).amount).toBe(tourPrice(e.pricing, 1, z))
      }
    }
  })

  test('a tour with one price everywhere never changes', () => {
    for (const z of TOUR_ZONES) expect(shownPrice(flat, z)).toEqual({ amount: flat.price, exact: false, notSold: false })
  })
})

describe('the price a page shows, for a tour sold from several regions (with the made-up regions)', () => {
  withMadeUpRegions()

  test('before the guest has said: the catalogue figure, as a "from"', () => {
    const two = twoRegions()
    expect(zonesSold(two.pricing)).toEqual(['samana', 'puerto_plata'])
    expect(shownPrice(two, null)).toEqual({ amount: two.price, exact: false, notSold: false })
  })

  test("once they have: each region's own price", () => {
    // $95 from Puerto Plata ($95 x 1.15 + $0.30 = 109.55, / 0.963 = 113.76, $114), $85 from Samaná (98.05 / 0.963 = 101.82, $102).
    expect(shownPrice(twoRegions(), 'puerto_plata')).toEqual({ amount: 114, exact: true, notSold: false })
    expect(shownPrice(twoRegions(), region('samana'))).toEqual({ amount: 102, exact: true, notSold: false })
  })

  test("the cheapest area's price is the From figure every page printed", () => {
    for (const e of [...experiences.filter((x) => isZonePriced(x.pricing)), twoRegions()]) {
      const cheapest = Math.min(...zonesSold(e.pricing).map((z) => shownPrice(e, z).amount))
      expect(cheapest).toBe(e.price)
    }
    expect(twoRegions().price).toBe(102)
  })

  test('a tour not booked online from the area says so', () => {
    expect(shownPrice(monkeyPark, region('samana')).notSold).toBe(true)
    expect(shownPrice(monkeyPark, 'puerto_plata')).toMatchObject({ exact: true, notSold: false })
    expect(notSoldFromLine(monkeyPark.title, region('samana'))).toBe("Monkey Park & Plantation isn't booked online from Samaná. Write to contact@mapltoursdr.com and we will send you a price.")
    expect(askPriceHref(monkeyPark.title, region('samana'))).toBe(`mailto:contact@mapltoursdr.com?subject=${encodeURIComponent('Price for Monkey Park & Plantation from Samaná')}`)
  })
})

describe('one area sells every tour (the real catalogue since Dec 10 2026): nothing to ask', () => {
  // Owner, Dec 12 2026, a screenshot of the sheet with its one row: "I can't change my location".
  test('there is one area, and it is Puerto Plata, Sosúa & Cabarete', () => {
    expect(onlyZone()).toBe('puerto_plata')
  })

  test('the first add of a tour priced by area adds it at once and records the area, as the one row did', () => {
    expect(addTourToTrip(monkeyPark, fits, { placement: 'reel', checkout: false })).toBe('added')
    expect(useAreaAsk.getState().ask).toBeNull()
    expect(s().stayArea).toBe('puerto_plata')
    expect(s().items.map((i) => i.id)).toEqual([monkeyPark.id])
    expect(useTripNotice.getState().notice?.text).toMatch(/^Added for /)
  })

  test('the same for a ready-made day', () => {
    expect(addPackageToTrip(zonedDay, { placement: 'page', checkout: true })).toBe('added')
    expect(useAreaAsk.getState().ask).toBeNull()
    expect(s().items.map((i) => i.id)).toEqual([zonedDay.id])
  })

  test('a pickup typed at checkout that no area places is kept (the setter would have dropped it)', () => {
    useCartStore.setState({ pickup: 'Villa Serena, in the hills above Cabarete', pickupZone: null })
    addTourToTrip(monkeyPark, fits, { placement: 'page', checkout: true })
    expect(s().pickup).toBe('Villa Serena, in the hills above Cabarete')
    expect(s().stayArea).toBe('puerto_plata')
  })

  test('a guest staying elsewhere writes for a price, the tour and the area in the subject', () => {
    expect(elsewhereHref(monkeyPark.title, 'puerto_plata')).toBe(`mailto:contact@mapltoursdr.com?subject=${encodeURIComponent('Price for Monkey Park & Plantation from outside Puerto Plata, Sosúa & Cabarete')}`)
  })
})

describe('asking where the guest is staying (with the made-up regions: several areas, so a real question)', () => {
  withMadeUpRegions()

  test('there is no one area to assume', () => {
    expect(onlyZone()).toBeNull()
  })

  test('only for a tour priced by area, and only while the area is unknown', () => {
    expect(needsAreaFirst(monkeyPark, null)).toBe(true)
    expect(needsAreaFirst(monkeyPark, 'puerto_plata')).toBe(false)
    expect(needsAreaFirst(flat, null)).toBe(false)
  })

  test('the first add of a tour priced by area opens the question and adds nothing yet', () => {
    expect(addTourToTrip(monkeyPark, fits, { placement: 'reel', checkout: false })).toBe('asking')
    expect(s().items).toEqual([])
    expect(useAreaAsk.getState().ask?.exp.id).toBe(monkeyPark.id)
    expect(useAreaAsk.getState().ask?.from).toBe('add')
  })

  test('choosing an area finishes the add, and the caller hears how it went', () => {
    const later: string[] = []
    addTourToTrip(monkeyPark, fits, { placement: 'reel', checkout: false, onLater: (r) => later.push(r) })
    const ask = useAreaAsk.getState().ask!
    s().setStayArea('puerto_plata')
    useAreaAsk.getState().close()
    ask.then!('puerto_plata')
    expect(later).toEqual(['added'])
    expect(s().items.map((i) => i.id)).toEqual([monkeyPark.id])
    expect(useTripNotice.getState().notice?.text).toMatch(/^Added for /)
  })

  test('choosing an area finishes the add for a caller that asks for no report (the tour and reel cards)', () => {
    // ExpCard and MobileShort pass no onLater. The add must not depend on it.
    expect(addTourToTrip(monkeyPark, fits, { placement: 'page', checkout: true })).toBe('asking')
    const ask = useAreaAsk.getState().ask!
    s().setStayArea('puerto_plata')
    useAreaAsk.getState().close()
    ask.then!('puerto_plata')
    expect(s().items.map((i) => i.id)).toEqual([monkeyPark.id])
    expect(useTripNotice.getState().notice?.text).toMatch(/^Added for /)
  })

  test('the same for a ready-made day with no report asked for', () => {
    expect(addPackageToTrip(zonedDay, { placement: 'page', checkout: true })).toBe('asking')
    const ask = useAreaAsk.getState().ask!
    s().setStayArea('puerto_plata')
    useAreaAsk.getState().close()
    ask.then!('puerto_plata')
    expect(s().items.map((i) => i.id)).toEqual([zonedDay.id])
  })

  test('closing the question adds nothing', () => {
    addTourToTrip(monkeyPark, fits, { placement: 'reel', checkout: false })
    useAreaAsk.getState().close()
    expect(s().items).toEqual([])
  })

  test('once the area is known it is never asked again', () => {
    s().setStayArea('puerto_plata')
    expect(addTourToTrip(cityTour, fits, { placement: 'page', checkout: true })).toBe('added')
    expect(useAreaAsk.getState().ask).toBeNull()
  })

  test('a tour with one price everywhere is added at once, area or not', () => {
    expect(addTourToTrip(flat, fits, { placement: 'page', checkout: true })).toBe('added')
    expect(useAreaAsk.getState().ask).toBeNull()
  })

  test('the same for a ready-made day priced by area', () => {
    expect(isZonePriced(zonedDay.pricing)).toBe(true)
    expect(addPackageToTrip(zonedDay, { placement: 'page', checkout: true })).toBe('asking')
    expect(s().items).toEqual([])
  })
})

describe('asking where the guest is staying, in an area a tour is not sold from (with the made-up regions)', () => {
  withMadeUpRegions()

  test('a tour not booked online from the area is not added, and the notice says where to write', () => {
    s().setStayArea(region('samana'))
    expect(addTourToTrip(monkeyPark, fits, { placement: 'reel', checkout: false })).toBe('blocked')
    expect(s().items).toEqual([])
    expect(useTripNotice.getState().notice?.text).toBe(notSoldFromLine(monkeyPark.title, region('samana')))
  })
})

describe('the cart keeps the answer', () => {
  test('a booking does not move the guest: clearCart keeps the area', () => {
    s().setStayArea('puerto_plata')
    s().clearCart()
    expect(s().stayArea).toBe('puerto_plata')
  })

  // A stored area is read back only if the site knows it: tests/unit/cart-stored-shapes.spec.ts.
})

describe('the cart keeps the answer, across regions (with the made-up regions)', () => {
  withMadeUpRegions()

  test('choosing an area clears a checkout pickup from another area, and keeps one in the same area', () => {
    useCartStore.setState({ pickup: 'Casa Marina Beach & Reef', pickupZone: 'puerto_plata', dropoff: 'Casa Marina Beach & Reef' })
    s().setStayArea('puerto_plata')
    expect(s().pickup).toBe('Casa Marina Beach & Reef')
    s().setStayArea(region('samana'))
    expect(s()).toMatchObject({ stayArea: 'samana', pickup: '', pickupArea: '', pickupZone: null, dropoff: '' })
  })

  test("the drawer's total is priced from the area until a pickup is chosen", () => {
    s().setStayArea('puerto_plata')
    s().addItem(twoRegions())
    expect(s().subtotal()).toBe(114)
    useCartStore.setState({ pickupZone: region('samana') })
    expect(s().subtotal()).toBe(102)
  })
})

describe('checkout', () => {
  test('with a pickup chosen it shows exactly the zone the server prices from', () => {
    for (const z of [...TOUR_ZONES, null]) {
      for (const stay of [...TOUR_ZONES, null]) {
        expect(shownCheckoutZone(z, 'Some hotel', stay)).toBe(z)
      }
    }
  })

  test('before a pickup it shows where the guest said they are staying', () => {
    expect(shownCheckoutZone(null, '', 'puerto_plata')).toBe('puerto_plata')
    expect(shownCheckoutZone(null, '', null)).toBeNull()
  })

  test("every hotel an area's list offers is priced from that area by the server's own resolver", () => {
    for (const z of TOUR_ZONES) {
      const list = areaPickups(z)
      expect(list.length).toBeGreaterThan(0)
      for (const name of list) expect(zoneOfPickup(name)).toBe(z)
      expect(new Set(list).size).toBe(list.length)
      expect([...list].sort((a, b) => a.localeCompare(b, 'en'))).toEqual(list)
      expect(list.some((n) => /^other hotel or villa/i.test(n))).toBe(false)
    }
  })

  test("every hotel on the ride card is on its region's list, with Puerto Plata's airport and piers; no other airport is", () => {
    for (const d of DESTINATIONS) {
      const z = zoneOfDestination(d)
      if (!z || !d.hotelId) continue
      expect(areaPickups(z), d.id).toContain(d.name)
      expect(isAreaPickup(d.name), d.id).toBe(true)
    }
    // Resorts guests name most (lib/airport-transfers POPULAR_HOTEL_IDS), one in each of the region's areas.
    for (const name of ['Senator Puerto Plata Spa Resort', 'Lifestyle Holidays Vacation Resort', 'Iberostar Waves Costa Dorada', 'Casa Marina Beach & Reef', 'Viva Tangerine by Wyndham']) {
      expect(areaPickups('puerto_plata'), name).toContain(name)
    }
    // Our tour partner picks up at the hotel, at Puerto Plata's airport and at both cruise piers; it meets no tour
    // guest at the other three airports.
    for (const name of [airportLabel('POP'), 'Amber Cove Cruise Port', 'Taino Bay Cruise Port']) expect(isAreaPickup(name), name).toBe(true)
    for (const c of AIRPORT_CODES.filter((c) => c !== 'POP')) expect(isAreaPickup(airportLabel(c)), c).toBe(false)
  })

  test('one hotel sold from several airports is listed once', () => {
    // Casa Marina Beach & Reef has a ride from all four airports.
    expect(DESTINATIONS.filter((d) => d.name === 'Casa Marina Beach & Reef')).toHaveLength(4)
    expect(areaPickups('puerto_plata').filter((n) => /casa marina beach/i.test(n))).toHaveLength(1)
  })
})

describe('/explore, nearest first', () => {
  test('no area: the list as it is', () => {
    expect(orderForArea(singleExperiences, null)).toEqual(singleExperiences)
  })

  test('tours booked online from the area come first, nearest first; the rest after', () => {
    for (const z of TOUR_ZONES) {
      const ordered = orderForArea(singleExperiences, z)
      expect(new Set(ordered)).toEqual(new Set(singleExperiences))
      const sold = ordered.filter((e) => !shownPrice(e, z).notSold)
      expect(ordered.slice(0, sold.length)).toEqual(sold)
      const minutes = sold.map((e) => minutesFromArea(z, e) ?? Infinity)
      expect(minutes).toEqual([...minutes].sort((a, b) => a - b))
    }
  })

  test('from Puerto Plata every tour is booked online and no drive from the town, so the list keeps its own order', () => {
    expect(orderForArea(singleExperiences, 'puerto_plata')).toEqual(singleExperiences)
    for (const e of singleExperiences) expect(minutesFromArea('puerto_plata', e), e.title).toBe(0)
  })

  test('every region knows its drive to every tour, so "nearest" is measured', () => {
    for (const z of TOUR_ZONES) for (const e of singleExperiences) expect(minutesFromArea(z, e), `${z} to ${e.title}`).not.toBeNull()
  })
})

describe('/explore, nearest first, on made-up tours and drives (with the made-up regions)', () => {
  withMadeUpRegions()

  test('booked online from the area first, nearest first and unmeasured after; the rest after, nearest first', () => {
    const made = (id: number, zoneRates: Record<string, number>) =>
      testTour(monkeyPark, id, { mode: 'per_person', baseRate: 50, tierMax: 12, extraPerPerson: 50, zoneRates: rates(zoneRates) }, { destination: `Made-up place ${id}` })
    const list = [
      made(964, { puerto_plata: 50 }), // booked from Puerto Plata, no drive known
      made(961, { puerto_plata: 50 }), // booked from Puerto Plata, 40 min
      made(965, { samana: 50 }), // booked from the made-up Samaná only, 200 min
      made(962, { puerto_plata: 50, samana: 50 }), // booked from both, 15 min
      made(966, { samana: 50 }), // booked from the made-up Samaná only, 90 min
      made(963, { puerto_plata: 50 }), // booked from Puerto Plata, 25 min
    ]
    expect(minutesFromArea('puerto_plata', list[0])).toBeNull()
    expect(minutesFromArea('puerto_plata', list[1])).toBe(40)
    expect(orderForArea(list, 'puerto_plata').map((e) => e.id)).toEqual([962, 963, 961, 964, 966, 965])
    // From the made-up Samaná, which has no town in the drive table: the three tours booked from it first, then the
    // rest, each in the list's own order.
    expect(orderForArea(list, region('samana')).map((e) => e.id)).toEqual([965, 962, 966, 964, 961, 963])
  })
})

describe('the catalogue, as the tests above assume', () => {
  test('every tour is booked from the one region, and there is no ready-made day yet', () => {
    for (const e of experiences) expect(zonesSold(e.pricing), e.title).toEqual(['puerto_plata'])
    expect(packageExperiences).toEqual([])
  })
})
