import { describe, test, expect, vi, beforeEach } from 'vitest'
import { render } from '@react-email/render'
import {
  arrivalMs,
  departureMs,
  freeDays,
  firstFreeDay,
  stayHotel,
  stayArea,
  stayTown,
  partySize,
  youngestChildAge,
  accessibilityNeed,
  hasBaby,
  hasChild,
  minAgeOf,
  priceJumps,
  rateCardUnsettled,
  doorToDoorHours,
  upsellSendDueMs,
  upsellBlockedReason,
  curateForStay,
  curateEatForStay,
  planUpsell,
  upsellRunOverBudget,
  UPSELL_TARGET_LEAD_DAYS,
  UPSELL_MIN_LEAD_DAYS,
  UPSELL_SETTLE_DAYS,
  UPSELL_MAX_DAY_HOURS,
  UPSELL_MAX_DRIVE_MIN,
  UPSELL_PICKS,
  UPSELL_STAMP_KEY,
  UPSELL_STAMP_FILTER,
  type UpsellBooking,
} from '../../lib/tour-upsell'
import { experiences, tourPrice, zonesSold, ZONE_TOWN, type Experience, type TourPricing, slugify } from '../../lib/experiences'
import { parseDurationHours } from '../../lib/day-hours'
import { BRAND, CONTACT_EMAIL, SITE_ORIGIN } from '../../lib/region'
import type { Eat } from '../../lib/eats'
import type { TourZone } from '../../lib/tour-zones'

const sent = vi.hoisted(() => ({ calls: [] as Array<Record<string, unknown>>, ok: true }))
vi.mock('@/lib/email/send', () => ({
  sendEmail: vi.fn(async (input: Record<string, unknown>) => {
    sent.calls.push(input)
    return sent.ok ? { ok: true, id: 'email-1' } : { ok: false, error: 'refused' }
  }),
}))

const DAY = 86_400_000

/**
 * A made-up guest (the repo is public; no real booking is copied here): a
 * round trip to a Cofresí resort on the ride card, landing Feb 10 2027 and
 * flying home on the 17th, two people, booked well ahead. The hotel's accent
 * and "&" ride along into the email's links.
 */
function booking(over: Partial<UpsellBooking> = {}, item: Record<string, unknown> = {}): UpsellBooking {
  return {
    id: 'b1b2c3d4-0000-4000-8000-000000000001',
    status: 'paid',
    email: 'taylor.guest@example.com',
    first_name: 'Taylor',
    booking_type: 'transfer',
    created_at: '2026-12-01T15:00:00.000Z',
    special_requests: null,
    booking_items: [
      {
        item_type: 'transfer',
        hotel: 'Cofresí Palm Beach & Spa Resort',
        passengers: 2,
        arrival_at: '2027-02-10T12:20:00Z',
        departure_at: '2027-02-17T08:00:00Z',
        ...item,
      },
    ],
    ...over,
  }
}

/** A ride-card hotel in each tour region: one since Dec 10 2026, Puerto Plata, Sosúa & Cabarete (lib/tour-zones). */
const HOTELS: Record<TourZone, string> = {
  puerto_plata: 'Casa Marina Beach & Reef',
}

/**
 * A ride-card hotel the drive table can place (Playa Dorada): its name carries
 * the region's town, so it stands on Puerto Plata's point (lib/transportation
 * LOCATIONS). Most hotels' names carry no town, and have no point: Casa Marina,
 * in Sosúa, is one.
 */
const PLACED = 'Barceló Puerto Plata'

const ARRIVAL = arrivalMs(booking()) as number
const DUE = (upsellSendDueMs(booking()) as number) + 1
const tour = (title: string) => experiences.find((e) => e.title === title)!

describe('reading the trip off the booking', () => {
  test('arrival and departure are local wall-clock, not raw UTC', () => {
    expect(ARRIVAL).toBe(Date.parse('2027-02-10T12:20:00Z') + 4 * 3_600_000)
    expect(departureMs(booking())).toBe(Date.parse('2027-02-17T08:00:00Z') + 4 * 3_600_000)
  })

  test('free days exclude both travel days; a one way has none to count', () => {
    // Land the 10th, picked up the 17th: the 11th to the 16th, six days.
    expect(freeDays(booking())).toBe(6)
    expect(freeDays(booking({}, { departure_at: null }))).toBeNull()
  })

  test('free days are calendar days in the Dominican Republic, whatever the hour of either ride', () => {
    // A morning ride home after an afternoon landing used to lose a day.
    expect(freeDays(booking({}, { arrival_at: '2026-11-25T13:20:00Z', departure_at: '2026-11-28T10:33:00Z' }))).toBe(2)
    // An afternoon ride home: the same two days.
    expect(freeDays(booking({}, { arrival_at: '2026-11-25T13:20:00Z', departure_at: '2026-11-28T16:22:00Z' }))).toBe(2)
    // Landing late at night still uses up that day.
    expect(freeDays(booking({}, { arrival_at: '2026-11-25T23:40:00Z', departure_at: '2026-11-28T10:00:00Z' }))).toBe(2)
    // Land one day, leave the next: nothing in between.
    expect(freeDays(booking({}, { arrival_at: '2027-02-10T12:20:00Z', departure_at: '2027-02-11T09:00:00Z' }))).toBe(0)
    // Across a month and a year end.
    expect(freeDays(booking({}, { arrival_at: '2026-12-30T14:00:00Z', departure_at: '2027-01-03T08:00:00Z' }))).toBe(3)
  })

  test('the suggested tour day is the first full day after landing, never the flight home', () => {
    expect(firstFreeDay(booking())).toBe('2027-02-11')
    // Land the 10th, fly the 11th: no full day, so the landing day.
    expect(firstFreeDay(booking({}, { departure_at: '2027-02-11T09:00:00Z' }))).toBe('2027-02-10')
    // One way: the next day.
    expect(firstFreeDay(booking({}, { departure_at: null }))).toBe('2027-02-11')
    // Month and year boundaries are calendar arithmetic.
    expect(firstFreeDay(booking({}, { arrival_at: '2026-12-31T22:00:00Z', departure_at: '2027-01-08T09:00:00Z' }))).toBe('2027-01-01')
  })

  test('hotel, party and area come off the leg', () => {
    expect(stayHotel(booking())).toBe('Cofresí Palm Beach & Spa Resort')
    expect(partySize(booking())).toBe(2)
    expect(partySize(booking({}, { passengers: null, travelers: null }))).toBe(1)
    // The stay area is the hotel's tour region, named by its town. One region since Dec 10 2026, Puerto Plata,
    // from Cofresí and Maimón in the west to Sosúa and Cabarete in the east.
    expect(stayArea('Cofresí Palm Beach & Spa Resort')).toBe('Puerto Plata')
    expect(stayArea('Senator Puerto Plata Spa Resort')).toBe('Puerto Plata')
    expect(stayArea('Casa Marina Beach & Reef')).toBe('Puerto Plata')
    for (const [zone, hotel] of Object.entries(HOTELS) as [TourZone, string][]) expect(stayArea(hotel), hotel).toBe(ZONE_TOWN[zone])
    // Bávaro and La Romana left the ride card with the old partners, and are in no tour region now.
    expect(stayArea('Barceló Bávaro Palace')).toBeNull()
    expect(stayArea('Iberostar Selection Hacienda Dominicus')).toBeNull()
    // A villa typed with its area's name.
    expect(stayArea('Villa Serena Cabarete')).toBe('Puerto Plata')
    // Las Terrenas (Samaná) and Miches are in no tour region.
    expect(stayArea('Villa Serena Las Terrenas')).toBeNull()
    expect(stayArea('Club Med Michès Playa Esmeralda')).toBeNull()
    expect(stayTown('Hotel Gran Jimenoa (Jarabacoa)')).toBe('Jarabacoa')
    expect(stayTown('Hodelpa Gran Almirante, Santiago')).toBe('Santiago')
    expect(stayTown('Villa Serena Cabarete')).toBe('Puerto Plata')
    // No region, and no town in brackets or after a comma: the name as written.
    expect(stayTown('Villa Serena Las Terrenas')).toBe('Villa Serena Las Terrenas')
  })
})

