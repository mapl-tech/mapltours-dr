import { describe, test, expect, vi, beforeAll, afterAll } from 'vitest'
import { experiences, tourPrice, type TourPricing } from '@/lib/experiences'
import { cardOf, type RateCard } from '@/lib/tour-rates'
import { describeParties, guestPriceAt, partiesMoved, placesCompared } from '@/lib/tour-rate-impact'
import { TOUR_ZONES, type TourZone } from '@/lib/tour-zones'

/**
 * The review step on /admin/tour-rates: what a rate change does to guests.
 * It must never show "no change" for a change that moves big groups only,
 * and never quote a "from" price for a place the tour is not sold from.
 *
 * Since Dec 10 2026 every tour is sold from one region, per person or for the
 * party of two; the shapes the desk still edits across several regions are
 * held to synthetic cards on four made-up regions beside the real one
 * (mocked in below, switched on only where a describe block says so).
 */

/**
 * Four made-up pickup regions, switched on beside the real one by
 * withMadeUpRegions(): the regions this site sold tours from until Dec 10
 * 2026, in the order guests read them then, the real region last. Switched
 * off, lib/tour-zones is exactly as it ships.
 */
const regions = vi.hoisted(() => ({ on: false, madeUp: ['punta_cana', 'la_romana', 'juan_dolio', 'samana'] }))
vi.mock('@/lib/tour-zones', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/tour-zones')>()
  const zones = (): string[] => (regions.on ? [...regions.madeUp, ...real.TOUR_ZONES] : [...real.TOUR_ZONES])
  return {
    ...real,
    get TOUR_ZONES() { return zones() },
    isTourZone: (v: unknown) => typeof v === 'string' && zones().includes(v),
  }
})
function withMadeUpRegions() {
  beforeAll(() => { regions.on = true })
  afterAll(() => { regions.on = false })
}
/** Rates and regions written on the made-up regions: lib/tour-zones' types know only the real one. */
const rates = (r: Record<string, number>) => r as TourPricing['zoneRates']
const region = (z: string) => z as TourZone
const ratesOf = (c: RateCard) => c.pricing.zoneRates as Record<string, number>

/** A real tour's card, to change freely. */
const real = (id: number): RateCard => structuredClone(cardOf(experiences.find((e) => e.id === id)!))
/** ATV Trail Ride in Puerto Plata: $90 a person, from Puerto Plata, Sosúa & Cabarete only. */
const ATV = 103
/** Countryside Buggy Ride for Two: $150 for the party of up to two, $75 for each guest past two, from the same region. */
const BUGGY = 105
/** For the group by pickup region, from every region (the four made up and the real one): $400 to $190 for 1 to 4, and $50 for each guest past four. */
const AREA: RateCard = {
  pricing: { mode: 'group', baseRate: 190, tierMax: 4, extraPerPerson: 50, zoneRates: rates({ punta_cana: 400, la_romana: 300, juan_dolio: 280, samana: 230, puerto_plata: 190 }) },
  minGuests: 1,
}
/** One price for the group from everywhere: $360 for 1 to 4, then $100 a person for the whole group. */
const ONE_PRICE: RateCard = { pricing: { mode: 'group', baseRate: 360, tierMax: 4, extraPerPerson: 100 }, minGuests: 1 }
const area = (): RateCard => structuredClone(AREA)
const onePrice = (): RateCard => structuredClone(ONE_PRICE)
const ALL = Array.from({ length: 12 }, (_, i) => i + 1)

describe('guestPriceAt (with the made-up regions)', () => {
  withMadeUpRegions()

  test('a tour priced by area: the zone’s price where it is sold, nothing anywhere else', () => {
    const d = area()
    expect(guestPriceAt(d, 2, region('punta_cana'))).toBe(478) // ($400 x 1.15 + $0.30) / 0.963 = 477.98, rounded up
    expect(guestPriceAt(d, 2, 'puerto_plata')).toBe(228) // ($190 x 1.15 + $0.30) / 0.963 = 227.21, rounded up
    expect(guestPriceAt(d, 2, null)).toBeNull() // checkout refuses it without a sold zone: never the "from"
    delete ratesOf(d).la_romana
    expect(guestPriceAt(d, 2, region('la_romana'))).toBeNull()
    // A tour's own card: its one region's price, nothing from the four made-up regions beside it.
    const m = real(ATV)
    expect(guestPriceAt(m, 2, 'puerto_plata')).toBe(216) // 2 x $90 = $180: ($180 x 1.15 + $0.30) / 0.963 = 215.26, rounded up
    for (const z of regions.madeUp) expect(guestPriceAt(m, 2, region(z)), z).toBeNull()
    expect(guestPriceAt(m, 2, null)).toBeNull()
  })

  test('a tour with one price: the same anywhere, and the price checkout charges', () => {
    const r = onePrice()
    expect(guestPriceAt(r, 3, null)).toBe(tourPrice(r.pricing, 3))
    expect(guestPriceAt(r, 3, region('punta_cana'))).toBe(tourPrice(r.pricing, 3))
  })
})

