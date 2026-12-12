import { describe, test, expect, vi, beforeAll, afterAll } from 'vitest'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  experiences, tourPrice, tourOperatorCost, perTravelerPrice, priceUnitLabel, isZonePriced, isPerPersonByArea, zonesSold, zoneSells, zonePrices,
  zonesNotSold, soldFromPhrase, notSoldAreasNote, notSoldOnlineLine, ZONE_TOWN,
  defaultRateCard, RATES_PUBLISHED, type Experience, type TourPricing,
} from '@/lib/experiences'
import { applyRateCards, cardOf, describeRateCard, kindOf, parseRateCard, rateCardChanges, sameCard, RATE_MAX, type RateCard } from '@/lib/tour-rates'
import { TOUR_ZONES, TOUR_ZONE_LABEL, type TourZone } from '@/lib/tour-zones'
import { priceTourCart, PricingError } from '@/lib/checkout-pricing'
import { zonePickupErrors } from '@/lib/checkout-form'
import ZonePriceList from '@/components/ZonePriceList'

/**
 * Tour rate cards (lib/tour-rates.ts): validated once, applied to the catalog
 * when it loads, edited in /admin/tour-rates and published with each deploy.
 * And the pricing they drive, by pickup region (lib/tour-zones).
 *
 * Since Dec 10 2026 every tour is picked up in one region, Puerto Plata,
 * Sosúa & Cabarete, and priced by it in one of two ways: per person (kindOf
 * 'area_person', ten tours) or for the party of up to two, each guest past
 * two adding to it (kindOf 'area', three tours). The parser, the describer,
 * the change list, checkout and the tour page's price list still handle a
 * tour sold from several regions, and the two ways with one price everywhere,
 * so those are held to the synthetic cards below, written on four made-up
 * regions beside the real one (mocked in below, and switched on only in the
 * describe blocks that say so), and the catalogue's own cards to the real
 * tours. "the tours as they are sold" at the end pins what guests are told
 * today, on the real region alone.
 */

/**
 * Four made-up pickup regions, switched on beside the real one by
 * withMadeUpRegions() in the describe blocks that need a tour sold from
 * several regions. They are the regions this site sold tours from until Dec
 * 10 2026, in the order guests read them then, so the real region comes last
 * as it did. Switched off, lib/tour-zones is exactly as it ships.
 */
const regions = vi.hoisted(() => ({
  on: false,
  /** Each made-up region: how guests read it (TOUR_ZONE_LABEL) and the town sentences name it by (lib/experiences ZONE_TOWN). */
  madeUp: {
    punta_cana: { label: 'Punta Cana & Bávaro', town: 'Punta Cana' },
    la_romana: { label: 'La Romana & Bayahibe', town: 'La Romana' },
    juan_dolio: { label: 'Juan Dolio & Boca Chica', town: 'Juan Dolio' },
    samana: { label: 'Samaná & Las Terrenas', town: 'Samaná' },
  } as Record<string, { label: string; town: string }>,
}))
vi.mock('@/lib/tour-zones', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/tour-zones')>()
  const zones = (): string[] => (regions.on ? [...Object.keys(regions.madeUp), ...real.TOUR_ZONES] : [...real.TOUR_ZONES])
  return {
    ...real,
    get TOUR_ZONES() { return zones() },
    // Labels are only ever looked up by region, so the made-up ones can stay while their regions are off.
    TOUR_ZONE_LABEL: { ...Object.fromEntries(Object.entries(regions.madeUp).map(([z, r]) => [z, r.label])), ...real.TOUR_ZONE_LABEL },
    isTourZone: (v: unknown) => typeof v === 'string' && zones().includes(v),
  }
})

/** The made-up regions on for one describe block, and their towns in lib/experiences ZONE_TOWN with them. */
function withMadeUpRegions() {
  const towns = ZONE_TOWN as Record<string, string>
  beforeAll(() => {
    regions.on = true
    for (const [z, r] of Object.entries(regions.madeUp)) towns[z] = r.town
  })
  afterAll(() => {
    regions.on = false
    for (const z of Object.keys(regions.madeUp)) delete towns[z]
  })
}

/** Rates and regions written on the made-up regions: lib/tour-zones' types know only the real one. */
const rates = (r: Record<string, number>) => r as TourPricing['zoneRates']
const region = (z: string) => z as TourZone
/** A card's rates by region, to change freely. */
const ratesOf = (c: RateCard) => c.pricing.zoneRates as Record<string, number>
/** Each region as guests read it (read from lib/tour-zones, never typed). */
const L = TOUR_ZONE_LABEL as Record<string, string>
const MADE_UP = ['punta_cana', 'la_romana', 'juan_dolio', 'samana']

const tour = (id: number) => experiences.find((e) => e.id === id)!
/** ATV Trail Ride in Puerto Plata: $90 a person, any party. */
const ATV = 103
/** Damajagua Falls: Climb, Jump & Slide: $55 a person. */
const DAMAJAGUA = 104
/** Puerto Plata City Tour + Zip Line: $130 a person, for two or more. */
const ZIP_LINE = 107
/** Countryside Buggy Ride for Two: $150 for the party of up to two, and $75 for each guest past two. */
const BUGGY = 105
/** Damajagua Falls + Double ATV: $220 for the party of up to two, $110 for each guest past two, for two or more. */
const FALLS_ATV = 112

/** For the group, one price everywhere: $360 for 1 to 4, then $100 a person for the whole group. */
const GROUP: RateCard = { pricing: { mode: 'group', baseRate: 360, tierMax: 4, extraPerPerson: 100 }, minGuests: 1 }
/** Per person, one price everywhere: $120 a person for 1 to 4, $110 each from 5, for 2 people or more. */
const PER_PERSON: RateCard = { pricing: { mode: 'per_person', baseRate: 120, tierMax: 4, extraPerPerson: 110 }, minGuests: 2 }
/** For the group by pickup region, from every region (the four made up and the real one): a rate for 1 to 4 from each, and $50 for each guest past four. */
const AREA: RateCard = {
  pricing: { mode: 'group', baseRate: 190, tierMax: 4, extraPerPerson: 50, zoneRates: rates({ punta_cana: 400, la_romana: 300, juan_dolio: 280, samana: 230, puerto_plata: 190 }) },
  minGuests: 1,
}
/** The same day with a second site on it: $30 more for every guest. */
const AREA_ADDON: RateCard = { pricing: { ...AREA.pricing, perPersonAddon: 30 }, minGuests: 1 }
/** For the group by pickup region, from three made-up regions only: $200 for 1 to 5 from each, $40 each past five. */
const AREA_SOUTH: RateCard = {
  pricing: { mode: 'group', baseRate: 200, tierMax: 5, extraPerPerson: 40, zoneRates: rates({ punta_cana: 200, la_romana: 200, juan_dolio: 200 }) },
  minGuests: 1,
}
/** Per person by pickup region, from every region: each guest pays the region's rate, whatever the party. */
const PP_AREA: RateCard = {
  pricing: { mode: 'per_person', baseRate: 90, tierMax: 12, extraPerPerson: 90, zoneRates: rates({ punta_cana: 150, la_romana: 100, juan_dolio: 90, samana: 100, puerto_plata: 100 }) },
  minGuests: 1,
}

