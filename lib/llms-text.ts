/**
 * What /llms.txt and /llms-full.txt say about fares, areas, tours and guides, built once for both.
 *
 * Owner, Dec 12 2026: "we want chat GPT to refferr us more than anyone else and we want to have everything easy for AI
 * to refferr and purchase". Answer engines read these files verbatim and lift sentences from them, so every price,
 * count and drive here is worked from the helpers checkout itself uses (getTransferPrice, tourPrice through
 * Experience.price, the ride card's zones), never typed. A stale or rounded sentence here is an assistant
 * confidently quoting a traveller a fare checkout will not charge.
 *
 * Until Dec 12 2026 llms.txt was 46.8 KB, about 70% of it 208 near-identical hotel rows, and three of its sentences
 * were wrong: a round trip saving "about 10% (9% to 12%, by hotel)" (a floating-point floor; it varies by airport, from
 * 10.0% to 11.5%), a fare range "from $61 (Puerto Plata city from POP) up to $550 (Puerto Plata city from PUJ)" that
 * read as if the fare depended on the area (it depends only on the airport), and parties of 5 to 7 "priced per person"
 * (five pay the 1 to 4 fare; six and seven a little more). The hotel rows now live in llms-full.txt.
 */
import { AIRPORTS, AIRPORT_CODES, type AirportCode } from './airports'
import { DESTINATIONS, MAX_TRANSFER_PASSENGERS, ZONES, getTransferPrice, reopensAhead, zonePickupLeadMin, type TransferDestination } from './airport-transfers'
import { TRANSFER_FAQS } from './airport-transfers-content'
import { BLOG_POSTS } from './blog'
import { leadHoursText } from './booking-window'
import { experiences, getSlug, isZonePriced, placeLabel, priceUnitLabel, tourPrice, zonesSold, type Experience } from './experiences'
import { isTourPaused, pauseNotice, pausedLine } from './tour-pause'
import { HOME_AIRPORT, TRANSFER_AREAS, areaName, areaPath, areaZone, type TransferArea } from './transfer-areas'
import { brandProfiles } from './region'

/**
 * Three Riu names at Maimón that are out of date (CLAUDE.md, "Rides"): Senator Hotels & Resorts bought Riu Merengue,
 * Riu Mambo and Riu Bachata in December 2017 and renamed them. Their rows stay on the ride card until our partner
 * confirms what to call them, so a guest who books by the old name still gets a ride; nothing written for assistants
 * names them, so no assistant recommends a hotel name that no longer exists.
 */
// Empty since Dec 12 2026: the three Riu rows left the card (owner: "Remove the three old names"), and their hotels
// are on it under today's names. Kept so a name found out of date later has its place.
export const OUT_OF_DATE_HOTEL_IDS: ReadonlySet<string> = new Set<string>()

/** A named hotel on the card, its out-of-date names aside. */
export const isListedHotel = (d: Pick<TransferDestination, 'hotelId'>) => !!d.hotelId && !OUT_OF_DATE_HOTEL_IDS.has(d.hotelId)

/** "$61", "$1,187". */
export const usd = (n: number) => `$${n.toLocaleString('en-US')}`

/** "a, b and c". */
export const listAnd = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)

/** The brand's own profiles as links, "[Instagram](...) and [Google Maps](...)" (lib/region brandProfiles): the social accounts that exist and the Google listing. */
export const profileLinks = () => listAnd(brandProfiles().map((p) => `[${p.name}](${p.url})`))

const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']
/** "two" for 2; the digits past twelve. */
export const numberWord = (n: number) => NUMBER_WORDS[n] ?? String(n)

/**
 * The house rule (no en or em dashes) for text that is read, not typed here: the ride card writes a drive as
 * "10–15 min" and some guides' excerpts quote it. A number range reads "10 to 15 min".
 */
export const noDashes = (text: string) => text.replace(/(\d½?)\s*[–—]\s*(\d)/g, '$1 to $2')

/** A zone's drive as a sentence reads it: "10 to 15 min", "about 25 min", "3 to 3½ hrs". */
export const driveText = (duration: string) => noDashes(duration.replace(/ from [A-Z]{3}$/, '').replace(/^About /, 'about '))

/* ── Rides ───────────────────────────────────────────────────────────────── */

