import { describe, test, expect, afterAll, vi } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import {
  buildTip,
  cruiseTerminal,
  ENTRY_FORM_URL,
  destinationByName,
  destinationsByName,
  fareIsPerAirport,
  stayDestination,
  formatDay,
  formatTime,
  GROUP_INVITE,
  P2_TOUR_IDS,
  PHOTOS,
  PHOTO_WIDTH,
  PRIMARY_MARK,
  REPLY_PROMISE,
  RIDE_PHOTO,
  RIDE_PHOTO_2,
  SITE,
  TIP_TRACK,
  TIPS_MEDIA_BASE,
  TOUR_FALLBACK,
  TOUR_PHOTOS,
  TRIP_TIPS_POSTAL_ADDRESS,
  tourPhoto,
  toursPhoto,
  type BuiltTip,
  type TipContext,
  type TipKey,
} from '../../lib/trip-tips/emails'
import { FACEBOOK_GROUP } from '../../lib/facebook-group'
import { TIP_KEYS, TRACK_KEYS, planPerson, type Track } from '../../lib/trip-tips/plan'
import { isExperienceDateBookable } from '../../lib/booking-window'
import { rideBooking, tourBooking } from './trip-tips-fakes'
import { DESTINATIONS, MAX_TRANSFER_PASSENGERS, ZONES, getTransferPrice, zonePriceRange, type TransferDestination, type TransferZone } from '../../lib/airport-transfers'
import { AIRPORTS, AIRPORT_CODES } from '../../lib/airports'
import { experiences, tourPrice } from '../../lib/experiences'
import { TOUR_ZONE_LABEL, TOUR_ZONE_OF_AREA } from '../../lib/tour-zones'
import { PICKUP_PLACES } from '../../components/checkout/one-page/pickup-places'
import { POPUP_CODE, POPUP_PERCENT } from '../../lib/coupon-popup'
import { ADMIN_CHARGE_RATE } from '../../lib/refund-pricing'
import partnerMedia from '../../lib/partner-media.json'

/**
 * This site has no guests' Facebook group yet (lib/facebook-group: null), so no tip invites to one
 * (pinned below, against the real module). The invitation's code path is held here with a made-up
 * group, switchable per test.
 */
const fb = vi.hoisted(() => ({ group: { url: 'https://www.facebook.com/groups/test-guests-group', name: 'Test guests group' } as { url: string; name: string } | null }))
vi.mock('../../lib/facebook-group', () => ({ get FACEBOOK_GROUP() { return fb.group } }))

/*
 * The trip tips content, held to the site's own data. Every number in an
 * email must be one the site's pricing functions produce for that guest;
 * every tip carries one red button, the unsubscribe link and at least one
 * photo from the site, and no mailing address while the owner wants none;
 * nothing states a claim the fact base rules out. Fixtures are
 * fictional people on real rate-card hotels and catalogue tours: since Dec 10
 * 2026 our one partner's, on the north coast (private tours from Puerto
 * Plata, rides from four airports).
 */

const UNSUB = 'https://mapltoursdr.com/api/trip-tips/unsubscribe?e=guest%40example.com&t=abc123'
const base = { unsubscribeUrl: UNSUB }

const FIXTURES: Record<Track, TipContext[]> = {
  PROSPECT: [
    { ...base, track: 'PROSPECT', firstName: 'Maya' },
    { ...base, track: 'PROSPECT' },
  ],
  RIDE: [
    {
      ...base,
      track: 'RIDE',
      firstName: 'Jordan',
      hotel: 'VH Gran Ventana Beach Resort',
      zone: 'POP:playa-dorada',
      arrival: { date: '2026-11-14', time: '13:40', flight: 'dl 1234' },
      departure: { date: '2026-11-21', time: '09:15', flight: 'DL 1235' },
      passengers: 2,
    },
    // Landing at Santiago, the second airport the card sells rides from.
    { ...base, track: 'RIDE', hotel: 'Casa Marina Beach & Reef', zone: 'STI:sosua', arrival: { date: '2027-03-01', time: '00:05', flight: null }, departure: null, passengers: 6 },
    // The least a RIDE tip can know: the landing day.
    { ...base, track: 'RIDE', arrival: { date: '2027-03-02', time: '', flight: null } },
  ],
  TOUR: [
    {
      ...base,
      track: 'TOUR',
      firstName: 'Priya',
      // A TOUR booking stores no zone (plan.ts tripFacts), and every hotel on the card is sold from all
      // four airports: its fare from each, never the first row by name. Tour 104 picks up there.
      hotel: 'Casa Marina Beach & Reef',
      tours: [{ title: 'Damajagua Falls: Climb, Jump & Slide', date: '2026-12-03', experienceId: 104, travelers: 3 }],
      passengers: 3,
    },
    {
      ...base,
      track: 'TOUR',
      firstName: 'Sam',
      tours: [
        { title: 'Cable Car to Mount Isabel de Torres', date: '2026-12-10', experienceId: 109, travelers: 2 },
        { title: 'Monkey Park & Plantation', date: '2026-12-08', experienceId: 108, travelers: 2 },
      ],
    },
    { ...base, track: 'TOUR', hotel: 'Senator Puerto Plata Spa Resort', tours: [{ title: 'A tour we no longer list', date: '2026-12-12', experienceId: 999, travelers: 9 }], passengers: 9 },
    // A guest off a cruise ship: the tour picks them up at the terminal (the checkout's own place name).
    { ...base, track: 'TOUR', firstName: 'Lee', hotel: 'Amber Cove Cruise Port', tours: [{ title: 'Puerto Plata City Tour + Cable Car', date: '2026-12-12', experienceId: 102, travelers: 2 }], passengers: 2 },
    // A zone names one row: the builder's exact-fare path (a stored zone would pick it; the planner passes none for a tour).
    { ...base, track: 'TOUR', firstName: 'Kai', hotel: 'Casa Marina Beach & Reef', zone: 'POP:sosua', tours: [{ title: 'Monkey Park & Plantation', date: '2026-12-05', experienceId: 108, travelers: 2 }], passengers: 2 },
  ],
  BOTH: [
    {
      ...base,
      track: 'BOTH',
      firstName: 'Alex',
      hotel: 'VH Gran Ventana Beach Resort',
      zone: 'POP:playa-dorada',
      arrival: { date: '2027-01-09', time: '11:05', flight: 'AA 0987' },
      departure: { date: '2027-01-16', time: '08:30', flight: 'AA 0988' },
      tours: [{ title: 'Cable Car to Mount Isabel de Torres', date: '2027-01-11', experienceId: 109, travelers: 2 }],
      passengers: 2,
    },
    {
      ...base,
      track: 'BOTH',
      hotel: 'Casa Marina Beach & Reef',
      zone: 'STI:sosua',
      arrival: { date: '2027-02-20', time: '16:25', flight: 'WS 2700' },
      tours: [
        { title: 'Damajagua Falls, Zip Line & Lunch', date: '2027-02-24', experienceId: 111, travelers: 4 },
        { title: 'ATV Trail Ride in Puerto Plata', date: '2027-02-22', experienceId: 103, travelers: 4 },
      ],
      passengers: 4,
    },
    // Only the ride HOME (hotel to the airport) and a tour: the planner picks b2 for
    // this guest; r1, r2 and b1 need a landing and refuse it.
    {
      ...base,
      track: 'BOTH',
      firstName: 'Sam',
      hotel: 'Senator Puerto Plata Spa Resort',
      zone: 'POP:maimon',
      arrival: null,
      departure: { date: '2026-11-12', time: '09:15', flight: 'AA 456' },
      tours: [{ title: 'Monkey Park & Plantation', date: '2026-11-08', experienceId: 108, travelers: 2 }],
      passengers: 2,
    },
  ],
}

/** The keys that describe the landing and so need the arrival leg. */
const NEEDS_ARRIVAL: TipKey[] = ['r1_before_you_fly', 'r2_week_before', 'b1_before_you_fly']
const renders = (key: TipKey, ctx: TipContext) => !(NEEDS_ARRIVAL.includes(key) && !ctx.arrival)

type Case = { key: TipKey; ctx: TipContext; i: number; tip: BuiltTip }
const CASES: Case[] = TIP_KEYS.flatMap((key) =>
  FIXTURES[TIP_TRACK[key]].flatMap((ctx, i) => (renders(key, ctx) ? [{ key, ctx, i, tip: buildTip(key, ctx) }] : [])),
)
const name = (c: Case) => `${c.key}#${c.i}`

