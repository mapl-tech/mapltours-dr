/**
 * Private airport rides to the Dominican Republic's north coast, flat-rate by
 * area, from the four airports our transport partner, Lasanc Transfers Tours
 * (since Dec 10 2026), meets flights at for the Puerto Plata area. Prices are
 * per vehicle for 1 to 4 guests, then per person to 7, in USD.
 *
 * The rate card is built, not typed: scripts/build-ride-card.mts writes
 * lib/ride-card.json from Lasanc's own zones and fares, the hotels in them and
 * OpenStreetMap drive times (CLAUDE.md "Rides"). A ZONE is an airport and an
 * area ("POP:sosua") and a DESTINATION an airport and a hotel ("pop-<hotel
 * id>"), so a resort Lasanc serves from four airports has four rows, and
 * everything that prices, stores or pays a ride keeps working from one
 * destination id, as on MAPL Tours Jamaica, whose rules this module keeps.
 *
 * The rates are SAMPLES (Lasanc's public fares) until Lasanc sends its net
 * rates (lib/partner-status.json; a deploy is refused until then).
 */

import { pickupLeadForDrive } from './booking-window'
import { LOCAL_UTC_OFFSET_HOURS } from './region'
import { AIRPORTS, type AirportCode } from './airports'
import card from './ride-card.json'

/** Hours from midnight UTC to local midnight. */
const LOCAL_OFFSET_HOURS = -LOCAL_UTC_OFFSET_HOURS

export type TransferAirport = AirportCode
/** An airport and an area: "POP:sosua". */
export type TransferZone = string
export type TransferTripType = 'one_way' | 'round_trip'

export interface ZoneInfo {
  code: TransferZone
  /** The area as guests read it: "Playa Dorada & Costa Dorada". */
  label: string
  airport: TransferAirport
  /** The area's key (docs/partners/dr-transfer-areas.json), the same from every airport. */
  area: string
  province: string
  /** True when this is the airport that serves the area (the nearest). */
  home: boolean
  /** The drive from the airport as guests read it: "20–25 min from POP". */
  duration: string
  /**
   * The longest drive `duration` shows, in minutes: the drive the suggested
   * hotel pickup allows for (zonePickupLeadMin).
   */
  driveMaxMin: number
  /** What the driver is paid for ONE direction, 1 to 4 guests (a sample until Lasanc's rates arrive). */
  baseRate: number
  /** Per guest, per direction, for parties of 5 to 7 (the whole party pays it, floored at baseRate). */
  extraPerPerson: number
}

interface CardZone { code: string; airport: string; area: string; label: string; province: string; home: boolean; duration: string; driveMin: number; driveMaxMin: number; baseRate: number; extraPerPerson: number }
interface CardDestination { id: string; hotelId: string | null; name: string; parish: string; zone: string }

const CARD_ZONES = card.zones as CardZone[]

export const ZONES: Record<TransferZone, ZoneInfo> = Object.fromEntries(
  CARD_ZONES.map((z) => [z.code, {
    code: z.code, label: z.label, airport: z.airport as TransferAirport, area: z.area, province: z.province, home: z.home,
    duration: z.duration, driveMaxMin: z.driveMaxMin, baseRate: z.baseRate, extraPerPerson: z.extraPerPerson,
  }]),
)

/** Zones in the card's order: area by area, each from its home airport first. */
export const ZONE_ORDER: TransferZone[] = CARD_ZONES.map((z) => z.code)

/** "Playa Dorada & Costa Dorada, from Puerto Plata airport": a zone in a line of text. */
export function zoneLine(zone: unknown): string {
  const z = typeof zone === 'string' && Object.prototype.hasOwnProperty.call(ZONES, zone) ? ZONES[zone] : null
  return z ? `${z.label}, from ${AIRPORTS[z.airport].short}` : ''
}

/** The airport a ride to this destination meets, or null for an id that is not on the card. */
export function airportForDestination(destinationId: unknown): TransferAirport | null {
  return typeof destinationId === 'string' ? getDestination(destinationId)?.airport ?? null : null
}

/**
 * Minutes before the flight home to suggest the hotel pickup for a ride in
 * `zone`: the zone's longest drive (driveMaxMin, the range the rate card shows
 * guests) plus 2½ hours at the airport, and never less than 3½ hours
 * (lib/booking-window pickupLeadForDrive). An unknown zone gets 3½ hours.
 *
 * Checkout's suggested pickup and the server's record of it read this
 * function, and so do the agent tools, the dispatch and driver-portal
 * warnings, and the fleet manager's change dialog. They always agree.
 */
export function zonePickupLeadMin(zone: unknown): number {
  const info = typeof zone === 'string' && Object.prototype.hasOwnProperty.call(ZONES, zone) ? ZONES[zone as TransferZone] : null
  return pickupLeadForDrive(info ? info.driveMaxMin : null)
}