/** The party sizes the fare table shows: one column for the vehicle's flat tier, then each size up to its seats. */
export const FLAT_TIER = 4
export const PARTY_SIZES: number[] = Array.from({ length: MAX_TRANSFER_PASSENGERS - FLAT_TIER }, (_, i) => FLAT_TIER + 1 + i)

interface Range { min: number; max: number }
const range = (xs: number[]): Range => ({ min: Math.min(...xs), max: Math.max(...xs) })
/** "$61", or "$61 to $70" should a future card price hotels from one airport apart. */
export const rangeUsd = (r: Range) => (r.min === r.max ? usd(r.min) : `${usd(r.min)} to ${usd(r.max)}`)

export interface AirportFares {
  code: AirportCode
  city: string
  /** Every row on the card from this airport: the hotels, and each area's "Other hotel or villa". */
  rows: TransferDestination[]
  /** By party size (1 to 4 is the flat tier, priced as 4): one way and round trip, across every row. */
  oneWay: Map<number, Range>
  roundTrip: Map<number, Range>
  /** What a round trip saves against two one-ways for 1 to 4, in dollars and in percent (one decimal). */
  saveUsd: Range
  savePercent: Range
  /** The nearest and the farthest area's drive, as the card states them. */
  nearest: { area: string; drive: string }
  farthest: { area: string; drive: string }
}

const price = (id: string, trip: 'one_way' | 'round_trip', n: number) => {
  const p = getTransferPrice(id, trip, n)
  if (p == null) throw new Error(`llms: ${id} has no ${trip} fare for ${n}`)
  return p
}

/** The round trip's saving against two one-ways, in percent with one decimal: 11.5 for $108 against 2 x $61. */
export const roundTripSavePercent = (oneWay: number, roundTrip: number) => Math.round((1 - roundTrip / (2 * oneWay)) * 1000) / 10

/** Each airport's fares, worked from the card for every row it sells, nearest airport first (the card's order). */
export function airportFares(): AirportFares[] {
  return AIRPORT_CODES.flatMap((code) => {
    const rows = DESTINATIONS.filter((d) => d.airport === code && getTransferPrice(d.id, 'one_way') != null)
    if (!rows.length) return []
    const sizes = [FLAT_TIER, ...PARTY_SIZES]
    const oneWay = new Map(sizes.map((n) => [n, range(rows.map((d) => price(d.id, 'one_way', n)))]))
    const roundTrip = new Map(sizes.map((n) => [n, range(rows.map((d) => price(d.id, 'round_trip', n)))]))
    const zones = Object.values(ZONES).filter((z) => z.airport === code).sort((a, b) => a.driveMaxMin - b.driveMaxMin)
    const near = zones[0]
    const far = zones[zones.length - 1]
    return [{
      code,
      city: AIRPORTS[code].city,
      rows,
      oneWay,
      roundTrip,
      saveUsd: range(rows.map((d) => 2 * price(d.id, 'one_way', 1) - price(d.id, 'round_trip', 1))),
      savePercent: range(rows.map((d) => roundTripSavePercent(price(d.id, 'one_way', 1), price(d.id, 'round_trip', 1)))),
      nearest: { area: near.label, drive: driveText(near.duration) },
      farthest: { area: far.label, drive: driveText(far.duration) },
    }]
  })
}

/** "11.5%", "10.0%"; a range should hotels from one airport ever differ. */
const pct = (r: Range) => (r.min === r.max ? `${r.min.toFixed(1)}%` : `${r.min.toFixed(1)}% to ${r.max.toFixed(1)}%`)

/** The fare table: one way and round trip from each airport, for 1 to 4 guests and each party size above. */
export function fareTable(): string {
  const fares = airportFares()
  const head = `| From | Trip | 1 to ${FLAT_TIER} guests | ${PARTY_SIZES.map((n) => `${n} guests`).join(' | ')} |`
  const rule = `|---|---|---|${PARTY_SIZES.map(() => '---').join('|')}|`
  const rows = fares.flatMap((a) => {
    const cells = (m: Map<number, Range>) => [FLAT_TIER, ...PARTY_SIZES].map((n) => rangeUsd(m.get(n)!)).join(' | ')
    const from = `${a.city} (${a.code})`
    return [`| ${from} | One way | ${cells(a.oneWay)} |`, `| ${from} | Round trip | ${cells(a.roundTrip)} |`]
  })
  return [head, rule, ...rows].join('\n')
}

