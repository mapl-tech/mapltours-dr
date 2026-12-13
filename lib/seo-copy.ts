/**
 * The titles and descriptions of the site's main landing pages, every number worked out from the catalogue and the
 * rate card (getTransferPrice and the tour price rule underneath), never typed.
 *
 * A title is the page's own words before the layout's " | MAPL Tours Dominican Republic" (32 characters), so the
 * searched words come first and the part before the brand stays at 60 characters or less; a description stays at 160
 * or less (tests/unit/seo-copy.spec.ts holds both for every page here).
 */
import { BRAND } from './region'
import { AIRPORT_CODES } from './airports'
import { cheapestFare } from './airport-transfers'
import { singleExperiences } from './experiences'
import { TOUR_ZONES, TOUR_ZONE_LABEL } from './tour-zones'
import { tourPriceFacts, listAnd } from './tour-facts'
import { HOME_AIRPORT, TRANSFER_AREAS, areaFares, areaZone, driveWords, fareWords, type TransferArea } from './transfer-areas'

export const TITLE_MAX = 60
export const DESCRIPTION_MAX = 160

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']
const word = (n: number) => WORDS[n] ?? String(n)

/** "Puerto Plata, Sosúa and Cabarete": every town the tour regions name, in their order (as app/layout's description). */
export function northCoastTowns(): string {
  return listAnd(TOUR_ZONES.flatMap((z) => TOUR_ZONE_LABEL[z].split(/, | & /)))
}

/** The lowest headline price of a tour on sale: per person, or a group's whole price (lib/tour-facts). */
export function lowestTourPrice(): number {
  return Math.min(...singleExperiences.map((e) => tourPriceFacts(e).amount))
}

/** The home page's whole title (title.absolute: the brand leads it, so the layout's suffix is not added). */
export const HOME_TITLE = `${BRAND}: Puerto Plata Tours & Transfers`

export function homeDescription(): string {
  return `Private airport transfers to ${northCoastTowns()} from $${cheapestFare('one_way')} per vehicle, and ${singleExperiences.length} private tours from $${lowestTourPrice()} with hotel or cruise pickup. Book online.`
}

export const EXPLORE_TITLE = 'Private Puerto Plata Tours & Shore Excursions'

/** What the tours on sale are, by their own tags: a kind is named only while a tour on sale has it. */
const KINDS: Array<[tag: string, words: string]> = [
  ['Waterfalls', 'the Damajagua waterfalls'],
  ['City Tour', 'city tours'],
  ['ATV', 'ATVs'],
  ['Buggy', 'buggies'],
  ['Zip Line', 'zip lines'],
  ['Monkeys', 'a monkey park'],
]

/** The kinds of tour on sale, in words ("the Damajagua waterfalls", "city tours", ...): /explore's description and its share card. */
export function tourKinds(): string[] {
  return KINDS.filter(([tag]) => singleExperiences.some((e) => e.tags.includes(tag))).map(([, w]) => w)
}

export function exploreDescription(): string {
  return `${singleExperiences.length} private tours from Puerto Plata from $${lowestTourPrice()}: ${listAnd(tourKinds())}, with hotel or cruise pickup.`
}

export function transfersTitle(): string {
  return `Puerto Plata Airport Transfers from $${cheapestFare('one_way')} per Vehicle`
}

export function transfersDescription(): string {
  const areas = listAnd(TRANSFER_AREAS.map((a) => a.linkName ?? a.mapName))
  return `Private rides from ${word(AIRPORT_CODES.length)} airports to ${areas}, from $${cheapestFare('one_way')} per vehicle for 1 to 4 guests.`
}

/** "Puerto Plata Airport to Sosúa Transfer, $61 per Vehicle"; the area's short name, and shorter forms past 60 characters. */
export function areaPageTitle(area: TransferArea): string {
  const f = areaFares(area)
  const fare = f.oneWay.min === f.oneWay.max ? `$${f.oneWay.min}` : `from $${f.oneWay.min}`
  // Title case in a title: "Puerto Plata City".
  const place = (area.linkName ?? area.mapName).replace(/\bcity\b/, 'City')
  const forms = [
    `Puerto Plata Airport to ${place} Transfer, ${fare} per Vehicle`,
    `Puerto Plata Airport to ${place} Transfer, ${fare}`,
    `POP Airport to ${place} Transfer, ${fare}`,
  ]
  return forms.find((t) => t.length <= TITLE_MAX) ?? forms[forms.length - 1]
}

/** The drive from Puerto Plata airport and both fares for the whole vehicle, from the card. */
export function areaPageDescription(area: TransferArea): string {
  const f = areaFares(area)
  const home = areaZone(area, HOME_AIRPORT)
  const place = area.linkName ?? area.mapName
  const drive = home ? `, ${driveWords(home)} away` : ''
  const forms = [
    `Private transfer from Puerto Plata airport (POP) to ${place}${drive}: ${fareWords(f.oneWay)} one way or ${fareWords(f.roundTrip)} round trip per vehicle for 1 to 4 guests.`,
    `Private transfer from Puerto Plata airport (POP) to ${place}: ${fareWords(f.oneWay)} one way or ${fareWords(f.roundTrip)} round trip per vehicle for 1 to 4 guests.`,
  ]
  return forms.find((d) => d.length <= DESCRIPTION_MAX) ?? forms[forms.length - 1]
}

/** The journal's index: its subject first, the journal's name in its heading (components/BlogIndex). */
export const BLOG_TITLE = 'Puerto Plata Travel Guides: Transfers, Tours, Where to Stay'
export const BLOG_NAME = 'The MAPL Tours Journal'
/** The line under the journal's name on its index, in the title's words. */
export const BLOG_SUBJECT = 'Puerto Plata travel guides: transfers, tours, where to stay'

export function blogDescription(postCount: number): string {
  return `${postCount} guides to Puerto Plata and the north coast: transfer fares, the Damajagua waterfalls, the city tour, where to stay, getting around and a 3 to 7 day plan.`
}
