/**
 * Travel guides to the Dominican Republic's north coast (written Dec 12 2026, for the topics answer engines group
 * travellers' questions under: where to stay and what it costs, getting there and around, and what to do and when).
 * Three posts: the six areas compared, flights and transport, and an itinerary with the weather and the events.
 *
 * The same rules as the ride and tour posts (lib/blog-posts-rides.ts, lib/blog-posts-tours.ts):
 *  - Our prices are read, never typed: ride fares from the ride card through lib/blog-prices, tour prices from the
 *    catalogue (blogFrom), drive times from ZONES. Someone else's price is written "US$500" or "RD$550", and never
 *    on a line that links /transfers or names the brand beside a ride word (tests/unit/blog-ride-prices.spec.ts).
 *  - What a sentence says a tour includes is held to its catalogue entry (`says`, below), and a post never links a
 *    paused tour (lib/tour-pause).
 *  - Every outside fact was read on Dec 12 2026 from the page listed in the post's `sources` block (official pages
 *    first: the Ministry of Tourism, the governments of the UK and Canada, the US Embassy, the airport and its
 *    operator, the airlines, the coach company, the rental firms, NOAA's archive of the WMO climate normals). What
 *    the research could not confirm is not said: no taxi fare (none is published), no guagua fare (the latest dated
 *    one is from 2017), no hotel prices, no date for a museum that is closed, no event date not yet announced.
 *  - Hotels are named only as the ride card names them, and only where current: the card's three Riu rows at Maimón
 *    are hotels Senator Hotels & Resorts bought and renamed in 2017, so this post names Playabachata and Senator
 *    Puerto Plata there.
 */
import { blockStrings, type BlogBlock, type BlogPost } from './blog'
import { MAPL_AUTHOR } from './blog-author'
import { blogFrom, blogRideRange, blogRideZoneFrom } from './blog-prices'
import { DESTINATIONS, ZONES, type TransferTripType, type TransferZone, type ZoneInfo } from './airport-transfers'
import { AIRPORT_CODES, type AirportCode } from './airports'
import { experiences, getExperienceBySlug, slugify, type Experience } from './experiences'
import { isTourPaused } from './tour-pause'
import { areaMdLink as areaLink } from './transfer-areas'

/** A zone from the ride card. A code that is not on it fails the build here, never prints "undefined". */
function zone(code: TransferZone): ZoneInfo {
  const z = ZONES[code]
  if (!z) throw new Error(`A guide names ride zone ${code}, which is not on the ride card`)
  return z
}

/** "10–15 min", "about 25 min": the drive as the card states it, without the airport the sentence already names. */
const drive = (code: TransferZone) => zone(code).duration.replace(/ from [A-Z]{3}$/, '').replace(/^About /, 'about ')

/** "$61": the lowest one-way fare to a hotel in the zone, for 1 to 4 travelers. */
const oneWay = (code: TransferZone) => blogRideZoneFrom(zone(code).code, 'one_way')

/**
 * The shorter end of a zone's drive, in minutes, read from the duration the card shows ("20–25 min" is 20, "About 25
 * min" 25): it orders areas whose longest drive is the same, as the ride posts do, so 20–25 min comes before about 25.
 */
function shortestDrive(z: ZoneInfo): number {
  const m = /^(?:About )?(\d+)(½)?/.exec(z.duration)
  if (!m) return z.driveMaxMin
  const n = Number(m[1]) + (m[2] ? 0.5 : 0)
  return /\bhrs?\b/.test(z.duration) ? n * 60 : n
}

/** The areas an airport's rides go to, nearest first by the card's own drive times. */
function zonesFrom(airport: AirportCode): ZoneInfo[] {
  const zs = Object.values(ZONES).filter((z) => z.airport === airport)
  if (!zs.length) throw new Error(`A guide names ${airport}, and the ride card sells no ride from it`)
  return [...zs].sort((a, b) => a.driveMaxMin - b.driveMaxMin || shortestDrive(a) - shortestDrive(b))
}

/**
 * "$61 one way" while one fare covers every area from the airport, "from $61 one way" otherwise: a sentence that says
 * "to any area" asks this first.
 */
function anyArea(airport: AirportCode, trip: TransferTripType): string {
  const fares = zonesFrom(airport).map((z) => blogRideRange(z.code, trip))
  const one = fares.every((f) => f === fares[0]) && !fares[0].includes(' to ')
  const lowest = `$${Math.min(...zonesFrom(airport).map((z) => Number(blogRideZoneFrom(z.code, trip).slice(1))))}`
  const words = trip === 'one_way' ? 'one way' : 'round trip'
  return one ? `${fares[0]} ${words}` : `from ${lowest} ${words}`
}

/** True while one fare, the same for every hotel, covers every area from the airport. */
const oneFareFrom = (airport: AirportCode) => !anyArea(airport, 'one_way').startsWith('from ')

/** "[Casa Marina Beach & Reef](/transfers/pop-casa-marina-beach-and-reef)": a hotel's own ride page, from the card. */
function hotelLink(id: string): string {
  const d = DESTINATIONS.find((x) => x.id === id)
  if (!d) throw new Error(`A guide links /transfers/${id}, which is not on the ride card`)
  return `[${d.name}](/transfers/${d.id})`
}

function tour(id: number): Experience {
  const e = experiences.find((x) => x.id === id)
  if (!e) throw new Error(`A guide names tour ${id}, which is not in the catalogue`)
  return e
}

/** A tour's page, its slug worked out from its title as the site's own links are. Never a paused tour's. */
function tourLink(id: number, text?: string): string {
  if (isTourPaused(id)) throw new Error(`A guide links tour ${id}, which is paused (lib/tour-pause): its page takes no bookings`)
  const slug = slugify(tour(id).title)
  if (getExperienceBySlug(slug)?.id !== id) throw new Error(`A guide links /experience/${slug}, which does not lead to tour ${id}`)
  return `[${text ?? tour(id).title}](/experience/${slug})`
}

/** "about 4 hours": a tour's length, as its catalogue entry gives it ("4 hrs"). */
function hours(id: number): string {
  const m = /^(\d+) hrs?$/.exec(tour(id).duration)
  if (!m) throw new Error(`A guide reads tour ${id}'s length, and "${tour(id).duration}" is not "N hrs"`)
  return `about ${m[1]} ${m[1] === '1' ? 'hour' : 'hours'}`
}