/** A regex for this exact text (labels are read from lib/tour-zones, never typed). */
const exactly = (s: string) => new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))

/**
 * A catalogue entry this file adds for one check and takes out again, for a
 * shape no tour has. Checkout prices from the catalogue itself.
 */
function withTour(entry: Experience, run: () => void) {
  experiences.push(entry)
  try { run() } finally { experiences.splice(experiences.indexOf(entry), 1) }
}
const testTour = (id: number, card: RateCard): Experience => ({ ...tour(ATV), id, title: `Test tour ${id}`, pricing: card.pricing, price: tourPrice(card.pricing, 1) })

describe('parseRateCard: one canonical shape, or a sentence an admin can act on (with the made-up regions)', () => {
  withMadeUpRegions()

  test('a group card comes back in fixed order, empty extras left out', () => {
    const r = parseRateCard({ pricing: { extraPerPerson: '40', tierMax: 4, mode: 'group', baseRate: '200', perPersonAddon: '' }, minGuests: '' })
    expect(r).toEqual({ ok: true, card: { pricing: { mode: 'group', baseRate: 200, tierMax: 4, extraPerPerson: 40 }, minGuests: 1 } })
    expect(JSON.stringify(r.ok && r.card.pricing)).toBe('{"mode":"group","baseRate":200,"tierMax":4,"extraPerPerson":40}')
  })

  test('a card priced by area: regions in their fixed order, empty ones not sold, the base is the cheapest', () => {
    const r = parseRateCard({ pricing: { mode: 'group', tierMax: '4', extraPerPerson: 50, zoneRates: { samana: '190', punta_cana: 400, la_romana: '' } }, minGuests: 1 })
    expect(r.ok && r.card.pricing).toEqual({ mode: 'group', baseRate: 190, tierMax: 4, extraPerPerson: 50, zoneRates: { punta_cana: 400, samana: 190 } })
    expect(r.ok && Object.keys(r.card.pricing.zoneRates!)).toEqual(['punta_cana', 'samana'])
  })

  test('per person by area: one rate per area for every guest, no tier and no bigger-group rate to give', () => {
    const want = PP_AREA.pricing
    const bare = parseRateCard({ pricing: { mode: 'per_person', zoneRates: { puerto_plata: '100', juan_dolio: 90, punta_cana: '150', la_romana: 100, samana: '100' } } })
    expect(bare).toEqual({ ok: true, card: { pricing: want, minGuests: 1 } })
    // Whatever a caller sends for the tier or the bigger-group rate is not
    // read, so two cards that charge the same are the same card.
    const noisy = parseRateCard({ pricing: { mode: 'per_person', tierMax: 'abc', extraPerPerson: -4, zoneRates: { punta_cana: 150, la_romana: 100, juan_dolio: 90, samana: 100, puerto_plata: 100 } } })
    expect(noisy).toEqual(bare)
    expect(sameCard({ pricing: want, minGuests: 1 }, { pricing: { mode: 'per_person', tierMax: 3, extraPerPerson: 0, zoneRates: want.zoneRates } })).toBe(true)
    // And it is not the group card with the same numbers.
    expect(sameCard({ pricing: want, minGuests: 1 }, { pricing: { mode: 'group', tierMax: 12, extraPerPerson: 90, zoneRates: want.zoneRates } })).toBe(false)
    // A per-person tour's own card is this shape from its one region, and comes back as it is.
    expect(parseRateCard({ pricing: { mode: 'per_person', zoneRates: { puerto_plata: '90' } } })).toEqual({ ok: true, card: cardOf(tour(ATV)) })
  })

  test.each([
    [{}, /no pricing/],
    [{ pricing: { mode: 'group', baseRate: 1, tierMax: 1, extraPerPerson: 1 }, extra: 1 }, /Unknown field "extra"/],
    [{ pricing: { mode: 'group', baseRate: 1, tierMax: 1, extraPerPerson: 1, colour: 'red' } }, /Unknown pricing field "colour"/],
    [{ pricing: { mode: 'flat', baseRate: 1, tierMax: 1, extraPerPerson: 1 } }, /how the tour is priced/],
    [{ pricing: { mode: 'group', baseRate: 0, tierMax: 3, extraPerPerson: 1 } }, /Rate for the group: must be more than \$0/],
    [{ pricing: { mode: 'per_person', baseRate: -5, tierMax: 3, extraPerPerson: 1 } }, /Rate per person: must be more than \$0/],
    [{ pricing: { mode: 'group', baseRate: 'abc', tierMax: 3, extraPerPerson: 1 } }, /enter an amount in dollars/],
    [{ pricing: { mode: 'group', baseRate: RATE_MAX + 1, tierMax: 3, extraPerPerson: 1 } }, /above the \$3000 limit/],
    [{ pricing: { mode: 'group', baseRate: 10.005, tierMax: 3, extraPerPerson: 1 } }, /whole cents/],
    [{ pricing: { mode: 'group', baseRate: 10, tierMax: 0, extraPerPerson: 1 } }, /whole number from 1 to 12/],
    [{ pricing: { mode: 'group', baseRate: 10, tierMax: 2.5, extraPerPerson: 1 } }, /whole number from 1 to 12/],
    [{ pricing: { mode: 'group', baseRate: 10, tierMax: 3, extraPerPerson: -1 } }, /Bigger groups, per person: cannot be below \$0/],
    [{ pricing: { mode: 'group', tierMax: 4, extraPerPerson: -1, zoneRates: { punta_cana: 400 } } }, /Each extra person: cannot be below \$0/],
    // Santo Domingo is in no tour region, made up or real.
    [{ pricing: { mode: 'group', tierMax: 4, extraPerPerson: 50, zoneRates: { santo_domingo: 100 } } }, /Unknown pickup area "santo_domingo"/],
    [{ pricing: { mode: 'group', tierMax: 4, extraPerPerson: 50, zoneRates: { punta_cana: '' } } }, /at least one pickup area/],
    [{ pricing: { mode: 'group', tierMax: 4, extraPerPerson: 50, zoneRates: { punta_cana: 0 } } }, exactly(`${L.punta_cana}: must be more than $0`)],
    [{ pricing: { mode: 'per_person', zoneRates: { punta_cana: '' } } }, /at least one pickup area/],
    [{ pricing: { mode: 'per_person', zoneRates: { punta_cana: 0 } } }, exactly(`${L.punta_cana}: must be more than $0`)],
    // MAPL Tours Jamaica's zones are not regions here.
    [{ pricing: { mode: 'per_person', zoneRates: { negril: 100 } } }, /Unknown pickup area "negril"/],
    [{ pricing: { mode: 'group', baseRate: 10, tierMax: 3, extraPerPerson: 1 }, minGuests: 13 }, /Smallest party/],
  ])('refuses %j', (input, why) => {
    const r = parseRateCard(input)
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(r.error).toMatch(why)
      expect(r.error).not.toMatch(/[–—]/)
    }
  })

  test('each refusal names the field the desk marks, in the label the desk shows', () => {
    const at = (input: unknown) => { const r = parseRateCard(input); return r.ok ? null : { field: r.field, error: r.error } }
    const group = { mode: 'group', baseRate: 10, tierMax: 3, extraPerPerson: 1 }
    expect(at({ pricing: { ...group, baseRate: '' } })).toEqual({ field: 'baseRate', error: 'Rate for the group: enter an amount in dollars' })
    expect(at({ pricing: { ...group, tierMax: 13 } })).toEqual({ field: 'tierMax', error: 'Covers up to: a whole number from 1 to 12' })
    expect(at({ pricing: { ...group, mode: 'per_person', tierMax: 0 } })).toEqual({ field: 'tierMax', error: 'That rate is for up to: a whole number from 1 to 12' })
    expect(at({ pricing: { ...group, extraPerPerson: 'x' } })).toMatchObject({ field: 'extraPerPerson' })
    expect(at({ pricing: { ...group, perPersonAddon: -1 } })).toMatchObject({ field: 'perPersonAddon' })
    expect(at({ pricing: group, minGuests: 0 })).toMatchObject({ field: 'minGuests' })
    expect(at({ pricing: { mode: 'group', tierMax: 4, extraPerPerson: 50, zoneRates: { punta_cana: 400, la_romana: 0 } } })).toEqual({ field: 'la_romana', error: `${L.la_romana}: must be more than $0` })
    expect(at({ pricing: { mode: 'group', tierMax: 4, extraPerPerson: 50, zoneRates: {} } })).toMatchObject({ field: 'zoneRates' })
    expect(at({ pricing: { ...group, mode: 'flat' } })).toMatchObject({ field: 'mode' })
    // A problem with the card's shape is about no field.
    expect(at({ pricing: group, colour: 'red' })).toEqual({ field: undefined, error: 'Unknown field "colour".' })
  })

  test('sameCard compares canonical forms', () => {
    expect(sameCard({ pricing: { mode: 'group', baseRate: '275', tierMax: '3', extraPerPerson: 75 } }, { pricing: { mode: 'group', baseRate: 275, tierMax: 3, extraPerPerson: 75 }, minGuests: 1 })).toBe(true)
    // The same $90 from another region is another card: the ATV ride from Puerto Plata, and from a made-up La Romana.
    expect(sameCard(cardOf(tour(ATV)), { pricing: { mode: 'per_person', zoneRates: { la_romana: 90 } } })).toBe(false)
    expect(sameCard(cardOf(tour(ATV)), { pricing: { mode: 'per_person', zoneRates: { puerto_plata: 90 } } })).toBe(true)
    expect(sameCard({ pricing: {} }, { pricing: {} })).toBe(false)
  })
})