/** The same lead for a rate-card hotel by id. A place off the card is priced as one, and so takes that hotel's lead. */
export function pickupLeadMinFor(destinationId: unknown): number {
  return zonePickupLeadMin(typeof destinationId === 'string' ? getDestination(destinationId)?.zone : null)
}

export interface TransferDestination {
  id: string
  name: string
  /** The province (the field keeps Jamaica's name, where it held the parish). */
  parish: string
  zone: TransferZone
  /** The airport the ride meets: the zone's. */
  airport: TransferAirport
  /** The area's key: the zone's. */
  area: string
  /** The hotel this row is for (the same hotel's rows from other airports share it); null for an area's "Other hotel or villa". */
  hotelId: string | null
  /**
   * What the driver is paid for ONE direction, flat for 1 to 4 passengers:
   * the zone's rate. Source of truth for the payout; the guest's price is
   * derived from it. Parties of 5 to 7 pay extraPerPerson a head, floored at
   * baseRate, so more people never pay less than a smaller party.
   */
  baseRate: number
  /** Per-person rate a party of 5+ pays, per direction. */
  extraPerPerson?: number
  /**
   * True when the rate is not the partner's agreed net rate: every row while
   * Lasanc's rates are awaited. Listed for confirmation in the admin rates view.
   */
  estimated?: boolean
  /**
   * Set when the property is not operating yet, e.g. "18 Dec 2026". Operator
   * information only; read through reopensAhead, so a passed date stops being
   * said. Free text ("25 Aug 2026", "Q1 2027", "2027").
   */
  reopens?: string
}

const REOPEN_MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

/**
 * A hotel's reopening label while that date is still ahead, and null once it
 * has passed (or when there is none).
 *
 * The labels are typed by hand from a tracker and nobody comes back on the
 * day to delete them: in November the hotel pages, the fare tables, llms.txt
 * and the agents' tools were all still saying "reopens 25 Aug 2026". Whether
 * the hotel did reopen that day is not something this file knows, but "it is
 * closed until a date three months ago" is wrong either way, so every reader
 * goes through here and a passed date simply stops being said.
 *
 * Reads the three shapes the labels come in ("25 Aug 2026", "Q1 2027",
 * "2027"), each to the END of what it names, on the local clock. A label in any
 * other shape is returned as written.
 */
export function reopensAhead(reopens: string | null | undefined, now: Date = new Date()): string | null {
  if (!reopens) return null
  const label = reopens.trim()
  let end: number | null = null
  const day = /^(\d{1,2}) ([A-Za-z]{3}) (\d{4})$/.exec(label)
  const quarter = /^Q([1-4]) (\d{4})$/.exec(label)
  const year = /^(\d{4})$/.exec(label)
  // Local midnight is LOCAL_OFFSET_HOURS past midnight UTC, so each of these is the first instant AFTER the period.
  if (day && REOPEN_MONTHS.includes(day[2].toLowerCase())) end = Date.UTC(Number(day[3]), REOPEN_MONTHS.indexOf(day[2].toLowerCase()), Number(day[1]) + 1, LOCAL_OFFSET_HOURS)
  else if (quarter) end = Date.UTC(Number(quarter[2]), Number(quarter[1]) * 3, 1, LOCAL_OFFSET_HOURS)
  else if (year) end = Date.UTC(Number(year[1]) + 1, 0, 1, LOCAL_OFFSET_HOURS)
  return end == null || now.getTime() < end ? label : null
}

/**
 * Every hotel in the areas Lasanc serves, from each airport it sells rides to
 * it from, each area ending in its "Other hotel or villa" row. A row's rate is
 * its zone's: Lasanc prices a ride by airport, not by hotel.
 */
export const DESTINATIONS: TransferDestination[] = (card.destinations as CardDestination[]).map((d) => {
  const z = ZONES[d.zone]
  if (!z) throw new Error(`ride card: ${d.id} names an unknown zone ${d.zone}`)
  return {
    id: d.id, name: d.name, parish: d.parish, zone: d.zone, airport: z.airport, area: z.area, hotelId: d.hotelId,
    baseRate: z.baseRate, extraPerPerson: z.extraPerPerson, ...(card.sample === true ? { estimated: true } : {}),
  }
})


/**
 * The slug the Google Ads campaigns use in a path: `sandals-ochi` is written
 * `Sandals-Ochi` in the ad's final URL. Kept beside the id rather than inlined
 * in the route so the two can never disagree.
 */
export function resortSlug(id: string): string {
  return id
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('-')
}