/** The words a reader sees: tags, comments and the doctype gone, entities decoded. */
const visible = (html: string) =>
  html
    .replace(/<style[\s\S]*?<\/style>/g, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<!doctype[^>]*>/i, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#847;|&zwnj;/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim()

const all = (t: BuiltTip) => [t.subject, t.preheader, t.text, visible(t.html)]
const hrefs = (html: string) => Array.from(html.matchAll(/href="([^"]*)"/g)).map((m) => m[1].replace(/&amp;/g, '&').replace(/&quot;/g, '"'))
const dollars = (s: string) => Array.from(s.matchAll(/\$(\d[\d,]*)/g)).map((m) => Number(m[1].replace(/,/g, '')))
const range = (min: number, max: number) => (min === max ? `$${min}` : `$${min} to $${max}`)
const noDash = (s: string) => s.replace(/\s*[–—]\s*/g, ' to ')
/** "$1,187": a fare as the tips print it, with a thousands comma. */
const money = (n: number) => `$${n.toLocaleString('en-US')}`
/** The reply line as the HTML carries it: "24 hours" held together, so a phone never ends the email on "hours." alone. */
const REPLY_HTML = 'one of us will write back within 24&nbsp;hours.'
/** A source file of this site, its words as a reader gets them: JSX line breaks and &rsquo; undone. */
const sourceWords = (file: string) => readFileSync(join(__dirname, '../..', file), 'utf8').replace(/&rsquo;/g, '’').replace(/\s+/g, ' ')

/**
 * The round-trip fare range of every zone, straight from zonePriceRange (each
 * zone is an airport and an area, so one fare for 1 to 4): the fares every
 * tip leads with (owner, Sept 27 2026: "it should market the round trip").
 */
const ZONE_RANGES = (Object.keys(ZONES) as TransferZone[]).map((z) => ({ z, ...zonePriceRange(z, 'round_trip') }))
const ALL_MIN = Math.min(...ZONE_RANGES.map((r) => r.min))
const ALL_MAX = Math.max(...ZONE_RANGES.map((r) => r.max))
/**
 * The airport table (p1, and t1 for a hotel we cannot price): one row per
 * airport, in the site's order, with the round-trip range over every zone
 * that airport is sold to. Worked out here from the zones, not from the builder.
 */
const AIRPORT_RANGES = AIRPORT_CODES.map((code) => {
  const zs = ZONE_RANGES.filter((r) => ZONES[r.z].airport === code)
  return { code, min: Math.min(...zs.map((r) => r.min)), max: Math.max(...zs.map((r) => r.max)) }
})
/** The cheapest one-way fare on the rate card, the one one-way figure under an airport table; held to getTransferPrice too. */
const ONE_WAY_MIN = Math.min(...(Object.keys(ZONES) as TransferZone[]).map((z) => zonePriceRange(z, 'one_way').min))
const ONE_WAY_LINE = `Only need one way? Fares start at $${ONE_WAY_MIN}.`
/** p2's three: the Damajagua waterfalls, the ATV trail ride, the monkey park. (The cable car up Mount Isabel de Torres was the second until Dec 12 2026, when the cable car's closure paused it.) */
const P2_IDS = [104, 103, 108]
const exp = (id: number) => experiences.find((e) => e.id === id)!
/** The rows a tour guest's pickup place has on the card: one per airport it is sold from, cruise ports left out; the zone, when given, names one. */
const stayRowsFor = (ctx: TipContext): TransferDestination[] => {
  const rows = DESTINATIONS.filter((d) => d.name.toLowerCase() === (ctx.hotel ?? '').trim().toLowerCase() && !/-cruise-port$/.test(d.id))
  const inZone = ctx.zone ? rows.filter((d) => d.zone === ctx.zone) : []
  return inZone.length ? inZone : rows
}

/** Every dollar figure a tip may print for this guest, computed here from the site's functions, not from the builder. */
function allowedDollars(key: TipKey, ctx: TipContext): Set<number> {
  const s = new Set<number>()
  // An airport table: its round-trip ranges, and the one-way line under it.
  const airportTable = () => (AIRPORT_RANGES.forEach((r) => (s.add(r.min), s.add(r.max))), s.add(ONE_WAY_MIN))
  if (key === 'p1_ride_costs') airportTable()
  if (key === 'p1_ride_costs' || key === 'p3_before_you_land') s.add(ALL_MIN)
  if (key === 'p2_tours') P2_IDS.forEach((id) => s.add(tourPrice(exp(id).pricing, 1)))
  if (key === 't1_airport_ride') {
    const rows = stayRowsFor(ctx)
    const party = ctx.passengers ?? ctx.tours?.[0]?.travelers ?? 2
    // A party too big to price online is shown the fare for up to 4, labelled as such.
    const pax = party > 7 ? 1 : party
    if (rows.length && pax >= 1) {
      for (const d of rows) {
        s.add(getTransferPrice(d.id, 'one_way', pax)!)
        s.add(getTransferPrice(d.id, 'round_trip', pax)!)
      }
    } else airportTable()
  }
  return s
}

describe('the ten tips and their tracks', () => {
  test('every key the planner knows has a builder, on the same track', () => {
    expect(Object.keys(TIP_TRACK).sort()).toEqual([...TIP_KEYS].sort())
    for (const [track, keys] of Object.entries(TRACK_KEYS)) for (const k of keys) expect(TIP_TRACK[k], k).toBe(track)
  })

  test('a tip never renders for another track, so a booked guest can never get the code', () => {
    const legs = { arrival: { date: '2026-11-14', time: '13:40', flight: null }, departure: { date: '2026-11-21', time: '09:15', flight: null } }
    for (const key of TIP_KEYS) {
      for (const track of ['PROSPECT', 'RIDE', 'TOUR', 'BOTH'] as const) {
        const ctx = { ...base, track, ...legs }
        if (track === TIP_TRACK[key]) expect(() => buildTip(key, ctx)).not.toThrow()
        else expect(() => buildTip(key, ctx), `${key} for ${track}`).toThrow(/tip, not for track/)
      }
    }
    // Case is forgiven; anything else is not.
    expect(() => buildTip('p1_ride_costs', { ...base, track: 'prospect' as Track })).not.toThrow()
    expect(() => buildTip('p1_ride_costs', { ...base, track: undefined as unknown as Track })).toThrow()
  })

  test('no unsubscribe link means no email; no mailing address is needed', () => {
    expect(() => buildTip('p1_ride_costs', { ...base, track: 'PROSPECT', unsubscribeUrl: '' })).toThrow(/unsubscribe/)
    expect(() => buildTip('p1_ride_costs', { ...base, track: 'PROSPECT', unsubscribeUrl: 'http://mapltoursdr.com/x' })).toThrow(/unsubscribe/)
    expect(() => buildTip('p1_ride_costs', { ...base, track: 'PROSPECT', unsubscribeUrl: 'javascript:alert(1)' })).toThrow(/unsubscribe/)
    expect(() => buildTip('nope' as TipKey, { ...base, track: 'PROSPECT' })).toThrow(/unknown tip/)
    // Owner, Sept 27 2026: "Do not put our address". The one constant is null (tests/unit/trip-tips-postal.spec.ts sets it).
    expect(TRIP_TIPS_POSTAL_ADDRESS).toBeNull()
    expect(() => buildTip('p1_ride_costs', { ...base, track: 'PROSPECT' })).not.toThrow()
  })
})

describe.each(CASES.map((c) => [name(c), c] as const))('%s', (_n, c) => {
  const { key, ctx, tip } = c
  const booked = TIP_TRACK[key] !== 'PROSPECT'

  test('no em or en dashes, no exclamation marks, the brand in mixed case', () => {
    for (const s of all(tip)) {
      expect(s).not.toMatch(/[–—]/)
      expect(s).not.toMatch(/!/)
      expect(s).not.toMatch(/MAPL TOURS/)
    }
    expect(tip.text).toMatch(/MAPL Tours Dominican Republic/)
    expect(visible(tip.html)).toMatch(/MAPL Tours Dominican Republic/)
  })

  test('no claim the fact base rules out', () => {
    const banned = [
      /\bcollect(s|ed|ing)? you\b/i,
      /most (booked|popular)|people book most|best.?sell/i,
      /\brating|\breviews?\b|testimonial|★|stars?\b/i,
      /one price (for|covers) (any|your) group|same price for any/i,
      /(?<!about )10% (less|cheaper|off)/i,
      /\bexactly 10\b/i,
      /no account needed/i,
      /itemi[sz]ed|all-in/i,
      /refunded in full or rescheduled/i,
      /\btolls?\b|child seat|car seat|luggage allowance|wait(s)? (up to|for) \d+ ?min/i,
      /UTC|GMT|time zone|daylight/i,
      /\bSIM\b|Digicel|\bFlow\b|\bClaro\b|\bAltice\b|US dollars? (are|is) (accepted|taken)/i,
      /\bpassport valid|\bvisa (is|are)? ?(not )?(required|needed)/i,
      /inside (the )?arrivals|outside (the )?arrivals|sixth car rental|the (evening|day) before (a|your) (morning|landing|pickup)/i,
      /entr(y|ies|ance) (is |are )?included|lunch (is )?included|seamless|hassle.?free|unforgettable|paradise|last chance|don.t miss|limited spots/i,
      // Drive times: never stated in a tip, from any of this site's airports (MAPL Tours Jamaica's gave two figures for some towns).
      /\b\d+ ?(to \d+ ?)?(min|mins|minutes|hrs?|hours?) (from|to) (MBJ|Sangster|PUJ|SDQ|LRM|POP|AZS|STI|the airport)|\bunder \d+ min|\bthe drive\b|\d+ ?(to \d+ ?)?min\b/i,
      // Group prices always with their limit, never as one price for everyone.
      /(pay|priced) per person and ride together/i,
      // Lead time: tour days count from midnight in the Dominican Republic, not 12 (or 24) hours before they start.
      /(12|24) hours (before|ahead of) (a|the|your) tour|bookings close (12|24) hours (ahead|before a tour)/i,
      // A booked guest at the airport is not sent to an inbox that answers in 24 hours.
      /within ten minutes|details in your confirmation email/i,
      /one near each resort area|both days work|everything is booked/i,
      // Our tours are private (lib/help-faqs.ts, "Is transportation included?"): never shared with other guests.
      /\bshared\b|other guests|group (excursion|tour)s?\b/i,
      // What our partner has yet to answer (docs/partners/lasanc-catalogue-copy.json, questions): the
      // monkeys' kind, what a ticket or entry includes, the buffet, a third buggy rider, its own terms.
      /capuchin|squirrel monkey|park entry|ticket (is )?included|buffet|third rider|net rate/i,
      // Our partner's own terms and payments are not ours: our cancellation is the 48-hour rule, paid online.
      /free cancellation|cancel for free|cash on arrival|PayPal/i,
    ]
    for (const s of all(tip)) for (const re of banned) expect(s, `${re}`).not.toMatch(re)
  })

  // A tour's detail fields are its own page's to state (and may change as our partner answers its
  // questions); a tip states only what the site says of every tour. "As written": the whole line,
  // never a longer word that starts with its last one. The tour confirmation's bring line, which the
  // tips quote word for word ("closed shoes for the ATVs and buggies"), holds tour 112's "Closed shoes
  // for the ATV" inside it; the tip says what the confirmation says of every tour, not tour 112's line.
  test('nothing from a tour’s detail fields is stated as written', () => {
    const text = tip.text.toLowerCase()
    const asWritten = (line: string) => new RegExp(`(?<![\\p{L}\\p{N}])${line.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'u')
    expect(asWritten('Closed shoes for the ATV').test('closed shoes for the atv ride')).toBe(true)
    expect(asWritten('Closed shoes for the ATV').test('closed shoes for the atvs and buggies')).toBe(false)
    for (const e of experiences) {
      const draft = [e.about, e.ages, e.fitness, ...(e.included ?? []), ...(e.notIncluded ?? []), ...(e.bring ?? []), ...(e.additionalInfo ?? [])]
      for (const line of draft) if (typeof line === 'string' && line.length >= 20) expect(text, `${e.id}: ${line}`).not.toMatch(asWritten(line))
    }
  })

  test('exactly one red button, white on the logo\'s red, and it is in the text version too', () => {
    expect(tip.html.split(PRIMARY_MARK).length - 1).toBe(1)
    const pill = tip.html.slice(tip.html.indexOf(PRIMARY_MARK))
    const href = /href="([^"]+)"/.exec(pill)![1].replace(/&amp;/g, '&')
    expect(pill).toMatch(/color:#FFFFFF;font-size:19px;font-weight:700/)
    expect(tip.text).toContain(href)
  })

  test('the unsubscribe link and the why line in both versions, and no mailing address', () => {
    expect(hrefs(tip.html)).toContain(UNSUB)
    expect(tip.text).toContain(`Unsubscribe: ${UNSUB}`)
    for (const s of [visible(tip.html), tip.text]) {
      expect(s).not.toMatch(/Jimmy Cliff|Boulevard|St\. James|P\.? ?O\.? Box/i)
    }
    // The footer comes last: the why line, the unsubscribe line, then the privacy link, nothing between.
    expect(tip.html.lastIndexOf(UNSUB.replace(/&/g, '&amp;'))).toBeGreaterThan(tip.html.lastIndexOf(PRIMARY_MARK))
    expect(tip.text.endsWith(`Unsubscribe: ${UNSUB}\nPrivacy: ${SITE}/privacy?utm_source=trip_tips&utm_medium=email&utm_campaign=trip_tips&utm_content=${key}_privacy\n`)).toBe(true)
    expect(tip.html).toMatch(/>Unsubscribe<\/a><\/p>\n<p [^>]*><a class="tl" href="[^"]*\/privacy\?[^"]*"[^>]*>Privacy<\/a><\/p>\n<\/div>/)
    // The why line, last so the footer's order above is checked whatever it says: the consent label's
    // own words (lib/trip-tips.ts TIPS_LABEL, "trip tips from MAPL Tours Dominican Republic").
    for (const s of [visible(tip.html), tip.text]) {
      expect(s).toMatch(booked ? /You asked MAPL Tours Dominican Republic for trip tips, so we send a few that fit your booking\./ : /You asked MAPL Tours Dominican Republic for trip tips\./)
    }
  })

  // Owner, Oct 11 2026: the guests' Facebook group in every tip, seen, not
  // tucked into the footer. Its own section, once, after the tip's content
  // and before the reply line, in both versions.
  test('invites to the guests\u2019 Facebook group once, as its own section just before the reply line', () => {
    expect(hrefs(tip.html).filter((h) => h === FACEBOOK_GROUP!.url)).toHaveLength(1)
    const invite = tip.html.indexOf(FACEBOOK_GROUP!.url)
    expect(invite).toBeGreaterThan(tip.html.lastIndexOf(PRIMARY_MARK))
    expect(invite).toBeLessThan(tip.html.indexOf(REPLY_HTML))
    expect(invite).toBeLessThan(tip.html.indexOf('<hr '))
    // A card of its own: 32px above, the reply line 32px below.
    expect(tip.html).toMatch(new RegExp(`<table [^>]*style="width:100%;margin:32px 0 0;[^"]*"><tr><td bgcolor="#EEF4EE"[^>]*><p [^>]*font-weight:700;[^>]*>${GROUP_INVITE.lead.replace('?', '\\?')}</p><p [^>]*><a class="tl" href="${FACEBOOK_GROUP!.url}"[^>]*>${GROUP_INVITE.label}</a></p></td></tr></table>\n<p style="[^"]*margin-top:32px;">`))
    expect(tip.text).toContain(`${GROUP_INVITE.lead} ${GROUP_INVITE.label}: ${FACEBOOK_GROUP!.url}\n\n`)
    expect(tip.text.indexOf(FACEBOOK_GROUP!.url)).toBeLessThan(tip.text.indexOf(REPLY_PROMISE))
    expect(tip.text.split(FACEBOOK_GROUP!.url)).toHaveLength(2)
  })

  test('a hidden preheader, the subject as the title, a light document under Gmail’s clip size', () => {
    expect(tip.preheader.length).toBeGreaterThan(20)
    expect(tip.html).toContain(`display:none;mso-hide:all;`)
    expect(visible(tip.html).startsWith(`${tip.subject} ${tip.preheader}`)).toBe(true)
    expect(tip.subject.length).toBeLessThanOrEqual(60)
    expect(Buffer.byteLength(tip.html)).toBeLessThan(102 * 1024)
    expect(tip.html).toMatch(/<html lang="en">/)
    expect(tip.html).toMatch(/role="article"/)
    expect(tip.html.match(/<h1\b/g)?.length).toBe(1)
  })

  // The group invitation is the same in every tip, so it has a ceiling of its
  // own and each tip keeps its 250 words for what only it says.
  test('short: 250 words or fewer on screen, footer included, plus the shared group invitation', () => {
    const words = (t: string) => t.split(/\s+/).filter((w) => /[A-Za-z0-9$]/.test(w)).length
    const invite = `${GROUP_INVITE.lead} ${GROUP_INVITE.label}`
    expect(words(invite)).toBeLessThanOrEqual(9)
    const shown = visible(tip.html.replace(/<head>[\s\S]*?<\/head>/, '').replace(/<div style="display:none[\s\S]*?<\/div>/, ''))
    expect(shown).toContain(invite)
    expect(words(shown.replace(invite, ''))).toBeLessThanOrEqual(250)
  })

  test('at least one photo, each a site-hosted JPEG with width, height, alt, display:block, no border and rounded corners, after the button', () => {
    const imgs = tip.html.match(/<img\b[^>]*>/g) ?? []
    expect(imgs.length).toBeGreaterThanOrEqual(1)
    expect(imgs.length).toBeLessThanOrEqual(2)
    for (const img of imgs) {
      const file = new RegExp(`src="${TIPS_MEDIA_BASE.replace(/[./]/g, '\\$&')}([a-z-]+\\.jpg)"`).exec(img)?.[1]
      expect(file, img).toBeTruthy()
      const photo = Object.values(PHOTOS).find((p) => p.file === file)!
      expect(photo, file).toBeTruthy()
      expect(img).toContain(` width="${PHOTO_WIDTH}"`)
      expect(img).toContain(` height="${Math.round((PHOTO_WIDTH * photo.height) / photo.width)}"`)
      expect(img).toMatch(/ alt="[^"]{20,}"/)
      expect(img).toMatch(/style="display:block;[^"]*border:0;border-radius:14px;/)
      expect(img).toContain(' border="0"')
    }
    // No photo sits above the one red button, so none moves it down a phone's first screen.
    expect(tip.html.indexOf('<img ')).toBeGreaterThan(tip.html.indexOf(PRIMARY_MARK))
    // The plain text carries no pictures.
    expect(tip.text).not.toMatch(/\.jpg|media\/email/)
  })

  test('every link is this site with trip tips attribution, the official e-Ticket form, the unsubscribe link or the guests\u2019 Facebook group', () => {
    for (const h of hrefs(tip.html)) {
      if (h === UNSUB || h === ENTRY_FORM_URL || h === FACEBOOK_GROUP!.url) continue
      expect(h.startsWith(`${SITE}/`), h).toBe(true)
      expect(h).toMatch(/[?&]utm_campaign=trip_tips(&|$)/)
      expect(h).toMatch(new RegExp(`[?&]utm_content=${key}_`))
    }
  })

  test('every dollar figure is the site’s own number for this guest', () => {
    const ok = allowedDollars(key, ctx)
    for (const s of all(tip)) for (const n of dollars(s)) expect(ok.has(n), `$${n} in ${s.slice(0, 80)}`).toBe(true)
    if (!['p1_ride_costs', 'p2_tours', 'p3_before_you_land', 't1_airport_ride'].includes(key)) expect(dollars(tip.text)).toEqual([])
  })

  // The administration charge is "a 10%" since Dec 5 2026 (it was 20%), the
  // same figure as round trips' "about 10%" saving: the word before it tells
  // the two apart.
  test('percentages: about 10% for round trips, the administration charge in p4 only, and the code’s 5% for prospects only', () => {
    const charge = Math.round(ADMIN_CHARGE_RATE * 100)
    for (const s of all(tip)) {
      for (const m of Array.from(s.matchAll(/(\S+ )?(\d+)%/g))) {
        const pct = Number(m[2])
        if (pct === charge && m[1] === 'a ') expect(key).toBe('p4_booking_rules')
        else if (pct === 10) expect(m[1]).toBe('about ')
        else if (pct === POPUP_PERCENT) expect(booked).toBe(false)
        else throw new Error(`unexpected ${m[0]}`)
      }
    }
  })

  test('the welcome code (DOMINICAN5 here) only for people who have not booked, and only as the popup states it', () => {
    const line = `${POPUP_CODE} takes ${POPUP_PERCENT}% off your first ride or tour, once per email.`
    for (const s of [tip.text, visible(tip.html)]) {
      if (booked) {
        expect(s).not.toContain(POPUP_CODE)
        expect(s).not.toMatch(/% off/)
      } else {
        expect(s).toContain(line)
        expect(s.split(POPUP_CODE).length - 1).toBe(1)
      }
    }
  })

  if (TIP_TRACK[key] === 'RIDE') {
    test('the RIDE track never pitches a tour', () => {
      for (const s of [...all(tip), ...hrefs(tip.html)]) {
        const t = s.replace(/MAPL Tours/g, '')
        expect(t).not.toMatch(/\btours?\b/i)
        expect(t).not.toMatch(/\/explore|\/experience|day off the resort|rafting|Rick.s|Dunn.s|Monkeyland|zipline|catamaran|Damajagua|Cayo|Altos de Chav|Bacardi|snorkel/i)
        // Our partner's tours: the waterfalls, the cable car, the monkeys, ATVs, buggies, zip lines and the cruise days.
        expect(t).not.toMatch(/waterfall|\bfalls\b|cable car|Mount Isabel|monkey|\bATVs?\b|bugg(y|ies)|zip line|cruise|all-aboard|city tour/i)
      }
    })
  }

  if (booked) {
    test('a booked guest’s button opens their booking, or prices the ride they have not booked', () => {
      const pill = tip.html.slice(tip.html.indexOf(PRIMARY_MARK))
      const href = /href="([^"]+)"/.exec(pill)![1]
      if (key === 't1_airport_ride') expect(href).toMatch(/^https:\/\/mapltoursdr\.com\/transfers[/?]/)
      else expect(href).toMatch(/^https:\/\/mapltoursdr\.com\/profile\?/)
    })
  }
})