describe('parseRateCard on the one region tours are sold from today', () => {
  test('every tour’s own card comes back as it is: per person, or for the party of two', () => {
    expect([...TOUR_ZONES]).toEqual(['puerto_plata'])
    expect(parseRateCard({ pricing: { mode: 'per_person', zoneRates: { puerto_plata: '90' } } })).toEqual({ ok: true, card: cardOf(tour(ATV)) })
    expect(parseRateCard({ pricing: { mode: 'group', tierMax: '2', extraPerPerson: '75', zoneRates: { puerto_plata: '150' } } })).toEqual({ ok: true, card: cardOf(tour(BUGGY)) })
    expect(parseRateCard({ pricing: { mode: 'group', tierMax: 2, extraPerPerson: 110, zoneRates: { puerto_plata: 220 } }, minGuests: 2 })).toEqual({ ok: true, card: cardOf(tour(FALLS_ATV)) })
    for (const e of experiences) expect(parseRateCard(cardOf(e)), e.title).toEqual({ ok: true, card: cardOf(e) })
  })

  test.each([
    // The regions tours were sold from until Dec 10 2026 are no region now.
    [{ pricing: { mode: 'per_person', zoneRates: { punta_cana: 95 } } }, /Unknown pickup area "punta_cana"/],
    [{ pricing: { mode: 'group', tierMax: 2, extraPerPerson: 75, zoneRates: { puerto_plata: 150, samana: 150 } } }, /Unknown pickup area "samana"/],
    [{ pricing: { mode: 'per_person', zoneRates: { puerto_plata: '' } } }, /at least one pickup area/],
    [{ pricing: { mode: 'per_person', zoneRates: { puerto_plata: 0 } } }, exactly(`${L.puerto_plata}: must be more than $0`)],
    [{ pricing: { mode: 'group', tierMax: 2, extraPerPerson: 75, zoneRates: { puerto_plata: -150 } } }, exactly(`${L.puerto_plata}: must be more than $0`)],
  ])('refuses %j', (input, why) => {
    const r = parseRateCard(input)
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(r.error).toMatch(why)
      expect(r.error).not.toMatch(/[–—]/)
    }
  })

  test('a refusal about the region names it, in the label the desk shows', () => {
    expect(parseRateCard({ pricing: { mode: 'per_person', zoneRates: { puerto_plata: 0 } } })).toEqual({ ok: false, field: 'puerto_plata', error: `${L.puerto_plata}: must be more than $0` })
  })
})

describe('applyRateCards: published cards reach the catalog, or the deploy fails', () => {
  const fresh = () => [{ id: 7, title: 'Zipline', pricing: { mode: 'per_person', baseRate: 120, tierMax: 3, extraPerPerson: 110 } as TourPricing, minGuests: 2 as number | undefined }]

  test('a valid card replaces the tour’s pricing and smallest party', () => {
    const cat = fresh()
    applyRateCards(cat, { '7': { pricing: { mode: 'per_person', baseRate: 125, tierMax: 3, extraPerPerson: 115 }, minGuests: 1 } })
    expect(cat[0].pricing).toEqual({ mode: 'per_person', baseRate: 125, tierMax: 3, extraPerPerson: 115 })
    expect(cat[0].minGuests).toBeUndefined()
  })

  test('a card for a tour no longer in the catalog prices nothing and is skipped', () => {
    const cat = fresh()
    applyRateCards(cat, { '999': { pricing: { mode: 'group', baseRate: 1, tierMax: 1, extraPerPerson: 1 } } })
    expect(cat).toEqual(fresh())
  })

  test('a card that does not validate throws, naming the tour', () => {
    expect(() => applyRateCards(fresh(), { '7': { pricing: { mode: 'group', baseRate: -1, tierMax: 3, extraPerPerson: 1 } } })).toThrow(/Zipline \(tour 7\) is not valid/)
  })

  test('this build published no cards, so the catalog is on its defaults', () => {
    expect(RATES_PUBLISHED).toEqual({ snapshotAt: null, latestChange: null })
    for (const e of experiences) expect(cardOf(e)).toEqual(defaultRateCard(e.id))
    expect(defaultRateCard(99999)).toBeNull()
  })

  test('the committed snapshot holds no cards: only a deploy writes them', () => {
    const snap = JSON.parse(readFileSync(fileURLToPath(new URL('../../lib/tour-rates.snapshot.json', import.meta.url)), 'utf8'))
    expect(snap).toEqual({ snapshotAt: null, latestChange: null, cards: {} })
  })

  test('every headline price is worked out from the card, never typed', () => {
    for (const e of experiences) expect({ id: e.id, price: e.price }).toEqual({ id: e.id, price: tourPrice(e.pricing, 1) })
  })
})