/**
 * Resolve a path segment back to a destination, whatever its casing. The ads
 * use title case, the sitemap and internal links use the canonical lower-case
 * id, and both have to land on the same page.
 *
 * No decodeURIComponent here: Next's route matcher has already decoded the
 * segment, and every id is plain [a-z0-9-], so a second decode can only turn
 * a real slug into itself. What it could do was throw: /transfers/%25E0
 * reaches the page as "%E0", and decoding that raised URIError, a 500 in
 * both generateMetadata and the page. Anything that is not an id is simply
 * no match, which the page turns into a 404.
 */
export function destinationFromSlug(slug: string): TransferDestination | undefined {
  const want = slug.toLowerCase()
  return DESTINATIONS.find((d) => d.id.toLowerCase() === want)
}

export function getDestination(id: string): TransferDestination | undefined {
  return DESTINATIONS.find((d) => d.id === id)
}

export function getZoneForDestination(id: string): ZoneInfo | undefined {
  const d = getDestination(id)
  return d ? ZONES[d.zone] : undefined
}

/**
 * MAPL's profit on a ride, as a share of the driver's rate, after card fees
 * and after paying the driver: 15% since Nov 24 2026 (owner, asking whether
 * MAPL made 15% on rides and tours: "reduce both to 15%", and in the question
 * dialog "Exactly 15% on every ride").
 *
 * A ride carries no payout allowance. That held on MAPL Tours Jamaica, whose
 * payout job paid the driver's own Wise account balance to balance with no
 * fee (Nov 23 2026). Here it is not settled (Dec 11 2026): a Dominican company
 * cannot hold a Wise account, and Wise to Lasanc's Dominican bank costs about
 * 5%, which the price would have to carry (CLAUDE.md, "The partner";
 * GO-LIVE.md 1.3). If the partner is paid by a route that costs money, add
 * that cost here.
 *
 * On MAPL Tours Jamaica, until Nov 24 a ride carried a 10% margin plus a payout allowance the size
 * of what Remitly cost (US$2.91 a send plus 2.05%), which by then paid for
 * nothing, so MAPL kept 13.7% to 34.4% of the driver's rate: the most on the
 * short Montego Bay hops, the least on the long trips. An even 15% moved 1,726
 * of the 2,786 fares down (by up to US$5), left 470 and moved 590 up (by up
 * to US$4, long trips such as GoldenEye and Jakes); the owner chose that over
 * keeping every fare at or below its old price.
 * tests/unit/transfer-price-rule.spec.ts holds every hotel, trip and party
 * size to the rule.
 */
export const TRANSFER_MARGIN = 0.15
/**
 * Card processing, built INTO the displayed price so the customer sees a
 * single all-in number and the margin survives intact. Since Nov 18 2026 the
 * Stripe account settles US-dollar charges in US dollars, so nothing is
 * converted: 2.9% + 0.8% (international card) + a fixed fee taken as US$0.30,
 * the same as tours (lib/experiences.ts), until a charge settled in US
 * dollars shows Stripe's real fixed fee.
 *
 * Until Nov 21 2026 this was 5.7% + US$0.22: the same 3.7%, Stripe's 2%
 * conversion to Canadian dollars and C$0.30, verified to the cent against
 * live charges (the last one, Nov 17: C$10.83 processing and C$5.69
 * conversion on a US$199 ride). Owner, Nov 21 2026: remove the 2% conversion
 * from ride prices and keep the profit margin.
 *
 * Confirmed on the first charge settled in US dollars (Nov 23 2026): US$7.52
 * on US$195, exactly 3.7% plus US$0.30.
 */
export const CARD_RATE = 0.037
export const CARD_FIXED = 0.30

/**
 * What the driver is paid for the whole trip: one direction, or both for a
 * round trip. This is the booking's subtotal and the driver's payout.
 */
/** A round trip costs 1.8x the one-way rate, not 2x. The rule is MAPL Tours
 *  Jamaica's (its driver's own "10% off", WhatsApp 2026-08-15), kept here as a
 *  sample: Lasanc publishes no round-trip price, and the quote card's "10% OFF"
 *  badge rests on this until it names one (CLAUDE.md, "Rides"). Applied at the
 *  COST layer so the customer price, the margin, the stored subtotal and the
 *  partner's payout all move together. */
export const ROUND_TRIP_DISCOUNT = 0.10

/** The vehicle seats 7 guests; larger parties need a second vehicle and a
 *  WhatsApp quote, so the site stops here. */
export const MAX_TRANSFER_PASSENGERS = 7

/** Per-direction driver rate for a party of this size: flat to 4, per-person
 *  (floored at the vehicle rate) from 5 up. */
function legRate(dest: TransferDestination, passengers: number): number {
  const pax = Math.max(1, Math.round(passengers))
  if (pax <= 4) return dest.baseRate
  const extra = dest.extraPerPerson ?? ZONES[dest.zone].extraPerPerson
  return Math.max(dest.baseRate, extra * pax)
}