describe('who is travelling', () => {
  test('the youngest child named in the note, read conservatively', () => {
    expect(youngestChildAge('Please bring a child seat for our three year old')).toBe(3)
    expect(youngestChildAge('Kids are 7 and 10 years old, and a 4-year-old')).toBe(4)
    expect(youngestChildAge('we have a 2yo')).toBe(2)
    expect(youngestChildAge('baby on board')).toBe(0)
    expect(youngestChildAge('our 8 month old')).toBe(0)
    expect(youngestChildAge('toddler with us')).toBe(2)
    expect(youngestChildAge('need a booster')).toBe(5)
    expect(youngestChildAge('travelling with our son')).toBe(5)
    for (const none of [null, '', 'Late flight, please wait', 'Two carry-ons each', 'Celebrating our 25 years anniversary']) {
      expect(youngestChildAge(none), String(none)).toBeNull()
    }
  })

  // Owner, Nov 10 2026: "do not send emails to anyone with accessibility issues or babies".
  test('accessibility and care needs are recognised, generously', () => {
    for (const n of ['Folding wheelchair and two suitcases', 'my mom uses a walker', 'Dad walks with a cane', 'I am pregnant', 'limited mobility',
      'one of us is blind', 'hard of hearing', 'travelling with a service dog', 'our son is autistic', 'special needs adult', 'is the van wheelchair accessible?',
      'she had a knee replacement', 'needs oxygen', 'disabled parking permit holder']) {
      expect(accessibilityNeed(n), n).toBe(true)
    }
    for (const n of [null, '', 'Please bring a child seat for our three year old', 'Flight may be late', 'Can you wait outside?', 'Two carry-ons each']) {
      expect(accessibilityNeed(n), String(n)).toBe(false)
    }
  })

  test('a baby in the party is recognised; a toddler is not a baby', () => {
    for (const n of ['baby on board', 'travelling with our infant', 'newborn', 'our 8 month old', 'a 1 year old', 'one-year-old twins', 'we need a crib',
      'bringing a pram', 'need an infant seat', 'please have a car seat', 'child seat please', 'we will have a stroller']) {
      expect(hasBaby(n), n).toBe(true)
    }
    for (const n of [null, '', 'Please bring a child seat for our three year old', 'car seat for our 4-year-old', 'kids are 7 and 10 years old',
      'stroller for our 2yo', 'toddler with us', 'Late flight']) {
      expect(hasBaby(n), String(n)).toBe(false)
    }
  })

  // Owner, Nov 16 2026: "Make sure to not send email to anyone with accessability or kids".
  test('a child of any age is recognised, generously; adults and ordinary notes are not', () => {
    for (const n of ['Please bring a child seat for our three year old', 'car seat for our 4-year-old', 'kids are 7 and 10 years old', 'stroller for our 2yo',
      'toddler with us', 'travelling with our son', 'my daughter and I', 'two teens', 'our teenager', 'with my 15 year old', 'a 12yo', 'grandkids coming',
      'my nephew', 'two nieces', 'the little ones', 'need a booster', 'stepdaughter joining', 'Kids: 2', 'baby on board', 'our 8 month old', 'children are excited']) {
      expect(hasChild(n), n).toBe(true)
    }
    for (const n of [null, '', 'Late flight, please wait', 'Two carry-ons each', 'Celebrating our 25 years anniversary', 'my husband is 60 years old',
      'Honeymoon!', 'Please call when you arrive', 'Season pass holder', 'personal note: we love the Dominican Republic', 'Golf clubs x2']) {
      expect(hasChild(n), String(n)).toBe(false)
    }
  })

  test('every age line a tour has reads, and the tours without one are named', () => {
    // Our tour partner's pages state an age for eight of its 13 tours. Until
    // they state the rest, a party with a child is offered none of these (a
    // tour with no age line counts as too young for one).
    const unread = experiences.filter((e) => e.kind === 'single' && minAgeOf(e.ages) === null).map((e) => e.id)
    expect(unread).toEqual([102, 107, 108, 109, 110])
    for (const e of experiences.filter((x) => x.ages)) expect(minAgeOf(e.ages), e.title).not.toBeNull()
    // Read conservatively: the falls' first drop takes ages 2 to 6 with an adult, the seven falls 7 and up.
    expect(minAgeOf(tour('Damajagua Falls: Climb, Jump & Slide').ages)).toBe(7)
    expect(minAgeOf('All ages, jumping 16+')).toBe(0)
    expect(minAgeOf('16+ to drive, 8+ to ride')).toBe(8)
    expect(minAgeOf('6 and up')).toBe(6)
    expect(minAgeOf(undefined)).toBeNull()
  })
})

