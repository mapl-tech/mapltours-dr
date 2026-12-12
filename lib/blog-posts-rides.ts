/**
 * Blog posts about the airport rides to the Dominican Republic's north coast (written Dec 10 2026, when one
 * partner on the coast took over the rides and the tours): from Puerto Plata's own airport (POP), and from
 * Santiago (STI), Santo Domingo (SDQ) and Punta Cana (PUJ), to the six areas on the ride card, from Maimón
 * in the west to Cabarete in the east. Every fare is read from the ride card through lib/blog-prices
 * (blogRideZoneFrom, blogRideRange), every drive time from ZONES, never typed; someone else's price is
 * written "US$25". Tested by tests/unit/blog-ride-prices.spec.ts.
 *
 * The rest of what a post says about the service is read from where the site keeps it, so a rule that
 * moves takes the posts with it: the suggested pickup for the flight home (zonePickupLeadMin), the time at
 * the airport it allows for and the notice a booking needs (lib/booking-window), the cancellation window
 * and charge (lib/refund-pricing), the vehicle's seats, the brand and the contact address. A sentence that
 * holds only while the card says so is worked out from the card: "one fare covers every area" is said only
 * while one fare does, and the order of the four airports ("Puerto Plata's is the nearest", "Punta Cana's
 * is the longest ride") is checked against the drive times below, so a card that changes it fails the
 * build instead of leaving a false sentence. Hotels are named only as the ride card names them, the vehicle
 * and the arrivals routine only as the rides page's FAQ describes them (lib/airport-transfers-content), and
 * the partner is never named.
 */
import { blockStrings, type BlogBlock, type BlogPost } from './blog'
import { MAPL_AUTHOR } from './blog-author'
import { blogFrom, blogRideRange, blogRideZoneFrom } from './blog-prices'
import { DESTINATIONS, MAX_TRANSFER_PASSENGERS, ZONES, getTransferPrice, zonePickupLeadMin, type TransferTripType, type TransferZone, type ZoneInfo } from './airport-transfers'
import { AIRPORT_CODES, AIRPORTS, type AirportCode } from './airports'
import { AIRPORT_TIME_MIN, MIN_LEAD_TIME_HOURS, leadHoursText } from './booking-window'
import { experiences, getExperienceBySlug, slugify } from './experiences'
import { ADMIN_CHARGE_PERCENT, CANCELLATION_WINDOW_HOURS } from './refund-pricing'
import { BRAND, CONTACT_EMAIL } from './region'
import { TOUR_ZONE_OF_AREA } from './tour-zones'
import { isTourPaused } from './tour-pause'
import { areaMdLink as areaLink } from './transfer-areas'

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']
const inWords = (n: number) => WORDS[n] ?? String(n)

const listAnd = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)

/** A zone from the card. A code that is not on it fails the build here, never prints "undefined". */
function zone(code: TransferZone): ZoneInfo {
  const z = ZONES[code]
  if (!z) throw new Error(`A ride post names zone ${code}, which is not on the ride card`)
  return z
}

/** The areas an airport's rides go to, in the card's order. */
function zonesFrom(airport: AirportCode): ZoneInfo[] {
  const zs = Object.values(ZONES).filter((z) => z.airport === airport)
  if (!zs.length) throw new Error(`A ride post names ${airport}, and the ride card sells no ride from it`)
  return zs
}

/** "10–15 min", "about 25 min": the drive as the card states it, without the airport the sentence already names. */
const drive = (code: TransferZone) => zone(code).duration.replace(/ from [A-Z]{3}$/, '').replace(/^About /, 'about ')

/** "Playa Dorada": an area's first name, for a sentence that names several ("Playa Dorada & Costa Dorada" on the card). */
const short = (z: ZoneInfo) => z.label.split(' & ')[0]

/** The longest drive the card gives from an airport to any of its areas, in minutes. */
const longestDrive = (airport: AirportCode) => Math.max(...zonesFrom(airport).map((z) => z.driveMaxMin))

/**
 * The shorter end of a zone's drive, in minutes, read from the duration the card shows ("20–25 min" is 20,
 * "About 25 min" 25, "3–3½ hrs" 180): it orders areas whose longest drive is the same, so "nearest first" puts
 * 20–25 min before about 25 min.
 */
function shortestDrive(z: ZoneInfo): number {
  const m = /^(?:About )?(\d+)(½)?/.exec(z.duration)
  if (!m) return z.driveMaxMin
  const n = Number(m[1]) + (m[2] ? 0.5 : 0)
  return /\bhrs?\b/.test(z.duration) ? n * 60 : n
}
const nearestFirst = (a: ZoneInfo, b: ZoneInfo) => a.driveMaxMin - b.driveMaxMin || shortestDrive(a) - shortestDrive(b)

/** The area farthest from an airport by the card's drive times. */
const farthest = (airport: AirportCode) => [...zonesFrom(airport)].sort(nearestFirst).reverse()[0]

/**
 * The four airports, nearest the coast first. The posts are written around this order (Puerto Plata's own
 * airport the nearest, Santiago's next, then Santo Domingo's, and Punta Cana's the longest ride), so a card
 * whose drive times change it fails the build here, where the sentences that rely on it are.
 */
const AIRPORTS_BY_DRIVE: AirportCode[] = [...AIRPORT_CODES].sort((a, b) => longestDrive(a) - longestDrive(b))
if (AIRPORTS_BY_DRIVE.join() !== 'POP,STI,SDQ,PUJ') {
  throw new Error(`The ride posts are written for POP, STI, SDQ and PUJ in that order of distance, and the ride card's drives give ${AIRPORTS_BY_DRIVE.join(', ')}`)
}
// "Puerto Plata's airport is the nearest to every hotel we serve": nearest for each area on its own, not only overall.
for (const z of zonesFrom('POP')) {
  for (const other of AIRPORT_CODES) {
    const o = ZONES[`${other}:${z.area}`]
    if (o && o.driveMaxMin < z.driveMaxMin) throw new Error(`The ride posts say POP is the nearest airport to every area, and ${other} is nearer to ${z.label}`)
  }
}
// "Our tours pick you up in every one of these areas": each ride area is in the tours' pickup zone.
for (const z of zonesFrom('POP')) {
  if (!TOUR_ZONE_OF_AREA[z.area]) throw new Error(`The ride posts say the tours pick up in every ride area, and ${z.label} is in no tour zone`)
}

/** "six": how many areas the card serves from an airport, in words. */
const areaCount = (airport: AirportCode) => inWords(zonesFrom(airport).length)

/** "$61": the lowest one-way fare to a hotel in the zone, for 1 to 4 travelers (lib/blog-prices). */
const oneWay = (code: TransferZone) => blogRideZoneFrom(zone(code).code, 'one_way')

/** The same, round trip. */
const roundTrip = (code: TransferZone) => blogRideZoneFrom(zone(code).code, 'round_trip')

/**
 * "$61": the fare from an airport when one fare, the same for every hotel, covers every area it serves, and
 * null when the card prices the areas differently. A sentence that says "one fare" asks this first.
 */