export function driverCost(
  destinationId: string,
  tripType: TransferTripType,
  passengers = 1,
): number | null {
  const dest = getDestination(destinationId)
  if (!dest) return null
  const rate = legRate(dest, passengers)
  if (tripType === 'round_trip') {
    return Math.round(rate * 2 * (1 - ROUND_TRIP_DISCOUNT) * 100) / 100
  }
  return rate
}

/**
 * The all-in price the customer pays: driver cost plus MAPL's margin, grossed
 * up so card processing does not eat the margin. Rounded UP to the dollar so a
 * booking can never come in under cost. Paying the driver costs nothing (see
 * TRANSFER_MARGIN), so nothing else is in it.
 */
export function getTransferPrice(
  destinationId: string,
  tripType: TransferTripType,
  passengers = 1,
): number | null {
  const cost = driverCost(destinationId, tripType, passengers)
  if (cost === null) return null
  return Math.ceil((cost * (1 + TRANSFER_MARGIN) + CARD_FIXED) / (1 - CARD_RATE))
}

/** Cheapest and dearest all-in price in a zone. Prices are set per resort, so
 *  a single "from" figure hides real spread (Negril costs more than Runaway
 *  Bay in the same zone); the UI shows the full range instead. */
export function zonePriceRange(
  zone: TransferZone,
  tripType: TransferTripType,
): { min: number; max: number } {
  const prices = DESTINATIONS.filter((d) => d.zone === zone)
    .map((d) => getTransferPrice(d.id, tripType))
    .filter((p): p is number => p !== null)
  return prices.length
    ? { min: Math.min(...prices), max: Math.max(...prices) }
    : { min: 0, max: 0 }
}

/** Cheapest all-in price in a zone, for "from $X" display. */
export function zoneFromPrice(
  zone: TransferZone,
  tripType: TransferTripType,
): number {
  const prices = DESTINATIONS.filter((d) => d.zone === zone)
    .map((d) => getTransferPrice(d.id, tripType))
    .filter((p): p is number => p !== null)
  return prices.length ? Math.min(...prices) : 0
}

/** The cheapest fare on the whole rate card, for "from $X" lines that name no
 *  place (the home hero, the /transfers description, the blog). Read from the
 *  card so it can never be typed and left behind ($22 was, until Nov 21 2026). */
export function cheapestFare(tripType: TransferTripType): number {
  const prices = DESTINATIONS.map((d) => getTransferPrice(d.id, tripType))
    .filter((p): p is number => p !== null && p > 0)
  return prices.length ? Math.min(...prices) : 0
}

/**
 * Cheapest all-in price to a named AREA, for "from $X" display.
 *
 * Zones are the pricing unit, but the hero quotes places travelers actually
 * search for, and the two don't line up: Rose Hall and Montego Bay share
 * zone A, so zoneFromPrice('A') returns a Montego Bay rate that would be
 * wrong under a "to Rose Hall" label. Matching on the destination name keeps
 * the figure honest, and derives it from the rate table rather than pinning
 * the display to one hotel id that may not stay the cheapest.
 */
export function areaFromPrice(area: string, tripType: TransferTripType): number {
  const needle = area.toLowerCase()
  const prices = DESTINATIONS.filter((d) => d.name.toLowerCase().includes(needle))
    .map((d) => getTransferPrice(d.id, tripType))
    .filter((p): p is number => p !== null)
  return prices.length ? Math.min(...prices) : 0
}

/** Destinations whose rate is still an estimate, for operator confirmation. */
export function estimatedRateDestinations(): TransferDestination[] {
  return DESTINATIONS.filter((d) => d.estimated)
}

/**
 * Free-text search over the destination list, for the type-ahead on the quote
 * form.
 *
 * Guests type what is on their booking confirmation, which is rarely the
 * name in this table: "riu palace", "sandals ochi", "grand palladium lucea",
 * "rosehall". So the haystack is the name plus the parish plus the zone
 * label, every token of the query has to appear SOMEWHERE in it (order
 * ignored), and punctuation and accents are flattened first — otherwise
 * "melia braco" misses Meliá and "doctors cave" misses Doctor's.
 *
 * Results keep table order, which is zone order: the closest places to the
 * airport first, and each area's "Other hotel or villa" entry last within its
 * own zone, where it reads as the fallback it is.
 */
/** Place spellings read alike on both sides of a search (flatten): nicknames nothing else catches. */
const AREA_REWRITES: Array<[RegExp, string]> = [
  [/\bpuntacana\b/g, 'punta cana'],
]

function flatten(text: string): string {
  let t = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
  // The same place spellings on both sides: a row's own "Puntacana Village" reads as the "punta cana" a guest's
  // text is rewritten to, or a pasted full name could never contain it (Dec 5 2026: from SDQ, "Four Points by
  // Sheraton Puntacana Village, Adults Only" found only the Four Points in Santo Domingo).
  for (const [re, word] of AREA_REWRITES) t = t.replace(re, word)
  return t
}

