/**
 * WebMCP tools: what a visitor's in-browser agent (Gemini in Chrome and the
 * like) can do on mapltoursdr.com without scraping the screen.
 *
 * https://developer.chrome.com/docs/ai/webmcp. The page registers each tool
 * with `document.modelContext.registerTool`; the browser hands the agent the
 * name, description and JSON Schema, and calls `execute(input)` with a parsed
 * object. Whatever `execute` returns is serialised for the agent, and a THROWN
 * error reaches it only as "invocation failed", so every failure here is a
 * returned object with an `error` the agent can act on.
 *
 * Pure by design: the module knows nothing about React or the stores. Side
 * effects (cart writes, navigation) come in through `actions`, so the tools
 * are unit-tested with fakes and the component that registers them is thin.
 *
 * Rules the tools enforce, not merely describe:
 *   - Read tools are read-only (annotations.readOnlyHint) and touch nothing.
 *   - The two "start" tools put the ride or tour in the cart and open the
 *     checkout. They never pay. Payment is the traveller's own tap on the
 *     Stripe form, which needs a human gesture; consequentialHint tells the
 *     agent to confirm with the person before calling them. They also refuse
 *     to touch the cart while a Stripe confirm is in flight on the page.
 *   - Leg times are "YYYY-MM-DDTHH:MM" Dominican Republic wall clock, validated
 *     to that shape and judged against the 12-hour rule as a fixed instant, so
 *     the answer is the same in Tokyo, Berlin and Santo Domingo. The checkout view
 *     avoids isPickupBookable in the browser for the same reason.
 *   - A one-way carries only the legs its direction allows. Fields for the
 *     other leg are an error, never silently stored: the server refuses such
 *     a cart and the form cannot show the stray field.
 *   - Prices come from the same buildQuote / tourPrice the checkout uses.
 *   - Descriptions stay under 500 characters and outputs compact, per
 *     Chrome's prompt-injection guidance; agent input is echoed back only
 *     after validation, and clipped.
 */
import { AIRPORTS, AIRPORT_CODES, isAirportCode, type AirportCode } from './airports'
import { LOCAL_OFFSET_MS, CONTACT_EMAIL } from './region'
import {
  DESTINATIONS,
  MAX_TRANSFER_PASSENGERS,
  ZONES,
  buildQuote,
  getDestination,
  getTransferPrice,
  searchDestinations,
  type TransferDestination,
  type TransferQuote,
  type TransferTripType,
  type TransferZone,
  pickupLeadMinFor,
  reopensAhead,
  zonePickupLeadMin,
} from './airport-transfers'
import {
  MIN_LEAD_TIME_HOURS,
  MIN_PICKUP_LEAD_MIN,
  earliestBookableExperienceDate,
  isExperienceDateBookable,
  isPickupBookable,
  leadTimeCutoff,
  leadWords,
} from './booking-window'
import type { CartItem } from './cart'
import { fitTourToDay, type DayContext } from './day-route'
import { flightFitsPickup } from './ride-times'
import {
  experiences,
  getExperienceBySlug,
  getSlug,
  perTravelerPrice,
  placeLabel,
  priceUnitLabel,
  tourPrice,
  isZonePriced,
  isPerPersonByArea,
  zonePrices,
  zoneSells,
  zonesSold,
  soldFromPhrase,
  type Experience,
  type TourPricing,
} from './experiences'
import { isTourPaused, pausedLine, pauseNotice } from './tour-pause'
import { CANCELLATION_SUMMARY } from './refund-pricing'
import { TOUR_ZONE_LABEL, type TourZone } from './tour-zones'
import { inTownOffTheCard, OUT_OF_AREA, pickupNeedsArea, zoneFromPlaceText, zoneOfPickup } from './tour-zone-of'
import { pickupPlaceName } from './area-pickups'
import { PAYMENT_METHODS } from './payment-methods'

export interface WebMcpTool {
  name: string
  description: string
  inputSchema: Record<string, unknown>
  annotations: { readOnlyHint?: boolean; consequentialHint?: boolean; untrustedContentHint?: boolean }
  execute: (input: Record<string, unknown>) => Promise<Record<string, unknown>>
}

/** What happened when a tour was put in the cart. The store can refuse or evict. */
export interface AddTourResult {
  added: boolean
  /** Why the store refused, in words the agent can relay. */
  reason?: string
  /** Titles evicted to make room: a package replaces single tours and vice versa. */
  replaced?: string[]
  /** Other tours still in the cart, which now share this date and party size. */
  sharedWith?: string[]
}

/** Side effects the tools may cause, supplied by the component (or a test). */
export interface WebMcpActions {
  addTransferQuote: (quote: TransferQuote, opts: { fromAirport: boolean }) => string
  /** `departureFlightAt`: when the flight home departs, kept with the ride for the booking's record (lib/ride-times). */
  updateTransferItem: (id: string, patch: { arrivalAt?: string; arrivalFlight?: string; departureAt?: string; departureFlight?: string; departureFlightAt?: string }) => void
  addTour: (exp: Experience, guests: number, date?: string, pickupHotel?: string) => AddTourResult
  navigate: (path: string) => void
  /** Called just before a consequential tool opens checkout, so the
   *  booking can be attributed to the agent (see markAgentAttribution). */
  onBookingStarted?: (tool: 'start_transfer_booking' | 'start_tour_booking') => void
  /** True while stripe.confirmPayment is in flight on this page (lib/payment-lock). */
  paymentInFlight?: () => boolean
  /** Absolute origin for links in results, e.g. https://mapltoursdr.com */
  origin: string
  now?: () => Date
}

/* ── The slice of the cart store the tour tools need ─────────────────────── */

export interface TourCartLike {
  items: CartItem[]
  stops: DayContext['stops']
  isInCart: (id: number) => boolean
  conflictsInCart: (exp: Experience) => CartItem[]
  addItem: (exp: Experience) => void
  updateTravelers: (id: number, travelers: number) => void
  updateDate: (id: number, date: string) => void
  setPickup: (location: string) => void
  setDropoff: (location: string) => void
  /** The real store has both; a test double may leave them out. */
  setPickupArea?: (area: string) => void
  setPickupZone?: (zone: TourZone | null) => void
}

/**
 * Put a tour in the cart through the real store and report what happened.
 *
 * addItem() is silent by design: it evicts the other kind (a day is one
 * package or self-built single tours), evicts packages that overlap, and
 * refuses a tour too far from the day's others to drive between, or one the
 * day has no room for (eight hours, the drives between tours included). An agent
 * that is not told about those reports a checkout that does not contain what
 * the traveller asked for. The date and party size go on EVERY line because
 * checkout treats the cart as one day with one party and applies the first
 * line's values to all of them.
 */
export function addTourToCart(
  getState: () => TourCartLike,
  exp: Experience,
  guests: number,
  date?: string,
  pickupHotel?: string,
): AddTourResult {
  const s = getState()
  // Not taking bookings (lib/tour-pause): said, never added.
  if (isTourPaused(exp.id)) return { added: false, reason: pausedLine(exp.title) }
  const already = s.isInCart(exp.id)
  const evicted = already ? [] : s.conflictsInCart(exp)
  if (!already) {
    const evictedIds = new Set(evicted.map((i) => i.id))
    const kept = s.items.filter((i) => !evictedIds.has(i.id))
    const fit = fitTourToDay(exp, { items: kept, stops: s.stops })
    if (!fit.allowed) {
      return { added: false, reason: fit.reason ?? `${exp.title} does not fit in the same day as the tours already in the cart.` }
    }
    s.addItem(exp)
    if (!getState().isInCart(exp.id)) return { added: false, reason: `${exp.title} could not be added to the day already in the cart.` }
  }
  const after = getState()
  for (const i of after.items) {
    after.updateTravelers(i.id, guests)
    if (date) after.updateDate(i.id, date)
  }
  // A hotel on our lists by the words a traveller used ("Viva Tangerine"), spelled as the list spells it, so checkout
  // shows it as chosen (lib/area-pickups pickupPlaceName); anything it cannot place stays as typed.
  const pickup = pickupHotel ? pickupPlaceName(pickupHotel) : ''
  if (pickup) {
    after.setPickup(pickup)
    after.setDropoff(pickup)
    // A place no list knows ("a villa in Bávaro") opens checkout with its
    // area already chosen from the words in it, the area this tool's quote
    // used; the guest can change it there.
    const area = pickupNeedsArea(pickup) ? zoneFromPlaceText(pickup) ?? '' : ''
    after.setPickupArea?.(area)
    after.setPickupZone?.(zoneOfPickup(pickup, area))
  }
  const sharedWith = getState().items.filter((i) => i.id !== exp.id).map((i) => i.title)
  return { added: true, replaced: evicted.map((i) => i.title), sharedWith }
}

