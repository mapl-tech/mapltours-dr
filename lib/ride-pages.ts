/**
 * The hotel ride pages (/transfers/<id>, app/transfers/[resort]): which are in search results, and their titles and
 * descriptions, from the rate card itself.
 *
 * Dec 12 2026, from an audit of the live site: the 208 pages (46 hotels and 6 "Other hotel or villa" rows, from each
 * of four airports) shared 94 to 97% of their words pair by pair, their titles ran 80 to 120 characters, and every
 * description named "Puerto Plata" as the hotel's place, whatever the area. So:
 *   - in search results: the 46 hotels from Puerto Plata airport (POP), the airport every area is sold from first and
 *     the one nearly every guest flies into, less the out-of-date hotel names below;
 *   - out of them (noindex, follow; still linked and reachable): the same hotels from Santiago, Santo Domingo and
 *     Punta Cana (138 pages whose words differ from their POP page only in the airport and the fare), every area's
 *     "Other hotel or villa" (24), and the out-of-date names. The sitemap lists only the indexed ones (app/sitemap.ts).
 */
import { AIRPORTS } from './airports'
import { ZONES, getTransferPrice, type TransferDestination } from './airport-transfers'
import { TRANSFER_AREAS, areaOf, driveShort, isOtherRow } from './transfer-areas'

/** The airport whose hotel pages are in search results: every area's home and nearest airport (lib/transfer-areas HOME_AIRPORT). */
export const INDEXED_RIDE_AIRPORT = 'POP'

/**
 * Hotel names on the card that are out of date, by hotel id (docs/partners/dr-hotels.json). Senator Hotels & Resorts
 * bought Riu Merengue, Riu Mambo and Riu Bachata at Maimón in December 2017 (Diario Libre, Dec 3 2017): Riu Merengue
 * is now Playabachata and Riu Bachata Senator Puerto Plata (Paxnews, 2018), and Riu Mambo's fate is not confirmed
 * (CLAUDE.md, "Rides"). Their pages stay up for anyone who books by the old name, out of search results, until the
 * hotel list is fixed with Lasanc.
 */
// Empty since Dec 12 2026: the three Riu rows left the card and their pages redirect (next.config.mjs). Kept so a
// name found out of date later can be held out of search until it is fixed.
export const OUTDATED_HOTEL_IDS: ReadonlySet<string> = new Set<string>()

/** Whether a hotel ride page belongs in search results and the sitemap. */
export function isIndexedRidePage(d: Pick<TransferDestination, 'id' | 'airport' | 'hotelId'>): boolean {
  return d.airport === INDEXED_RIDE_AIRPORT && !isOtherRow(d) && !(d.hotelId && OUTDATED_HOTEL_IDS.has(d.hotelId))
}

/** The page's place: the hotel's name, or "Any Hotel or Villa in Sosúa" for an area's catch-all row. */
export function ridePageName(d: Pick<TransferDestination, 'id' | 'name' | 'zone'>): string {
  if (!isOtherRow(d)) return d.name
  const area = areaOf(d)
  const short = area ? TRANSFER_AREAS.find((a) => a.slug === area.slug)?.mapName : null
  return `Any Hotel or Villa in ${short ?? ZONES[d.zone]?.label ?? 'the Area'}`
}

/** A results page shows about 60 characters of a title before the layout's " | MAPL Tours Dominican Republic". */
export const RIDE_TITLE_MAX = 60

/**
 * "Barceló Puerto Plata Airport Transfer from POP: $61": the place first, the airport, the one-way fare
 * (getTransferPrice, the checkout's own). Shorter forms when a long name would pass RIDE_TITLE_MAX.
 */
export function ridePageTitle(d: TransferDestination): string {
  const ow = getTransferPrice(d.id, 'one_way')
  const fare = ow != null ? `$${ow}` : null
  const name = ridePageName(d)
  const code = d.airport
  const forms = isOtherRow(d)
    ? [
        `${name}: Airport Transfer from ${code}${fare ? `, ${fare}` : ''}`,
        `${name}: Transfer from ${code}${fare ? `, ${fare}` : ''}`,
        `${name} from ${code}${fare ? `, ${fare}` : ''}`,
      ]
    : [
        `${name} Airport Transfer from ${code}${fare ? `: ${fare}` : ''}`,
        `${name} Transfer from ${code}${fare ? `: ${fare}` : ''}`,
        `${name} from ${code}${fare ? `: ${fare}` : ''}`,
      ]
  return forms.find((f) => f.length <= RIDE_TITLE_MAX) ?? forms[forms.length - 1]
}

/** A results page shows about 160 characters of a description. */
export const RIDE_DESCRIPTION_MAX = 160

/** The drive as a sentence writes it, with "to" for a range: "10 to 15 min", "about 25 min", "3 to 3½ hrs". */
export function driveInWords(d: Pick<TransferDestination, 'zone'>): string | null {
  const z = ZONES[d.zone]
  return z ? driveShort(z).replace(/\s*[–-]\s*/g, ' to ') : null
}

/**
 * "Private ride from Puerto Plata airport (POP) to Casa Marina Beach & Reef, Sosúa (10 to 15 min): $61 one way, $108
 * round trip per vehicle for 1 to 4 guests." The area goes when the sentence would pass RIDE_DESCRIPTION_MAX, then the
 * drive. Fares from getTransferPrice.
 */
export function ridePageDescription(d: TransferDestination): string {
  const from = AIRPORTS[d.airport]
  const ow = getTransferPrice(d.id, 'one_way')
  const rt = getTransferPrice(d.id, 'round_trip')
  const area = areaOf(d)
  const where = isOtherRow(d) ? ridePageName(d).replace(/^Any Hotel or Villa/, 'any hotel or villa') : d.name
  // The area by the name a guest knows it ("Playa Dorada", "Puerto Plata city"), the one its own page's links use.
  const areaShort = area ? (area.linkName ?? area.mapName) : null
  const areaClause = areaShort && !isOtherRow(d) ? `, ${areaShort}` : ''
  const drive = driveInWords(d)
  const fares = ow != null && rt != null ? `: $${ow} one way, $${rt} round trip per vehicle for 1 to 4 guests.` : '.'
  const head = `Private ride from ${from.short} (${d.airport}) to ${where}`
  const forms = [
    `${head}${areaClause}${drive ? ` (${drive})` : ''}${fares}`,
    `${head}${drive ? ` (${drive})` : ''}${fares}`,
    `${head}${fares}`,
  ]
  return forms.find((f) => f.length <= RIDE_DESCRIPTION_MAX) ?? forms[forms.length - 1]
}