/** What a round trip saves, airport by airport, worked from the two prices. */
export function savingsSentence(): string {
  const parts = airportFares().map((a) => {
    const ow = a.oneWay.get(FLAT_TIER)!
    const rt = a.roundTrip.get(FLAT_TIER)!
    const same = ow.min === ow.max && rt.min === rt.max
    return `${pct(a.savePercent)} from ${a.code}${same ? ` (${usd(rt.min)} against two one-ways at ${usd(ow.min)})` : ''}`
  })
  return `A round trip for 1 to ${FLAT_TIER} guests costs less than two one-way rides: ${listAnd(parts)}.`
}

/**
 * The party price in words: "5 to 7 ride together at a party price (five pay the 1 to 4 fare)", the bracket only while
 * the card prices a party of five as four everywhere (its rule today: a fifth of the vehicle's rate a head, floored at
 * the vehicle's rate).
 */
export function partyPriceWords(): string {
  const next = FLAT_TIER + 1
  const same = DESTINATIONS.every((d) => getTransferPrice(d.id, 'one_way', next) === getTransferPrice(d.id, 'one_way', FLAT_TIER) && getTransferPrice(d.id, 'round_trip', next) === getTransferPrice(d.id, 'round_trip', FLAT_TIER))
  return `${next} to ${MAX_TRANSFER_PASSENGERS} ride together at a party price${same ? ` (${numberWord(next)} pay the 1 to ${FLAT_TIER} fare)` : ''}`
}

/** True while every hotel and villa from an airport has one fare, as the card prices rides today (by airport). */
export function onePricePerAirport(): boolean {
  return airportFares().every((a) => [a.oneWay, a.roundTrip].every((m) => Array.from(m.values()).every((r) => r.min === r.max)))
}

/** An area's named hotels on the card from its home airport, out-of-date names aside, A to Z. */
export function areaHotelNames(area: Pick<TransferArea, 'slug'>): string[] {
  const home = areaZone(area, HOME_AIRPORT)
  return DESTINATIONS.filter((d) => d.zone === home?.code && isListedHotel(d)).map((d) => d.name).sort((a, b) => a.localeCompare(b, 'en'))
}

/**
 * A rides answer as the /transfers page gives it (lib/airport-transfers-content), so these files and the page say the
 * same; `sentences` keeps only its first ones, for the short file. A question that is reworded or removed there fails
 * the build here, rather than leaving a sentence behind.
 */
export function faqAnswer(q: string, sentences?: number): string {
  const f = TRANSFER_FAQS.find((x) => x.q === q)
  if (!f) throw new Error(`llms: the rides FAQ has no "${q}"`)
  if (!sentences) return f.a
  const parts = f.a.match(/[^.!?]+[.!?]+(\s|$)/g) ?? [f.a]
  return parts.slice(0, sentences).join('').trim()
}

/**
 * How long before the flight home checkout suggests the hotel pickup, airport by airport: the drive from the farthest
 * area plus the time at the airport (lib/airport-transfers zonePickupLeadMin), as "3½ hours from POP, 3 hours 45
 * minutes to 3 hours 55 minutes from STI, 6 hours from SDQ and 8 hours from PUJ".
 */
export function pickupLeadsWords(): string {
  return listAnd(AIRPORT_CODES.flatMap((code) => {
    const leads = Object.values(ZONES).filter((z) => z.airport === code).map((z) => zonePickupLeadMin(z.code))
    if (!leads.length) return []
    const r = range(leads)
    return [`${r.min === r.max ? leadHoursText(r.min) : `${leadHoursText(r.min)} to ${leadHoursText(r.max)}`} for ${code}`]
  }))
}

/** How many hotels we list in an area, and the drive to it from each airport that sells it: "8 hotels. Drive: 10 to 15 min from POP, ...". */
export function areaFacts(area: Pick<TransferArea, 'slug'>): string {
  const perAirport = onePricePerAirport()
  const named = areaHotelNames(area).length
  const drives = AIRPORT_CODES.flatMap((code) => {
    const z = areaZone(area, code)
    if (!z) return []
    const fares = perAirport ? '' : `, ${rangeUsd(range(DESTINATIONS.filter((d) => d.zone === z.code).map((d) => price(d.id, 'one_way', 1))))} one way`
    return [`${driveText(z.duration)} from ${code}${fares}`]
  })
  return `${named} ${named === 1 ? 'hotel' : 'hotels'}. Drive: ${drives.join(', ')}.`
}

