/**
 * The share cards (Open Graph and X, 1200x630): what each page's card says, worked out from the catalogue, the rate
 * card and the journal, never typed. app/og draws them (lib/og/render); each page names its own card in its metadata
 * (lib/page-metadata pageMetadata's `image`). Owner, Dec 12 2026: "The social share cards need to be award winning".
 *
 * No prices (owner, Dec 13 2026: "do not add prices to our social share card"). A card says what is sold, where and how
 * long it takes, never what it costs, and its alt text the same; the price is on the page the card opens. Until then
 * every card but a guide's led its foot with a price, the ride maps listed each airport's fare, the fares guide's card
 * was a fare table and the gift card's face showed an amount. tests/unit/og-cards.spec.tsx refuses a "$" on any card.
 *
 * One card per kind of page:
 *   - a tour on sale (never a paused one: lib/tour-pause): its title, private, its hours and pickup, "For two or more
 *     guests" where the tour says so, its own card photo;
 *   - an area page and /transfers: the route, the whole vehicle, the drive, and a map of the north coast with the drive
 *     from the other airports (no vehicle photo: owner, Dec 5 2026, "No images for transfers");
 *   - the hotel pages in search results (lib/ride-pages isIndexedRidePage): the area card with the hotel as its title;
 *   - a journal post: its photo and its search title;
 *   - /explore, /gifts and the home page: what they sell.
 *
 * A card's address carries a version token, a hash of everything the card shows and of DESIGN_VERSION: the cards are
 * static and served for a year, and a chat app or a social network keeps a card by its address, so new words or a new
 * photo have to arrive under a new address. Bump DESIGN_VERSION when the drawing changes (lib/og/render).
 *
 * The words follow the site's rules: no em or en dashes (a range is "10 to 15 min"), the brand in full, every count and
 * drive from the helpers, and the tour partner never named. tests/unit/og-cards.spec.tsx holds them.
 */
import { BRAND, COUNTRY, SITE_HOST, SITE_ORIGIN } from '../region'
import { experiences, placeLabel, singleExperiences, slugify, type Experience } from '../experiences'
import { isTourPaused } from '../tour-pause'
import { cruiseLine, hoursWords, listAnd, minGuestsLine } from '../tour-facts'
import { AIRPORTS, AIRPORT_CODES, type AirportCode } from '../airports'
import { DESTINATIONS, ZONES, getTransferPrice, type TransferDestination, type ZoneInfo } from '../airport-transfers'
import { HOME_AIRPORT, TRANSFER_AREAS, areaAirports, areaOf, areaZone, driveShort, isOtherRow, type TransferArea } from '../transfer-areas'
import { isIndexedRidePage } from '../ride-pages'
import { BLOG_POSTS, formatPostDate, type BlogPost } from '../blog'
import { GIFT_VALID_MONTHS } from '../gift-cards'
import { CULTURE_IMAGE, HERO, SITE_IMAGES } from '../images'
import { northCoastTowns, tourKinds } from '../seo-copy'
import { TOUR_ZONES, TOUR_ZONE_LABEL } from '../tour-zones'

/** The size every platform's large card wants (Facebook, LinkedIn, WhatsApp, iMessage, X's summary_large_image). */
export const OG_WIDTH = 1200
export const OG_HEIGHT = 630

/** Part of every card's version token: bump it when the drawing (lib/og/render) changes, so cached cards refresh. */
export const DESIGN_VERSION = '2026-12-13a'

/**
 * Where a photo's square crop is held when the page's own crop point would cut a face in a square (OpenCV's YuNet,
 * Dec 12 2026, scratchpad faces/faceaudit.py at a ratio of 1.0). The Damajagua jump (111) at its centre cut the face of a
 * guest at the right edge; at 40% every face is whole.
 */
export const SQUARE_POSITION: Readonly<Record<string, string>> = {
  'tour:111': '40% 50%',
}

