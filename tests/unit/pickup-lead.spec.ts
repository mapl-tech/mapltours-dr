import { describe, test, expect } from 'vitest'
import {
  AIRPORT_TIME_MIN, MIN_PICKUP_LEAD_MIN, leadHoursText, leadWords, pickupLeadForDrive,
} from '../../lib/booking-window'
import { DESTINATIONS, ZONES, pickupLeadMinFor, zonePickupLeadMin, type TransferZone } from '../../lib/airport-transfers'
import { TRANSFER_FAQS } from '../../lib/airport-transfers-content'
import { PICKUP_RULE, pickupRuleFor } from '../../lib/webmcp-tools'
import card from '../../lib/ride-card.json'
import cardMeta from '../../lib/ride-card.meta.json'

/**
 * Every zone's lead, worked out by hand from the sample card of Dec 10 2026:
 * max(210, the top of the zone's published range + 150).
 */
const LEADS: Record<string, number> = {
  'POP:puerto-plata': 210, 'STI:puerto-plata': 225, 'SDQ:puerto-plata': 360, 'PUJ:puerto-plata': 480,
  'POP:playa-dorada': 210, 'STI:playa-dorada': 225, 'SDQ:playa-dorada': 360, 'PUJ:playa-dorada': 480,
  'POP:cofresi': 210, 'STI:cofresi': 230, 'SDQ:cofresi': 360, 'PUJ:cofresi': 480,
  'POP:maimon': 210, 'STI:maimon': 225, 'SDQ:maimon': 360, 'PUJ:maimon': 480,
  'POP:sosua': 210, 'STI:sosua': 235, 'SDQ:sosua': 360, 'PUJ:sosua': 480,
  'POP:cabarete': 210, 'STI:cabarete': 225, 'SDQ:cabarete': 360, 'PUJ:cabarete': 480,
}

/**
 * The suggested hotel pickup for the flight home allows for the drive. Owner
 * of MAPL Tours Jamaica, Nov 29 2026, asked whether it should ("Ocho Rios is
 * about 1 hr 50 min from MBJ, so those guests reach the airport with under 2
 * hours to spare"): "Allow for the drive". The rule is 3½ hours, or the
 * zone's drive plus 2½ hours when that is longer. Here a zone is an airport
 * and an area, so the same resort has a lead per airport it is sold from.
 */

/**
 * The range a zone's `duration` shows guests, in minutes: "10–15 min from POP"
 * is [10, 15], "3–3½ hrs from SDQ" is [180, 210], "About 25 min from POP" is
 * [25, 25]. Anything else is unreadable, and fails the test that reads it.
 */
function rangeOf(duration: string): { lo: number; hi: number; airport: string } {
  const m = /^(?:About ([\d½]+)|([\d½]+)–([\d½]+)) (min|hrs) from (POP|STI|SDQ|PUJ)$/.exec(duration)
  if (!m) throw new Error(`unreadable duration "${duration}"`)
  const num = (s: string) => (s.endsWith('½') ? Number(s.slice(0, -1) || '0') + 0.5 : Number(s))
  const unit = m[4] === 'min' ? 1 : 60
  return { lo: num(m[1] ?? m[2]) * unit, hi: num(m[1] ?? m[3]) * unit, airport: m[5] }
}

describe('pickupLeadForDrive: the drive plus 2½ hours, never under 3½', () => {
  test('3½ hours for an hour or less of driving, more beyond it', () => {
    expect(MIN_PICKUP_LEAD_MIN).toBe(210)
    expect(AIRPORT_TIME_MIN).toBe(150)
    expect(pickupLeadForDrive(0)).toBe(210)
    expect(pickupLeadForDrive(60)).toBe(210)
    expect(pickupLeadForDrive(61)).toBe(211)
    expect(pickupLeadForDrive(90)).toBe(240)
    expect(pickupLeadForDrive(120)).toBe(270)
  })
  test('an unknown or nonsense drive gets 3½ hours', () => {
    for (const v of [null, undefined, Number.NaN, Number.POSITIVE_INFINITY, -5]) expect(pickupLeadForDrive(v as number)).toBe(210)
  })
})

