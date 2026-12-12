/**
 * Airport transfers by area: the /transfers/to/<area> pages, and the area links on /transfers, the hotel pages, the
 * sitemap and llms.txt.
 *
 * Owner, Dec 12 2026, after reading MAPL Tours Jamaica's town pages (built there on Dec 8 2026 for ChatGPT referrals:
 * travellers ask how to get from the airport to a town and what it costs, and the site had a page per hotel but none
 * per place): "bring them over, make them perfect and award winning. Use Sentinel".
 *
 * Here a place is a ride area, the unit the ride card already prices and times (lib/ride-card.json): Maimón & Amber
 * Cove, Cofresí & Costambar, Puerto Plata city, Playa Dorada & Costa Dorada, Sosúa and Cabarete, west to east. Each is
 * sold from four airports, so where Jamaica's town page has one airport, an area page leads with Puerto Plata's (POP,
 * every area's home and the nearest) and gives the other three their fare and drive beside it.
 *
 * Nothing here is typed that the card already knows: an area's name is its zone's label, its fares are
 * getTransferPrice (the checkout's own), its drive is the zone's duration (the figure every hotel page shows). An area
 * page books nothing itself: every hotel on it links to that hotel's own page, from the airport the guest chose, whose
 * quote card is the one /transfers uses. So checkout, Stripe and the webhook never see an area.
 */

import { AIRPORT_CODES, AIRPORTS, type AirportCode } from './airports'
import { DESTINATIONS, ZONES, getTransferPrice, reopensAhead, type TransferDestination, type TransferZone, type ZoneInfo } from './airport-transfers'
import { TRANSFER_FAQS } from './airport-transfers-content'

export interface TransferArea {
  /** The path segment, /transfers/to/<slug>, and the ride area's own key ("sosua", "playa-dorada"). */
  slug: string
  /** The page title before " | MAPL Tours Dominican Republic". */
  title: string
  /** The area's short name, on the map and in its caption ("Playa Dorada" for Playa Dorada & Costa Dorada). */
  mapName: string
}

/** The airport every area is sold from first: its home, and the nearest (lib/ride-card.json `home`). */
export const HOME_AIRPORT: AirportCode = 'POP'

/** West to east along the coast. tests/unit/transfer-areas.spec.ts holds the list to the card's areas. */
export const TRANSFER_AREAS: TransferArea[] = [
  { slug: 'maimon', title: 'Puerto Plata Airport to Maimón & Amber Cove Transfers', mapName: 'Maimón' },
  { slug: 'cofresi', title: 'Puerto Plata Airport to Cofresí & Costambar Transfers', mapName: 'Cofresí' },
  { slug: 'puerto-plata', title: 'Puerto Plata Airport to Puerto Plata City Transfers', mapName: 'Puerto Plata' },
  { slug: 'playa-dorada', title: 'Puerto Plata Airport to Playa Dorada Transfers', mapName: 'Playa Dorada' },
  { slug: 'sosua', title: 'Puerto Plata Airport to Sosúa Transfers', mapName: 'Sosúa' },
  { slug: 'cabarete', title: 'Puerto Plata Airport to Cabarete Transfers', mapName: 'Cabarete' },
]

export const areaPath = (area: Pick<TransferArea, 'slug'>) => `/transfers/to/${area.slug}`

/** Exact, lower case: the canonical address. Any other casing is a different page, so it 404s. */
export function areaBySlug(slug: string): TransferArea | undefined {
  return TRANSFER_AREAS.find((a) => a.slug === slug)
}

/** The area's zone from one airport ("POP:sosua"). An area the card does not sell from that airport gives null. */
export function areaZone(area: Pick<TransferArea, 'slug'>, airport: AirportCode): ZoneInfo | null {
  return ZONES[`${airport}:${area.slug}` as TransferZone] ?? null
}

/** The area's name as the card writes it ("Playa Dorada & Costa Dorada", "Puerto Plata city"). */
export function areaName(area: Pick<TransferArea, 'slug'>): string {
  const z = areaZone(area, HOME_AIRPORT)
  if (!z) throw new Error(`The ride card sells no ride from ${HOME_AIRPORT} to ${area.slug}`)
  return z.label
}

/** "Playa Dorada and Costa Dorada": the area in a sentence or a question. */
export const areaInWords = (area: Pick<TransferArea, 'slug'>) => areaName(area).replace(/ & /g, ' and ')

/** The page's one heading: "Puerto Plata airport to Sosúa". */
export const areaHeading = (area: Pick<TransferArea, 'slug'>) => `Puerto Plata airport to ${areaName(area)}`

/** The area a rate-card row belongs to (its zone's area), or null. */
export function areaOf(d: Pick<TransferDestination, 'zone'>): TransferArea | null {
  const key = d.zone.split(':')[1]
  return TRANSFER_AREAS.find((a) => a.slug === key) ?? null
}