export interface Photo {
  /** A site path under public/ ("/media/..."): the renderer reads the file and crops it to the card's box. */
  src: string
  /** CSS object-position of the crop ("40% 50%"). */
  position: string
}

export interface AirportDrive {
  code: AirportCode
  city: string
  /** The drive from this airport: to one area ("about 75 min", "3 to 3½ hrs"), or to every area ("10 to 40 min"). */
  drive: string
}

interface Base {
  /** The card's path under /og ("tour", "puerto-plata-city-tour"). */
  segments: string[]
  /** The image's alt text: what the card says and the brand. */
  alt: string
}

export interface HomeCard extends Base {
  kind: 'home'
  /** The home page's own headline, the country set apart (in the flag's colours, as on the page). */
  headline: { before: string; flag: string; after: string }
  lede: string
  photo: Photo
}
export interface ExploreCard extends Base { kind: 'explore'; kicker: string; title: string; facts: string; second: string; photo: Photo }
export interface GiftsCard extends Base {
  kind: 'gifts'
  kicker: string
  title: string
  facts: string
  photo: Photo
  art: Photo
  /** The words on the gift card's face, where a card shows its value: what it buys. */
  face: string
}
export interface TourCard extends Base { kind: 'tour'; kicker: string; title: string; facts: string; note: string | null; photo: Photo }
export interface TransfersCard extends Base { kind: 'transfers'; kicker: string; title: string; facts: string; airports: AirportDrive[] }
export interface RideCard extends Base {
  kind: 'area' | 'hotel'
  kicker: string
  title: string
  /** A hotel's area and drive ("Sosúa · 10 to 15 min"); none for an area, whose title names it. */
  sub: string | null
  facts: string
  /** The ride area pinned on the map, and its name there. */
  map: { area: string; label: string }
  /** The drive to the area from the other airports, nearest first. */
  airports: AirportDrive[]
}
export interface BlogCard extends Base { kind: 'blog'; kicker: string; title: string; readTime: string; photo: Photo }

export type OgCard = HomeCard | ExploreCard | GiftsCard | TourCard | TransfersCard | RideCard | BlogCard

/** "Puerto Plata", "Sosúa", "Cabarete": the towns every tour picks up in, in the regions' order (as the layout names them). */
const TOWNS = TOUR_ZONES.flatMap((z) => TOUR_ZONE_LABEL[z].split(/, | & /))

/** Every card's last line: the site's address and the towns it serves. */
export const FOOTER_PARTS = [SITE_HOST, ...TOWNS]

/** A range as a card writes it: "to", never a dash ("10–15 min" is "10 to 15 min"). */
const rangeWords = (text: string) => text.replace(/\s*[–-]\s*/g, ' to ')

/** The drive as a card writes it: the card's own "10–15 min" with "to" for the range ("10 to 15 min", "about 25 min"). */
const driveText = (zone: ZoneInfo) => rangeWords(driveShort(zone))

/** A 53-bit string hash (cyrb53), short in base 36: the card's version token. */
function hash(text: string): string {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 2654435761)
    h2 = Math.imul(h2 ^ c, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)
}

/** The card's version: a hash of everything it shows and of the drawing's version. */
export function cardVersion(card: OgCard): string {
  return hash(`${DESIGN_VERSION}|${JSON.stringify(card)}`)
}

/** The card's address on this site, with its version token. */
export function cardPath(card: OgCard): string {
  return `/og/${card.segments.join('/')}?v=${cardVersion(card)}`
}

/** The card as a page's metadata names it: its absolute address on this site (a crawler has no page to resolve a path against), its size and its words. */
export function shareImage(card: OgCard): { url: string; width: number; height: number; alt: string } {
  return { url: `${SITE_ORIGIN}${cardPath(card)}`, width: OG_WIDTH, height: OG_HEIGHT, alt: card.alt }
}

/* ── Tours ─────────────────────────────────────────────────────────────── */