/** Same, with the separators closed up: "doctor's cave" -> "doctorscave". */
function squash(text: string): string {
  return flatten(text).replace(/ /g, '')
}

/**
 * Words that say nothing about WHICH place. "the riu hotel" is the Riu;
 * requiring every token to appear made any of these a guaranteed miss.
 * "Dominicana" is not one: alone it is part of a resort's name elsewhere on the
 * island ("Iberostar Waves Dominicana" is in Bávaro), so it is a place word
 * (PLACE_NAMES), and only the country's full name, "República Dominicana", is
 * taken out of a query (COUNTRY).
 */
const STOP_WORDS = new Set([
  'the', 'a', 'an', 'at', 'in', 'of', 'and', 'to', 'my', 'our',
  'hotel', 'hotels', 'resort', 'resorts', 'spa', 'all', 'inclusive', 'villas',
  'dominican', 'republic', 'republica',
])
/** The country's name in Spanish, flattened: says nothing about which place, so it leaves the query whole. */
const COUNTRY = /\brepublica dominicana\b/g

/**
 * A guest who types one of these is not staying at a hotel we list, so the
 * right answer is the area rows: the fare is set by area and "Other hotel or
 * villa, Sosúa" prices exactly like the hotel next door.
 */
const LODGING_WORDS = new Set([
  'airbnb', 'bnb', 'vrbo', 'villa', 'apartment', 'apartments', 'apt', 'condo', 'condos',
  'rental', 'rentals', 'house', 'home', 'cottage', 'guesthouse', 'guest', 'private', 'stay',
])

/**
 * Places guests name that are in no hotel's name or province: beaches,
 * districts, nicknames, and the places in Lasanc's own zones (the Malecón, the
 * cruise piers, Playa Alicia, Encuentro). Attached to every property in the
 * area, so "long beach" lists the city rows and "encuentro" the Cabarete ones.
 */
const AREA_WORDS: Record<string, string> = {
  'puerto-plata': 'puerto plata city centre center downtown old town malecon long beach parque central taino bay',
  'playa-dorada': 'puerto plata playa dorada costa dorada bergantin',
  cofresi: 'cofresi costambar',
  maimon: 'maimon amber cove',
  sosua: 'sosua playa alicia sosua bay',
  cabarete: 'cabarete encuentro kite beach',
}

function areaWords(d: TransferDestination): string {
  return AREA_WORDS[d.area] ?? ''
}


/**
 * Names a guest may know a place by that the row does not carry: a former
 * brand, a booking-site spelling, the name our transport partner lists it
 * under. Keyed by hotel id, so every airport's row for the hotel answers to it.
 */
const NAME_ALIASES: Record<string, string> = {
  // Lasanc lists The Tropical as its own place; it is one of the resorts inside the Lifestyle complex at Cofresí.
  'lifestyle-holidays-vacation-resort': 'The Tropical at Lifestyle Holidays',
  // Renamed after Senator bought the Riu complex at Maimón in 2017 (docs/partners/dr-hotels.json `formerly`);
  // the partner and many guests still say the old names.
  'senator-puerto-plata-spa-resort': 'Riu Bachata',
  'playabachata-resort': 'Riu Merengue',
}
export const aliasOf = (d: TransferDestination) => (d.hotelId ? NAME_ALIASES[d.hotelId] : undefined)

/**
 * Shown before a guest types anything: the places most people are going, by
 * hotel id (each shown from the airport the guest chose, else its home one):
 * the resorts Lasanc names in its own zones, the big all-inclusives first.
 */
export const POPULAR_HOTEL_IDS: string[] = [
  'senator-puerto-plata-spa-resort', 'lifestyle-holidays-vacation-resort',
  'iberostar-waves-costa-dorada', 'viva-heavens-by-wyndham', 'cooee-at-grand-paradise-playa-dorada', 'vh-gran-ventana-beach-resort',
  'casa-marina-beach-and-reef', 'viva-tangerine-by-wyndham', 'playabachata-resort',
]

/** The popular rows for an airport, or each hotel's home-airport row. */
export function popularDestinations(airport?: TransferAirport): TransferDestination[] {
  return POPULAR_HOTEL_IDS
    .map((h) => DESTINATIONS.find((d) => d.hotelId === h && (airport ? d.airport === airport : ZONES[d.zone].home)))
    .filter((d): d is TransferDestination => !!d)
}
export const POPULAR_DESTINATION_IDS = popularDestinations().map((d) => d.id)

/**
 * Optimal string alignment distance: insert, delete, substitute, or swap two
 * neighbours, each costing one. "Rui" is one swap from "riu"; "sandles" one
 * substitution from "sandals".
 */
