/**
 * Builds the airport-ride rate card (lib/ride-card.json), its hotel points
 * (lib/transfer-points.json) and its provenance (lib/ride-card.meta.json) from:
 *
 *  - docs/partners/dr-transfer-areas.json: our ride areas, our transport
 *    partner's own zones (Lasanc Transfers Tours, since Dec 10 2026: the north
 *    coast from Maimón to Cabarete), each with its home airport and the
 *    airports Lasanc sells rides to it from, and each airport's fare;
 *  - docs/partners/dr-hotels.json: the hotels in those zones, each in one area
 *    and located on OpenStreetMap where it could be;
 *  - OSRM over the Geofabrik "haiti-and-domrep" extract, for the drive from
 *    each airport to each hotel.
 *
 * MAPL Tours Jamaica has one airport and prices each hotel from Collin's sheet.
 * Here a hotel can be reached from more than one airport (a Sosúa resort from
 * Puerto Plata, Santiago, Santo Domingo or Punta Cana), so the card has a ZONE
 * per airport and area ("POP:sosua") and a DESTINATION per airport and hotel
 * ("pop-casa-marina-beach-and-reef"): everything downstream (cart, checkout,
 * the server's price, the stored subtotal, the payout) keeps working from one
 * destination id, exactly as it does in Jamaica, and the airport is part of it.
 *
 * Prices: Lasanc publishes one fare per vehicle from each airport to any hotel
 * in the Puerto Plata area (US$50 from Puerto Plata, US$110 from Santiago,
 * US$220 from Santo Domingo, US$460 from Punta Cana, its sale prices on Dec 10
 * 2026). That public fare stands in for the driver rate of every zone sold from
 * the airport until Lasanc sends its net rates (asked for, Dec 10 2026);
 * lib/partner-status.json records them as samples, and
 * scripts/check-partner-media.mjs refuses a deploy until they are agreed.
 * Parties of 5 to 7 pay a per-person rate, a fifth of the party rate and never
 * under US$7, floored at the party rate (Jamaica's rule), until Lasanc says
 * what its larger vehicle costs. The drive times on the card are OSRM's.
 *
 * Run (tools as in scripts/build-drive-times.mts, with the Dominican extract):
 *
 *   mkdir -p ~/osrm-dr && cd ~/osrm-dr
 *   npm init -y >/dev/null && npm install @project-osrm/osrm@26.10.0
 *   curl -fLO https://download.geofabrik.de/central-america/haiti-and-domrep/haiti-and-domrep-latest.osm.pbf
 *   curl -fLO https://download.geofabrik.de/central-america/haiti-and-domrep/haiti-and-domrep-latest.osm.pbf.md5
 *   md5 -q haiti-and-domrep-latest.osm.pbf; cat haiti-and-domrep-latest.osm.pbf.md5   # must match
 *   B=node_modules/@project-osrm/osrm/lib/binding_napi_v8
 *   $B/osrm-extract -p node_modules/@project-osrm/osrm/profiles/car.lua haiti-and-domrep-latest.osm.pbf
 *   $B/osrm-contract haiti-and-domrep-latest.osrm
 *
 * then, from the repo:
 *
 *   OSRM_MODULE=~/osrm-dr/node_modules/@project-osrm/osrm/lib/index.js \
 *   OSRM_DATA=~/osrm-dr/haiti-and-domrep-latest.osrm \
 *   OSM_EXTRACT_MD5=<the md5 above> OSM_EXTRACT_DATE=<YYYY-MM-DD> \
 *   npx tsx scripts/build-ride-card.mts
 *
 * Drive times are OSRM's car profile with no traffic, the mean of both
 * directions. Data © OpenStreetMap contributors (ODbL).
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const MAX_SNAP_M = 600

function need(name: string): string {
  const v = process.env[name]
  if (!v) {
    console.error(`${name} is not set. See the header of scripts/build-ride-card.mts.`)
    process.exit(1)
  }
  return v
}
const moduleUrl = pathToFileURL(need('OSRM_MODULE')).href
const dataPath = need('OSRM_DATA')
const md5 = need('OSM_EXTRACT_MD5')
const downloaded = need('OSM_EXTRACT_DATE')
if (!/^[0-9a-f]{32}$/.test(md5)) throw new Error('OSM_EXTRACT_MD5 is not an md5')
if (!/^\d{4}-\d{2}-\d{2}$/.test(downloaded)) throw new Error('OSM_EXTRACT_DATE is not YYYY-MM-DD')

interface AreaDef { key: string; label: string; province: string; home: string; soldFrom: string[] }
interface AirportDef { code: string; fareUsd: number; fareText: string }
interface Hotel { id: string; name: string; area: string; lat: number | null; lon: number | null; osm: string | null }
interface Pt { key: string; lat: number; lon: number }

const read = (p: string) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'))
const areasFile = read('docs/partners/dr-transfer-areas.json')
const hotelsFile = read('docs/partners/dr-hotels.json')
const AREAS: AreaDef[] = areasFile.areas
const FARES: Record<string, number> = Object.fromEntries((areasFile.airports as AirportDef[]).map((a) => [a.code, a.fareUsd]))
const HOTELS: Hotel[] = hotelsFile.hotels
const AIRPORT_PTS: Record<string, Pt> = Object.fromEntries(hotelsFile.airports.map((a: { code: string; lat: number; lon: number }) => [a.code, { key: `airport:${a.code}`, lat: a.lat, lon: a.lon }]))
const AREA_PTS: Record<string, Pt> = Object.fromEntries(hotelsFile.areaPoints.map((a: { key: string; lat: number; lon: number }) => [a.key, { key: `area:${a.key}`, lat: a.lat, lon: a.lon }]))

for (const a of AREAS) {
  if (!AREA_PTS[a.key]) throw new Error(`no point for area ${a.key}`)
  for (const p of a.soldFrom) if (!AIRPORT_PTS[p]) throw new Error(`no point for airport ${p}`)
  for (const p of a.soldFrom) if (!(FARES[p] > 0)) throw new Error(`no fare for airport ${p} (docs/partners/dr-transfer-areas.json airports[].fareUsd)`)
  if (a.soldFrom[0] !== a.home) throw new Error(`${a.key}: list its home airport first`)
}
const ids = new Set<string>()
for (const h of HOTELS) {
  if (!AREAS.some((a) => a.key === h.area)) throw new Error(`${h.id}: unknown area ${h.area}`)
  if (ids.has(h.id)) throw new Error(`two hotels share the id ${h.id}`)
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(h.id)) throw new Error(`${h.id}: not a plain kebab-case id`)
  ids.add(h.id)
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const OSRM = (await import(moduleUrl)).default as any
const osrm = new OSRM({ path: dataPath, algorithm: 'CH' })
const call = <T,>(method: string, options: object) =>
  new Promise<T>((resolve, reject) => osrm[method](options, (err: Error | null, res: T) => (err ? reject(err) : resolve(res))))

// A hotel point more than MAX_SNAP_M from any road is set aside (its area's point stands in); an airport or
// area point that far out is a mistake in the data and stops the build.
const hotelPts: Pt[] = []
const setAside: string[] = []
for (const h of HOTELS) {
  if (h.lat == null || h.lon == null) continue
  const r = await call<{ waypoints: { distance: number }[] }>('nearest', { coordinates: [[h.lon, h.lat]], number: 1 })
  if (r.waypoints[0].distance > MAX_SNAP_M) { setAside.push(`${h.id} (${Math.round(r.waypoints[0].distance)} m from a road)`); continue }
  hotelPts.push({ key: `hotel:${h.id}`, lat: h.lat, lon: h.lon })
}
// An airport's OpenStreetMap point is the aerodrome's centre, often on the runways: it is routed from the
// nearest road (its access road), within MAX_AIRPORT_SNAP_M, and the road it lands on is printed for a check.
const MAX_AIRPORT_SNAP_M = 2500
for (const p of [...Object.values(AIRPORT_PTS), ...Object.values(AREA_PTS)]) {
  const r = await call<{ waypoints: { distance: number; name: string }[] }>('nearest', { coordinates: [[p.lon, p.lat]], number: 1 })
  const limit = p.key.startsWith('airport:') ? MAX_AIRPORT_SNAP_M : MAX_SNAP_M
  if (p.key.startsWith('airport:')) console.log(`${p.key} snaps ${Math.round(r.waypoints[0].distance)} m to ${r.waypoints[0].name || '(unnamed road)'}`)
  if (r.waypoints[0].distance > limit) throw new Error(`${p.key} is ${Math.round(r.waypoints[0].distance)} m from any road`)
}

const airports = Object.values(AIRPORT_PTS)
const targets = [...Object.values(AREA_PTS), ...hotelPts]
const coords = [...airports, ...targets].map((p) => [p.lon, p.lat])
const A = airports.length
const there = await call<{ durations: (number | null)[][] }>('table', { coordinates: coords, sources: airports.map((_, i) => i), destinations: targets.map((_, j) => A + j), annotations: ['duration'] })
const back = await call<{ durations: (number | null)[][] }>('table', { coordinates: coords, sources: targets.map((_, j) => A + j), destinations: airports.map((_, i) => i), annotations: ['duration'] })
const minutesFrom = new Map<string, number>() // `${airport}|${target key}` -> minutes
airports.forEach((ap, i) => targets.forEach((t, j) => {
  const a = there.durations[i][j]
  const b = back.durations[j][i]
  if (a == null || b == null) return
  minutesFrom.set(`${ap.key.slice(8)}|${t.key}`, Math.round((a + b) / 120))
}))

const floorTo = (m: number, step: number) => Math.floor(m / step) * step
const ceilTo = (m: number, step: number) => Math.ceil(m / step) * step
const hrs = (m: number) => { const h = m / 60; const whole = Math.floor(h); return h - whole ? `${whole || ''}½` : `${whole}` }
function window(lo: number, hi: number, airport: string): { duration: string; driveMaxMin: number } {
  if (hi <= 95) {
    const a = Math.max(5, floorTo(lo, 5)), b = Math.max(a, ceilTo(hi, 5))
    return { duration: a === b ? `About ${b} min from ${airport}` : `${a}–${b} min from ${airport}`, driveMaxMin: b }
  }
  const a = Math.max(60, floorTo(lo, 30)), b = Math.max(a, ceilTo(hi, 30))
  return { duration: a === b ? `About ${hrs(b)} hrs from ${airport}` : `${hrs(a)}–${hrs(b)} hrs from ${airport}`, driveMaxMin: b }
}
const median = (xs: number[]) => { const s = [...xs].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }

const zones = []
const destinations = []
const points: Record<string, [number, number]> = {}
const pointOf = new Map(hotelPts.map((p) => [p.key.slice(6), p]))
for (const area of AREAS) {
  const inArea = HOTELS.filter((h) => h.area === area.key).sort((a, b) => a.name.localeCompare(b.name, 'en'))
  for (const airport of area.soldFrom) {
    const located = inArea.map((h) => minutesFrom.get(`${airport}|hotel:${h.id}`)).filter((m): m is number => m != null)
    const times = located.length ? located : [minutesFrom.get(`${airport}|area:${area.key}`)].filter((m): m is number => m != null)
    if (!times.length) throw new Error(`no road from ${airport} to ${area.key}`)
    const med = median(times)
    const { duration, driveMaxMin } = window(Math.min(...times), Math.max(...times), airport)
    // Lasanc's one fare per vehicle from this airport to any hotel in the Puerto Plata area.
    const baseRate = FARES[airport]
    const code = `${airport}:${area.key}`
    zones.push({ code, airport, area: area.key, label: area.label, province: area.province, home: airport === area.home, duration, driveMin: Math.round(med), driveMaxMin, baseRate, extraPerPerson: Math.max(7, Math.round(baseRate / 5)), measuredHotels: located.length })
    const prefix = airport.toLowerCase()
    for (const h of inArea) {
      const id = `${prefix}-${h.id}`
      destinations.push({ id, hotelId: h.id, name: h.name, parish: area.province, zone: code })
      const p = pointOf.get(h.id)
      if (p) points[id] = [Number(p.lat.toFixed(5)), Number(p.lon.toFixed(5))]
    }
    // The id ends in -other, as Jamaica's area rows do: the search keeps these rows last and offers them for "villa", "airbnb" and the like.
    destinations.push({ id: `${prefix}-${area.key}-other`, hotelId: null, name: `Other hotel or villa, ${area.label}`, parish: area.province, zone: code })
  }
}

// Sample or agreed, as lib/partner-status.json records the rides' rates (the owner accepted the current fares on Dec 12 2026).
const ridesAgreed = JSON.parse(readFileSync(new URL('../lib/partner-status.json', import.meta.url), 'utf8')).rates.rides.state === 'agreed'
const out = {
  about: ridesAgreed
    ? 'Built by scripts/build-ride-card.mts; do not edit by hand. Rates: Lasanc Transfers Tours\' public fares, accepted by the owner as the rates the site sells at (lib/partner-status.json), until Lasanc sends its net rates.'
    : 'Built by scripts/build-ride-card.mts; do not edit by hand. Rates are SAMPLES (Lasanc Transfers Tours\' public fares) until Lasanc sends its net rates (lib/partner-status.json).',
  sample: !ridesAgreed,
  zones,
  destinations,
}
writeFileSync(new URL('../lib/ride-card.json', import.meta.url), JSON.stringify(out, null, 1) + '\n')
writeFileSync(new URL('../lib/transfer-points.json', import.meta.url), JSON.stringify({ points }, null, 2).replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2]') + '\n')
writeFileSync(new URL('../lib/ride-card.meta.json', import.meta.url), JSON.stringify({
  about: 'Where lib/ride-card.json and lib/transfer-points.json came from. Areas: Lasanc Transfers Tours\' own zones (docs/partners/lasanc-site.json, read Dec 10 2026) in docs/partners/dr-transfer-areas.json. Hotels: the north-coast hotels in docs/partners/dr-hotels.json, first read from Dominican Airport Transfers\' place list on Dec 5 2026 and regrouped into Lasanc\'s zones, with Lasanc\'s own names for the hotels it lists. Points: OpenStreetMap via Nominatim. Drive times: OSRM car profile, no traffic, mean of both directions. Data © OpenStreetMap contributors, ODbL 1.0.',
  source: { extract: 'https://download.geofabrik.de/central-america/haiti-and-domrep/haiti-and-domrep-latest.osm.pbf', md5, downloaded, engine: `OSRM ${OSRM.version}`, profile: 'car.lua as shipped' },
  sampleRate: 'Lasanc\'s public fare per vehicle from the airport to any hotel in the Puerto Plata area (docs/partners/dr-transfer-areas.json airports[].fareUsd); 5 to 7 guests: a fifth of that a head, at least US$7, never under the party rate',
  setAside,
}, null, 1) + '\n')
// The points' provenance, row by row, in the shape MAPL Tours Jamaica's file had (lib/unlisted-place's
// tests read it; the site never loads it): which OpenStreetMap feature each priced row stands on, and why a
// hotel row has no point (then it is booked by name but is never a price reference for an unlisted place).
const pointSources: Record<string, { src: string; name: string }> = {}
const unplaced: Record<string, string> = {}
for (const area of AREAS) for (const airport of area.soldFrom) for (const h of HOTELS.filter((x) => x.area === area.key)) {
  const id = `${airport.toLowerCase()}-${h.id}`
  if (points[id]) pointSources[id] = { src: `osm:${h.osm}`, name: h.name }
  else unplaced[id] = h.lat == null ? 'No point: not found on OpenStreetMap under this or a former name (docs/partners/dr-hotels.json).' : `Set aside: more than ${MAX_SNAP_M} m from any road.`
}
writeFileSync(new URL('../lib/transfer-points.meta.json', import.meta.url), JSON.stringify({
  about: 'Where each ride-card hotel row stands, for pricing a place that is not on the rate card as the nearest hotel that is (lib/unlisted-place-server). Built by scripts/build-ride-card.mts from docs/partners/dr-hotels.json; the site loads lib/transfer-points.json only, never this file.',
  credit: '© OpenStreetMap contributors, ODbL 1.0 (openstreetmap.org/copyright).',
  sources: 'Hotel points: OpenStreetMap features found by name through Nominatim and read by hand (docs/partners/dr-hotels.json, Dec 5 2026). Each row of a hotel (one per airport it is sold from) stands on the same point.',
  points: pointSources,
  unplaced,
}, null, 1) + '\n')
console.log(`zones ${zones.length}, destinations ${destinations.length}, hotel points ${Object.keys(points).length}, set aside ${setAside.length}`)
for (const z of zones) console.log(`${z.code.padEnd(26)} ${z.duration.padEnd(26)} median ${String(z.driveMin).padStart(3)} min  US$${z.baseRate}  (${z.measuredHotels} hotels measured)`)