/** "about 4 hrs", "a full day": the outing, hotel to hotel (Experience.duration), short enough for a card. */
function hoursShort(exp: Pick<Experience, 'duration'>): string {
  if (exp.duration === 'Full day') return 'a full day'
  return /^\d+ hrs?$/.test(exp.duration) ? `about ${exp.duration}` : exp.duration
}

/** A tour on sale's card, or null for a paused tour or a package (neither has one). */
export function tourCard(exp: Experience): TourCard | null {
  if (exp.kind !== 'single' || isTourPaused(exp.id)) return null
  const pickup = cruiseLine(exp) ? 'hotel or cruise pickup' : 'hotel pickup'
  const note = minGuestsLine(exp)?.replace(/\.$/, '') ?? null
  const slug = slugify(exp.title)
  return {
    kind: 'tour',
    segments: ['tour', slug],
    kicker: placeLabel(exp),
    title: exp.title,
    facts: `Private tour · ${hoursShort(exp)} · ${pickup}`,
    note,
    photo: { src: exp.image, position: SQUARE_POSITION[`tour:${exp.id}`] ?? exp.imagePosition ?? '50% 50%' },
    alt: `${exp.title}: a private tour of ${hoursWords(exp)} with ${pickup}${note ? `. ${note}` : ''}. ${BRAND}.`,
  }
}

/* ── Rides ─────────────────────────────────────────────────────────────── */

/** The drive to the area from the other airports, nearest first (lib/transfer-areas areaAirports). */
function otherAirports(area: TransferArea): AirportDrive[] {
  return areaAirports(area)
    .filter((a) => a.code !== HOME_AIRPORT)
    .map((a) => ({ code: a.code, city: a.city, drive: rangeWords(a.drive) }))
}

/** "Puerto Plata City" for the city area, else its short name: how a card's title names an area. */
const areaTitleName = (area: TransferArea) => (area.linkName ?? area.mapName).replace(/\bcity\b/, 'City')

const WHOLE_VEHICLE = 'Whole vehicle, 1 to 4 guests'
const SIGN = 'driver waits with your name'

export function areaCard(area: TransferArea): RideCard {
  const zone = areaZone(area, HOME_AIRPORT)
  if (!zone) throw new Error(`The ride card sells no ride from ${HOME_AIRPORT} to ${area.slug}`)
  const title = `Puerto Plata Airport to ${areaTitleName(area)}`
  return {
    kind: 'area',
    segments: ['area', area.slug],
    kicker: 'Private airport transfer',
    title,
    sub: null,
    facts: `${WHOLE_VEHICLE} · ${driveText(zone)} · ${SIGN}`,
    map: { area: area.slug, label: area.mapName },
    airports: otherAirports(area),
    alt: `${title}: a private transfer for the whole vehicle, 1 to 4 guests, ${driveText(zone)} from the airport, with a map of the north coast. ${BRAND}.`,
  }
}

/** The hotel ride pages that have a card: those in search results (lib/ride-pages). */
export function hotelPagesWithCards(): TransferDestination[] {
  return DESTINATIONS.filter(isIndexedRidePage)
}

/** A hotel page's card, or null for a page out of search results (it shares its area's card or the rides card). */
export function hotelCard(d: TransferDestination): RideCard | null {
  if (!isIndexedRidePage(d)) return null
  const area = areaOf(d)
  const zone = ZONES[d.zone]
  // A hotel the rate card does not sell has no page to share, so no card.
  if (!area || !zone || getTransferPrice(d.id, 'one_way') == null) return null
  const place = area.linkName ?? area.mapName
  return {
    kind: 'hotel',
    segments: ['hotel', d.id],
    kicker: `Private transfer from ${d.airport}`,
    title: d.name,
    sub: `${place.charAt(0).toUpperCase()}${place.slice(1)} · ${driveText(zone)}`,
    facts: `${WHOLE_VEHICLE} · ${SIGN}`,
    map: { area: area.slug, label: area.mapName },
    airports: otherAirports(area),
    alt: `${d.name}, ${place}: a private transfer from ${AIRPORTS[d.airport].short} (${d.airport}) for the whole vehicle, 1 to 4 guests, ${driveText(zone)} from the airport. ${BRAND}.`,
  }
}

