/**
 * Trip tips v2: the words and the markup of the ten tips (lib/trip-tips/run.ts
 * sends them, lib/trip-tips/plan.ts decides which one and when).
 *
 * buildTip(key, ctx) returns { subject, preheader, html, text }. It is pure:
 * no clock, no I/O, no environment, so the same booking renders the same
 * email in any time zone. Dates and times arrive as Dominican Republic wall
 * clock strings ('YYYY-MM-DD', 'HH:MM') and are only reformatted, never parsed
 * into an instant.
 *
 * Rewritten for the Dominican Republic on Dec 5 2026: the tips had been MAPL
 * Tours Jamaica's (one airport, its arrival form, its money, its tours and
 * photos). Rewritten again on Dec 10 2026 for our one partner since then,
 * Lasanc Transfers Tours on the north coast: private tours from Puerto Plata
 * and rides from four airports (the tips had described Runners Adventures'
 * shared tours in five regions and Dominican Airport Transfers' rides from six
 * airports). The partner is never named in a tip (COPY below). The job that
 * sends them stays off (TRIP_TIPS_ENABLED unset) until the owner has read these.
 *
 * VISUAL SYSTEM. Ported from the bio's code email and welcome tips as plain
 * HTML strings: #FAF9F7 page, a 600px column with 32px 20px 40px padding, the
 * DM Sans stack, a 26/18/16/14px type scale on an 8px spacing grid,
 * 16px-radius table boxes with solid hex borders (Outlook drops rgba),
 * bulletproof table pills, and photos with width, height and alt. Every tip
 * carries at least one photo (owner, Sept 27 2026), an email-safe JPEG cut
 * from our partner's own tour photos (PHOTOS below), always AFTER the first
 * red button so no photo moves the button down a phone's first screen. The
 * red pill's label is white on the logo's red #CE1126 (5.63:1, the site's call
 * to action; MAPL Tours Jamaica's gold until Dec 12 2026).
 * Every email has exactly ONE red pill; anything else is a plain underlined
 * text link.
 *
 * FACTS. Every number is computed here from the site's own functions
 * (getTransferPrice / cheapestFare in lib/airport-transfers.ts, tourPrice /
 * priceUnitLabel / zonesSold in lib/experiences.ts, the popup's code in
 * lib/coupon-popup.ts), never typed by hand. Every ride fare is quoted WITH
 * its airport: a hotel has a rate-card row per airport it is sold from
 * (lib/airport-transfers.ts; on today's card every hotel is sold from all
 * four), so a booked ride is read through its own zone ("POP:sosua",
 * booking_items.zone) and a hotel name alone picks a row only when the hotel
 * has one. Every sentence of fact carries its source in the comment beside
 * it: a page or email of this site the guest can already read, or an
 * official Dominican source checked on 2026-12-05. Deliberately NOT stated,
 * because no page of ours or no official source says them, or because our
 * partner has yet to answer them (docs/partners/lasanc-catalogue-copy.json,
 * `questions`): anything from a tour's detail fields (about, ages, fitness,
 * included, notIncluded, bring, additionalInfo; the cruise pickup is said in
 * the help page's and llms.txt's words, see CRUISE_LINE), drive times from
 * any airport, tolls, driver wait limits, luggage, child seats, tour start
 * times, entry rules beyond the e-Ticket, the time zone, tipping amounts, SIM
 * cards, exchange rates, whether US dollars are taken anywhere, ATMs and
 * exchange desks (no official page we found says anything about them),
 * whether the e-Ticket costs anything (the official page does not say),
 * where each airport's drivers stand (our partner has not told us yet), what
 * the monkeys are or where their park is, and any rating, review or "most
 * booked" claim. Every ride fare leads with the round trip (owner, Sept 27
 * 2026: "it should market the round trip"), and one way comes second. The
 * emails write it "round trip", as the site does beside a price, always as a
 * noun or after the price, never "round-trip". Round trips are "about 10%
 * less" (the real saving runs 9.7% to 11.5% across every row and every party
 * of 1 to 7, which a test holds), group prices always name their party
 * limit, and the welcome code appears only in the four PROSPECT tips.
 *
 * TOURS ARE PRIVATE. Every tour is the guest's own group and guide in a
 * private air-conditioned vehicle that picks them up and brings them back
 * (lib/help-faqs.ts, "Is transportation included?"; the tour confirmation,
 * emails/BookingConfirmed.tsx), and every one picks up in the one region
 * (lib/tour-zones): at hotels anywhere from Maimón to Cabarete, at Puerto
 * Plata airport, or just outside the Amber Cove or Taino Bay cruise terminal,
 * where a cruise day is planned around the ship's all-aboard time
 * (CRUISE_LINE). The airport rides are private too. Nothing here says a tour
 * is shared, and nothing promises a call from a guide: the tour confirmation
 * says we confirm the pickup time before the day.
 *
 * COPY. Warm, short, first person plural, US English. No em or en dashes and
 * no exclamation marks anywhere (a range reads "$X to $Y"), "MAPL Tours
 * Dominican Republic" in full, drivers "pick you up" and wait at the arrivals
 * exit, never "collect". The partner who drives the rides and runs the tours
 * is never named (CLAUDE.md, as MAPL Tours Jamaica never names its own). The
 * RIDE track never mentions a tour (the owner's separate tour upsell does
 * that); the booked tracks never carry the code.
 * Every booked tip greets the guest by name before the facts; where the
 * eyebrow already says "booked", the lede does not say it again (t1's lede
 * echoes the tour they booked). Every reply line promises "one of us will
 * write back within 24 hours" (REPLY_PROMISE), and every email ends on that
 * reply line: no sign-off after it (the owner removed "Walk good." on Sept 27
 * 2026). A ride fare for 1 to 4 people reads "for up to 4 people"; a fare for
 * 5 to 7 names the party and says they ride together in one vehicle; 8 or
 * more are sent to a quote.
 */
import type { TipKey, Track } from './plan'
import { FACEBOOK_GROUP } from '../facebook-group'
import {
  DESTINATIONS,
  MAX_TRANSFER_PASSENGERS,
  cheapestFare,
  getTransferPrice,
  type TransferDestination,
  type TransferTripType,
} from '../airport-transfers'
import { AIRPORTS, AIRPORT_CODES, airportLabel, rideAirport, type AirportCode } from '../airports'
import { experiences, getSlug, priceUnitLabel, tourPrice, zonesSold, type Experience } from '../experiences'
import type { TourZone } from '../tour-zones'
import { isTourPaused } from '../tour-pause'
import { POPUP_CODE, POPUP_PERCENT } from '../coupon-popup'
import { ADMIN_CHARGE_PERCENT } from '../refund-pricing'
import { SITE_ORIGIN } from '../region'
import { PICKUP_PLACES } from '../../components/checkout/one-page/pickup-places'
import { TRIP_TIPS_POSTAL_ADDRESS } from './postal'

export type { TipKey, Track }
export { TRIP_TIPS_POSTAL_ADDRESS }

/* ── Public types ───────────────────────────────────────────────────────── */

/** One transfer leg in Dominican Republic wall clock. For the departure leg `time` is the HOTEL PICKUP time (bookings store the pickup, not the flight). */
export interface TipLeg {
  date: string
  time: string
  flight: string | null
}

export interface TipTourLine {
  title: string
  /** The tour day, a Dominican Republic calendar day 'YYYY-MM-DD'. */
  date: string
  experienceId: number | null
  travelers: number | null
}

export interface TipContext {
  firstName?: string | null
  track: Track
  /**
   * The rate-card name (lib/airport-transfers.ts DESTINATIONS[].name), or a place a guest typed. For a
   * TOUR guest it is the tour's pickup (plan.ts tripFacts), which may be a cruise terminal (cruiseTerminal).
   */
  hotel?: string | null
  /** The ride's zone, an airport and an area ("POP:sosua", booking_items.zone): it names the ride's airport. */
  zone?: string | null
  /** The ride's airport code (booking_items.airport), when the caller has it; else the zone's prefix is read. */
  airport?: string | null
  arrival?: TipLeg | null
  departure?: TipLeg | null
  tours?: TipTourLine[]
  passengers?: number | null
  /** The signed one-click stop link for this address. Required. */
  unsubscribeUrl: string
}

export interface BuiltTip {
  subject: string
  preheader: string
  html: string
  text: string
}

/** Which track each tip belongs to. Mirrors TRACK_KEYS in plan.ts (a test holds them together). */
export const TIP_TRACK = {
  p1_ride_costs: 'PROSPECT',
  p2_tours: 'PROSPECT',
  p3_before_you_land: 'PROSPECT',
  p4_booking_rules: 'PROSPECT',
  r1_before_you_fly: 'RIDE',
  r2_week_before: 'RIDE',
  t1_airport_ride: 'TOUR',
  t2_week_before_tour: 'TOUR',
  b1_before_you_fly: 'BOTH',
  b2_week_before: 'BOTH',
} as const satisfies Record<TipKey, Track>

/* ── Links ──────────────────────────────────────────────────────────────── */

export const SITE = SITE_ORIGIN

/** Every site link: mapltoursdr.com, attributed to this series; `content` names the tip and the slot. */
export const siteLink = (path: string, content: string) =>
  `${SITE}${path}${path.includes('?') ? '&' : '?'}utm_source=trip_tips&utm_medium=email&utm_campaign=trip_tips&utm_content=${content}`

/**
 * The Dominican Republic's electronic entry and exit form (the "e-Ticket").
 * Official: the Ministry of Tourism's e-Ticket page,
 * https://viajerodigital.mitur.gob.do/english/ (read 2026-12-05), whose "Go
 * to E-Ticket" button and its first FAQ answer both give this address. That
 * page says: "Electronic ticket for entry and exit to the Dominican
 * Republic"; all passengers entering or leaving the country, Dominican or
 * foreign, fill it in; it "can be filled out since one week before arrival"
 * until just before immigration, and before reaching the airline's check-in
 * counter, "as the airline will ask for it"; customs requires its QR code
 * from arriving passengers; entry and exit each need their own form. It does
 * not say whether the form is free, so the tips do not either. The
 * immigration directorate's own pages (migracion.gob.do) refuse automated
 * readers, so they were not quoted. Never a third-party "e-Ticket" site.
 */
export const ENTRY_FORM_URL = 'https://eticket.migracion.gob.do/'

/* ── Photos ─────────────────────────────────────────────────────────────── */

/**
 * Where every tip photo is served from: public/media/partners/lasanc/email-tips/
 * in this repo, deployed with the site. The one place to change the host.
 * scripts/trip-tips-preview.mts swaps it for the local folder so previews show
 * the files before they are deployed. They are our partner's photos, each
 * listed in lib/partner-media.json with licence "pending", so the deploy guard
 * (scripts/check-partner-media.mjs) refuses to publish them, and the tips
 * cannot go, until Lasanc Transfers Tours grants permission in writing.
 */
export const TIPS_MEDIA_BASE = `${SITE}/media/partners/lasanc/email-tips/`

/** A photo file: its natural size (never wider than 1200) and what it shows. */
export interface TipPhoto {
  file: string
  width: number
  height: number
  /** What is in the frame, and nothing the frame does not show. No place is named unless a tour that shows it names it. */
  alt: string
}

/**
 * The tip photos: email-safe JPEGs (Outlook desktop cannot show WebP), 2:1,
 * progressive, each 100 KB or less, cut on Dec 10 2026 from our partner's own
 * tour photos in public/media/partners/lasanc/<its page>/ (the source of each
 * is in lib/partner-media.json). Never enlarged: each is the widest cut, at
 * most 1200, that keeps its quality at 66 or better under 100 KB (the rule
 * the earlier set followed), so the busy frames of leaves, rock and crowds run
 * 824 to 1184 wide; the coast is as wide as its cut (800), kept narrow to
 * leave out the cruise ship and the cable car's lines. The ride photo, in four
 * tips, is held to 90 KB and is 1200 wide, more than twice the 560px column.
 *
 * A ride tip shows the sea, never a vehicle, and its alt names no place. Our
 * partner has no beach photo, so the ride photos are the bay and the coast
 * seen from the mountain above the city, each framed to leave out the cruise
 * ship at its pier. A booked tour's tip shows that tour's own photo
 * (TOUR_PHOTOS). Several show guests' faces: whether the people in Lasanc's
 * photos agreed to marketing use is asked of Lasanc with the permission
 * (docs/partners/lasanc-catalogue-copy.json, questions). No alt names the
 * monkeys' kind (Lasanc's words and photos disagree, which it is asked) or
 * names a waterfall the frame does not show is that one.
 */