function oneFare(airport: AirportCode, trip: TransferTripType): string | null {
  const fares = zonesFrom(airport).map((z) => blogRideRange(z.code, trip))
  return fares.every((f) => f === fares[0]) && !fares[0].includes(' to ') ? fares[0] : null
}

/** "$61": the lowest fare from an airport to any of its areas, for 1 to 4 travelers. */
function lowestFrom(airport: AirportCode, trip: TransferTripType = 'one_way'): string {
  return `$${Math.min(...zonesFrom(airport).map((z) => Number(blogRideZoneFrom(z.code, trip).slice(1))))}`
}

/**
 * "one fare covers every area, $61 one way or $108 round trip": what a ride from this airport costs, in the
 * words that are true of the card today, one fare while the card has one and the lowest fares otherwise.
 */
function faresFrom(airport: AirportCode): string {
  const ow = oneFare(airport, 'one_way')
  const rt = oneFare(airport, 'round_trip')
  return ow && rt
    ? `one fare covers every area, ${ow} one way or ${rt} round trip`
    : `fares start at ${lowestFrom(airport, 'one_way')} one way and ${lowestFrom(airport, 'round_trip')} round trip`
}

/**
 * "about 11% less than two one-way rides": the round trip's saving, worked out from the zone's own fares.
 * The sentence says the round trip costs less, so a card where it does not fails the build here.
 */
function roundTripSaving(code: TransferZone): string {
  const ow = Number(oneWay(code).slice(1))
  const rt = Number(roundTrip(code).slice(1))
  const pct = Math.round((1 - rt / (2 * ow)) * 100)
  if (!(pct > 0)) throw new Error(`A ride post says a round trip from ${code} costs less than two one-way rides, and the card says it does not`)
  return `about ${pct}% less than two one-way rides`
}

/** "3½ hours": the hotel pickup checkout suggests before a flight home from this zone's airport. */
const lead = (code: TransferZone) => leadHoursText(zonePickupLeadMin(zone(code).code))

/**
 * "70–75 min to Puerto Plata city, Playa Dorada and Cabarete; about 75 min to Maimón; ...": an airport's drives,
 * shortest first, the areas with the same drive named together; "3–3½ hrs to every area" when the card gives
 * one drive for all of them.
 */
function drivesFrom(airport: AirportCode): string {
  const groups = new Map<string, ZoneInfo[]>()
  for (const z of [...zonesFrom(airport)].sort(nearestFirst)) {
    const d = drive(z.code)
    groups.set(d, [...(groups.get(d) ?? []), z])
  }
  const parts = Array.from(groups.entries()).map(([d, zs]) => `${d} to ${listAnd(zs.map(short))}`)
  if (parts.length === 1) return `${Array.from(groups.keys())[0]} to every area`
  return `${parts.slice(0, -1).join('; ')}; and ${parts[parts.length - 1]}`
}

/**
 * "3½ hours before the flight, from every area", or "3 hours 45 minutes before the flight for Puerto Plata city
 * and Cabarete; and 3 hours 55 minutes for Sosúa": the suggested pickups from one airport, grouped by lead
 * and read from the zones, so the sentence stays true when a drive on the card changes.
 */
function leadsFrom(airport: AirportCode): string {
  const byLead = new Map<number, ZoneInfo[]>()
  for (const z of zonesFrom(airport)) {
    const min = zonePickupLeadMin(z.code)
    byLead.set(min, [...(byLead.get(min) ?? []), z])
  }
  const sorted = Array.from(byLead.entries()).sort((a, b) => a[0] - b[0])
  if (sorted.length === 1) return `${leadHoursText(sorted[0][0])} before the flight, from every area`
  const parts = sorted.map(([min, zs], i) => `${leadHoursText(min)}${i === 0 ? ' before the flight' : ''} for ${listAnd(zs.map(short))}`)
  return `${parts.slice(0, -1).join('; ')}; and ${parts[parts.length - 1]}`
}

/**
 * One list line per area from an airport, shortest drive first by the card's own times: "Sosúa: 10–15 min from
 * POP, $61 one way. <note>". The drive names its airport, so the fare beside it always has one. A note for an
 * area the airport does not serve fails the build.
 */
function areaList(airport: AirportCode, notes: Record<string, string> = {}): string[] {
  const zs = zonesFrom(airport)
  for (const area of Object.keys(notes)) {
    if (!zs.some((z) => z.area === area)) throw new Error(`A ride post writes a note for ${area} from ${airport}, and the card has no such area`)
  }
  return [...zs]
    .sort((a, b) => nearestFirst(a, b) || a.baseRate - b.baseRate)
    .map((z) => `${z.label}: ${z.duration}, ${blogRideRange(z.code, 'one_way')} one way.${notes[z.area] ? ` ${notes[z.area]}` : ''}`)
}

/** Where each area lies, for the lists from the farther airports. Geography, so the same from every airport. */
const WHERE: Record<string, string> = {
  'puerto-plata': 'The city itself, from the Malecón to the old town.',
  'playa-dorada': 'The resorts just east of the city.',
  cofresi: 'West of the city.',
  maimon: 'Around the Amber Cove cruise terminal, the farthest west.',
  sosua: "Just east of Puerto Plata's airport.",
  cabarete: 'The farthest east.',
}

/**
 * "Sosúa is 80–85 min away and Cabarete 70–75 min", or "Sosúa and Cabarete are each 3–3½ hrs away" when the
 * card gives the two areas the same drive from this airport.
 */
function twoDrives(airport: AirportCode, a: string, b: string): string {
  const [za, zb] = [zone(`${airport}:${a}`), zone(`${airport}:${b}`)]
  return drive(za.code) === drive(zb.code)
    ? `${short(za)} and ${short(zb)} are each ${drive(za.code)} away`
    : `${short(za)} is ${drive(za.code)} away and ${short(zb)} ${drive(zb.code)}`
}

/** "$264 one way to either", or "$132 one way to Sosúa and $140 to Cabarete" when the card prices them apart. */
function twoFares(airport: AirportCode, a: string, b: string): string {
  const [za, zb] = [zone(`${airport}:${a}`), zone(`${airport}:${b}`)]
  return oneWay(za.code) === oneWay(zb.code)
    ? `${oneWay(za.code)} one way to either`
    : `${oneWay(za.code)} one way to ${short(za)} and ${oneWay(zb.code)} to ${short(zb)}`
}

/** "Casa Marina Beach & Reef, Alicia Beach Hotel and Anton Reef": hotels on the card in a zone, by hotel id. One that is not there fails the build. */
function hotels(code: TransferZone, ids: string[]): string {
  return listAnd(ids.map((id) => {
    const d = DESTINATIONS.find((x) => x.zone === code && x.hotelId === id)
    if (!d) throw new Error(`A ride post names hotel ${id} in ${code}, which is not on the ride card there`)
    return d.name
  }))
}

/** "[VH Gran Ventana Beach Resort](/transfers/pop-vh-gran-ventana-beach-resort)": a hotel's own page, for a row on the card. */
function hotelLink(id: string): string {
  const d = DESTINATIONS.find((x) => x.id === id)
  if (!d) throw new Error(`A ride post links /transfers/${id}, which is not on the ride card`)
  return `[${d.name}](/transfers/${d.id})`
}

