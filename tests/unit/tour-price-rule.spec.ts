import { describe, test, expect } from 'vitest'
import { experiences, tourOperatorCost, tourPrice, zonesSold, isZonePriced, TOUR_MARGIN, type Experience } from '@/lib/experiences'
import type { TourZone } from '@/lib/tour-zones'

/**
 * The tour price rule: the one MAPL Tours Jamaica has sold at since Nov 24
 * 2026 (owner: "reduce both to 15%"), which this site was built on. Every
 * tour, paused ones included, from every region it is sold in, for every
 * party of 1 to 12 (the most checkout takes):
 *
 *  - MAPL keeps 15% of the operator's rate after card fees (3.7% + US$0.30 on
 *    a US-dollar charge) and after paying the operator its rate in full (the
 *    price carries no allowance for what paying the operator costs): never
 *    less, and never a whole dollar more (the price is rounded up to the
 *    dollar, nothing else);
 *  - the operator's rate is untouched (the price rule never reads it back);
 *  - a per-person tour never charges n guests more than n times the price
 *    for one, so "per person" on the page is never contradicted at checkout.
 *
 * The rates are our tour partner's public prices standing in for its net
 * rates (lib/partner-status.json); the rule is the same when they arrive.
 */

// What MAPL keeps of a price: the card fee comes off and the operator is paid its rate in full.
const kept = (price: number, cost: number) => price * (1 - 0.037) - 0.3 - cost

type Priced = Experience & { pricing: NonNullable<Experience['pricing']> }
const tours = experiences.filter((e): e is Priced => !!e.pricing)
const cases = tours.flatMap((e) => {
  const zones: (TourZone | null)[] = isZonePriced(e.pricing) ? zonesSold(e.pricing) : [null]
  return zones.flatMap((zone) => Array.from({ length: 12 }, (_, i) => ({ e, zone, n: i + 1 })))
})

describe('tour prices: 15% of the operator’s rate after card fees', () => {
  test('the margin is the one the owner chose', () => {
    expect(TOUR_MARGIN).toBe(0.15)
  })

  test('every tour, area and party: MAPL keeps 15% of the operator rate, and at most a dollar of rounding over it', () => {
    expect(tours.length).toBeGreaterThanOrEqual(13)
    // 13 tours, each sold from its one region, for parties of 1 to 12.
    expect(cases.length).toBeGreaterThanOrEqual(13 * 12)
    for (const { e, zone, n } of cases) {
      const cost = tourOperatorCost(e.pricing, n, zone)
      const price = tourPrice(e.pricing, n, zone)
      const where = `${e.id} ${e.title} ${zone ?? 'any area'} x${n}`
      expect(kept(price, cost), where).toBeGreaterThanOrEqual(cost * 0.15 - 1e-9)
      // A dollar less would keep under 15%: the price is the lowest whole dollar that keeps it.
      expect(kept(price - 1, cost), where).toBeLessThan(cost * 0.15)
    }
  })

  test('a per-person tour never charges a party more than the price for one, times the party', () => {
    for (const { e, zone, n } of cases) {
      if (e.pricing.mode !== 'per_person') continue
      expect(tourPrice(e.pricing, n, zone), `${e.id} x${n}`).toBeLessThanOrEqual(n * tourPrice(e.pricing, 1, zone))
    }
  })

  test('worked by hand: (rate x guests x 1.15 + $0.30) / 0.963, rounded up to the dollar', () => {
    const byId = (id: number) => tours.find((t) => t.id === id)!.pricing
    // Puerto Plata City Tour with Lunch, $95 a person, for 2: $190 x 1.15 = $218.50, + $0.30 = $218.80, / 0.963 = $227.21: $228.
    expect(tourPrice(byId(101), 2, 'puerto_plata')).toBe(228)
    // Cable Car to Mount Isabel de Torres, $50, for 2: $100 x 1.15 = $115.00, + $0.30 = $115.30, / 0.963 = $119.73: $120.
    expect(tourPrice(byId(109), 2, 'puerto_plata')).toBe(120)
    // Damajagua Falls: Climb, Jump & Slide, $55, for 2: $110 x 1.15 = $126.50, + $0.30 = $126.80, / 0.963 = $131.67: $132.
    expect(tourPrice(byId(104), 2, 'puerto_plata')).toBe(132)
    // Puerto Plata City Tour + Double ATV, $180, for 4: $720 x 1.15 = $828.00, + $0.30 = $828.30, / 0.963 = $860.12: $861.
    expect(tourPrice(byId(110), 4, 'puerto_plata')).toBe(861)
    // For the party, the same rule on the party's rate: Countryside Buggy Ride for Two, $150 for up to two and $75 for
    // each guest past two, for 3: $225 x 1.15 = $258.75, + $0.30 = $259.05, / 0.963 = $269.00: $270.
    expect(tourPrice(byId(105), 3, 'puerto_plata')).toBe(270)
  })
})