export const PHOTOS = {
  // The ride photos, no place named. cable-car/04.webp (tour 109's folder), the view from the top of the mountain.
  bayFromTheMountain: { file: 'bay-from-the-mountain.jpg', width: 1200, height: 600, alt: 'A deep blue bay under white clouds, a city spread along the shore far below, red and green leaves in the foreground' },
  // city-tour-cable-car/10.webp (tour 102's folder), taken from the cable car on the way up: sea and coast, nobody in it.
  coastBelowTheMountain: { file: 'coast-below-the-mountain.jpg', width: 800, height: 400, alt: 'Calm blue sea under white clouds, a green coastline dotted with houses far below' },
  // Tour photos, each from that tour's own folder (the file is named in lib/partner-media.json).
  lunchOnATerrace: { file: 'lunch-on-a-terrace.jpg', width: 1008, height: 504, alt: 'A group smiling around a lunch table on a wooden terrace, plates of rice and salad, a city far below beyond the rail' },
  // The tour is named for Puerto Plata, and the frame shows the city and its bay below the cable car.
  cableCarOverTheCity: { file: 'cable-car-over-the-city.jpg', width: 1200, height: 600, alt: 'Cable car lines running down over green forest to Puerto Plata on its bay, a cruise ship at the pier' },
  atvRiverCrossing: { file: 'atv-river-crossing.jpg', width: 1104, height: 552, alt: 'A rider in a blue helmet and goggles crossing a shallow river on an ATV, water spraying around the wheels' },
  canyonPoolAndLadders: { file: 'canyon-pool-and-ladders.jpg', width: 960, height: 480, alt: 'A turquoise pool in a green canyon, a waterfall at its far end and wooden stairs and ladders climbing the rock' },
  buggyThroughWater: { file: 'buggy-through-water.jpg', width: 1152, height: 576, alt: 'Two people in a green buggy splashing through muddy brown water, one in a straw hat' },
  umbrellaStreet: { file: 'umbrella-street.jpg', width: 928, height: 464, alt: 'A street hung with rows of colorful open umbrellas, pink bougainvillea over bright yellow and red walls' },
  zipLineOverAValley: { file: 'zip-line-over-a-valley.jpg', width: 824, height: 412, alt: 'A rider on a zip line above a grassy slope, the cables stretching away over thick green trees' },
  monkeyEating: { file: 'monkey-eating.jpg', width: 1200, height: 600, alt: 'A small monkey with a white face and golden arms sitting on a wooden bench, holding food to its mouth' },
  // The tour is named for Mount Isabel de Torres, and the statue stands on its top.
  christStatue: { file: 'christ-statue.jpg', width: 1200, height: 600, alt: 'The statue of Christ with open arms on Mount Isabel de Torres, dark against white clouds and a blue sky' },
  twoOnAnAtv: { file: 'two-on-an-atv.jpg', width: 944, height: 472, alt: 'Two riders in helmets and face masks sharing an ATV on a muddy trail, more riders behind them' },
  zipLineInTheTrees: { file: 'zip-line-in-the-trees.jpg', width: 1200, height: 600, alt: 'A man in a blue helmet and harness on a zip line through the trees, pointing at the camera' },
  waterfallInAGrotto: { file: 'waterfall-in-a-grotto.jpg', width: 1200, height: 600, alt: 'A waterfall pouring into a dark green pool inside a rock grotto, sunlight on the stone' },
  laddersBesideTheFalls: { file: 'ladders-beside-the-falls.jpg', width: 1184, height: 592, alt: 'Wooden ladders climbing a rock wall beside two waterfalls, a turquoise pool at their foot' },
} as const satisfies Record<string, TipPhoto>
export type PhotoName = keyof typeof PHOTOS

/** The ride photos: the bay in p1, r1 and t1, the coast in p3 and r2 (the same guest gets r1 and r2, so two shots). */
export const RIDE_PHOTO: PhotoName = 'bayFromTheMountain'
export const RIDE_PHOTO_2: PhotoName = 'coastBelowTheMountain'

/**
 * The photo a booked tour shows, by catalogue id: a photo from that tour's
 * own page (lib/partner-media.json names the source of each). Every
 * catalogue id is listed, so a new tour fails the test until someone picks
 * its photo; null would mean none of its own, and the general photo shows.
 */
export const TOUR_PHOTOS: Record<number, PhotoName | null> = {
  101: 'lunchOnATerrace',
  102: 'cableCarOverTheCity',
  103: 'atvRiverCrossing',
  104: 'canyonPoolAndLadders',
  105: 'buggyThroughWater',
  106: 'umbrellaStreet',
  107: 'zipLineOverAValley',
  108: 'monkeyEating',
  109: 'christStatue',
  110: 'twoOnAnAtv',
  111: 'zipLineInTheTrees',
  112: 'waterfallInAGrotto',
  113: 'laddersBesideTheFalls',
}

/** The general photo, for a tour with no photo of its own (or one the catalogue no longer has): the bay the ride tips show. */
export const TOUR_FALLBACK: PhotoName = RIDE_PHOTO

/** A tour's own photo, or null when it has none (TOUR_PHOTOS null, or an id the catalogue no longer has). */
export const tourPhoto = (experienceId: number | null | undefined): TipPhoto | null => {
  const name = typeof experienceId === 'number' ? TOUR_PHOTOS[experienceId] : null
  return name ? PHOTOS[name] : null
}

/** The photo for a booking's tours, soonest first: the first tour with a photo of its own, else the general one. */
export const toursPhoto = (tours: Array<{ experienceId: number | null }>): TipPhoto =>
  tours.map((t) => tourPhoto(t.experienceId)).find((p): p is TipPhoto => p !== null) ?? PHOTOS[TOUR_FALLBACK]


/* ── Small pure helpers ─────────────────────────────────────────────────── */

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
/** A URL inside an href: the &s and quotes escaped, as HTML wants. */
const attr = (u: string) => u.replace(/&/g, '&amp;').replace(/"/g, '&quot;')

/** Straight apostrophes to typographic ones, for display only. */
const typo = (s: string) => s.replace(/'/g, '’')

/**
 * Guest-supplied text (a first name, a hotel, a flight number) as it may be
 * shown: control characters and dashes gone, whitespace collapsed, clipped.
 * Dashes become spaces so a name like "Mary-Ann" never trips the no-dash
 * rule on an en dash typed on a phone, and hyphens stay.
 */
const clean = (s: unknown, max: number): string | null => {
  if (typeof s !== 'string') return null
  const t = s.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/[–—]/g, ' ').replace(/\s+/g, ' ').trim()
  if (!t) return null
  return t.length > max ? t.slice(0, max).trim() : t
}

export const usd = (n: number) => `$${Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`

/** "$65 to $237", or "$75" when both ends match. Never a dash. */
export const usdRange = (min: number, max: number) => (min === max ? usd(min) : `${usd(min)} to ${usd(max)}`)

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/**
 * 'YYYY-MM-DD' to "Saturday, November 14". Calendar arithmetic only
 * (Date.UTC on the three numbers), so the machine's time zone can never
 * move the day. Null for anything that is not a real calendar date.
 */
export function formatDay(ymd: string | null | undefined): string | null {
  if (typeof ymd !== 'string') return null
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd)
  if (!m) return null
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const t = new Date(Date.UTC(y, mo - 1, d))
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) return null
  return `${WEEKDAYS[t.getUTCDay()]}, ${MONTHS[mo - 1]} ${d}`
}

/** 'HH:MM' (24h) to "1:40 pm". Null for anything else. */
export function formatTime(hhmm: string | null | undefined): string | null {
  if (typeof hhmm !== 'string') return null
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm)
  if (!m) return null
  const h = Number(m[1])
  const min = Number(m[2])
  if (h > 23 || min > 59) return null
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${h12}:${m[2]} ${h < 12 ? 'am' : 'pm'}`
}

/** A leg's "Saturday, November 14, 1:40 pm Dominican Republic time" (the confirmation emails label every time "Dominican Republic time"). */
const legWhen = (leg: TipLeg | null | undefined): string | null => {
  const day = formatDay(leg?.date)
  if (!day) return null
  const time = formatTime(leg?.time)
  return time ? `${day}, ${time} Dominican Republic time` : day
}

const flightOf = (leg: TipLeg | null | undefined) => {
  const f = clean(leg?.flight, 12)
  return f ? f.toUpperCase() : null
}

/* ── Airports and rate-card rows ────────────────────────────────────────── */

/** "Puerto Plata airport (POP)": an airport in running text (lib/airports `short` and its code). */
const airportWords = (code: AirportCode | null): string => (code ? `${AIRPORTS[code].short} (${code})` : 'the airport')

/** Every rate-card row with exactly this name, case and space insensitive: one per airport the hotel is sold from, in the card's order (its nearest airport first). */
export function destinationsByName(name: string | null | undefined): TransferDestination[] {
  const want = clean(name, 120)?.toLowerCase()
  if (!want) return []
  return DESTINATIONS.filter((d) => d.name.toLowerCase() === want)
}

/**
 * The one rate-card row a booking names (what booking_items.hotel and .zone
 * store): the row of that name in the booking's own zone, or, with no zone,
 * the row of that name when the hotel has only one. Every hotel on today's
 * card is sold from four airports and has four rows, so a name alone never
 * picks the first of them. Null when the name is not on the card (a place a
 * guest typed) or is ambiguous.
 */
export function destinationByName(name: string | null | undefined, zone?: string | null): TransferDestination | null {
  const rows = destinationsByName(name)
  if (typeof zone === 'string' && zone) return rows.find((d) => d.zone === zone) ?? null
  return rows.length === 1 ? rows[0] : null
}

const notPort = (d: TransferDestination) => !/-cruise-port$/.test(d.id)

/**
 * The rows of the place a tour guest stays, for pricing their airport ride:
 * never a cruise port (a tour picked up at the port says nothing about where
 * the guest sleeps; the two cruise terminals a tour picks up at are not on the
 * ride card at all, see cruiseTerminal). One row when the zone names it.
 */
export function stayDestinations(name: string | null | undefined, zone?: string | null): TransferDestination[] {
  const rows = destinationsByName(name).filter(notPort)
  const inZone = typeof zone === 'string' && zone ? rows.filter((d) => d.zone === zone) : []
  return inZone.length ? inZone : rows
}

/** The one rate-card row a tour guest stays at, or null (no row, a cruise port, or a hotel sold from several airports). */
export function stayDestination(name: string | null | undefined, zone?: string | null): TransferDestination | null {
  const rows = stayDestinations(name, zone)
  return rows.length === 1 ? rows[0] : null
}

/** The airport of the guest's own ride: the ride's airport column, else its zone's prefix, else the one row its hotel has. */
function rideAirportOf(ctx: TipContext): AirportCode | null {
  const own = rideAirport(ctx.airport, ctx.zone)
  if (own) return own
  return destinationByName(ctx.hotel, ctx.zone)?.airport ?? null
}

/** The cheapest and dearest fare on rows, for "$X to $Y" lines. */
function rangeOf(rows: TransferDestination[], trip: TransferTripType, pax = 1): { min: number; max: number } {
  const fares = rows.map((d) => getTransferPrice(d.id, trip, pax)).filter((n): n is number => n !== null)
  return fares.length ? { min: Math.min(...fares), max: Math.max(...fares) } : { min: 0, max: 0 }
}

/** The fare range from one airport, to every hotel it is sold to (1 to 4 people). */
export const airportFares = (code: AirportCode, trip: TransferTripType) => rangeOf(DESTINATIONS.filter((d) => d.airport === code), trip)

/**
 * True when each airport charges one round trip to every hotel it is sold to:
 * the card today, built from our partner's own airport runs, each one fare per
 * vehicle to any hotel in the area (docs/partners/lasanc-site.json,
 * transfers). The words around the airport table follow it ("the same to
 * every hotel we serve" only while it is true, "by where you stay" once a
 * fare depends on the hotel), so a new card can never leave them untrue.
 */
export const fareIsPerAirport = (): boolean =>
  AIRPORT_CODES.every((code) => {
    const r = airportFares(code, 'round_trip')
    return r.min === r.max
  })

/** The fare range across every rate-card row, round trip or one way. */
export const allFares = (trip: TransferTripType) => rangeOf(DESTINATIONS, trip)

/** The fare for this row and party, when the site prices it online (1 to 7); an unknown party is priced as 2, which pays the 1 to 4 fare. */
export function fareFor(dest: TransferDestination | null, passengers: number | null | undefined): { pax: number; oneWay: number; roundTrip: number } | null {
  if (!dest) return null
  const pax = typeof passengers === 'number' && Number.isFinite(passengers) ? Math.round(passengers) : 2
  if (pax < 1 || pax > MAX_TRANSFER_PASSENGERS) return null
  const oneWay = getTransferPrice(dest.id, 'one_way', pax)
  const roundTrip = getTransferPrice(dest.id, 'round_trip', pax)
  return oneWay !== null && roundTrip !== null ? { pax, oneWay, roundTrip } : null
}

const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`