/** "[Damajagua Falls: Climb, Jump & Slide](/experience/...)": a tour's page, its slug worked out from its title as the site's own links are. */
function tourLink(id: number, text?: string): string {
  if (isTourPaused(id)) throw new Error(`A ride post links tour ${id}, which is paused (lib/tour-pause): its page takes no bookings`)
  const e = experiences.find((x) => x.id === id)
  if (!e) throw new Error(`A ride post links tour ${id}, which is not in the catalogue`)
  const slug = slugify(e.title)
  if (getExperienceBySlug(slug)?.id !== id) throw new Error(`A ride post links /experience/${slug}, which does not lead to tour ${id}`)
  return `[${text ?? e.title}](/experience/${slug})`
}

const blockText = (b: BlogBlock): string[] => blockStrings(b)

/** Words a reader reads: link targets left out. */
function rideBodyWords(body: BlogBlock[]): number {
  return body.flatMap(blockText).join(' ').replace(/\]\([^)]*\)/g, ']').split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length
}

function ridePost(p: Omit<BlogPost, 'category' | 'readTime' | 'publishedAt' | 'author'>): BlogPost {
  return {
    ...p,
    category: 'Guides',
    readTime: Math.max(1, Math.ceil(rideBodyWords(p.body) / 220)),
    publishedAt: '2026-12-10',
    author: MAPL_AUTHOR,
  }
}

/** What happens at arrivals, the same at all four airports (the rides page's FAQ). */
const AT_ARRIVALS = `After immigration and customs, walk out through the arrivals doors, where your driver waits holding a sign with your name. The vehicle may not carry our name, so look for the sign with yours. We follow your flight, so if you land late your driver waits at no extra charge. Before your pickup we send you your driver's name, the vehicle and its plate, and how to reach them.`

/** The vehicle, as the rides page's FAQ describes it. */
const VEHICLE = `Every ${BRAND} ride is private: an air-conditioned minivan with WiFi, reserved for your party alone, with bottled water and soft drinks on board.`

/** How the fare is counted. "Never for less than the fare for four" is the card's rule for 5 to 7 (lib/airport-transfers legRate). */
const PER_VEHICLE = `The fare is per vehicle and all-in: nothing is added at checkout, so four travelers pay what one pays. Groups of 5 to ${MAX_TRANSFER_PASSENGERS} still ride together in one private vehicle, priced per person and never for less than the fare for four; for a bigger group, write to ${CONTACT_EMAIL} for a quote.`

/** "Is it priced per person?", for the FAQ blocks. */
const NOT_PER_PERSON = `No. The fare is per vehicle for 1 to 4 travelers, so four pay what one pays. Groups of 5 to ${MAX_TRANSFER_PASSENGERS} still ride together in one private vehicle and are priced per person, never for less than the fare for four.`

const PAY_AND_CANCEL = `You pay online when you book, in US dollars. Cancel within ${CANCELLATION_WINDOW_HOURS} hours of booking and you get the amount paid back, less a ${ADMIN_CHARGE_PERCENT} administration charge; after that, the fare is non-refundable.`

/** How the flight home is set, before the leads that follow it. */
const HOME_PICKUP = `Enter the time your flight home departs when you book, and checkout suggests a hotel pickup that allows for the drive and ${leadHoursText(AIRPORT_TIME_MIN)} at the airport.`

const IN_THE_LOBBY = 'You can change it. Be checked out and in the lobby at that time.'

const BOOK_AHEAD = `Online booking closes ${MIN_LEAD_TIME_HOURS} hours before the pickup, which for the ride to your hotel is when your flight lands. For anything sooner, email ${CONTACT_EMAIL} with your flight number, hotel and party size, and we will tell you whether a driver is free.`

/** To the fares guide: every airport and area on one page. */
const ALL_FARES = 'Comparing airports? [Every fare and drive time, from all four, is on one page](/blog/puerto-plata-transfer-prices).'

const OTHER_HOTEL = 'A villa or apartment that is not on our list goes under "Other hotel or villa" in its area, priced like the hotels around it.'

/** Once on the coast: the tour guides, by link only, so no tour price sits in a ride post's sentence. */
const TOURS_ON_THE_COAST = `Yes. Our tours are private, just your group with your own guide and air-conditioned vehicle, and they pick you up at your hotel in every area above. Our guides cover [the Damajagua waterfalls](/blog/damajagua-waterfalls-puerto-plata), [a Puerto Plata city tour](/blog/puerto-plata-city-tour), [ATV and buggy rides](/blog/atv-and-buggy-tours-puerto-plata) and [how to spend 3, 5 or 7 days on the coast](/blog/puerto-plata-itinerary).`

const FARTHEST_FROM_POP = farthest('POP')

/** "Puerto Plata (POP)": an airport by its city and code, as the rides page names it (lib/airports). */
const airportName = (a: AirportCode) => `${AIRPORTS[a].city} (${a})`

/** One row per area from an airport, nearest first: the area, the one-way and round-trip fare for 1 to 4, then the drive (the fares first, so a phone shows them without scrolling). */
function fareRows(airport: AirportCode): string[][] {
  return [...zonesFrom(airport)].sort(nearestFirst).map((z) => [z.label, blogRideRange(z.code, 'one_way'), blogRideRange(z.code, 'round_trip'), drive(z.code)])
}

/** The ride a party's price is read from: the cheapest hotel row from an airport (every row, while one fare covers them). */
function cheapestRide(airport: AirportCode): string {
  const rides = DESTINATIONS.filter((d) => d.zone.startsWith(`${airport}:`)).map((d) => ({ id: d.id, fare: getTransferPrice(d.id, 'one_way', 1) ?? Infinity }))
  if (!rides.length) throw new Error(`The fares post prices parties from ${airport}, and the card sells no ride from it`)
  return rides.sort((a, b) => a.fare - b.fare)[0].id
}

/** "$72": what a party of n pays one way from an airport, read through checkout's own price function. */
function partyFare(airport: AirportCode, n: number): string {
  const f = getTransferPrice(cheapestRide(airport), 'one_way', n)
  if (f == null) throw new Error(`The fares post prices a party of ${n} from ${airport}, and the card gives no fare`)
  return `$${f}`
}

/** "" while one fare covers every area from the airport, "from " otherwise: a party's fare is then the lowest. */
const fromIfMany = (airport: AirportCode) => (oneFare(airport, 'one_way') ? '' : 'from ')

/** "$61 one way or $108 round trip": an airport's one fare, or its lowest, for 1 to 4. */
function faresShort(airport: AirportCode): string {
  const ow = oneFare(airport, 'one_way')
  const rt = oneFare(airport, 'round_trip')
  return ow && rt ? `${ow} one way or ${rt} round trip` : `from ${lowestFrom(airport, 'one_way')} one way or ${lowestFrom(airport, 'round_trip')} round trip`
}

