import { searchDestinations, ZONES, type TransferDestination, type TransferZone } from './airport-transfers'
import { filterExperiences, normalizeSearchText } from './explore-search'
import { singleExperiences, type Experience } from './experiences'
import { CITY_PLACES, SEARCH_PLACES } from './popular-cities'
import { TRANSFER_AREAS, areaPath, type TransferArea } from './transfer-area-list'

/**
 * What the header's search finds, for the desktop's "Where" list and the phone's search sheet alike (Dec 17 2026).
 *
 * The two lists each matched a hotel by its exact letters. A guest types "barcelo", "sosua", "cofresi" or "maimon"
 * without the accents, and each of those read "No destinations found" over hotels we sell. A hotel that was found was
 * listed once per airport, four rows of one name, with "No destinations found" printed under them, and Search then
 * opened an empty tours page. Now:
 *  - hotels come from the rides page's own search (lib/airport-transfers searchDestinations): accents, former names
 *    ("riu bachata"), typing slips and area names, each hotel once, from Puerto Plata's airport, the home of every area;
 *  - an area typed by name opens its own page, every hotel in it with its fare;
 *  - Search goes where the list points (headerSearchHref), so it never opens an empty page over a list of hotels.
 */

/** The airport every area is sold from first (lib/transfer-areas HOME_AIRPORT, not imported: it brings the page's copy into the header on every page). */
const HOME = 'POP' as const
const MAX_HOTELS = 5

export interface HeaderPlace { name: string; parish: string }

export interface HeaderHits {
  /** Nothing to search yet (under two letters): the list shows the popular destinations. */
  browsing: boolean
  places: HeaderPlace[]
  /** Every tour the words find, by the explore page's own filter, so the list and the page it opens agree. */
  tours: Experience[]
  area: TransferArea | null
  hotels: TransferDestination[]
  /** The words ask for the airport ride itself ("airport", "taxi", "punta cana"). */
  rides: boolean
  none: boolean
}

const RIDE_WORDS = new Set(['airport', 'airports', 'aeropuerto', 'transfer', 'transfers', 'traslado', 'traslados', 'taxi', 'taxis', 'cab', 'shuttle', 'ride', 'rides', 'pop', 'sti', 'sdq', 'puj'])
/** The other cities we meet flights in. A guest who types one can ride from it; no tour runs there. */
const AIRPORT_CITIES = ['santiago', 'santo domingo', 'punta cana']

const isOther = (d: Pick<TransferDestination, 'id'>) => d.id.endsWith('-other')

/** The area's own name on the rate card ("Maimón & Amber Cove"). */
export const areaLabel = (area: Pick<TransferArea, 'slug'>): string => ZONES[`${HOME}:${area.slug}` as TransferZone].label

/** The area whose name holds every word typed, each from the start of a word ("sosua", "playa dor", "amber cove"). */
function areaNamed(terms: string[]): TransferArea | null {
  if (!terms.some((t) => t.length >= 3)) return null
  return TRANSFER_AREAS.find((a) => {
    const words = normalizeSearchText(`${a.mapName} ${a.linkName ?? ''} ${areaLabel(a)}`).split(' ')
    return terms.every((t) => words.some((w) => w.startsWith(t)))
  }) ?? null
}

export function headerSearch(query: string): HeaderHits {
  const q = normalizeSearchText(query)
  if (q.length < 2) return { browsing: true, places: CITY_PLACES, tours: [], area: null, hotels: [], rides: false, none: false }
  const terms = q.split(' ')
  const places = SEARCH_PLACES.filter((p) => normalizeSearchText(p.name).includes(q) || normalizeSearchText(p.parish).includes(q))
  const tours = places.length ? [] : filterExperiences(singleExperiences, { search: query })
  const area = areaNamed(terms)
  // Where a place or a tour answers, only hotels that carry the words in their own name are worth a row beside it:
  // "atv" is three tours, not the hotel the rides search would guess at.
  const hotels = places.length || tours.length
    ? searchDestinations(query, 40, HOME)
        .filter((d) => !isOther(d) && terms.every((t) => normalizeSearchText(d.name).split(' ').some((w) => w.startsWith(t))))
        .slice(0, MAX_HOTELS)
    : searchDestinations(query, MAX_HOTELS, HOME)
  const rides = terms.some((t) => RIDE_WORDS.has(t)) || AIRPORT_CITIES.some((c) => q.includes(c))
  return { browsing: false, places, tours, area, hotels, rides, none: !places.length && !tours.length && !area && !hotels.length && !rides }
}

/** Where Search and Enter go: to what the list shows first. A tour or a place is the explore page; a hotel, its fare. */
export function headerSearchHref(query: string): string {
  const q = query.trim()
  if (!q) return '/explore'
  const hits = headerSearch(q)
  if (!hits.browsing && !hits.places.length && !hits.tours.length) {
    if (hits.area) return areaPath(hits.area)
    const hotel = hits.hotels.find((d) => !isOther(d))
    if (hotel) return `/transfers?to=${hotel.id}`
    if (hits.hotels.length || hits.rides) return '/transfers'
  }
  return `/explore?q=${encodeURIComponent(q)}`
}