function editDistance(a: string, b: string): number {
  const m = a.length, n = b.length
  const d: number[][] = Array.from({ length: m + 1 }, (_, i) => [i, ...new Array<number>(n).fill(0)])
  for (let j = 0; j <= n; j++) d[0][j] = j
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
    }
  }
  return d[m][n]
}

/** How far off a typed token may be from a word in a name, by length. */
function tolerance(token: string): number {
  if (token.length <= 2) return 0
  if (token.length <= 6) return 1
  return 2
}

/**
 * Town and area words. A query made only of these ("sosua", "playa dorada")
 * is browsing a place, so the list keeps table order (nearest the airport
 * first) instead of promoting whichever hotel happens to start with the town.
 */
const TOWN_WORDS = new Set([
  'puerto', 'plata', 'playa', 'dorada', 'costa', 'cofresi', 'costambar', 'maimon', 'amber', 'cove', 'sosua',
  'alicia', 'cabarete', 'encuentro', 'malecon', 'santiago', 'santo', 'domingo', 'punta', 'cana',
  'beach', 'bay', 'village',
])

/**
 * Words that can only mean a town or province, ours or not. When a guest names
 * one, a hotel matched by its name alone (the last pass of the search) must be
 * in that place, so a hotel's full name with another town never offers the
 * one of the same brand here. Kept apart from TOWN_WORDS, which also holds
 * words hotels use in their names ("beach", "playa"). Punta Cana and
 * "Dominicana" since Dec 10 2026: every hotel on the card is on the north
 * coast, and "Iberostar Waves Punta Cana" or "Iberostar Waves Dominicana" (both
 * in Bávaro) offered Iberostar Waves Costa Dorada, five hours away.
 */
const PLACE_NAMES = new Set([
  'punta', 'cana', 'dominicana',
  'bavaro', 'macao', 'uvero', 'miches', 'romana', 'bayahibe', 'dominicus', 'boca', 'chica', 'juan', 'dolio',
  'santo', 'domingo', 'puerto', 'plata', 'cofresi', 'costambar', 'maimon', 'sosua', 'cabarete', 'terrenas',
  'samana', 'galeras', 'santiago', 'moca', 'vega', 'jarabacoa', 'barahona', 'pedernales', 'cabrera',
  'higuey', 'nagua', 'constanza', 'bonao', 'azua', 'imbert', 'luperon', 'gaspar', 'hernandez',
])
const NAME_JOINERS = new Set(['by', 'on'])

/** A row's own name as words, its bracketed note ("(Falmouth)", "(formerly Hilton Rose Hall)") and filler left out. */
function nameWords(text: string): string[] {
  return flatten(text.replace(/\([^)]*\)/g, ' ')).split(' ').filter((w) => w && !STOP_WORDS.has(w) && !NAME_JOINERS.has(w))
}

/**
 * 3.5 when the name's opening words are exactly what was typed ("s hotel"
 * is S Hotel before it is Sandals), 3 when they merely start with it, else 0.
 */
function prefixScore(name: string, tokens: string[]): number {
  if (tokens.every((t) => TOWN_WORDS.has(t))) return 0
  const words = flatten(name).split(' ')
  if (words.length < tokens.length) return 0
  let exact = true
  for (let i = 0; i < tokens.length; i++) {
    const last = i === tokens.length - 1
    if (words[i] === tokens[i]) continue
    if (last && words[i].startsWith(tokens[i])) { exact = false; continue }
    return 0
  }
  return exact ? 3.5 : 3
}