/** A catalogue duration inside a sentence: "Full day" reads "full day"; "5 hrs" is left alone. */
const durIn = (d: string) => d.replace(/^([A-Z])(?=[a-z])/, (c) => c.toLowerCase())

/* ── Tours ──────────────────────────────────────────────────────────────── */

const byId = (id: number | null | undefined): Experience | null => (typeof id === 'number' ? experiences.find((e) => e.id === id) ?? null : null)

/** What the tour tips show for one booked tour: the catalogue's title and duration when the id is known, the booking's title otherwise. */
export interface TourShown {
  title: string
  day: string | null
  date: string
  duration: string | null
  travelers: number | null
  /** The catalogue id when the catalogue still has it (picks the photo), otherwise null. */
  experienceId: number | null
}

export function toursShown(ctx: TipContext): TourShown[] {
  const list = Array.isArray(ctx.tours) ? ctx.tours : []
  return list
    .map((t) => {
      const e = byId(t.experienceId)
      const title = e ? e.title : clean(t.title, 80)
      if (!title) return null
      const trav = typeof t.travelers === 'number' && t.travelers >= 1 ? Math.round(t.travelers) : null
      return { title: typo(title), day: formatDay(t.date), date: t.date, duration: e ? e.duration : null, travelers: trav, experienceId: e ? e.id : null }
    })
    .filter((x): x is TourShown => x !== null)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
}

/**
 * The three tours p2 shows, by catalogue id: three different days out, each
 * one a guest on their own can book at the per-person price shown (none needs
 * a party of two): the Damajagua waterfalls (104), the ATV trail ride (103)
 * and the monkey park (108). Waterfalls, ATVs and monkeys, as the subject
 * says. (The cable car tour, 109, was the second until Dec 12 2026, when the
 * cable car's closure paused it; a paused tour here fails the build.) Every tour picks up in the one region, so
 * the lede names it once. Throws if one disappears, so a renamed tour stops
 * the build instead of mailing a dead reference.
 */
export const P2_TOUR_IDS = [104, 103, 108] as const
export function p2Tours(): Experience[] {
  return P2_TOUR_IDS.map((id) => {
    const e = byId(id)
    if (!e) throw new Error(`trip-tips: tour ${id} is no longer in lib/experiences.ts`)
    if (isTourPaused(id)) throw new Error(`trip-tips: tour ${id} is paused (lib/tour-pause), so p2 cannot offer it`)
    if (!zonesSold(e.pricing).length) throw new Error(`trip-tips: tour ${id} is not sold from any region`)
    return e
  })
}

/** The region a tour picks up in: its first (for every tour today, its only) zone. */
const tourZone = (e: Experience): TourZone | null => zonesSold(e.pricing)[0] ?? null

/**
 * The cruise terminal a tour guest is picked up at ("Amber Cove", "Taino
 * Bay"), when their pickup (a TOUR guest's ctx.hotel, plan.ts tripFacts) is
 * one of the checkout's own cruise places (components/checkout/one-page/
 * pickup-places, kind 'cruise', the names bookings.pickup stores); null for
 * any other pickup.
 */
export function cruiseTerminal(pickup: string | null | undefined): string | null {
  const want = clean(pickup, 120)?.toLowerCase()
  if (!want) return null
  const place = PICKUP_PLACES.find((p) => p.kind === 'cruise' && p.name.toLowerCase() === want)
  return place ? place.name.replace(/\s+cruise port$/i, '') : null
}

/** The unit after a price, read as a phrase: "for up to 4 people", "for 1 person", "per person". */
const unitWords = (e: Experience) => `${e.pricing.mode === 'group' && !e.pricing.perPersonAddon ? 'for ' : ''}${priceUnitLabel(e.pricing)}`
/**
 * "$90" and its unit. A tour sold from one region has one price, so no
 * "from" (lib/blog-prices blogFrom says the same); a tour sold from several
 * regions would be a "from" price, the cheapest region's.
 */
const tourPriceShown = (e: Experience) => `${zonesSold(e.pricing).length > 1 ? 'from ' : ''}${usd(tourPrice(e.pricing, 1, tourZone(e)))}`

/* ── Inline text: plain strings, bold runs and links, never markup parsed from data ── */

/** A run of text, a bold run, a link, or a line break (a space in the plain text). */
type Seg = string | { b: string } | { a: string; href: string } | { br: true }
type Inline = string | Seg[]
const b = (s: string): Seg => ({ b: s })
const a = (label: string, href: string): Seg => ({ a: label, href })
const br: Seg = { br: true }
/** A helper given as one Inline or as several lines. An array of plain strings is several lines; an array of segments is one line. */
const helperLines = (h: Inline | Inline[] | undefined): Inline[] =>
  h === undefined ? [] : typeof h === 'string' ? [h] : h.length > 0 && h.every((x) => typeof x === 'string' || Array.isArray(x)) ? (h as Inline[]) : [h as Inline]
/** True when an Inline ends with a link: its 44px target already adds 12px below, so the block's own bottom gap shrinks by that much. */
const endsWithLink = (x: Inline) => typeof x !== 'string' && x.length > 0 && typeof x[x.length - 1] === 'object' && 'a' in (x[x.length - 1] as object)
const segs = (x: Inline): Seg[] => (typeof x === 'string' ? [x] : x)

/**
 * Every text link: underlined #002D62, the logo's navy (12.86:1 on the page), and a 44px tall
 * target (16px line + 12px above and below) that never wraps mid-label. The
 * `tl` class carries the hover and focus states from HEAD_STYLE.
 */
const TEXT_LINK = 'display:inline-block;padding:12px 0;color:#002D62;font-weight:700;text-decoration:underline;white-space:nowrap;'
const textLink = (href: string, label: string, style = TEXT_LINK) => `<a class="tl" href="${attr(href)}" style="${style}">${esc(label)}</a>`

/**
 * Units a phone must never split across lines: "1:40 pm", a flight number
 * such as "DL 1234", a number and what it counts ("5 hrs", "3 people",
 * "24 hours", so the reply line never ends on "hours." alone). HTML only;
 * the plain text keeps ordinary spaces.
 */
const keepTogether = (html: string) =>
  html
    .replace(/(\d) (am|pm)\b/g, '$1&nbsp;$2')
    .replace(/\b([A-Z0-9]{2}) (\d{1,4})\b/g, '$1&nbsp;$2')
    .replace(/(\d) (hrs?|hours?|people|person)\b/g, '$1&nbsp;$2')

const inlineHtml = (x: Inline) =>
  segs(x)
    .map((s) =>
      typeof s === 'string'
        ? keepTogether(esc(s))
        : 'br' in s
          ? '<br>'
          : 'b' in s
            ? `<b style="color:#171614;">${keepTogether(esc(s.b))}</b>`
            : textLink(s.href, s.a),
    )
    .join('')
const inlineText = (x: Inline) => segs(x).map((s) => (typeof s === 'string' ? s : 'br' in s ? ' ' : 'b' in s ? s.b : `${s.a} (${s.href})`)).join('')

/** A non-breaking space before the last word, so a 320px phone never leaves one word alone on a line. HTML only. */
const bindLast = (html: string) => html.replace(/ (\S+)$/, '&nbsp;$1')

/* ── Blocks: one list renders both the HTML and the plain text ──────────── */

type Block =
  | { t: 'eyebrow'; text: string }
  | { t: 'h1'; text: string }
  | { t: 'h2'; text: string }
  | { t: 'p'; text: Inline }
  | { t: 'small'; text: Inline }
  /**
   * A photo, never a link (owner, Oct 11 2026): the button above it is the one
   * large target, so a tap on the picture is not a second way to the same page.
   */
  | { t: 'photo'; photo: TipPhoto }
  /** helper: one line, or several short lines (one idea each) under the pill. */
  | { t: 'button'; href: string; label: string; helper?: Inline | Inline[] }
  /** A question and a standalone 44px text link under it, for the one quiet secondary action. */
  | { t: 'link'; lead: string; label: string; href: string }
  | { t: 'rows'; rows: Array<[string, Inline]> }
  | { t: 'table'; head: [string, string]; rows: Array<{ main: string; sub?: string; value: string; valueSub?: string; href?: string }> }
  | { t: 'facts'; items: Array<{ lead: string; text: Inline }> }
  | { t: 'checklist'; items: Array<{ done: boolean; lead: string; text: Inline }> }
type PhotoBlock = Extract<Block, { t: 'photo' }>

const P = 'margin:0 0 16px;font-size:16px;line-height:1.6;color:#2b2926;'
const SMALL = 'margin:0 0 16px;font-size:14px;line-height:1.55;color:#524F49;'
const RULE = '<hr style="border:0;border-top:1px solid #DFDEDC;margin:32px 0 16px;">'
/**
 * The column's content width (600 less 20px each side; the column is
 * border-box, so on a desktop the text, the boxes and the photos all end at
 * the same 560px edge): the width every photo is declared at.
 */
export const PHOTO_WIDTH = 560

/** A one-cell table box: Word-engine Outlook drops padding on a div. */
const box = (cell: string, margin: string, inner: string) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:${margin};border-collapse:separate;"><tr><td bgcolor="#FFFFFF" style="background:#FFFFFF;border-radius:16px;${cell}">${inner}</td></tr></table>`

/** The one red pill: white on the logo's red, 19px bold, about 55px tall, the cell carries colour and Outlook padding. */
export const PRIMARY_MARK = 'bgcolor="#CE1126"'
const pill = (href: string, label: string) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 8px;width:100%;max-width:320px;border-collapse:separate;"><tr><td align="center" ${PRIMARY_MARK} style="background:#CE1126;border-radius:999px;mso-padding-alt:16px 24px;"><a class="pill" href="${attr(href)}" style="display:block;padding:16px 24px;color:#FFFFFF;font-size:19px;font-weight:700;text-decoration:none;line-height:1.2;border-radius:999px;">${esc(label)}</a></td></tr></table>`

/**
 * Interaction states, for the clients that read a head <style> (Apple Mail,
 * iOS Mail, Outlook.com, most webmail). Everything else stays inline, so a
 * client that drops this block loses only the states.
 * - Pointer: hover deepens the pill to #B00E20 (white 7.17:1, the site's
 *   --cta-hover) and turns text links #0A44A6 (8.35:1) with a 2px underline.
 * - Touch, where hover never fires: a pressed (:active) state deepens the
 *   pill further to #9A0C1C (white 8.59:1) and tints a text link's ground
 *   #E6EDF8 (#0A44A6 on it 7.46:1), and WebKit's tap highlight is the brand
 *   navy at 18% instead of the default grey.
 * - Keyboard: every link gets a 3px #002D62 focus ring (12.86:1 on the page).
 * The only motion is the 150ms colour change, off under prefers-reduced-motion.
 */
const HEAD_STYLE =
  '<style>.pill,.tl{-webkit-tap-highlight-color:rgba(0,45,98,.18)}.pill,.tl{transition:background-color .15s ease-out,color .15s ease-out}.pill:hover{background-color:#B00E20 !important}.pill:active{background-color:#9A0C1C !important}.pill:focus-visible,.tl:focus-visible{outline:3px solid #002D62;outline-offset:3px}.tl:hover{color:#0A44A6 !important;text-decoration-thickness:2px}.tl:active{color:#0A44A6 !important;background-color:#E6EDF8 !important}@media (prefers-reduced-motion:reduce){.pill,.tl{transition:none}}</style>'