export const isOtherRow = (d: Pick<TransferDestination, 'id'>) => d.id.endsWith('-other')

export interface AreaHotel {
  /** The row's id from the home airport ("pop-casa-marina-beach-and-reef"). */
  id: string
  /** The same hotel's id without its airport ("casa-marina-beach-and-reef"): the row from any airport is `<code>-<key>`. */
  key: string
  /** The rate card's name: structured data, search, llms.txt. */
  name: string
  /** As the area's own page lists it ("Any other hotel or villa" for the area's catch-all row). */
  shortName: string
  oneWayUsd: number
  roundTripUsd: number
  /** A reopening still ahead ("Q1 2027"), else null. */
  reopens: string | null
  other: boolean
}

/** The area's hotels from one airport with their fares, A to Z, the "Other hotel or villa" row last (as on /transfers). */
export function areaHotels(area: Pick<TransferArea, 'slug'>, airport: AirportCode = HOME_AIRPORT, now: Date = new Date()): AreaHotel[] {
  const zone = `${airport}:${area.slug}`
  const prefix = `${airport.toLowerCase()}-`
  return DESTINATIONS.filter((d) => d.zone === zone)
    .map((d) => {
      const oneWayUsd = getTransferPrice(d.id, 'one_way')
      const roundTripUsd = getTransferPrice(d.id, 'round_trip')
      if (oneWayUsd == null || roundTripUsd == null) return null
      const other = isOtherRow(d)
      return {
        id: d.id,
        key: d.id.startsWith(prefix) ? d.id.slice(prefix.length) : d.id,
        name: d.name,
        shortName: other ? 'Any other hotel or villa' : d.name,
        oneWayUsd,
        roundTripUsd,
        reopens: reopensAhead(d.reopens, now) ?? null,
        other,
      }
    })
    .filter((h): h is AreaHotel => h !== null)
    .sort((a, b) => Number(a.other) - Number(b.other) || a.name.localeCompare(b.name, 'en'))
}

export interface FareRange { min: number; max: number }

/** "$61" or "$61 to $70". */
export function fareWords(r: FareRange): string {
  return r.min === r.max ? `$${r.min}` : `$${r.min} to $${r.max}`
}

/** The lowest and highest fare across the area's hotels, from one airport. */
export function areaFares(area: Pick<TransferArea, 'slug'>, airport: AirportCode = HOME_AIRPORT): { oneWay: FareRange; roundTrip: FareRange; hotels: number } {
  const hotels = areaHotels(area, airport)
  const range = (xs: number[]): FareRange => ({ min: Math.min(...xs), max: Math.max(...xs) })
  return { oneWay: range(hotels.map((h) => h.oneWayUsd)), roundTrip: range(hotels.map((h) => h.roundTripUsd)), hotels: hotels.length }
}

/** True while one fare, one way and round trip, covers every hotel in the area from that airport. */
export function oneFare(area: Pick<TransferArea, 'slug'>, airport: AirportCode = HOME_AIRPORT): boolean {
  const f = areaFares(area, airport)
  return f.oneWay.min === f.oneWay.max && f.roundTrip.min === f.roundTrip.max
}

/** The fare most of the area's hotels charge from the home airport, and how many: the price an area page leads with. */
export function areaUsualFare(area: Pick<TransferArea, 'slug'>): { oneWayUsd: number; roundTripUsd: number; count: number; of: number; every: boolean } {
  const named = areaHotels(area).filter((h) => !h.other)
  const tally = new Map<string, { oneWayUsd: number; roundTripUsd: number; count: number }>()
  for (const h of named) {
    const k = `${h.oneWayUsd}/${h.roundTripUsd}`
    const t = tally.get(k) ?? { oneWayUsd: h.oneWayUsd, roundTripUsd: h.roundTripUsd, count: 0 }
    t.count++
    tally.set(k, t)
  }
  // The commonest fare; a tie goes to the dearer one, so the headline never undersells the bill.
  const best = Array.from(tally.values()).sort((a, b) => b.count - a.count || b.oneWayUsd - a.oneWayUsd)[0]
  return { ...best, of: named.length, every: best.count === named.length }
}

/**
 * A zone's drive as the card states it, without its airport: "10–15 min", "about 25 min", "3–3½ hrs".
 * tests/unit/transfer-areas.spec.ts holds every zone's duration to the shapes read here.
 */
export function driveShort(zone: ZoneInfo): string {
  return zone.duration.replace(/ from [A-Z]{3}$/, '').replace(/^About /, 'about ')
}

/** The same in words for a sentence: "about 10 to 15 minutes", "about 25 minutes", "about 3 to 3½ hours". */
export function driveWords(zone: ZoneInfo): string {
  const m = /^(?:About )?(\d+½?)(?:\s*[–-]\s*(\d+½?))?\s*(min|hrs?)\b/.exec(zone.duration)
  if (!m) throw new Error(`A ride zone's duration "${zone.duration}" is not "N min", "N–M min" or "N–M hrs"`)
  const unit = m[3] === 'min' ? 'minutes' : 'hours'
  return m[2] ? `about ${m[1]} to ${m[2]} ${unit}` : `about ${m[1]} ${unit}`
}