/**
 * The card a hotel page shares: its own when it is in search results; else, from Puerto Plata airport, its area's
 * (an "Other hotel or villa" row is the area's own catch-all); else the rides card, which covers every airport.
 */
export function hotelPageCard(d: TransferDestination): RideCard | TransfersCard {
  const own = hotelCard(d)
  if (own) return own
  const area = areaOf(d)
  return d.airport === HOME_AIRPORT && area && isOtherRow(d) ? areaCard(area) : transfersCard()
}

/** Minutes a duration on the card means at its low and high end ("10–15 min" is 10 and 15, "3–3½ hrs" 180 and 210). */
function driveSpan(duration: string): [number, number] {
  const m = /^(?:About )?(\d+)(½)?(?:\s*[–-]\s*(\d+)(½)?)?\s*(min|hrs?)\b/.exec(duration)
  if (!m) throw new Error(`A ride zone's duration "${duration}" is not "N min", "N–M min" or "N–M hrs"`)
  const scale = m[5] === 'min' ? 1 : 60
  const lo = (Number(m[1]) + (m[2] ? 0.5 : 0)) * scale
  const hi = m[3] ? (Number(m[3]) + (m[4] ? 0.5 : 0)) * scale : lo
  return [lo, hi]
}

/** "10 to 40 min", "3 to 3½ hrs": the drives from one airport to every area, shortest to longest. */
function driveRange(airport: AirportCode): string {
  const spans = Object.values(ZONES).filter((z) => z.airport === airport).map((z) => driveSpan(z.duration))
  const lo = Math.min(...spans.map((s) => s[0]))
  const hi = Math.max(...spans.map((s) => s[1]))
  const hours = hi >= 120
  const fmt = (min: number) => {
    if (!hours) return String(min)
    const h = min / 60
    return Number.isInteger(h) ? String(h) : `${Math.floor(h)}½`
  }
  const unit = hours ? 'hrs' : 'min'
  return lo === hi ? `about ${fmt(lo)} ${unit}` : `${fmt(lo)} to ${fmt(hi)} ${unit}`
}

/** Each airport the card sells rides from, in the card's order (nearest first), with its drives to the areas. */
function airportDrives(): AirportDrive[] {
  return AIRPORT_CODES.map((code) => ({ code, city: AIRPORTS[code].city, drive: driveRange(code) }))
}

export function transfersCard(): TransfersCard {
  const airports = airportDrives()
  return {
    kind: 'transfers',
    segments: ['transfers'],
    kicker: 'Private airport transfers',
    title: 'Airport to your hotel. Avoid the hassle.',
    facts: `${WHOLE_VEHICLE} · ${SIGN}`,
    airports,
    alt: `Private airport transfers to ${northCoastTowns()} from ${listAnd(airports.map((a) => `${a.city} (${a.code})`))}, for the whole vehicle, 1 to 4 guests, with a map of the north coast. ${BRAND}.`,
  }
}

/* ── The journal ───────────────────────────────────────────────────────── */

/** "Guide · updated December 12, 2026". */
function guideKicker(post: BlogPost): string {
  return `Guide · updated ${formatPostDate(post.updatedAt ?? post.publishedAt)}`
}

/** A guide's card: its photo and its search title. The fares guide too: until Dec 13 2026 its card was a fare table. */
export function blogCard(post: BlogPost): BlogCard {
  const title = post.seoTitle ?? post.title
  const date = formatPostDate(post.updatedAt ?? post.publishedAt)
  return {
    kind: 'blog',
    segments: ['blog', post.slug],
    kicker: guideKicker(post),
    title,
    readTime: `${post.readTime} min read`,
    photo: { src: post.image, position: SQUARE_POSITION[`blog:${post.slug}`] ?? post.imagePosition ?? '50% 50%' },
    alt: `${title}: a guide from ${BRAND}, updated ${date}.`,
  }
}