describe('describeRateCard: the card in plain words (with the made-up regions)', () => {
  withMadeUpRegions()

  test('each shape', () => {
    expect(describeRateCard(GROUP)).toBe('$360 for 1 to 4 people; from 5, $100 a person for the whole group.')
    expect(describeRateCard(AREA_SOUTH)).toBe(`By pickup area, for 1 to 5 people: ${L.punta_cana} $200, ${L.la_romana} $200, ${L.juan_dolio} $200; each extra person $40.`)
    expect(describeRateCard(PER_PERSON)).toBe('$120 a person for 1 to 4; from 5, $110 a person; 2 people or more.')
    // Per person by area: the areas and nothing else, since every guest pays the area's rate.
    expect(describeRateCard(PP_AREA)).toBe(`By pickup area, per person: ${L.punta_cana} $150, ${L.la_romana} $100, ${L.juan_dolio} $90, ${L.samana} $100, ${L.puerto_plata} $100.`)
    // The tours' own cards: one region, one rate, per person or for the party of two (with the guest past it, and the smallest party).
    expect(describeRateCard(cardOf(tour(ATV)))).toBe(`By pickup area, per person: ${L.puerto_plata} $90.`)
    expect(describeRateCard(cardOf(tour(BUGGY)))).toBe(`By pickup area, for 1 to 2 people: ${L.puerto_plata} $150; each extra person $75.`)
    expect(describeRateCard(cardOf(tour(FALLS_ATV)))).toBe(`By pickup area, for 1 to 2 people: ${L.puerto_plata} $220; each extra person $110; 2 people or more.`)
    expect(describeRateCard(AREA)).toBe(`By pickup area, for 1 to 4 people: ${L.punta_cana} $400, ${L.la_romana} $300, ${L.juan_dolio} $280, ${L.samana} $230, ${L.puerto_plata} $190; each extra person $50.`)
    expect(describeRateCard(AREA_ADDON)).toMatch(/; plus \$30 for every person\.$/)
    expect(describeRateCard({ pricing: { mode: 'group', baseRate: 90, tierMax: 1, extraPerPerson: 90, zoneRates: rates({ punta_cana: 90 }) }, minGuests: 1 })).toBe(`By pickup area, for 1 person: ${L.punta_cana} $90; each extra person $90.`)
  })
})

describe('rateCardChanges: only what moved, in the desk’s words (with the made-up regions)', () => {
  withMadeUpRegions()
  const area = (): RateCard => structuredClone(AREA)
  const group = (): RateCard => structuredClone(GROUP)

  test('one area’s rate', () => {
    const after = area()
    ratesOf(after).punta_cana = 420
    expect(rateCardChanges(area(), after)).toEqual([{ label: L.punta_cana, was: '$400', now: '$420' }])
  })

  test('an area stops or starts selling', () => {
    const after = area()
    delete ratesOf(after).la_romana
    expect(rateCardChanges(area(), after)).toEqual([{ label: L.la_romana, was: '$300', now: 'Not sold online' }])
    expect(rateCardChanges(after, area())).toEqual([{ label: L.la_romana, was: 'Not sold online', now: '$300' }])
  })

  test('the party the rate covers, the extra person, the add-on and the smallest party, after the areas', () => {
    const after = area()
    ratesOf(after).puerto_plata = 200
    after.pricing.tierMax = 5
    after.pricing.extraPerPerson = 55
    after.pricing.perPersonAddon = 30
    after.minGuests = 2
    expect(rateCardChanges(area(), after)).toEqual([
      { label: L.puerto_plata, was: '$190', now: '$200' },
      { label: 'Covers up to', was: '4 people', now: '5 people' },
      { label: 'Each extra person', was: '$50', now: '$55' },
      { label: 'Added for every person', was: 'None', now: '$30' },
      { label: 'Smallest party', was: 'Anyone', now: '2 people' },
    ])
  })

  test('a group card and a per-person card use their own labels', () => {
    const after = group()
    after.pricing.baseRate = 370
    after.pricing.extraPerPerson = 105
    expect(rateCardChanges(group(), after)).toEqual([
      { label: 'Rate for the group', was: '$360', now: '$370' },
      { label: 'Bigger groups, per person', was: '$100', now: '$105' },
    ])
    const pp: RateCard = { pricing: { mode: 'per_person', baseRate: 120, tierMax: 3, extraPerPerson: 110 }, minGuests: 2 }
    expect(rateCardChanges(pp, { ...pp, pricing: { ...pp.pricing, baseRate: 125, tierMax: 4 } })).toEqual([
      { label: 'Rate per person', was: '$120', now: '$125' },
      { label: 'That rate is for up to', was: '3 people', now: '4 people' },
    ])
  })

  test('priced another way is null, so the desk shows the whole new card; the same card is no lines', () => {
    expect(rateCardChanges(group(), area())).toBeNull()
    expect(rateCardChanges(group(), { ...group(), pricing: { ...group().pricing, mode: 'per_person' } })).toBeNull()
    expect(rateCardChanges(area(), area())).toEqual([])
  })

  test('per person by area: an area’s rate moves as one line, and it is never mistaken for the group card', () => {
    const pp = (): RateCard => structuredClone(PP_AREA)
    const after = pp()
    ratesOf(after).punta_cana = 160
    delete ratesOf(after).la_romana
    after.minGuests = 2
    expect(rateCardChanges(pp(), after)).toEqual([
      { label: L.punta_cana, was: '$150', now: '$160' },
      { label: L.la_romana, was: '$100', now: 'Not sold online' },
      { label: 'Smallest party', was: 'Anyone', now: '2 people' },
    ])
    // The same five numbers for the group instead of per person is another way to price.
    expect(rateCardChanges(pp(), { ...pp(), pricing: { ...pp().pricing, mode: 'group', tierMax: 4, extraPerPerson: 50 } })).toBeNull()
    expect(rateCardChanges(area(), pp())).toBeNull()
    expect(rateCardChanges(pp(), pp())).toEqual([])
    // A tour's own card: its one region's rate is the one line, the made-up regions unsold before and after.
    const atv = (): RateCard => structuredClone(cardOf(tour(ATV)))
    const raised = atv()
    ratesOf(raised).puerto_plata = 94
    expect(rateCardChanges(atv(), raised)).toEqual([{ label: L.puerto_plata, was: '$90', now: '$94' }])
  })
})