/* ── Input parsing ───────────────────────────────────────────────────────── */

type Input = Record<string, unknown>
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
const num = (v: unknown, fallback: number) => {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN
  return Number.isFinite(n) ? n : fallback
}
/** Agent text is never echoed back whole; it can be arbitrarily long. */
const clip = (s: string, n = 60) => (s.length > n ? `${s.slice(0, n)}...` : s)
/** "1 guest", "3 guests": a count with its noun (the tools said "total for 1 guests" until Dec 12 2026). */
const guestsWord = (n: number) => `${n} ${n === 1 ? 'guest' : 'guests'}`
const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']
/**
 * Party sizes a tour is booked online for, as the checkout server takes them (lib/checkout-pricing): a bigger group
 * is priced by email. lib/agent/booking-link reads it from here.
 */
export const MAX_TOUR_GUESTS = 12
/** A ride for more than the vehicle seats: said by the tool, never left to a schema check that only says "must be <= 7". */
export const BIG_PARTY_RIDE = `Parties of ${MAX_TRANSFER_PASSENGERS + 1} or more are quoted by email at ${CONTACT_EMAIL}.`
const BIG_PARTY_TOUR = `Tours are booked online for 1 to ${MAX_TOUR_GUESTS} guests. For a group of ${MAX_TOUR_GUESTS + 1} or more, email ${CONTACT_EMAIL} for a price.`
/**
 * Text past `max` characters stops at its last full sentence, never mid-word: get_tour cut a tour's write-up at 400
 * characters until Dec 12 2026, and an assistant read "The park has lockers for your thin".
 */
export function sentencesUpTo(text: string, max: number): string {
  if (text.length <= max) return text
  const cut = text.slice(0, max)
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '))
  return end > 0 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(' '))}...`
}
const norm = (v: unknown) => str(v).toLowerCase().replace(/[\s-]+/g, '_')
/**
 * Lower case with the accents taken off, "Higüey" as "higuey": people type
 * the Dominican names without them (Samana, El Limon, Bavaro), and every
 * comparison of a traveller's text goes through here. Deleting the accented
 * letter instead ("higey") made "Higuey" find nothing.
 */
const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const squash = (s: string) => fold(s).replace(/[^a-z0-9]/g, '')
const STOP_WORDS = new Set(['tour', 'tours', 'trip', 'trips', 'package', 'packages', 'day', 'the', 'and', 'with', 'for', 'from', 'near', 'dominican', 'republic', 'dr'])
/**
 * Words travellers type for what the tours' own text says another way: the cable car by its Spanish name (the
 * Teleférico), a zip line as one word.
 */
const SYNONYMS: Record<string, string[]> = { teleferico: ['cable', 'car'], zipline: ['zip', 'line'], ziplines: ['zip', 'line'], ziplining: ['zip', 'line'] }
/** Content words of a query: accents and punctuation off, stop words out, synonyms in the tours' own words. */
const words = (s: string) =>
  fold(s).split(/\s+/).map((w) => w.replace(/[^a-z0-9']/g, '')).flatMap((w) => SYNONYMS[w] ?? [w]).filter((w) => w.length > 2 && !STOP_WORDS.has(w))

/** null when absent, 'invalid' when not one of the documented values. */
export function tripTypeOf(v: unknown): TransferTripType | null | 'invalid' {
  const s = norm(v)
  if (!s) return null
  if (s === 'round_trip' || s === 'roundtrip' || s === 'return') return 'round_trip'
  if (s === 'one_way' || s === 'oneway' || s === 'single') return 'one_way'
  return 'invalid'
}
type Direction = 'airport_to_hotel' | 'hotel_to_airport'
export function directionOf(v: unknown): Direction | null | 'invalid' {
  const s = norm(v)
  if (!s) return null
  if (s === 'airport_to_hotel' || s === 'hotel_to_airport') return s
  return 'invalid'
}
export const flightNo = (v: unknown) => str(v).toUpperCase().replace(/\s+/g, '').slice(0, 10)

export const LEG_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/
/**
 * A leg time is "YYYY-MM-DDTHH:MM" on the Dominican Republic wall clock and nothing
 * else. Anything looser is a real hazard, not pedantry: a date-only value
 * parses as midnight and books a driver to the airport at 00:00, and a "Z"
 * or offset suffix shifts the stored pickup by hours.
 */
export function legTime(field: string, v: unknown): { value?: string; error?: string } {
  const s = str(v)
  if (!s) return {}
  if (!LEG_TIME.test(s)) {
    return { error: `${field} must be "YYYY-MM-DDTHH:MM" Dominican Republic time, no seconds or timezone suffix, e.g. 2026-10-10T14:30` }
  }
  const ms = Date.parse(`${s}:00Z`)
  if (Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 16) !== s) return { error: `${field} is not a real date and time: ${s}` }
  return { value: s }
}
/**
 * Judge a local wall-clock time against the 12-hour rule as a fixed
 * instant. isPickupBookable parses what it is given and then shifts by
 * the local offset (UTC-4); a bare "YYYY-MM-DDTHH:MM" would parse in the BROWSER'S
 * zone, so the same input would be bookable in Los Angeles and refused in
 * Berlin. With the Z the parse is the same everywhere.
 */
export const legBookable = (wallClock: string, now: Date) => isPickupBookable(`${wallClock}:00Z`, now)
/** Earliest bookable moment as the local wall clock (UTC-4, no DST). */
const earliestLocal = (now: Date) => new Date(leadTimeCutoff(now).getTime() - LOCAL_OFFSET_MS).toISOString().slice(0, 16)
const shiftWallClock = (wallClock: string, minutes: number) => new Date(Date.parse(`${wallClock}:00Z`) + minutes * 60_000).toISOString().slice(0, 16)
/** The longest pickup lead on the card: the hotel farthest from its airport. */
const LONGEST_PICKUP_LEAD_MIN = Math.max(MIN_PICKUP_LEAD_MIN, ...(Object.keys(ZONES) as TransferZone[]).map((z) => zonePickupLeadMin(z)))
/**
 * The pickup rule for the flight home, in words: the shortest lead, more for
 * a hotel far from its airport. A zone is an airport and an area, so one area
 * has a different lead from each airport; listing them all named areas twice
 * with two leads and ran past 1,200 characters (Dec 2026). The rule points to
 * the tools that give one hotel's own instead. Read from the zones
 * (lib/airport-transfers zonePickupLeadMin), never typed.
 */
export const PICKUP_RULE = `hotel pickup for the flight home is ${leadWords(MIN_PICKUP_LEAD_MIN)} before the flight departs, or more for a hotel far from its airport (up to ${leadWords(LONGEST_PICKUP_LEAD_MIN)}); check_transfer_timing with a destination, or get_transfer_quote, gives that hotel's own pickup time`
/** The same rule for one hotel. */
export const pickupRuleFor = (d: { id: string; name: string }) =>
  `hotel pickup for the flight home from ${d.name} is ${leadWords(pickupLeadMinFor(d.id))} before the flight departs`
const PAYMENT_BUSY = 'A payment is being confirmed on this page. Wait for it to finish before changing the cart.'

/* ── Transfers ───────────────────────────────────────────────────────────── */

/** "Puerto Plata (POP), Santiago (STI), Santo Domingo (SDQ) or Punta Cana (PUJ)": the airports, read from lib/airports. */
const AIRPORTS_OR = ((xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]}`))(AIRPORT_CODES.map((c) => `${AIRPORTS[c].city} (${c})`))
/** "Puerto Plata city, Playa Dorada, Cofresí, Maimón, Sosúa and Cabarete": each ride area once, read from the card. */
const NORTH_COAST_AREAS = ((xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`))(Array.from(new Set(Object.values(ZONES).map((z) => z.label.split(' & ')[0]))))