describe('prices the rate card has not settled are never offered', () => {
  // How three of MAPL Tours Jamaica's cards read until Nov 14 2026: "$150 for 1
  // to 3, then $140 each". Kept as a literal so the rule stays tested: no
  // Dominican card reads that way.
  const READ_AS_GROUP: TourPricing = { mode: 'group', baseRate: 150, tierMax: 3, extraPerPerson: 140 }

  test('the 3-to-4 step that triples a tour is caught, real tiers are not', () => {
    expect(priceJumps(READ_AS_GROUP, 3)).toBe(false)
    expect(priceJumps(READ_AS_GROUP, 4)).toBe(true)
    expect(priceJumps(READ_AS_GROUP, 6)).toBe(true)
    // Every Dominican card is priced in its one region, per person or for a
    // party of up to two and then per guest more: a head never pays more as
    // the party grows, so never a jump.
    for (const e of experiences) expect(priceJumps(e.pricing, 12), e.title).toBe(false)
    // Three real cards are priced for the party (the buggy ride for two, the falls with the double ATV, the falls
    // with the city tour), where no tour was before Dec 10 2026.
    expect(experiences.filter((e) => e.pricing.mode === 'group').map((e) => e.id)).toEqual([105, 112, 113])
    // A group card whose head price falls as the party grows (made up, and not priced by area).
    expect(priceJumps({ mode: 'group', baseRate: 200, tierMax: 4, extraPerPerson: 40 }, 6)).toBe(false)
  })

  test('a party of four is never shown a tripled price', () => {
    for (const hotel of Object.values(HOTELS)) {
      for (const p of curateForStay(hotel, 4)) {
        const e = tour(p.title)
        expect(p.total / 4, `${hotel}: ${p.title}`).toBeLessThanOrEqual((tourPrice(e.pricing, 3) / 3) * 1.25)
      }
    }
  })

  test('a tour whose rate card jumps at any size is offered to nobody, a couple included', () => {
    expect(rateCardUnsettled(READ_AS_GROUP)).toBe(true)
    // No card in the catalogue is unsettled.
    for (const e of experiences) expect(rateCardUnsettled(e.pricing), e.title).toBe(false)
    for (const hotel of Object.values(HOTELS)) {
      for (const party of [1, 2, 3, 4, 6]) {
        for (const p of curateForStay(hotel, party)) {
          expect(rateCardUnsettled(tour(p.title).pricing), `${hotel}, party ${party}: ${p.title}`).toBe(false)
        }
      }
    }
    // A made-up Puerto Plata tour on that card (test), as short as the region's
    // shortest (2 hours) and first by name: offered once its card is settled,
    // never before.
    const jumpy: Experience = {
      ...tour('ATV Trail Ride in Puerto Plata'), id: 951, title: 'A Jumpy Card Tour (test)', duration: '2 hrs',
      pricing: { ...READ_AS_GROUP, zoneRates: { puerto_plata: 150 } },
    }
    const settled: Experience = { ...jumpy, pricing: { mode: 'per_person', baseRate: 50, tierMax: 12, extraPerPerson: 50, zoneRates: { puerto_plata: 50 } } }
    expect(curateForStay(HOTELS.puerto_plata, 2, [...experiences, settled]).map((p) => p.id)).toContain(951)
    for (const party of [2, 3, 4]) {
      expect(curateForStay(HOTELS.puerto_plata, party, [...experiences, jumpy]).map((p) => p.id), `party ${party}`).not.toContain(951)
    }
  })

  test('a tour that needs a bigger party is never offered to a smaller one', () => {
    // Seven of our tour partner's tours take two guests or more (its own pages, Dec 10 2026).
    const needTwo = experiences.filter((e) => (e.minGuests ?? 1) > 1)
    expect(needTwo.map((e) => e.id)).toEqual([101, 102, 106, 107, 110, 112, 113])
    // A guest alone is offered none of them; a couple, the shortest three (city tours of 4 hours).
    expect(curateForStay(HOTELS.puerto_plata, 1, needTwo)).toEqual([])
    expect(curateForStay(HOTELS.puerto_plata, 2, needTwo).map((p) => p.id)).toEqual([106, 110, 101])
    // And a made-up one (test) as short as the region's shortest and first by name, so only its minimum keeps it out.
    const needsTwo: Experience = { ...tour('ATV Trail Ride in Puerto Plata'), id: 952, title: 'A Two-Guest ATV Ride (test)', minGuests: 2 }
    const catalog = [...experiences, needsTwo]
    expect(curateForStay(HOTELS.puerto_plata, 1, catalog).map((p) => p.id)).not.toContain(952)
    for (const p of curateForStay(HOTELS.puerto_plata, 1, catalog)) {
      expect(catalog.find((e) => e.id === p.id)!.minGuests ?? 1, p.title).toBeLessThanOrEqual(1)
    }
    // A couple is still offered it where it fits the stay.
    expect(curateForStay(HOTELS.puerto_plata, 2, catalog).map((p) => p.id)).toContain(952)
  })
})