describe('placesCompared (with the made-up regions)', () => {
  withMadeUpRegions()

  test('every area either card sells from, in the regions’ order; "anywhere else" only when one card is priced by area', () => {
    expect(placesCompared(area(), area())).toEqual([...TOUR_ZONES])
    expect([...TOUR_ZONES]).toEqual([...regions.madeUp, 'puerto_plata'])
    expect(placesCompared(onePrice(), onePrice())).toEqual([null])
    expect(placesCompared(onePrice(), area())).toEqual([...TOUR_ZONES, null])
    const southOnly = area()
    southOnly.pricing.zoneRates = rates({ punta_cana: 400 })
    const northOnly = area()
    northOnly.pricing.zoneRates = { puerto_plata: 190 }
    expect(placesCompared(southOnly, northOnly)).toEqual(['punta_cana', 'puerto_plata'])
    // A tour's own card: its one region.
    expect(placesCompared(real(ATV), real(ATV))).toEqual(['puerto_plata'])
  })
})

describe('partiesMoved: every group size whose guest price moves (with the made-up regions)', () => {
  withMadeUpRegions()

  test('an area’s flat rate moves every group size', () => {
    const after = area()
    ratesOf(after).punta_cana = 420
    expect(partiesMoved(area(), after)).toEqual(ALL)
    // The buggy's rate for its region covers one or two, and every bigger party pays it too.
    const buggy = real(BUGGY)
    ratesOf(buggy).puerto_plata = 160
    expect(partiesMoved(real(BUGGY), buggy)).toEqual(ALL)
  })

  test('a rate every guest pays moves every group size: any change to a per-person tour’s rate', () => {
    const after = real(ATV)
    ratesOf(after).puerto_plata = 94
    expect(partiesMoved(real(ATV), after)).toEqual(ALL)
  })

  test('the extra-person rate moves only groups past the first rate', () => {
    const after = area()
    after.pricing.extraPerPerson = 60
    expect(partiesMoved(area(), after)).toEqual([5, 6, 7, 8, 9, 10, 11, 12])
    const r = onePrice()
    r.pricing.extraPerPerson = 45
    expect(partiesMoved(onePrice(), r)).toEqual([5, 6, 7, 8, 9, 10, 11, 12])
    // The buggy's rate covers two: its extra guest moves three and up.
    const buggy = real(BUGGY)
    buggy.pricing.extraPerPerson = 80
    expect(partiesMoved(real(BUGGY), buggy)).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
  })

  test('the group rate moves only the groups it covers', () => {
    const r = onePrice()
    r.pricing.baseRate = 210
    expect(partiesMoved(onePrice(), r)).toEqual([1, 2, 3, 4])
  })

  test('an add-on moves everyone; the smallest party moves no price', () => {
    const addon = area()
    addon.pricing.perPersonAddon = 30
    expect(partiesMoved(area(), addon)).toEqual(ALL)
    const min = area()
    min.minGuests = 2
    expect(partiesMoved(area(), min)).toEqual([])
    const realMin = real(ATV)
    realMin.minGuests = 2
    expect(partiesMoved(real(ATV), realMin)).toEqual([])
  })

  test('stopping an area moves every group size there', () => {
    const after = area()
    delete ratesOf(after).punta_cana
    expect(partiesMoved(area(), after)).toEqual(ALL)
  })
})

describe('the tours as they are sold: one region', () => {
  test('a tour’s card is compared at its one region, and is sold nowhere else', () => {
    expect([...TOUR_ZONES]).toEqual(['puerto_plata'])
    for (const id of [ATV, BUGGY]) {
      expect(placesCompared(real(id), real(id)), String(id)).toEqual(['puerto_plata'])
      expect(guestPriceAt(real(id), 2, null), String(id)).toBeNull()
    }
    // The buggy, $150 for up to two: ($150 x 1.15 + $0.30) / 0.963 = 179.44, rounded up.
    expect(guestPriceAt(real(BUGGY), 2, 'puerto_plata')).toBe(180)
    const raised = real(ATV)
    ratesOf(raised).puerto_plata = 94
    expect(partiesMoved(real(ATV), raised)).toEqual(ALL)
  })
})

describe('describeParties', () => {
  test.each([
    [[], 'no group size'],
    [ALL, 'every group size'],
    [[1], '1 person'],
    [[3], '3 people'],
    [[5, 6, 7, 8, 9, 10, 11, 12], 'groups of 5 to 12'],
    [[2, 5], 'groups of 2 and 5'],
    [[1, 2, 3, 9, 10], 'groups of 1 to 3 and 9 to 10'],
    [[1, 3, 5, 6, 7], 'groups of 1, 3 and 5 to 7'],
  ])('%j reads "%s"', (ns, words) => {
    expect(describeParties(ns as number[])).toBe(words)
  })
})