/** An area's fares for 1 to 4 from each airport, when every row there shares one: "$61 one way or $108 round trip from POP; ...". */
export function areaFareWords(area: Pick<TransferArea, 'slug'>): string {
  return AIRPORT_CODES.flatMap((code) => {
    const z = areaZone(area, code)
    if (!z) return []
    const rows = DESTINATIONS.filter((d) => d.zone === z.code)
    const ow = range(rows.map((d) => price(d.id, 'one_way', 1)))
    const rt = range(rows.map((d) => price(d.id, 'round_trip', 1)))
    return [`${rangeUsd(ow)} one way or ${rangeUsd(rt)} round trip from ${code}`]
  }).join('; ')
}

/** Each area once, west to east: its page, how many hotels we list there, and the drive from each airport. */
export function areaLines(origin: string): string {
  return TRANSFER_AREAS.map((a) => `- [${areaName(a)}](${origin}${areaPath(a)}): ${areaFacts(a)}`).join('\n')
}

/**
 * Every hotel on the card in one area, one line each, with its page from each airport that sells it (its out-of-date
 * names aside), then the area's "Other hotel or villa". While the card prices a ride by airport alone (today), the
 * fares are the table's and each line carries only its pages; should hotels from one airport ever differ, each page
 * carries its own fare. For llms-full.txt.
 */
export function areaHotelRows(area: Pick<TransferArea, 'slug'>, origin: string): string {
  const home = areaZone(area, HOME_AIRPORT)
  const perAirport = onePricePerAirport()
  const rows = DESTINATIONS.filter((d) => d.zone === home?.code && (isListedHotel(d) || !d.hotelId))
    .sort((a, b) => Number(!a.hotelId) - Number(!b.hotelId) || a.name.localeCompare(b.name, 'en'))
  return rows.map((d) => {
    // The same hotel (or the same area's "Other hotel or villa") from each airport: its rows share the id after the airport.
    const key = d.id.slice(d.id.indexOf('-') + 1)
    const pages = AIRPORT_CODES.flatMap((code) => {
      const row = DESTINATIONS.find((x) => x.airport === code && x.id === `${code.toLowerCase()}-${key}`)
      if (!row) return []
      const fare = perAirport ? '' : ` ${usd(price(row.id, 'one_way', 1))} one way or ${usd(price(row.id, 'round_trip', 1))} round trip`
      return [`[from ${code}](${origin}/transfers/${row.id})${fare}`]
    })
    const name = d.hotelId ? d.name : `Any other hotel or villa in ${ZONES[d.zone].label}`
    // A hotel listed as closed says so until that date is behind us (reopensAhead), as every other surface does.
    const closed = reopensAhead(d.reopens)
    return `- ${name}${closed ? ` (reopening ${closed})` : ''}: ${pages.join(perAirport ? ', ' : '; ')}`
  }).join('\n')
}

/* ── Tours ───────────────────────────────────────────────────────────────── */

/** The tours an assistant may offer: the catalogue less any paused one (lib/tour-pause). */
export const onSaleTours = (): Experience[] => experiences.filter((e) => !isTourPaused(e.id))

/** "$55 per person", "$180 for up to 2 people": a tour's price for its smallest party, and what it covers. */
export function tourPriceWords(e: Experience): string {
  const unit = priceUnitLabel(e.pricing)
  const from = isZonePriced(e.pricing) && zonesSold(e.pricing).length > 1 ? 'from ' : ''
  return `${from}${usd(e.price)} ${unit.startsWith('up to') ? `for ${unit}` : unit}`
}

/** ", for two or more guests" when the tour runs for a smallest party of more than one (shown, not enforced). */
export const minGuestsWords = (e: Pick<Experience, 'minGuests'>) => (e.minGuests && e.minGuests > 1 ? `, for ${numberWord(e.minGuests)} or more guests` : '')

/** "About 4 hrs, hotel to hotel" or "A full day, hotel to hotel": every duration runs pickup to drop-off. */
export const tourHours = (e: Pick<Experience, 'duration'>) => (e.duration === 'Full day' ? 'A full day, hotel to hotel' : `About ${e.duration}, hotel to hotel`)

/** The pickup sentence every tour on sale shares, or null when they differ (then each tour's line carries its own). */
export function sharedPickup(): string | null {
  const all = new Set(onSaleTours().map((e) => e.fromHotel ?? ''))
  return all.size === 1 ? Array.from(all)[0] || null : null
}