/** Holds a sentence to the catalogue: each phrase must still be in the entry of every tour named, or the build fails. */
const unsaid: string[] = []
function says(ids: number[], ...phrases: string[]): void {
  for (const id of ids) {
    const entry = JSON.stringify(tour(id))
    for (const p of phrases) if (!entry.includes(p)) unsaid.push(`tour ${id}: "${p}"`)
  }
}
says([106], 'Malecón', 'Fortaleza San Felipe', 'Dominican Amber Museum', 'Independencia Central Park', 'Paseo de Doña Blanca',
  'Umbrella Street', 'rum', 'cigars', 'chocolate', 'lookout over the city')
says([104], 'park guide, a helmet and a life jacket', 'jumping from the ledges into the pools', 'sliding down the smooth rock')
says([103], 'quad of your own', 'shallow rivers', 'mud')
says([105], 'two-seat buggy', 'One of you drives and the other rides')
says([108], 'climb onto your hands', 'plantation')
says([111], 'zip line circuit through the trees', 'Dominican meal')
says([113], 'Fortaleza San Felipe', 'Dominican Amber Museum')
if (unsaid.length) throw new Error(`The guides say what these catalogue entries no longer do (lib/catalogue.ts); rewrite the passages:\n${unsaid.join('\n')}`)

/** Words a reader reads: link targets left out. */
function words(body: BlogBlock[]): number {
  return body.flatMap(blockStrings).join(' ').replace(/\]\([^)]*\)/g, ']').split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length
}

function guidePost(p: Omit<BlogPost, 'category' | 'readTime' | 'publishedAt' | 'author'>): BlogPost {
  return { ...p, category: 'Guides', readTime: Math.max(1, Math.ceil(words(p.body) / 220)), publishedAt: '2026-12-12', author: MAPL_AUTHOR }
}

/* ------------------------------------------------------------------------------------------------------------------ */
/* Where to stay                                                                                                       */
/* ------------------------------------------------------------------------------------------------------------------ */

/** What each area is best for, in the table: from the Ministry of Tourism's pages and the facts in the sections below. */
const BEST_FOR: Record<string, string> = {
  sosua: 'Snorkelling and diving in a sheltered bay',
  'playa-dorada': 'Beach resorts and an 18-hole golf course',
  'puerto-plata': 'The old town, the fort and the Malecón',
  cabarete: 'Kitesurfing, surfing and nightlife',
  cofresi: 'Ocean World and a calm, shaded beach',
  maimon: 'The Amber Cove cruise port and two resorts on the bay',
}
for (const z of zonesFrom('POP')) {
  if (!BEST_FOR[z.area]) throw new Error(`The where-to-stay guide has no line for ${z.label}, an area on the ride card`)
}

const POP_AREAS = zonesFrom('POP')
const FARTHEST_FROM_POP = POP_AREAS[POP_AREAS.length - 1]
const NEAREST_TO_POP = POP_AREAS[0]
if (NEAREST_TO_POP.area !== 'sosua') throw new Error(`The where-to-stay guide calls Sosúa the nearest area to POP, and the card says ${NEAREST_TO_POP.label}`)

/** "Not with us: from Puerto Plata's airport ... ": what the fare to each area is, from each airport, in words true of the card. */
function sameFareEverywhere(): string {
  const all = AIRPORT_CODES.every((a) => oneFareFrom(a))
  const popLine = oneFareFrom('POP')
    ? `from Puerto Plata's airport the private ride is ${anyArea('POP', 'one_way')} for up to four to every area`
    : `from Puerto Plata's airport the private ride starts at ${anyArea('POP', 'one_way').replace(/^from /, '')} for up to four`
  return all
    ? `Not for the ride or the tours. ${popLine[0].toUpperCase()}${popLine.slice(1)}, and from Santiago, Santo Domingo and Punta Cana one fare per airport covers every area too.`
    : `${popLine[0].toUpperCase()}${popLine.slice(1)}; from the other airports the fare depends on the area.`
}

/* ------------------------------------------------------------------------------------------------------------------ */
/* Weather: the WMO climate normals, 1991 to 2020, for Puerto Plata's airport                                          */
/* ------------------------------------------------------------------------------------------------------------------ */

/**
 * Station "A. LA UNION" (WMO 78457, 19°45'15"N 70°33'47"W, 16 m), the Gregorio Luperón airport station (La Unión is
 * the airport's former name). Read on Dec 12 2026 from NOAA's archive of the normals each country sent the WMO:
 * Precipitation_Total (Sum, mm), Daily_Maximum_Temperature and Daily_Minimum_Temperature (Mean, °C).
 */
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const RAIN_MM = [191.8, 131.7, 143.3, 151.7, 151.1, 54.1, 71.6, 77.7, 91.2, 145.9, 257.6, 195.3]
const HIGH_C = [28.9, 29.2, 29.5, 30.4, 31.5, 33.1, 33.2, 33.4, 33.3, 32.2, 30.7, 29.7]
const LOW_C = [19.1, 19.0, 19.5, 20.5, 21.7, 22.8, 22.9, 23.0, 22.7, 22.3, 21.4, 20.2]
const RAIN_YEAR_MM = 1663.1
if (Math.abs(RAIN_MM.reduce((a, b) => a + b, 0) - RAIN_YEAR_MM) > 0.2) throw new Error('The weather table\'s months do not add up to its year')

const f = (c: number) => Math.round((c * 9) / 5 + 32)
const temp = (c: number) => `${Math.round(c)}°C (${f(c)}°F)`
const rain = (mm: number) => `${Math.round(mm)} mm (${(mm / 25.4).toFixed(1)} in)`
const idx = (names: string[]) => names.map((n) => MONTHS.indexOf(n))
const byRain = MONTHS.map((m, i) => ({ m, i })).sort((a, b) => RAIN_MM[a.i] - RAIN_MM[b.i])
const DRIEST = byRain.slice(0, 3).map((x) => x.m)
const WETTEST = byRain.slice(-3).map((x) => x.m)
// The sentences below name these months; the normals must still say so.
if (DRIEST.slice().sort().join() !== ['August', 'July', 'June'].join()) throw new Error(`The itinerary calls June to August the driest months, and the normals give ${DRIEST.join(', ')}`)
if (WETTEST.slice().sort().join() !== ['December', 'January', 'November'].join()) throw new Error(`The itinerary calls November to January the wettest months, and the normals give ${WETTEST.join(', ')}`)
const span = (vals: number[], fmt: (v: number) => string) => {
  const lo = Math.min(...vals)
  const hi = Math.max(...vals)
  return fmt(lo) === fmt(hi) ? fmt(lo) : `${fmt(lo)} to ${fmt(hi)}`
}
const mmSpan = (months: string[]) => span(idx(months).map((i) => RAIN_MM[i]), (v) => `${Math.round(v)}`)
const DRY = ['June', 'July', 'August']
const WET = ['November', 'December', 'January']
const MILD = ['February', 'March', 'April']
const highSpan = (months: string[]) => {
  const cs = idx(months).map((i) => HIGH_C[i])
  const c = span(cs, (v) => `${Math.round(v)}`)
  const fs = span(cs, (v) => `${f(v)}`)
  return `${c}°C (${fs}°F)`
}