/** One block's HTML. `next` is the block after it, for the one spacing rule that depends on it (a photo before a new question). */
function blockHtml(x: Block, next?: Block): string {
  switch (x.t) {
    case 'eyebrow':
      return `<p style="margin:0 0 8px;font-size:12px;letter-spacing:.14em;text-transform:uppercase;font-weight:700;color:#002D62;">${esc(x.text)}</p>`
    case 'h1':
      return `<h1 style="margin:0 0 16px;font-size:26px;line-height:1.15;letter-spacing:-.02em;color:#171614;">${bindLast(esc(x.text))}</h1>`
    case 'h2':
      return `<h2 style="margin:32px 0 8px;font-size:18px;line-height:1.25;color:#171614;">${bindLast(esc(x.text))}</h2>`
    case 'p':
      return `<p style="${P}">${inlineHtml(x.text)}</p>`
    case 'small':
      return `<p style="${SMALL}">${inlineHtml(x.text)}</p>`
    case 'photo': {
      // Declared at the column width with the file's own ratio, so the space
      // is held before it loads and Outlook (which ignores max-width) draws
      // it at 560x280; 16px above and below, which collapses with the gap
      // under the button's helper line. Before a new question (a 'link'
      // block: p2, p4, t2) it leaves 32px, the gap every section starts
      // with, so the question reads as its own idea, not a caption.
      const { photo } = x
      const h = Math.round((PHOTO_WIDTH * photo.height) / photo.width)
      const below = next?.t === 'link' ? 32 : 16
      const img = `<img src="${TIPS_MEDIA_BASE}${photo.file}" width="${PHOTO_WIDTH}" height="${h}" alt="${esc(photo.alt)}" border="0" style="display:block;width:100%;max-width:${PHOTO_WIDTH}px;height:auto;aspect-ratio:${photo.width}/${photo.height};border:0;border-radius:14px;margin:16px 0 ${below}px;">`
      return img
    }
    case 'button':
      // The line right under the button answers the doubt that stops the tap
      // (a late landing, a changed flight, the Thursday cut-off), so it is body
      // size (owner, Oct 11 2026, from Sentinel); any line after it is small print.
      return pill(x.href, x.label) + helperLines(x.helper).map((h, i, all) => `<p style="${i === 0 ? P : SMALL}${i < all.length - 1 ? 'margin-bottom:4px;' : ''}">${inlineHtml(h)}</p>`).join('')
    case 'link':
      return `<p style="${P}margin-bottom:4px;">${esc(x.lead)}<br>${textLink(x.href, x.label)}</p>`
    case 'rows':
      // Label over value: each pair is a real row header (th scope=row) and
      // its cell, stacked by display:block so a date or a long label never
      // squeezes the value on a phone. Word-engine Outlook ignores the
      // display and shows the pair side by side at 600px, where it fits; the
      // mso border keeps its row rule full width.
      return box(
        'border:1px solid #DFDEDC;padding:8px 16px;',
        '0 0 16px',
        `<table cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;border-collapse:collapse;">${x.rows
          .map(
            ([k, v], i) =>
              `<tr><th scope="row" align="left" valign="top" style="display:block;padding:8px 16px 0 0;font-size:14px;line-height:1.5;font-weight:700;color:#524F49;text-align:left;white-space:nowrap;${i ? 'border-top:1px solid #DFDEDC;' : ''}">${esc(k)}</th><td valign="top" style="display:block;padding:0 0 8px;font-size:16px;line-height:1.5;color:#171614;${i ? 'mso-border-top-alt:solid #DFDEDC .75pt;' : ''}">${inlineHtml(v)}</td></tr>`,
          )
          .join('')}</table>`,
      )
    case 'table': {
      const head = 'padding:8px 0;font-size:14px;line-height:1.5;font-weight:700;color:#524F49;'
      // A row with an href makes its whole name cell (title and sub-line) one
      // link: a target of 48px or more, and one tap from choosing to the page.
      const main = (r: { main: string; sub?: string; href?: string }) =>
        r.href
          ? `<a class="tl" href="${attr(r.href)}" style="display:block;color:#002D62;font-weight:700;text-decoration:underline;">${bindLast(esc(r.main))}${r.sub ? `<br><span style="font-size:14px;font-weight:400;color:#524F49;text-decoration:none;display:inline-block;">${keepTogether(esc(r.sub))}</span>` : ''}</a>`
          : `${bindLast(esc(r.main))}${r.sub ? `<br><span style="font-size:14px;color:#524F49;">${keepTogether(esc(r.sub))}</span>` : ''}`
      return box(
        'border:1px solid #DFDEDC;padding:8px 16px;',
        '0 0 16px',
        `<table cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;border-collapse:collapse;"><tr><th scope="col" align="left" style="${head}text-align:left;">${esc(x.head[0])}</th><th scope="col" align="right" style="${head}padding-left:16px;white-space:nowrap;text-align:right;">${esc(x.head[1])}</th></tr>${x.rows
          .map(
            (r) =>
              `<tr><td style="padding:8px 0;font-size:16px;line-height:1.5;color:#2b2926;border-top:1px solid #DFDEDC;">${main(r)}</td><td align="right" valign="top" style="padding:8px 0 8px 16px;font-size:16px;line-height:1.5;font-weight:700;color:#171614;white-space:nowrap;text-align:right;border-top:1px solid #DFDEDC;">${esc(r.value)}${r.valueSub ? `<br><span style="font-size:14px;font-weight:400;color:#524F49;">${keepTogether(esc(r.valueSub))}</span>` : ''}</td></tr>`,
          )
          .join('')}</table>`,
      )
    }
    case 'facts':
      return x.items.map((f) => `<p style="${P}${endsWithLink(f.text) ? 'margin-bottom:4px;' : ''}"><b style="color:#171614;">${esc(f.lead)}</b> ${inlineHtml(f.text)}</p>`).join('\n')
    case 'checklist': {
      // The marks are read aloud: the tick as "Done", the numbers as they
      // are, so a screen reader hears the progress a sighted reader sees.
      // A list to assistive technology ("list, 5 items"), a two-column table
      // to every mail client: role=list/listitem on the table and rows,
      // role=none on the cells.
      let n = 0
      return `<table role="list" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;margin:0 0 8px;border-collapse:collapse;"><tbody role="none">${x.items
        .map((c) => {
          const mark = c.done ? '<span role="img" aria-label="Done" style="color:#12563A;">✓</span>' : `<span style="color:#002D62;">${++n}</span>`
          const pb = endsWithLink(c.text) ? 4 : 16
          return `<tr role="listitem"><td role="none" valign="top" style="width:32px;padding:0 0 ${pb}px;font-size:16px;line-height:1.6;font-weight:700;">${mark}</td><td role="none" valign="top" style="padding:0 0 ${pb}px;font-size:16px;line-height:1.6;color:#2b2926;"><b style="color:#171614;">${esc(c.lead)}</b> ${inlineHtml(c.text)}</td></tr>`
        })
        .join('')}</tbody></table>`
    }
  }
}

function blockText(x: Block): string {
  switch (x.t) {
    case 'eyebrow':
      return x.text.toUpperCase()
    case 'h1':
    case 'h2':
      return x.text
    case 'p':
    case 'small':
      return inlineText(x.text)
    case 'photo':
      return ''
    case 'button':
      return [`${x.label}: ${x.href}`, ...helperLines(x.helper).map(inlineText)].join('\n')
    case 'link':
      return `${x.lead} ${x.label}: ${x.href}`
    case 'rows':
      return x.rows.map(([k, v]) => `${k}: ${inlineText(v)}`).join('\n')
    case 'table':
      return x.rows.map((r) => `${r.main}${r.sub ? ` (${r.sub})` : ''}: ${r.value}${r.valueSub ? ` ${r.valueSub}` : ''}${r.href ? `\n${r.href}` : ''}`).join('\n')
    case 'facts':
      return x.items.map((f) => `${f.lead} ${inlineText(f.text)}`).join('\n\n')
    case 'checklist': {
      let n = 0
      return x.items.map((c) => `${c.done ? '[done]' : `${++n}.`} ${c.lead} ${inlineText(c.text)}`).join('\n')
    }
  }
}

/** The hidden inbox preview line, padded so the client does not fill the rest with body text. */
const preheaderHtml = (t: string) =>
  `<div style="display:none;mso-hide:all;max-height:0;overflow:hidden;opacity:0;color:transparent;font-size:1px;line-height:1px;">${esc(t)}${'&#847;&zwnj;&nbsp;'.repeat(40)}</div>`

interface Draft {
  subject: string
  preheader: string
  body: Block[]
  /** The closing line: the last words of every email, above the footer rule. */
  closing: Inline
  /**
   * A photo shown below the closing line (t1 only), so the fare and the
   * button lead and only the helper and the reply line follow them before
   * the photo. Photos only: the closing stays the last thing the email SAYS,
   * and the plain text (which has no photos) still ends on it.
   */
  after?: PhotoBlock[]
}

/**
 * The guests' Facebook group (owner, Oct 11 2026), the same in every tip: its
 * own short section after the tip's content and before the reply line, so it
 * reads as an invitation rather than footer housekeeping, and the reply line
 * stays the last thing the tip says. Shared by every tip, so it sits outside
 * each tip's 250-word budget and has a ceiling of its own in the tests. Shown
 * only once this site has a group (lib/facebook-group; none yet).
 */
export const GROUP_INVITE = { lead: 'Want more tips from locals?', label: 'Join our Facebook group' } as const