// The towns guests name that are on no ride area and in no tour region
// (OUT_OF_AREA) live in lib/tour-zone-of since Dec 12 2026, so the checkout
// refuses the same places these tools do.
const outOfAreaHint = `Places off the rate card (anywhere outside ${NORTH_COAST_AREAS}, such as Punta Cana, Santo Domingo or Samaná) are quoted by email at ${CONTACT_EMAIL} and cannot be booked online.`
/**
 * The traveller named a town off the card, and no hotel found carries every
 * word they typed: what the typo-tolerant search found are look-alikes
 * ("Nagua" is not Zoëtry Agua, "Bani" not Bali Hai), so the answer is the
 * email, never a hotel in another town.
 */
function offTheCard(q: string, found: TransferDestination[]): boolean {
  const text = fold(q)
  if (!OUT_OF_AREA.test(text)) return false
  const typed = text.split(/[^a-z0-9]+/).filter((w) => w.length > 2)
  return !found.some((d) => {
    const hay = fold(`${d.name} ${d.parish} ${ZONES[d.zone].label}`)
    return typed.every((w) => hay.includes(w))
  })
}

type Candidate = { id: string; name: string; area: string; airport: AirportCode }
const candidate = (d: TransferDestination): Candidate => ({ id: d.id, name: d.name, area: ZONES[d.zone].label, airport: d.airport })
/** An area's "Other hotel or villa" row: its name is always that and the area, so it is left out. */
type Fallback = { id: string; area: string; airport: AirportCode }

/**
 * When nothing matches: the "Other hotel or villa" rows, each naming its
 * airport. Every area the airport given serves; without an airport, the area
 * nearest each one, and the tip says to give airport for the rest (every row
 * from every airport is 45, and pairs share a name). An area the traveller
 * named comes first: "Casa Linda Sosua" is no hotel on the card, but it is in
 * Sosúa, whose row prices it (Dec 12 2026: it came back as one of six areas).
 */
function areaFallbacks(airport?: AirportCode, named?: string | null): Fallback[] {
  const others = DESTINATIONS.filter((d) => d.id.endsWith('-other'))
  const first = named ? others.filter((d) => d.area === named && (!airport || d.airport === airport)) : []
  const rest = airport
    ? others.filter((d) => d.airport === airport)
    : AIRPORT_CODES.flatMap((code) => {
        const nearest = others
          .filter((d) => d.airport === code)
          .reduce<TransferDestination | null>((best, d) => (!best || ZONES[d.zone].driveMaxMin < ZONES[best.zone].driveMaxMin ? d : best), null)
        return nearest ? [nearest] : []
      })
  return [...first, ...rest.filter((d) => !first.includes(d))].map((d) => ({ id: d.id, area: ZONES[d.zone].label, airport: d.airport }))
}
const noMatchTip = (airport?: AirportCode, named?: string | null) =>
  named
    ? `It names ${AREA_LABEL[named]}: use that area's "Other hotel or villa" id (first below), priced like every hotel there; the traveller gives the address at checkout.${airport ? '' : ' Each id is from one airport; give airport for one.'}`
    : `Try the town name, or use the "Other hotel or villa" id for the area; the fare is set by area.${airport ? '' : ' Give airport for all its areas.'}`

/** Each ride area's name as guests read it ("Sosúa", "Cofresí & Costambar"), by its key. */
const AREA_LABEL: Record<string, string> = Object.fromEntries(Object.values(ZONES).map((z) => [z.area, z.label]))
/**
 * Each ride area's own words, read from its label: "Cofresí & Costambar" is cofresi and costambar, "Puerto Plata city"
 * is puerto plata. Folded, as a traveller's text is.
 */
const AREA_PHRASES: Array<[string, string[]]> = Object.entries(AREA_LABEL).map(([area, label]) => [
  area,
  label.split(' & ').map((p) => fold(p).replace(/[^a-z0-9]+/g, ' ').replace(/\bcity\b/, '').trim()),
])
/** The province every area is in: named beside an area, it says nothing about which. */
const PROVINCES = new Set(Object.values(ZONES).map((z) => fold(z.province)))
/**
 * The one ride area a traveller's words name, or null: "Casa Linda Sosua" is Sosúa, "a villa in Playa Dorada, Puerto
 * Plata" is Playa Dorada (Puerto Plata is also the province of every area), two areas named is neither.
 */
export function areaNamedIn(text: string): string | null {
  const t = ` ${fold(text).replace(/[^a-z0-9]+/g, ' ')} `
  const hits = AREA_PHRASES.filter(([, phrases]) => phrases.some((p) => p && t.includes(` ${p} `))).map(([area]) => area)
  const specific = hits.length > 1 ? hits.filter((a) => !AREA_PHRASES.find(([x]) => x === a)![1].every((p) => PROVINCES.has(p))) : hits
  return specific.length === 1 ? specific[0] : null
}

/** The airport an agent named: undefined when absent, 'invalid' for anything but our airport codes (lib/airports). */
function airportOf(v: unknown): AirportCode | undefined | 'invalid' {
  const s = str(v).toUpperCase()
  if (!s) return undefined
  return isAirportCode(s) ? s : 'invalid'
}
const AIRPORT_ERROR = `airport must be one of ${AIRPORT_CODES.join(', ')}`
/** The airport field of the tools that take a destination. */
const AIRPORT_FIELD = { type: 'string', enum: [...AIRPORT_CODES], description: 'The airport the flight lands at (or leaves from). Needed with a hotel name sold from more than one airport' }
/** One hotel, or one area's "Other hotel or villa", whichever airport its row is from. */
const placeOf = (d: TransferDestination) => d.hotelId ?? `other:${d.area}`
/**
 * The same hotel sold from several airports: which airport is the traveller's
 * to say, so each airport's id and fare (1 to 4 passengers) comes back and
 * nothing is booked from a guess. The first row was the home airport's, so a
 * traveller landing at another airport was quoted the home airport's ride (Dec 5 2026).
 */
function eachAirport(ds: TransferDestination[]) {
  return {
    error: `${ds[0].name} is on the rate card from ${ds.length} airports (${ds.map((d) => d.airport).join(', ')}). Call again with the id for the airport the traveller flies into, or give airport.`,
    matches: ds.map((d) => ({ ...candidate(d), oneWayUsd: getTransferPrice(d.id, 'one_way'), roundTripUsd: getTransferPrice(d.id, 'round_trip') })),
  }
}

/** "listed as closed until Q1 2027"; dropped once that date is behind us (reopensAhead). */
function closedUntil(dest: TransferDestination | undefined, now: Date): { closedUntil?: string } {
  const s = reopensAhead(dest?.reopens, now)
  if (!s) return {}
  return { closedUntil: `listed as closed until ${s}; confirm with the hotel before booking` }
}

/**
 * A destination by id, or the best name match, from the airport given when
 * there is one; ambiguity is returned, never guessed, and that includes one
 * hotel sold from several airports.
 */
export function resolveDestination(raw: unknown, airportRaw?: unknown):
  | { dest: TransferDestination }
  | { error: string; matches?: Candidate[]; fallbacks?: Fallback[] } {
  const q = str(raw)
  if (!q) return { error: 'destination is required: a hotel or villa name, or an id from find_transfer_destination.' }
  const airport = airportOf(airportRaw)
  if (airport === 'invalid') return { error: AIRPORT_ERROR }
  const byId = getDestination(q)
  if (byId) {
    if (!airport || byId.airport === airport) return { dest: byId }
    // The id names one airport and airport another: say so, never pick one.
    const twin = DESTINATIONS.find((d) => placeOf(d) === placeOf(byId) && d.airport === airport)
    return { error: `${byId.id} is the ride from ${byId.airport}, not ${airport}. ${twin ? `From ${airport} the id is ${twin.id}.` : `${byId.name} is not on the rate card from ${airport}.`}` }
  }
  // A name as the card writes it, accents or not: one ride, or one hotel from several airports.
  const named = DESTINATIONS.filter((d) => fold(d.name) === fold(q))
  if (named.length) {
    const here = airport ? named.filter((d) => d.airport === airport) : named
    if (here.length === 1) return { dest: here[0] }
    if (here.length > 1) return eachAirport(here)
    return { error: `${named[0].name} is not on the rate card from ${airport}; it is from ${named.map((d) => d.airport).join(', ')}.`, matches: named.map(candidate) }
  }
  const results = searchDestinations(q, 6, airport)
  if (offTheCard(q, results)) return { error: `No hotel matches "${clip(q)}". ${outOfAreaHint}` }
  if (results.length === 0) {
    const named = areaNamedIn(q)
    return { error: `No hotel matches "${clip(q)}". ${noMatchTip(airport, named)}`, fallbacks: areaFallbacks(airport, named) }
  }
  const qWords = fold(q).split(/\s+/).filter((w) => w.length > 2)
  const strong = results.filter((d) => qWords.every((w) => fold(d.name).includes(w)))
  if (strong.length === 1) return { dest: strong[0] }
  if (strong.length > 1 && strong.every((d) => placeOf(d) === placeOf(strong[0]))) return eachAirport(strong)
  if (results.length === 1) return { dest: results[0] }
  if (results.every((d) => placeOf(d) === placeOf(results[0]))) return eachAirport(results)
  return {
    error: `"${clip(q)}" matches ${results.length} places; call again with one of these ids or exact names.`,
    matches: results.map(candidate),
  }
}