describe('zonePickupLeadMin: by the drive the rate card shows guests', () => {
  test('the published ranges read the way guests read them', () => {
    expect(rangeOf('10–15 min from POP')).toEqual({ lo: 10, hi: 15, airport: 'POP' })
    expect(rangeOf('80–85 min from STI')).toEqual({ lo: 80, hi: 85, airport: 'STI' })
    expect(rangeOf('3–3½ hrs from SDQ')).toEqual({ lo: 180, hi: 210, airport: 'SDQ' })
    expect(rangeOf('5–5½ hrs from PUJ')).toEqual({ lo: 300, hi: 330, airport: 'PUJ' })
    expect(rangeOf('About 5½ hrs from PUJ')).toEqual({ lo: 330, hi: 330, airport: 'PUJ' })
    expect(rangeOf('About 25 min from POP')).toEqual({ lo: 25, hi: 25, airport: 'POP' })
    expect(() => rangeOf('25 to 35 minutes')).toThrow(/unreadable/)
  })

  test('each zone\'s driveMaxMin is the top of its published range, and the range names the zone\'s own airport', () => {
    for (const z of Object.keys(ZONES) as TransferZone[]) {
      const r = rangeOf(ZONES[z].duration)
      expect(ZONES[z].driveMaxMin, z).toBe(r.hi)
      expect(r.lo, z).toBeLessThanOrEqual(r.hi)
      expect(r.airport, z).toBe(ZONES[z].airport)
    }
  })

  test('every zone\'s lead, worked out by hand: 3½ hours, or the top of its range plus 2½ hours', () => {
    const got = Object.fromEntries((Object.keys(ZONES) as TransferZone[]).map((z) => [z, zonePickupLeadMin(z)]))
    expect(got).toEqual(LEADS)
    for (const z of Object.keys(ZONES) as TransferZone[]) {
      expect(zonePickupLeadMin(z), z).toBe(Math.max(210, ZONES[z].driveMaxMin + 150))
    }
  })

  test('anything else is 3½ hours, prototype keys included', () => {
    // A zone stored before Dec 10 2026 ('PUJ:bavaro', 'LRM:bayahibe') is no longer on the card either.
    for (const z of [null, undefined, '', 'F', 'a', 'constructor', '__proto__', 'toString', 5, 'POP', 'sosua', 'pop:sosua', 'POP:nowhere', 'POP:bavaro', 'PUJ:bavaro', 'LRM:bayahibe']) {
      expect(zonePickupLeadMin(z)).toBe(210)
    }
  })

  test('every hotel on the rate card takes its zone\'s lead, a resort one lead per airport, and an unknown id 3½ hours', () => {
    for (const d of DESTINATIONS) expect(pickupLeadMinFor(d.id), d.id).toBe(zonePickupLeadMin(d.zone))
    expect(pickupLeadMinFor('puj-senator-puerto-plata-spa-resort')).toBe(480)
    // Casa Marina Beach & Reef, Sosúa, flying home from four airports.
    expect(pickupLeadMinFor('pop-casa-marina-beach-and-reef')).toBe(210)
    expect(pickupLeadMinFor('sti-casa-marina-beach-and-reef')).toBe(235)
    expect(pickupLeadMinFor('sdq-casa-marina-beach-and-reef')).toBe(360)
    expect(pickupLeadMinFor('puj-casa-marina-beach-and-reef')).toBe(480)
    expect(pickupLeadMinFor('no-such-hotel')).toBe(210)
    // A ride row from before Dec 10 2026, off the card since.
    expect(pickupLeadMinFor('puj-barcelo-bavaro-palace')).toBe(210)
    expect(pickupLeadMinFor(undefined)).toBe(210)
  })

  test('the routed drive behind each zone (the card\'s median, OSRM over OpenStreetMap roads) sits inside the range it shows guests', () => {
    // The card's own provenance (scripts/build-ride-card.mts): each zone's
    // range runs from its shortest to its longest routed drive to the area's
    // hotels, rounded out to the five minutes (or half hour), and driveMin is
    // the median of those drives, which the sample rate is priced from.
    expect(cardMeta.source.engine).toMatch(/^OSRM /)
    expect(cardMeta.about).toMatch(/OpenStreetMap contributors, ODbL/)
    expect(card.zones.length).toBe(Object.keys(ZONES).length)
    for (const z of card.zones) {
      const r = rangeOf(z.duration)
      expect(z.driveMin, z.code).toBeGreaterThanOrEqual(r.lo)
      expect(z.driveMin, z.code).toBeLessThanOrEqual(r.hi)
      expect(z.driveMaxMin, z.code).toBe(ZONES[z.code].driveMaxMin)
    }
  })
})