describe('the numbers and names come from the site', () => {
  const pick = (key: TipKey, i = 0) => CASES.find((c) => c.key === key && c.i === i)!.tip

  test('r1: the owner’s preheader for every guest, never the date or the flight number as typed', () => {
    const r1s = CASES.filter((c) => c.key === 'r1_before_you_fly')
    expect(r1s.length).toBeGreaterThan(0)
    for (const c of r1s) {
      expect(c.tip.preheader).toBe('Your driver waits at arrivals with your name on a sign, even if your flight lands late.')
    }
  })

  test('t1: the round trip is the bold price; one way is a plain second line', () => {
    // Kai's fixture: a zone names one row, so the exact fare shows as rows.
    const html = pick('t1_airport_ride', 4).html
    const rt = html.indexOf('Round trip'), ow = html.indexOf('One way')
    expect(rt).toBeGreaterThan(-1)
    expect(ow).toBeGreaterThan(rt)
    const oneWayRow = html.slice(ow, html.indexOf('</tr>', ow))
    expect(oneWayRow).not.toMatch(/<strong|<b[\s>]|font-weight:\s*(600|700|bold)/)
    const roundTripValue = html.slice(rt, ow).split('</th>')[1] ?? ''
    expect(roundTripValue).toMatch(/<b[\s>]/)
  })

  test('p1: every airport and its round trip, in the site’s order, never an area without its airport, with no drive time', () => {
    const t = pick('p1_ride_costs').text
    let last = -1
    for (const r of AIRPORT_RANGES) {
      const line = `${AIRPORTS[r.code].city} (${r.code}): ${range(r.min, r.max)}`
      expect(t).toContain(line)
      expect(t.indexOf(line)).toBeGreaterThan(last)
      last = t.indexOf(line)
    }
    // Four rows: one per airport, Puerto Plata's own first, no zone table of area names.
    expect(AIRPORT_RANGES.map((r) => r.code)).toEqual(['POP', 'STI', 'SDQ', 'PUJ'])
    for (const z of Object.values(ZONES)) expect(t).not.toContain(`${z.label}: $`)
    expect(pick('p1_ride_costs').preheader).toBe(`From $${ALL_MIN} round trip to the north coast, by the airport you land at: one fare per vehicle for up to 4 people.`)
    // Where every ride goes, before any fare, so a reader near another airport never takes its row for a local fare.
    expect(t).toContain('Know your fare before you land. We drive to the north coast, from Maimón to Cabarete. One fixed fare covers the whole vehicle for 1 to 4 people, and it seats up to 7. Here’s the round trip from each airport, the same to every hotel we serve:')
    // Why the round trip, then the one fare for whoever needs only one direction.
    expect(t).toContain(`Round trips cost about 10% less than two one-ways. ${ONE_WAY_LINE}`)
    expect(t).toContain('Know where you’re staying? Book your ride: ')
    for (const z of Object.values(ZONES)) expect(t).not.toContain(noDash(z.duration.replace(/ from [A-Z]{3}$/, '')))
  })

  test('p1: "from Maimón to Cabarete" is every area the card sells rides to, and "the same to every hotel" holds while each airport has one fare', () => {
    // The six areas of the north coast, Maimón the westernmost and Cabarete the easternmost (lib/tour-zones).
    expect(new Set(Object.values(ZONES).map((z) => z.area))).toEqual(new Set(['puerto-plata', 'playa-dorada', 'cofresi', 'maimon', 'sosua', 'cabarete']))
    // Worked out here from the zones: every airport's cheapest and dearest round trip are the same fare.
    expect(fareIsPerAirport()).toBe(AIRPORT_RANGES.every((r) => r.min === r.max))
    expect(fareIsPerAirport()).toBe(true)
  })

  test('p1: once a fare depends on the hotel, the words say so', () => {
    // A made-up villa dearer than the rest of its airport's card, added for this test only.
    const casa = DESTINATIONS.find((d) => d.id === 'pop-casa-marina-beach-and-reef')!
    const villa = { ...casa, id: 'pop-test-dearer-villa', name: 'Test Dearer Villa', hotelId: null, baseRate: casa.baseRate + 30 }
    DESTINATIONS.push(villa)
    try {
      expect(fareIsPerAirport()).toBe(false)
      const t = buildTip('p1_ride_costs', FIXTURES.PROSPECT[0])
      const dear = getTransferPrice(villa.id, 'round_trip')!
      expect(t.text).toContain(`Here’s the round trip from each airport, by where you stay:\n\nPuerto Plata (POP): $${ALL_MIN} to $${dear}\n`)
      expect(t.preheader).toContain('round trip to the north coast, by your airport and your hotel:')
      expect(t.text).toContain('Know where you’re staying? See your hotel’s fare: ')
    } finally {
      DESTINATIONS.splice(DESTINATIONS.indexOf(villa), 1)
    }
    expect(fareIsPerAirport()).toBe(true)
  })

  test('p1: the airport fares by hand, on this site’s sample rates', () => {
    // Every zone from one airport has the same rate, our partner's published fare for that airport
    // run (docs/partners/lasanc-site.json): Puerto Plata $50, Santiago $110, Santo Domingo $220,
    // Punta Cana $460. A round trip is 1.8 x the rate, x 1.15, + $0.30, / 0.963, rounded up: POP 90 x
    // 1.15 = 103.50, + 0.30 = 103.80, / 0.963 = 107.79, so $108; STI 198 x 1.15 = 227.70, + 0.30 =
    // 228.00, / 0.963 = 236.76, so $237; SDQ 396 x 1.15 = 455.40, + 0.30 = 455.70, / 0.963 = 473.21,
    // so $474; PUJ 828 x 1.15 = 952.20, + 0.30 = 952.50, / 0.963 = 989.10, so $990.
    expect(AIRPORT_RANGES.map((r) => `${r.code} ${range(r.min, r.max)}`)).toEqual(['POP $108', 'STI $237', 'SDQ $474', 'PUJ $990'])
    for (const r of AIRPORT_RANGES) {
      const fares = DESTINATIONS.filter((d) => d.airport === r.code).map((d) => getTransferPrice(d.id, 'round_trip')!)
      expect([Math.min(...fares), Math.max(...fares)], r.code).toEqual([r.min, r.max])
    }
  })

  test('p1: the round-trip fares are the ones the live /transfers zone cards show, and the one-way line is the rate card’s cheapest fare', () => {
    // The 24 zones (an airport and an area) in rate-card order, area by area, each from its home
    // airport first (lib/ride-card.json, sample rates until our partner's net rates arrive). Every
    // hotel in a zone pays its rate for 1 to 4, so each zone is one fare, and each airport one rate.
    expect(Object.keys(ZONES)).toEqual([
      'POP:puerto-plata', 'STI:puerto-plata', 'SDQ:puerto-plata', 'PUJ:puerto-plata',
      'POP:playa-dorada', 'STI:playa-dorada', 'SDQ:playa-dorada', 'PUJ:playa-dorada',
      'POP:cofresi', 'STI:cofresi', 'SDQ:cofresi', 'PUJ:cofresi',
      'POP:maimon', 'STI:maimon', 'SDQ:maimon', 'PUJ:maimon',
      'POP:sosua', 'STI:sosua', 'SDQ:sosua', 'PUJ:sosua',
      'POP:cabarete', 'STI:cabarete', 'SDQ:cabarete', 'PUJ:cabarete',
    ])
    expect(ZONE_RANGES.map((r) => range(r.min, r.max))).toEqual(Array.from({ length: 6 }, () => ['$108', '$237', '$474', '$990']).flat())
    // The cheapest one way: any hotel from POP, $50: 50 x 1.15 = 57.50, + 0.30 = 57.80, / 0.963 = 60.02, so $61.
    expect(ONE_WAY_MIN).toBe(61)
    expect(ONE_WAY_MIN).toBe(Math.min(...DESTINATIONS.map((d) => getTransferPrice(d.id, 'one_way')!)))
    expect(ALL_MIN).toBe(Math.min(...DESTINATIONS.map((d) => getTransferPrice(d.id, 'round_trip')!)))
    expect(ALL_MAX).toBe(Math.max(...DESTINATIONS.map((d) => getTransferPrice(d.id, 'round_trip')!)))
  })

  test('p3: the helper under the button prices the round trip: the card’s cheapest, with its party limit and where it goes', () => {
    expect(pick('p3_before_you_land').text).toMatch(new RegExp(`\\nPrice my ride: \\S+\\nOne fare per vehicle for up to 4 people, from \\$${ALL_MIN} round trip to the north coast\\.\\n`))
  })

  test('p1 and the t1 tables: big parties ride together at the fare shown, never "pay per person"', () => {
    // The site's own words (TRANSFER_FAQS: "groups of eight or more get a custom quote"); it says nothing of a second vehicle.
    const line = 'Parties of 5 to 7 still ride together, and you see your party’s fare before you book. Groups of 8 or more get a custom quote.'
    expect(pick('p1_ride_costs').text).toContain(line)
    // The airport table with no hotel, a party of 9 at a hotel, and a guest off a ship.
    for (const i of [1, 2, 3]) expect(pick('t1_airport_ride', i).text).toContain(line)
    // Why not "pay per person": from 5 up the fare is floored at the vehicle fare, so some properties charge 5 what they charge 4.
    const same = DESTINATIONS.filter((d) => getTransferPrice(d.id, 'one_way', 5) === getTransferPrice(d.id, 'one_way', 4))
    expect(same.length).toBeGreaterThan(0)
  })

  test('p2: three tours a guest on their own can book, each with its duration and its price for one guest, from the one region every tour picks up in', () => {
    const t = pick('p2_tours').text
    expect([...P2_TOUR_IDS]).toEqual(P2_IDS)
    for (const id of P2_IDS) {
      const e = exp(id)
      // Every tour is sold from one region (lib/tour-zones), at one price per person: no "from".
      const zones = Object.keys(e.pricing.zoneRates ?? {}) as Array<keyof typeof TOUR_ZONE_LABEL>
      expect(zones, `${id}`).toEqual(['puerto_plata'])
      expect(e.pricing.mode).toBe('per_person')
      // The price shown is for one guest, so none of the three may need a party of two (the catalogue's minGuests).
      expect(e.minGuests ?? 1, `${id}`).toBe(1)
      expect(t).toContain(`${e.title.replace(/'/g, '’')} (${e.duration}): $${tourPrice(e.pricing, 1, zones[0])} per person`)
    }
    // The one region, said once in the lede by its two ends: every ride area it picks up in runs from Maimón to Cabarete.
    expect(Object.keys(TOUR_ZONE_OF_AREA).sort()).toEqual(['cabarete', 'cofresi', 'maimon', 'playa-dorada', 'puerto-plata', 'sosua'])
    expect(new Set(Object.values(TOUR_ZONE_OF_AREA))).toEqual(new Set(['puerto_plata']))
    expect(t).toContain('Every tour is just your group and your guide, in a private air-conditioned vehicle, with pickup at your hotel anywhere from Maimón to Cabarete. Three we’d start with:')
    // The cruise pickup in the help page's and llms.txt's words, and the way for anyone staying elsewhere.
    expect(t).toContain('Times run from pickup to drop-off. On a cruise? We pick you up just outside the Amber Cove or Taino Bay cruise terminal and plan the day around your ship’s all-aboard time. Staying somewhere else? Write to us for a price.')
    // Private, never shared: our tours are for your group only (CLAUDE.md; lib/help-faqs.ts).
    for (const s of all(pick('p2_tours'))) expect(s).not.toMatch(/shared|other guests/i)
  })

  test('p2: every price in the preheader carries its unit', () => {
    const pre = pick('p2_tours').preheader
    expect(pre).not.toContain('by pickup area')
    for (const m of Array.from(pre.matchAll(/\$\d[\d,]*( for up to \d people| per person)?/g))) expect(m[1], m[0]).toBeTruthy()
    expect(pre).toBe(`Climb, jump and slide the Damajagua Falls for $${tourPrice(exp(104).pricing, 1)} per person, ride your own ATV through mud and rivers, or feed the monkeys, all with private pickup.`)
  })

  test('the tour lead time matches the booking window: a Friday tour by noon on Thursday', () => {
    const friday = '2026-12-04'
    expect(formatDay(friday)).toMatch(/^Friday/)
    // 11:59 on Thursday local time (UTC-4) is 15:59 UTC; 12:01 is 16:01 UTC.
    expect(isExperienceDateBookable(friday, new Date('2026-12-03T15:59:00Z'))).toBe(true)
    expect(isExperienceDateBookable(friday, new Date('2026-12-03T16:01:00Z'))).toBe(false)
    expect(pick('p2_tours').text).toContain('Book a Friday tour by noon on Thursday: tour days count from midnight in the Dominican Republic.')
    expect(pick('p4_booking_rules').text).toContain('How far ahead: Book a ride at least 12 hours before pickup. Tour days count from midnight in the Dominican Republic, so book a Friday tour by noon on Thursday.')
  })

  test('p4: the cancel window also ends when the tour or pickup begins, and the preheader names the 10% charge', () => {
    const t = pick('p4_booking_rules')
    expect(t.text).toContain('If you cancel within 48 hours of booking, and before the tour or pickup begins, we refund what you paid, less a 10% administration charge.')
    expect(t.preheader).toContain('48 hours to cancel, less a 10% charge')
  })

  test('r1: the guest’s own landing, flight, airport, hotel, party and pickup home', () => {
    const t = pick('r1_before_you_fly').text
    expect(t).toContain('Flight lands: Saturday, November 14, 1:40 pm Dominican Republic time, flight DL 1234')
    // The ride's own airport, from its zone (POP:playa-dorada), by the name its signs print.
    expect(t).toContain('Airport: Gregorio Luperón International Airport (POP)\nTo: VH Gran Ventana Beach Resort')
    expect(t).toContain('Party: 2 people')
    expect(t).toContain('Flying home: Hotel pickup Saturday, November 21, 9:15 am Dominican Republic time')
    expect(pick('r1_before_you_fly').subject).toBe('How we meet you at Puerto Plata airport (POP)')
    expect(pick('r1_before_you_fly', 1).text).toContain('Flight lands: Monday, March 1, 12:05 am Dominican Republic time\nAirport: Cibao International Airport (STI)')
    expect(pick('r1_before_you_fly', 1).subject).toBe('How we meet you at Santiago airport (STI)')
    // No zone and no hotel: no airport is named, none is guessed.
    expect(pick('r1_before_you_fly', 2).subject).toBe('How we meet you at the airport')
    expect(pick('r1_before_you_fly', 2).text).not.toMatch(/Airport:|\((POP|STI|SDQ|PUJ)\)/)
  })

  test('a booked ride is read through its own zone: one hotel has a row per airport, and the first row by name is never picked', () => {
    // VH Gran Ventana Beach Resort is sold from all four airports, nearest first.
    expect(destinationsByName('VH Gran Ventana Beach Resort').map((d) => d.zone)).toEqual(['POP:playa-dorada', 'STI:playa-dorada', 'SDQ:playa-dorada', 'PUJ:playa-dorada'])
    expect(destinationByName('VH Gran Ventana Beach Resort')).toBeNull()
    expect(destinationByName('VH Gran Ventana Beach Resort', 'SDQ:playa-dorada')?.id).toBe('sdq-vh-gran-ventana-beach-resort')
    // A guest landing at Santo Domingo for the same hotel hears about Santo Domingo's airport.
    const sdq = buildTip('r2_week_before', { ...FIXTURES.RIDE[0], zone: 'SDQ:playa-dorada' })
    expect(sdq.subject).toBe('See you at Santo Domingo airport on Saturday, November 14')
    expect(sdq.text).toContain('[done] Ride booked. From Santo Domingo airport (SDQ) to VH Gran Ventana Beach Resort, when you land on Saturday, November 14, 1:40 pm Dominican Republic time, flight DL 1234.')
    expect(buildTip('r1_before_you_fly', { ...FIXTURES.RIDE[0], zone: 'SDQ:playa-dorada' }).text).toContain('Airport: Las Américas International Airport (SDQ)')
    // A place typed by the guest (not on the card) keeps its own words, and its zone still names the airport.
    const villa = buildTip('r2_week_before', { ...FIXTURES.RIDE[0], hotel: 'Villa Sol, Sosúa', zone: 'POP:sosua' })
    expect(villa.text).toContain('From Puerto Plata airport (POP) to Villa Sol, Sosúa, when you land')
  })

  test('r1 and b1: not met at arrivals? the day-of email’s own way out, not an inbox', () => {
    // r1 has just said the WhatsApp number comes by email; b1 leaves that fact to b2, so it says it here.
    expect(pick('r1_before_you_fly').text).toContain('Know who is coming. Before pickup, we email you your driver’s name, vehicle, plate and WhatsApp number.\n\nCan’t see your driver after a few minutes? Message them on WhatsApp.\n')
    expect(pick('b1_before_you_fly').text).not.toContain('Know who is coming.')
    expect(pick('b1_before_you_fly').text).toContain('Can’t see your driver after a few minutes? Message them on WhatsApp; we email you the number before pickup.')
  })

  test('t1: each airport’s fare for a hotel every airport serves; the exact fare when a zone names one row; the airport table when the hotel is unknown', () => {
    // Casa Marina Beach & Reef, sold from all four airports, a party of 3: the round trip from each,
    // nearest first, and the cheapest one way under them; the button opens the hotel's page from its
    // nearest airport.
    const priya = pick('t1_airport_ride')
    const rows = destinationsByName('Casa Marina Beach & Reef')
    expect(rows.map((d) => d.id)).toEqual(['pop-casa-marina-beach-and-reef', 'sti-casa-marina-beach-and-reef', 'sdq-casa-marina-beach-and-reef', 'puj-casa-marina-beach-and-reef'])
    const table = rows.map((d) => `${AIRPORTS[d.airport].city} (${d.airport}): ${money(getTransferPrice(d.id, 'round_trip', 3)!)}`).join('\n')
    expect(priya.text).toContain(`Priya, you’re booked for Damajagua Falls: Climb, Jump & Slide on Thursday, December 3. If you still need a ride to your hotel, here’s the round trip for up to 4 people from each airport that serves it.\n\n${table}\n\nRound trips cost about 10% less than two one-ways. Only need one way? Fares start at $${getTransferPrice('pop-casa-marina-beach-and-reef', 'one_way', 3)}.`)
    expect(priya.preheader).toBe(`Your ride to Casa Marina Beach & Reef: from $${getTransferPrice('pop-casa-marina-beach-and-reef', 'round_trip', 3)} round trip for up to 4 people, by the airport you fly into.`)
    expect(priya.html).toContain('/transfers/pop-casa-marina-beach-and-reef?')
    // Kai's zone (POP:sosua) names the Puerto Plata row, by hand: the zone's $50; one way x 1.15 = 57.50,
    // + 0.30 = 57.80, / 0.963 = 60.02, so $61; round trip 1.8 x $50 = $90, x 1.15 = 103.50, + 0.30 =
    // 103.80, / 0.963 = 107.79, so $108.
    expect([getTransferPrice('pop-casa-marina-beach-and-reef', 'round_trip', 2), getTransferPrice('pop-casa-marina-beach-and-reef', 'one_way', 2)]).toEqual([108, 61])
    const kai = pick('t1_airport_ride', 4)
    expect(kai.text).toContain('To: Casa Marina Beach & Reef\nRound trip: $108 for up to 4 people, about 10% less than two one-ways\nOne way: $61\n')
    expect(kai.preheader).toBe('From Puerto Plata airport (POP) to Casa Marina Beach & Reef: $108 round trip for up to 4 people, with your driver waiting at arrivals.')
    expect(kai.html).toContain('/transfers/pop-casa-marina-beach-and-reef?')
    // No hotel: the airport table.
    const u = pick('t1_airport_ride', 1).text
    for (const r of AIRPORT_RANGES) expect(u).toContain(`${AIRPORTS[r.code].city} (${r.code}): ${range(r.min, r.max)}`)
    expect(u).toContain('booked for 2 tours, starting Tuesday, December 8')
    // A party too big to price online, at a hotel every airport serves: those fares for up to 4, and the quote.
    const big = pick('t1_airport_ride', 2).text
    expect(big).toContain(destinationsByName('Senator Puerto Plata Spa Resort').map((d) => `${AIRPORTS[d.airport].city} (${d.airport}): ${money(getTransferPrice(d.id, 'round_trip', 4)!)}`).join('\n'))
    expect(big).toContain('For 9 of you, reply with your hotel and your dates, and one of us will quote the ride within 24 hours.')
  })

  test('t1: a tour picked up at a cruise port is not priced as the guest’s hotel', () => {
    // No cruise port is on this site's ride card; the rule is held with a made-up one, added for this
    // test only. (The checkout's own cruise places are not on the card either: see the next test.)
    expect(DESTINATIONS.filter((d) => /-cruise-port$/.test(d.id))).toEqual([])
    const port = { ...DESTINATIONS.find((d) => d.id === 'pop-casa-marina-beach-and-reef')!, id: 'pop-test-cruise-port', name: 'Test Cruise Port', hotelId: null }
    DESTINATIONS.push(port)
    try {
      expect(destinationByName(port.name)).toBe(port)
      expect(stayDestination(port.name)).toBeNull()
      const t = buildTip('t1_airport_ride', { ...base, track: 'TOUR', hotel: port.name, tours: [{ title: 'x', date: '2026-12-03', experienceId: 104, travelers: 2 }] })
      expect(t.text).not.toContain(`To: ${port.name}`)
      for (const r of AIRPORT_RANGES) expect(t.text).toContain(`${AIRPORTS[r.code].city} (${r.code}): ${range(r.min, r.max)}`)
    } finally {
      DESTINATIONS.splice(DESTINATIONS.indexOf(port), 1)
    }
  })

  test('a guest off a ship: t1 and t2 name their terminal and the all-aboard time; t1 offers the ride only for a flight they may take', () => {
    // The checkout's own cruise places (kind 'cruise'), every one recognised by its stored name, none on the ride card.
    const cruise = PICKUP_PLACES.filter((p) => p.kind === 'cruise')
    expect(cruise.map((p) => p.name)).toEqual(['Amber Cove Cruise Port', 'Taino Bay Cruise Port'])
    for (const p of cruise) {
      expect(cruiseTerminal(p.name)).toBe(p.name.replace(/ Cruise Port$/, ''))
      expect(destinationsByName(p.name)).toEqual([])
    }
    expect(cruiseTerminal('  taino bay cruise port ')).toBe('Taino Bay')
    for (const other of ['Senator Puerto Plata Spa Resort', 'Gregorio Luperón International Airport (POP)', 'Other hotel or villa (tell us in the note)', '', null, undefined]) expect(cruiseTerminal(other), String(other)).toBeNull()
    const t1 = pick('t1_airport_ride', 3)
    expect(t1.subject).toBe('Flying in as well? Your airport ride')
    expect(t1.preheader).toBe('Your guide picks you up just outside the Amber Cove cruise terminal. Flying in as well? Here are our airport fares.')
    expect(t1.text).toContain('Lee, you’re booked for Puerto Plata City Tour + Cable Car on Saturday, December 12. Your guide picks you up just outside the Amber Cove cruise terminal, and the day is planned around your ship’s all-aboard time. If you fly in as well, here’s what a round trip costs for 1 to 4 people (the vehicle seats 7), from each airport we serve.')
    for (const r of AIRPORT_RANGES) expect(t1.text).toContain(`${AIRPORTS[r.code].city} (${r.code}): ${range(r.min, r.max)}`)
    // A guest who sleeps on a ship is never told about "your hotel".
    for (const s of all(t1)) expect(s).not.toMatch(/your hotel/)
    const t2 = pick('t2_week_before_tour', 3)
    expect(t2.text).toContain('Pickup. Your guide picks you up just outside the Amber Cove cruise terminal, in a private air-conditioned vehicle, and the day is planned around your ship’s all-aboard time. If it isn’t in your booking note, reply with it.')
    // The week before, no airport ride for a guest who arrives by ship.
    expect(t2.text).not.toMatch(/airport/i)
    expect(hrefs(t2.html).some((h) => h.includes('/transfers'))).toBe(false)
  })

  test('t2: the guide picks up where the guest said at checkout, in a private vehicle, never assumed to drop off at the same place', () => {
    const t = pick('t2_week_before_tour').text
    expect(t).toContain('Pickup. Your guide picks you up where you told us at checkout, in a private air-conditioned vehicle, and brings you back. The place is in your confirmation email.')
    expect(t).not.toMatch(/same place|shared|other guests/i)
  })

  test('tour days list every tour, soonest first, with the catalogue title and duration', () => {
    const t = pick('t2_week_before_tour', 1).text
    // A duration is the whole outing, pickup to drop-off (CLAUDE.md, Tours).
    const a = t.indexOf('Tuesday, December 8: Monkey Park & Plantation, 2 hrs, for 2 people')
    const b = t.indexOf('Thursday, December 10: Cable Car to Mount Isabel de Torres, 3 hrs, for 2 people')
    expect(a).toBeGreaterThan(-1)
    expect(b).toBeGreaterThan(a)
    expect(pick('t2_week_before_tour', 1).subject).toBe('Your tours start Tuesday, December 8')
    expect(pick('t2_week_before_tour').subject).toBe('Your tour is on Thursday, December 3')
    // An id the catalogue no longer has keeps the booking's own title and invents no duration.
    expect(pick('t2_week_before_tour', 2).text).toContain('Saturday, December 12: A tour we no longer list, for 9 people')
  })

  test('tour day uses the confirmation email’s own lines and the help page’s weather rule; no guide’s call is promised', () => {
    // emails/BookingConfirmed.tsx, "Before you go": "We will confirm your pickup time with you before the day.",
    // its pickup line and its bring line, word for word (read from the file, so a change there fails here).
    // Under a "Before the day." lead the pickup line drops its own "before the day".
    const bring = 'Bring a valid ID and water, and check your tour’s details for what else to bring: swimwear and water shoes for the waterfalls, closed shoes for the ATVs and buggies.'
    const pickup = 'Your guide picks you up where you told us at checkout, in a private air-conditioned vehicle, and brings you back.'
    const confirmation = sourceWords('emails/BookingConfirmed.tsx')
    for (const line of ['We will confirm your pickup time with you before the day.', pickup, bring]) expect(confirmation).toContain(line)
    for (const key of ['t2_week_before_tour', 'b1_before_you_fly', 'b2_week_before'] as const) {
      const t = pick(key).text
      expect(t).toContain(bring)
      expect(t).not.toMatch(/guide will|guide gets|guide reaches|reach out|guide calls/i)
    }
    expect(pick('t2_week_before_tour').text).toContain(`Pickup. ${pickup}`)
    expect(pick('t2_week_before_tour').text).toContain('Before the day. We will confirm your pickup time with you.\n')
    expect(pick('b1_before_you_fly').text).toContain('Before the day. We will confirm your pickup time with you.\n')
    expect(pick('b2_week_before').text).toContain(`Tour day. We will confirm your pickup time with you before the day. ${bring}`)
    // lib/help-faqs.ts, "What happens if it rains?": the full refund only where no reschedule works.
    expect(pick('t2_week_before_tour').text).toContain('A full refund is given only where no reschedule fits your time in the Dominican Republic.')
    expect(pick('p4_booking_rules').text).toContain('A full refund is given only where no reschedule fits your time in the Dominican Republic.')
  })

  test('private tours, the cruise pickup and the north coast are the site’s own words, read from its pages', () => {
    // lib/help-faqs.ts, "Is transportation included?" (p2's lede, t2, CRUISE_LINE).
    const help = sourceWords('lib/help-faqs.ts')
    for (const words of ['in a private air-conditioned vehicle, just your group and your guide', 'anywhere from Maimón and Cofresí to Sosúa and Cabarete', 'or just outside the Amber Cove or Taino Bay cruise terminal', 'Staying somewhere else? Write to us for a price.']) expect(help).toContain(words)
    // llms.txt: where the rides go (p1, p3), and the cruise day planned around the all-aboard time.
    const llms = sourceWords('app/llms.txt/route.ts')
    for (const words of ['airports to the north coast, from Maimón to Cabarete', "cruise days are planned around the ship's all-aboard time"]) expect(llms).toContain(words)
  })

  test('b2: the week starts with the earlier of landing and the first tour', () => {
    expect(pick('b2_week_before').subject).toBe('Your trip starts Saturday, January 9')
    expect(pick('b2_week_before', 1).subject).toBe('Your trip starts Saturday, February 20')
    expect(pick('b2_week_before', 1).text).toContain('ATV Trail Ride in Puerto Plata on Monday, February 22, and Damajagua Falls, Zip Line & Lunch on Wednesday, February 24.')
  })

  test('the e-Ticket line points at the official form only, and says only what the official page says', () => {
    for (const key of ['p3_before_you_land', 'r2_week_before', 'b2_week_before'] as const) {
      expect(hrefs(pick(key).html)).toContain(ENTRY_FORM_URL)
      // The Ministry of Tourism's e-Ticket page (viajerodigital.mitur.gob.do, read Dec 5 2026): every
      // passenger, from a week before arrival, before the airline's check-in, a QR code customs asks for.
      expect(pick(key).text).toContain('Fill in the e-Ticket. It’s the Dominican Republic’s online entry and exit form, for every passenger. Fill it in during the week before you land, before you check in, and keep its QR code for customs. Find it at eticket.migracion.gob.do (https://eticket.migracion.gob.do/)')
    }
    // The form is on the Dominican government's own address, never a look-alike.
    expect(ENTRY_FORM_URL).toBe('https://eticket.migracion.gob.do/')
    expect(new URL(ENTRY_FORM_URL).hostname).toMatch(/(^|\.)gob\.do$/)
    // The official page does not say the form is free, so no tip does; and it is never called by Jamaica's name.
    for (const c of CASES) for (const s of all(c.tip)) expect(s, name(c)).not.toMatch(/\bfree\b|\bC5\b/i)
    // Entry and exit each need their own form: said wherever the tip covers the flight home.
    expect(pick('r2_week_before').text).toContain('Your flight home needs its own e-Ticket.')
    expect(buildTip('b2_week_before', FIXTURES.BOTH[2]).text).toContain('Your e-Ticket home. The flight home needs its own form, filled in before you check in. Find it at eticket.migracion.gob.do (https://eticket.migracion.gob.do/)')
    // Its link sits on a line of its own, as the entry line's does, so the 44px target never stretches a line of text.
    expect(buildTip('b2_week_before', FIXTURES.BOTH[2]).html).toContain('filled in before you check in.<br>Find it at <a class="tl" href="https://eticket.migracion.gob.do/"')
  })

  test('money: the peso named, our own prices in US dollars up front, and nothing an official page does not say', () => {
    for (const key of ['p3_before_you_land', 'r2_week_before'] as const) {
      expect(pick(key).text).toContain('Money. The local currency is the Dominican peso (DOP). Anything you book with us is paid online, in US dollars, up front.')
    }
    for (const c of CASES) for (const s of all(c.tip)) expect(s, name(c)).not.toMatch(/\bATMs?\b|cambio|exchange (desk|rate)|RD\$|\bpesos? (to|per) |dollars? (are|is) (accepted|widely)/i)
  })

  test('a thin context still makes a whole email, with no empty rows or stray punctuation', () => {
    const land = { date: '2026-11-14', time: '', flight: null }
    const home = { date: '2026-11-21', time: '', flight: null }
    for (const [key, ctx] of [
      ['r1_before_you_fly', { arrival: land }],
      ['r2_week_before', { arrival: land }],
      ['b1_before_you_fly', { arrival: land }],
      ['b2_week_before', { arrival: land }],
      ['b2_week_before', { departure: home }],
      ['t1_airport_ride', {}],
      ['t2_week_before_tour', {}],
    ] as const) {
      const t = buildTip(key, { ...base, track: TIP_TRACK[key], ...ctx })
      expect(t.text, key).not.toMatch(/null|undefined|NaN|\s,|, \.|\.\./)
      expect(visible(t.html), key).not.toMatch(/null|undefined|NaN/)
    }
  })

  test('a tip that describes the landing refuses a context without one, so it can never invent an airport pickup', () => {
    for (const key of NEEDS_ARRIVAL) {
      expect(() => buildTip(key, { ...base, track: TIP_TRACK[key] }), key).toThrow(/needs the arrival leg/)
      expect(() => buildTip(key, { ...base, track: TIP_TRACK[key], departure: { date: '2026-11-21', time: '09:15', flight: null } }), key).toThrow(/needs the arrival leg/)
    }
    expect(() => buildTip('b2_week_before', { ...base, track: 'BOTH' })).toThrow(/needs a ride leg/)
  })

  test('b2 with only the ride home describes that ride, never an airport pickup', () => {
    const t = buildTip('b2_week_before', FIXTURES.BOTH[2])
    // The ride's own airport, from its zone (POP:maimon): Senator Puerto Plata Spa Resort's ride goes to Puerto Plata (POP).
    expect(t.text).toMatch(/\[done\] Ride booked\. From Senator Puerto Plata Spa Resort to [^,.]*\(POP\), hotel pickup Thursday, November 12, 9:15 am Dominican Republic time\./)
    expect(t.text).toContain('[done] Ride booked. From Senator Puerto Plata Spa Resort to Puerto Plata airport (POP), hotel pickup')
    expect(t.text).toContain('before your hotel pickup')
    for (const s of [t.text, t.subject, t.preheader]) {
      // No landing: no "From <airport>", no arrival, no flight home item, no entry form; only the exit's e-Ticket.
      expect(s).not.toMatch(/From (Puerto Plata|Santiago|Santo Domingo|Punta Cana|the) airport|when you land|Landing|Flying home|airport pickup|Fill in the e-Ticket/)
    }
    expect(t.text).toContain('Your e-Ticket home.')
    expect(t.subject).toBe('Your tour is on Sunday, November 8')
    expect(t.text).toContain('Sam, here’s your trip at a glance, and what happens next.')
  })

  test('b2 with only the ride home lists the tour before the ride and tour day before the driver, in the order they happen', () => {
    const t = buildTip('b2_week_before', FIXTURES.BOTH[2]).text
    const at = (s: string) => {
      const i = t.indexOf(s)
      expect(i, s).toBeGreaterThan(-1)
      return i
    }
    expect(at('[done] Tour booked.')).toBeLessThan(at('[done] Ride booked.'))
    expect(at('1. Tour day.')).toBeLessThan(at('2. Your driver’s details.'))
    // A ride home before the tour (an odd trip, but possible) keeps the ride first.
    const early = buildTip('b2_week_before', { ...FIXTURES.BOTH[2], departure: { date: '2026-11-05', time: '09:15', flight: null } }).text
    expect(early.indexOf('[done] Ride booked.')).toBeLessThan(early.indexOf('[done] Tour booked.'))
  })

  test('b2: two tours join with ", and", three or more with semicolons, so the dates never run together', () => {
    const three = buildTip('b2_week_before', {
      ...FIXTURES.BOTH[1],
      tours: [...FIXTURES.BOTH[1].tours!, { title: 'Monkey Park & Plantation', date: '2027-02-25', experienceId: 108, travelers: 4 }],
    }).text
    expect(three).toContain('ATV Trail Ride in Puerto Plata on Monday, February 22; Damajagua Falls, Zip Line & Lunch on Wednesday, February 24; and Monkey Park & Plantation on Thursday, February 25.')
  })

  test('planned and built together: a ride home plus a tour gets b2 about the ride home', () => {
    const email = 'sam@example.org'
    const d = planPerson({
      email,
      joinedAtMs: null,
      ledger: [],
      bookings: [
        rideBooking({ email, departure: '2026-11-12T09:15', hotel: 'Senator Puerto Plata Spa Resort', zone: 'POP:maimon', paidAt: '2026-10-01T00:00:00Z' }),
        tourBooking({ email, dates: ['2026-11-08'], experienceId: 108, paidAt: '2026-10-01T00:00:00Z' }),
      ],
    }, Date.parse('2026-11-01T14:00:00Z'))
    expect(d).toMatchObject({ send: true, key: 'b2_week_before', track: 'BOTH' })
    if (!d.send) return
    const t = buildTip(d.key, { ...d.facts, track: d.track, ...base })
    expect(t.text).not.toMatch(/when you land|Landing|Flying home/)
    expect(t.text).toMatch(/From Senator Puerto Plata Spa Resort to [^,.]*\(POP\), hotel pickup Thursday, November 12, 9:15 am Dominican Republic time\./)
  })
})