export function searchDestinations(query: string, limit = 40, airport?: TransferAirport): TransferDestination[] {
  // The rows from the airport the guest flies into; every airport's when they have not said.
  const POOL = airport ? DESTINATIONS.filter((d) => d.airport === airport) : DESTINATIONS
  const text = flatten(query).replace(COUNTRY, ' ')
  const typed = text.split(' ').filter(Boolean)
  // A pasted "Resort, Region" (how booking sites and our ride partner's list write names): trailing comma segments
  // made only of region words ("Punta Cana", "Bávaro", "Dominican Republic") say where the resort is, not what it
  // is called, so the passes below run on the rest. Read as name words they let the region decide: "Riu Palace
  // Macao, Punta Cana" listed Riu Palace Punta Cana first, and a booking names the resort the driver goes to (Dec 5
  // 2026). A segment with any other word stays (resort names can hold a comma: "Hilton La Romana, an All-Inclusive
  // Family Resort"), and a place named in a stripped segment must be the row's own.
  const segments = query.split(',')
  const tailPlaces: string[] = []
  while (segments.length > 1) {
    const last = flatten(segments[segments.length - 1]).replace(COUNTRY, ' ').split(' ').filter(Boolean)
    if (!last.every((t) => TOWN_WORDS.has(t) || STOP_WORDS.has(t) || PLACE_NAMES.has(t))) break
    tailPlaces.push(...last.filter((t) => PLACE_NAMES.has(t)))
    segments.pop()
  }
  const core = flatten(segments.join(',')).replace(COUNTRY, ' ').split(' ').filter(Boolean)
  const raw = core.some((t) => !STOP_WORDS.has(t)) ? core : typed
  const meaningful = raw.filter((t) => !STOP_WORDS.has(t))

  if (raw.length > 0 && meaningful.length > 0 && meaningful.every((t) => LODGING_WORDS.has(t))) {
    return POOL.filter((d) => d.id.endsWith('-other')).slice(0, limit)
  }

  if (raw.length === 0) {
    const popular = popularDestinations(airport)
    const seen = new Set(popular.map((d) => d.id))
    const areas = POOL.filter((d) => d.id.endsWith('-other'))
    for (const d of areas) seen.add(d.id)
    const rest = POOL.filter((d) => !seen.has(d.id))
    return [...popular, ...areas, ...rest].slice(0, limit)
  }

  const haystacks = (d: TransferDestination) => {
    // Two haystacks per field: spaced and squashed. An apostrophe becomes a
    // space when flattened, so a guest typing "doctors cave" would otherwise
    // miss "Doctor's Cave", the spelling nobody reproduces.
    const alias = aliasOf(d) ?? ''
    const own = `${d.name} ${d.parish} ${alias}`
    const area = `${own} ${ZONES[d.zone].label} ${areaWords(d)}`
    return { own, strong: [flatten(own), squash(own)], weak: [flatten(area), squash(area)] }
  }
  // A one-to-three-letter token has to START a word: "rui" is a typo for
  // Riu, not a reason to list every cruise port.
  const has = (h: string, t: string) => (t.length <= 3 ? (' ' + h).includes(' ' + t) : h.includes(t))
  const hits = (hay: string[], tokens: string[]) =>
    tokens.every((t) => hay.some((h) => has(h, t) || has(h, t.replace(/ /g, ''))))

  // Pass 1: every word as typed. Pass 2: without filler ("the riu hotel" is
  // the Riu). Pass 3: typo tolerance, word by word. Later passes only run
  // when the earlier ones found nothing, so "riu" never has "rui"-shaped
  // noise mixed into an exact list.
  // A row whose alias holds every typed word, as whole words, is the place the guest means: "riu bachata" is Senator
  // Puerto Plata (its name until 2017), ahead of Playabachata, which "riu" and "bachata" also hit (Dec 12 2026).
  // Place words ("Puerto Plata") say where, not which hotel, so they are left out of that test. When the name typed is
  // wholly a hotel's former name, only that hotel is offered ("riu bachata, puerto plata" is Senator alone); "riu"
  // alone still offers both of the complex's hotels.
  const aliasHolds = (d: TransferDestination, tokens: string[]) => {
    const alias = aliasOf(d)
    if (!alias) return false
    const words = new Set(flatten(alias).split(' '))
    const named = tokens.filter((t) => !TOWN_WORDS.has(t) && !PLACE_NAMES.has(t))
    return named.length > 0 && named.every((t) => words.has(t))
  }
  const exact = (tokens: string[]) => {
    const out: { d: TransferDestination; score: number }[] = []
    for (const d of POOL) {
      const h = haystacks(d)
      if (hits(h.strong, tokens)) out.push({ d, score: aliasHolds(d, tokens) ? 10 : Math.max(2, prefixScore(d.name, tokens)) })
      else if (hits(h.weak, tokens)) out.push({ d, score: 1 })
    }
    const formerName = out.filter((o) => o.score === 10)
    return formerName.length ? formerName : out
  }
  const fuzzy = (tokens: string[]) => {
    const out: { d: TransferDestination; score: number }[] = []
    for (const d of POOL) {
      const words = flatten(haystacks(d).own).split(' ')
      const near = tokens.every((t) => {
        const tol = tolerance(t)
        return tol > 0 && words.some((w) => Math.abs(w.length - t.length) <= 1 && editDistance(t, w) <= tol)
      })
      if (near) out.push({ d, score: 0.5 })
    }
    return out
  }

  // Pass 4: the row's name inside what was typed. A guest who pastes the
  // name from a booking ("Royalton Negril, An Autograph Collection
  // All-Inclusive Resort") types more than the row carries, and every pass
  // above needs every typed word in the row: on Dec 1 2026 that query found
  // nothing, although Royalton Negril is on the card, and the guest priced
  // her ride through the map instead. Here every word of the row's name or
  // alias (filler aside) has to be among the typed words, except a town
  // word, which the guest may leave out; at least two of them have to be
  // typed, one of them a word of three letters or more that is not a town;
  // and a place the guest named has to be the row's own. Only the best rows
  // are kept: the most of the row's own words typed, then the most town
  // words, then the largest share of its name. So the Hideaway's full name
  // never also offers the Royalton next door, and "Riu Palace Jamaica,
  // Montego Bay" is the Riu Palace, not Riu Montego Bay.
  const contained = () => {
    const typed = new Set(raw)
    const places = raw.filter((t) => PLACE_NAMES.has(t))
    const out: { d: TransferDestination; score: number }[] = []
    for (const d of POOL) {
      if (d.id.endsWith('-other')) continue
      if (places.length) {
        const where = new Set(haystacks(d).weak[0].split(' '))
        if (!places.every((p) => where.has(p))) continue
      }
      let score = 0
      for (const text of [d.name, aliasOf(d)]) {
        if (!text) continue
        const words = nameWords(text)
        if (!words.every((w) => typed.has(w) || TOWN_WORDS.has(w))) continue
        const said = words.filter((w) => typed.has(w))
        const own = said.filter((w) => !TOWN_WORDS.has(w))
        if (said.length < 2 || !own.some((w) => w.length > 2)) continue
        // A typed place that is in the row's own name ("Macao", "Bávaro") outranks generic region words ("Punta Cana",
        // "Beach") that sibling resorts carry: "Riu Palace Macao Adults Only Punta Cana" is Riu Palace Macao (Dec 5 2026).
        const placeSaid = said.filter((w) => TOWN_WORDS.has(w) && PLACE_NAMES.has(w)).length
        score = Math.max(score, own.length * 1000 + placeSaid * 100 + (said.length - own.length - placeSaid) * 10 + said.length / words.length)
      }
      if (score > 0) out.push({ d, score })
    }
    const best = Math.max(0, ...out.map((m) => m.score))
    return out.filter((m) => m.score === best)
  }

  let pool = exact(raw)
  if (pool.length === 0 && meaningful.length > 0 && meaningful.length < raw.length) pool = exact(meaningful)
  if (pool.length === 0 && meaningful.length > 0) pool = fuzzy(meaningful)
  if (pool.length === 0 && meaningful.length > 0) pool = contained()
  // A place named after the comma is where the row has to be.
  if (raw !== typed && tailPlaces.length) {
    const there = pool.filter((m) => tailPlaces.every((pl) => haystacks(m.d).weak[0].split(' ').includes(pl)))
    if (there.length) pool = there
  }

  // Name starts with what was typed first, then name-and-parish matches, then
  // places that only matched through their zone's label: "negril" should list
  // Negril before it lists Runaway Bay, which shares the zone "Negril &
  // Runaway Bay". Inside a band, table order (nearest the airport first) holds.
  const ranked = pool
    .sort((a, b) => b.score - a.score)
    .map((m) => m.d)

  // The "Other hotel or villa" rows are pinned to the end of the RESULT, not
  // just sorted there, because a town like Negril now matches more properties
  // than the list shows: sorting alone pushed the fallback past the cut, and
  // the guest who most needs it, the one whose hotel is not in the table,
  // is exactly the one who would never scroll to it.
  const fallbacks = ranked.filter((d) => d.id.endsWith('-other'))
  const rest = ranked.filter((d) => !d.id.endsWith('-other'))
  return [...rest.slice(0, Math.max(0, limit - fallbacks.length)), ...fallbacks]
}