describe('pricing by pickup area, for the group (with the made-up regions)', () => {
  withMadeUpRegions()
  const area = AREA.pricing
  const addon = AREA_ADDON.pricing

  test('the regions a card is sold from', () => {
    expect(zonesSold(area)).toEqual(['punta_cana', 'la_romana', 'juan_dolio', 'samana', 'puerto_plata'])
    expect(zoneSells(GROUP.pricing, null)).toBe(true)
    // A card sold from some regions only sells nowhere else.
    expect(zonesSold(AREA_SOUTH.pricing)).toEqual(['punta_cana', 'la_romana', 'juan_dolio'])
    for (const z of ['samana', 'puerto_plata']) expect(zoneSells(AREA_SOUTH.pricing, region(z)), z).toBe(false)
    // The buggy's own card is sold from its one region, and from none of the made-up ones beside it.
    const buggy = tour(BUGGY).pricing
    expect(zonesSold(buggy)).toEqual(['puerto_plata'])
    expect(zoneSells(buggy, 'puerto_plata')).toBe(true)
    expect(zoneSells(buggy, null)).toBe(false)
    for (const z of MADE_UP) expect(zoneSells(buggy, region(z)), z).toBe(false)
  })

  test('the guest price from each region, worked by hand: (rate x 1.15 + $0.30) / 0.963, rounded up', () => {
    // For 1 to 4: $400 is 460.30 / 0.963 = 477.98, so $478; $300 is 345.30 / 0.963 = 358.57, $359;
    // $280 is 322.30 / 0.963 = 334.68, $335; $230 is 264.80 / 0.963 = 274.97, $275; $190 is 218.80 / 0.963 = 227.21, $228.
    expect(zonePrices(area, 4)).toEqual([
      { zone: 'punta_cana', price: 478 }, { zone: 'la_romana', price: 359 }, { zone: 'juan_dolio', price: 335 },
      { zone: 'samana', price: 275 }, { zone: 'puerto_plata', price: 228 },
    ])
    // Each guest past four adds $50 to the operator's rate: six from Puerto Plata are $190 + 2 x $50 = $290,
    // 333.80 / 0.963 = 346.62, so $347.
    expect(tourOperatorCost(area, 6, 'puerto_plata')).toBe(290)
    expect(tourPrice(area, 6, 'puerto_plata')).toBe(347)
    // A second site on the day: $30 more for every guest. Two from Puerto Plata are $190 + $60 = $250,
    // 287.80 / 0.963 = 298.86, so $299.
    expect(tourOperatorCost(addon, 2, 'puerto_plata')).toBe(250)
    expect(tourPrice(addon, 2, 'puerto_plata')).toBe(299)
    expect(tourOperatorCost(addon, 5, region('punta_cana'))).toBe(400 + 150 + 50)
  })

  test('without a zone, the price is the cheapest zone’s: a "from", never sold as such', () => {
    expect(tourPrice(area, 2)).toBe(228)
    expect(tourPrice(area, 1)).toBe(228)
    // ($190 + $30) x 1.15 + $0.30 = 253.30, / 0.963 = 263.03, so $264.
    expect(tourPrice(addon, 1)).toBe(264)
    // A catalogue tour's headline is that price for one: the buggy's one region, $180 (it covers two).
    expect(tour(BUGGY).price).toBe(180)
  })

  test('labels: a flat rate covers the group; a price every guest adds to is for one', () => {
    expect(priceUnitLabel(area)).toBe('up to 4 people')
    expect(priceUnitLabel(addon)).toBe('for 1 person')
    expect(perTravelerPrice(area, 6, region('punta_cana'))).toBeNull()
    expect(perTravelerPrice(addon, 2, region('punta_cana'))).toBeNull()
    // The buggy: its rate covers the two who share it.
    expect(priceUnitLabel(tour(BUGGY).pricing)).toBe('up to 2 people')
    expect(perTravelerPrice(tour(BUGGY).pricing, 2, 'puerto_plata')).toBeNull()
  })
})

/**
 * Ten of the tours: our tour partner's public price per person (a sample
 * standing in for its net rate, lib/partner-status.json), from the one region
 * it picks the tour up in, here with the made-up regions beside it. PP_AREA is
 * the same shape sold from every region.
 */