/**
 * What a round trip saves for this party against two one-way rides, worked from the two prices checkout charges.
 * The quote said "10% off two one-ways" until Dec 12 2026, the rate card's rule before rounding: from Puerto Plata a
 * round trip is $108 against two one-ways at $61, a saving of $14, 11.5%.
 */
export function roundTripSaving(destinationId: string, passengers: number): { oneWayUsd: number; roundTripUsd: number; roundTripSavesUsd: number; roundTripSavesPercent: number } | null {
  const oneWayUsd = getTransferPrice(destinationId, 'one_way', passengers)
  const roundTripUsd = getTransferPrice(destinationId, 'round_trip', passengers)
  if (oneWayUsd == null || roundTripUsd == null) return null
  return { oneWayUsd, roundTripUsd, roundTripSavesUsd: 2 * oneWayUsd - roundTripUsd, roundTripSavesPercent: Math.round((1 - roundTripUsd / (2 * oneWayUsd)) * 1000) / 10 }
}

function describeQuote(q: TransferQuote, fromAirport: boolean, origin: string, now: Date) {
  const dest = getDestination(q.destinationId)
  return {
    destination: q.destinationName,
    area: q.zoneLabel,
    airport: `${AIRPORTS[q.airport].name} (${q.airport})`,
    driveTimeFromAirport: q.zoneDuration,
    tripType: q.tripType,
    direction: q.tripType === 'round_trip' ? 'airport_to_hotel_and_back' : fromAirport ? 'airport_to_hotel' : 'hotel_to_airport',
    passengers: q.passengers,
    priceUsd: q.priceUsd,
    priceCovers: q.passengers <= 4 ? 'the whole vehicle for up to 4 passengers, all-in, nothing added at checkout' : `all ${q.passengers} passengers in one vehicle, all-in, nothing added at checkout`,
    ...roundTripSaving(q.destinationId, q.passengers),
    includes: ['private driver', 'meet and greet at the airport arrivals with a name sign', 'flight tracking', 'driver name, vehicle and plate sent before pickup'],
    bookingNotice: `pickups need ${MIN_LEAD_TIME_HOURS} hours' notice`,
    departurePickupGuide: `${pickupRuleFor({ id: q.destinationId, name: q.destinationName })}; give start_transfer_booking departure_flight_at and it works the pickup out`,
    cancellation: CANCELLATION_SUMMARY.short,
    ...closedUntil(dest, now),
    // The hotel's own page (its fares, the drive, the quote card). Not the booking link: that is the connector's bookingUrl.
    pageUrl: `${origin}/transfers/${q.destinationId}`,
  }
}

/** Which legs a ride has, from the STATED direction alone (mirrors lib/transfer-legs on the server). */
export function legsFor(tripType: TransferTripType, fromAirport: boolean) {
  return {
    hasArrivalLeg: tripType === 'round_trip' || fromAirport,
    hasDepartureLeg: tripType === 'round_trip' || !fromAirport,
  }
}

/* ── Tours ───────────────────────────────────────────────────────────────── */

/**
 * What a tour's price covers, and where it picks up when that is one region:
 * "per person, pickup in Puerto Plata, Sosúa & Cabarete", or "up to 2 people,
 * pickup in ..." for a tour priced for the party. Only a card sold from several
 * regions is "priced by pickup area"; a tour sold from one has one price, and
 * nobody staying elsewhere can book it online.
 */
function priceUnitOf(p: TourPricing): string {
  const sold = zonesSold(p)
  if (sold.length === 1) return `${priceUnitLabel(p)}, pickup in ${TOUR_ZONE_LABEL[sold[0]]}`
  return isZonePriced(p) ? `${priceUnitLabel(p)}, priced by pickup area` : priceUnitLabel(p)
}

/** The smallest party a tour runs for: 1 when it names none. */
const minGuestsOf = (exp: Pick<Experience, 'minGuests'>) => Math.max(1, exp.minGuests ?? 1)
/**
 * "This tour runs for two or more guests.": what an assistant tells a smaller party, as the tour's page says it ("For
 * two or more guests."). Said, never enforced: whether a smaller party is refused, charged for two or booked as it is
 * stays the owner's decision (lib/experiences minGuests), and checkout takes it as it always has.
 */
export const minGuestsNote = (exp: Pick<Experience, 'minGuests'>) => `This tour runs for ${NUMBER_WORDS[minGuestsOf(exp)] ?? minGuestsOf(exp)} or more guests.`

/**
 * A row of list_tours: enough to choose from and to cite, without a second call. A tour sold from one region carries
 * that region in priceUnit instead of an area: where it goes is in its title, and get_tour has the rest. Only a
 * package says its kind. Since Dec 12 2026 each row also says what the tour is (summary), that it is private, the
 * smallest party it runs for, its ages and its page.
 */
export function tourRow(exp: Experience, origin: string) {
  const oneRegion = zonesSold(exp.pricing).length === 1
  return {
    slug: getSlug(exp),
    title: exp.title,
    ...(exp.kind === 'package' ? { kind: 'package' as const } : {}),
    ...(oneRegion ? {} : { area: placeLabel(exp) }),
    summary: exp.description,
    category: exp.category,
    duration: exp.duration,
    fromPriceUsd: exp.price,
    priceUnit: priceUnitOf(exp.pricing),
    minGuests: minGuestsOf(exp),
    ages: exp.ages ?? null,
    private: true,
    url: `${origin}/experience/${getSlug(exp)}`,
  }
}

/** One tour in full, for get_tour and start_tour_booking. */
function tourSummary(exp: Experience, origin: string) {
  return {
    slug: getSlug(exp),
    title: exp.title,
    kind: exp.kind === 'package' ? 'package' : 'single',
    area: placeLabel(exp),
    category: exp.category,
    duration: exp.duration,
    fromPriceUsd: exp.price,
    priceUnit: priceUnitOf(exp.pricing),
    minGuests: minGuestsOf(exp),
    private: true,
    url: `${origin}/experience/${getSlug(exp)}`,
  }
}

/**
 * The one number the traveller pays for this party, and what it covers. A
 * tour priced by where the traveller is staying is quoted for their area when
 * the pickup names one; otherwise every area's price is listed and priceUsd is
 * only the lowest, said so in so many words.
 */
/** The agent's sentence when a tour priced by area is not booked online from the traveller's area. */
function notSoldForAgent(exp: Experience, zone: TourZone): string {
  return `${exp.title} is not booked online for a pickup in ${TOUR_ZONE_LABEL[zone]}; online it is booked only for pickups ${soldFromPhrase(exp.pricing)}. The traveller can write to ${CONTACT_EMAIL} for a price, or offer another tour from list_tours.`
}
/** The agent's sentence when the pickup is in no tour region at all (Punta Cana, Santo Domingo...). */
function notBookedThereForAgent(exp: Experience): string {
  return `${exp.title} is not booked online for a pickup there; online it is booked only for pickups ${soldFromPhrase(exp.pricing)}. The traveller can write to ${CONTACT_EMAIL} for a price.`
}