describe('how long the day takes', () => {
  test('every phrasing a pickup line could carry reads', () => {
    // No Dominican pickup line gives door-to-door hours (a duration already
    // runs hotel to hotel here), so the reader runs on made-up lines. Puerto
    // Plata is the one region's town (ZONE_TOWN) and the only area the reader
    // knows, so each line puts it where the phrasing under test is read; the
    // other towns only fill the line.
    for (const e of experiences) {
      for (const town of Object.values(ZONE_TOWN)) expect(doorToDoorHours(e.fromHotel, town), `${e.title}, ${town}`).toBeNull()
    }
    expect(doorToDoorHours('Allow 3.5 to 4 hours from Puerto Plata, 6 to 7 from Sosúa and Cabarete (back about 9pm in winter and 10pm in summer), and 9 to 11 from Punta Cana.', 'Puerto Plata')).toEqual({ lo: 3.5, hi: 4 })
    expect(doorToDoorHours('Allow 3.5 to 4 hours from Punta Cana, 6 to 7 from La Romana and Juan Dolio (back about 9pm in winter and 10pm in summer), and 9 to 11 from Puerto Plata.', 'Puerto Plata')).toEqual({ lo: 9, hi: 11 })
    expect(doorToDoorHours('Allow about 3 hours from Sosúa or Puerto Plata, 5 to 6 from Punta Cana, and 8 to 10 from Samaná.', 'Puerto Plata')).toEqual({ lo: 3, hi: 3 })
    expect(doorToDoorHours('Allow 4 to 6 hours from Punta Cana and Sosúa and 3 to 4.5 from Puerto Plata. From Samaná it is a 7 to 10 hour day.', 'Puerto Plata')).toEqual({ lo: 3, hi: 4.5 })
    expect(doorToDoorHours('Allow 4 to 6 hours from Punta Cana and Juan Dolio and 3 to 4.5 from La Romana. From Puerto Plata it is a 7 to 10 hour day.', 'Puerto Plata')).toEqual({ lo: 7, hi: 10 })
    // A parenthetical is too loose to quote; "longer" has no number.
    expect(doorToDoorHours('Allow 3.5 to 5 hours from Punta Cana (up to 6 from Puerto Plata) and 2 to 3 from Sosúa.', 'Puerto Plata')).toBeNull()
    expect(doorToDoorHours('Allow about 2 to 4 hours from Punta Cana and Sosúa, and longer from Puerto Plata or Cabarete.', 'Puerto Plata')).toBeNull()
    expect(doorToDoorHours(undefined, 'Puerto Plata')).toBeNull()
    expect(doorToDoorHours('Allow 2 hours from Puerto Plata.', null)).toBeNull()
    // An area that is no tour region's town has no words to look for: no time, even from a line that names it.
    expect(doorToDoorHours('Allow 3.5 to 4 hours from Punta Cana, 6 to 7 from La Romana and Juan Dolio (back about 9pm in winter and 10pm in summer), and 9 to 11 from Puerto Plata.', 'Punta Cana')).toBeNull()
    expect(doorToDoorHours('Allow about 3 hours from Juan Dolio or La Romana, 5 to 6 from Punta Cana, and 8 to 10 from Puerto Plata.', 'La Romana')).toBeNull()
  })

  test('a town written with its accent reads too', async () => {
    // Samaná is no tour region's town since Dec 10 2026, so its line gives no time.
    expect(doorToDoorHours('Allow 2 hours from Samaná.', 'Samaná')).toBeNull()
    // The one region's town, Puerto Plata, has no accent, so the rule runs on a made-up second region whose town
    // has one (test). lib/tour-upsell reads ZONE_TOWN when it loads, so a fresh copy is read with it.
    vi.resetModules()
    vi.doMock('@/lib/experiences', async (orig) => {
      const real = await orig<typeof import('@/lib/experiences')>()
      return { ...real, ZONE_TOWN: { ...real.ZONE_TOWN, test_zone: 'Samaná' } }
    })
    try {
      const { doorToDoorHours: read } = await import('../../lib/tour-upsell')
      // ZONE_TOWN and the line both write "Samaná"; a line without the accent reads as the same town.
      expect(read('Allow 2 hours from Samaná.', 'Samaná')).toEqual({ lo: 2, hi: 2 })
      expect(read('Allow 2 hours from Samana.', 'Samaná')).toEqual({ lo: 2, hi: 2 })
    } finally {
      vi.doUnmock('@/lib/experiences')
      vi.resetModules()
    }
  })
})

describe('when the offer should go out', () => {
  test('two weeks before arrival for a booking made well ahead', () => {
    expect(upsellSendDueMs(booking())).toBe(ARRIVAL - UPSELL_TARGET_LEAD_DAYS * DAY)
  })

  test('a late booking settles first; a very late one gets no window', () => {
    const late = booking({ created_at: new Date(ARRIVAL - 10 * DAY).toISOString() })
    expect(upsellSendDueMs(late)).toBe(ARRIVAL - 10 * DAY + UPSELL_SETTLE_DAYS * DAY)
    expect(upsellSendDueMs(booking({ created_at: new Date(ARRIVAL - 1 * DAY).toISOString() }))).toBeNull()
    expect(upsellSendDueMs(booking({}, { arrival_at: null }))).toBeNull()
  })
})

describe('who must not be mailed', () => {
  const ok = { hasTour: false, nearbyCount: 3 }

  test('sends when everything lines up', () => {
    expect(upsellBlockedReason(booking(), DUE, ok)).toBeNull()
  })

  test('refuses unpaid, refunded, non-transfer, tour buyers, no address, a second send', () => {
    expect(upsellBlockedReason(booking({ status: 'pending' }), DUE, ok)).toBe('not_paid')
    expect(upsellBlockedReason(booking({ refund_state: 'refunded' }), DUE, ok)).toBe('refunded')
    expect(upsellBlockedReason(booking({ booking_type: 'tour' }), DUE, ok)).toBe('not_a_transfer')
    expect(upsellBlockedReason(booking(), DUE, { ...ok, hasTour: true })).toBe('already_has_tour')
    expect(upsellBlockedReason(booking({ email: null }), DUE, ok)).toBe('no_email')
    expect(upsellBlockedReason(booking({ dispatch: { [UPSELL_STAMP_KEY]: '2027-01-27T00:00:00Z' } }), DUE, ok)).toBe('already_sent')
  })

  test('only inside the window', () => {
    expect(upsellBlockedReason(booking(), DUE - 2 * DAY, ok)).toBe('too_early')
    expect(upsellBlockedReason(booking(), ARRIVAL - 1 * DAY, ok)).toBe('too_late')
    expect(upsellBlockedReason(booking(), ARRIVAL - UPSELL_MIN_LEAD_DAYS * DAY, ok)).toBeNull()
  })

  test('no email for an accessibility need, a baby or any child (owner, Nov 16 2026)', () => {
    expect(upsellBlockedReason(booking({ special_requests: 'Folding wheelchair' }), DUE, ok)).toBe('accessibility_need')
    expect(upsellBlockedReason(booking({ special_requests: 'Travelling with our 6 month old' }), DUE, ok)).toBe('baby_in_party')
    // Until Nov 16 a toddler or older child still got the email, with only the tours their age allows.
    expect(upsellBlockedReason(booking({ special_requests: 'Please bring a child seat for our three year old' }), DUE, ok)).toBe('child_in_party')
    expect(upsellBlockedReason(booking({ special_requests: 'Our two teens are coming' }), DUE, ok)).toBe('child_in_party')
    expect(upsellBlockedReason(booking({ special_requests: 'Late flight, please wait' }), DUE, ok)).toBeNull()
  })

  test('no email for a party of one, kept as strict as on MAPL Tours Jamaica', () => {
    expect(upsellBlockedReason(booking({}, { passengers: 1 }), DUE, ok)).toBe('solo_party')
    expect(upsellBlockedReason(booking({}, { passengers: 2 }), DUE, ok)).toBeNull()
  })

  test('a party too big to book, nothing within reach', () => {
    expect(upsellBlockedReason(booking({}, { passengers: 13 }), DUE, ok)).toBe('party_too_big')
    expect(upsellBlockedReason(booking(), DUE, { ...ok, nearbyCount: 0 })).toBe('nothing_nearby')
  })
})