describe('pricing per person by pickup area (with the made-up regions)', () => {
  withMadeUpRegions()
  const atv = tour(ATV).pricing
  const pp = PP_AREA.pricing

  test('every guest pays the area’s rate, at any party size', () => {
    const perHead = experiences.filter((e) => isPerPersonByArea(e.pricing))
    expect(perHead).toHaveLength(10)
    for (const e of perHead) {
      const [zone] = zonesSold(e.pricing)
      const rate = e.pricing.zoneRates![zone]!
      for (let n = 1; n <= 12; n++) expect(tourOperatorCost(e.pricing, n, zone), `${e.title}, ${n} guests`).toBe(rate * n)
    }
    for (let n = 1; n <= 12; n++) {
      expect(tourOperatorCost(atv, n, 'puerto_plata')).toBe(90 * n)
      expect(tourOperatorCost(tour(ZIP_LINE).pricing, n, 'puerto_plata')).toBe(130 * n)
    }
    for (const [zone, rate] of Object.entries({ punta_cana: 150, la_romana: 100, juan_dolio: 90, samana: 100, puerto_plata: 100 })) {
      for (let n = 1; n <= 12; n++) expect(tourOperatorCost(pp, n, region(zone)), `${zone}, ${n} guests`).toBe(rate * n)
    }
    expect(isPerPersonByArea(atv)).toBe(true)
    expect(isPerPersonByArea(pp)).toBe(true)
    expect(isPerPersonByArea(AREA.pricing)).toBe(false)
    expect(isPerPersonByArea(PER_PERSON.pricing)).toBe(false)
    expect(isPerPersonByArea(tour(BUGGY).pricing)).toBe(false)
  })

  test('the guest price from each zone, worked by hand: (rate x guests x 1.15 + $0.30) / 0.963, rounded up', () => {
    // The ATV ride, $90 a person: one is 103.80 / 0.963 = 107.79, so $108; two 207.30 / 0.963 = 215.26, $216;
    // three 310.80 / 0.963 = 322.74, $323; four 414.30 / 0.963 = 430.22, $431.
    expect(zonePrices(atv, 1)).toEqual([{ zone: 'puerto_plata', price: 108 }])
    expect(tourPrice(atv, 2, 'puerto_plata')).toBe(216)
    expect(tourPrice(atv, 3, 'puerto_plata')).toBe(323)
    expect(tourPrice(atv, 4, 'puerto_plata')).toBe(431)
    // Damajagua Falls, $55: two are 126.80 / 0.963 = 131.67, so $132.
    // The city tour with the zip line, $130: two are 299.30 / 0.963 = 310.80, so $311.
    expect(tourPrice(tour(DAMAJAGUA).pricing, 2, 'puerto_plata')).toBe(132)
    expect(tourPrice(tour(ZIP_LINE).pricing, 2, 'puerto_plata')).toBe(311)
    // From every region: $150 is 172.80 / 0.963 = 179.44, so $180; $100 is 115.30 / 0.963 = 119.73, $120;
    // $90 is 103.80 / 0.963 = 107.79, $108.
    expect(zonePrices(pp, 1)).toEqual([
      { zone: 'punta_cana', price: 180 }, { zone: 'la_romana', price: 120 }, { zone: 'juan_dolio', price: 108 },
      { zone: 'samana', price: 120 }, { zone: 'puerto_plata', price: 120 },
    ])
    // A couple: $180 to the operator from Juan Dolio (207.30 / 0.963 = 215.26, $216), $200 from La Romana
    // (230.30 / 0.963 = 239.15, $240), $300 from Punta Cana (345.30 / 0.963 = 358.57, $359).
    expect(tourPrice(pp, 2, region('juan_dolio'))).toBe(216)
    expect(tourPrice(pp, 2, region('la_romana'))).toBe(240)
    expect(tourPrice(pp, 2, region('punta_cana'))).toBe(359)
    // Three from Juan Dolio are $270 (310.80 / 0.963 = 322.74, $323); five $450 (517.80 / 0.963 = 537.69, $538).
    expect(tourPrice(pp, 3, region('juan_dolio'))).toBe(323)
    expect(tourPrice(pp, 5, region('juan_dolio'))).toBe(538)
    // No price ever falls short of what the operator is owed plus MAPL's 15%, after the card fee.
    for (const p of [pp, ...experiences.map((e) => e.pricing)]) {
      for (const z of zonesSold(p)) for (let n = 1; n <= 12; n++) expect(tourPrice(p, n, z) * (1 - 0.037) - 0.3).toBeGreaterThanOrEqual(tourOperatorCost(p, n, z) * 1.15 - 1e-9)
    }
  })

  test('without a zone, the price is the cheapest zone’s per person: a "from"', () => {
    expect(tourPrice(pp, 1)).toBe(108)
    expect(tourPrice(pp, 2)).toBe(216)
    expect(zoneSells(pp, null)).toBe(false)
    // A tour sold from one region has that region's price as its "from".
    expect(tour(ATV).price).toBe(108)
    expect(tourPrice(atv, 2)).toBe(216)
    // $130: 149.80 / 0.963 = 155.56, so $156.
    expect(tour(ZIP_LINE).price).toBe(156)
    expect(zoneSells(atv, null)).toBe(false)
  })

  test('labels: per person, and a per-head figure only when it multiplies back', () => {
    expect(priceUnitLabel(atv)).toBe('per person')
    expect(priceUnitLabel(pp)).toBe('per person')
    // $216 for two on the ATV ride is $108 each, the same as for one.
    expect(perTravelerPrice(atv, 2, 'puerto_plata')).toBe(108)
    // $323 for three on the ATV ride, and $311 for two on the city tour with the zip line, are not a whole number each.
    expect(perTravelerPrice(atv, 3, 'puerto_plata')).toBeNull()
    expect(perTravelerPrice(tour(ZIP_LINE).pricing, 2, 'puerto_plata')).toBeNull()
    expect(perTravelerPrice(pp, 2, region('juan_dolio'))).toBe(108)
    expect(perTravelerPrice(pp, 2, region('punta_cana'))).toBeNull()
  })

  test('checkout charges the guest’s own area, and refuses without one', () => {
    const line = [{ id: ZIP_LINE, travelers: 2, date: '2027-06-15' }]
    const p = priceTourCart(line, {}, { zone: 'puerto_plata' })
    expect(p.total).toBe(311)
    expect(p.subtotal).toBe(260)
    expect(p.lines[0].zone).toBe('puerto_plata')
    expect(priceTourCart([{ id: ATV, travelers: 2, date: '2027-06-15' }], {}, { zone: 'puerto_plata' }).total).toBe(216)
    expect(() => priceTourCart(line, {}, {})).toThrow(PricingError)
    try { priceTourCart(line, {}, {}) } catch (e) { expect((e as PricingError).code).toBe('pickup_area') }
  })
})

describe('priceTourCart: a tour priced by area is never quietly priced (with the made-up regions)', () => {
  withMadeUpRegions()
  const line = (id: number) => [{ id, travelers: 2, date: '2027-06-15' }]

  test('priced from the zone it is given, and the line says which', () => {
    const p = priceTourCart(line(ATV), {}, { zone: 'puerto_plata' })
    expect(p.total).toBe(216)
    expect(p.lines[0].zone).toBe('puerto_plata')
    expect(p.subtotal).toBe(180)
    // Refused from every other region, and without one.
    for (const z of MADE_UP) expect(() => priceTourCart(line(ATV), {}, { zone: region(z) }), z).toThrow(PricingError)
    expect(() => priceTourCart(line(ATV), {}, {})).toThrow(PricingError)
    // A tour with one price everywhere carries no zone (no tour is priced so: a test tour stands in).
    withTour(testTour(901, GROUP), () => expect(priceTourCart(line(901), {}, {}).lines[0].zone).toBeNull())
    // A group card sold from three regions: its $200 rate from one of them, refused from the others.
    withTour(testTour(902, AREA_SOUTH), () => {
      expect(priceTourCart(line(902), {}, { zone: region('la_romana') }).subtotal).toBe(200)
      expect(() => priceTourCart(line(902), {}, { zone: region('samana') })).toThrow(PricingError)
      expect(() => priceTourCart(line(902), {}, {})).toThrow(PricingError)
    })
  })

  test('refused without a zone, in words that say what to do', () => {
    expect(() => priceTourCart(line(ATV), {}, {})).toThrow(PricingError)
    try { priceTourCart(line(ATV), {}, {}) } catch (e) {
      expect((e as PricingError).code).toBe('pickup_area')
      expect((e as PricingError).detail).toMatch(/priced by where you are staying\. Choose your hotel or its area/)
    }
    try { priceTourCart(line(ATV), {}, { pickupKnown: true }) } catch (e) {
      expect((e as PricingError).detail).toBe(notSoldOnlineLine(tour(ATV).title, tour(ATV).pricing, null))
    }
  })
})