/* ── The main pages ────────────────────────────────────────────────────── */

export function exploreCard(): ExploreCard {
  const n = singleExperiences.length
  const kinds = tourKinds()
  const title = `${n} private tours from Puerto Plata`
  return {
    kind: 'explore',
    segments: ['explore'],
    kicker: 'Private tours',
    title,
    // The kinds as a list, without their articles: "Damajagua waterfalls · city tours · ATVs · ...".
    facts: kinds.map((k) => k.replace(/^(?:the|a|an) /, '')).join(' · '),
    second: 'Hotel or cruise pickup',
    photo: { src: HERO, position: SQUARE_POSITION['explore'] ?? '50% 50%' },
    alt: `${title}: ${listAnd(kinds)}, with hotel or cruise pickup. ${BRAND}.`,
  }
}

export function giftsCard(): GiftsCard {
  return {
    kind: 'gifts',
    segments: ['gifts'],
    kicker: 'Gift cards',
    title: 'Give a private tour or airport ride',
    // The gift card page's own terms (components/GiftCardsView): spent across bookings, valid for GIFT_VALID_MONTHS.
    facts: `Spend it across bookings · Valid for ${GIFT_VALID_MONTHS} months`,
    photo: { src: SITE_IMAGES.gifts, position: SQUARE_POSITION['gifts'] ?? '50% 50%' },
    art: { src: SITE_IMAGES.giftCard, position: '50% 50%' },
    face: 'Any tour or ride',
    alt: `Gift cards for any private tour or airport ride on the ${COUNTRY}'s north coast, valid for ${GIFT_VALID_MONTHS} months. ${BRAND}.`,
  }
}

export function homeCard(): HomeCard {
  return {
    kind: 'home',
    segments: ['home'],
    headline: { before: 'Discover the', flag: COUNTRY, after: 'beyond the resort.' },
    lede: 'Private airport rides and tours, run with the people who know the country best.',
    photo: { src: CULTURE_IMAGE, position: SQUARE_POSITION['home'] ?? '50% 50%' },
    alt: `Discover the ${COUNTRY} beyond the resort: private airport rides and private tours in ${northCoastTowns()}. ${BRAND}.`,
  }
}

/* ── Every card ────────────────────────────────────────────────────────── */

/** Every card the site serves, each once: the build renders these (app/og generateStaticParams). */
export function allCards(): OgCard[] {
  return [
    homeCard(),
    exploreCard(),
    giftsCard(),
    transfersCard(),
    ...experiences.map(tourCard).filter((c): c is TourCard => c !== null),
    ...TRANSFER_AREAS.map(areaCard),
    ...hotelPagesWithCards().map(hotelCard).filter((c): c is RideCard => c !== null),
    ...BLOG_POSTS.map(blogCard),
  ]
}

/** The card at a path under /og, or null (an unknown, paused or out-of-search page has none). */
export function cardAt(segments: string[]): OgCard | null {
  const [kind, id, ...rest] = segments
  if (rest.length) return null
  switch (kind) {
    case 'home': return id ? null : homeCard()
    case 'explore': return id ? null : exploreCard()
    case 'gifts': return id ? null : giftsCard()
    case 'transfers': return id ? null : transfersCard()
    case 'tour': {
      const exp = experiences.find((e) => slugify(e.title) === id)
      return exp ? tourCard(exp) : null
    }
    case 'area': {
      const area = TRANSFER_AREAS.find((a) => a.slug === id)
      return area ? areaCard(area) : null
    }
    case 'hotel': {
      const d = DESTINATIONS.find((x) => x.id === id)
      return d ? hotelCard(d) : null
    }
    case 'blog': {
      const post = BLOG_POSTS.find((p) => p.slug === id)
      return post ? blogCard(post) : null
    }
    default: return null
  }
}

/** The share image a page without a card of its own names: the home page's card, the site's own. */
export function siteCardImage() {
  return shareImage(homeCard())
}