export const RIDE_POSTS: BlogPost[] = [
  ridePost({
    slug: 'puerto-plata-transfer-prices',
    title: 'Puerto Plata Transfer Prices: Fares and Drive Times From Every Airport',
    seoTitle: 'Puerto Plata Transfer Prices and Drive Times',
    excerpt: `Private transfers to Puerto Plata, Sosúa and Cabarete for up to four: ${oneWay('POP:puerto-plata')} from POP, ${oneWay('STI:puerto-plata')} from Santiago, ${oneWay('SDQ:puerto-plata')} from Santo Domingo, ${oneWay('PUJ:puerto-plata')} from Punta Cana.`,
    image: '/media/partners/lasanc/city-tour-cable-car/gallery-9e9a0167ec5b.webp',
    featured: true,
    updatedAt: '2026-12-12',
    relatedSlugs: ['puerto-plata-airport-transfers', 'puerto-plata-airports-guide', 'punta-cana-airport-to-puerto-plata'],
    body: [
      {
        type: 'p',
        text: `A private transfer from Puerto Plata's airport (POP) to a hotel anywhere on the coast, from ${areaLink('maimon', 'Maimón')} to ${areaLink('cabarete', 'Cabarete')}, costs ${faresShort('POP')}, for the whole vehicle and up to four people. From Santiago (STI) it is ${faresShort('STI')}, from Santo Domingo (SDQ) ${faresShort('SDQ')}, and from Punta Cana (PUJ) ${faresShort('PUJ')}. Every fare is all-in and paid online when you book.`,
      },
      {
        type: 'p',
        text: `The tables give each of the ${areaCount('POP')} areas we serve, nearest first, with the drive as our routing gives it, without traffic, and the fare for 1 to 4 travelers. [Choose your airport and hotel to book](/transfers).`,
      },
      { type: 'h2', text: 'Transfer prices from Puerto Plata airport (POP)' },
      { type: 'table', caption: `From ${airportName('POP')}: private transfer, 1 to 4 travelers`, head: ['Area', 'One way', 'Round trip', 'Drive'], rows: fareRows('POP') },
      { type: 'h2', text: 'Transfer prices from Santiago airport (STI)' },
      { type: 'table', caption: `From ${airportName('STI')}: private transfer, 1 to 4 travelers`, head: ['Area', 'One way', 'Round trip', 'Drive'], rows: fareRows('STI') },
      { type: 'h2', text: 'Transfer prices from Santo Domingo airport (SDQ)' },
      { type: 'table', caption: `From ${airportName('SDQ')}: private transfer, 1 to 4 travelers`, head: ['Area', 'One way', 'Round trip', 'Drive'], rows: fareRows('SDQ') },
      { type: 'h2', text: 'Transfer prices from Punta Cana airport (PUJ)' },
      { type: 'table', caption: `From ${airportName('PUJ')}: private transfer, 1 to 4 travelers`, head: ['Area', 'One way', 'Round trip', 'Drive'], rows: fareRows('PUJ') },
      { type: 'p', text: `${OTHER_HOTEL} A round trip covers both rides, to your hotel when you land and back for your flight home, and from POP to Sosúa it costs ${roundTripSaving('POP:sosua')}.` },
      { type: 'h2', text: `What does a group of 5 to ${MAX_TRANSFER_PASSENGERS} pay?` },
      { type: 'p', text: `${PER_VEHICLE} One way, that comes to:` },
      {
        type: 'table',
        caption: 'One-way fare for the whole party, by airport',
        head: ['Airport', '1 to 4', '5', '6', '7'],
        rows: AIRPORTS_BY_DRIVE.map((a) => [airportName(a), ...[4, 5, 6, 7].map((n) => `${fromIfMany(a)}${partyFare(a, n)}`)]),
      },
      { type: 'h2', text: 'When should you leave your hotel for your flight home?' },
      { type: 'p', text: `${HOME_PICKUP} Counted back from departure, checkout suggests:` },
      { type: 'list', items: AIRPORTS_BY_DRIVE.map((a) => `For a flight from ${airportName(a)}: ${leadsFrom(a)}.`) },
      { type: 'p', text: IN_THE_LOBBY },
      { type: 'h2', text: 'What is included in the fare?' },
      { type: 'p', text: `${VEHICLE} ${AT_ARRIVALS}` },
      { type: 'p', text: `${PAY_AND_CANCEL} [See the fare to your hotel](/transfers).` },
      { type: 'h2', text: 'Can I book a ride from the Amber Cove or Taino Bay cruise terminal?' },
      {
        type: 'p',
        text: `Not online: our fares run from the four airports. Our tours do pick you up just outside both terminals and plan the day around your ship's all-aboard time, [so a day ashore is covered](/blog/puerto-plata-shore-excursions). For a ride from the port to a hotel, write to ${CONTACT_EMAIL} with the date, the terminal and your party, and we will send you a price.`,
      },
      {
        type: 'faq',
        items: [
          {
            q: 'How much is a private transfer from Puerto Plata airport?',
            a: `From Gregorio Luperón International Airport (POP), a private transfer to any area we serve on the coast is ${faresShort('POP')}, for the whole vehicle and up to four people, all-in.`,
          },
          {
            q: 'How much is a transfer from Punta Cana to Puerto Plata?',
            a: `A private transfer from Punta Cana International Airport (PUJ) to Puerto Plata is ${oneWay('PUJ:puerto-plata')} one way or ${roundTrip('PUJ:puerto-plata')} round trip for up to four people, and the drive takes ${drive('PUJ:puerto-plata')}.`,
          },
          {
            q: 'How much is a transfer from Santo Domingo airport to Puerto Plata?',
            a: `From Las Américas International Airport (SDQ), a private transfer to Puerto Plata is ${oneWay('SDQ:puerto-plata')} one way or ${roundTrip('SDQ:puerto-plata')} round trip for up to four people, and the drive takes ${drive('SDQ:puerto-plata')}.`,
          },
          {
            q: 'Do the fares change at night or by season?',
            a: 'No. The fare depends on the airport, the area and the size of your party, not on the time your flight lands or the season, and nothing is added at checkout.',
          },
          {
            q: 'How far ahead do I need to book?',
            a: BOOK_AHEAD,
          },
        ],
      },
    ],
  }),

  ridePost({
    slug: 'puerto-plata-airport-transfers',
    title: 'Puerto Plata Airport Transfers: Drive Times and Fares to Every Area',
    seoTitle: 'Puerto Plata Airport Transfers: Fares and Drive Times',
    excerpt: `From Puerto Plata airport (POP), Sosúa is ${drive('POP:sosua')}, Playa Dorada ${drive('POP:playa-dorada')} and Cabarete ${drive('POP:cabarete')}, from ${oneWay('POP:sosua')} one way for up to four. Every area's fare.`,
    // A cannon of Fortaleza San Felipe looking out to sea (Lasanc's city tour film), since Dec 12 2026: until then the view
    // down the cable car, the same view as the airports guide beside it on the blog's index.
    image: '/media/partners/lasanc/city-tour/fortress-cannon-embrasure.webp',
    imagePosition: '55% 45%',
    featured: true,
    updatedAt: '2026-12-12',
    relatedSlugs: ['puerto-plata-transfer-prices', 'puerto-plata-airports-guide', 'damajagua-waterfalls-puerto-plata'],
    body: [
      {
        type: 'p',
        text: `A private transfer from Gregorio Luperón International Airport (POP) to a hotel in ${areaLink('sosua', 'Sosúa')} takes ${drive('POP:sosua')}, to ${areaLink('playa-dorada', 'Playa Dorada')} ${drive('POP:playa-dorada')} and to ${areaLink('cabarete', 'Cabarete')} ${drive('POP:cabarete')}. From POP, ${faresFrom('POP')}, for the whole vehicle and up to four people. Your driver waits at arrivals holding a sign with your name, we follow your flight, and the fare is fixed and paid online when you book.`,
      },
      {
        type: 'p',
        text: 'The airport sits on the coast between Puerto Plata and Sosúa. Sosúa is the nearest town, and Cabarete lies farther east; to the west are Playa Dorada, the city itself, Cofresí and Maimón, in that order.',
      },
      { type: 'h2', text: 'How far is Puerto Plata airport from my hotel?' },
      { type: 'p', text: 'Here is each area we drive to from POP, nearest first, with the drive and the one-way fare for up to four people.' },
      {
        type: 'list',
        items: areaList('POP', {
          sosua: `Hotels on our list include ${hotels('POP:sosua', ['casa-marina-beach-and-reef', 'alicia-beach-hotel', 'anton-reef'])}.`,
          'playa-dorada': `The resorts of Playa Dorada and Costa Dorada, east of the city, among them ${hotels('POP:playa-dorada', ['vh-gran-ventana-beach-resort', 'iberostar-waves-costa-dorada', 'casa-colonial-beach-and-spa', 'blue-jacktar'])}.`,
          'puerto-plata': 'The city itself, from the Malecón to the old town.',
          cabarete: `Hotels such as ${hotels('POP:cabarete', ['viva-tangerine-by-wyndham', 'agualina-kite-resort'])}.`,
          cofresi: `West of the city, with ${hotels('POP:cofresi', ['lifestyle-holidays-vacation-resort', 'cofresi-palm-beach-and-spa-resort'])}.`,
          maimon: `Around the Amber Cove cruise terminal: ${hotels('POP:maimon', ['riu-bachata', 'riu-merengue', 'riu-mambo', 'senator-puerto-plata-spa-resort', 'playabachata-resort'])}.`,
        }),
      },
      {
        type: 'p',
        text: 'Staying in a villa or apartment that is not on [our list](/transfers)? Choose "Other hotel or villa" in its area: it is priced like the hotels around it.',
      },
      { type: 'h2', text: 'How much is a private transfer from Puerto Plata airport?' },
      {
        type: 'p',
        text: `${areaLink('sosua', 'Private rides from POP to Sosúa')} start at ${oneWay('POP:sosua')} one way or ${roundTrip('POP:sosua')} round trip, and the round trip covers both rides: to your hotel when you land, and back for your flight home. A round trip costs ${roundTripSaving('POP:sosua')}.`,
      },
      { type: 'p', text: `${VEHICLE} ${PER_VEHICLE}` },
      { type: 'p', text: `${PAY_AND_CANCEL} [See the fare to your hotel](/transfers). ${ALL_FARES}` },
      { type: 'h2', text: 'What happens when I land at Puerto Plata airport?' },
      { type: 'p', text: `${AT_ARRIVALS} If you cannot find your driver, use the contact details in your confirmation email.` },
      { type: 'h2', text: 'When should I leave my hotel for my flight home from POP?' },
      { type: 'p', text: `${HOME_PICKUP} Counted back from departure, that is ${leadsFrom('POP')}. ${IN_THE_LOBBY}` },
      { type: 'h2', text: 'Do Puerto Plata tours pick you up at your hotel?' },
      {
        type: 'p',
        text: `Yes. Our tours are private, just your group with your own guide and air-conditioned vehicle, and the same local team that drives our airport rides runs them. They pick you up at your hotel in every area above. Among them are ${tourLink(104)}, ${blogFrom(104)}, and ${tourLink(106, 'the Puerto Plata City Tour')}, ${blogFrom(106)}. Our guides to [Damajagua](/blog/damajagua-waterfalls-puerto-plata) and [the city tour](/blog/puerto-plata-city-tour) have the rest.`,
      },
      {
        type: 'faq',
        items: [
          {
            q: 'How far is Sosúa from Puerto Plata airport?',
            a: `Sosúa is ${drive('POP:sosua')} from Gregorio Luperón International Airport (POP) by private transfer, and the fare starts at ${oneWay('POP:sosua')} one way for up to four people.`,
          },
          {
            q: 'How long is the transfer from Puerto Plata airport to Cabarete?',
            a: `The drive from Gregorio Luperón International Airport (POP) to Cabarete takes ${drive('POP:cabarete')}, and a private transfer starts at ${oneWay('POP:cabarete')} one way for up to four people.`,
          },
          {
            q: 'How far is Playa Dorada from Puerto Plata airport?',
            a: `The Playa Dorada resorts, among them ${hotelLink('pop-vh-gran-ventana-beach-resort')}, are ${drive('POP:playa-dorada')} from POP, and a private transfer starts at ${oneWay('POP:playa-dorada')} one way for up to four people.`,
          },
          {
            q: 'Is a Puerto Plata airport transfer priced per person?',
            a: NOT_PER_PERSON,
          },
          {
            q: 'How far ahead do I need to book a ride from Puerto Plata airport?',
            a: BOOK_AHEAD,
          },
        ],
      },
    ],
  }),

  ridePost({
    slug: 'puerto-plata-airports-guide',
    title: 'Which Airport to Fly Into for Puerto Plata, Sosúa and Cabarete',
    seoTitle: 'Best Airport for Puerto Plata, Sosúa and Cabarete',
    excerpt: `Sosúa is ${drive('POP:sosua')} from Puerto Plata's airport and ${drive('PUJ:sosua')} from Punta Cana's. How POP, STI, SDQ and PUJ compare for the north coast, in time and fare.`,
    // The city, the port and the coast from the top of the cable car (Lasanc's gallery), since Dec 12 2026 (owner: "Use a
    // different image for this", of the Umbrella Street reflection it had; the Playa Dorada aerial tried first is the rides
    // page's photograph, so it is not repeated here).
    image: '/media/partners/lasanc/city-tour-cable-car/gallery-2b288b7a232e.webp',
    updatedAt: '2026-12-12',
    relatedSlugs: ['puerto-plata-transfer-prices', 'puerto-plata-airport-transfers', 'punta-cana-airport-to-puerto-plata'],
    body: [
      {
        type: 'p',
        text: `Fly into Puerto Plata if you can. Gregorio Luperón International Airport (POP) is the nearest airport to every hotel we serve on the north coast, from ${areaLink('maimon', 'Maimón')} in the west to ${areaLink('cabarete', 'Cabarete')} in the east: Sosúa is ${drive('POP:sosua')} away, and ${short(FARTHEST_FROM_POP)}, the farthest, ${drive(FARTHEST_FROM_POP.code)}. From POP, ${faresFrom('POP')}, for up to four people.`,
      },
      {
        type: 'p',
        text: `We also meet flights at ${inWords(AIRPORT_CODES.length - 1)} other airports, each a longer ride: Cibao International Airport (STI) in Santiago, Las Américas International Airport (SDQ) in Santo Domingo, and Punta Cana International Airport (PUJ). Their flights can suit you better, in time or in price; the ride is the trade-off.`,
      },
      { type: 'h2', text: 'Which airport is closest to Puerto Plata, Sosúa and Cabarete?' },
      { type: 'p', text: 'Puerto Plata\'s own. Here are the four, nearest first, with the drive to each area and the fare for up to four people:' },
      {
        type: 'list',
        items: [
          `Gregorio Luperón International Airport (POP), in Puerto Plata: ${drivesFrom('POP')}. From POP, ${faresFrom('POP')}.`,
          `Cibao International Airport (STI), in Santiago: ${drivesFrom('STI')}. From STI, ${faresFrom('STI')}.`,
          `Las Américas International Airport (SDQ), in Santo Domingo: ${drivesFrom('SDQ')}. From SDQ, ${faresFrom('SDQ')}.`,
          `Punta Cana International Airport (PUJ): ${drivesFrom('PUJ')}. From PUJ, ${faresFrom('PUJ')}.`,
        ],
      },
      { type: 'h2', text: 'Should I fly into Puerto Plata or Santiago?' },
      {
        type: 'p',
        text: `Puerto Plata (POP) is the nearer of the two for every area on the coast. From Cibao International Airport (STI), in Santiago, the drive is ${drivesFrom('STI')}. [A private ride from STI](/transfers) starts at ${lowestFrom('STI')} one way for up to four people, against ${lowestFrom('POP')} from POP. For the flight home, checkout suggests leaving Playa Dorada ${lead('STI:playa-dorada')} before a departure from STI, against ${lead('POP:playa-dorada')} for one from POP. Choose Santiago when its flights suit you better: the longer ride is the trade-off.`,
      },
      { type: 'h2', text: 'Can I fly into Santo Domingo or Punta Cana and stay on the north coast?' },
      {
        type: 'p',
        text: `Yes, and we drive from both. From Las Américas (SDQ), on the south coast, the drive is ${drivesFrom('SDQ')}. From Punta Cana (PUJ), at the eastern end of the island, it is ${drivesFrom('PUJ')}, with comfort stops along the way.`,
      },
      {
        type: 'p',
        text: `[A private ride from SDQ](/transfers) starts at ${lowestFrom('SDQ')} one way and one from PUJ at ${lowestFrom('PUJ')}, for up to four people, against ${lowestFrom('POP')} from POP. For a flight home from SDQ, checkout suggests leaving Playa Dorada ${lead('SDQ:playa-dorada')} before departure; from PUJ, ${lead('PUJ:playa-dorada')}. That can still be the better trip when the flights suit you: weigh the fare and the hours on the road against what the flight saves.`,
      },
      { type: 'h2', text: 'How does the airport transfer work at each airport?' },
      {
        type: 'p',
        text: `The same way at all four. Choose the airport you land at, then your hotel: every hotel we serve can be reached from each of them, and the fare follows the drive. ${AT_ARRIVALS} One fare covers 1 to 4 travelers, and up to ${MAX_TRANSFER_PASSENGERS} ride together in one private vehicle. [Choose your airport and hotel to see the fare](/transfers), or [see every fare and drive time on one page](/blog/puerto-plata-transfer-prices).`,
      },
      {
        type: 'faq',
        items: [
          {
            q: 'Which airport is closest to Sosúa and Cabarete?',
            a: `Gregorio Luperón International Airport (POP), near Puerto Plata. Sosúa is ${drive('POP:sosua')} from it and Cabarete ${drive('POP:cabarete')}, and a private ride starts at ${oneWay('POP:sosua')} one way for up to four people.`,
          },
          {
            q: 'Is Santiago airport close to Puerto Plata?',
            a: `Cibao International Airport (STI), in Santiago, is ${drive('STI:puerto-plata')} from Puerto Plata city by private transfer, against ${drive('POP:puerto-plata')} from Puerto Plata's own airport (POP). A private ride from STI starts at ${oneWay('STI:puerto-plata')} one way for up to four people.`,
          },
          {
            q: 'How long is the drive from Santo Domingo airport to Puerto Plata?',
            a: `The drive from Las Américas International Airport (SDQ) to Puerto Plata takes ${drive('SDQ:puerto-plata')}, and a private transfer starts at ${oneWay('SDQ:puerto-plata')} one way for up to four people.`,
          },
          {
            q: 'Can I take a private transfer from Punta Cana airport to Puerto Plata?',
            a: `Yes. The drive from Punta Cana International Airport (PUJ) to Puerto Plata takes ${drive('PUJ:puerto-plata')}, with comfort stops along the way, and a private transfer starts at ${oneWay('PUJ:puerto-plata')} one way for up to four people.`,
          },
          {
            q: 'Does the transfer fare depend on the airport?',
            a: `Yes: the fare follows the drive. To Sosúa, a private ride for up to four people starts at ${oneWay('POP:sosua')} one way from POP, ${oneWay('STI:sosua')} from STI, ${oneWay('SDQ:sosua')} from SDQ and ${oneWay('PUJ:sosua')} from PUJ.`,
          },
        ],
      },
    ],
  }),

  ridePost({
    slug: 'santiago-airport-to-puerto-plata',
    title: 'Santiago Airport (STI) to Puerto Plata: Private Transfers to the Coast',
    seoTitle: 'Santiago Airport (STI) to Puerto Plata Transfers',
    excerpt: `From Santiago airport (STI), Puerto Plata is ${drive('STI:puerto-plata')} and Sosúa ${drive('STI:sosua')} by private transfer, from ${oneWay('STI:puerto-plata')} one way for up to four. Every area's fare.`,
    image: '/media/partners/lasanc/city-tour-zip-line/03.webp',
    updatedAt: '2026-12-12',
    relatedSlugs: ['puerto-plata-transfer-prices', 'puerto-plata-airports-guide', 'santo-domingo-airport-to-puerto-plata'],
    body: [
      {
        type: 'p',
        text: `A private transfer from Cibao International Airport (STI), Santiago's airport, to a hotel in ${areaLink('puerto-plata', 'Puerto Plata')} takes ${drive('STI:puerto-plata')}, and to ${areaLink('sosua', 'Sosúa')} ${drive('STI:sosua')}. From STI, ${faresFrom('STI')}, for the whole vehicle and up to four people. Your driver waits at arrivals holding a sign with your name, and the fare is fixed and paid online when you book.`,
      },
      {
        type: 'p',
        text: 'Santiago lies inland, on the far side of the mountains behind Puerto Plata, so the ride crosses them to reach the coast. Puerto Plata\'s own airport (POP) is nearer to every hotel we serve; the comparison is below.',
      },
      { type: 'h2', text: 'How long is the drive from Santiago airport to Puerto Plata?' },
      { type: 'p', text: `These are the ${areaCount('STI')} areas we drive to from STI, nearest first, with the one-way fare for up to four people:` },
      {
        type: 'list',
        items: areaList('STI', WHERE),
      },
      { type: 'p', text: `${OTHER_HOTEL} [See the fare to your hotel](/transfers).` },
      { type: 'h2', text: 'How much is a private transfer from Santiago airport?' },
      {
        type: 'p',
        text: `${areaLink('playa-dorada', 'Private rides from STI to Playa Dorada')} start at ${oneWay('STI:playa-dorada')} one way or ${roundTrip('STI:playa-dorada')} round trip, and the round trip covers both rides: to your hotel when you land, and back for your flight home. A round trip costs ${roundTripSaving('STI:playa-dorada')}.`,
      },
      { type: 'p', text: `${VEHICLE} ${PER_VEHICLE}` },
      { type: 'p', text: `${PAY_AND_CANCEL} ${ALL_FARES}` },
      { type: 'h2', text: 'Should I fly into Santiago or Puerto Plata?' },
      {
        type: 'p',
        text: `Into Puerto Plata (POP) if its flights work for you: Sosúa is ${drive('POP:sosua')} from it, Playa Dorada ${drive('POP:playa-dorada')} and Cabarete ${drive('POP:cabarete')}, and [a private ride from POP](/transfers) starts at ${lowestFrom('POP')} one way, against ${lowestFrom('STI')} from STI. Into Santiago when its flights suit you better, in time or in price: the longer ride is the trade-off.`,
      },
      { type: 'h2', text: 'When should I leave for my flight home from Santiago?' },
      { type: 'p', text: `${HOME_PICKUP} For a flight from STI, that is ${leadsFrom('STI')}. ${IN_THE_LOBBY}` },
      { type: 'h2', text: 'What happens when I land at Santiago airport?' },
      { type: 'p', text: `${AT_ARRIVALS} One fare covers 1 to 4 travelers, and up to ${MAX_TRANSFER_PASSENGERS} ride together in one private vehicle.` },
      { type: 'h2', text: 'Do the tours pick you up once you are on the coast?' },
      { type: 'p', text: TOURS_ON_THE_COAST },
      {
        type: 'faq',
        items: [
          {
            q: 'How far is Santiago airport from Puerto Plata?',
            a: `Cibao International Airport (STI) is ${drive('STI:puerto-plata')} from Puerto Plata city by private transfer, and the fare starts at ${oneWay('STI:puerto-plata')} one way for up to four people.`,
          },
          {
            q: 'How long is the drive from Santiago airport to Sosúa or Cabarete?',
            a: `From STI, ${twoDrives('STI', 'sosua', 'cabarete')}. Private rides start at ${twoFares('STI', 'sosua', 'cabarete')}, for up to four people.`,
          },
          {
            q: 'Is a Santiago airport transfer priced per person?',
            a: NOT_PER_PERSON,
          },
          {
            q: 'How late can I book a transfer from Santiago airport?',
            a: BOOK_AHEAD,
          },
        ],
      },
    ],
  }),

  ridePost({
    slug: 'santo-domingo-airport-to-puerto-plata',
    title: 'Santo Domingo Airport (SDQ) to Puerto Plata by Private Transfer',
    seoTitle: 'Santo Domingo Airport (SDQ) to Puerto Plata Transfer',
    excerpt: `From Las Américas airport (SDQ) in Santo Domingo, a private transfer to Puerto Plata takes ${drive('SDQ:puerto-plata')} and costs ${oneWay('SDQ:puerto-plata')} one way for up to four.`,
    image: '/media/partners/lasanc/damajagua-city-tour/14.webp',
    updatedAt: '2026-12-12',
    relatedSlugs: ['puerto-plata-transfer-prices', 'puerto-plata-airports-guide', 'punta-cana-airport-to-puerto-plata'],
    body: [
      {
        type: 'p',
        text: `A private transfer from Las Américas International Airport (SDQ), east of Santo Domingo, to a hotel in ${areaLink('puerto-plata', 'Puerto Plata')} takes ${drive('SDQ:puerto-plata')}. From SDQ, ${faresFrom('SDQ')}, for the whole vehicle and up to four people. Your driver waits at arrivals holding a sign with your name, and the fare is fixed and paid online when you book.`,
      },
      {
        type: 'p',
        text: `The ride crosses the country, from the Caribbean coast to the Atlantic. Puerto Plata's own airport (POP) is ${drive('POP:puerto-plata')} from the city, so if a flight into POP works for you, it is the shorter and cheaper ride; more on that below.`,
      },
      { type: 'h2', text: 'How long is the drive from Santo Domingo airport to Puerto Plata?' },
      { type: 'p', text: `These are the ${areaCount('SDQ')} areas we drive to from SDQ, with the drive and the one-way fare for up to four people:` },
      { type: 'list', items: areaList('SDQ', WHERE) },
      { type: 'p', text: `${OTHER_HOTEL} [See the fare to your hotel](/transfers).` },
      { type: 'h2', text: 'How much does the transfer from Santo Domingo airport cost?' },
      {
        type: 'p',
        text: `[Private rides from SDQ to Puerto Plata](/transfers) start at ${oneWay('SDQ:puerto-plata')} one way or ${roundTrip('SDQ:puerto-plata')} round trip, for the whole vehicle and up to four people. The round trip covers both rides, to your hotel when you land and back for your flight home, and costs ${roundTripSaving('SDQ:puerto-plata')}.`,
      },
      { type: 'p', text: `${VEHICLE} ${PER_VEHICLE}` },
      { type: 'p', text: `${PAY_AND_CANCEL} ${ALL_FARES}` },
      { type: 'h2', text: 'Should I fly into Santo Domingo or Puerto Plata?' },
      {
        type: 'p',
        text: `If the flights work for you, Puerto Plata (POP): the city is ${drive('POP:puerto-plata')} from it and Sosúa ${drive('POP:sosua')}, and [a private ride from POP](/transfers) starts at ${lowestFrom('POP')} one way, against ${lowestFrom('SDQ')} from SDQ. Santo Domingo can still be the better trip when its flights suit you, in time or in price: weigh the fare and the hours on the road against what the flight saves. Santiago (STI) is in between: ${drive('STI:puerto-plata')} from Puerto Plata, with rides from ${oneWay('STI:puerto-plata')} one way.`,
      },
      { type: 'h2', text: 'When should I leave for my flight home from Santo Domingo?' },
      { type: 'p', text: `${HOME_PICKUP} For a flight from SDQ, that is ${leadsFrom('SDQ')}. ${IN_THE_LOBBY}` },
      { type: 'h2', text: 'What happens when I land at Las Américas?' },
      { type: 'p', text: `${AT_ARRIVALS} One fare covers 1 to 4 travelers, and up to ${MAX_TRANSFER_PASSENGERS} ride together in one private vehicle.` },
      { type: 'h2', text: 'Do the tours pick you up once you are on the coast?' },
      { type: 'p', text: TOURS_ON_THE_COAST },
      {
        type: 'faq',
        items: [
          {
            q: 'How long is the drive from Santo Domingo airport to Puerto Plata?',
            a: `The drive from Las Américas International Airport (SDQ) to Puerto Plata takes ${drive('SDQ:puerto-plata')} by private transfer, and the fare starts at ${oneWay('SDQ:puerto-plata')} one way for up to four people.`,
          },
          {
            q: 'Can I get a transfer from Santo Domingo airport to Sosúa or Cabarete?',
            a: `Yes. From SDQ, ${twoDrives('SDQ', 'sosua', 'cabarete')}, with private rides from ${twoFares('SDQ', 'sosua', 'cabarete')}, for up to four people.`,
          },
          {
            q: 'Is it cheaper to fly into Puerto Plata?',
            a: `The ride is. From Puerto Plata's airport (POP), private rides start at ${lowestFrom('POP')} one way, against ${lowestFrom('SDQ')} from SDQ, for up to four people. Whether the whole trip costs less depends on your flights.`,
          },
          {
            q: 'How late can I book a transfer from Santo Domingo airport?',
            a: BOOK_AHEAD,
          },
        ],
      },
    ],
  }),

  ridePost({
    slug: 'punta-cana-airport-to-puerto-plata',
    title: 'Punta Cana Airport to Puerto Plata: The Private Ride Across the Island',
    seoTitle: 'Punta Cana to Puerto Plata Private Transfer',
    excerpt: `The private ride from Punta Cana airport (PUJ) to Puerto Plata takes ${drive('PUJ:puerto-plata')} and costs ${oneWay('PUJ:puerto-plata')} one way for up to four. When to fly into POP instead.`,
    image: '/media/partners/lasanc/damajagua-atv/14.webp',
    updatedAt: '2026-12-12',
    relatedSlugs: ['puerto-plata-transfer-prices', 'puerto-plata-airports-guide', 'santo-domingo-airport-to-puerto-plata'],
    body: [
      {
        type: 'p',
        text: `Punta Cana International Airport (PUJ) is at the eastern end of the island, and a private transfer from there to a hotel in ${areaLink('puerto-plata', 'Puerto Plata')} takes ${drive('PUJ:puerto-plata')} of driving, with comfort stops along the way. From PUJ, ${faresFrom('PUJ')}, for the whole vehicle and up to four people. Your driver waits at arrivals holding a sign with your name, and the fare is fixed and paid online when you book.`,
      },
      {
        type: 'p',
        text: `It is the longest ride we offer, and Puerto Plata's own airport (POP) is ${drive('POP:puerto-plata')} from the city. When the flights into Punta Cana suit you better, though, this is the way across: one private vehicle for your party alone, from the airport to your door.`,
      },
      { type: 'h2', text: 'How long is the drive from Punta Cana airport to Puerto Plata?' },
      { type: 'p', text: `The drive is ${drivesFrom('PUJ')}, plus the comfort stops. Here is each area, with the one-way fare for up to four people:` },
      { type: 'list', items: areaList('PUJ', WHERE) },
      { type: 'p', text: `${OTHER_HOTEL} [See the fare to your hotel](/transfers).` },
      { type: 'h2', text: 'How much is a private transfer from Punta Cana to Puerto Plata?' },
      {
        type: 'p',
        text: `[Private rides from PUJ to Puerto Plata](/transfers) start at ${oneWay('PUJ:puerto-plata')} one way or ${roundTrip('PUJ:puerto-plata')} round trip, for the whole vehicle and up to four people. The round trip covers both rides, to your hotel when you land and back for your flight home, and costs ${roundTripSaving('PUJ:puerto-plata')}.`,
      },
      { type: 'p', text: `${VEHICLE} ${PER_VEHICLE}` },
      { type: 'p', text: `${PAY_AND_CANCEL} ${ALL_FARES}` },
      { type: 'h2', text: 'Punta Cana or Puerto Plata: which airport should you fly into?' },
      {
        type: 'p',
        text: `For the north coast, Puerto Plata (POP) if you can: [a private ride from POP](/transfers) starts at ${lowestFrom('POP')} one way, against ${lowestFrom('PUJ')} from PUJ, and the drive to the city is ${drive('POP:puerto-plata')} instead of ${drive('PUJ:puerto-plata')}. Santiago (STI) and Santo Domingo (SDQ) are nearer than PUJ too: the city is ${drive('STI:puerto-plata')} from STI and ${drive('SDQ:puerto-plata')} from SDQ. Flying into Punta Cana makes sense when its flights save you more than the longer ride costs, in money and in time.`,
      },
      { type: 'h2', text: 'When should I leave for my flight home from Punta Cana?' },
      { type: 'p', text: `${HOME_PICKUP} For a flight from PUJ, that is ${leadsFrom('PUJ')}. ${IN_THE_LOBBY}` },
      { type: 'h2', text: 'What happens when I land at Punta Cana airport?' },
      { type: 'p', text: `${AT_ARRIVALS} One fare covers 1 to 4 travelers, and up to ${MAX_TRANSFER_PASSENGERS} ride together in one private vehicle.` },
      { type: 'h2', text: 'Do the tours pick you up once you are on the coast?' },
      { type: 'p', text: TOURS_ON_THE_COAST },
      {
        type: 'faq',
        items: [
          {
            q: 'How far is Punta Cana airport from Puerto Plata?',
            a: `The private ride from Punta Cana International Airport (PUJ) to Puerto Plata takes ${drive('PUJ:puerto-plata')} of driving, with comfort stops along the way, and starts at ${oneWay('PUJ:puerto-plata')} one way for up to four people.`,
          },
          {
            q: 'Can I get a transfer from Punta Cana airport to Sosúa or Cabarete?',
            a: `Yes. From PUJ, ${twoDrives('PUJ', 'sosua', 'cabarete')}, with private rides from ${twoFares('PUJ', 'sosua', 'cabarete')}, for up to four people.`,
          },
          {
            q: 'Is the transfer from Punta Cana priced per person?',
            a: NOT_PER_PERSON,
          },
          {
            q: 'How far ahead do I need to book a ride from Punta Cana airport?',
            a: BOOK_AHEAD,
          },
        ],
      },
    ],
  }),
]

