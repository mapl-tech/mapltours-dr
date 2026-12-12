import { describe, test, expect } from 'vitest'
import {
  DESTINATIONS, buildQuote, driverCost, getTransferPrice,
  CARD_RATE, CARD_FIXED, TRANSFER_MARGIN, MAX_TRANSFER_PASSENGERS, ROUND_TRIP_DISCOUNT,
  type TransferTripType,
} from '@/lib/airport-transfers'

/**
 * The ride price rule, as MAPL Tours Jamaica set it on Nov 24 2026 (owner,
 * asking whether MAPL made 15% on rides and tours: "reduce both to 15%", and
 * in the question dialog "Exactly 15% on every ride"), and as this site keeps
 * it on our ride partner's card. Every hotel and villa row on the rate card
 * (one per airport it is sold from), both trip types, every party the
 * checkout takes (1 to 7):
 *
 *  - MAPL keeps 15% of the driver's rate after card fees (3.7% + US$0.30 on a
 *    US-dollar charge), paying the driver taken as free: never less, and never
 *    a whole dollar more (the price is rounded up to the dollar, nothing else);
 *  - a round trip's driver rate is 1.8 times the one-way rate (10% off two
 *    one-ways), for the party, and the driver's rate is otherwise untouched;
 *  - what the guest is quoted is what the server charges.
 *
 * The rates are samples until our ride partner's net rates arrive
 * (lib/partner-status.json); the rule is real.
 */

// What MAPL keeps of a price: the card fee comes off, the driver is paid in full, and paying him is free.
const kept = (price: number, cost: number) => price * (1 - 0.037) - 0.3 - cost

const TRIPS: TransferTripType[] = ['one_way', 'round_trip']
const cases = DESTINATIONS.flatMap((d) =>
  TRIPS.flatMap((trip) => Array.from({ length: MAX_TRANSFER_PASSENGERS }, (_, i) => ({ d, trip, pax: i + 1 }))),
)

describe('ride prices: 15% after card fees', () => {
  test('the constants: card fees on a US-dollar charge, a 15% margin and 10% off a round trip', () => {
    expect(CARD_RATE).toBe(0.037)
    expect(CARD_FIXED).toBe(0.3)
    expect(TRANSFER_MARGIN).toBe(0.15)
    expect(ROUND_TRIP_DISCOUNT).toBe(0.1)
  })

  test('every hotel, trip and party: MAPL keeps 15% of the driver rate, and at most a dollar of rounding over it', () => {
    // 196 rows on the card (Dec 12 2026), 14 cases each.
    expect(DESTINATIONS.length).toBeGreaterThanOrEqual(196)
    expect(cases.length).toBeGreaterThanOrEqual(2744)
    for (const { d, trip, pax } of cases) {
      const cost = driverCost(d.id, trip, pax)!
      const price = getTransferPrice(d.id, trip, pax)!
      const where = `${d.id} ${trip} x${pax}`
      expect(kept(price, cost), where).toBeGreaterThanOrEqual(cost * 0.15 - 1e-9)
      // A dollar less would keep under 15%: the price is the lowest whole dollar that keeps it.
      expect(kept(price - 1, cost), where).toBeLessThan(cost * 0.15)
      // What the guest is quoted is what the server charges.
      expect(buildQuote(d.id, trip, pax)!.priceUsd, where).toBe(price)
    }
  })

  test('every hotel and party: the round trip\'s driver rate is 1.8 times the one-way rate', () => {
    for (const { d, trip, pax } of cases) {
      if (trip !== 'round_trip') continue
      const oneWay = driverCost(d.id, 'one_way', pax)!
      expect(driverCost(d.id, 'round_trip', pax), `${d.id} x${pax}`).toBe(Math.round(oneWay * 1.8 * 100) / 100)
    }
  })

  test('the fares, worked out by hand from the sample card', () => {
    // Senator Puerto Plata Spa Resort from Puerto Plata airport (POP, Maimón & Amber Cove): US$50
    // a way, US$90 for a round trip (1.8 x 50).
    // (90 x 1.15 + 0.30) / 0.963 = 107.79, rounded up; (50 x 1.15 + 0.30) / 0.963 = 60.02.
    expect(driverCost('pop-senator-puerto-plata-spa-resort', 'round_trip', 4)).toBe(90)
    expect(getTransferPrice('pop-senator-puerto-plata-spa-resort', 'round_trip', 4)).toBe(108)
    expect(getTransferPrice('pop-senator-puerto-plata-spa-resort', 'one_way', 4)).toBe(61)
    // The same resort for 7 (US$10 a head, 70 a way): (70 x 1.15 + 0.30) / 0.963 = 83.90;
    // round trip 126: (126 x 1.15 + 0.30) / 0.963 = 150.78.
    expect(getTransferPrice('pop-senator-puerto-plata-spa-resort', 'one_way', 7)).toBe(84)
    expect(getTransferPrice('pop-senator-puerto-plata-spa-resort', 'round_trip', 7)).toBe(151)
    // VH Gran Ventana Beach Resort from Santiago airport (STI, Playa Dorada): US$110 a way.
    // (110 x 1.15 + 0.30) / 0.963 = 131.67; round trip 198: (198 x 1.15 + 0.30) / 0.963 = 236.76.
    expect(getTransferPrice('sti-vh-gran-ventana-beach-resort', 'one_way', 4)).toBe(132)
    expect(getTransferPrice('sti-vh-gran-ventana-beach-resort', 'round_trip', 4)).toBe(237)
    // The same resort from Santo Domingo airport (SDQ): US$220 a way.
    // (220 x 1.15 + 0.30) / 0.963 = 263.03; round trip 396: (396 x 1.15 + 0.30) / 0.963 = 473.21.
    expect(getTransferPrice('sdq-vh-gran-ventana-beach-resort', 'one_way', 4)).toBe(264)
    expect(getTransferPrice('sdq-vh-gran-ventana-beach-resort', 'round_trip', 4)).toBe(474)
    // The cheapest fare on the card, every area from Puerto Plata airport: Casa Marina Beach & Reef (POP, Sosúa), US$50 a way.
    // (50 x 1.15 + 0.30) / 0.963 = 60.02; round trip 90: (90 x 1.15 + 0.30) / 0.963 = 107.79.
    expect(getTransferPrice('pop-casa-marina-beach-and-reef', 'one_way', 1)).toBe(61)
    expect(getTransferPrice('pop-casa-marina-beach-and-reef', 'round_trip', 1)).toBe(108)
    // The dearest, every area from Punta Cana airport: Cofresí & Costambar's other hotel or villa (PUJ), US$460 a way.
    // (460 x 1.15 + 0.30) / 0.963 = 549.64; round trip 828: (828 x 1.15 + 0.30) / 0.963 = 989.10.
    expect(getTransferPrice('puj-cofresi-other', 'one_way', 1)).toBe(550)
    expect(getTransferPrice('puj-cofresi-other', 'round_trip', 1)).toBe(990)
  })
})