describe('curation', () => {
  test('a north coast stay gets the three shortest days out in its own region, priced for the party', () => {
    const picks = curateForStay(HOTELS.puerto_plata, 2)
    expect(picks).toHaveLength(UPSELL_PICKS)
    // The two 2-hour days (the ATV ride, the monkey park), then the 3-hour buggy ride. (The cable car, also 3 hours
    // and first by name, was third until Dec 12 2026, when the cable car's closure paused its tour.)
    expect(picks.map((p) => p.id)).toEqual([103, 108, 105])
    // A Dominican tour's duration is the whole outing, hotel to hotel: its
    // door-to-door time. Shortest first.
    const hours = picks.map((p) => parseDurationHours(p.duration))
    expect([...hours].sort((a, b) => a - b)).toEqual(hours)
    for (const p of picks) {
      expect(zonesSold(tour(p.title).pricing), p.title).toEqual(['puerto_plata'])
      // "Full day" runs past eight hours, hotel to hotel: never offered.
      expect(p.duration, p.title).not.toBe('Full day')
      expect(parseDurationHours(p.duration), p.title).toBeLessThanOrEqual(UPSELL_MAX_DAY_HOURS)
      expect(p.total).toBe(tourPrice(tour(p.title).pricing, 2, 'puerto_plata'))
      expect(p.slug).toBeTruthy()
    }
    // And no tour of the region left out is shorter than one offered.
    const longest = Math.max(...hours)
    for (const e of experiences.filter((x) => x.kind === 'single' && zonesSold(x.pricing)[0] === 'puerto_plata' && !picks.some((p) => p.id === x.id))) {
      expect(parseDurationHours(e.duration), e.title).toBeGreaterThanOrEqual(longest)
    }
  })

  test('a family with a three-year-old is offered only tours that take one', () => {
    // In Puerto Plata the buggy ride takes 2 and up and two city tours 1 and up; the ATV ride (12 and up), the
    // falls (7 or 9 and up) and the tours with no age line are left out.
    const picks = curateForStay(HOTELS.puerto_plata, 3, experiences, { youngest: 3 })
    expect(picks.length).toBeGreaterThan(0)
    expect(picks.map((p) => p.id)).toEqual([105, 106, 101])
    for (const p of picks) expect(minAgeOf(p.ages), p.title).toBeLessThanOrEqual(3)
    expect(picks.some((p) => /Zip Line|Damajagua|ATV/.test(p.title))).toBe(false)
  })

  test('a tour outside the guest\'s own region is offered only within the drive, and only where it is sold', async () => {
    // Every Dominican tour picks up in the one region and none publishes a
    // door-to-door time. A hotel the drive table places at the region's town
    // is no drive from any of them (each tour stands on that town), so the
    // day planner ranks them all.
    for (const p of curateForStay(PLACED, 2)) {
      expect(p.doorToDoor, p.title).toBeNull()
      expect(p.driveMinutes, p.title).toBe(0)
    }
    // A hotel the table cannot place has no minutes, and still gets them: a tour that picks up in the guest's own
    // region is near whatever the drive.
    for (const p of curateForStay(HOTELS.puerto_plata, 2)) expect(p.driveMinutes, p.title).toBeNull()
    // Two made-up tours priced the same from any pickup, not by area, at made-up sites (test): one in Santiago,
    // outside the region, about 38 minutes from Puerto Plata's point; one in Punta Cana, about 275, past the drive
    // ceiling. (Neither site is in the drive table, so the planner takes straight-line km at 60 km/h.)
    const base = tour('Cable Car to Mount Isabel de Torres')
    const nearby: Experience = { ...base, id: 961, title: 'Santiago Sampler (test)', destination: 'Santiago', pricing: { mode: 'per_person', baseRate: 80, tierMax: 12, extraPerPerson: 80 } }
    const far: Experience = { ...nearby, id: 962, title: 'Punta Cana Sampler (test)', destination: 'Punta Cana' }
    vi.resetModules()
    vi.doMock('@/lib/drive-points', async (orig) => {
      const real = await orig<typeof import('@/lib/drive-points')>()
      const site = (destination: string, lat: number, lng: number) => ({ destination, name: destination, lat, lng, source: 'made up for this test' })
      return { ...real, TOUR_SITES: { ...real.TOUR_SITES, 961: site('Santiago', 19.4508, -70.6946), 962: site('Punta Cana', 18.582, -68.4055) } }
    })
    try {
      const { curateForStay: curate } = await import('../../lib/tour-upsell')
      const picks = curate(PLACED, 2, [nearby, far])
      expect(picks.map((p) => p.id)).toEqual([961])
      expect(picks[0].doorToDoor).toBeNull()
      expect(picks[0].driveMinutes).toBeGreaterThan(0)
      expect(picks[0].driveMinutes!).toBeLessThanOrEqual(UPSELL_MAX_DRIVE_MIN)
      // Priced for the guest's own region, the far one is offered: it picks up at their hotel.
      expect(curate(PLACED, 2, [{ ...far, pricing: { ...far.pricing, zoneRates: { puerto_plata: 80 } } }]).map((p) => p.id)).toEqual([962])
      // Not sold from the guest's region: not offered, however near. The catalogue has one region, so this one is
      // priced only for a made-up second region (test).
      const elsewhere = { test_zone: 80 } as TourPricing['zoneRates']
      expect(curate(PLACED, 2, [{ ...nearby, pricing: { ...nearby.pricing, zoneRates: elsewhere } }])).toEqual([])
    } finally {
      vi.doUnmock('@/lib/drive-points')
      vi.resetModules()
    }
  })

  test('unknown hotel, packages', () => {
    expect(curateForStay('Somewhere Nobody Has Heard Of', 2)).toEqual([])
    expect(curateForStay(null, 2)).toEqual([])
    // A Bávaro resort is in no tour region since Dec 10 2026 (every tour picks up on the north coast): nothing.
    expect(curateForStay('Barceló Bávaro Palace', 2)).toEqual([])
    // A made-up package (test; the Dominican catalogue has none), as short as the region's shortest and first by
    // name, is never offered, though the same day sold as a single would be.
    const pkg: Experience = { ...tour('Puerto Plata City Tour'), id: 971, title: 'A City Tour + Cable Car Day (test)', kind: 'package', includes: [106, 109], duration: '2 hrs' }
    const picks = curateForStay(HOTELS.puerto_plata, 2, [...experiences, pkg])
    expect(picks.length).toBeGreaterThan(0)
    for (const p of picks) expect(experiences.find((e) => e.id === p.id)?.kind, p.title).toBe('single')
    expect(curateForStay(HOTELS.puerto_plata, 2, [...experiences, { ...pkg, kind: 'single' }]).map((p) => p.id)).toContain(971)
  })

  test('every email photo is light enough for a phone inbox (100KB or less, 4:3, at least the 600px the email shows)', async () => {
    const { readFileSync, statSync } = await import('node:fs')
    // The email shows each tour's own photo, cut for email (public/media/partners/lasanc/email-tours/<slug>.jpg),
    // and every cut is listed with the partner's media, so the deploy guard holds it until permission is granted.
    const listed = new Set((JSON.parse(readFileSync('lib/partner-media.json', 'utf8')).files as { file: string }[]).map((f) => f.file))
    for (const hotel of Object.values(HOTELS)) for (const p of curateForStay(hotel, 2)) expect(p.emailImage, p.title).toBe(`/media/partners/lasanc/email-tours/${p.slug}.jpg`)
    for (const e of experiences.filter((x) => x.kind === 'single')) {
      const path = `public/media/partners/lasanc/email-tours/${slugify(e.title)}.jpg`
      expect(listed.has(path.replace(/^public/, '')), `${path} is listed in lib/partner-media.json`).toBe(true)
      expect(path, e.title).toMatch(/\.jpe?g$/)
      expect(statSync(path).size, path).toBeLessThanOrEqual(100 * 1024)
      // JPEG SOF0/SOF2 marker: height then width, big-endian.
      const buf = readFileSync(path)
      let i = 2, w = 0, h = 0
      while (i < buf.length) {
        const marker = buf[i + 1], len = buf.readUInt16BE(i + 2)
        if (marker === 0xc0 || marker === 0xc2) { h = buf.readUInt16BE(i + 5); w = buf.readUInt16BE(i + 7); break }
        i += 2 + len
      }
      expect(w, path).toBeGreaterThanOrEqual(600)
      expect(Math.abs(w / h - 4 / 3), path).toBeLessThan(0.01)
    }
  })

  test('every single tour has its email photo on disk', async () => {
    const { existsSync } = await import('node:fs')
    const missing = experiences.filter((e) => e.kind === 'single').map((e) => `public${e.image}`).filter((f) => !existsSync(f))
    expect(missing).toEqual([])
  })
})