describe('t1: the ride fare reads true for every party size', () => {
  // A hotel every airport serves, and a tour that picks up there. As planned (no zone, a TOUR booking
  // stores none) it gets the round trip from each airport; with a zone, the exact fare from that one.
  const HOTEL = 'Casa Marina Beach & Reef'
  const ROWS = DESTINATIONS.filter((d) => d.name === HOTEL)
  const POP = ROWS.find((d) => d.airport === 'POP')!
  const t1For = (passengers: number | null, zone?: string) =>
    buildTip('t1_airport_ride', { ...base, track: 'TOUR', firstName: 'Priya', hotel: HOTEL, zone, passengers, tours: [{ title: 'x', date: '2026-12-03', experienceId: 104, travelers: passengers }] })
  /** The hotel's table for this party, as the text prints it, nearest airport first. */
  const tableFor = (pax: number) => ROWS.map((d) => `${AIRPORTS[d.airport].city} (${d.airport}): ${money(getTransferPrice(d.id, 'round_trip', pax)!)}`).join('\n')

  test('the hotel is sold from all four airports, nearest first', () => {
    expect(ROWS.map((d) => d.airport)).toEqual(['POP', 'STI', 'SDQ', 'PUJ'])
  })

  test('"for up to 4 people" is true: 1 to 4 people pay one fare at every rate-card property, both ways', () => {
    for (const d of DESTINATIONS) {
      for (const trip of ['one_way', 'round_trip'] as const) {
        const one = getTransferPrice(d.id, trip, 1)
        for (const n of [2, 3, 4]) expect(getTransferPrice(d.id, trip, n), `${d.id} ${trip} ${n}`).toBe(one)
      }
    }
  })

  test('1 to 4 people, or a party we do not know: the round trip is "for up to 4 people", never an invented party size', () => {
    for (const n of [1, 2, 3, 4, null]) {
      const t = t1For(n)
      expect(t.text, String(n)).toContain(`here’s the round trip for up to 4 people from each airport that serves it.\n\n${tableFor(n ?? 1)}\n`)
      expect(t.preheader, String(n)).toBe(`Your ride to ${HOTEL}: from $${getTransferPrice(POP.id, 'round_trip', n ?? 1)} round trip for up to 4 people, by the airport you fly into.`)
      expect(t.text, String(n)).not.toMatch(/for \d people/)
      const z = t1For(n, POP.zone)
      const rt = getTransferPrice(POP.id, 'round_trip', n ?? 1)
      const ow = getTransferPrice(POP.id, 'one_way', n ?? 1)
      expect(z.text, String(n)).toContain(`Round trip: $${rt} for up to 4 people, about 10% less than two one-ways\nOne way: $${ow}\n`)
      expect(z.preheader, String(n)).toContain(`$${rt} round trip for up to 4 people`)
      expect(z.text, String(n)).not.toMatch(/for \d people/)
    }
  })

  test('5 to 7 people: the round trip names the party, and the helper says they share one vehicle, never "up to 4"', () => {
    for (const n of [5, 6, 7]) {
      const t = t1For(n)
      expect(t.text).toContain(`here’s the round trip for ${n} people from each airport that serves it.\n\n${tableFor(n)}\n`)
      expect(t.text).toContain(`All ${n} of you ride together in one private vehicle.`)
      expect(t.preheader).toContain(`from $${getTransferPrice(POP.id, 'round_trip', n)} round trip for ${n} people`)
      const z = t1For(n, POP.zone)
      const rt = getTransferPrice(POP.id, 'round_trip', n)
      expect(z.text).toContain(`Round trip: $${rt} for ${n} people, about 10% less than two one-ways\nOne way: $${getTransferPrice(POP.id, 'one_way', n)}\n`)
      expect(z.text).toContain(`All ${n} of you ride together in one private vehicle.`)
      expect(z.preheader).toContain(`$${rt} round trip for ${n} people`)
      for (const s of [t.text, t.preheader, z.text, z.preheader]) expect(s, String(n)).not.toMatch(/up to 4|1 to 4/)
    }
  })

  test('8 or more: their hotel’s fare for up to 4, said to be that, the custom quote, and the way to ask for it', () => {
    for (const n of [8, 12]) {
      const t = t1For(n)
      expect(t.text).toContain(`here’s the round trip for up to 4 people from each airport that serves it.\n\n${tableFor(4)}\n`)
      const z = t1For(n, POP.zone)
      expect(z.text).toContain('If you still need a ride from Puerto Plata airport (POP) to your hotel, here’s what it costs for up to 4 people.')
      expect(z.text).toContain(`Round trip: $${getTransferPrice(POP.id, 'round_trip', 4)} for up to 4 people, about 10% less than two one-ways\nOne way: $${getTransferPrice(POP.id, 'one_way', 4)}\n`)
      for (const tip of [t, z]) {
        expect(tip.text).toContain('Groups of 8 or more get a custom quote.')
        expect(tip.text).toContain(`For ${n} of you, reply with your hotel and your dates, and one of us will quote the ride within 24 hours.`)
        expect(tip.text).not.toMatch(new RegExp(`for ${n} people|All ${n} of you`))
        expect(tip.preheader).not.toMatch(/up to 4|\$/)
      }
      expect(t.preheader).toBe('Your group’s ride: reply with your hotel and your dates, and we’ll quote it.')
      expect(z.preheader).toBe('Your group’s ride from Puerto Plata airport (POP): reply with your hotel and your dates, and we’ll quote it.')
    }
    // With no hotel we can price, the airport table, its own 1 to 4 lede, and the same quote.
    const away = buildTip('t1_airport_ride', { ...base, track: 'TOUR', passengers: 9, tours: [{ title: 'x', date: '2026-12-03', experienceId: 104, travelers: 9 }] })
    expect(away.text).toContain('here’s what a round trip costs for 1 to 4 people (the vehicle seats 7), from each airport we serve.')
    expect(away.text).toContain('For 9 of you, reply with your hotel and your dates, and one of us will quote the ride within 24 hours.')
  })

  test('the ride is asked about, never presented as booked', () => {
    for (const n of [3, 6, 9, null]) {
      // As planned: the hotel, every airport that serves it.
      const t = t1For(n)
      expect(t.subject).toBe('Getting from the airport to your hotel')
      expect(t.text).toMatch(/If you still need a ride to your hotel/)
      // A zone names the airport: the subject and the lede say it.
      const z = t1For(n, POP.zone)
      expect(z.subject).toMatch(/^Getting from [^,]*\bPOP\b[^,]* to your hotel$/)
      expect(z.text).toMatch(/If you still need a ride from [^,.]*\bPOP\b/)
      for (const tip of [t, z]) expect(tip.text).not.toMatch(/ride is booked|your ride from the airport/i)
    }
  })
})