export const GUIDE_POSTS: BlogPost[] = [
  guidePost({
    slug: 'where-to-stay-puerto-plata',
    title: 'Where to Stay in Puerto Plata, Sosúa and Cabarete: The Six Areas Compared',
    seoTitle: 'Where to Stay in Puerto Plata, Sosúa or Cabarete',
    excerpt: `Six areas on the north coast compared: the beaches, what is nearby, the drive from Puerto Plata airport and the private ride, ${anyArea('POP', 'one_way')} for up to four.`,
    image: '/media/partners/pixabay/cabarete-beach.webp',
    imagePosition: '62% 50%',
    relatedSlugs: ['puerto-plata-itinerary', 'getting-around-puerto-plata', 'puerto-plata-transfer-prices'],
    body: [
      {
        type: 'p',
        text: `The Dominican Republic's north coast runs from Maimón, west of Puerto Plata, to Cabarete in the east, with Puerto Plata's airport (POP) between the city and Sosúa. Where to stay depends on what you came for: ${areaLink('cabarete', 'Cabarete')} for kitesurfing and nightlife, ${areaLink('sosua', 'Sosúa')} for snorkelling in a calm bay, ${areaLink('playa-dorada', 'Playa Dorada')} for beach resorts and golf, ${areaLink('puerto-plata', 'Puerto Plata city')} for its old town, ${areaLink('cofresi', 'Cofresí')} for Ocean World and a quiet beach, and ${areaLink('maimon', 'Maimón')} for the Amber Cove cruise port. Every area is within ${drive(FARTHEST_FROM_POP.code)} of the airport, and our private transfer to any of them is ${anyArea('POP', 'one_way')} for up to four.`,
      },
      { type: 'h2', text: 'The six areas at a glance' },
      {
        type: 'table',
        caption: 'North coast areas, nearest to Puerto Plata airport (POP) first',
        head: ['Area', 'Best for', 'From POP', 'Private ride, 1 to 4'],
        rows: POP_AREAS.map((z) => [z.label, BEST_FOR[z.area], drive(z.code), `${oneWay(z.code)} one way`]),
      },
      { type: 'h2', text: 'Sosúa: a calm bay, closest to the airport' },
      {
        type: 'p',
        text: `Sosúa is ${drive('POP:sosua')} from the airport. Playa Sosúa curves around a sheltered bay lined with bars, restaurants and shops, busy at weekends, and its reefs close to shore make it a favourite for snorkelling and diving. Playa Alicia, also in Sosúa, is quieter. The town has a history few beach towns share: from 1940 several hundred Jewish refugees from Germany and Austria settled here, on a former banana plantation. Their synagogue still stands; the museum beside it is closed while it is renovated.`,
      },
      { type: 'p', text: `Hotels on our list in Sosúa include ${hotelLink('pop-casa-marina-beach-and-reef')} and ${hotelLink('pop-alicia-beach-hotel')}, alongside apartments and aparthotels.` },
      { type: 'h2', text: 'Playa Dorada and Costa Dorada: resorts and golf' },
      {
        type: 'p',
        text: `Playa Dorada was planned as a resort area in the late 1970s, just east of the city. Its hotels sit along the beach around an 18-hole golf course by Robert Trent Jones Sr., with Mount Isabel de Torres behind. Costa Dorada, a separate complex just to the west, lies between Playa Dorada and the city. Both are ${drive('POP:playa-dorada')} from the airport and a few minutes from the old town.`,
      },
      { type: 'p', text: `Hotels on our list here include ${hotelLink('pop-iberostar-waves-costa-dorada')}, ${hotelLink('pop-sunscape-puerto-plata')} and ${hotelLink('pop-viva-heavens-by-wyndham')}.` },
      { type: 'h2', text: 'Puerto Plata city: the old town and the Malecón' },
      {
        type: 'p',
        text: `Staying in the city puts the old town at your door. Independencia Central Park is ringed by pastel Victorian-era buildings, with the white cathedral over the square, and the streets around it keep wooden houses with carved gingerbread trim, built from the 1850s to the early 1900s. The Malecón, the seafront avenue, ends on its point at Fortaleza San Felipe, the Spanish fort finished in 1577. The Taino Bay cruise terminal, opened in December 2021, is in the city's own harbour. The city is ${drive('POP:puerto-plata')} from the airport, and any address in town goes under "Other hotel or villa, Puerto Plata city" at the same fare as the hotels.`,
      },
      { type: 'h2', text: 'Cabarete: wind, waves and nightlife' },
      {
        type: 'p',
        text: `Cabarete, ${drive('POP:cabarete')} from the airport, is the coast's water-sports town. The Ministry of Tourism calls Cabarete Beach the centre of kitesurfing, dining and nightlife, and Kite Beach a global centre of kiteboarding. West of town, Playa Encuentro is the north coast's best surfing beach, with breaks for every level and its best waves from October to April. The wind is steadiest from June to August and good again from December to April. The Master of the Ocean, five days of surfing, paddleboarding, windsurfing, kitesurfing and wingfoiling, was held in Cabarete in September in 2025 and 2026.`,
      },
      { type: 'p', text: `Hotels on our list in Cabarete include ${hotelLink('pop-viva-tangerine-by-wyndham')} and ${hotelLink('pop-agualina-kite-resort')}, alongside apartments, townhouses and a hostel.` },
      { type: 'h2', text: 'Cofresí and Costambar: Ocean World and a quiet beach' },
      {
        type: 'p',
        text: `West of the city, Cofresí is home to Ocean World Adventure Park, open daily since 2004, with dolphin swims, sea lion and shark shows, birds and a reef aquarium, and a marina beside it. Playa Cofresí, next to the park, has calm water and plenty of shade, and the Ministry of Tourism lists it as family friendly. Costambar, next door, is a quiet beachside community of holiday homes and condominiums. The drive from the airport is ${drive('POP:cofresi')}.`,
      },
      { type: 'p', text: `Hotels on our list here include ${hotelLink('pop-cofresi-palm-beach-and-spa-resort')} and ${hotelLink('pop-lifestyle-holidays-vacation-resort')}.` },
      { type: 'h2', text: 'Maimón and Amber Cove: the cruise port' },
      {
        type: 'p',
        text: `Maimón Bay, the farthest area west at ${drive('POP:maimon')} from the airport, is where Carnival Corporation opened its Amber Cove cruise port in 2015. On the bay are Senator's two resorts: ${hotelLink('pop-playabachata-resort')}, which takes all ages, and ${hotelLink('pop-senator-puerto-plata-spa-resort')}, on a golden beach more than a kilometre long. If your ship docks at Amber Cove or Taino Bay, our tours pick you up just outside the terminal and plan the day around the all-aboard time.`,
      },
      { type: 'h2', text: 'Does where you stay change the price?' },
      {
        type: 'p',
        text: `${sameFareEverywhere()} Our tours pick you up at your hotel in every one of these areas for the same price. [See the fare to your hotel](/transfers).`,
      },
      {
        type: 'p',
        text: 'What changes is the kind of place to stay. On our list, Playa Dorada and Maimón are mostly beach resorts; Sosúa and Cabarete mix resorts with apartments, aparthotels, townhouses and a hostel; Costambar is holiday homes and condominiums. A villa or apartment that is not on our list goes under "Other hotel or villa" in its area.',
      },
      { type: 'p', text: 'Flying into Santiago, Santo Domingo or Punta Cana instead? [Compare the four airports](/blog/puerto-plata-airports-guide), or see [every fare and drive time on one page](/blog/puerto-plata-transfer-prices).' },
      {
        type: 'faq',
        items: [
          {
            q: 'What is the best area to stay in Puerto Plata?',
            a: 'It depends on the trip: Playa Dorada for beach resorts and golf a few minutes from the old town; Sosúa for calm water and snorkelling, the closest to the airport; Cabarete for kitesurfing, surfing and nightlife; Puerto Plata city for the old town and the Malecón; Cofresí for Ocean World and a quiet beach.',
          },
          {
            q: 'Is Sosúa or Cabarete better?',
            a: `Sosúa has a calm, sheltered bay for swimming and snorkelling and is ${drive('POP:sosua')} from the airport. Cabarete has the wind and waves for kitesurfing and surfing, and more nightlife, ${drive('POP:cabarete')} away.`,
          },
          {
            q: 'How far is Cabarete from Puerto Plata airport?',
            a: `${drive('POP:cabarete')[0].toUpperCase()}${drive('POP:cabarete').slice(1)} by private transfer, ${oneWay('POP:cabarete')} one way for up to four.`,
          },
          {
            q: 'Which area is closest to Puerto Plata airport?',
            a: `Sosúa, ${drive('POP:sosua')} away. The farthest is ${FARTHEST_FROM_POP.label}, ${drive(FARTHEST_FROM_POP.code)}.`,
          },
          {
            q: 'Do your tours pick up in every area?',
            a: 'Yes: at hotels from Maimón to Cabarete, at Puerto Plata airport and just outside the Amber Cove and Taino Bay cruise terminals, at the same price.',
          },
        ],
      },
      {
        type: 'sources',
        items: [
          { label: 'Ministry of Tourism: Puerto Plata', url: 'https://www.godominicanrepublic.com/destinations/puerto-plata' },
          { label: 'Ministry of Tourism: Sosúa', url: 'https://www.godominicanrepublic.com/destinations/sosua' },
          { label: 'Ministry of Tourism: Playa Sosúa', url: 'https://www.godominicanrepublic.com/things-to-do/playa-sosua' },
          { label: 'Ministry of Tourism: Cabarete', url: 'https://www.godominicanrepublic.com/destinations/cabarete' },
          { label: 'Ministry of Tourism: why Cabarete is the surf and wind city', url: 'https://www.godominicanrepublic.com/blog/post/why-cabarete-is-the-surf-and-wind-city' },
          { label: 'Ministry of Tourism: Parque Independencia', url: 'https://www.godominicanrepublic.com/things-to-do/parque-independencia' },
          { label: 'Ministry of Tourism: Fortaleza San Felipe', url: 'https://www.godominicanrepublic.com/things-to-do/fortaleza-san-felipe' },
          { label: 'Ministry of Tourism: Playa Dorada golf course', url: 'https://www.godominicanrepublic.com/things-to-do/playa-dorada-golf-course' },
          { label: 'Ministry of Tourism: Ocean World Adventure Park', url: 'https://www.godominicanrepublic.com/things-to-do/ocean-world-adventure-park' },
          { label: 'Ministry of Tourism: Playa Cofresí', url: 'https://www.godominicanrepublic.com/things-to-do/playa-cofresi' },
          { label: 'Ocean World Adventure Park', url: 'https://www.oceanworld.net/' },
          { label: 'Amber Cove cruise port', url: 'https://www.ambercoveport.com/' },
          { label: 'Senator Hotels & Resorts: Playabachata', url: 'https://www.senatorhr.com/en/playabachata-spa-resort/' },
          { label: 'Senator Hotels & Resorts: Senator Puerto Plata', url: 'https://www.senatorhr.com/en/senator-puerto-plata-spa-resort/' },
          { label: 'Diario Libre, 2021: Taino Bay opens with the MSC Seashore', url: 'https://www.diariolibre.com/economia/inauguran-nuevo-puerto-en-puerto-plata-con-la-llegada-de-un-crucero-DB30469309' },
          { label: 'Diario Libre, 2015: the houses of Puerto Plata', url: 'https://www.diariolibre.com/actualidad/las-casas-cono-de-puerto-plata-son-o-no-de-estilo-victorianoa-OGDL978251' },
          { label: 'Jewish Virtual Library: the Dominican Republic as a haven for Jewish refugees', url: 'https://www.jewishvirtuallibrary.org/dominican-republic-as-haven-for-jewish-refugees' },
          { label: 'JTA, 2023: the Sosúa museum, closed', url: 'https://www.jta.org/2023/04/26/global/the-dominican-republic-was-a-haven-for-jews-fleeing-the-nazis-a-museum-project-could-tell-that-story' },
          { label: 'El Día, January 2026: the museum to be renovated', url: 'https://eldia.com.do/paliza-anuncia-intervencion-integral-y-puesta-en-valor-del-museo-judio-de-sosua/' },
          { label: 'Diario Libre, June 2026: Master of the Ocean returns in September', url: 'https://www.diariolibre.com/deportes/mas-deportes/2026/06/12/master-of-the-ocean-2026-vuelve-a-cabarete-en-septiembre/3564915' },
        ],
      },
    ],
  }),

  guidePost({
    slug: 'getting-around-puerto-plata',
    title: 'Getting to and Around Puerto Plata: Flights, Taxis, Buses and Car Hire',
    seoTitle: 'Getting Around Puerto Plata: Flights, Taxis, Buses',
    excerpt: 'The airlines that fly to Puerto Plata (POP), and how taxis, Uber, guaguas, coaches and hire cars work on the north coast, beside a fixed-fare private transfer.',
    image: '/media/partners/pixabay/malecon-from-above.webp',
    imagePosition: '55% 50%',
    relatedSlugs: ['puerto-plata-transfer-prices', 'where-to-stay-puerto-plata', 'puerto-plata-airports-guide'],
    body: [
      {
        type: 'p',
        text: "The north coast's own airport is Gregorio Luperón International (POP), between Puerto Plata and Sosúa. From there a private transfer, a taxi, Uber or a hire car takes you to your hotel. Guaguas, the shared minibuses, run between the towns, and coaches link Puerto Plata and Sosúa with Santiago and Santo Domingo. Here is how each works, with the airlines that fly in this winter.",
      },
      { type: 'h2', text: 'Which airlines fly to Puerto Plata?' },
      {
        type: 'p',
        text: "The airport lists twelve airlines: American, Delta, JetBlue, Air Canada, WestJet, Air Transat, Flair, Condor, Edelweiss, LOT, Copa and Wingo. Many routes run only in winter, so check with the airline. These were announced for the 2026 to 2027 season by the airlines or by AERODOM, the airport's operator:",
      },
      {
        type: 'table',
        caption: 'Routes to Puerto Plata (POP) announced for winter 2026 to 2027',
        head: ['Airline', 'From', 'Flights'],
        rows: [
          ['Flair', 'Montreal', 'Twice a week from December 18, 2026'],
          ['Flair', 'Toronto', 'Up to twice a week from December 19, 2026'],
          ['WestJet', 'Winnipeg', 'Weekly from December 15, 2026, for the winter'],
          ['Air Transat', 'London, Ontario', 'Weekly from December 15, 2026, for the winter'],
          ['Condor', 'Frankfurt', 'Wednesdays and Sundays, winter 2026 to 2027'],
          ['Copa', 'Panama City', 'Four a week since July 1, 2026'],
          ['Wingo', 'Bogotá', 'Twice a week, October 6, 2026 to January 25, 2027'],
        ],
      },
      {
        type: 'p',
        text: `No flight to Puerto Plata from where you live? Santiago (STI) is ${drive('STI:puerto-plata')} from the city by road, Santo Domingo (SDQ) ${drive('SDQ:puerto-plata')} and Punta Cana (PUJ) ${drive('PUJ:puerto-plata')}: [compare the four airports](/blog/puerto-plata-airports-guide).`,
      },
      { type: 'h2', text: 'Do you need the E-Ticket?' },
      {
        type: 'p',
        text: "Yes. Every traveller fills in the Dominican Republic's E-Ticket, the free electronic entry and exit form, on the government's site, eticket.migracion.gob.do: before flying in, and again before flying home. Look-alike sites charge for it; the official one does not.",
      },
      { type: 'h2', text: 'How do taxis work at Puerto Plata airport?' },
      {
        type: 'p',
        text: "Taxis are not metered, so agree the fare before you set off, and take one from the official stand: that is the Canadian government's advice, and the Ministry of Tourism says fares within towns are set by the taxi associations. We found no published fare from the airport to the towns, so the price is the one you agree on the day.",
      },
      {
        type: 'p',
        text: `A private transfer is the fixed-price alternative: ${anyArea('POP', 'one_way')} for up to four to any area from ${areaLink('maimon', 'Maimón')} to ${areaLink('cabarete', 'Cabarete')}, paid when you book, with your driver waiting at arrivals holding a sign with your name. [See the fare to your hotel](/transfers).`,
      },
      { type: 'h2', text: 'Is there Uber in Puerto Plata?' },
      {
        type: 'p',
        text: "Yes, in Puerto Plata and Sosúa: Uber's own pages say you can request a ride there at any hour. It has no page for Cabarete. At the airport, Uber says pickup points vary, and it warns against people inside the terminal offering Uber rides. The US Embassy's advice is to check the driver's name and the plate before you get in.",
      },
      { type: 'h2', text: 'Guaguas, carros públicos and motoconchos' },
      {
        type: 'p',
        text: "Guaguas, usually white minibuses, run along set routes and stop for anyone on the way; expreso vans skip the roadside stops. Carros públicos are shared cars on fixed routes. Both are cheap, but the UK government warns that they are often uninsured, and Canada's advises against them. Motoconchos, motorbike taxis, often carry no helmet for the passenger even though the law requires one, and the US Embassy does not recommend them.",
      },
      { type: 'h2', text: 'Coaches to Santiago and Santo Domingo' },
      {
        type: 'p',
        text: "Two coach companies link Puerto Plata and Sosúa with Santiago and Santo Domingo: Metro and Caribe Tours. This is Metro's own timetable, read on December 12, 2026:",
      },
      {
        type: 'table',
        caption: 'Metro coaches, Monday to Saturday (Sunday and holiday times differ)',
        head: ['From', 'Departures', 'Fare'],
        rows: [
          ['Santo Domingo, to Santiago and Puerto Plata', '7 AM, 9 AM, 11 AM, 2 PM, 4 PM and 7 PM; the 7 AM, 11 AM, 2 PM and 4 PM go on to Sosúa', 'RD$550 to Puerto Plata, RD$575 to Sosúa'],
          ['Puerto Plata, to Santiago and Santo Domingo', '7 AM, 9 AM, 11 AM, 2 PM, 4 PM and 6:30 PM', 'RD$275 to Santiago, RD$550 to Santo Domingo'],
          ['Sosúa, to Santiago and Santo Domingo', '8 AM, 10 AM, 1 PM and 5:30 PM', 'RD$275 to Santiago, RD$575 to Santo Domingo'],
        ],
      },
      {
        type: 'p',
        text: "Metro's Puerto Plata terminal is on Calle Beller at the corner of 16 de Agosto, and its timetable lists no airport stops. Caribe Tours, the other company, also serves Santo Domingo, Santiago, Puerto Plata and Sosúa.",
      },
      { type: 'h2', text: 'Renting a car' },
      {
        type: 'p',
        text: 'Enterprise and Alamo at Puerto Plata airport rent to drivers from age 21, with a daily fee for drivers under 25, and hold US$500 on a credit card on top of the rental; neither takes debit cards. Traffic drives on the right. The US Embassy advises full insurance and not driving at night, and the UK and Canadian governments give different limits for how long a foreign licence is valid, so ask your rental company. Driving up from Santo Domingo, the toll on the Duarte highway to Santiago rose to RD$100 in January 2025.',
      },
      { type: 'h2', text: 'Which is best from the airport?' },
      {
        type: 'table',
        caption: 'From Puerto Plata airport (POP) to your hotel',
        head: ['Option', 'Price', 'Good to know'],
        rows: [
          ['Private transfer', `${anyArea('POP', 'one_way')} for up to four, fixed`, 'Your driver waits at arrivals holding a sign with your name, and we follow your flight'],
          ['Taxi', 'Agreed before you set off', 'Not metered; take one from the official stand'],
          ['Uber', 'Shown in the app', 'Puerto Plata and Sosúa; pickup points at the airport vary'],
          ['Hire car', 'A daily rate, and a US$500 hold on a credit card', 'From age 21; no debit cards'],
        ],
      },
      {
        type: 'faq',
        items: [
          {
            q: 'Which airlines fly to Puerto Plata?',
            a: "Puerto Plata's airport lists American, Delta, JetBlue, Air Canada, WestJet, Air Transat, Flair, Condor, Edelweiss, LOT, Copa and Wingo. For winter 2026 to 2027, Flair flies from Montreal and Toronto, WestJet from Winnipeg, Air Transat from London, Ontario, Condor from Frankfurt, Copa from Panama City and Wingo from Bogotá.",
          },
          {
            q: 'Is there Uber at Puerto Plata airport?',
            a: 'Uber operates in Puerto Plata and Sosúa. Its airport page says pickup points at POP vary, and it warns against anyone inside the terminal offering Uber rides.',
          },
          {
            q: 'How much is a taxi from Puerto Plata airport?',
            a: `There is no published fare: taxis are not metered, so agree the price before you set off. Our private transfer from POP is ${anyArea('POP', 'one_way')} for up to four, to any area from Maimón to Cabarete.`,
          },
          {
            q: 'Is there a bus from Santo Domingo to Puerto Plata?',
            a: 'Yes. Metro coaches leave Santo Domingo for Puerto Plata at 7 AM, 9 AM, 11 AM, 2 PM, 4 PM and 7 PM, Monday to Saturday, for RD$550, and Caribe Tours also runs the route.',
          },
          {
            q: 'Do I need an E-Ticket for the Dominican Republic?',
            a: "Yes, to enter and to leave. It is free on the government's site, eticket.migracion.gob.do.",
          },
          {
            q: 'Which side of the road do they drive on in the Dominican Republic?',
            a: 'The right.',
          },
        ],
      },
      {
        type: 'sources',
        items: [
          { label: 'Puerto Plata airport: airlines', url: 'https://aeropuertopuertoplata.com/aerolineas/' },
          { label: 'AERODOM, August 3, 2026: new routes and more flights to Puerto Plata', url: 'https://prensa.aerodom.com/news/aerodom-anuncia-nuevas-rutas-y-mas-frecuencias-para-fortalecer-la-conectividad-aerea-de-puerto-plata-cafc9-d7826.html' },
          { label: 'AERODOM, September 23, 2026: Wingo and Flair to Puerto Plata', url: 'https://prensa.aerodom.com/news/aerodom-fortalece-la-conectividad-de-puerto-plata-con-nuevas-rutas-de-wingo-y-flair-3ad7d-d7826.html' },
          { label: 'Air Transat, April 17, 2026: London, Ontario to Puerto Plata', url: 'https://www.newswire.ca/en/releases/archive/April2026/17/c0379.html' },
          { label: 'Condor: winter 2026 to 2027 timetable', url: 'https://www.condor.com/de/generated/flugplan_W2027.pdf' },
          { label: 'UK government: Dominican Republic entry requirements', url: 'https://www.gov.uk/foreign-travel-advice/dominican-republic/entry-requirements' },
          { label: 'UK government: Dominican Republic safety and security', url: 'https://www.gov.uk/foreign-travel-advice/dominican-republic/safety-and-security' },
          { label: 'Government of Canada: travel advice for the Dominican Republic', url: 'https://travel.gc.ca/destinations/dominican-republic' },
          { label: 'US Embassy: getting around safely in the Dominican Republic', url: 'https://do.usembassy.gov/getting-around-safely-in-the-dominican-republic-as-a-u-s-citizen/' },
          { label: 'Ministry of Tourism: getting around', url: 'https://www.godominicanrepublic.com/travel/getting-around' },
          { label: 'El Nuevo Diario, 2025: the E-Ticket is free', url: 'https://elnuevodiario.com.do/denuncian-empresa-privada-parece-estatal-y-cobra-mas-de-us100-por-e-ticket/' },
          { label: 'Uber: Puerto Plata', url: 'https://www.uber.com/global/en/cities/puerto-plata/' },
          { label: 'Uber: Sosúa', url: 'https://www.uber.com/global/en/r/cities/sosua-cibao-norte-do/' },
          { label: 'Uber: pickups at Puerto Plata airport', url: 'https://www.uber.com/global/en/r/airports/pop/pickup/' },
          { label: 'Metro: timetable and fares', url: 'https://metroserviciosturisticos.com/horarios' },
          { label: 'Enterprise: Puerto Plata airport', url: 'https://www.enterprise.com/en/car-rental-locations/do/puerto-plata-gregorio-luperon-airport-lih2.html' },
          { label: 'Alamo: Puerto Plata airport', url: 'https://www.alamo.com/en/car-rental-locations/do/puerto-plata-gregorio-luperon-airport-lid6.html' },
          { label: 'Law 63-17 on transit, article 247: drive on the right', url: 'https://www.dgii.gov.do/legislacion/leyesTributarias/Documents/Otras%20Leyes%20de%20Inter%C3%A9s/63-17.pdf' },
          { label: 'Diario Libre, January 2025: the tolls that went up', url: 'https://www.diariolibre.com/actualidad/nacional/2025/01/10/cuales-son-los-peajes-que-aumentaran-de-precio/2964110' },
        ],
      },
    ],
  }),

  guidePost({
    slug: 'puerto-plata-itinerary',
    title: 'Puerto Plata Itinerary: 3, 5 or 7 Days on the North Coast',
    seoTitle: 'Puerto Plata Itinerary: 3, 5 or 7 Days',
    excerpt: 'How to spend 3, 5 or 7 days around Puerto Plata, Sosúa and Cabarete: the old town, the Damajagua waterfalls, the beaches, the weather by month and the events.',
    image: '/media/partners/lasanc/city-tour/umbrella-street-overhead-1920.webp',
    imagePosition: '50% 40%',
    relatedSlugs: ['where-to-stay-puerto-plata', 'damajagua-waterfalls-puerto-plata', 'puerto-plata-city-tour'],
    body: [
      {
        type: 'p',
        text: `Three days covers Puerto Plata's essentials: the old town, the Damajagua waterfalls and a day on the beach. Five adds an ATV or buggy ride and Cabarete's surf beaches, and seven leaves room for Ocean World, the monkeys and a slower pace. The north coast is warm all year, with average highs of ${temp(HIGH_C[0])} in January and ${temp(HIGH_C[7])} in August, and its rainiest months are November to January.`,
      },
      { type: 'h2', text: "Day 1: Puerto Plata's old town" },
      {
        type: 'p',
        text: "Start at Independencia Central Park, with its gazebo, the white cathedral and the painted houses around the square. The Dominican Amber Museum, on Calle Duarte, shows amber with insects, a scorpion and even a lizard caught in it millions of years ago; the Gemological Institute of America says Dominican amber is the most likely of any to hold insects. By its own site the museum opens Monday to Friday from 9 AM to 5 PM and Saturday from 9 AM to 3 PM. Walk Umbrella Street, hung with rainbow umbrellas, and the pink Paseo de Doña Blanca, then follow the Malecón, the seafront avenue, to Fortaleza San Felipe, the Spanish fort finished in 1577 and now a museum.",
      },
      {
        type: 'p',
        text: `${tourLink(106, 'Our private city tour')} takes in the park, the cathedral, the Amber Museum, Umbrella Street and Doña Blanca, passes the fort on the Malecón, and stops where rum is made, cigars are rolled and chocolate is ground, in ${hours(106)} for ${blogFrom(106)}.`,
      },
      { type: 'h2', text: 'Day 2: the Damajagua waterfalls' },
      {
        type: 'p',
        text: `Inland near Imbert, the 27 Charcos of Damajagua are a chain of waterfalls and pools in a protected canyon, run by the Environment Ministry with the local river guides' association; 210,000 people visited in 2024. With a park guide, a helmet and a life jacket you climb the canyon, then come back down by jumping into the pools and sliding the rock. ${tourLink(104)} takes ${hours(104)} for ${blogFrom(104)}, and [our Damajagua guide](/blog/damajagua-waterfalls-puerto-plata) compares the tours that go.`,
      },
      { type: 'h2', text: 'Day 3: a beach day' },
      {
        type: 'p',
        text: 'Pick a beach by what you want from it. Playa Sosúa curves around a calm bay with reefs close to shore, good for snorkelling and diving. Cabarete Beach is the north coast\'s kitesurfing centre, lined with restaurants and bars. Playa Cofresí, beside Ocean World, is calm and shaded. [Where to stay](/blog/where-to-stay-puerto-plata) has more on each area.',
      },
      { type: 'h2', text: 'Days 4 and 5: ATVs, buggies and Cabarete' },
      {
        type: 'p',
        text: `Spend a morning off the road. ${tourLink(103)} puts you on a quad of your own on the dirt tracks, shallow rivers and mud behind Puerto Plata, ${blogFrom(103)} for ${hours(103)}, and on ${tourLink(105)} one of you drives a two-seat buggy and the other rides, ${blogFrom(105)} for ${hours(105)}. Then give a day to Cabarete: watch the kites on Cabarete Beach, see the surfers at Playa Encuentro, whose waves are best from October to April, and stay for dinner on the beach.`,
      },
      { type: 'h2', text: 'Days 6 and 7: Ocean World, monkeys and a day that does two things' },
      {
        type: 'p',
        text: `In Cofresí, Ocean World Adventure Park has dolphin swims, sea lion and shark shows and a reef aquarium. On ${tourLink(108)} the monkeys climb onto your hands to eat, before a walk through the plantation, ${blogFrom(108)} for ${hours(108)}. For the last day, pair two things: ${tourLink(111)} adds a zip line circuit through the trees and a Dominican meal to the falls (${blogFrom(111)}), and ${tourLink(113)} follows the falls with the old town, ${blogFrom(113)}.`,
      },
      { type: 'h2', text: 'When is the best time to visit Puerto Plata?' },
      {
        type: 'p',
        text: `It is warm all year. The driest months are June, July and August, with ${mmSpan(DRY)} mm of rain each, but they are also the hottest, with highs of ${highSpan(DRY)}, and they fall in the Atlantic hurricane season, which runs from June 1 to November 30. November, December and January are the wettest, with ${mmSpan(WET)} mm a month. February to April strike a balance: highs of ${highSpan(MILD)} and ${mmSpan(MILD)} mm of rain a month.`,
      },
      {
        type: 'table',
        caption: 'Puerto Plata weather by month: averages for 1991 to 2020 at the airport',
        head: ['Month', 'High', 'Low', 'Rain'],
        rows: MONTHS.map((m, i) => [m, temp(HIGH_C[i]), temp(LOW_C[i]), rain(RAIN_MM[i])]),
      },
      { type: 'h2', text: 'Events through the year' },
      {
        type: 'list',
        items: [
          'February: Puerto Plata\'s carnival. Parades fill the Malecón on Sundays through February, with the Taimáscaros, the city\'s own carnival devils, created in 1991, their costumes sewn with sea shells in place of bells. In 2026 the closing parade was on March 1.',
          'February 27: Independence Day, for the day in 1844 when the Dominican Republic declared its independence. In 2027 it falls on a Saturday.',
          'June: the Cabarete Wing Fest, for wingfoiling and parawing; in 2026 it ran from June 17 to 21.',
          'September: the Master of the Ocean in Cabarete, five days of surfing, paddleboarding, windsurfing, kitesurfing and wingfoiling; in 2026 it ran from September 16 to 20.',
          'All year: merengue. UNESCO lists the music and dance of merengue as intangible cultural heritage, and calls the north of the country the cradle of the practice.',
        ],
      },
      { type: 'h2', text: 'Is the Puerto Plata cable car open?' },
      {
        type: 'p',
        text: 'No. The cable car up Mount Isabel de Torres is closed for a full rebuild, with reopening planned for the first quarter of 2028. [What that means for a visit](/blog/puerto-plata-cable-car).',
      },
      {
        type: 'faq',
        items: [
          {
            q: 'How many days do you need in Puerto Plata?',
            a: 'Three days covers the old town, the Damajagua waterfalls and a beach day; five to seven leave time for an ATV or buggy ride, Cabarete and Ocean World. The Ministry of Tourism suggests 2 to 4 days for Puerto Plata itself.',
          },
          {
            q: 'What is the best month to visit Puerto Plata?',
            a: `For the least rain, June to August, with ${mmSpan(DRY)} mm a month, though they are the hottest months and in the hurricane season. For milder days, February to April, with highs of ${highSpan(MILD)}.`,
          },
          {
            q: 'What is Puerto Plata known for?',
            a: 'Its amber, the 16th-century Fortaleza San Felipe, the Victorian-era houses of the old town, Umbrella Street, the Damajagua waterfalls inland and, along the coast, Sosúa\'s bay and Cabarete\'s kitesurfing.',
          },
          {
            q: 'When is carnival in Puerto Plata?',
            a: 'On Sundays in February, on the Malecón, ending around the start of March: in 2026 the closing parade was on March 1.',
          },
          {
            q: 'Does it rain a lot in Puerto Plata?',
            a: `About ${Math.round(RAIN_YEAR_MM).toLocaleString('en-US')} mm (${Math.round(RAIN_YEAR_MM / 25.4)} in) a year at the airport, the wettest months being November, December and January. ${DRIEST[0]} is the driest month, with ${Math.round(Math.min(...RAIN_MM))} mm.`,
          },
        ],
      },
      {
        type: 'sources',
        items: [
          { label: 'NOAA: WMO climate normals 1991 to 2020, Puerto Plata airport (A. La Unión, 78457)', url: 'https://www.nodc.noaa.gov/archive/arc0216/0253808/2.2/data/0-data/Region-4-WMO-Normals-9120/DominicanRepublic/CSV/ALaUnion_78457.csv' },
          { label: 'NOAA: the Atlantic hurricane season', url: 'https://www.cpc.ncep.noaa.gov/products/outlooks/hurricane.shtml' },
          { label: 'Ministry of Tourism: Puerto Plata', url: 'https://www.godominicanrepublic.com/destinations/puerto-plata' },
          { label: 'Ministry of Tourism: Fortaleza San Felipe', url: 'https://www.godominicanrepublic.com/things-to-do/fortaleza-san-felipe' },
          { label: 'El Día, November 2025: the fort as a museum', url: 'https://eldia.com.do/museo-fortaleza-colonial-san-felipe-estara-libre-de-costo-fines-de-semana-para-visitantes-nacionales/' },
          { label: 'Dominican Amber Museum', url: 'https://www.ambermuseum.com/' },
          { label: 'GIA: amber buying guide', url: 'https://www.gia.edu/amber/buyers-guide' },
          { label: 'Hoy, January 2025: Damajagua, 210,000 visitors in 2024', url: 'https://hoy.com.do/el-pais/salto-de-la-damajagua-lider-turismo-de-aventura-en-el-pais_1026903.html' },
          { label: 'Ministry of Tourism: Ocean World Adventure Park', url: 'https://www.godominicanrepublic.com/things-to-do/ocean-world-adventure-park' },
          { label: 'Ministry of Tourism: why Cabarete is the surf and wind city', url: 'https://www.godominicanrepublic.com/blog/post/why-cabarete-is-the-surf-and-wind-city' },
          { label: 'DR1, February 2025: carnival Sundays in Puerto Plata', url: 'https://dr1.com/news/?p=230656' },
          { label: 'CDN, 2026: carnival dates, the closing parade', url: 'https://cdn.com.do/nacionales/carnavales-2026-fechas-y-destinos-esenciales/' },
          { label: 'Diario Libre, March 2026: the Taimáscaros', url: 'https://www.diariolibre.com/revista/cultura/2026/03/09/puerto-plata-protagonista-del-desfile-nacional-de-carnaval/3463496' },
          { label: 'Diario Libre, June 2026: Master of the Ocean returns in September', url: 'https://www.diariolibre.com/deportes/mas-deportes/2026/06/12/master-of-the-ocean-2026-vuelve-a-cabarete-en-septiembre/3564915' },
          { label: 'Surf Magazin: Cabarete Wing Fest 2026', url: 'https://www.surf-magazin.de/en/wingsurfing/scene-and-events/caribbean-event-cabarete-wing-fest-2026-combines-lifestyle-and-para-wing-world-class/' },
          { label: 'UNESCO: the music and dance of merengue', url: 'https://ich.unesco.org/en/RL/music-and-dance-of-the-merengue-in-the-dominican-republic-01162' },
          { label: 'History.com: February 27, 1844', url: 'https://www.history.com/this-day-in-history/february-27/dominican-republic-declares-independence' },
          { label: 'Revista Mercado: the 2027 holidays', url: 'https://revistamercado.do/money-invest/daily-news/feriados-2027-calendario-oficial-ministerio-de-trabajo/' },
        ],
      },
    ],
  }),
]

/** The guides' own photos, held to the media register (lib/partner-media.json) by tests/unit/blog-guides.spec.ts. */
export const GUIDE_IMAGES = GUIDE_POSTS.map((p) => p.image)