describe('telling a guest where a tour is booked from (owner, Nov 16 2026: "clear communication", "intuitive"), with the made-up regions', () => {
  withMadeUpRegions()
  const only = (zoneRates: Record<string, number>): TourPricing => ({ ...AREA.pricing, zoneRates: rates(zoneRates) })

  test('the areas sold, in towns a guest knows: a run of neighbours as "from A to B", anything else by name', () => {
    // A tour sold from one region: that region.
    expect(soldFromPhrase(tour(ATV).pricing)).toBe('in Puerto Plata')
    expect(soldFromPhrase(only({ samana: 1 }))).toBe('in Samaná')
    expect(soldFromPhrase(AREA.pricing)).toBe('from Punta Cana to Puerto Plata')
    expect(soldFromPhrase(AREA_SOUTH.pricing)).toBe('from Punta Cana to Juan Dolio')
    expect(soldFromPhrase(only({ punta_cana: 1 }))).toBe('in Punta Cana')
    expect(soldFromPhrase(only({ punta_cana: 1, la_romana: 1 }))).toBe('in Punta Cana and La Romana')
    expect(soldFromPhrase(only({ punta_cana: 1, juan_dolio: 1, puerto_plata: 1 }))).toBe('in Punta Cana, Juan Dolio and Puerto Plata')
    // The ATV ride, sold from the real region alone, is not sold from any made-up one.
    expect(zonesNotSold(tour(ATV).pricing)).toEqual(MADE_UP)
    expect(zonesNotSold(AREA_SOUTH.pricing)).toEqual(['samana', 'puerto_plata'])
    expect(zonesNotSold(AREA.pricing)).toEqual([])
    expect(zonesNotSold(GROUP.pricing)).toEqual([])
  })
  test('checkout names where it IS booked and the two things to do, never "choose another pickup"', () => {
    expect(notSoldOnlineLine(tour(ATV).title, tour(ATV).pricing, region('la_romana'))).toBe('ATV Trail Ride in Puerto Plata is booked online only for pickups in Puerto Plata. For a pickup in La Romana, write to contact@mapltoursdr.com and we will send you a price, or remove it from your trip.')
    expect(notSoldOnlineLine(tour(DAMAJAGUA).title, tour(DAMAJAGUA).pricing, null)).toBe('Damajagua Falls: Climb, Jump & Slide is booked online only for pickups in Puerto Plata. For a pickup there, write to contact@mapltoursdr.com and we will send you a price, or remove it from your trip.')
    expect(notSoldOnlineLine('Test tour', AREA_SOUTH.pricing, region('samana'))).toBe('Test tour is booked online only for pickups from Punta Cana to Juan Dolio. For a pickup in Samaná, write to contact@mapltoursdr.com and we will send you a price, or remove it from your trip.')
    for (const e of experiences) {
      for (const z of [...zonesNotSold(e.pricing), null]) {
        const s = notSoldOnlineLine(e.title, e.pricing, z)
        expect(s, `${e.title}, pickup in ${z}`).not.toMatch(/[–—]|choose another pickup|MAPL Tours(?! Dominican Republic)|Jamaica/i)
      }
    }
  })
  test('the tour page names the areas it is not booked from, and keeps the old line for a tour sold everywhere', () => {
    expect(notSoldAreasNote(tour(ATV).pricing)).toBe('Not booked online from Punta Cana, La Romana, Juan Dolio or Samaná. Staying there or anywhere else? Write to us for a price.')
    expect(notSoldAreasNote(AREA_SOUTH.pricing)).toBe('Not booked online from Samaná or Puerto Plata. Staying there or anywhere else? Write to us for a price.')
    expect(notSoldAreasNote(AREA.pricing)).toBe('Staying somewhere else? Write to us for a price.')
  })
})

describe('the checkout’s pickup rules for a tour priced by area (lib/checkout-form zonePickupErrors)', () => {
  const title = tour(ATV).title
  test('asks for the area of a place no list knows', () => {
    expect(zonePickupErrors('Seaview Villa', { needsArea: true, area: '', unsoldTitle: title })).toEqual({ pickupArea: 'Choose the area your hotel or villa is in' })
  })
  test('says where to get a price when the pickup is outside the tour’s areas', () => {
    // A place a list knows, in no region (none ships today; tests/unit/tour-zones.spec.ts adds one to the list).
    expect(zonePickupErrors('Sans Souci Cruise Terminal, Santo Domingo', { needsArea: false, area: '', unsoldTitle: title }).pickup).toMatch(/not sold online from there\. Choose a pickup in one of our areas, or write to contact@mapltoursdr\.com/)
    expect(zonePickupErrors('Seaview Villa', { needsArea: true, area: 'elsewhere', unsoldTitle: title }).pickupArea).toMatch(/not sold online from there/)
    // The checkout passes the sentence that names where the tour IS booked; it is shown as given.
    const line = notSoldOnlineLine(title, tour(ATV).pricing, null)
    expect(zonePickupErrors('Sans Souci Cruise Terminal, Santo Domingo', { needsArea: false, area: '', unsoldTitle: title, unsoldLine: line }).pickup).toBe(line)
  })
  test('nothing for a sold pickup, an empty pickup or a cart with no such tour', () => {
    expect(zonePickupErrors('Casa Marina Beach & Reef', { needsArea: false, area: '', unsoldTitle: null })).toEqual({})
    expect(zonePickupErrors('', { needsArea: true, area: '', unsoldTitle: 'x' })).toEqual({})
    expect(zonePickupErrors('Seaview Villa', undefined)).toEqual({})
  })
})

describe('ZonePriceList: every area’s exact price on the tour page (with the made-up regions)', () => {
  withMadeUpRegions()
  const usd = (n: number) => `$${n}`
  const html = (pricing: TourPricing) => renderToStaticMarkup(ZonePriceList({ exp: { pricing }, formatPrice: usd }))
  const text = (pricing: TourPricing) => html(pricing).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').replace(/&amp;/g, '&')

  test('every region in order, with the party the price covers', () => {
    const t = text(AREA.pricing)
    expect(t).toContain('For up to 4 people, by where we pick you up')
    expect(t).toContain(`${L.punta_cana} $478 ${L.la_romana} $359 ${L.juan_dolio} $335 ${L.samana} $275 ${L.puerto_plata} $228`)
    expect(t).toContain('Each guest over 4 adds to the price.')
    expect(html(AREA.pricing).match(/<dt/g)).toHaveLength(5)
  })
  test('a day every guest adds to is shown for two', () => {
    const t = text(AREA_ADDON.pricing)
    expect(t).toContain('For 2 people, by where we pick you up')
    expect(t).toContain(`${L.puerto_plata} $299`)
  })
  test('a tour priced per person shows one guest’s price from each area, and no line about extra guests', () => {
    const t = text(PP_AREA.pricing)
    expect(t).toContain('Per person, by where we pick you up')
    expect(t).toContain(`${L.punta_cana} $180 ${L.la_romana} $120 ${L.juan_dolio} $108 ${L.samana} $120 ${L.puerto_plata} $120`)
    expect(t).not.toContain('adds to the price')
    expect(t).toContain('Staying somewhere else? Write to us for a price. Checkout shows your exact total.')
  })
  test('a tour not booked from every area says which areas, before the guest reaches checkout', () => {
    // The ATV ride's page, were the made-up regions sold from: its one region's price for one guest, and the four it is not booked from.
    const t = text(tour(ATV).pricing)
    expect(t).toContain('Per person, by where we pick you up')
    expect(t).toContain(`${L.puerto_plata} $108`)
    expect(html(tour(ATV).pricing).match(/<dt/g)).toHaveLength(1)
    expect(t).toContain('Not booked online from Punta Cana, La Romana, Juan Dolio or Samaná. Staying there or anywhere else? Write to us for a price. Checkout shows your exact total.')
    // $200 for 1 to 5: 230.30 / 0.963 = 239.15, so $240.
    const south = text(AREA_SOUTH.pricing)
    expect(south).toContain(`${L.punta_cana} $240 ${L.la_romana} $240 ${L.juan_dolio} $240`)
    expect(south).toContain('Not booked online from Samaná or Puerto Plata. Staying there or anywhere else? Write to us for a price. Checkout shows your exact total.')
  })
  test('nothing at all for a tour with one price everywhere', () => {
    expect(ZonePriceList({ exp: { pricing: GROUP.pricing }, formatPrice: usd })).toBeNull()
    expect(ZonePriceList({ exp: { pricing: PER_PERSON.pricing }, formatPrice: usd })).toBeNull()
  })
})