describe('planUpsell and the food tip', () => {
  test('returns everything the email needs', () => {
    const r = planUpsell(booking(), DUE, { hasTour: false })
    if (!('plan' in r)) throw new Error('unexpected skip')
    expect(r.plan).toMatchObject({ email: 'taylor.guest@example.com', firstName: 'Taylor', hotel: 'Cofresí Palm Beach & Spa Resort', town: 'Puerto Plata', party: 2, freeDays: 6, tourDay: '2027-02-11', youngest: null })
    expect(r.plan.picks).toHaveLength(UPSELL_PICKS)
    // No food stops yet in the Dominican Republic (lib/eats is empty), so no tip.
    expect(r.plan.eat).toBeNull()
  })

  test('passes the skip reason straight through', () => {
    expect(planUpsell(booking(), DUE, { hasTour: true })).toEqual({ skipped: 'already_has_tour' })
    expect(planUpsell(booking(), DUE - 30 * DAY, { hasTour: false })).toEqual({ skipped: 'too_early' })
    // A ride to a Bávaro resort: no tour is sold there since Dec 10 2026, so there is nothing to offer.
    expect(planUpsell(booking({}, { hotel: 'Barceló Bávaro Palace' }), DUE, { hasTour: false })).toEqual({ skipped: 'nothing_nearby' })
  })

  test('the food tip is deterministic and carries no price or rating', async () => {
    // Made-up stops (test; the Dominican list is empty): two in Puerto Plata with no door of their own, so timed from
    // the town's point, and one at a made-up door on Santo Domingo's Malecón, about 166 minutes away.
    const eats: Eat[] = [
      { name: 'Coconut Shack', town: 'Puerto Plata', parish: 'Puerto Plata', knownFor: 'fried fish', image: '', mapsQuery: 'Coconut Shack Puerto Plata', description: 'A made-up stop.' },
      { name: 'Beach Grill', town: 'Puerto Plata', parish: 'Puerto Plata', knownFor: 'lobster', image: '', mapsQuery: 'Beach Grill Puerto Plata', description: 'A made-up stop.' },
      { name: 'Malecón Grill', town: 'Santo Domingo', parish: 'Distrito Nacional', knownFor: 'mofongo', image: '', mapsQuery: 'Malecón Grill Santo Domingo', description: 'A made-up stop.' },
    ]
    // No hotel, or the real list (empty): no tip.
    expect(curateEatForStay(null, eats)).toBeNull()
    expect(curateEatForStay(PLACED)).toBeNull()
    vi.resetModules()
    vi.doMock('@/lib/drive-points', async (orig) => ({
      ...(await orig<typeof import('@/lib/drive-points')>()),
      STOP_VENUES: { 'Malecón Grill': { town: 'Santo Domingo', lat: 18.4861, lng: -69.9312, source: 'made up for this test' } },
    }))
    try {
      const { curateEatForStay: eatFor } = await import('../../lib/tour-upsell')
      const { minutesBetween, placePoint, stopPoint } = await import('../../lib/drive-times')
      // A hotel the drive table places at the town: the two stops there are equally near, and the name breaks the tie.
      const runs = Array.from({ length: 5 }, () => eatFor(PLACED, eats)!.name)
      expect(new Set(runs).size).toBe(1)
      const eat = eatFor(PLACED, eats)!
      expect(eat.name).toBe('Beach Grill')
      expect(Object.keys(eat)).not.toContain('total')
      expect(Object.keys(eat)).not.toContain('rating')
      expect(eat.mapsUrl).toMatch(/^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=/)
      // Nothing within the drive: no tip.
      expect(minutesBetween(placePoint(PLACED), stopPoint(eats[2]))).toBeGreaterThan(UPSELL_MAX_DRIVE_MIN)
      expect(eatFor(PLACED, eats.slice(2))).toBeNull()
    } finally {
      vi.doUnmock('@/lib/drive-points')
      vi.resetModules()
    }
  })
})