/**
 * Posts about one route, and the ride the post's fare card books (a destination id, which names the airport:
 * lib/airport-transfers). The post page shows that ride's fares and links it preselected.
 *
 * Each airport post shows the hotel the rides page itself features for that airport (its popular routes,
 * components/transfers/TransfersView: VH Gran Ventana Beach Resort in Playa Dorada, from POP, STI and SDQ);
 * no booking has been made here yet to rank by. The rides page features no route from PUJ, so that post
 * shows the same hotel's row from PUJ. The airports guide covers four airports, not one route, and has no card.
 * An id that is not on the card fails the build here, rather than the card quietly not showing.
 */
export const BLOG_ROUTE_CARDS: Record<string, string> = {
  'puerto-plata-airport-transfers': 'pop-vh-gran-ventana-beach-resort',
  'santiago-airport-to-puerto-plata': 'sti-vh-gran-ventana-beach-resort',
  'santo-domingo-airport-to-puerto-plata': 'sdq-vh-gran-ventana-beach-resort',
  'punta-cana-airport-to-puerto-plata': 'puj-vh-gran-ventana-beach-resort',
}
for (const [slug, id] of Object.entries(BLOG_ROUTE_CARDS)) {
  if (!RIDE_POSTS.some((p) => p.slug === slug)) throw new Error(`BLOG_ROUTE_CARDS names a post ${slug} that is not a ride post`)
  if (!DESTINATIONS.some((d) => d.id === id)) throw new Error(`BLOG_ROUTE_CARDS gives ${slug} the ride ${id}, which is not on the ride card`)
}