/**
 * What guests are told today, on the one real region (no made-up region
 * here): every tour is priced by area from Puerto Plata, Sosúa & Cabarete,
 * and a guest staying anywhere else is in no region.
 */
describe('the tours as they are sold: one region, Puerto Plata, Sosúa & Cabarete', () => {
  const usd = (n: number) => `$${n}`
  const text = (pricing: TourPricing) => renderToStaticMarkup(ZonePriceList({ exp: { pricing }, formatPrice: usd })).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').replace(/&amp;/g, '&')

  test('which tours, how they are priced, and the region they are sold from', () => {
    expect([...TOUR_ZONES]).toEqual(['puerto_plata'])
    const ids = (list: Experience[]) => list.map((e) => e.id).sort((a, b) => a - b)
    expect(ids(experiences.filter((e) => isZonePriced(e.pricing)))).toEqual(ids(experiences))
    // Ten per person; the buggy, the falls with a double ATV and the falls with the city tour for the party of two.
    expect(ids(experiences.filter((e) => kindOf(cardOf(e)) === 'area_person'))).toEqual([101, 102, 103, 104, 106, 107, 108, 109, 110, 111])
    expect(ids(experiences.filter((e) => kindOf(cardOf(e)) === 'area'))).toEqual([105, 112, 113])
    for (const e of experiences) {
      expect(zonesSold(e.pricing), e.title).toEqual(['puerto_plata'])
      expect(zonesNotSold(e.pricing), e.title).toEqual([])
      expect(zoneSells(e.pricing, 'puerto_plata'), e.title).toBe(true)
      // Staying anywhere else, a guest is in no region, and no tour is sold online to them.
      expect(zoneSells(e.pricing, null), e.title).toBe(false)
    }
  })

  test('the party of two, worked by hand: the rate covers one or two, and each guest past two adds to it', () => {
    const buggy = tour(BUGGY).pricing
    // $150 for one or two: 172.80 / 0.963 = 179.44, so $180. Three are $150 + $75 = $225: 259.05 / 0.963 = 269.00,
    // so $270. Four are $300: 345.30 / 0.963 = 358.57, so $359.
    expect([1, 2, 3, 4].map((n) => tourOperatorCost(buggy, n, 'puerto_plata'))).toEqual([150, 150, 225, 300])
    expect([1, 2, 3, 4].map((n) => tourPrice(buggy, n, 'puerto_plata'))).toEqual([180, 180, 270, 359])
    expect(tour(BUGGY).price).toBe(180)
  })

  test('a guest staying anywhere else is told where the tour is booked, on the tour page and at checkout', () => {
    const atv = tour(ATV)
    expect(soldFromPhrase(atv.pricing)).toBe('in Puerto Plata')
    // No other region to name: the page keeps the line for a tour sold from every region.
    expect(notSoldAreasNote(atv.pricing)).toBe('Staying somewhere else? Write to us for a price.')
    expect(notSoldOnlineLine(atv.title, atv.pricing, null)).toBe('ATV Trail Ride in Puerto Plata is booked online only for pickups in Puerto Plata. For a pickup there, write to contact@mapltoursdr.com and we will send you a price, or remove it from your trip.')
    const line = [{ id: ATV, travelers: 2, date: '2027-06-15' }]
    expect(priceTourCart(line, {}, { zone: 'puerto_plata' }).total).toBe(216)
    try {
      priceTourCart(line, {}, { pickupKnown: true })
      throw new Error('sold with no region')
    } catch (e) {
      expect((e as PricingError).code).toBe('pickup_area')
      expect((e as PricingError).detail).toBe(notSoldOnlineLine(atv.title, atv.pricing, null))
    }
  })

  test('the tour page’s price list: the one region, for one guest or for the party of two', () => {
    const atv = text(tour(ATV).pricing)
    expect(atv).toContain(`Per person, by where we pick you up ${L.puerto_plata} $108`)
    expect(atv).toContain('Staying somewhere else? Write to us for a price. Checkout shows your exact total.')
    expect(atv).not.toContain('Not booked online')
    const buggy = text(tour(BUGGY).pricing)
    expect(buggy).toContain(`For up to 2 people, by where we pick you up ${L.puerto_plata} $180`)
    expect(buggy).toContain('Each guest over 2 adds to the price. Staying somewhere else? Write to us for a price. Checkout shows your exact total.')
  })
})

describe('scripts/snapshot-tour-rates.mjs', () => {
  const script = fileURLToPath(new URL('../../scripts/snapshot-tour-rates.mjs', import.meta.url))
  const snapFile = fileURLToPath(new URL('../../lib/tour-rates.snapshot.json', import.meta.url))
  // A bare environment: none of this machine's Netlify or Supabase variables.
  const run = (env: Record<string, string>) => spawnSync(process.execPath, [script], { env: { NODE_ENV: 'test', PATH: process.env.PATH ?? '', ...env }, encoding: 'utf8' })

  test('a local build leaves the committed snapshot alone', () => {
    const before = readFileSync(snapFile, 'utf8')
    const r = run({})
    expect(r.status).toBe(0)
    expect(r.stdout).toMatch(/local build: catalog default rates/)
    expect(readFileSync(snapFile, 'utf8')).toBe(before)
  })

  test('a Netlify build that cannot read the cards fails, and writes nothing', () => {
    const before = readFileSync(snapFile, 'utf8')
    const r = run({ NETLIFY: 'true' })
    expect(r.status).toBe(1)
    expect(r.stderr).toMatch(/The build stops here/)
    expect(readFileSync(snapFile, 'utf8')).toBe(before)
  })
})