export interface AreaAirport {
  code: AirportCode
  /** "Puerto Plata", "Punta Cana": the airport by its city. */
  city: string
  /** "Gregorio Luperón International Airport". */
  name: string
  oneWay: FareRange
  roundTrip: FareRange
  /** "10–15 min", "5–5½ hrs". */
  drive: string
  /** The longest drive in minutes, for ordering. */
  driveMaxMin: number
}

/** Every airport that sells a ride to the area, nearest first, with its fares and drive. */
export function areaAirports(area: Pick<TransferArea, 'slug'>): AreaAirport[] {
  return AIRPORT_CODES.flatMap((code) => {
    const z = areaZone(area, code)
    if (!z) return []
    const f = areaFares(area, code)
    return [{ code, city: AIRPORTS[code].city, name: AIRPORTS[code].name, oneWay: f.oneWay, roundTrip: f.roundTrip, drive: driveShort(z), driveMaxMin: z.driveMaxMin }]
  }).sort((a, b) => a.driveMaxMin - b.driveMaxMin)
}

/** The area's fare line from the home airport, the way a hotel page writes its own. */
export function areaFareSentence(area: Pick<TransferArea, 'slug'>): string {
  const f = areaFares(area)
  return `${fareWords(f.oneWay)} one way or ${fareWords(f.roundTrip)} round trip for the whole vehicle, 1 to 4 guests${oneFare(area) ? '' : ', depending on the hotel'}.`
}

export interface AreaFaq { q: string; a: string }

/** The answers that are this area's own: what it costs, how long it takes, and from the other airports. All from the card. */
export function areaFaqs(area: Pick<TransferArea, 'slug'>): AreaFaq[] {
  const place = areaInWords(area)
  const f = areaFares(area)
  const home = areaZone(area, HOME_AIRPORT)!
  const others = areaAirports(area).filter((a) => a.code !== HOME_AIRPORT)
  const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join('; ')}; and ${xs[xs.length - 1]}`)
  return [
    {
      q: `How much is a private transfer from Puerto Plata airport to ${place}?`,
      a: oneFare(area)
        ? `${fareWords(f.oneWay)} one way or ${fareWords(f.roundTrip)} round trip, for the whole vehicle and 1 to 4 guests, to every hotel in ${place}. The fare is all-in and locked at checkout.`
        : `${fareWords(f.oneWay)} one way or ${fareWords(f.roundTrip)} round trip, depending on the hotel, for the whole vehicle and 1 to 4 guests. Each hotel's own fare is on its page. The fare is all-in and locked at checkout.`,
    },
    {
      q: `How long is the drive from Puerto Plata airport to ${place}?`,
      a: `The drive from Gregorio Luperón International Airport (POP) is ${driveWords(home)}, straight to your hotel in a private vehicle for your party alone.`,
    },
    ...(others.length
      ? [{
          q: `Can I get a transfer to ${place} from Santiago, Santo Domingo or Punta Cana airport?`,
          a: `Yes, at a fixed fare for the whole vehicle and 1 to 4 guests: ${list(others.map((o) => `from ${o.city} (${o.code}), ${fareWords(o.oneWay)} one way or ${fareWords(o.roundTrip)} round trip, a drive of ${o.drive}`))}.`,
        }]
      : []),
  ]
}

/** The rides' general answers an area page repeats, by their question (tests/unit/transfer-areas.spec.ts: each exists). */
export const AREA_GENERAL_FAQS = [
  'Is the price really flat for 1–4 passengers?',
  'What happens if my flight is delayed?',
  'How do I find my driver at the airport?',
  'How do we set the pickup for our flight home?',
  'What is your cancellation policy?',
]

/** Every answer on an area page, in order: the area's own, then the general ones. */
export function faqsFor(area: Pick<TransferArea, 'slug'>): AreaFaq[] {
  const general = AREA_GENERAL_FAQS.map((q) => TRANSFER_FAQS.find((f) => f.q === q)).filter((f): f is AreaFaq => !!f)
  return [...areaFaqs(area), ...general]
}

/** An area as a link elsewhere (/transfers, a hotel page): its name, its page, its lowest one-way fare from POP, its drive. */
export interface AreaLink { name: string; href: string; fromUsd: number; drive: string }

/** Every area as a link, west to east. */
export function areaLinks(): AreaLink[] {
  return TRANSFER_AREAS.map((a) => ({ name: areaName(a), href: areaPath(a), fromUsd: areaFares(a).oneWay.min, drive: driveShort(areaZone(a, HOME_AIRPORT)!) }))
}