export function groupDestinationsByZone(): Array<{ zone: ZoneInfo; items: TransferDestination[] }> {
  return (Object.keys(ZONES) as TransferZone[]).map((z) => ({
    zone: ZONES[z],
    items: DESTINATIONS.filter((d) => d.zone === z),
  }))
}

export interface TransferQuote {
  destinationId: string
  destinationName: string
  parish: string
  zone: TransferZone
  zoneLabel: string
  zoneDuration: string
  /** The airport the ride meets, and its name as guests read it ("Puerto Plata airport"). */
  airport: TransferAirport
  airportName: string
  tripType: TransferTripType
  passengers: number // 1-4
  priceUsd: number
}

export function buildQuote(
  destinationId: string,
  tripType: TransferTripType,
  passengers: number,
): TransferQuote | null {
  const dest = getDestination(destinationId)
  const zone = dest ? ZONES[dest.zone] : null
  if (!dest || !zone) return null
  // All-in price for this specific resort. MUST come from getTransferPrice so
  // the quote the customer sees matches what the server recomputes and charges.
  const clampedPax = Math.max(1, Math.min(MAX_TRANSFER_PASSENGERS, Math.round(passengers)))
  const price = getTransferPrice(destinationId, tripType, clampedPax)
  if (price === null) return null
  return {
    destinationId: dest.id,
    destinationName: dest.name,
    parish: dest.parish,
    zone: dest.zone,
    zoneLabel: zone.label,
    zoneDuration: zone.duration,
    airport: zone.airport,
    airportName: AIRPORTS[zone.airport].short,
    tripType,
    passengers: clampedPax,
    priceUsd: price,
  }
}