describe('the words', () => {
  test('for guests: 3½ hours, 4 hours, 4½ hours', () => {
    expect(leadHoursText(210)).toBe('3½ hours')
    expect(leadHoursText(240)).toBe('4 hours')
    expect(leadHoursText(270)).toBe('4½ hours')
    expect(leadHoursText(150)).toBe('2½ hours')
    expect(leadHoursText(60)).toBe('1 hour')
    expect(leadHoursText(225)).toBe('3 hours 45 minutes')
  })
  test('for agents: whole words', () => {
    expect(leadWords(210)).toBe('3 hours 30 minutes')
    expect(leadWords(240)).toBe('4 hours')
    expect(leadWords(270)).toBe('4 hours 30 minutes')
  })
  test('the transfers FAQ says the whole rule, read from the zones (each area from its own airport)', () => {
    const faq = TRANSFER_FAQS.find((f) => f.q === 'How do we set the pickup for our flight home?')
    // Each area from its own airport, Puerto Plata's: every north-coast area is under an hour from it, so one lead
    // covers them all (Dec 10 2026), and no area is named. A ride home from a farther airport is the guest's choice,
    // and checkout shows that ride's own lead. No waiting time is promised until our ride partner confirms one.
    expect((Object.keys(ZONES) as TransferZone[]).filter((z) => ZONES[z].home).map((z) => zonePickupLeadMin(z))).toEqual([210, 210, 210, 210, 210, 210])
    expect(faq?.a).toContain('we suggest a hotel pickup that leaves time for the drive and 2½ hours at the airport: 3½ hours before the flight. You can change it. Be checked out and in the lobby at that time.')
    expect(faq?.a).not.toMatch(/waits ten minutes/)
    expect(faq?.a).not.toMatch(/—/)
  })
  test('agents read the same rule: the shortest lead, up to the longest, and where to get one hotel\'s own', () => {
    // Before an assistant knows the hotel it is told this (get_booking_terms,
    // check_transfer_timing without a destination). A zone is an airport and an
    // area, so one area has a lead per airport; the rule names none of them and
    // sends the assistant to the tools that give one hotel's own pickup time.
    // Both figures are read from the code, as the rule reads them, and held to
    // the leads worked out by hand above.
    const longest = Math.max(MIN_PICKUP_LEAD_MIN, ...(Object.keys(ZONES) as TransferZone[]).map((z) => zonePickupLeadMin(z)))
    expect(longest).toBe(Math.max(...Object.values(LEADS)))
    expect(longest).toBe(480) // Any north-coast area from Punta Cana, 5–5½ hrs.
    expect(PICKUP_RULE).toBe(`hotel pickup for the flight home is ${leadWords(MIN_PICKUP_LEAD_MIN)} before the flight departs, or more for a hotel far from its airport (up to ${leadWords(longest)}); check_transfer_timing with a destination, or get_transfer_quote, gives that hotel's own pickup time`)
    expect(PICKUP_RULE).toContain('is 3 hours 30 minutes before the flight departs')
    expect(PICKUP_RULE).toContain('(up to 8 hours)')
    expect(PICKUP_RULE).not.toMatch(/[–—]/)
    // One hotel's own rule is its row's lead: the same resort from four airports.
    expect(pickupRuleFor({ id: 'pop-casa-marina-beach-and-reef', name: 'Casa Marina Beach & Reef' }))
      .toBe('hotel pickup for the flight home from Casa Marina Beach & Reef is 3 hours 30 minutes before the flight departs')
    expect(pickupRuleFor({ id: 'sti-casa-marina-beach-and-reef', name: 'Casa Marina Beach & Reef' }))
      .toBe('hotel pickup for the flight home from Casa Marina Beach & Reef is 3 hours 55 minutes before the flight departs')
    expect(pickupRuleFor({ id: 'sdq-casa-marina-beach-and-reef', name: 'Casa Marina Beach & Reef' }))
      .toBe('hotel pickup for the flight home from Casa Marina Beach & Reef is 6 hours before the flight departs')
    expect(pickupRuleFor({ id: 'puj-casa-marina-beach-and-reef', name: 'Casa Marina Beach & Reef' }))
      .toBe('hotel pickup for the flight home from Casa Marina Beach & Reef is 8 hours before the flight departs')
  })
})