function priceForParty(exp: Experience, guests: number, zone: TourZone | null = null, pickup = '') {
  const p = exp.pricing
  const pickupGiven = !!pickup.trim()
  const party = guestsWord(guests)
  // A pickup in a town off the card (Punta Cana, Santo Domingo...) is in no tour region; a name we cannot place
  // (a villa) may well be in one, and checkout asks the traveller which area it is in.
  const pickupOffCard = pickupGiven && inTownOffTheCard(pickup)
  if (isZonePriced(p)) {
    // The traveller's area is known and the tour is not booked from it: no
    // price to quote them (a tour from outside its pickup region).
    if (zone && !zoneSells(p, zone)) {
      return { guests, pickupArea: TOUR_ZONE_LABEL[zone], bookableOnline: false, covers: notSoldForAgent(exp, zone) }
    }
    if (zone && zoneSells(p, zone)) {
      return { guests, pickupArea: TOUR_ZONE_LABEL[zone], priceUsd: tourPrice(p, guests, zone), covers: `total for ${party} picked up in ${TOUR_ZONE_LABEL[zone]}; this tour is priced ${isPerPersonByArea(p) ? 'per person, ' : ''}by pickup area` }
    }
    // A pickup in a town off the card (Santiago, Santo Domingo, Punta Cana...) is in no tour region: checkout refuses
    // every tour priced by area for it, so there is no price to quote, only where the tour IS booked from.
    if (!zone && pickupOffCard) {
      return { guests, bookableOnline: false, covers: notBookedThereForAgent(exp) }
    }
    // Sold from one region only (every tour on this site): that region's price is THE price, not a "from".
    const only = zonesSold(p)
    if (!zone && only.length === 1) {
      const where = pickupGiven
        ? 'the pickup names no area we know, so checkout asks the traveller which area it is in; outside this region it is not booked online'
        : 'staying elsewhere it is not booked online (give pickup_hotel to check)'
      return { guests, pickupArea: TOUR_ZONE_LABEL[only[0]], priceUsd: tourPrice(p, guests, only[0]), covers: `total for ${party} picked up in ${TOUR_ZONE_LABEL[only[0]]}, the only region it picks up in; ${where}` }
    }
    return {
      guests,
      priceUsd: tourPrice(p, guests),
      priceIsFrom: true,
      covers: `priced by where the traveller is staying; priceUsd is the lowest area's price. Quote the price for their area from pricesByArea${zone ? '' : ', or give pickup_hotel'}`,
      pricesByArea: zonePrices(p, guests).map((x) => ({ area: TOUR_ZONE_LABEL[x.zone], priceUsd: x.price })),
    }
  }
  const total = tourPrice(p, guests)
  const per = perTravelerPrice(p, guests)
  const covers =
    p.mode === 'group'
      ? guests > p.tierMax
        ? `total for ${party}: the flat rate covers up to ${p.tierMax}, extra guests at a per-person rate`
        : `total for ${party}, a flat rate that covers up to ${p.tierMax}`
      : `total for ${party}`
  return { guests, priceUsd: total, covers, ...(per !== null ? { perGuestUsd: per } : {}) }
}

/** The tours an agent may offer: the catalogue less any paused one (lib/tour-pause). */
const onSale = experiences.filter((e) => !isTourPaused(e.id))

/** What a tour's words are searched in: its title, description, tags and category, folded. */
const tourText = (e: Experience) => fold(`${e.title} ${e.description} ${e.tags.join(' ')} ${e.category}`)

/** A tour an assistant can offer instead: enough to name it, price it and link it. */
interface TourLink { slug: string; title: string; url: string; fromPriceUsd: number; priceUnit: string }
const tourLink = (e: Experience, origin: string): TourLink => ({ slug: getSlug(e), title: e.title, url: `${origin}/experience/${getSlug(e)}`, fromPriceUsd: e.price, priceUnit: priceUnitOf(e.pricing) })

/**
 * Why paused tours are off sale and what is on sale instead (lib/tour-pause PAUSE_NOTICE), in one sentence an
 * assistant can pass on: "Cable Car to Mount Isabel de Torres is not taking bookings right now. Puerto Plata's cable
 * car is closed for a rebuild, with reopening planned for early 2028." and the alternatives to offer.
 */
function pausedNotice(tours: Experience[], origin: string): { notice: string; alternatives: TourLink[] } {
  const titles = tours.map((e) => e.title)
  const lead = titles.length === 1 ? pausedLine(titles[0]) : `${titles.slice(0, -1).join(', ')} and ${titles[titles.length - 1]} are not taking bookings right now.`
  const notices = tours.map((e) => pauseNotice(e.id)).filter((n): n is NonNullable<typeof n> => !!n)
  const reasons = Array.from(new Set(notices.map((n) => n.reason)))
  const alternatives = Array.from(new Set(notices.map((n) => n.instead)))
    .map((id) => onSale.find((e) => e.id === id))
    .filter((e): e is Experience => !!e)
    .map((e) => tourLink(e, origin))
  return { notice: [lead, ...reasons].join(' '), alternatives }
}

/** A paused tour asked for by name: an error (nothing to book) that says why, and what to offer instead. */
function pausedAnswer(tours: Experience[], origin: string): { error: string; alternatives?: TourLink[] } {
  const { notice, alternatives } = pausedNotice(tours, origin)
  if (!alternatives.length) return { error: `${notice} Offer the traveller another tour from list_tours.` }
  return { error: `${notice} Offer the traveller ${alternatives.map((a) => a.title).join(' or ')} instead (alternatives), or another tour from list_tours.`, alternatives }
}

type TourAnswer = { exp: Experience } | { error: string; matches?: { slug: string; title: string }[]; alternatives?: TourLink[] }

function resolveTour(raw: unknown, origin: string): TourAnswer {
  const q = str(raw)
  if (!q) return { error: 'tour is required: a tour title or slug from list_tours.' }
  // Named exactly, a paused tour is said to be paused, with why and what to book instead; a search never finds one.
  const named = (e: Experience): TourAnswer => (isTourPaused(e.id) ? pausedAnswer([e], origin) : { exp: e })
  const bySlug = getExperienceBySlug(q.toLowerCase())
  if (bySlug) return named(bySlug)
  const exact = experiences.find((e) => fold(e.title) === fold(q))
  if (exact) return named(exact)
  const ws = words(q)
  if (ws.length === 0) return { error: `"${clip(q)}" is too general. Use list_tours to see the ${onSale.length} on offer.` }
  // "Higuey" has to find "Higüey" and "Ricks" "Rick's": match the folded title, spaced and squashed.
  const has = (e: Experience, w: string) => fold(e.title).includes(w) || squash(e.title).includes(squash(w))
  const hits = onSale.filter((e) => ws.every((w) => has(e, w)))
  if (hits.length === 1) return { exp: hits[0] }
  // "Cigars" is in three titles; the tour whose title STARTS with the query wins.
  const phrase = ws.join(' ')
  const starts = hits.filter((e) => fold(e.title).startsWith(phrase) || squash(e.title).startsWith(squash(phrase)))
  if (starts.length === 1) return { exp: starts[0] }
  // Every word in a paused tour and in no tour on sale ("cable car", "teleférico"): why it is paused, not "no tour matches".
  if (!hits.length) {
    const paused = experiences.filter((e) => isTourPaused(e.id) && ws.every((w) => tourText(e).includes(w)))
    if (paused.length) return pausedAnswer(paused, origin)
  }
  const loose = hits.length ? hits : onSale.filter((e) => ws.some((w) => has(e, w)))
  if (loose.length === 0) return { error: `No tour matches "${clip(q)}". Use list_tours to see the ${onSale.length} on offer.` }
  if (loose.length === 1) return { exp: loose[0] }
  return { error: `"${clip(q)}" matches ${loose.length} tours; call again with one slug.`, matches: loose.slice(0, 8).map((e) => ({ slug: getSlug(e), title: e.title })) }
}

/* ── The tools ───────────────────────────────────────────────────────────── */

const LIST_MAX = 12