describe('the email', async () => {
  const { upsellProps, bookLink, doorToDoorLabel, agesLabel } = await import('../../lib/email/tour-upsell')
  const TourUpsell = (await import('../../emails/TourUpsell')).default
  const { upsellSubject, upsellHeadline, upsellPreheader, partyPhrase } = await import('../../emails/TourUpsell')
  const plan = (() => { const r = planUpsell(booking(), DUE, { hasTour: false }); if (!('plan' in r)) throw new Error('skip'); return r.plan })()
  const props = upsellProps(plan, { unsubscribeUrl: 'https://mapltoursdr.com/api/trip-tips/unsubscribe?e=x&t=y', postalAddress: null })
  const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

  test('each button opens checkout with the tour, day, party and pickup filled in', () => {
    const u = new URL(bookLink('monkey-park-and-plantation', plan))
    expect(u.origin + u.pathname).toBe(`${SITE_ORIGIN}/book`)
    // The hotel's accent and its "&" come back whole.
    expect(Object.fromEntries(u.searchParams)).toMatchObject({ tour: 'monkey-park-and-plantation', guests: '2', date: '2027-02-11', hotel: 'Cofresí Palm Beach & Spa Resort', utm_campaign: 'tour_upsell', utm_medium: 'lifecycle' })
    for (const p of props.picks) expect(p.bookUrl).toMatch(new RegExp(`^${escaped(SITE_ORIGIN)}/book\\?tour=`))
  })

  test('a card is marked the shortest day out only when it alone is the shortest', () => {
    // A north coast couple's three are 2, 2 and 3 hours, hotel to hotel (the region's shortest days). Two are
    // equally short, so neither is marked: until Dec 10 2026 the first was, beside a second as short.
    expect(props.picks.map((p) => p.duration)).toEqual(['2 hrs', '2 hrs', '3 hrs'])
    expect(props.picks.filter((p) => p.shortest)).toHaveLength(0)
    // Three equal days: none is shorter, so none is marked. Marking one of three equal days would mislead. (The
    // region's 4-hour days, from the catalogue cut to them.)
    const equal = upsellProps({ ...plan, picks: curateForStay(HOTELS.puerto_plata, plan.party, experiences.filter((e) => e.duration === '4 hrs')) }, { unsubscribeUrl: 'https://mapltoursdr.com/x', postalAddress: null })
    expect(equal.picks.map((p) => p.duration)).toEqual(['4 hrs', '4 hrs', '4 hrs'])
    expect(equal.picks.filter((p) => p.shortest)).toHaveLength(0)
    // A family with a three-year-old starts with a 3-hour day (the buggy ride), then two of 4: exactly that one is marked.
    const family = upsellProps({ ...plan, picks: curateForStay(HOTELS.puerto_plata, plan.party, experiences, { youngest: 3 }) }, { unsubscribeUrl: 'https://mapltoursdr.com/x', postalAddress: null })
    expect(family.picks.map((p) => p.duration)).toEqual(['3 hrs', '4 hrs', '4 hrs'])
    expect(family.picks.filter((p) => p.shortest)).toHaveLength(1)
    expect(family.picks[0].shortest).toBe(true)
  })

  test('the words: subject, headline, preheader, party', () => {
    // 40 characters, all an iPhone inbox line shows, so the name stays.
    expect(upsellSubject(props)).toBe('Taylor, your 6 free days in Puerto Plata')
    expect(upsellSubject({ ...props, firstName: null })).toBe('Your 6 free days in Puerto Plata')
    expect(upsellSubject({ ...props, freeDays: 1 })).toBe('Taylor, your free day in Puerto Plata')
    expect(upsellSubject({ ...props, freeDays: 0 })).toBe('Taylor, what to do near Puerto Plata')
    expect(upsellSubject({ ...props, freeDays: null, firstName: null })).toBe('What to do near Puerto Plata')
    for (const s of [upsellSubject(props), upsellPreheader(props)]) {
      expect(s).not.toMatch(/[–—!]|days out|don't miss|hurry|sale|deal|off\b|%|\$/i)
    }
    expect(upsellHeadline(props)).toBe('6 free days in Puerto Plata. Three good ways to spend one.')
    expect(upsellHeadline({ ...props, freeDays: 0 })).toBe('Three good tours near Puerto Plata')
    expect(upsellHeadline({ ...props, picks: props.picks.slice(0, 1) })).toBe('6 free days in Puerto Plata. A good way to spend one.')
    expect(upsellPreheader(props)).toBe('Three tours that fit your trip, priced for both of you with hotel pickup.')
    expect(upsellPreheader({ ...props, party: 1, picks: props.picks.slice(0, 1) })).toBe('One tour that fits your trip, priced for you with hotel pickup.')
    expect([partyPhrase(1), partyPhrase(2), partyPhrase(4)]).toEqual(['you', 'both of you', 'all 4 of you'])
    expect(doorToDoorLabel({ lo: 3, hi: 3 })).toBe('About 3 hours door to door')
    expect(doorToDoorLabel({ lo: 3.5, hi: 4 })).toBe('3.5 to 4 hours door to door')
    expect([agesLabel('All ages'), agesLabel('8 and up'), agesLabel(null)]).toEqual(['All ages', 'Ages 8 and up', null])
  })

  test('the subject fits an iPhone inbox line for ordinary names, even with the longest town', () => {
    const longest = Object.values(ZONE_TOWN).reduce((a, b) => (b.length > a.length ? b : a))
    expect(upsellSubject({ ...props, firstName: 'Jerome', town: longest, freeDays: 12 }).length).toBeLessThanOrEqual(40)
  })

  test('renders with real prices, the stop link, alt text, and none of the banned words', async () => {
    const html = await render(TourUpsell(props))
    const text = await render(TourUpsell(props), { plainText: true })
    for (const p of props.picks) {
      expect(html).toContain(`$${p.total}`)
      expect(html).toContain(`alt="${p.title.replace(/&/g, '&amp;').replace(/'/g, '&#x27;')}"`)
    }
    expect(html).toContain('Book for Thu, Feb 11')
    expect(html).toContain('Stop these emails')
    expect(text).toContain('https://mapltoursdr.com/api/trip-tips/unsubscribe?e=x&t=y')
    const words = text.replace(/https?:\/\/\S+/g, '')
    expect(words).not.toMatch(/[–—]/)
    expect(words).not.toMatch(/MAPL Tours(?! Dominican Republic)/)
    expect(words).not.toMatch(/collect|only \d+ left|hurry|limited time/i)
    expect(words).not.toMatch(/Jamaica/)
  })

  test('the template states no tour, parish or province count it cannot back', async () => {
    const { readFileSync } = await import('node:fs')
    const src = readFileSync('emails/TourUpsell.tsx', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/^\s*\*.*$/gm, '')
    expect(src).not.toMatch(/seven parishes/i)
    expect(src).not.toMatch(/\d+\s+(tours|parishes|provinces|regions)/i)
  })
})

describe('the send', async () => {
  const { sendTourUpsell } = await import('../../lib/email/tour-upsell')

  function fakeSvc(opts: { tours?: unknown[]; tips?: unknown[]; claim?: boolean; tipsError?: boolean } = {}) {
    const rpcCalls: Array<{ name: string; args: Record<string, unknown> }> = []
    const table = (rows: unknown[], err = false) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const q: any = {}
      for (const m of ['select', 'eq', 'ilike', 'in', 'gte']) q[m] = () => q
      q.limit = () => Promise.resolve(err ? { data: null, error: { message: 'down' } } : { data: rows, error: null })
      return q
    }
    return {
      rpcCalls,
      from: (t: string) => (t === 'trip_tips_log' ? table(opts.tips ?? [], opts.tipsError) : table(opts.tours ?? [])),
      rpc: async (name: string, args: Record<string, unknown>) => {
        rpcCalls.push({ name, args })
        return { data: opts.claim === false ? [] : [{ id: 'row' }] }
      },
    }
  }
  const contact = (status: number, body: unknown = {}) => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch
  const deps = (over: Record<string, unknown> = {}) => ({ now: DUE, resendKey: 'rk', stopSecret: 's'.repeat(32), fetchImpl: contact(404), ...over })

  beforeEach(() => { sent.calls.length = 0; sent.ok = true })

  test('sends once: claims, then mails with the stop headers and an idempotency key', async () => {
    const svc = fakeSvc()
    const r = await sendTourUpsell(svc, booking(), deps())
    expect(r).toMatchObject({ ok: true, sentTo: 't***@example.com' })
    expect(svc.rpcCalls[0].args.p_patch).toHaveProperty(UPSELL_STAMP_KEY)
    expect(svc.rpcCalls[0].args.p_only_if_absent).toBe(UPSELL_STAMP_KEY)
    expect(sent.calls).toHaveLength(1)
    const mail = sent.calls[0] as { to: string; from: string; replyTo: string; headers: Record<string, string>; idempotencyKey: string; subject: string }
    expect(mail.to).toBe('taylor.guest@example.com')
    expect(mail.from).toBe(`${BRAND} <${CONTACT_EMAIL}>`)
    expect(mail.replyTo).toBe(CONTACT_EMAIL)
    expect(mail.headers['List-Unsubscribe']).toMatch(/^<https:\/\/mapltoursdr\.com\/api\/trip-tips\/unsubscribe\?e=.+&t=.+>, <mailto:contact@mapltoursdr\.com\?subject=stop>$/)
    expect(mail.headers['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click')
    expect(mail.idempotencyKey).toBe(`tour-upsell:${booking().id}`)
  })

  test('a dry run checks everything and writes nothing', async () => {
    const svc = fakeSvc()
    const r = await sendTourUpsell(svc, booking(), deps({ dry: true }))
    expect(r).toMatchObject({ ok: true, sentTo: 't***@example.com' })
    expect(svc.rpcCalls).toHaveLength(0)
    expect(sent.calls).toHaveLength(0)
  })

  test.each([
    ['a tour already bought', { tours: [{ id: 't' }] }, {}, 'already_has_tour'],
    ['a tip in the last week', { tips: [{ status: 'sent', sent_at: new Date(DUE - 2 * DAY).toISOString(), created_at: new Date(DUE - 2 * DAY).toISOString() }] }, {}, 'tip_recent'],
    ['the tips ledger unreadable', { tipsError: true }, {}, 'tip_recent'],
    ['stopped in Resend', {}, { fetchImpl: contact(200, { unsubscribed: true }) }, 'unsubscribed'],
    ['Resend unreadable', {}, { fetchImpl: contact(500) }, 'contact_check_failed'],
    ['no stop secret', {}, { stopSecret: '' }, 'no_unsubscribe_link'],
    ['claimed by another run', { claim: false }, {}, 'claimed_elsewhere'],
  ])('sends nothing when %s', async (_name, svcOpts, depOver, reason) => {
    const svc = fakeSvc(svcOpts as never)
    const r = await sendTourUpsell(svc, booking(), deps(depOver))
    expect(r.ok).toBe(false)
    expect(r.skipped).toBe(reason)
    expect(sent.calls).toHaveLength(0)
  })

  test('an old tip does not hold it, and a still-subscribed contact is fine', async () => {
    const svc = fakeSvc({ tips: [{ status: 'sent', sent_at: new Date(DUE - 10 * DAY).toISOString(), created_at: new Date(DUE - 10 * DAY).toISOString() }] })
    expect((await sendTourUpsell(svc, booking(), deps({ fetchImpl: contact(200, { unsubscribed: false }) }))).ok).toBe(true)
  })

  test('a refused send releases the claim so a later run retries', async () => {
    sent.ok = false
    const svc = fakeSvc()
    const r = await sendTourUpsell(svc, booking(), deps())
    expect(r).toMatchObject({ ok: false, error: 'refused' })
    expect(svc.rpcCalls.map((c) => c.args.p_remove ?? null)).toEqual([null, [UPSELL_STAMP_KEY]])
  })

  test.each([
    ['an accessibility need', 'Folding wheelchair and two suitcases', 'accessibility_need'],
    ['a baby', 'We are bringing our 9 month old', 'baby_in_party'],
    ['a child', 'Our two teens are coming', 'child_in_party'],
  ])('%s: no email to the guest and none about them, nothing claimed', async (_name, note, reason) => {
    const svc = fakeSvc()
    const r = await sendTourUpsell(svc, booking({ special_requests: note }), deps())
    expect(r).toMatchObject({ ok: false, skipped: reason })
    expect(sent.calls).toHaveLength(0)
    expect(svc.rpcCalls).toHaveLength(0)
  })

  test('a party of one: no email, nothing claimed', async () => {
    const svc = fakeSvc()
    const r = await sendTourUpsell(svc, booking({}, { passengers: 1 }), deps())
    expect(r).toMatchObject({ ok: false, skipped: 'solo_party' })
    expect(sent.calls).toHaveLength(0)
    expect(svc.rpcCalls).toHaveLength(0)
  })
})

test('the stamp filter is derived from the key, never hand written', () => {
  expect(UPSELL_STAMP_FILTER).toBe(`dispatch->${UPSELL_STAMP_KEY}`)
})

test('a run stops before Netlify cuts it off', () => {
  expect(upsellRunOverBudget(0, 0)).toBe(false)
  expect(upsellRunOverBudget(12, 0)).toBe(true)
  expect(upsellRunOverBudget(0, 7_000)).toBe(true)
})