function render(key: TipKey, d: Draft, unsubscribeUrl: string, postal: string | null): BuiltTip {
  const booked = TIP_TRACK[key] !== 'PROSPECT'
  // Why they get it: they asked for trip tips (the consent label,
  // lib/trip-tips.ts TIPS_LABEL: "Send me trip tips from MAPL Tours Dominican
  // Republic"). After a booking the tips are about the trip.
  const why = booked
    ? 'You asked MAPL Tours Dominican Republic for trip tips, so we send a few that fit your booking.'
    : 'You asked MAPL Tours Dominican Republic for trip tips.'
  const privacy = siteLink('/privacy', `${key}_privacy`)
  const small14 = 'margin:0;font-size:14px;line-height:1.6;color:#524F49;'
  // Each line of the footer on its own: the padded 44px links sit on lines
  // of their own, so they never stretch a line of running text. The mailing
  // address line appears only when TRIP_TIPS_POSTAL_ADDRESS is set (null by
  // the owner's decision of Sept 27 2026; see lib/trip-tips/postal.ts).
  // 8px above the privacy link keeps its 44px target off the unsubscribe
  // link's, which it would otherwise touch with no address line between.
  const footer = [
    `<p style="${small14}">${esc(why)}</p>`,
    `<p style="${small14}">Changed your mind? ${textLink(unsubscribeUrl, 'Unsubscribe')}</p>`,
    ...(postal ? [`<p style="${small14}">${esc(postal)}</p>`] : []),
    `<p style="${small14}margin-top:8px;">${textLink(privacy, 'Privacy')}</p>`,
  ].join('\n')

  // A soft green card, a treatment no other block uses, so the invitation
  // does not read as one more link to the tip's own page. 32px around it; the
  // 4px bottom padding plus the link's own 12px matches the 16px at the top.
  const groupCard = FACEBOOK_GROUP ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:32px 0 0;border-collapse:separate;"><tr><td bgcolor="#EEF4EE" style="background:#EEF4EE;border:1px solid #C6D8CE;border-radius:16px;padding:16px 16px 4px;"><p style="margin:0;font-size:16px;line-height:1.6;font-weight:700;color:#171614;">${esc(GROUP_INVITE.lead)}</p><p style="margin:0;font-size:16px;line-height:1.6;">${textLink(FACEBOOK_GROUP.url, GROUP_INVITE.label)}</p></td></tr></table>` : ''

  const title = esc(d.subject)
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"><title>${title}</title>${HEAD_STYLE}</head>
<body style="margin:0;background:#FAF9F7;font-family:'DM Sans',-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#171614;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">
${preheaderHtml(d.preheader)}
<!--[if mso]><table role="presentation" width="600" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<div role="article" aria-roledescription="email" aria-label="${title}" lang="en" style="max-width:600px;margin:0 auto;padding:32px 20px 40px;box-sizing:border-box;">
<p style="margin:0 0 16px;font-size:13px;font-weight:700;color:#002D62;">MAPL Tours Dominican Republic</p>
${d.body.map((x, i) => blockHtml(x, d.body[i + 1])).join('\n')}
${groupCard}
<p style="${P}margin-top:32px;">${inlineHtml(d.closing)}</p>
${(d.after ?? []).map((x) => `${blockHtml(x)}\n`).join('')}${RULE}
${footer}
</div>
<!--[if mso]></td></tr></table><![endif]-->
</body></html>`

  const text = [
    'MAPL Tours Dominican Republic',
    ...d.body.map(blockText).filter((s) => s !== ''),
    ...(FACEBOOK_GROUP ? [`${GROUP_INVITE.lead} ${GROUP_INVITE.label}: ${FACEBOOK_GROUP.url}`] : []),
    inlineText(d.closing),
    [why, `Unsubscribe: ${unsubscribeUrl}`, ...(postal ? [postal] : []), `Privacy: ${privacy}`].join('\n'),
  ].join('\n\n')

  return { subject: d.subject, preheader: d.preheader, html, text: `${text}\n` }
}

/* ── Shared lines, each with its source ─────────────────────────────────── */

/**
 * Arrival facts for anyone with (or pricing) a ride. Sources in each line.
 * `driverDetails` false leaves out "Know who is coming" (b1, whose
 * week-before tip carries it); the booked fallback then says where the
 * driver's number comes from itself.
 */
function arrivalFacts(booked: boolean, driverDetails = true): Array<{ lead: string; text: Inline }> {
  return [
    {
      lead: 'Look for your name.',
      // lib/airport-transfers-content.ts TRANSFER_FAQS, "How do I find my
      // driver at the airport?": "After immigration and customs, walk out
      // through the arrivals doors. Your driver will be holding a sign with
      // your name." Its next sentence (contact us after ten minutes) is the
      // confirmation inbox, which answers within 24 hours, so a booked guest
      // gets the day-of email's way out instead (below). Where each airport's
      // drivers stand is not known yet (CLAUDE.md, Arrivals), so no more.
      text: 'After immigration and customs, walk out through the arrivals doors. Your driver will be holding a sign with your name.',
    },
    {
      lead: 'Land late, still met.',
      // TRANSFER_FAQS, "What happens if my flight is delayed?": "We follow
      // your flight, and if you land late your driver waits, at no extra
      // charge." TransfersView "flight tracking".
      text: 'We track your flight, and if you land late, your driver waits at no extra charge.',
    },
    ...(driverDetails ? [{
      lead: 'Know who is coming.',
      // TRANSFER_FAQS, "Will we know who our driver is?": "Before your pickup
      // we send your driver's name, the vehicle and its registration plate,
      // and how to reach them"; llms.txt: "an email before pickup with the
      // driver's name, vehicle, plate and WhatsApp"; the day-of email's
      // "Driver WhatsApp" row (emails/TransferDayOf.tsx). The exact hour is
      // left out.
      text: 'Before pickup, we email you your driver’s name, vehicle, plate and WhatsApp number.',
    }] : []),
    // For a booked guest, the way out their own day-of email gives them
    // (emails/TransferDayOf.tsx: "If you do not see it within a few minutes,
    // message {driver} on WhatsApp above"), with where the number comes
    // from. The lead names who is missing, so a nervous reader never hears
    // "are YOU not there?". Last, so the facts run in the order things happen.
    ...(booked
      ? [{ lead: 'Can’t see your driver after a few minutes?', text: driverDetails ? 'Message them on WhatsApp.' : 'Message them on WhatsApp; we email you the number before pickup.' }]
      : []),
  ]
}

/**
 * Tour-day lines, word for word from the tour confirmation email
 * (emails/BookingConfirmed.tsx, "Before you go"; a test reads that file): our
 * partner sets each tour's pickup time and we pass it on before the day, so no
 * guide's call is promised; where the guide picks the guest up, in a private
 * air-conditioned vehicle; and what to bring.
 */
const PICKUP_TIME_LINE = 'We will confirm your pickup time with you before the day.'
/** The same line under a "Before the day." lead, which already says when. */
const PICKUP_TIME_SHORT = 'We will confirm your pickup time with you.'
const BRING_LINE = 'Bring a valid ID and water, and check your tour’s details for what else to bring: swimwear and water shoes for the waterfalls, closed shoes for the ATVs and buggies.'
/** The confirmation's pickup line, then where the place is written down (the confirmation shows it). */
const TOUR_PICKUP_LINE = 'Your guide picks you up where you told us at checkout, in a private air-conditioned vehicle, and brings you back. The place is in your confirmation email.'

/**
 * Cruise guests, a big part of our partner's days. lib/help-faqs.ts, "Is
 * transportation included?": every tour picks you up "just outside the Amber
 * Cove or Taino Bay cruise terminal"; llms.txt: "cruise days are planned
 * around the ship's all-aboard time"; every tour page's "Good to know" says
 * the same and asks for the time in the booking note. CRUISE_LINE is for a
 * reader who may be on a ship (p2); the two below name the guest's own
 * terminal, when their pickup is one (cruiseTerminal).
 */
const CRUISE_LINE = 'On a cruise? We pick you up just outside the Amber Cove or Taino Bay cruise terminal and plan the day around your ship’s all-aboard time.'
/** t2, the week before: the confirmation's pickup line at their terminal, and the one thing to check. */
const cruisePickupLine = (terminal: string) =>
  `Your guide picks you up just outside the ${terminal} cruise terminal, in a private air-conditioned vehicle, and the day is planned around your ship’s all-aboard time. If it isn’t in your booking note, reply with it.`
/** t1, a lede's middle: where we meet a guest who arrives by ship. */
const cruiseMeetLine = (terminal: string) =>
  `Your guide picks you up just outside the ${terminal} cruise terminal, and the day is planned around your ship’s all-aboard time.`

/**
 * The weather rule (lib/help-faqs.ts, "What happens if it rains?": "If severe
 * weather forces a cancellation, we reschedule you at no cost, to another day
 * or another experience of the same value. A full refund is issued only where
 * no reschedule works, for example if you are leaving the country before the
 * next available date"; the terms state the same rule, still in MAPL Tours
 * Jamaica's words until the owner rewrites them).
 */
const WEATHER_LINE =
  'If weather or other safety conditions cancel a tour, we reschedule you at no extra cost, to another date or an experience of equal value. A full refund is given only where no reschedule fits your time in the Dominican Republic.'

/**
 * Money. The national currency is the Dominican peso (the Constitution, art.
 * 228, and the Banco Central, which issues it; DOP is its ISO 4217 code).
 * Our own fact: every ride and tour is paid online up front, in US dollars
 * (TRANSFER_FAQS "Can I pay in cash?": "Payment is taken online up front via
 * Stripe, in USD"; lib/help-faqs.ts: "your card is charged in USD"). No
 * official page we found says anything about ATMs, exchange desks, rates or
 * where US dollars are taken, so nothing is said about them. "Anything you
 * book" and not "rides and tours": the RIDE track never names a tour.
 */
const MONEY_LINE = 'The local currency is the Dominican peso (DOP). Anything you book with us is paid online, in US dollars, up front.'

/**
 * The e-Ticket line, its link last so the 44px link ends the item instead of
 * stretching a line mid-sentence. Every fact from the Ministry of Tourism's
 * page (see ENTRY_FORM_URL): for every passenger; it can be filled in from a
 * week before arrival; the airline asks for it at check-in; customs asks for
 * its QR code on arrival. Every item that carries it leads with "Fill in the
 * e-Ticket.", so the line says what the form is and where it lives, once each.
 */
const eTicketLine = (): Inline => [
  'It’s the Dominican Republic’s online entry and exit form, for every passenger. Fill it in during the week before you land, before you check in, and keep its QR code for customs.',
  br,
  'Find it at ',
  a('eticket.migracion.gob.do', ENTRY_FORM_URL),
]

/** The flight home: the day-of email's lobby line, and the official page's rule that the exit needs its own e-Ticket. */
const homeLine = (home: string) => `Your hotel pickup is ${home}. Be in the lobby a few minutes before. Your flight home needs its own e-Ticket.`

/** The prospect-only code line: lib/coupon-popup.ts POPUP_CODE / POPUP_PERCENT; CouponPopup.tsx "5% off your first ride or tour." and "Once per email". */
const codeLine = () => `${POPUP_CODE} takes ${POPUP_PERCENT}% off your first ride or tour, once per email.`

/**
 * app/safety/page.tsx: "Write to contact@mapltoursdr.com and a person replies
 * within 24 hours." The tips come from and reply to that address. "One of
 * us" is that person, in the first person plural the brand speaks in; every
 * reply line in the series uses the same words, and every email ends on its
 * reply line. No sign-off follows it: the owner removed "Walk good." on Sept
 * 27 2026 and asked for no replacement.
 */
export const REPLY_PROMISE = 'one of us will write back within 24 hours.'
/** A prospect's fare depends on the airport as much as the hotel, so the reply asks for both. */
const PROSPECT_CLOSING: Inline = `Got a question? Reply with your hotel, your airport and your dates, and ${REPLY_PROMISE}`
const BOOKED_CLOSING: Inline = `Anything else? Just reply, and ${REPLY_PROMISE}`

/**
 * Flight changes on a booked ride: the day-of email's own promise
 * (emails/TransferDayOf.tsx, "If anything changes with your flight or your
 * plans, reply to this email and we will let your driver know and adjust the
 * pickup for you").
 */
const FLIGHT_CHANGE = 'Flight changed? Reply with the new details and we’ll let your driver know.'

/**
 * The tour tip's reassurance under its button (t2), cut to the invitation so
 * the 24-hour promise stays the closing's alone (REPLY_PROMISE, once per
 * email). app/safety/page.tsx.
 */
const PLANS_CHANGED = 'Plans changed? Just reply.'

/**
 * Round trips and big parties. llms.txt: round trips cost "about 10% (... by
 * hotel) less than two one-ways", its range worked out from the card (9.7% to
 * 11.5% on today's, which a test holds); TRANSFER_FAQS, "Is the price really
 * flat for 1–4 passengers?": "The fare shown is per vehicle, not per person
 * ... Parties of five to seven are priced per person and still ride together;
 * groups of eight or more get a custom quote." Not "pay per person": from 5
 * up the fare is a per-head rate floored at the vehicle fare (legRate in
 * lib/airport-transfers.ts). The site prices 5 to 7 online (getTransferPrice
 * up to MAX_TRANSFER_PASSENGERS), so "you see the fare" holds for every party.
 */
const ROUND_TRIP_LINE = 'Round trips cost about 10% less than two one-ways.'
/**
 * For the reader who needs only one direction, under a round-trip table: the
 * cheapest one-way fare it covers (the whole card's: cheapestFare, the
 * /transfers page's own "from" figure).
 */
const oneWayLine = (min = cheapestFare('one_way')) => `Only need one way? Fares start at ${usd(min)}.`
const GROUP_LINE = 'Parties of 5 to 7 still ride together, and you see your party’s fare before you book. Groups of 8 or more get a custom quote.'

/**
 * What the driver does at arrivals, for the lines under a ride price:
 * TransferDayOf ("Walk out through customs to the arrivals exit. Your driver
 * is waiting there, holding a sign with {name} on it."); TransfersView
 * "flight tracking".
 */
const DRIVER_LINE = 'Your driver waits at the arrivals exit holding a sign with your name, and we track your flight.'

/**
 * Tour lead time. lib/help-faqs.ts, "How far in advance should I book?":
 * "Bookings close 12 hours before an experience or pickup begins, and
 * experience days are counted from midnight in the Dominican Republic, so a
 * tour can be booked until noon the day before" (lib/booking-window.ts
 * isExperienceDateBookable). So a Friday tour is bookable until noon on
 * Thursday, not "12 hours before it starts". A test holds this to
 * isExperienceDateBookable.
 */
const TOUR_NOTICE = 'Book a Friday tour by noon on Thursday: tour days count from midnight in the Dominican Republic.'

/**
 * The airport fare table (p1, and t1 when the hotel is unknown): the four
 * airports in the site's order (Puerto Plata's own first), each with the
 * round-trip range to every hotel it is sold to, for 1 to 4 people: one
 * figure per airport on today's card (fareIsPerAirport). Never a table of
 * areas without their airport, and no drive times (see the header).
 */
function airportTable(): Block {
  return {
    t: 'table',
    head: ['Flying into', 'Round trip'],
    rows: AIRPORT_CODES.map((code) => {
      const r = airportFares(code, 'round_trip')
      return { main: `${AIRPORTS[code].city} (${code})`, value: usdRange(r.min, r.max) }
    }),
  }
}

/** Under an airport table: why the round trip, the one-way fare for who needs it, then big parties. */
const fareNotes = () => `${ROUND_TRIP_LINE} ${oneWayLine()} ${GROUP_LINE}`

/** A photo block, by name or as a photo. */
const photo = (name: PhotoName | TipPhoto): PhotoBlock => ({
  t: 'photo',
  photo: typeof name === 'string' ? PHOTOS[name] : name,
})

const nameLead = (ctx: TipContext) => {
  const n = clean(ctx.firstName, 40)
  return n ? `${n}, ` : ''
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** The booked guest's own ride, as rows: when they land, at which airport, where to, the party, the pickup home. */
function rideRows(ctx: TipContext, dest: TransferDestination | null, airport: AirportCode | null): Array<[string, Inline]> {
  const rows: Array<[string, Inline]> = []
  const landing = legWhen(ctx.arrival)
  const flight = flightOf(ctx.arrival)
  // "Flight lands": the checkout's own label for this time.
  if (landing) rows.push(['Flight lands', flight ? [landing, `, flight ${flight}`] : landing])
  // The airport's full name, as its signs and the boarding pass print it (lib/airports airportLabel).
  if (landing && airport) rows.push(['Airport', airportLabel(airport)])
  const hotel = dest ? dest.name : clean(ctx.hotel, 80)
  if (hotel) rows.push(['To', hotel])
  if (typeof ctx.passengers === 'number' && ctx.passengers >= 1) rows.push(['Party', people(Math.round(ctx.passengers))])
  // TransferConfirmed labels this leg "Hotel pickup ... Dominican Republic time".
  const home = legWhen(ctx.departure)
  if (home) rows.push(['Flying home', `Hotel pickup ${home}`])
  return rows
}

const tourRows = (tours: TourShown[]): Array<[string, Inline]> =>
  tours.map((t) => [
    t.day ?? 'Tour',
    [b(t.title), `${t.duration ? `, ${durIn(t.duration)}` : ''}${t.travelers ? `, for ${people(t.travelers)}` : ''}`],
  ])

/** "Monkey Park & Plantation on Monday, January 11" or "2 tours, starting ...", for a lede. */
const toursPhrase = (tours: TourShown[]) =>
  tours.length === 1
    ? `${tours[0].title}${tours[0].day ? ` on ${tours[0].day}` : ''}`
    : tours.length > 1
      ? `${tours.length} tours${tours[0].day ? `, starting ${tours[0].day}` : ''}`
      : 'your tour'

/* ── The ten tips ───────────────────────────────────────────────────────── */

function p1(): Draft {
  const all = allFares('round_trip')
  const transfers = siteLink('/transfers', 'p1_ride_costs_button')
  // One fare from each airport to every hotel, on today's card: the words say
  // so only while the card does (fareIsPerAirport).
  const perAirport = fareIsPerAirport()
  return {
    subject: 'What your airport ride costs',
    // The answer the subject asks for comes first, round trip as the site's
    // route cards lead: the cheapest round trip on the card, where it goes,
    // then the rule (TRANSFER_FAQS: "per vehicle, not per person";
    // TransfersView "One fare covers 1 to 4").
    preheader: `From ${usd(all.min)} round trip to the north coast, ${perAirport ? 'by the airport you land at' : 'by your airport and your hotel'}: one fare per vehicle for up to 4 people.`,
    body: [
      { t: 'h1', text: 'What your airport ride costs' },
      // Where every ride goes, first, so a reader near another airport never
      // takes its row for a local fare: llms.txt, "private airport rides from
      // 4 airports to the north coast, from Maimón to Cabarete" (the six ride
      // areas, a test holds). TRANSFER_FAQS: "The fare shown is per vehicle,
      // not per person. A family of four pays the same as a solo traveler";
      // TransfersView "Private vehicle for up to 7 passengers, priced up
      // front", "Seats up to 7" and "Flat fares from every airport we serve".
      // Each row is one fare while the card has one per airport, else a
      // range by where you stay.
      { t: 'p', text: `Know your fare before you land. We drive to the north coast, from Maimón to Cabarete. One fixed fare covers the whole vehicle for 1 to 4 people, and it seats up to 7. Here’s the round trip from each airport, ${perAirport ? 'the same to every hotel we serve' : 'by where you stay'}:` },
      airportTable(),
      { t: 'small', text: fareNotes() },
      // The late-landing answer sits at the button (the risk a first-timer
      // weighs before paying up front), so the facts below skip it.
      { t: 'button', href: transfers, label: 'Price my ride', helper: ['We track your flight, and a late landing costs nothing extra.', codeLine()] },
      // Below the button, not above it: a top photo pushed the first button
      // about 260px further down a 390px phone (Sentinel insight 7774f95b).
      photo(RIDE_PHOTO),
      { t: 'h2', text: 'What happens when you land' },
      { t: 'facts', items: arrivalFacts(false).filter((f) => f.lead !== 'Land late, still met.') },
      // The quiet repeat of the one action, after the proof (Sentinel
      // insight fc1569b0): the quote card asks for the airport, then the hotel.
      // With one fare per airport the hotel changes nothing but the booking.
      { t: 'link', lead: 'Know where you’re staying?', label: perAirport ? 'Book your ride' : 'See your hotel’s fare', href: siteLink('/transfers', 'p1_ride_costs_more') },
    ],
    closing: PROSPECT_CLOSING,
  }
}

function p2(): Draft {
  const tours = p2Tours()
  const [lead] = tours
  return {
    // Waterfalls, ATVs and monkeys: the Damajagua falls, the ATV trail ride,
    // the monkey park, named by what you do.
    subject: 'A day off the resort: waterfalls, ATVs and monkeys',
    // The lead price always with its unit; private pickup is every tour's
    // (lib/help-faqs.ts, "Is transportation included?").
    preheader: `Climb, jump and slide the Damajagua Falls for ${tourPriceShown(lead)} ${unitWords(lead)}, ride your own ATV through mud and rivers, or feed the monkeys, all with private pickup.`,
    body: [
      { t: 'h1', text: 'A day off the resort' },
      // lib/help-faqs.ts, "Is transportation included?": "Every tour picks
      // you up and brings you back in a private air-conditioned vehicle, just
      // your group and your guide: at your hotel anywhere from Maimón and
      // Cofresí to Sosúa and Cabarete"; app/about: "picked up at your hotel
      // anywhere from Maimón to Cabarete". Every tour picks up in that one
      // region (lib/tour-zones), so it is said once, here. "Three we'd start
      // with" is a recommendation, not a popularity claim.
      { t: 'p', text: 'Every tour is just your group and your guide, in a private air-conditioned vehicle, with pickup at your hotel anywhere from Maimón to Cabarete. Three we’d start with:' },
      {
        t: 'table',
        head: ['Tour', 'Price'],
        // Title and duration (pickup to drop-off) from lib/experiences.ts;
        // the price is tourPrice for one guest in the region the tour picks
        // up in, with priceUnitLabel's unit. Each name opens its own tour
        // page (/experience/<getSlug>).
        rows: tours.map((e) => ({
          main: typo(e.title),
          sub: e.duration,
          value: tourPriceShown(e),
          valueSub: unitWords(e),
          href: siteLink(`/experience/${getSlug(e)}`, `p2_tours_tour_${e.id}`),
        })),
      },
      // CLAUDE.md, Tours: "A tour's duration is the whole outing, hotel
      // pickup to drop-off"; the cruise pickup (CRUISE_LINE); lib/help-faqs.ts:
      // "Staying somewhere else? Write to us for a price."
      { t: 'small', text: `Times run from pickup to drop-off. ${CRUISE_LINE} Staying somewhere else? Write to us for a price.` },
      { t: 'button', href: siteLink('/explore', 'p2_tours_button'), label: 'Choose my tour', helper: [TOUR_NOTICE, codeLine()] },
      // Below the button: above the table it pushed the button past the
      // first screen on small phones. The first tour in the table, its own photo.
      photo(tourPhoto(lead.id) ?? PHOTOS[TOUR_FALLBACK]),
      { t: 'link', lead: 'Need the ride from the airport too?', label: 'Price my ride', href: siteLink('/transfers', 'p2_tours_ride') },
    ],
    closing: PROSPECT_CLOSING,
  }
}

function p3(): Draft {
  const all = allFares('round_trip')
  return {
    subject: 'Before you land: three things',
    preheader: 'The e-Ticket entry form, money, and how your driver finds you at the airport.',
    body: [
      { t: 'h1', text: 'Before you land' },
      { t: 'p', text: 'Sort these three before you fly, and your first hour in the Dominican Republic goes easy.' },
      {
        // Numbered, so the three the lede promises are visible as three.
        t: 'checklist',
        items: [
          { done: false, lead: 'Fill in the e-Ticket.', text: eTicketLine() },
          { done: false, lead: 'Money.', text: MONEY_LINE },
          {
            done: false,
            lead: 'Your ride.',
            // The tip first, whoever they book with; then the offer.
            // TRANSFER_FAQS (as arrivalFacts).
            text: 'Know how you’re getting to your hotel before you land. With us, your driver waits at the arrivals exit holding a sign with your name, and we track your flight.',
          },
        ],
      },
      {
        t: 'button',
        href: siteLink('/transfers', 'p3_before_you_land_button'),
        label: 'Price my ride',
        // The card's cheapest round trip, with its party limit and where every
        // ride goes (llms.txt, as p1).
        helper: [`One fare per vehicle for up to 4 people, from ${usd(all.min)} round trip to the north coast.`, codeLine()],
      },
      // The sea the third item's ride ends at, after the button.
      photo(RIDE_PHOTO_2),
    ],
    closing: PROSPECT_CLOSING,
  }
}

function p4(): Draft {
  return {
    // The three worries a planner has ("cancelling" as the site spells it).
    subject: 'Paying, cancelling and weather: how it works',
    preheader: 'Pay up front in US dollars, book a Friday tour by noon on Thursday, and get 48 hours to cancel, less a ' + ADMIN_CHARGE_PERCENT + ' charge.',
    body: [
      { t: 'h1', text: 'How booking with us works' },
      // The four rows below, in order, as a guest would ask them.
      { t: 'p', text: 'How you pay, when to book, and what happens if your plans or the weather change.' },
      {
        // One labelled card, so the four rules read as a set.
        t: 'rows',
        rows: [
          // lib/help-faqs.ts, "What currencies and payment methods do you
          // accept?": cards, Apple Pay, Google Pay, charged in USD;
          // TRANSFER_FAQS: "taken online up front".
          ['Paying', 'Online when you book, in US dollars, by card, or with Apple Pay, Google Pay or Link where your device offers them.'],
          // lib/help-faqs.ts, "How far in advance should I book?" (rides: the
          // pickup is a real time, isPickupBookable; tours: TOUR_NOTICE).
          ['How far ahead', 'Book a ride at least 12 hours before pickup. Tour days count from midnight in the Dominican Republic, so book a Friday tour by noon on Thursday.'],
          // lib/help-faqs.ts, "Can I cancel my booking?" (within 48 hours of
          // booking; nothing refundable once the experience has started; the
          // refund is what was paid less the administration charge,
          // ADMIN_CHARGE_PERCENT in lib/refund-pricing).
          ['Changing your mind', 'If you cancel within 48 hours of booking, and before the tour or pickup begins, we refund what you paid, less a ' + ADMIN_CHARGE_PERCENT + ' administration charge. After that, the booking is non-refundable.'],
          ['Weather', WEATHER_LINE],
        ],
      },
      // A product, not the home page: the ready reader lands one tap from a
      // tour, with the ride as the one quiet alternative.
      { t: 'button', href: siteLink('/explore', 'p4_booking_rules_button'), label: 'Choose my tour', helper: codeLine() },
      // A tour to choose, after the button: the umbrella street from the
      // Puerto Plata city tour (106), a different day from p2's three.
      photo('umbrellaStreet'),
      { t: 'link', lead: 'Need the ride from the airport too?', label: 'Price my ride', href: siteLink('/transfers', 'p4_booking_rules_ride') },
    ],
    closing: PROSPECT_CLOSING,
  }
}

/**
 * The tips that describe the guest's landing (r1, r2, b1) need the arrival
 * leg: without it they would describe an airport pickup nobody booked. The
 * planner only picks them with an arrival; this keeps a later change from
 * ever rendering one without it (the run then skips it as build_failed).
 */
function needArrival(key: TipKey, ctx: TipContext): void {
  if (!formatDay(ctx.arrival?.date)) throw new Error(`trip-tips: ${key} needs the arrival leg`)
}

function r1(ctx: TipContext): Draft {
  needArrival('r1_before_you_fly', ctx)
  const dest = destinationByName(ctx.hotel, ctx.zone)
  const airport = rideAirportOf(ctx)
  // Their own airport, which a guest may land at for the first time.
  const title = `How we meet you at ${airportWords(airport)}`
  return {
    subject: title,
    // Owner's pick, Sept 27 2026: the two questions a guest has at the
    // airport (who do I look for, what if I land late), the same for every
    // guest. True to the body: "if you land late, your driver waits".
    preheader: 'Your driver waits at arrivals with your name on a sign, even if your flight lands late.',
    body: [
      { t: 'eyebrow', text: 'Your ride is booked' },
      { t: 'h1', text: title },
      // The eyebrow already says booked; the rows right below name the hotel.
      { t: 'p', text: `${cap(`${nameLead(ctx)}here’s your ride, and what happens when you land.`)}` },
      ...(rideRows(ctx, dest, airport).length ? [{ t: 'rows', rows: rideRows(ctx, dest, airport) } as Block] : []),
      // The confirmation's own button ("View your booking" to /profile).
      // Right under the booking it opens, so it sits on a phone's first screen.
      { t: 'button', href: siteLink('/profile', 'r1_before_you_fly_button'), label: 'View my booking', helper: FLIGHT_CHANGE },
      { t: 'h2', text: 'When you land' },
      // The photo heads the section, never between the booking and "When you
      // land", which read as one story. The sea, never a vehicle.
      photo(RIDE_PHOTO),
      { t: 'facts', items: arrivalFacts(true) },
    ],
    closing: BOOKED_CLOSING,
  }
}

function r2(ctx: TipContext): Draft {
  needArrival('r2_week_before', ctx)
  const dest = destinationByName(ctx.hotel, ctx.zone)
  const airport = rideAirportOf(ctx)
  const day = formatDay(ctx.arrival?.date)
  const landing = legWhen(ctx.arrival)
  const flight = flightOf(ctx.arrival)
  const hotel = dest ? dest.name : clean(ctx.hotel, 80)
  const home = legWhen(ctx.departure)
  const items: Array<{ done: boolean; lead: string; text: Inline }> = [
    {
      done: true,
      lead: 'Ride booked.',
      // Route first, then when: planes land at the airport, not at the hotel.
      text: [`From ${airportWords(airport)}${hotel ? ` to ${hotel}` : ''}, when you land on ${landing}`, flight ? `, flight ${flight}` : '', '.'].join(''),
    },
    { done: false, lead: 'Fill in the e-Ticket.', text: eTicketLine() },
    // TRANSFER_FAQS / llms.txt (as arrivalFacts).
    { done: false, lead: 'Your driver’s details.', text: 'We email you their name, vehicle, plate and WhatsApp number before pickup. Keep an eye on this inbox.' },
    { done: false, lead: 'Money.', text: MONEY_LINE },
  ]
  // emails/TransferDayOf.tsx "Be in the lobby a few minutes before the pickup
  // time above"; TransferConfirmed labels the departure leg's time "Hotel
  // pickup ... Dominican Republic time".
  if (home) items.push({ done: false, lead: 'Flying home.', text: homeLine(home) })
  return {
    // Their airport's everyday name; the code is in the checklist (the
    // subject stays whole on a phone with the longest name and date).
    subject: day ? `See you at ${airport ? AIRPORTS[airport].short : 'the airport'} on ${day}` : 'Your airport pickup is almost here',
    preheader: 'Before you fly: the e-Ticket entry form, your driver’s details, and money.',
    body: [
      { t: 'eyebrow', text: 'Your ride is booked' },
      { t: 'h1', text: 'Almost time' },
      // The one real task is the e-Ticket (it opens a week before arrival);
      // the rest is to know.
      { t: 'p', text: `${cap(`${nameLead(ctx)}there’s one form to fill in before you fly, and a few things to know.`)}` },
      { t: 'checklist', items },
      { t: 'button', href: siteLink('/profile', 'r2_week_before_button'), label: 'View my booking', helper: FLIGHT_CHANGE },
      // The sea again, a different shot from r1's (the same guest gets both).
      photo(RIDE_PHOTO_2),
    ],
    closing: BOOKED_CLOSING,
  }
}

function t1(ctx: TipContext): Draft {
  const tours = toursShown(ctx)
  const first = tours[0]
  // For a TOUR guest, ctx.hotel is the tour's pickup place (plan.ts
  // tripFacts): priced exactly when it is a rate-card hotel they stay at,
  // from each airport it is sold from (the zone, when known, names one).
  const rows = stayDestinations(ctx.hotel, ctx.zone)
  const one = rows.length === 1 ? rows[0] : null
  const party = ctx.passengers ?? first?.travelers ?? null
  // Tours take parties up to 12 (lib/checkout-pricing.ts) and the ride prices
  // up to 7 online, so a bigger party gets the site's route for it:
  // TransfersView "a group of eight or more: we'll quote you directly within
  // 24 hours". It is shown the fare for up to 4, labelled as such.
  const big = typeof party === 'number' && Number.isFinite(party) && Math.round(party) > MAX_TRANSFER_PASSENGERS ? Math.round(party) : null
  const priced = big ? 1 : party
  // Who the fare is for, in words true for every party. legRate
  // (lib/airport-transfers.ts) is flat to 4, so 1 to 4 people pay one fare
  // and it reads "for up to 4 people": right for a known small party, and for
  // an unknown one (fareFor then prices 2) without inventing a party size.
  // From 5 to 7 the fare depends on the party, so it names them, and the
  // helper says they still share one vehicle (TransfersView "Private vehicle
  // for up to 7 passengers"). Never "per person": the 5+ rate is floored at
  // the vehicle fare. A test holds "for up to 4 people" to getTransferPrice.
  const fare = one ? fareFor(one, priced) : null
  const several = rows.length > 1 ? rows.map((d) => ({ d, fare: fareFor(d, priced) })).filter((x): x is { d: TransferDestination; fare: NonNullable<ReturnType<typeof fareFor>> } => x.fare !== null) : []
  const pax = fare?.pax ?? several[0]?.fare.pax ?? null
  const small = pax === null || pax <= 4
  const farePeople = small ? 'up to 4 people' : people(pax as number)
  const path = one ? `/transfers/${one.id}` : several.length ? `/transfers/${several[0].d.id}` : '/transfers'
  // "If you still need": this guest has booked a tour, not a ride, and may
  // have one sorted already; the offer is a question they can ignore.
  const booked = cap(`${nameLead(ctx)}you’re booked for ${toursPhrase(tours)}.`)
  const from = one ? airportWords(one.airport) : null
  // A guest picked up at a cruise terminal arrives by ship (no ride card row
  // names a terminal, so they get the airport table): first where we meet
  // them, then the ride only for a flight they may also take.
  const terminal = cruiseTerminal(ctx.hotel)
  const lede = one && fare
    ? `${booked} If you still need a ride from ${from} to your hotel, here’s what it costs${big ? ' for up to 4 people' : ''}.`
    : several.length
      ? `${booked} If you still need a ride to your hotel, here’s the round trip for ${farePeople} from each airport that serves it.`
      : terminal
        ? `${booked} ${cruiseMeetLine(terminal)} If you fly in as well, here’s what a round trip costs for 1 to 4 people (the vehicle seats 7), from each airport we serve.`
        : // The airport table's fares are the 1 to 4 fares, so the lede says
          // so; the table's own header cannot. "A round trip" as a noun, the
          // one form the emails use (see the header).
          `${booked} If you still need a ride from the airport, here’s what a round trip costs for 1 to 4 people (the vehicle seats 7), from each airport we serve.`
  // Their open question, not "Your ride from the airport": under a "booked"
  // eyebrow that read as if the ride were booked too. The subject says the same.
  const title = from ? `Getting from ${from} to your hotel` : terminal ? 'Flying in as well? Your airport ride' : 'Getting from the airport to your hotel'
  const body: Block[] = [
    { t: 'eyebrow', text: tours.length > 1 ? 'Your tours are booked' : 'Your tour is booked' },
    { t: 'h1', text: title },
    { t: 'p', text: lede },
  ]
  if (one && fare) {
    // getTransferPrice for their own hotel, airport and party, the round
    // trip first (with the party and the saving), one way second. The photo
    // comes after the reply line so the fare and the button share the first
    // screen.
    body.push({
      t: 'rows',
      rows: [
        ['To', one.name],
        ['Round trip', [b(usd(fare.roundTrip)), ` for ${farePeople}, about 10% less than two one-ways`]],
        // Regular weight, so the bold round trip above is the one that stands out.
        ['One way', usd(fare.oneWay)],
      ],
    })
    if (big) body.push({ t: 'small', text: GROUP_LINE })
  } else if (several.length) {
    // The same hotel from each airport it is sold from, nearest first (the
    // card's order): the guest knows which airport they fly into.
    body.push({
      t: 'table',
      head: ['Flying into', 'Round trip'],
      rows: several.map(({ d, fare: f }) => ({ main: `${AIRPORTS[d.airport].city} (${d.airport})`, value: usd(f.roundTrip) })),
    })
    body.push({ t: 'small', text: `${ROUND_TRIP_LINE} ${oneWayLine(Math.min(...several.map((x) => x.fare.oneWay)))}${big ? ` ${GROUP_LINE}` : ''}` })
  } else {
    body.push(airportTable())
    // The rule for bigger parties goes with the table.
    body.push({ t: 'small', text: fareNotes() })
  }
  body.push({
    t: 'button',
    href: siteLink(path, 't1_airport_ride_button'),
    label: 'Price my ride',
    // TRANSFER_FAQS and TransferDayOf (DRIVER_LINE); the quote route as TransfersView words it.
    helper: !big && pax !== null && !small
      ? `All ${pax} of you ride together in one private vehicle. ${DRIVER_LINE}`
      : big
        ? [`For ${big} of you, reply with your hotel and your dates, and one of us will quote the ride within 24 hours.`, DRIVER_LINE]
        : DRIVER_LINE,
  })
  const hotelName = one?.name ?? several[0]?.d.name ?? null
  return {
    // The guest's own question, short enough to show whole on a phone; the
    // preheader carries their fare, or for a guest off a ship where we meet them.
    subject: title,
    preheader: terminal
      ? `Your guide picks you up just outside the ${terminal} cruise terminal. Flying in as well? Here are our airport fares.`
      : big
        ? `Your group’s ride${from ? ` from ${from}` : ''}: reply with your hotel and your dates, and we’ll quote it.`
        : one && fare
          ? `From ${from} to ${one.name}: ${usd(fare.roundTrip)} round trip for ${farePeople}, with your driver waiting at arrivals.`
          : several.length
            ? `Your ride to ${hotelName}: from ${usd(Math.min(...several.map((x) => x.fare.roundTrip)))} round trip for ${farePeople}, by the airport you fly into.`
            : 'Our fares from each airport we serve, with your driver waiting at arrivals and your flight tracked.',
    body,
    closing: BOOKED_CLOSING,
    // The bay the ride ends at, below the reply line, so the fare and the button lead.
    after: [photo(RIDE_PHOTO)],
  }
}

function t2(ctx: TipContext): Draft {
  const tours = toursShown(ctx)
  const first = tours[0]
  const plural = tours.length > 1
  // The guest's own day first, short enough to show whole on a phone (the
  // shape of b2's "Your tour is on Sunday, November 8").
  const subject = first?.day ? `Your tour is on ${first.day}` : 'Your tour day is almost here'
  // A TOUR guest's ctx.hotel is the tour's pickup (plan.ts tripFacts).
  const terminal = cruiseTerminal(ctx.hotel)
  return {
    subject: plural && first?.day ? `Your tours start ${first.day}` : subject,
    // PICKUP_TIME_LINE, paraphrased; BRING_LINE below.
    preheader: 'We confirm your pickup time before the day. Here’s what to bring.',
    body: [
      { t: 'eyebrow', text: plural ? 'Your tours are booked' : 'Your tour is booked' },
      { t: 'h1', text: 'Almost tour day' },
      // Every booked tip greets the guest before the facts.
      { t: 'p', text: cap(`${nameLead(ctx)}here’s what happens before your ${plural ? 'tours' : 'tour'}, and what to pack.`) },
      ...(tours.length ? [{ t: 'rows', rows: tourRows(tours) } as Block] : []),
      {
        t: 'facts',
        items: [
          { lead: 'Before the day.', text: PICKUP_TIME_SHORT },
          // The confirmation's own line: the guide picks the guest up where
          // they told us at checkout, in a private air-conditioned vehicle,
          // and brings them back (the terms: "You provide the pickup and
          // drop-off locations at checkout"; BookingConfirmed shows them, the
          // drop-off only when it differs). Not "the same place": a guest may
          // give another drop-off. Off a ship, their own terminal and the
          // all-aboard time (CRUISE_LINE's sources).
          { lead: 'Pickup.', text: terminal ? cruisePickupLine(terminal) : TOUR_PICKUP_LINE },
          { lead: 'Packing.', text: BRING_LINE },
          { lead: 'Weather.', text: WEATHER_LINE },
        ],
      },
      // The reassurance at the button, as FLIGHT_CHANGE is in the ride tips:
      // the question a guest has in the week before, answered where they
      // decide. The promise itself is the closing's, said once.
      { t: 'button', href: siteLink('/profile', 't2_week_before_tour_button'), label: 'View my booking', helper: PLANS_CHANGED },
      // THEIR tour, by catalogue id: the soonest one with a photo of its own.
      // 32px below it before the question (the photo block's rule).
      photo(toursPhoto(tours)),
      // The one quiet cross-sell. "To or from": a tour guest may already be
      // here, or may only need the ride home. Not for a guest off a ship,
      // whose t1 already offered the ride for a flight they may take.
      ...(terminal ? [] : [{ t: 'link', lead: 'Need a ride to or from the airport too?', label: 'Price my ride', href: siteLink('/transfers', 't2_week_before_tour_ride') } as Block]),
    ],
    // The series' booked closing: "Plans changed?" is already at the button,
    // so the email does not ask it twice.
    closing: BOOKED_CLOSING,
  }
}

function b1(ctx: TipContext): Draft {
  needArrival('b1_before_you_fly', ctx)
  const dest = destinationByName(ctx.hotel, ctx.zone)
  const airport = rideAirportOf(ctx)
  const tours = toursShown(ctx)
  // In trip order: the landing rows, each tour on its day, the pickup home.
  // Keys are 'YYYY-MM-DD' strings, so a string sort is a calendar sort.
  const ride = rideRows(ctx, dest, airport)
  const home = ride.filter(([k]) => k === 'Flying home')
  const groups: Array<{ key: string; rows: Array<[string, Inline]> }> = [
    { key: formatDay(ctx.arrival?.date) ? ctx.arrival!.date : '', rows: ride.filter(([k]) => k !== 'Flying home') },
    ...tours.map((t, i) => ({ key: t.date, rows: [tourRows(tours)[i]] })),
    { key: formatDay(ctx.departure?.date) ? ctx.departure!.date : '￿', rows: home },
  ]
  const rows = groups
    .map((g, i) => ({ ...g, i }))
    .sort((x, y) => (x.key < y.key ? -1 : x.key > y.key ? 1 : x.i - y.i))
    .flatMap((g) => g.rows)
  const day = formatDay(ctx.arrival?.date)
  return {
    subject: tours.length > 1 ? 'Before you fly: your ride and your tours' : 'Before you fly: your ride and your tour',
    // Their landing day first, as r1's preheader does; the tour half
    // paraphrases PICKUP_TIME_LINE. No "then": a tour is not always after landing.
    preheader: `${day ? `${day}: your` : 'Your'} driver meets you at ${airport ? AIRPORTS[airport].short : 'the airport'}, and we confirm your tour pickup time before the day.`,
    body: [
      { t: 'eyebrow', text: 'Your trip is booked' },
      { t: 'h1', text: 'Before you fly' },
      // The eyebrow already says booked; the rows are the trip in date order.
      { t: 'p', text: `${cap(`${nameLead(ctx)}here’s your trip in order, and how landing and tour day work.`)}` },
      ...(rows.length ? [{ t: 'rows', rows } as Block] : []),
      { t: 'button', href: siteLink('/profile', 'b1_before_you_fly_button'), label: 'View my booking', helper: FLIGHT_CHANGE },
      // Nothing between the button and "When you land": the booking and the
      // landing read as one story.
      { t: 'h2', text: 'When you land' },
      // All but the driver's details: the week-before tip (b2) carries
      // those, and this one stays under 250 words.
      { t: 'facts', items: arrivalFacts(true, false) },
      // "Tour day", not "On tour day": the first line is about the days before.
      { t: 'h2', text: 'Tour day' },
      // ONE photo, by one rule: their tour's own (the soonest one with a
      // photo) under "Tour day", or the general photo in the same place when
      // no tour has one. Never a second photo.
      photo(toursPhoto(tours)),
      { t: 'facts', items: [{ lead: 'Before the day.', text: PICKUP_TIME_SHORT }, { lead: 'Packing.', text: BRING_LINE }] },
    ],
    closing: BOOKED_CLOSING,
  }
}

function b2(ctx: TipContext): Draft {
  const dest = destinationByName(ctx.hotel, ctx.zone)
  const airport = rideAirportOf(ctx)
  const tours = toursShown(ctx)
  const landing = legWhen(ctx.arrival)
  const hotel = dest ? dest.name : clean(ctx.hotel, 80)
  const home = legWhen(ctx.departure)
  // BOTH always has a ride; the planner may pick b2 with only the ride HOME
  // (hotel to the airport) and a tour. Neither leg is a context b2 cannot describe.
  if (!landing && !home) throw new Error('trip-tips: b2_week_before needs a ride leg')
  const firstDay = [landing ? ctx.arrival?.date : null, tours[0]?.date].filter((x): x is string => typeof x === 'string' && formatDay(x) !== null).sort()[0]
  // The ride as booked: from the airport when they land with us, otherwise
  // the pickup at the hotel for the airport (TransferConfirmed "Hotel pickup
  // ... Dominican Republic time"). Never "from the airport" for a ride that goes to it.
  const rideLine = landing
    ? `From ${airportWords(airport)}${hotel ? ` to ${hotel}` : ''}, when you land on ${landing}.`
    : `${hotel ? `From ${hotel} to` : 'To'} ${airportWords(airport)}, hotel pickup ${home}.`
  // The tours as one list a phone reads cleanly: the dates carry commas, so
  // two tours join with ", and", three or more with semicolons.
  const tourList = tours.map((t) => `${t.title}${t.day ? ` on ${t.day}` : ''}`)
  const toursLine = `${tourList.length > 2 ? `${tourList.slice(0, -1).join('; ')}; and ${tourList[tourList.length - 1]}` : tourList.join(', and ')}.`
  const rideDone = { done: true, lead: 'Ride booked.', text: rideLine as Inline }
  const toursDone = tours.length ? [{ done: true, lead: tours.length > 1 ? 'Tours booked.' : 'Tour booked.', text: toursLine as Inline }] : []
  const driverItem = { done: false, lead: 'Your driver’s details.', text: `We email you their name, vehicle, plate and WhatsApp number before your ${landing ? 'airport' : 'hotel'} pickup.` as Inline }
  const tourDay = { done: false, lead: 'Tour day.', text: `${PICKUP_TIME_LINE} ${BRING_LINE}` as Inline }
  // A guest who is already here needs only the e-Ticket for the flight home
  // (the official page: entry and exit each need their own).
  // The link on a line of its own, as in the entry line: a 44px target never stretches running text.
  const exitForm = { done: false, lead: 'Your e-Ticket home.', text: ['The flight home needs its own form, filled in before you check in.', br, 'Find it at ', a('eticket.migracion.gob.do', ENTRY_FORM_URL)] as Inline }
  // With only the ride home, the tour comes first when it is on or before
  // the pickup day, so the list still runs in the order things happen.
  const tourFirst = !landing && tours.length > 0 && typeof ctx.departure?.date === 'string' && tours[0].date <= ctx.departure.date
  const items: Array<{ done: boolean; lead: string; text: Inline }> = tourFirst
    ? [...toursDone, rideDone, tourDay, driverItem, exitForm]
    : [
        rideDone,
        ...toursDone,
        // In the order they happen: the form before the flight (only for a
        // guest we meet off the plane), the driver's details before the
        // pickup, then tour day.
        ...(landing ? [{ done: false, lead: 'Fill in the e-Ticket.', text: eTicketLine() }] : []),
        driverItem,
        tourDay,
        ...(landing ? [] : [exitForm]),
      ]
  if (landing && home) items.push({ done: false, lead: 'Flying home.', text: homeLine(home) })
  const firstShown = firstDay ? formatDay(firstDay) : null
  return {
    subject: landing
      ? firstShown ? `Your trip starts ${firstShown}` : 'Your trip starts soon'
      : firstShown ? `Your ${tours.length > 1 ? 'tours start' : 'tour is on'} ${firstShown}` : 'Almost time',
    preheader: landing
      ? 'Before you fly: the e-Ticket entry form, your driver’s details, and tour day.'
      : 'Coming up: tour day, and your driver’s details for the ride to the airport.',
    body: [
      { t: 'eyebrow', text: 'Your trip is booked' },
      { t: 'h1', text: 'Almost time' },
      // The one real task (the e-Ticket) is for the week before they land,
      // not "now"; a guest with only the ride home has the one for the flight home.
      { t: 'p', text: `${cap(`${nameLead(ctx)}here’s your trip at a glance, and ${landing ? 'what to know before you fly' : 'what happens next'}.`)}` },
      { t: 'checklist', items },
      { t: 'button', href: siteLink('/profile', 'b2_week_before_button'), label: 'View my booking', helper: FLIGHT_CHANGE },
      // The week before, the tour day is what comes next: their tour (the
      // soonest one with a photo), or the general photo when none has one.
      photo(toursPhoto(tours)),
    ],
    closing: BOOKED_CLOSING,
  }
}

const BUILDERS: Record<TipKey, (ctx: TipContext) => Draft> = {
  p1_ride_costs: p1,
  p2_tours: p2,
  p3_before_you_land: p3,
  p4_booking_rules: p4,
  r1_before_you_fly: r1,
  r2_week_before: r2,
  t1_airport_ride: t1,
  t2_week_before_tour: t2,
  b1_before_you_fly: b1,
  b2_week_before: b2,
}

/**
 * Render one tip. Throws (the run releases its claim and sends nothing) when
 * the key is unknown, when the context's track is not the tip's own (a
 * prospect tip, with its code, must never reach someone who booked), or
 * when the unsubscribe link is missing. The mailing address is
 * TRIP_TIPS_POSTAL_ADDRESS (lib/trip-tips/postal.ts): printed when set,
 * left out while it is null.
 */
export function buildTip(key: TipKey, ctx: TipContext): BuiltTip {
  const builder = BUILDERS[key]
  if (!builder) throw new Error(`trip-tips: unknown tip "${String(key)}"`)
  const want = TIP_TRACK[key]
  const track = String(ctx?.track ?? '').toUpperCase()
  if (track !== want) throw new Error(`trip-tips: ${key} is a ${want} tip, not for track "${String(ctx?.track)}"`)
  const unsubscribeUrl = typeof ctx.unsubscribeUrl === 'string' ? ctx.unsubscribeUrl.trim() : ''
  if (!/^https:\/\/\S+$/.test(unsubscribeUrl)) throw new Error('trip-tips: an https unsubscribe link is required')
  return render(key, builder(ctx), unsubscribeUrl, clean(TRIP_TIPS_POSTAL_ADDRESS, 200))
}