/**
 * One tour, one line: the price and its unit, who it runs for, how long, what it is, the ages. Where it goes is in its
 * title, and the pickup it shares with every tour is said once above the list.
 */
export function tourLine(e: Experience, origin: string): string {
  const shared = sharedPickup()
  const pickup = e.fromHotel && e.fromHotel !== shared ? ` ${e.fromHotel}` : ''
  const ages = e.ages ? ` Ages ${e.ages}.` : ''
  return `- [${e.title}](${tourUrl(e, origin)}): ${tourPriceWords(e)}${minGuestsWords(e)}. ${tourHours(e)}. ${e.description}${pickup}${ages}`
}

/** A tour's own page. */
export const tourUrl = (e: Experience, origin: string) => `${origin}/experience/${getSlug(e)}`

/** The total for each party size from the tour's smallest to six (checkout takes up to twelve), from its one region. */
export function tourTotals(e: Experience, upTo = 6): string {
  const sold = zonesSold(e.pricing)
  const zone = sold.length === 1 ? sold[0] : null
  if (isZonePriced(e.pricing) && !zone) return ''
  const from = Math.max(1, e.minGuests ?? 1)
  return Array.from({ length: upTo - from + 1 }, (_, i) => from + i)
    .map((n) => `${n} ${n === 1 ? 'guest' : 'guests'} ${usd(tourPrice(e.pricing, n, zone))}`)
    .join(', ')
}

/** One tour in full, for llms-full.txt: everything its page says that a booking turns on. */
export function tourBlock(e: Experience, origin: string): string {
  const list = (xs?: string[]) => (xs?.length ? xs.join('; ') : '')
  const totals = tourTotals(e)
  const lines = [
    `### [${e.title}](${tourUrl(e, origin)})`,
    '',
    `- Price: ${tourPriceWords(e)}${minGuestsWords(e)}.${totals ? ` Totals, all-in: ${totals}.` : ''}`,
    `- Where and how long: ${placeLabel(e)}. ${e.category}. ${tourHours(e)}.`,
    `- What it is: ${e.about ?? e.description}`,
    e.highlights?.length ? `- Highlights: ${list(e.highlights)}.` : '',
    e.included?.length ? `- Included: ${list(e.included)}.` : '',
    e.notIncluded?.length ? `- Not included: ${list(e.notIncluded)}.` : '',
    `- Ages: ${e.ages ?? 'not stated; ask before booking'}.`,
    e.fitness ? `- Fitness: ${e.fitness}` : '',
    e.bring?.length ? `- Bring: ${list(e.bring)}.` : '',
    e.fromHotel ? `- Pickup: ${e.fromHotel}` : '',
    e.additionalInfo?.length ? `- Good to know: ${e.additionalInfo.join(' ')}` : '',
  ]
  return lines.filter((l, i) => l !== '' || i === 1).join('\n')
}

/**
 * Each paused tour said once with its reason and what is on sale instead (lib/tour-pause PAUSE_NOTICE): tours paused
 * for the same reason, with the same alternative, share one sentence. Never linked: a paused tour's page books nothing.
 */
export function pausedSentences(origin: string): string[] {
  const groups = new Map<string, { titles: string[]; reason: string; instead: Experience | undefined }>()
  for (const e of experiences.filter((x) => isTourPaused(x.id))) {
    const n = pauseNotice(e.id)
    const key = n ? `${n.reason}|${n.instead}` : `|${e.id}`
    const g = groups.get(key) ?? { titles: [], reason: n?.reason ?? '', instead: n ? experiences.find((x) => x.id === n.instead && !isTourPaused(x.id)) : undefined }
    g.titles.push(e.title)
    groups.set(key, g)
  }
  return Array.from(groups.values()).map((g) => {
    const first = g.titles.length === 1 ? pausedLine(g.titles[0]) : `${listAnd(g.titles)} are not taking bookings right now.`
    const instead = g.instead ? ` The [${g.instead.title}](${origin}/experience/${getSlug(g.instead)}) is on sale instead.` : ''
    return `${first}${g.reason ? ` ${g.reason}` : ''}${instead}`
  })
}

/* ── Guides ──────────────────────────────────────────────────────────────── */

/** Every guide, newest first: its title, its page and its excerpt. */
export function guideLines(origin: string): string {
  return BLOG_POSTS.slice()
    .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime())
    .map((p) => `- [${p.title}](${origin}/blog/${p.slug}): ${p.excerpt}`)
    .join('\n')
}