export function buildWebMcpTools(actions: WebMcpActions): WebMcpTool[] {
  const now = actions.now ?? (() => new Date())
  const origin = actions.origin.replace(/\/$/, '')
  const busy = () => actions.paymentInFlight?.() === true

  /** A rate-card row as find_transfer_destination returns it: the id to quote with, its fare for 1 to 4 and its page. */
  const destinationRow = (d: TransferDestination, t: Date) => ({
    id: d.id,
    name: d.name,
    area: ZONES[d.zone].label,
    airport: d.airport,
    driveTimeFromAirport: ZONES[d.zone].duration,
    oneWayUsd: getTransferPrice(d.id, 'one_way'),
    roundTripUsd: getTransferPrice(d.id, 'round_trip'),
    url: `${origin}/transfers/${d.id}`,
    ...closedUntil(d, t),
  })

  const find_transfer_destination: WebMcpTool = {
    name: 'find_transfer_destination',
    description: `Find hotels and villas on the north coast (${NORTH_COAST_AREAS}) with a private ride from the airport the traveller lands at: ${AIRPORTS_OR}. Each id is one hotel from one airport; give airport for that airport's. Returns up to 8 matches, each with its id for get_transfer_quote, its fare for 1 to 4 and its page; when nothing matches, the "Other hotel or villa" ids, the area named first.`,
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Hotel, villa, resort or area name, e.g. "Viva Tangerine" or "Sosúa"' },
        airport: { type: 'string', enum: [...AIRPORT_CODES], description: 'The airport the flight lands at (or leaves from). Default: every airport' },
      },
      required: ['query'],
    },
    annotations: { readOnlyHint: true },
    execute: async (input: Input) => {
      const q = str(input.query)
      if (!q) return { error: 'query is required' }
      const airport = airportOf(input.airport)
      if (airport === 'invalid') return { error: AIRPORT_ERROR }
      const results = searchDestinations(q, 8, airport)
      if (offTheCard(q, results)) return { matches: [], hint: outOfAreaHint }
      const t = now()
      if (results.length === 0) {
        // No hotel by that name, but the words name an area ("Casa Linda Sosua"): its "Other hotel or villa" row is
        // the ride, priced like every hotel there.
        const named = areaNamedIn(q)
        if (named) {
          const rows = DESTINATIONS.filter((d) => d.id.endsWith('-other') && d.area === named && (!airport || d.airport === airport))
          return { matches: rows.map((d) => destinationRow(d, t)), hint: `No hotel named "${clip(q)}" is on our list. ${noMatchTip(airport, named).replace(' (first below)', '')}` }
        }
        return { matches: [], hint: `No match. ${noMatchTip(airport)}`, fallbacks: areaFallbacks(airport) }
      }
      return { matches: results.map((d) => destinationRow(d, t)) }
    },
  }

  const get_transfer_quote: WebMcpTool = {
    name: 'get_transfer_quote',
    description: `Exact all-in price in USD for a private airport transfer between a Dominican Republic airport and a hotel or villa (the destination id names both), per vehicle for up to 4 passengers (5 to ${MAX_TRANSFER_PASSENGERS} ride together at a party price this tool gives; ${MAX_TRANSFER_PASSENGERS + 1} or more are quoted by email at ${CONTACT_EMAIL}). Round trip or one way, either direction, with what a round trip saves. Also says how long before the flight home the hotel pickup should be. Use before start_transfer_booking. Read-only.`,
    inputSchema: {
      type: 'object',
      properties: {
        destination: { type: 'string', description: 'Hotel or villa name, or an id from find_transfer_destination' },
        airport: AIRPORT_FIELD,
        trip_type: { type: 'string', enum: ['round_trip', 'one_way'], description: 'Default round_trip (airport to hotel and back)' },
        // No maximum: a schema check answers 8 with only "must be <= 7"; the tool says where a big party goes.
        passengers: { type: 'integer', minimum: 1, description: `Number of passengers, 1 to ${MAX_TRANSFER_PASSENGERS} online (${MAX_TRANSFER_PASSENGERS + 1} or more are quoted by email). Default 2` },
        direction: { type: 'string', enum: ['airport_to_hotel', 'hotel_to_airport'], description: 'One-way only. Default airport_to_hotel' },
      },
      required: ['destination'],
    },
    annotations: { readOnlyHint: true },
    execute: async (input: Input) => {
      const r = resolveDestination(input.destination, input.airport)
      if ('error' in r) return r
      const tripType = tripTypeOf(input.trip_type) ?? 'round_trip'
      if (tripType === 'invalid') return { error: 'trip_type must be round_trip or one_way' }
      const passengers = Math.round(num(input.passengers, 2))
      if (passengers > MAX_TRANSFER_PASSENGERS) return { error: BIG_PARTY_RIDE }
      if (passengers < 1) return { error: `passengers must be between 1 and ${MAX_TRANSFER_PASSENGERS}` }
      const dir = directionOf(input.direction)
      if (dir === 'invalid') return { error: 'direction must be airport_to_hotel or hotel_to_airport' }
      const quote = buildQuote(r.dest.id, tripType, passengers)
      if (!quote) return { error: `This destination is quoted individually. Email ${CONTACT_EMAIL} with the dates.` }
      return describeQuote(quote, tripType === 'round_trip' || dir !== 'hotel_to_airport', origin, now())
    },
  }

  const check_transfer_timing: WebMcpTool = {
    name: 'check_transfer_timing',
    description: `Check whether a pickup can be booked online. Bookings need ${MIN_LEAD_TIME_HOURS} hours' notice in Dominican Republic time. Give arrival_at (flight lands) and, for the flight home, departure_at (hotel pickup) or departure_flight_at (flight departs; the pickup is worked out from it, for the hotel in destination), each as "YYYY-MM-DDTHH:MM" Dominican Republic time with no timezone suffix. Returns whether each leg is bookable and the earliest bookable time. Read-only.`,
    inputSchema: {
      type: 'object',
      properties: {
        arrival_at: { type: 'string', description: 'Flight arrival, "YYYY-MM-DDTHH:MM" Dominican Republic time' },
        departure_at: { type: 'string', description: 'Hotel pickup for the flight home, "YYYY-MM-DDTHH:MM" Dominican Republic time' },
        departure_flight_at: { type: 'string', description: `Flight home departs, "YYYY-MM-DDTHH:MM" Dominican Republic time; the hotel pickup is ${leadWords(MIN_PICKUP_LEAD_MIN)} earlier, or more from hotels far from their airport (give destination)` },
        destination: { type: 'string', description: 'Hotel or villa name, or id from find_transfer_destination: sets how early the pickup for departure_flight_at is' },
        airport: AIRPORT_FIELD,
      },
    },
    annotations: { readOnlyHint: true },
    execute: async (input: Input) => {
      const a = legTime('arrival_at', input.arrival_at)
      if (a.error) return { error: a.error }
      const d = legTime('departure_at', input.departure_at)
      if (d.error) return { error: d.error }
      const f = legTime('departure_flight_at', input.departure_flight_at)
      if (f.error) return { error: f.error }
      // The hotel sets how early the pickup is (pickupLeadMinFor), from its
      // airport. Without one, the general rule.
      let dest: TransferDestination | null = null
      if (f.value && input.destination !== undefined && input.destination !== null && input.destination !== '') {
        const r = resolveDestination(input.destination, input.airport)
        if ('error' in r) return r
        dest = r.dest
      }
      const lead = dest ? pickupLeadMinFor(dest.id) : MIN_PICKUP_LEAD_MIN
      const recommended = f.value ? shiftWallClock(f.value, -lead) : undefined
      const departureAt = d.value ?? recommended
      if (!a.value && !departureAt) return { error: 'give arrival_at, departure_at or departure_flight_at' }
      const t = now()
      const legs: Record<string, unknown> = {}
      if (a.value) legs.arrival = { at: a.value, bookable: legBookable(a.value, t) }
      if (departureAt) {
        legs.departure = {
          at: departureAt,
          bookable: legBookable(departureAt, t),
          ...(recommended ? { recommendedHotelPickup: recommended, rule: dest ? pickupRuleFor(dest) : PICKUP_RULE } : {}),
          ...(recommended && d.value && d.value > recommended ? { warning: `departure_at leaves less than ${leadWords(lead)} before the flight; ${recommended} is safer` } : {}),
        }
      }
      const ok = [a.value, departureAt].filter((v): v is string => !!v).every((v) => legBookable(v, t))
      return {
        bookable: ok,
        ...legs,
        earliestBookableLocalTime: earliestLocal(t),
        ...(ok ? {} : { alternative: `For a pickup sooner than that, the traveller can email ${CONTACT_EMAIL}; it cannot be booked online.` }),
      }
    },
  }

  const start_transfer_booking: WebMcpTool = {
    name: 'start_transfer_booking',
    description: `Put an airport transfer in the cart and open the checkout page with the ride and flight details filled in. Does NOT pay: the traveller reviews and pays ${PAYMENT_METHODS}. A one-way needs direction: airport_to_hotel takes arrival_at and arrival_flight; hotel_to_airport takes departure_at (or departure_flight_at) and departure_flight. Confirm hotel, trip type, passengers and price with the traveller first (get_transfer_quote).`,
    inputSchema: {
      type: 'object',
      properties: {
        destination: { type: 'string', description: 'Hotel or villa name, or id from find_transfer_destination' },
        airport: AIRPORT_FIELD,
        trip_type: { type: 'string', enum: ['round_trip', 'one_way'] },
        passengers: { type: 'integer', minimum: 1, description: `1 to ${MAX_TRANSFER_PASSENGERS}; ${MAX_TRANSFER_PASSENGERS + 1} or more are quoted by email` },
        direction: { type: 'string', enum: ['airport_to_hotel', 'hotel_to_airport'], description: 'Required for a one-way' },
        arrival_at: { type: 'string', description: 'Flight arrival, "YYYY-MM-DDTHH:MM" Dominican Republic time' },
        arrival_flight: { type: 'string', description: 'Arrival flight number, e.g. AA1234' },
        departure_at: { type: 'string', description: `Hotel pickup for the flight home, "YYYY-MM-DDTHH:MM" Dominican Republic time. If you only know the flight time, pass departure_flight_at instead` },
        departure_flight_at: { type: 'string', description: `Flight home departs, "YYYY-MM-DDTHH:MM" Dominican Republic time; the pickup is set from it for this hotel, ${leadWords(MIN_PICKUP_LEAD_MIN)} earlier or more from hotels far from their airport` },
        departure_flight: { type: 'string', description: 'Departure flight number' },
      },
      required: ['destination', 'trip_type', 'passengers'],
    },
    annotations: { consequentialHint: true },
    execute: async (input: Input) => {
      if (busy()) return { error: PAYMENT_BUSY }
      const r = resolveDestination(input.destination, input.airport)
      if ('error' in r) return r
      const tripType = tripTypeOf(input.trip_type)
      if (tripType === null) return { error: 'trip_type is required: round_trip or one_way' }
      if (tripType === 'invalid') return { error: 'trip_type must be round_trip or one_way' }
      const passengers = Math.round(num(input.passengers, 0))
      if (passengers > MAX_TRANSFER_PASSENGERS) return { error: BIG_PARTY_RIDE }
      if (passengers < 1) return { error: `passengers must be between 1 and ${MAX_TRANSFER_PASSENGERS}` }
      const dir = directionOf(input.direction)
      if (dir === 'invalid') return { error: 'direction must be airport_to_hotel or hotel_to_airport' }
      if (tripType === 'one_way' && dir === null) return { error: 'direction is required for a one-way: airport_to_hotel (an arrival) or hotel_to_airport (a departure)' }
      const fromAirport = tripType === 'round_trip' || dir === 'airport_to_hotel'

      const a = legTime('arrival_at', input.arrival_at)
      if (a.error) return { error: a.error }
      const d = legTime('departure_at', input.departure_at)
      if (d.error) return { error: d.error }
      const f = legTime('departure_flight_at', input.departure_flight_at)
      if (f.error) return { error: f.error }
      const arrivalFlight = flightNo(input.arrival_flight)
      const departureFlight = flightNo(input.departure_flight)
      const lead = pickupLeadMinFor(r.dest.id)
      const recommended = f.value ? shiftWallClock(f.value, -lead) : undefined
      const departureAt = d.value ?? recommended

      // Only the legs the stated direction allows. A stray leg is refused,
      // not dropped: the server refuses such a cart and the form cannot show it.
      const legs = legsFor(tripType, fromAirport)
      if (!legs.hasArrivalLeg && (a.value || arrivalFlight)) {
        return { error: 'A hotel_to_airport one-way has no arrival leg. Give departure_at (hotel pickup time) or departure_flight_at, and departure_flight; or set direction to airport_to_hotel, or trip_type to round_trip.' }
      }
      if (!legs.hasDepartureLeg && (departureAt || departureFlight)) {
        return { error: 'An airport_to_hotel one-way has no departure leg. Give arrival_at and arrival_flight; or set direction to hotel_to_airport, or trip_type to round_trip.' }
      }
      if (tripType === 'round_trip' && a.value && departureAt && departureAt <= a.value) {
        return { error: 'departure_at (hotel pickup for the flight home) must be after arrival_at' }
      }
      const t = now()
      const scheduled = [a.value, departureAt].filter((v): v is string => !!v)
      if (scheduled.some((v) => !legBookable(v, t))) {
        return { error: `That pickup is inside the ${MIN_LEAD_TIME_HOURS}-hour booking window and cannot be booked online. The earliest bookable time is ${earliestLocal(t)} Dominican Republic time; sooner than that, the traveller can email ${CONTACT_EMAIL}.` }
      }
      const quote = buildQuote(r.dest.id, tripType, passengers)
      if (!quote) return { error: `This destination is quoted individually. Email ${CONTACT_EMAIL}.` }

      const id = actions.addTransferQuote(quote, { fromAirport })
      const patch: Parameters<WebMcpActions['updateTransferItem']>[1] = {}
      if (a.value) patch.arrivalAt = a.value
      if (arrivalFlight) patch.arrivalFlight = arrivalFlight
      if (departureAt) patch.departureAt = departureAt
      if (departureFlight) patch.departureFlight = departureFlight
      // The flight time the agent gave, kept with the ride for the booking's
      // record only (lib/ride-times): when it fits the pickup, else left out.
      // Never refused, and it changes no price or pickup.
      if (f.value && legs.hasDepartureLeg && departureAt && flightFitsPickup(departureAt, f.value)) patch.departureFlightAt = f.value
      if (Object.keys(patch).length) actions.updateTransferItem(id, patch)
      actions.onBookingStarted?.('start_transfer_booking')
      actions.navigate('/transfers/checkout')
      return {
        status: 'checkout_opened',
        url: `${origin}/transfers/checkout`,
        ride: describeQuote(quote, fromAirport, origin, t),
        prefilled: Object.keys(patch),
        ...(recommended && !d.value ? { departurePickupSet: `${departureAt}, ${leadWords(lead)} before the ${f.value} flight` } : {}),
        ...(recommended && d.value && d.value > recommended ? { warning: `departure_at leaves less than ${leadWords(lead)} before the flight; ${recommended} is safer` } : {}),
        nextStep: 'The traveller checks the ride, adds name, email, phone and any missing flight details, then pays on this page. Nothing is charged until they complete payment.',
      }
    },
  }

  const list_tours: WebMcpTool = {
    name: 'list_tours',
    description: `List the ${onSale.length} private tours MAPL Tours Dominican Republic sells from Puerto Plata: Damajagua falls, city tour, ATVs, buggies, zip lines, monkey park. Pickup at the traveller's hotel, Puerto Plata airport or the Amber Cove or Taino Bay cruise terminal. fromPriceUsd is for one guest, or the party priceUnit names; minGuests is the smallest party a tour runs for. get_tour with guests gives the exact total. Optional keyword or area filter; up to ${LIST_MAX} rows. Read-only.`,
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Keyword, e.g. "waterfall", "monkeys", "buggy"' },
        area: { type: 'string', description: 'Where the traveller is staying, e.g. "Sosúa", "Playa Dorada" or "Amber Cove": lists the tours that pick up there' },
      },
    },
    annotations: { readOnlyHint: true },
    execute: async (input: Input) => {
      const ws = words(str(input.query))
      // A hotel by the words the traveller used ("Viva Tangerine") is placed like its full name (lib/area-pickups).
      const areaText = pickupPlaceName(str(input.area).slice(0, 120))
      // A traveller can book only the tours sold where they stay, so an area
      // that names a pickup region (a town, an area or a hotel) lists those;
      // text naming no region ("Damajagua") matches where tours go.
      const zone = areaText ? zoneFromPlaceText(areaText) : null
      const place = fold(areaText)
      const inArea = (e: Experience) => !areaText || (zone ? zoneSells(e.pricing, zone) : fold(`${e.destination} ${e.parish}`).includes(place))
      // Every content word first; any word only when that finds nothing.
      let hits = onSale.filter((e) => inArea(e) && ws.every((w) => tourText(e).includes(w)))
      if (hits.length === 0 && ws.length) hits = onSale.filter((e) => inArea(e) && ws.some((w) => tourText(e).includes(w)))
      // Asked for a tour that is paused ("cable car", "teleférico", "Isabel de Torres"): say why, and what to offer.
      const paused = ws.length ? experiences.filter((e) => isTourPaused(e.id) && ws.every((w) => tourText(e).includes(w))) : []
      return {
        count: hits.length,
        ...(zone ? { pickupArea: TOUR_ZONE_LABEL[zone] } : {}),
        tours: hits.slice(0, LIST_MAX).map((e) => tourRow(e, origin)),
        ...(hits.length > LIST_MAX ? { more: true, hint: `${hits.length - LIST_MAX} more; filter by query or area` } : {}),
        ...(paused.length ? pausedNotice(paused, origin) : {}),
      }
    },
  }

  const get_tour: WebMcpTool = {
    name: 'get_tour',
    description: `Details for one tour: what it is, what it includes, ages, fitness, what to bring, where it picks up (fromHotelAndBack; duration is hotel to hotel), the exact total for a party size (1 to ${MAX_TOUR_GUESTS}), the smallest party it runs for, and the earliest bookable date. A paused tour answers why, and what to offer instead. Read-only.`,
    inputSchema: {
      type: 'object',
      properties: {
        tour: { type: 'string', description: 'Tour title or slug from list_tours' },
        // No maximum: the tool itself says where a group too big to book online goes.
        guests: { type: 'integer', minimum: 1, description: `Party size to price, 1 to ${MAX_TOUR_GUESTS}; default 2` },
        pickup_hotel: { type: 'string', description: 'Where the traveller is staying (hotel or area): the price from there, or that the tour is not booked from there' },
      },
      required: ['tour'],
    },
    annotations: { readOnlyHint: true },
    execute: async (input: Input) => {
      const r = resolveTour(input.tour, origin)
      if ('error' in r) return r
      const e = r.exp
      const guests = Math.round(num(input.guests, 2))
      if (guests > MAX_TOUR_GUESTS) return { error: BIG_PARTY_TOUR }
      if (guests < 1) return { error: `guests must be between 1 and ${MAX_TOUR_GUESTS}` }
      const pickup = pickupPlaceName(str(input.pickup_hotel).slice(0, 120))
      const few = (arr?: string[]) => (arr ?? []).slice(0, 6)
      const earliest = earliestBookableExperienceDate(now())
      return {
        ...tourSummary(e, origin),
        ...(guests < minGuestsOf(e) ? { note: minGuestsNote(e) } : {}),
        summary: e.description,
        about: sentencesUpTo(e.about ?? e.description, 1200),
        priceForParty: priceForParty(e, guests, zoneFromPlaceText(pickup), pickup),
        ...(pickup ? { pickupHotel: pickup } : {}),
        highlights: few(e.highlights),
        included: few(e.included),
        notIncluded: few(e.notIncluded),
        ages: e.ages ?? null,
        fitness: sentencesUpTo(e.fitness ?? '', 400),
        bring: few(e.bring),
        goodToKnow: few(e.additionalInfo),
        pickup: e.meetingPoint ?? 'Hotel pickup',
        fromHotelAndBack: e.fromHotel ?? null,
        earliestDate: earliest,
        bookingNotice: `${MIN_LEAD_TIME_HOURS} hours' notice counted from midnight Dominican Republic time, so the earliest date is ${earliest}`,
        cancellation: CANCELLATION_SUMMARY.short,
      }
    },
  }

  const start_tour_booking: WebMcpTool = {
    name: 'start_tour_booking',
    description: `Put a tour in the cart for a date and party size and open the checkout page. Does NOT pay: the traveller adds contact details, accepts the activity waiver and pays ${PAYMENT_METHODS}. The date and party size apply to every tour in the cart (one day, one party); a tour the day has no room for is refused, and the result says why. Confirm tour, date, guests and price with the traveller first (get_tour).`,
    inputSchema: {
      type: 'object',
      properties: {
        tour: { type: 'string', description: 'Tour title or slug from list_tours' },
        guests: { type: 'integer', minimum: 1, description: `1 to ${MAX_TOUR_GUESTS}; a bigger group is priced by email` },
        date: { type: 'string', description: `Tour date "YYYY-MM-DD" (Dominican Republic); needs ${MIN_LEAD_TIME_HOURS} hours' notice, get_tour gives the earliest date` },
        pickup_hotel: { type: 'string', description: 'Where the traveller is staying, for the hotel pickup' },
      },
      required: ['tour', 'guests'],
    },
    annotations: { consequentialHint: true },
    execute: async (input: Input) => {
      if (busy()) return { error: PAYMENT_BUSY }
      const r = resolveTour(input.tour, origin)
      if ('error' in r) return r
      const guests = Math.round(num(input.guests, 0))
      if (guests > MAX_TOUR_GUESTS) return { error: BIG_PARTY_TOUR }
      if (guests < 1) return { error: `guests must be between 1 and ${MAX_TOUR_GUESTS}` }
      const date = str(input.date) || undefined
      if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: 'date must be "YYYY-MM-DD"' }
      const t = now()
      const earliest = earliestBookableExperienceDate(t)
      if (date && !isExperienceDateBookable(date, t)) {
        return { error: `Tours need ${MIN_LEAD_TIME_HOURS} hours' notice counted from midnight Dominican Republic time; the earliest date is ${earliest}.` }
      }
      // A tour not booked online from the traveller's area is refused here, not at checkout: a pickup in
      // another tour region, or one in a town off the card (Punta Cana, Santo Domingo...), which is in no
      // region (Dec 10 2026: every tour picks up in one region, so this is the usual out-of-area case). A
      // name we cannot place (a villa) goes on: checkout asks the traveller which area it is in. A hotel on our
      // lists by the words the traveller used ("Viva Tangerine") goes in under its own name (lib/area-pickups).
      const pickupText = pickupPlaceName(clip(str(input.pickup_hotel), 120))
      const area = zoneFromPlaceText(pickupText)
      if (area && !zoneSells(r.exp.pricing, area)) return { error: notSoldForAgent(r.exp, area) }
      if (!area && isZonePriced(r.exp.pricing) && inTownOffTheCard(pickupText)) return { error: notBookedThereForAgent(r.exp) }
      const res = actions.addTour(r.exp, guests, date, pickupText || undefined)
      if (!res.added) {
        return { error: `${res.reason ?? `${r.exp.title} could not be added to the day already in the cart.`} Remove the other tour on the checkout page first, or book it separately.` }
      }
      actions.onBookingStarted?.('start_tour_booking')
      actions.navigate('/checkout')
      return {
        status: 'checkout_opened',
        url: `${origin}/checkout`,
        tour: tourSummary(r.exp, origin),
        priceForParty: priceForParty(r.exp, guests, area, pickupText),
        ...(guests < minGuestsOf(r.exp) ? { note: minGuestsNote(r.exp) } : {}),
        ...(pickupText ? { pickupHotel: pickupText } : {}),
        date: date ?? `to be chosen on the page (earliest ${earliest})`,
        ...(res.replaced?.length ? { replaced: res.replaced, replacedWhy: 'They could not share a day with this tour, so they were removed.' } : {}),
        ...(res.sharedWith?.length ? { sharedWith: res.sharedWith, sharedWhy: 'One day, one party: every tour in the cart now has this date and party size.' } : {}),
        nextStep: 'The traveller confirms the date and pickup, adds contact details, accepts the activity waiver and pays on this page. Nothing is charged until they complete payment.',
      }
    },
  }

  return [find_transfer_destination, get_transfer_quote, check_transfer_timing, start_transfer_booking, list_tours, get_tour, start_tour_booking]
}

/** Minimal shape of document.modelContext we rely on (Chrome 149+). */
export interface ModelContextLike {
  registerTool: (tool: { name: string; description: string; inputSchema: unknown; annotations?: unknown; execute: (input: Record<string, unknown>) => Promise<unknown> }, options?: { signal?: AbortSignal }) => unknown
}

export function registerWebMcpTools(mc: ModelContextLike, tools: WebMcpTool[], signal?: AbortSignal): number {
  let n = 0
  for (const t of tools) {
    try {
      // Every result goes back as an object; a thrown error would reach the agent only as "invocation failed".
      const execute = async (input: Record<string, unknown>) => {
        try { return await t.execute(input ?? {}) } catch (e) { return { error: e instanceof Error ? e.message : 'unexpected error' } }
      }
      const reg = mc.registerTool({ name: t.name, description: t.description, inputSchema: t.inputSchema, annotations: t.annotations, execute }, signal ? { signal } : undefined)
      // registerTool returns a promise in Chrome; it rejects when the signal aborts. Swallow that, it is not a failure.
      if (reg && typeof (reg as Promise<unknown>).catch === 'function') (reg as Promise<unknown>).catch(() => {})
      n++
    } catch { /* a bad descriptor must not break the rest */ }
  }
  return n
}
