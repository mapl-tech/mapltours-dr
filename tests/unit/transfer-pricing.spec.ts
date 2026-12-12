import { describe, test, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import {
  areaFromPrice,
  cheapestFare,
  getTransferPrice,
  getDestination,
  driverCost,
  buildQuote,
  zoneFromPrice,
  DESTINATIONS,
  ZONES,
  type TransferZone,
} from '../../lib/airport-transfers'
import { AIRPORTS } from '../../lib/airports'
import type cardFile from '../../lib/ride-card.json'

/**
 * The /transfers hero advertises "From $X to <area>" for three areas
 * (components/transfers/TransfersView HERO_AREAS: Sosúa, Playa Dorada and
 * Cabarete from Puerto Plata airport), and the page description and the home
 * page say "from $X" for the whole card (cheapestFare). If a figure is ever
 * higher than the cheapest fare we actually sell to that place, the site is
 * advertising a price it will not honour. These tests hold that line.
 */

// All from Puerto Plata airport, cheapest first, and the strip says so (Dec 5 2026: "$49 to Bayahibe" was La Romana
// airport's fare, with no airport named).
const HERO: Array<{ zone: TransferZone; label: string }> = [
  { zone: 'POP:sosua', label: 'Sosúa' },
  { zone: 'POP:playa-dorada', label: 'Playa Dorada' },
  { zone: 'POP:cabarete', label: 'Cabarete' },
]

describe('advertised "from" prices', () => {
  test('the hero strip advertises exactly these areas', () => {
    const src = readFileSync(new URL('../../components/transfers/TransfersView.tsx', import.meta.url), 'utf8')
    const block = /const HERO_AREAS[^=]*=\s*\[([\s\S]*?)\n\]/.exec(src)?.[1] ?? ''
    const listed = Array.from(block.matchAll(/\{\s*zone:\s*'([^']+)',\s*label:\s*'([^']+)'\s*\}/g), (m) => ({ zone: m[1], label: m[2] }))
    expect(listed).toEqual(HERO)
    // One airport for the whole strip, named on the page, and the order is the fares' own.
    expect(new Set(HERO.map((h) => ZONES[h.zone].airport))).toEqual(new Set(['POP']))
    // The strip names the airport it reads (HERO_AIRPORT), as guests call it.
    expect(/const HERO_AIRPORT: AirportCode = '([A-Z]{3})'/.exec(src)?.[1]).toBe('POP')
    expect(src).toContain('from {AIRPORTS[HERO_AIRPORT].short}, flat per vehicle, one-way')
    expect(AIRPORTS.POP.short).toBe('Puerto Plata airport')
    const fares = HERO.map((h) => zoneFromPrice(h.zone, 'one_way'))
    expect(fares).toEqual([...fares].sort((a, b) => a - b))
  })

  for (const { zone, label } of HERO) {
    test(`${label}: the label names the area it prices`, () => {
      expect(ZONES[zone].label).toContain(label)
    })

    test(`${label}: no destination is cheaper than the advertised figure`, () => {
      const advertised = zoneFromPrice(zone, 'one_way')
      const matching = DESTINATIONS.filter((d) => d.zone === zone)
      expect(matching.length).toBeGreaterThan(0)
      for (const d of matching) {
        const price = getTransferPrice(d.id, 'one_way')
        expect(price).not.toBeNull()
        expect(advertised).toBeLessThanOrEqual(price as number)
      }
    })

    test(`${label}: the advertised figure is one we actually sell`, () => {
      const advertised = zoneFromPrice(zone, 'one_way')
      const sold = DESTINATIONS.filter((d) => d.zone === zone).map((d) => getTransferPrice(d.id, 'one_way'))
      expect(sold).toContain(advertised)
    })
  }

  test('the strip shows the current rate card', () => {
    // Documents today's numbers. If the rate table moves, this fails loudly
    // rather than the hero quietly advertising something stale. Worked out by
    // hand from the sample card (lib/ride-card.json, until our ride partner's
    // rates arrive), (rate x 1.15 + 0.30) / 0.963, rounded up. Lasanc's public
    // fare from Puerto Plata airport is one for every area, US$50 the vehicle:
    //   Sosúa from POP:         (57.50 + 0.30) / 0.963 = 60.02, so $61
    //   Playa Dorada from POP:  $61, as Sosúa
    //   Cabarete from POP:      $61, as Sosúa
    expect(zoneFromPrice('POP:sosua', 'one_way')).toBe(61)
    expect(zoneFromPrice('POP:playa-dorada', 'one_way')).toBe(61)
    expect(zoneFromPrice('POP:cabarete', 'one_way')).toBe(61)
  })

  test('the whole card\'s "from" (the page description, the home page) is a fare we sell, and none is cheaper', () => {
    // US$50 a way (every area from POP): (57.50 + 0.30) / 0.963 = 60.02, so $61;
    // round trip 50 x 1.8 = 90: (103.50 + 0.30) / 0.963 = 107.79, so $108.
    expect(cheapestFare('one_way')).toBe(61)
    expect(cheapestFare('round_trip')).toBe(108)
    for (const trip of ['one_way', 'round_trip'] as const) {
      const sold = DESTINATIONS.map((d) => getTransferPrice(d.id, trip) as number)
      expect(sold).toContain(cheapestFare(trip))
      for (const p of sold) expect(p).toBeGreaterThanOrEqual(cheapestFare(trip))
    }
  })

  test('round-trip is dearer than one-way for every area', () => {
    for (const { zone } of HERO) {
      expect(zoneFromPrice(zone, 'round_trip')).toBeGreaterThan(zoneFromPrice(zone, 'one_way'))
    }
  })

  test('a named place (areaFromPrice, for blog sentences): an unknown one returns 0 rather than a misleading price', () => {
    expect(areaFromPrice('Atlantis', 'one_way')).toBe(0)
  })

  test('a named place: matching is case-insensitive, and the figure is the cheapest row named for it', () => {
    expect(areaFromPrice('cabarete', 'one_way')).toBe(areaFromPrice('Cabarete', 'one_way'))
    // Presidential Suites Cabarete from Puerto Plata airport, cheaper than the same hotel from Santiago, Santo Domingo or Punta Cana.
    expect(areaFromPrice('Cabarete', 'one_way')).toBe(getTransferPrice('pop-presidential-suites-cabarete', 'one_way'))
    expect(areaFromPrice('Cabarete', 'one_way')).toBeLessThan(getTransferPrice('sti-presidential-suites-cabarete', 'one_way')!)
    expect(areaFromPrice('Cabarete', 'one_way')).toBe(61)
  })
})

/**
 * A Maimón resort is sold from four airports (Puerto Plata, Santiago, Santo
 * Domingo and Punta Cana), one row each, and every row prices exactly like its
 * area's "Other hotel or villa" row from the same airport: the transfers FAQ
 * promises a villa is "priced like the hotels around it". A cheaper hotel row
 * would silently undercut the advertised "from" figure, and a dearer one would
 * make the villa row's promise untrue.
 */
describe('Maimón & Amber Cove, from each airport that sells it', () => {
  const HOTELS = [
    'senator-puerto-plata-spa-resort',
    'playabachata-resort',
    'playabachata-resort',
    'senator-puerto-plata-spa-resort',
  ]
  const CODES = ['pop', 'sti', 'sdq', 'puj'] as const

  test('every Maimón resort exists from Puerto Plata, Santiago, Santo Domingo and Punta Cana, in that airport\'s Maimón zone, Puerto Plata', () => {
    for (const h of HOTELS) {
      for (const a of CODES) {
        const dest = getDestination(`${a}-${h}`)
        expect(dest, `${a}-${h} is missing from DESTINATIONS`).toBeTruthy()
        expect(dest!.zone).toBe(`${a.toUpperCase()}:maimon`)
        expect(dest!.parish).toBe('Puerto Plata')
      }
      // Not sold from La Romana or Samaná: neither airport is one of ours since Dec 10 2026.
      expect(getDestination(`lrm-${h}`)).toBeUndefined()
      expect(getDestination(`azs-${h}`)).toBeUndefined()
    }
  })

  test('they price exactly like the area\'s "Other hotel or villa" row from the same airport', () => {
    for (const a of CODES) {
      const reference = getTransferPrice(`${a}-maimon-other`, 'one_way')
      const referenceRt = getTransferPrice(`${a}-maimon-other`, 'round_trip')
      expect(reference).not.toBeNull()
      for (const h of HOTELS) {
        expect(getTransferPrice(`${a}-${h}`, 'one_way'), `${a}-${h}`).toBe(reference)
        expect(getTransferPrice(`${a}-${h}`, 'round_trip'), `${a}-${h}`).toBe(referenceRt)
      }
    }
  })

  test('Senator Puerto Plata Spa Resort quotes the current rate card', () => {
    // Worked out by hand, (rate x 1.15 + 0.30) / 0.963 rounded up, round trip 1.8 x the rate:
    //   from Puerto Plata, US$50:   (57.50 + 0.30) / 0.963 = 60.02, $61; 90 -> (103.50 + 0.30) / 0.963 = 107.79, $108
    //   from Santiago, US$110:      (126.50 + 0.30) / 0.963 = 131.67, $132; 198 -> (227.70 + 0.30) / 0.963 = 236.76, $237
    //   from Santo Domingo, US$220: (253.00 + 0.30) / 0.963 = 263.03, $264; 396 -> (455.40 + 0.30) / 0.963 = 473.21, $474
    //   from Punta Cana, US$460:    (529.00 + 0.30) / 0.963 = 549.64, $550; 828 -> (952.20 + 0.30) / 0.963 = 989.10, $990
    expect(getTransferPrice('pop-senator-puerto-plata-spa-resort', 'one_way')).toBe(61)
    expect(getTransferPrice('pop-senator-puerto-plata-spa-resort', 'round_trip')).toBe(108)
    expect(getTransferPrice('sti-senator-puerto-plata-spa-resort', 'one_way')).toBe(132)
    expect(getTransferPrice('sti-senator-puerto-plata-spa-resort', 'round_trip')).toBe(237)
    expect(getTransferPrice('sdq-senator-puerto-plata-spa-resort', 'one_way')).toBe(264)
    expect(getTransferPrice('sdq-senator-puerto-plata-spa-resort', 'round_trip')).toBe(474)
    expect(getTransferPrice('puj-senator-puerto-plata-spa-resort', 'one_way')).toBe(550)
    expect(getTransferPrice('puj-senator-puerto-plata-spa-resort', 'round_trip')).toBe(990)
  })

  test('a round trip still beats two one-ways', () => {
    for (const h of HOTELS) {
      for (const a of CODES) {
        const ow = getTransferPrice(`${a}-${h}`, 'one_way') as number
        const rt = getTransferPrice(`${a}-${h}`, 'round_trip') as number
        expect(rt, `${a}-${h}`).toBeLessThan(ow * 2)
      }
    }
  })

  test('every destination id in the catalog is unique', () => {
    // A duplicated id would make getDestination return the first match and
    // silently price the wrong property.
    const ids = DESTINATIONS.map((d) => d.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})

/**
 * The transfers picker offers "I don't see my hotel". That option carries a
 * sentinel value which must never reach a pricing path — the UI holds it in a
 * separate boolean, and these tests pin the layer beneath, so the guarantee
 * survives even if someone later wires the sentinel into destinationId.
 */
describe('unlisted-hotel sentinel cannot produce a price', () => {
  const SENTINEL = '__not-listed__'

  test('it is not a real destination', () => {
    expect(getDestination(SENTINEL)).toBeUndefined()
    expect(DESTINATIONS.some((d) => d.id === SENTINEL)).toBe(false)
  })

  test('it yields no price, one-way or round-trip', () => {
    expect(getTransferPrice(SENTINEL, 'one_way')).toBeNull()
    expect(getTransferPrice(SENTINEL, 'round_trip')).toBeNull()
  })

  test('it yields no quote, so nothing can be added to the cart', () => {
    expect(buildQuote(SENTINEL, 'round_trip', 2)).toBeNull()
    expect(buildQuote(SENTINEL, 'one_way', 1)).toBeNull()
  })

  test('the empty string behaves the same way', () => {
    expect(getTransferPrice('', 'one_way')).toBeNull()
    expect(buildQuote('', 'one_way', 1)).toBeNull()
  })
})

describe('no transfer sells below fully loaded cost', () => {
  // Fully loaded: the driver's rate and the card fee on a US-dollar charge
  // (3.7% + US$0.30). Paying the ride partner is taken as free, as it is on
  // MAPL Tours Jamaica (Wise, balance to balance); if our ride partner is
  // ever paid by a route that costs money, the price has to carry that cost.
  const CARD_RATE = 0.037
  const CARD_FIXED = 0.30

  test('every destination, both directions, nets a positive margin', () => {
    for (const d of DESTINATIONS) {
      for (const tripType of ['one_way', 'round_trip'] as const) {
        const price = getTransferPrice(d.id, tripType)
        const cost = driverCost(d.id, tripType)
        expect(price).not.toBeNull()
        expect(cost).not.toBeNull()
        const card = price! * CARD_RATE + CARD_FIXED
        const net = price! - cost! - card
        expect(net, `${d.id} ${tripType} nets ${net.toFixed(2)}`).toBeGreaterThan(0)
      }
    }
  })

  test('a round trip still beats two one-ways for the guest', () => {
    for (const d of DESTINATIONS) {
      const single = getTransferPrice(d.id, 'one_way')!
      const round = getTransferPrice(d.id, 'round_trip')!
      expect(round, d.id).toBeLessThan(single * 2)
    }
  })
})

/**
 * Parties of 5+ switch the whole party to the per-person rate, floored at the
 * vehicle rate (MAPL Tours Jamaica's reading, kept on our ride partner's card:
 * a fifth of the party rate a head, at least US$7), and the customer price
 * MUST still carry MAPL's margin and fees on top: these tests pin the
 * driver-rate switch AND that the marked-up price moves with it.
 */
describe('parties of five or more', () => {
  test('whole party switches to the per-person rate', () => {
    // Senator Puerto Plata Spa Resort from POP (US$50 the vehicle, US$10 a head): 5 x 10 = 50, 6 x 10 = 60, 7 x 10 = 70.
    expect(driverCost('pop-senator-puerto-plata-spa-resort', 'one_way', 5)).toBe(50)
    expect(driverCost('pop-senator-puerto-plata-spa-resort', 'one_way', 6)).toBe(60)
    expect(driverCost('pop-senator-puerto-plata-spa-resort', 'one_way', 7)).toBe(70)
    // Casa Marina Beach & Reef from PUJ (US$460 the vehicle, US$92 a head): 5 x 92 = 460, 7 x 92 = 644.
    expect(driverCost('puj-casa-marina-beach-and-reef', 'one_way', 5)).toBe(460)
    expect(driverCost('puj-casa-marina-beach-and-reef', 'one_way', 7)).toBe(644)
    // Every zone's head rate is the card's rule, a fifth of the vehicle and at least US$7. The US$7 floor binds in no
    // zone of our ride partner's card (Dec 10 2026), whose cheapest vehicle is US$50 (a fifth of it is US$10).
    for (const z of Object.keys(ZONES)) expect(ZONES[z].extraPerPerson, z).toBe(Math.max(7, Math.round(ZONES[z].baseRate / 5)))
    expect(Object.values(ZONES).filter((z) => z.extraPerPerson === 7)).toEqual([])
  })

  test('no Dominican zone has a per-head rate under a fifth of its vehicle rate yet, so the floor below binds only on real rates', () => {
    for (const z of Object.keys(ZONES)) expect(ZONES[z].extraPerPerson * 5, z).toBeGreaterThanOrEqual(ZONES[z].baseRate)
  })

  test('floored at the vehicle rate: more people never pay less (a made-up zone at US$40 the vehicle and US$5 a head)', async () => {
    vi.resetModules()
    vi.doMock('../../lib/ride-card.json', async (importOriginal) => {
      const real = (await importOriginal()) as { default: typeof cardFile }
      const zone = { ...real.default.zones[0], code: 'POP:test-floor', airport: 'POP', area: 'test-floor', label: 'Test floor', home: false, baseRate: 40, extraPerPerson: 5 }
      const dest = { id: 'pop-test-floor-hotel', hotelId: 'test-floor-hotel', name: 'Test Floor Hotel', parish: 'Puerto Plata', zone: 'POP:test-floor' }
      return { default: { ...real.default, zones: [...real.default.zones, zone], destinations: [...real.default.destinations, dest] } }
    })
    try {
      const m = await import('../../lib/airport-transfers')
      // 5 x 5 = 25 would undercut the van.
      expect(m.driverCost('pop-test-floor-hotel', 'one_way', 5)).toBe(40)
      expect(m.driverCost('pop-test-floor-hotel', 'one_way', 7)).toBe(40)
      expect(m.getTransferPrice('pop-test-floor-hotel', 'one_way', 7)).toBe(m.getTransferPrice('pop-test-floor-hotel', 'one_way', 4))
      expect(m.getTransferPrice('pop-test-floor-hotel', 'round_trip', 7)).toBe(m.getTransferPrice('pop-test-floor-hotel', 'round_trip', 4))
    } finally {
      vi.doUnmock('../../lib/ride-card.json')
      vi.resetModules()
    }
  })

  test('on the real card too, more people never pay less', () => {
    for (const d of DESTINATIONS) {
      for (const trip of ['one_way', 'round_trip'] as const) {
        for (let n = 5; n <= 7; n++) {
          expect(getTransferPrice(d.id, trip, n)!, `${d.id} ${trip} ${n}`).toBeGreaterThanOrEqual(getTransferPrice(d.id, trip, n - 1)!)
        }
      }
    }
  })

  test('markup and fees apply on top of the 5+ driver rate', () => {
    const cost = driverCost('pop-senator-puerto-plata-spa-resort', 'one_way', 6) as number
    const price = getTransferPrice('pop-senator-puerto-plata-spa-resort', 'one_way', 6) as number
    // Customer price must exceed driver cost plus the margin: the card
    // gross-up sits on top of that floor.
    expect(price).toBeGreaterThan(cost * 1.1)
    // And it must be the same derivation the 1-4 fare uses: strictly more
    // expensive than the 4-person fare for the same route.
    expect(price).toBeGreaterThan(getTransferPrice('pop-senator-puerto-plata-spa-resort', 'one_way', 4) as number)
  })

  test('round-trip pricing scales with the party too', () => {
    const oneWay = getTransferPrice('pop-senator-puerto-plata-spa-resort', 'one_way', 6) as number
    const roundTrip = getTransferPrice('pop-senator-puerto-plata-spa-resort', 'round_trip', 6) as number
    expect(roundTrip).toBeGreaterThan(oneWay)
    expect(roundTrip).toBeGreaterThan(getTransferPrice('pop-senator-puerto-plata-spa-resort', 'round_trip', 4) as number)
  })

  test('1-4 passengers keep the exact legacy fare', () => {
    for (const pax of [1, 2, 3, 4]) {
      expect(getTransferPrice('pop-senator-puerto-plata-spa-resort', 'one_way', pax)).toBe(
        getTransferPrice('pop-senator-puerto-plata-spa-resort', 'one_way'),
      )
    }
  })

  test('buildQuote clamps to the vehicle and prices the clamped party', () => {
    const q = buildQuote('pop-senator-puerto-plata-spa-resort', 'one_way', 9)
    expect(q?.passengers).toBe(7)
    expect(q?.priceUsd).toBe(getTransferPrice('pop-senator-puerto-plata-spa-resort', 'one_way', 7))
  })
})