describe('every ride fare leads with the round trip (owner, Sept 27 2026: "it should market the round trip")', () => {
  const pick = (key: TipKey, i = 0) => CASES.find((c) => c.key === key && c.i === i)!.tip
  const HOTEL = 'Casa Marina Beach & Reef'
  /** Every tip the fixtures render, plus t1 for every party size (as planned, and with a zone), a cruise-port pickup and a bare context. */
  const t1 = (ctx: Partial<TipContext>): BuiltTip => buildTip('t1_airport_ride', { ...base, track: 'TOUR', ...ctx })
  const PARTIES = [1, 2, 3, 4, 5, 6, 7, 8, 12, null]
  const TIPS: Array<[string, TipKey, BuiltTip]> = [
    ...CASES.map((c): [string, TipKey, BuiltTip] => [name(c), c.key, c.tip]),
    ...PARTIES.flatMap((n): Array<[string, TipKey, BuiltTip]> => [
      [`t1 ${HOTEL} x${n}`, 't1_airport_ride', t1({ hotel: HOTEL, passengers: n, tours: [{ title: 'x', date: '2026-12-03', experienceId: 104, travelers: n }] })],
      [`t1 ${HOTEL} POP x${n}`, 't1_airport_ride', t1({ hotel: HOTEL, zone: 'POP:sosua', passengers: n, tours: [{ title: 'x', date: '2026-12-03', experienceId: 104, travelers: n }] })],
    ]),
    ['t1 unknown place', 't1_airport_ride', t1({ hotel: 'Test Cruise Port', tours: [{ title: 'x', date: '2026-12-03', experienceId: 104, travelers: 2 }] })],
    ['t1 bare', 't1_airport_ride', t1({})],
  ]
  /** The fare table's header and values as the HTML shows them. */
  const fareTable = (html: string) => ({
    head: /<th scope="col" align="right"[^>]*>([^<]*)<\/th>/.exec(html)?.[1],
    values: Array.from(html.matchAll(/<td align="right" valign="top" style="[^"]*">([^<]*)/g)).map((m) => m[1]),
  })
  /** The paragraph right after the headline: the lede. */
  const lede = (t: BuiltTip) => {
    const blocks = t.text.split('\n\n')
    const h1 = /<h1 [^>]*>([^<]*)<\/h1>/.exec(t.html)![1].replace(/&nbsp;/g, ' ')
    expect(blocks.indexOf(h1), h1).toBeGreaterThan(0)
    return blocks[blocks.indexOf(h1) + 1]
  }

  test('p1’s table, and t1’s when it shows one, is the round trip: its header and every value, each with its airport', () => {
    // The airport table: every airport's round-trip range, in the site's order (no hotel, and a guest off a ship).
    const want = AIRPORT_RANGES.map((r) => range(r.min, r.max))
    for (const t of [pick('p1_ride_costs'), pick('t1_airport_ride', 1), pick('t1_airport_ride', 3)]) {
      expect(fareTable(t.html)).toEqual({ head: 'Round trip', values: want })
      expect(t.html).not.toMatch(/>One way</)
    }
    // A hotel sold from four airports: its own round trip from each (for up to 4 when the party needs a quote).
    for (const [i, hotel, pax] of [[0, 'Casa Marina Beach & Reef', 3], [2, 'Senator Puerto Plata Spa Resort', 4]] as const) {
      const t = pick('t1_airport_ride', i)
      expect(fareTable(t.html)).toEqual({ head: 'Round trip', values: destinationsByName(hotel).map((d) => money(getTransferPrice(d.id, 'round_trip', pax)!)) })
      expect(t.html).not.toMatch(/>One way</)
    }
  })

  test('every preheader and lede that states a ride fare states the round trip, and states it first', () => {
    let priced = 0
    for (const [label, key, t] of TIPS) {
      // p2's one price is a tour's, with its party limit; every other preheader price is a ride's.
      if (key !== 'p2_tours' && /\$\d/.test(t.preheader)) {
        priced++
        expect(t.preheader, label).toMatch(/\$\d[\d,]*( to \$\d[\d,]*)? round trip\b/)
        expect(t.preheader, label).not.toMatch(/one way/i)
      }
      // The first direction any version names is the round trip: a one-way
      // fare only ever follows it (the preheader leads the HTML's visible words).
      for (const s of [t.preheader, lede(t), t.text, visible(t.html)]) {
        const first = /round trip|one[ -]way/i.exec(s)
        if (first) expect(first[0].toLowerCase(), `${label}: ${s.slice(0, 120)}`).toBe('round trip')
      }
    }
    // The preheaders that price a ride: p1's two fixtures, t1 at a known hotel (Priya's, every airport;
    // Kai's, one row by its zone), and the hotel for parties of 1 to 7 and a party we do not know, as
    // planned and with a zone (8 each).
    expect(priced).toBe(2 + 2 + 8 + 8)
    expect(pick('p2_tours').preheader).not.toMatch(/round trip|one[ -]way/i)
    expect(lede(pick('p1_ride_costs'))).toMatch(/Here’s the round trip from each airport, the same to every hotel we serve:$/)
    for (const i of [1, 3]) expect(lede(pick('t1_airport_ride', i))).toMatch(/here’s what a round trip costs for 1 to 4 people \(the vehicle seats 7\), from each airport we serve\.$/)
    for (const i of [0, 2]) expect(lede(pick('t1_airport_ride', i))).toMatch(/here’s the round trip for up to 4 people from each airport that serves it\.$/)
  })

  test('the one-way fare is second everywhere a tip gives one: under a fare table, and under the round trip at a known hotel', () => {
    for (const [label, , t] of TIPS) {
      for (const m of Array.from(t.text.matchAll(/one way\b/gi))) {
        expect(t.text.slice(0, m.index).toLowerCase(), label).toContain('round trip')
      }
    }
    for (const t of [pick('p1_ride_costs'), pick('t1_airport_ride', 1), pick('t1_airport_ride', 3)]) {
      expect(t.text).toContain(`Round trips cost about 10% less than two one-ways. ${ONE_WAY_LINE} Parties of 5 to 7`)
    }
    expect(pick('p3_before_you_land').text).not.toMatch(/one way/i)
  })

  test('written one way: "round trip", never "round-trip"', () => {
    for (const [label, , t] of TIPS) for (const s of all(t)) expect(s, label).not.toMatch(/round-trip/i)
  })

  test('"about 10% less than two one-ways" holds at every property, for every party the site prices online', () => {
    for (const d of DESTINATIONS) {
      for (let n = 1; n <= MAX_TRANSFER_PASSENGERS; n++) {
        const ow = getTransferPrice(d.id, 'one_way', n)!
        const rt = getTransferPrice(d.id, 'round_trip', n)!
        const saving = 1 - rt / (2 * ow)
        // Measured Dec 10 2026 on this site's sample rates: 9.7% to 11.5%. The fares over 11% are the
        // cheapest airport's (any hotel from POP, $50 a ride), where the card's fixed fee is paid once
        // on a round trip and twice on two one-ways. So "about 10% less" never oversells: no fare
        // saves under 8%, and none saves so much more that the line would hide the deal.
        expect(saving, `${d.id} x${n}: $${rt} against 2 x $${ow}`).toBeGreaterThanOrEqual(0.08)
        expect(saving, `${d.id} x${n}: $${rt} against 2 x $${ow}`).toBeLessThanOrEqual(0.14)
      }
    }
  })
})

describe('the ten tips read as one series', () => {
  test('every tip promises the same reply in the same words, once, and ends on it: no sign-off', () => {
    expect(REPLY_PROMISE).toBe('one of us will write back within 24 hours.')
    expect(REPLY_HTML.replace(/&nbsp;/g, ' ')).toBe(REPLY_PROMISE)
    for (const c of CASES) {
      for (const s of [c.tip.text, visible(c.tip.html)]) {
        expect(s.split(REPLY_PROMISE).length - 1, name(c)).toBe(1)
        expect(s, name(c)).not.toMatch(/a person here|writes back|answers within/)
        // The owner removed "Walk good." on Sept 27 2026 and asked for no replacement.
        expect(s, name(c)).not.toMatch(/walk good|see you soon|cheers|irie|one love|best wishes|regards/i)
      }
      // The reply line is the last thing the email says before the footer, in
      // both versions. Only t1 shows anything after it: its one photo, so the
      // first screen holds only the fare and the button.
      expect(c.tip.text, name(c)).toContain(`${REPLY_PROMISE}\n\nYou asked MAPL Tours Dominican Republic`)
      const beforeRule = c.tip.html.slice(0, c.tip.html.indexOf('<hr '))
      expect(beforeRule, name(c)).toContain(`${REPLY_HTML}</p>`)
      const tail = beforeRule.slice(beforeRule.lastIndexOf(`${REPLY_HTML}</p>`) + `${REPLY_HTML}</p>`.length)
      if (c.key === 't1_airport_ride') expect(tail, name(c)).toMatch(/^\n<img [^>]*>\n$/)
      else expect(tail.trim(), name(c)).toBe('')
    }
  })

  test('every booked tip greets the guest by name before the facts, and only t1 says "booked" again under the eyebrow', () => {
    for (const c of CASES.filter((x) => TIP_TRACK[x.key] !== 'PROSPECT')) {
      // The text version runs: brand, eyebrow, headline, lede, then the facts.
      const [, eyebrow, , lede] = c.tip.text.split('\n\n')
      expect(eyebrow, name(c)).toMatch(/ BOOKED$/)
      if (c.ctx.firstName) expect(lede.startsWith(`${c.ctx.firstName}, `), `${name(c)}: ${lede}`).toBe(true)
      if (c.key !== 't1_airport_ride') expect(lede, name(c)).not.toMatch(/\bbooked\b/)
    }
  })

  test('p2 names its three tours by what the catalogue calls them', () => {
    const t = buildTip('p2_tours', FIXTURES.PROSPECT[0])
    const [falls, atv, monkeys] = P2_IDS.map((id) => exp(id).title)
    // The subject's waterfalls, ATVs and monkeys, one per tour.
    expect(t.subject).toBe('A day off the resort: waterfalls, ATVs and monkeys')
    expect(falls).toMatch(/^Damajagua Falls/)
    expect(atv).toMatch(/^ATV Trail Ride in Puerto Plata$/)
    expect(monkeys).toMatch(/^Monkey Park/)
    // The preheader's names come from the same titles.
    for (const word of ['Damajagua Falls', 'ATV', 'monkey']) {
      expect(t.preheader.toLowerCase(), word).toContain(word.toLowerCase())
      expect([falls, atv, monkeys].some((x) => x.toLowerCase().includes(word.toLowerCase())), word).toBe(true)
    }
  })
})

describe('photos: our partner’s own, email-safe, held back by the deploy guard, and of what the email is about', () => {
  const DIR = join(__dirname, '../../public/media/partners/lasanc/email-tips')
  /** lib/partner-media.json: every partner file, with what it was cut from and whether we may publish it. */
  const media = partnerMedia as { files: Array<{ file: string; source: string; licence: string; owner: string; tourPlanId?: number; width: number; height: number; bytes: number }> }
  const entry = (file: string) => media.files.find((f) => f.file === file)
  const folderOf = (file: string) => file.split('/').slice(0, -1).join('/')
  /** The partner's original file name for a photo: the same photograph has one name on several tours' pages. */
  const original = (file: string) => entry(file)!.source.split('?')[0].split('/').pop()
  const pick = (key: TipKey, i = 0) => CASES.find((c) => c.key === key && c.i === i)!.tip
  const files = (t: BuiltTip) => Array.from(t.html.matchAll(/<img src="[^"]*\/([a-z-]+\.jpg)"/g)).map((m) => m[1])
  const alts = (t: BuiltTip) => Array.from(t.html.matchAll(/<img [^>]*alt="([^"]*)"/g)).map((m) => m[1])

  /** Width, height and whether it is progressive, from the JPEG's frame header. */
  function jpeg(buf: Buffer): { width: number; height: number; progressive: boolean } {
    expect(buf.readUInt16BE(0)).toBe(0xffd8)
    let i = 2
    while (i + 9 < buf.length) {
      expect(buf[i]).toBe(0xff)
      const marker = buf[i + 1]
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7), progressive: marker === 0xc2 }
      }
      i += 2 + buf.readUInt16BE(i + 2)
    }
    throw new Error('no frame header')
  }

  test('every photo is a file in public/media/partners/lasanc/email-tips: a progressive JPEG, 2:1, at most 1200 wide, 100 KB or less (the ride photo 90 or less), the size PHOTOS declares', () => {
    expect(TIPS_MEDIA_BASE).toBe('https://mapltoursdr.com/media/partners/lasanc/email-tips/')
    for (const [name, p] of Object.entries(PHOTOS)) {
      const buf = readFileSync(join(DIR, p.file))
      const f = jpeg(buf)
      expect(f, name).toEqual({ width: p.width, height: p.height, progressive: true })
      expect(p.width, name).toBeLessThanOrEqual(1200)
      expect(Math.abs(p.width / 2 - p.height), name).toBeLessThanOrEqual(1)
      expect(buf.length, name).toBeLessThanOrEqual(100 * 1024)
    }
    // The ride photo is in four tips (p1, r1, t1, and the general photo for a tour with none): light, and sharp at 2x.
    expect(readFileSync(join(DIR, PHOTOS[RIDE_PHOTO].file)).length).toBeLessThanOrEqual(90 * 1024)
    expect(PHOTOS[RIDE_PHOTO].width).toBeGreaterThanOrEqual(2 * PHOTO_WIDTH)
    // Nothing in the folder that PHOTOS does not list (an entry no tour picks any more stays only so tips already sent keep their picture).
    expect(readdirSync(DIR).sort()).toEqual(Object.values(PHOTOS).map((p) => p.file).sort())
  })

  test('every photo is listed in lib/partner-media.json as granted, cut from a photo of the partner’s that is listed too, never enlarged, and never in a tour gallery', () => {
    // scripts/check-partner-media.mjs refuses a deploy while any partner file is unlisted or not granted,
    // so no tip can go before Lasanc agrees in writing; tourPlanId would put a cut into a tour's gallery
    // the next time scripts/build-tour-catalogue.mts runs.
    for (const p of Object.values(PHOTOS)) {
      const e = entry(`/media/partners/lasanc/email-tips/${p.file}`)
      expect(e, p.file).toBeTruthy()
      // Pending until the owner recorded every partner file's permission on Dec 12 2026 (lib/partner-media.json grantedOn, grantedBy).
      expect(e!.licence, p.file).toBe('granted')
      expect(e!.owner, p.file).toBe('Lasanc Transfers Tours')
      expect(e!.tourPlanId, p.file).toBeUndefined()
      expect({ width: e!.width, height: e!.height, bytes: e!.bytes }, p.file).toEqual({ width: p.width, height: p.height, bytes: readFileSync(join(DIR, p.file)).length })
      const from = entry(e!.source)
      expect(from, `${p.file} <- ${e!.source}`).toBeTruthy()
      expect(e!.source, p.file).toMatch(/^\/media\/partners\/lasanc\/[a-z0-9-]+\/\d\d\.webp$/)
      expect(from!.licence).toBe('granted')
      // Never enlarged: a 2:1 cut of the source is never wider than the source.
      expect(p.width, p.file).toBeLessThanOrEqual(from!.width)
      expect(p.height, p.file).toBeLessThanOrEqual(from!.height)
    }
  })

  test('alt text follows the copy rules and names only a place its tour’s own title names', () => {
    const PLACES = ['Puerto Plata', 'Mount Isabel', 'Damajagua', 'Sosúa', 'Cabarete', 'Maimón', 'Cofresí', 'Costambar', 'Playa Dorada', 'Amber Cove', 'Taino Bay', 'Malecón', 'Santiago', 'Santo Domingo', 'Punta Cana', 'Altos de Chavón', 'Higüey', 'Cayo Arena', 'Cayo Levantado', 'Samaná', 'La Romana', 'Bayahibe', 'Juan Dolio', 'Rincón', 'Bávaro']
    for (const [key, p] of Object.entries(PHOTOS)) {
      expect(p.alt).not.toMatch(/[–—!]|MAPL TOURS/)
      expect(p.alt.length).toBeGreaterThanOrEqual(20)
      // Never MAPL Tours Jamaica's places, never our partner's name, and never a role the frame cannot show.
      expect(p.alt).not.toMatch(/Jamaica|Dunn|Rick|Negril|Montego|Ocho Rios|Martha Brae|Lasanc|Runners|\bguide\b|\bhost\b|\bcaptain\b|\bdriver\b|\bstaff\b|\bwaiter\b/i)
      const tours = experiences.filter((e) => TOUR_PHOTOS[e.id] === key)
      for (const place of PLACES.filter((x) => p.alt.includes(x))) {
        expect(tours.length, `${key} names ${place}`).toBeGreaterThan(0)
        for (const e of tours) expect(e.title, `${key} names ${place}`).toContain(place)
      }
    }
    // The ride photos name no place at all, and show no vehicle: the sea, never a car, van, bus, boat or ship.
    for (const k of [RIDE_PHOTO, RIDE_PHOTO_2]) {
      for (const place of PLACES) expect(PHOTOS[k].alt).not.toContain(place)
      expect(PHOTOS[k].alt).not.toMatch(/\b(car|cars|van|bus|truck|vehicle|road|boat|catamaran|ship|cruise|cable)\b/i)
    }
  })

  test('every catalogue tour has a photo of its own, from its own page; a tour the catalogue no longer has gets the general one', () => {
    for (const e of experiences) expect(e.id in TOUR_PHOTOS, `${e.id} ${e.title}: choose its photo in TOUR_PHOTOS`).toBe(true)
    // Every one of the 13 has its own, and no two share one.
    expect(experiences.map((e) => e.id)).toEqual([101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113])
    expect(experiences.filter((e) => !TOUR_PHOTOS[e.id]).map((e) => e.id)).toEqual([])
    expect(new Set(experiences.map((e) => TOUR_PHOTOS[e.id])).size).toBe(experiences.length)
    // Its own: cut from a photo in the tour's own folder (the folder of its catalogue image, or of its story photo where
    // the catalogue image is a licensed stock photo, since Dec 12 2026), or the same photograph there: the same original
    // name at another size, or the very same file under another name.
    const bytes = (file: string) => readFileSync(join(__dirname, '../../public', file))
    for (const e of experiences) {
      const cut = entry(`/media/partners/lasanc/email-tips/${PHOTOS[TOUR_PHOTOS[e.id]!].file}`)!
      const own = folderOf(e.image.startsWith('/media/partners/adobe-stock/') ? e.storyImage! : e.image)
      const sameFolder = folderOf(cut.source) === own
      const samePhoto = media.files.some((f) => folderOf(f.file) === own && (original(f.file) === original(cut.source) || bytes(f.file).equals(bytes(cut.source))))
      expect(sameFolder || samePhoto, `${e.id} ${e.title}: ${cut.source} is not from ${own}`).toBe(true)
    }
    expect(tourPhoto(999)).toBeNull()
    expect(tourPhoto(null)).toBeNull()
    expect(toursPhoto([{ experienceId: 999 }])).toBe(PHOTOS[TOUR_FALLBACK])
    expect(toursPhoto([])).toBe(PHOTOS[TOUR_FALLBACK])
    // The soonest tour with a photo of its own: an unknown id first, then the Damajagua falls, shows the falls.
    expect(toursPhoto([{ experienceId: 999 }, { experienceId: 104 }])).toBe(PHOTOS.canyonPoolAndLadders)
    // The general photo is the ride's bay.
    expect(TOUR_FALLBACK).toBe(RIDE_PHOTO)
  })

  test('the alts say only what the frame shows', () => {
    // The waterfalls are not named: the frames do not show which falls they are.
    for (const k of ['canyonPoolAndLadders', 'waterfallInAGrotto', 'laddersBesideTheFalls'] as const) expect(PHOTOS[k].alt).not.toMatch(/Damajagua|27|Charcos/)
    // The monkey's kind is not named: our partner's words and photos disagree, and it is asked (lasanc-catalogue-copy.json, questions).
    expect(PHOTOS.monkeyEating.alt).toBe('A small monkey with a white face and golden arms sitting on a wooden bench, holding food to its mouth')
    // Nothing in the frame says who the man in the green shirt at the lunch table is.
    expect(PHOTOS.lunchOnATerrace.alt).toBe('A group smiling around a lunch table on a wooden terrace, plates of rice and salad, a city far below beyond the rail')
  })

  test('the ride and arrivals emails show the sea, never a vehicle: two photographs, so a guest who gets r1 and r2 sees two', () => {
    const ride = [PHOTOS[RIDE_PHOTO].file, PHOTOS[RIDE_PHOTO_2].file]
    for (const c of CASES.filter((x) => ['p1_ride_costs', 'p3_before_you_land', 'r1_before_you_fly', 'r2_week_before', 't1_airport_ride'].includes(x.key))) {
      expect(files(c.tip), name(c)).toHaveLength(1)
      expect(ride, name(c)).toContain(files(c.tip)[0])
    }
    // The same guest gets r1 and r2: two different shots, cut from two different photographs.
    expect(files(pick('r1_before_you_fly'))).not.toEqual(files(pick('r2_week_before')))
    expect(files(pick('p1_ride_costs'))).not.toEqual(files(pick('p3_before_you_land')))
    const sourceOf = (k: typeof RIDE_PHOTO) => entry(`/media/partners/lasanc/email-tips/${PHOTOS[k].file}`)!.source
    expect(sourceOf(RIDE_PHOTO)).not.toBe(sourceOf(RIDE_PHOTO_2))
  })

  test('a booked tour email shows THAT tour: t2, b2 and b1 the soonest tour with a photo, or the general one', () => {
    for (const c of CASES.filter((x) => ['t2_week_before_tour', 'b2_week_before', 'b1_before_you_fly'].includes(x.key))) {
      const soonest = [...(c.ctx.tours ?? [])].sort((a, b) => (a.date < b.date ? -1 : 1))
      const own = soonest.map((t) => tourPhoto(t.experienceId)).find((p) => p)
      expect(files(c.tip), name(c)).toEqual([(own ?? PHOTOS[TOUR_FALLBACK]).file])
    }
    // Every catalogue tour, in t2.
    for (const e of experiences) {
      const t = buildTip('t2_week_before_tour', { ...base, track: 'TOUR', tours: [{ title: e.title, date: '2026-12-03', experienceId: e.id, travelers: 2 }] })
      expect(files(t), `${e.id}`).toEqual([(tourPhoto(e.id) ?? PHOTOS[TOUR_FALLBACK]).file])
    }
    // Sam's two tours, the monkey park (December 8) then the cable car (December 10): the sooner one's own photo.
    expect(files(pick('t2_week_before_tour', 1))).toEqual([PHOTOS.monkeyEating.file])
    // Lee's city tour and cable car shows the cable car over the city.
    expect(files(pick('t2_week_before_tour', 3))).toEqual([PHOTOS.cableCarOverTheCity.file])
    // A tour the catalogue no longer lists: the general photo.
    expect(files(pick('t2_week_before_tour', 2))).toEqual([PHOTOS[TOUR_FALLBACK].file])
  })

  // Owner, Oct 11 2026 (from Sentinel): a photo is never a link. The button
  // above it is the one large target, and a picture that went to the same
  // page split the action and repeated the destination for screen readers.
  test('p2 shows the tour it leads with, p4 a tour to choose; no photo is a link', () => {
    expect(files(pick('p2_tours'))).toEqual([tourPhoto(P2_IDS[0])!.file])
    // p4's tour to choose is none of p2's three.
    expect(files(pick('p4_booking_rules'))).toEqual([PHOTOS.umbrellaStreet.file])
    expect(P2_IDS.map((id) => TOUR_PHOTOS[id])).not.toContain('umbrellaStreet')
    for (const c of CASES) {
      expect(c.tip.html, name(c)).not.toMatch(/<a [^>]*>\s*<img /)
      expect(c.tip.html, name(c)).not.toMatch(/_photo[&"]/)
      for (const alt of alts(c.tip)) expect(alt).not.toMatch(/[–—!]/)
    }
  })

  // Owner, Oct 11 2026 (from Sentinel): the line right under the button answers
  // the doubt that stops the tap, so it is body size; any line after it is small print.
  test('the first line under every button is 16px body text, any later line 14px', () => {
    let twoLines = 0
    for (const c of CASES) {
      const after = c.tip.html.slice(c.tip.html.indexOf('</table>', c.tip.html.indexOf(PRIMARY_MARK)) + '</table>'.length)
      const first = /^<p style="([^"]*)">/.exec(after)
      expect(first, name(c)).not.toBeNull()
      expect(first![1], name(c)).toMatch(/^margin:0 0 16px;font-size:16px;line-height:1\.6;color:#2b2926;/)
      const second = /^<p style="[^"]*">[\s\S]*?<\/p><p style="([^"]*)">/.exec(after)
      if (/margin-bottom:4px;/.test(first![1])) {
        expect(second, name(c)).not.toBeNull()
        expect(second![1], name(c)).toMatch(/font-size:14px;/)
        twoLines++
      }
    }
    // p1, p2 and p3 carry the code line second.
    expect(twoLines).toBeGreaterThan(0)
  })

  describe('where each photo sits', () => {
    /** Where the gold pill's table ends: the helper lines, if any, come next. */
    const afterPill = (html: string) => html.indexOf('</table>', html.indexOf(PRIMARY_MARK)) + '</table>'.length
    const at = (html: string, s: string) => {
      const i = html.indexOf(s)
      expect(i, s).toBeGreaterThan(-1)
      return i
    }
    const land = { date: '2027-01-09', time: '11:05', flight: 'AA 0987' }

    test('b1: exactly ONE photo for every catalogue tour, an unknown id and no tour; the tour’s own under "Tour day", else the general photo in that same place', () => {
      const ctxs: Array<[string, TipContext]> = [
        ...[...experiences.map((e) => e.id), 999, null].map((id): [string, TipContext] => [
          String(id),
          { ...base, track: 'BOTH', hotel: 'VH Gran Ventana Beach Resort', arrival: land, tours: [{ title: 'A tour', date: '2027-01-11', experienceId: id, travelers: 2 }] },
        ]),
        ['no tour', { ...base, track: 'BOTH', hotel: 'VH Gran Ventana Beach Resort', arrival: land, tours: [] }],
        ...CASES.filter((c) => c.key === 'b1_before_you_fly').map((c): [string, TipContext] => [name(c), c.ctx]),
      ]
      for (const [label, ctx] of ctxs) {
        const t = buildTip('b1_before_you_fly', ctx)
        const own = [...(ctx.tours ?? [])].sort((x, y) => (x.date < y.date ? -1 : 1)).map((x) => tourPhoto(x.experienceId)).find((p) => p)
        expect(files(t), label).toEqual([(own ?? PHOTOS[TOUR_FALLBACK]).file])
        // Under "Tour day", before its first line.
        const img = at(t.html, '<img ')
        expect(img, label).toBeGreaterThan(at(t.html, '>Tour&nbsp;day</h2>'))
        expect(img, label).toBeLessThan(at(t.html, '>Before the day.</b>'))
        // Nothing directly under the button: its helper, then "When you land".
        const next = t.html.slice(afterPill(t.html), t.html.indexOf('<h2'))
        expect(next, label).toMatch(/^<p [^>]*>Flight changed\? [^<]*<\/p>\n$/)
        expect(t.html.slice(t.html.indexOf('<h2')), label).toMatch(/^<h2 [^>]*>When you&nbsp;land<\/h2>/)
      }
    })

    test('r1: the ride photo heads "When you land", never between the booking and that heading', () => {
      for (const c of CASES.filter((x) => x.key === 'r1_before_you_fly')) {
        const h = c.tip.html
        expect(h.slice(afterPill(h), h.indexOf('<h2')), name(c)).toMatch(/^<p [^>]*>Flight changed\? [^<]*<\/p>\n$/)
        const img = at(h, '<img ')
        expect(img, name(c)).toBeGreaterThan(at(h, '>When you&nbsp;land</h2>'))
        expect(img, name(c)).toBeLessThan(at(h, '>Look for your name.</b>'))
      }
    })

    test('t1: the photo sits below the reply line, so the first screen holds only the fare and the button', () => {
      const HOTEL = 'Casa Marina Beach & Reef'
      const variants: TipContext[] = [
        ...CASES.filter((c) => c.key === 't1_airport_ride').map((c) => c.ctx),
        ...[1, 3, 6, 9, null].flatMap((n): TipContext[] => [undefined, 'POP:sosua'].map((zone) => ({ ...base, track: 'TOUR', hotel: HOTEL, zone, passengers: n, tours: [{ title: 'x', date: '2026-12-03', experienceId: 104, travelers: n }] }))),
        { ...base, track: 'TOUR' },
      ]
      for (const ctx of variants) {
        const t = buildTip('t1_airport_ride', ctx)
        const label = `${ctx.hotel ?? 'no hotel'} ${ctx.zone ?? ''} ${ctx.passengers ?? ''}`
        expect(files(t), label).toEqual([PHOTOS[RIDE_PHOTO].file])
        const reply = at(t.html, REPLY_HTML)
        expect(at(t.html, '<img '), label).toBeGreaterThan(reply)
        // Between the button and the reply line: its helper lines and the
        // shared group invitation (Oct 11 2026), nothing else.
        expect(t.html.slice(afterPill(t.html), reply), label).toMatch(/^(<p [^>]*>[^<]*<\/p>)+\n<table [^>]*><tr><td bgcolor="#EEF4EE"[^>]*><p [^>]*>Want more tips from locals\?<\/p><p [^>]*><a [^>]*>Join our Facebook group<\/a><\/p><\/td><\/tr><\/table>\n<p [^>]*>Anything else\? Just reply, and $/)
      }
    })

    test('t2: "Plans changed? Just reply." is back under the button, said once, and the email still ends on the booked reply line', () => {
      for (const c of CASES.filter((x) => x.key === 't2_week_before_tour')) {
        const h = c.tip.html
        expect(h.slice(afterPill(h)), name(c)).toMatch(/^<p [^>]*>Plans changed\? Just reply\.<\/p>\n/)
        expect(c.tip.text, name(c)).toMatch(/View my booking: \S+\nPlans changed\? Just reply\.\n/)
        for (const s of [c.tip.text, visible(h)]) {
          expect(s.split('Plans changed?').length - 1, name(c)).toBe(1)
          expect(s, name(c)).toContain(`Anything else? Just reply, and ${REPLY_PROMISE}`)
        }
      }
    })

    test('a photo before a new question leaves 32px (t2, p2, p4); every other photo 16px', () => {
      for (const c of CASES) {
        const found = Array.from(c.tip.html.matchAll(/<img [^>]*margin:16px 0 (\d+)px;[^>]*>(<\/a>)?\n(.{0,160})/g))
        expect(found.length, name(c)).toBe(files(c.tip).length)
        for (const m of found) {
          const question = /^<p [^>]*margin-bottom:4px;">(Need|Know)/.test(m[3])
          expect(Number(m[1]), `${name(c)}: ${m[3]}`).toBe(question ? 32 : 16)
        }
      }
      for (const key of ['t2_week_before_tour', 'p2_tours', 'p4_booking_rules'] as const) expect(pick(key).html, key).toContain('margin:16px 0 32px;')
    })
  })
})

describe('the guests’ Facebook group', () => {
  test('this site has none yet, and then no tip invites to one', async () => {
    const real = await vi.importActual<typeof import('../../lib/facebook-group')>('../../lib/facebook-group')
    expect(real.FACEBOOK_GROUP).toBeNull()
    const saved = fb.group
    fb.group = null
    try {
      for (const c of CASES) {
        const t = buildTip(c.key, c.ctx)
        for (const s of [t.html, t.text]) expect(s, name(c)).not.toMatch(/facebook|Join our Facebook group|Want more tips from locals/i)
        // The reply line still comes right after the tip's own content.
        expect(t.text.split(REPLY_PROMISE).length - 1, name(c)).toBe(1)
      }
    } finally {
      fb.group = saved
    }
  })
})

describe('the tips are about the Dominican Republic', () => {
  test('no tip names Jamaica, its airport, towns, tours, money or arrival form', () => {
    const jamaica = /Jamaica|\bMBJ\b|Sangster|Montego|Negril|Ocho Rios|Martha Brae|Rick.s Cafe|Dunn.s River|Nine Mile|Collin|enterjamaica|\bC5\b|Digicel/
    const offenders = CASES.flatMap((c) => all(c.tip).flatMap((s) => {
      const m = jamaica.exec(s)
      return m ? [`${name(c)}: ${m[0]}`] : []
    }))
    expect(Array.from(new Set(offenders))).toEqual([])
  })

  test('no tip names our partner, the partners before it, or the regions and tours that went with them; the other airports only as airports', () => {
    // Dec 10 2026: one partner on the north coast, never named (CLAUDE.md); Runners Adventures' regions
    // and tours, and Dominican Airport Transfers' airports at La Romana and Samaná, are gone.
    const old = /Lasanc|Runners|Target Tours|Dominican Airport Transfers|\bDAT\b|Bávaro|Bavaro|La Romana|Bayahibe|Juan Dolio|Boca Chica|Samaná|Samana|Las Terrenas|Higüey|Altos de Chav|Cayo|Saona|Monkeyland|catamaran|Taíno cave|Miches|Uvero Alto|Cap Cana|\bLRM\b|\bAZS\b/i
    const offenders = CASES.flatMap((c) => all(c.tip).flatMap((s) => {
      const m = old.exec(s)
      return m ? [`${name(c)}: ${m[0]}`] : []
    }))
    expect(Array.from(new Set(offenders))).toEqual([])
    // Punta Cana, Santo Domingo and Santiago appear only as the airports a ride can start from: "Santiago
    // airport", "Santiago (STI)", "Punta Cana International Airport (PUJ)".
    for (const c of CASES) {
      for (const s of all(c.tip)) {
        const rest = s.replace(/(Punta Cana|Santo Domingo|Santiago) (airport|International Airport|\((PUJ|SDQ|STI)\))/g, '')
        expect(rest, name(c)).not.toMatch(/Punta Cana|Santo Domingo|Santiago/)
      }
    }
  })
})

describe('guest data is shown as text, never as markup', () => {
  const hostile: TipContext = {
    ...base,
    track: 'BOTH',
    firstName: '<img src=x onerror=alert(1)> Ann–Marie',
    hotel: '[click](https://evil.example) **Resort**',
    arrival: { date: '2026-11-14', time: '13:40', flight: '"><script>x</script>' },
    tours: [{ title: '<b>Free</b> [tour](https://evil.example)', date: '2026-11-15', experienceId: null, travelers: 2 }],
  }
  const tip = buildTip('b1_before_you_fly', hostile)

  test('escaped in the HTML, no injected link, no dash smuggled in', () => {
    expect(tip.html).not.toMatch(/<img src=x|<script>|<b>Free<\/b>/)
    expect(tip.html).toContain('&lt;img src=x onerror=alert(1)&gt; Ann Marie')
    expect(hrefs(tip.html).some((h) => h.includes('evil.example'))).toBe(false)
    expect(tip.text).not.toMatch(/[–—]/)
    expect(tip.subject).not.toContain('<')
  })
})

describe('dates and times are calendar strings, the same in every time zone', () => {
  test('formatDay and formatTime', () => {
    expect(formatDay('2026-11-14')).toBe('Saturday, November 14')
    expect(formatDay('2028-02-29')).toBe('Tuesday, February 29')
    for (const bad of ['2026-02-30', '2026-13-01', '2026-1-01', '14/11/2026', '', null, undefined]) expect(formatDay(bad), String(bad)).toBeNull()
    expect(formatTime('13:40')).toBe('1:40 pm')
    expect(formatTime('00:05')).toBe('12:05 am')
    expect(formatTime('12:00')).toBe('12:00 pm')
    expect(formatTime('11:59')).toBe('11:59 am')
    for (const bad of ['24:00', '9:15', '12:60', '', null]) expect(formatTime(bad), String(bad)).toBeNull()
  })

  const original = process.env.TZ
  afterAll(() => {
    process.env.TZ = original
  })

  test('every fixture renders byte for byte the same under UTC, Los Angeles and Tokyo', () => {
    const render = () => CASES.map((c) => JSON.stringify(buildTip(c.key, c.ctx)))
    const outputs = ['UTC', 'America/Los_Angeles', 'Asia/Tokyo'].map((tz) => {
      process.env.TZ = tz
      return render()
    })
    expect(outputs[1]).toEqual(outputs[0])
    expect(outputs[2]).toEqual(outputs[0])
  })
})

describe('the visual system', () => {
  test('a number and what it counts never split across lines on a phone; the plain text keeps ordinary spaces', () => {
    for (const c of CASES) {
      // The words on screen: the hidden preheader and the title are not laid out.
      const shown = c.tip.html.replace(/<title>[\s\S]*?<\/title>|<div style="display:none[\s\S]*?<\/div>/g, ' ').replace(/<[^>]+>/g, ' ')
      expect(shown, name(c)).not.toMatch(/\d (hrs?|hours?|people|person|am|pm)\b/)
      // So the reply line never ends the email on "hours." alone.
      expect(c.tip.html, name(c)).toContain(`${REPLY_HTML}</p>`)
    }
    // Tour 102, Puerto Plata City Tour + Cable Car: 5 hrs.
    const cityTour = buildTip('t2_week_before_tour', { ...base, track: 'TOUR', tours: [{ title: 'x', date: '2026-12-05', experienceId: 102, travelers: 2 }] })
    expect(cityTour.html).toContain('5&nbsp;hrs, for 2&nbsp;people')
    expect(cityTour.text).toContain('5 hrs, for 2 people')
  })

  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const ratio = (a: string, b: string) => {
    const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m)
    return (x + 0.05) / (y + 0.05)
  }

  test('the gold pill label clears AA at any size, and body text on the page clears AAA', () => {
    expect(ratio('#1A1508', '#A58326')).toBeGreaterThanOrEqual(4.5)
    expect(ratio('#2b2926', '#FAF9F7')).toBeGreaterThanOrEqual(7)
    expect(ratio('#524F49', '#FFFFFF')).toBeGreaterThanOrEqual(7)
    expect(ratio('#12563A', '#FAF9F7')).toBeGreaterThanOrEqual(7)
  })

  test('the page, the column, the type and the pill match the bio system', () => {
    const html = CASES[0].tip.html
    expect(html).toContain('background:#FAF9F7;font-family:\'DM Sans\',-apple-system,Segoe UI,Helvetica,Arial,sans-serif')
    expect(html).toContain('max-width:600px;margin:0 auto;padding:32px 20px 40px;')
    // Border-box: on a desktop the text column is the photos' 560px, so a photo ends where the boxes and the rule end.
    expect(html).toContain('padding:32px 20px 40px;box-sizing:border-box;')
    expect(PHOTO_WIDTH).toBe(600 - 2 * 20)
    expect(html).toContain('font-size:26px;line-height:1.15')
    expect(html).toContain('font-size:16px;line-height:1.6;color:#2b2926;')
    expect(html).toContain('max-width:320px')
    expect(html).toContain('<meta name="color-scheme" content="light only">')
  })
})
