import { describe, test, expect, vi } from 'vitest'
import { DESTINATIONS, getDestination, getTransferPrice } from '@/lib/airport-transfers'
import { AIRPORTS, AIRPORT_CODES } from '@/lib/airports'
import pointsFile from '@/lib/transfer-points.json'
import meta from '@/lib/transfer-points.meta.json'
import cardMeta from '@/lib/ride-card.meta.json'
import hotelsFile from '@/docs/partners/dr-hotels.json'
import {
  PLACE_MAX_DISTANCE_M, PLACE_STALE_MESSAGE, cleanPlaceText, distanceText, isPlaceOnRide, placeLine, pricedAsLine, withoutCountry,
  type PlaceOnRide,
} from '@/lib/unlisted-place'
import {
  COUNTRY_BOX, NOT_A_PRICE_REFERENCE, PLACE_CLAIM_TTL_S, PRICE_REFERENCES, inCountryBox, metresBetween, nearestReference,
  placeSecret, placeVerdict, quotePlace, readPlaceClaim, signPlaceClaim, verifyPlaceForRide, type PlaceClaim,
} from '@/lib/unlisted-place-server'

/**
 * A ride to a place that is not on the rate card, priced as the nearest hotel
 * that is (MAPL Tours Jamaica's owner, Nov 28 2026: "Nearest hotel via
 * Google"). Here a hotel has a row per airport it is sold from, all standing on
 * one point, so the nearest hotel is searched among the rows of the airport the
 * guest chose, and the checkout checks it again from the priced row's own
 * airport. The pure rules, the hotel points they stand on, and the signature
 * the checkout trusts.
 */

const POINTS = pointsFile.points as Record<string, number[]>
const SECRET = 'test-place-secret-0123456789'
const NOW = Date.UTC(2026, 10, 28, 15, 0, 0)
const HOUSE = (text: string) => {
  expect(text).not.toMatch(/[–—]/)
  expect(text).not.toMatch(/MAPL Tours(?! Dominican Republic)/)
  expect(text).not.toMatch(/collect you/i)
}
const pt = (id: string) => ({ lat: POINTS[id][0], lng: POINTS[id][1] })
const round5 = (n: number) => Math.round(n * 1e5) / 1e5
/**
 * A point `metres` due south of another (a degree of latitude is 111,195 m on
 * the mean sphere): inland, as every hotel on the north coast has the sea to
 * its north.
 */
const south = (p: { lat: number; lng: number }, metres: number) => ({ lat: p.lat - metres / 111_194.93, lng: p.lng })
const claimAt = (lat: number, lng: number, over: Partial<PlaceClaim> = {}): PlaceClaim => ({
  v: 1, p: 'ChIJtestPlaceId0001', la: round5(lat), lo: round5(lng),
  n: 'Villa Serenity', a: 'Calle Pedro Clisante, Sosúa', x: Math.floor(NOW / 1000) + 3600, ...over,
})
/** Constanza, in the mountains: far from every hotel any airport sells. */
const CONSTANZA = { lat: 18.9096, lng: -70.7447 }
/**
 * Barceló Bávaro Palace, near Punta Cana airport: its OpenStreetMap point on
 * the card until Dec 10 2026, when Bávaro left it. No hotel we sell is near.
 */
const BAVARO = { lat: 18.66369, lng: -68.39605 }

describe('the hotel points (lib/transfer-points.json)', () => {
  const rateCard = DESTINATIONS.filter((d) => !d.id.endsWith('-other')).map((d) => d.id)
  const unplaced = meta.unplaced as Record<string, string>

  test('every hotel row on the rate card has a checked point or a written reason, never both, and no area row has one', () => {
    for (const id of rateCard) {
      const placed = id in POINTS
      const reason = unplaced[id]
      expect(placed !== Boolean(reason), id).toBe(true)
      if (reason) expect(reason.length, id).toBeGreaterThan(10)
    }
    for (const id of Object.keys(POINTS)) {
      expect(getDestination(id), id).toBeDefined()
      expect(id.endsWith('-other'), id).toBe(false)
    }
    for (const id of Object.keys(unplaced)) expect(rateCard, id).toContain(id)
  })

  test('every point is a pair of numbers in the country, and says where it came from', () => {
    const sources = meta.points as Record<string, { src: string; name: string }>
    expect(Object.keys(sources).sort()).toEqual(Object.keys(POINTS).sort())
    for (const [id, p] of Object.entries(POINTS)) {
      expect(p, id).toHaveLength(2)
      expect(inCountryBox(p[0], p[1]), id).toBe(true)
      expect(sources[id]?.src, id).toMatch(/^osm:(node|way|relation)\/\d+$/)
      expect(sources[id]?.name, id).toBe(getDestination(id)!.name)
    }
    expect(meta.credit).toMatch(/OpenStreetMap contributors, ODbL/)
  })

  test('a resort stands on one point from every airport it is sold from: the one docs/partners/dr-hotels.json found for it', () => {
    const hotels = new Map(hotelsFile.hotels.map((h) => [h.id, h]))
    // A point more than 600 m from any road is set aside by the build (none on Dec 10 2026).
    const setAside = new Set((cardMeta.setAside as string[]).map((s) => s.split(' ')[0]))
    for (const d of DESTINATIONS) {
      if (!d.hotelId) continue
      const h = hotels.get(d.hotelId)
      expect(h, d.id).toBeDefined()
      if (h!.lat == null || h!.lon == null || setAside.has(d.hotelId)) {
        expect(d.id in POINTS, d.id).toBe(false)
        continue
      }
      expect(POINTS[d.id], d.id).toEqual([Number(h!.lat.toFixed(5)), Number(h!.lon.toFixed(5))])
      expect((meta.points as Record<string, { src: string }>)[d.id].src, d.id).toBe(`osm:${h!.osm}`)
    }
  })

  test('each point stands in its own area: no hotel was matched to a namesake in another town', () => {
    // Straight-line km from the area's own point (docs/partners/dr-hotels.json
    // areaPoints). Generous, as the farthest hotel from its area's point is
    // under 2 km from it (Be Live Collection Marien, at Costa Dorada), and
    // still tells every area from its nearest neighbour: the closest two,
    // Puerto Plata city and Cofresí, are 4.6 km apart.
    const AREA = new Map(hotelsFile.areaPoints.map((a) => [a.key, { lat: a.lat, lng: a.lon }]))
    const keys = Array.from(AREA.keys())
    for (const a of keys) for (const b of keys) {
      if (a < b) expect(metresBetween(AREA.get(a)!, AREA.get(b)!) / 1000, `${a} to ${b}`).toBeGreaterThan(4)
    }
    for (const id of Object.keys(POINTS)) {
      const d = getDestination(id)!
      const km = metresBetween(AREA.get(d.area)!, pt(id)) / 1000
      expect(km <= 4, `${id} at ${km.toFixed(1)} km from ${d.area}`).toBe(true)
    }
  })
})

describe('which hotels a place may be priced as', () => {
  test('only hotels with a point, never an area row, and none taken out on the Dominican card', () => {
    const ids = PRICE_REFERENCES.map((r) => r.id)
    // 16 hotels with a point (Dec 12 2026: the three Riu rows left, their points with Senator and Playabachata), each from all four airports.
    expect(ids.length).toBe(64)
    expect(ids.some((id) => id.endsWith('-other'))).toBe(false)
    // MAPL Tours Jamaica's owner took one hotel out (its south coast goes to a hand-priced quote); nothing here.
    expect(NOT_A_PRICE_REFERENCE).toEqual({})
    expect([...ids].sort()).toEqual(Object.keys(POINTS).sort())
    for (const r of PRICE_REFERENCES) {
      expect(getTransferPrice(r.id, 'one_way'), r.id).not.toBeNull()
      expect(r.airport, r.id).toBe(getDestination(r.id)!.airport)
    }
  })

  test('a place at a hotel is priced as that hotel, at no distance, from the airport the guest chose', () => {
    expect(nearestReference(pt('pop-senator-puerto-plata-spa-resort').lat, pt('pop-senator-puerto-plata-spa-resort').lng, 'POP')).toEqual({ id: 'pop-senator-puerto-plata-spa-resort', distanceM: 0 })
    expect(placeVerdict(pt('sti-casa-marina-beach-and-reef').lat, pt('sti-casa-marina-beach-and-reef').lng, 'STI')).toEqual({ kind: 'priced', hotelId: 'sti-casa-marina-beach-and-reef', distanceM: 0 })
  })

  test('the nearest hotel is searched among the rows of the airport the guest chose', () => {
    const p = pt('pop-casa-marina-beach-and-reef')
    expect(placeVerdict(p.lat, p.lng, 'POP')).toEqual({ kind: 'priced', hotelId: 'pop-casa-marina-beach-and-reef', distanceM: 0 })
    expect(placeVerdict(p.lat, p.lng, 'STI')).toEqual({ kind: 'priced', hotelId: 'sti-casa-marina-beach-and-reef', distanceM: 0 })
    expect(placeVerdict(p.lat, p.lng, 'SDQ')).toEqual({ kind: 'priced', hotelId: 'sdq-casa-marina-beach-and-reef', distanceM: 0 })
    expect(placeVerdict(p.lat, p.lng, 'PUJ')).toEqual({ kind: 'priced', hotelId: 'puj-casa-marina-beach-and-reef', distanceM: 0 })
    // Bávaro left the card on Dec 10 2026: a spot at Barceló Bávaro Palace is priced by hand, even from Punta Cana airport.
    expect(placeVerdict(BAVARO.lat, BAVARO.lng, 'PUJ').kind).toBe('too_far')
    // Puerto Plata's Parque Central: the city's hotel on the card, Aparta Hotel Lomar (1.7 km), from every airport.
    const parque = hotelsFile.areaPoints.find((a) => a.key === 'puerto-plata')!
    for (const airport of AIRPORT_CODES) {
      expect(placeVerdict(parque.lat, parque.lon, airport), airport).toMatchObject({ kind: 'priced', hotelId: `${airport.toLowerCase()}-aparta-hotel-lomar` })
    }
    // The Colonial Zone, Santo Domingo: by hand from every airport, Santo Domingo's own included.
    for (const airport of AIRPORT_CODES) expect(placeVerdict(18.4734, -69.8845, airport).kind, airport).toBe('too_far')
  })

  test('two hotels mapped at one spot go to the same answer every time: the dearer fare, then the id', async () => {
    // No two hotels on the north-coast card share a point (Dec 10 2026), so one is moved onto another's here: Riu
    // Mambo onto Playabachata Resort's, at the same fare from Puerto Plata airport.
    const fromPop = PRICE_REFERENCES.filter((r) => r.airport === 'POP')
    expect(new Set(fromPop.map((r) => `${r.lat},${r.lng}`)).size).toBe(fromPop.length)
    vi.resetModules()
    vi.doMock('@/lib/transfer-points.json', async (importOriginal) => {
      const real = (await importOriginal()) as { default: typeof pointsFile }
      return { default: { ...real.default, points: { ...real.default.points, 'pop-senator-puerto-plata-spa-resort': real.default.points['pop-playabachata-resort'] } } }
    })
    try {
      const m = await import('@/lib/unlisted-place-server')
      const p = pt('pop-playabachata-resort')
      const a = m.nearestReference(p.lat, p.lng, 'POP')!
      const b = m.nearestReference(p.lat, p.lng, 'POP')!
      expect(a).toEqual(b)
      expect(a).toEqual({ id: 'pop-playabachata-resort', distanceM: 0 }) // same fare; 'pop-p' sorts before 'pop-s'
    } finally {
      vi.doUnmock('@/lib/transfer-points.json')
      vi.resetModules()
    }
    // Without an airport, a resort's rows from several airports stand on one
    // point and the tie goes to the dearer fare, the farthest airport's: why
    // /api/places/quote refuses a request that does not name the airport.
    const q = pt('pop-casa-marina-beach-and-reef')
    expect(nearestReference(q.lat, q.lng)).toEqual({ id: 'puj-casa-marina-beach-and-reef', distanceM: 0 })
    for (const a of ['pop', 'sti', 'sdq']) {
      expect(getTransferPrice('puj-casa-marina-beach-and-reef', 'one_way')!, a).toBeGreaterThan(getTransferPrice(`${a}-casa-marina-beach-and-reef`, 'one_way')!)
    }
  })

  test('the 3 km line: priced at 2.9 km from the only hotel near, by hand at 3.1 km', () => {
    // The most isolated hotel Santo Domingo airport sells (Lifestyle Holidays at Cofresí, 4.25 km from the Riu
    // resorts at Maimón), and points due south of it, so nothing else it sells is near either point.
    const refs = PRICE_REFERENCES.filter((r) => r.airport === 'SDQ')
    let best = { id: '', gap: 0 }
    for (const r of refs) {
      const gap = Math.min(...refs.filter((o) => o.id !== r.id).map((o) => metresBetween(r, o)))
      if (gap > best.gap) best = { id: r.id, gap }
    }
    expect(best.id).toBe('sdq-lifestyle-holidays-vacation-resort')
    expect(best.gap).toBeGreaterThan(4000)
    const near = south(pt(best.id), 2900)
    const far = south(pt(best.id), 3100)
    for (const o of refs) {
      if (o.id === best.id) continue
      expect(metresBetween(o, near), o.id).toBeGreaterThan(3100)
      expect(metresBetween(o, far), o.id).toBeGreaterThan(3100)
    }
    expect(placeVerdict(near.lat, near.lng, 'SDQ')).toMatchObject({ kind: 'priced', hotelId: best.id })
    expect(placeVerdict(far.lat, far.lng, 'SDQ')).toMatchObject({ kind: 'too_far', nearestId: best.id })
    expect(PLACE_MAX_DISTANCE_M).toBe(3000)
  })

  test('a place far from every hotel the chosen airport sells is priced by hand: Constanza from any airport, Higüey from Punta Cana', () => {
    for (const airport of AIRPORT_CODES) expect(placeVerdict(CONSTANZA.lat, CONSTANZA.lng, airport).kind, airport).toBe('too_far')
    expect(placeVerdict(CONSTANZA.lat, CONSTANZA.lng).kind).toBe('too_far')
    expect(placeVerdict(18.6152, -68.7076, 'PUJ').kind).toBe('too_far') // Higüey
  })
})

describe('the signature', () => {
  test('a signed claim reads back exactly, and only with our key, unexpired and in the country', () => {
    const c = claimAt(18.7, -68.45)
    const token = signPlaceClaim(c, SECRET)
    expect(readPlaceClaim(token, SECRET, NOW)).toEqual(c)
    expect(readPlaceClaim(token, 'another-secret-0123456789', NOW)).toBeNull()
    expect(readPlaceClaim(token, SECRET, (c.x + 1) * 1000)).toBeNull()
    expect(readPlaceClaim(signPlaceClaim({ ...c, x: Math.floor(NOW / 1000) + PLACE_CLAIM_TTL_S + 3600 }, SECRET), SECRET, NOW)).toBeNull()
    expect(readPlaceClaim(signPlaceClaim({ ...c, la: 25.0 }, SECRET), SECRET, NOW)).toBeNull()
    expect(readPlaceClaim(signPlaceClaim({ ...c, la: 18.4655, lo: -66.1057 }, SECRET), SECRET, NOW)).toBeNull() // San Juan, Puerto Rico
    expect(readPlaceClaim(signPlaceClaim({ ...c, p: 'bad id!' }, SECRET), SECRET, NOW)).toBeNull()
    expect(readPlaceClaim(signPlaceClaim({ ...c, n: '', a: ' ' }, SECRET), SECRET, NOW)).toBeNull()
  })

  test('any change to the payload or the mac, or a malformed token, is refused', () => {
    const token = signPlaceClaim(claimAt(18.7, -68.45), SECRET)
    const [payload, mac] = token.split('.')
    const moved = Buffer.from(JSON.stringify({ ...claimAt(18.7, -68.45), la: 18.71 })).toString('base64url')
    expect(readPlaceClaim(`${moved}.${mac}`, SECRET, NOW)).toBeNull()
    expect(readPlaceClaim(`${payload}.${mac.slice(0, -2)}AA`, SECRET, NOW)).toBeNull()
    for (const bad of [undefined, null, 42, '', 'abc', `${payload}.${mac}.x`, `${payload}`, 'a'.repeat(1201), `${payload}!.${mac}`]) {
      expect(readPlaceClaim(bad, SECRET, NOW)).toBeNull()
    }
  })

  test('the key is the cart reminders key (or the mention or trip-tips key), at least 16 characters', () => {
    expect(placeSecret({ CART_REMINDER_SECRET: 'a'.repeat(16) } as unknown as NodeJS.ProcessEnv)).toBe('a'.repeat(16))
    expect(placeSecret({ MENTIONS_SECRET: 'b'.repeat(20) } as unknown as NodeJS.ProcessEnv)).toBe('b'.repeat(20))
    expect(placeSecret({ TRIP_TIPS_SECRET: 'c'.repeat(32) } as unknown as NodeJS.ProcessEnv)).toBe('c'.repeat(32))
    expect(placeSecret({ CART_REMINDER_SECRET: 'short' } as unknown as NodeJS.ProcessEnv)).toBeNull()
    expect(placeSecret({} as unknown as NodeJS.ProcessEnv)).toBeNull()
  })
})

describe('the quote (what /api/places/quote answers)', () => {
  const villa = (lat: number, lng: number) => ({ id: 'ChIJvillaPlaceId001', name: 'Villa Serenity', address: 'Calle Pedro Clisante, Sosúa, Dominican Republic', lat, lng })
  const env = { CART_REMINDER_SECRET: SECRET } as unknown as NodeJS.ProcessEnv

  test('within 3 km: the hotel, the distance, and a token the checkout accepts for that hotel only', () => {
    const at = south(pt('pop-casa-marina-beach-and-reef'), 330)
    const q = quotePlace(villa(at.lat, at.lng), SECRET, NOW, 'POP')!
    expect(q.kind).toBe('priced')
    if (q.kind !== 'priced') return
    expect(q.place).toEqual({ id: 'ChIJvillaPlaceId001', name: 'Villa Serenity', address: 'Calle Pedro Clisante, Sosúa', label: 'Villa Serenity, Calle Pedro Clisante, Sosúa' })
    const again = placeVerdict(round5(at.lat), round5(at.lng), 'POP')
    expect(again).toEqual({ kind: 'priced', hotelId: q.hotel.id, distanceM: q.distanceM })
    expect(q.hotel.id.startsWith('pop-')).toBe(true)
    expect(q.hotel.name).toBe(getDestination(q.hotel.id)!.name)
    expect(verifyPlaceForRide({ token: q.token }, q.hotel.id, NOW, env)).toEqual({
      ok: true,
      place: { id: 'ChIJvillaPlaceId001', name: 'Villa Serenity', address: 'Calle Pedro Clisante, Sosúa', label: 'Villa Serenity, Calle Pedro Clisante, Sosúa', hotelId: q.hotel.id, distanceM: q.distanceM },
    })
    expect(readPlaceClaim(q.token, SECRET, NOW)!.x).toBe(Math.floor(NOW / 1000) + PLACE_CLAIM_TTL_S)
  })

  test('from another airport, the same villa is priced as that airport\'s row of the same resort, or by hand where it is not sold', () => {
    const at = south(pt('pop-casa-marina-beach-and-reef'), 330)
    const fromPop = quotePlace(villa(at.lat, at.lng), SECRET, NOW, 'POP')!
    if (fromPop.kind !== 'priced') throw new Error('must be priced from POP')
    for (const airport of ['STI', 'SDQ', 'PUJ'] as const) {
      const from = quotePlace(villa(at.lat, at.lng), SECRET, NOW, airport)!
      if (from.kind !== 'priced') throw new Error(`must be priced from ${airport}`)
      expect(from.hotel.id).toBe(fromPop.hotel.id.replace(/^pop-/, `${airport.toLowerCase()}-`))
      expect(from.distanceM).toBe(fromPop.distanceM)
    }
    // A villa by Barceló Bávaro Palace: no hotel we sell is near it since Bávaro left the card (Dec 10 2026), even
    // from Punta Cana airport.
    const bavaro = south(BAVARO, 330)
    expect(quotePlace({ ...villa(bavaro.lat, bavaro.lng), address: 'Avenida Alemania, Bávaro, Dominican Republic' }, SECRET, NOW, 'PUJ')!.kind).toBe('too_far')
  })

  // Halfway between two hotels, a metre of rounding decides which is nearer; on the 3 km line, whether one is near
  // enough. Until Dec 20 2026 the exact point and the rounded point that is signed were both judged, and where they
  // disagreed the guest was told the place could not be checked.
  test('a place as far from one hotel as from another is priced, from every airport, and checkout agrees', () => {
    for (const airport of AIRPORT_CODES) {
      const refs = PRICE_REFERENCES.filter((r) => r.airport === airport)
      const failed: string[] = []
      let pairs = 0
      refs.forEach((a, i) => refs.slice(i + 1).forEach((b) => {
        if (metresBetween(a, b) > 2 * PLACE_MAX_DISTANCE_M - 100) return
        pairs++
        for (let dLat = -15; dLat <= 15; dLat++) {
          for (let dLng = -4; dLng <= 4; dLng++) {
            const q = quotePlace(villa((a.lat + b.lat) / 2 + dLat * 1.3e-6, (a.lng + b.lng) / 2 + dLng * 1.3e-6), SECRET, NOW, airport)
            if (q?.kind !== 'priced' || !verifyPlaceForRide({ token: q.token }, q.hotel.id, NOW, env).ok) failed.push(`${a.id} / ${b.id}`)
          }
        }
      }))
      expect(pairs, airport).toBeGreaterThan(10)
      expect(Array.from(new Set(failed)), airport).toEqual([])
    }
  })

  test('on the 3 km line of any hotel a place is priced or priced by hand, never left without an answer', () => {
    const kinds = new Set<string | undefined>()
    for (const r of PRICE_REFERENCES.filter((x) => x.airport === 'POP')) {
      for (let bearing = 0; bearing < 360; bearing += 15) {
        const t = (bearing * Math.PI) / 180
        for (let m = 2998; m <= 3002; m += 0.2) {
          const lat = r.lat + (m * Math.cos(t)) / 111_194.93
          const lng = r.lng + (m * Math.sin(t)) / (111_194.93 * Math.cos((r.lat * Math.PI) / 180))
          const q = quotePlace(villa(lat, lng), SECRET, NOW, 'POP')
          if (q?.kind === 'priced') expect(verifyPlaceForRide({ token: q.token }, q.hotel.id, NOW, env).ok).toBe(true)
          kinds.add(q?.kind)
        }
      }
    }
    expect(kinds).toEqual(new Set(['priced', 'too_far']))
  })

  test('further than 3 km: no token, and the nearest hotel named for the sentence', () => {
    const q = quotePlace(villa(CONSTANZA.lat, CONSTANZA.lng), SECRET, NOW, 'STI')!
    expect(q.kind).toBe('too_far')
    expect(q).not.toHaveProperty('token')
    if (q.kind === 'too_far') expect(q.nearest!.distanceM).toBeGreaterThan(3000)
  })

  test('outside the country, or with nothing to call it: no quote', () => {
    expect(quotePlace(villa(18.4655, -66.1057), SECRET, NOW, 'PUJ')).toBeNull() // San Juan, Puerto Rico
    expect(quotePlace(villa(18.5944, -72.3074), SECRET, NOW, 'SDQ')).toBeNull() // Port-au-Prince, Haiti
    expect(quotePlace({ ...villa(18.7, -68.45), name: ' ', address: '' }, SECRET, NOW, 'PUJ')).toBeNull()
    expect(quotePlace({ ...villa(18.7, -68.45), id: 'x' }, SECRET, NOW, 'PUJ')).toBeNull()
  })
})

describe("the checkout's check", () => {
  const env = { CART_REMINDER_SECRET: SECRET } as unknown as NodeJS.ProcessEnv
  const near = south(pt('pop-casa-marina-beach-and-reef'), 330)
  const token = signPlaceClaim(claimAt(near.lat, near.lng), SECRET)
  const hotelId = placeVerdict(round5(near.lat), round5(near.lng), 'POP')
  if (hotelId.kind !== 'priced') throw new Error('fixture must be priced')

  test('the right token for the hotel it is priced as passes', () => {
    expect(verifyPlaceForRide({ token }, hotelId.hotelId, NOW, env).ok).toBe(true)
  })

  test('on the same resort\'s ride from another airport, the place is checked against that airport\'s hotels', () => {
    const sdq = hotelId.hotelId.replace(/^pop-/, 'sdq-')
    expect(getDestination(sdq)?.airport).toBe('SDQ')
    expect(verifyPlaceForRide({ token }, sdq, NOW, env)).toMatchObject({ ok: true, place: { hotelId: sdq, distanceM: hotelId.distanceM } })
  })

  test('any other hotel, an area row, extra keys, no key, or an expired token: refused with the one sentence', () => {
    const refused = [
      verifyPlaceForRide({ token }, 'pop-ahnvee-resort-and-sports' === hotelId.hotelId ? 'pop-senator-puerto-plata-spa-resort' : 'pop-ahnvee-resort-and-sports', NOW, env),
      verifyPlaceForRide({ token }, 'pop-sosua-other', NOW, env),
      verifyPlaceForRide({ token, hotelId: hotelId.hotelId }, hotelId.hotelId, NOW, env),
      verifyPlaceForRide({}, hotelId.hotelId, NOW, env),
      verifyPlaceForRide(token, hotelId.hotelId, NOW, env),
      verifyPlaceForRide([token], hotelId.hotelId, NOW, env),
      verifyPlaceForRide(null, hotelId.hotelId, NOW, env),
      verifyPlaceForRide({ token }, hotelId.hotelId, NOW, {} as unknown as NodeJS.ProcessEnv),
      verifyPlaceForRide({ token }, hotelId.hotelId, NOW + 2 * 3600_000, env),
      verifyPlaceForRide({ token }, 'no-such-hotel', NOW, env),
    ]
    for (const r of refused) expect(r).toEqual({ ok: false, message: PLACE_STALE_MESSAGE })
  })

  test('a signed place that is not within 3 km of any hotel (Constanza) never passes, whatever it names', () => {
    const k = signPlaceClaim(claimAt(CONSTANZA.lat, CONSTANZA.lng), SECRET)
    // Rows of every airport, an area row, and a row that left the card on Dec 10 2026.
    for (const d of ['pop-casa-marina-beach-and-reef', 'sti-lifestyle-holidays-vacation-resort', 'sdq-cabarete-other', 'puj-senator-puerto-plata-spa-resort', 'puj-barcelo-bavaro-palace']) {
      expect(verifyPlaceForRide({ token: k }, d, NOW, env).ok, d).toBe(false)
    }
  })
})

describe('the words', () => {
  test('a place is named once, without ", Dominican Republic"', () => {
    expect(placeLine('Villa Serenity', 'Calle Pedro Clisante, Sosúa, Dominican Republic')).toBe('Villa Serenity, Calle Pedro Clisante, Sosúa')
    expect(placeLine('12 Calle Principal', '12 Calle Principal, Cabarete, Dominican Republic')).toBe('12 Calle Principal, Cabarete')
    expect(placeLine('', 'Avenida Luis Ginebra, Puerto Plata 57000, República Dominicana')).toBe('Avenida Luis Ginebra, Puerto Plata 57000')
    expect(placeLine('Villa X', '')).toBe('Villa X')
    expect(withoutCountry('Puerto Plata, Dominican Republic')).toBe('Puerto Plata')
    expect(withoutCountry('Puerto Plata, DOMINICAN REPUBLIC')).toBe('Puerto Plata')
    expect(withoutCountry('Cabarete, Republica Dominicana')).toBe('Cabarete')
  })

  test('control characters and line breaks never reach a booking; length is capped', () => {
    expect(cleanPlaceText('Villa\u0000  Serenity\n\t', 100)).toBe('Villa Serenity')
    expect(cleanPlaceText('a'.repeat(150), 100)).toHaveLength(100)
    expect(cleanPlaceText(42, 100)).toBe('')
  })

  test('distances read as a guest says them', () => {
    expect(distanceText(0)).toBe('10 m')
    expect(distanceText(347)).toBe('350 m')
    expect(distanceText(1000)).toBe('1 km')
    expect(distanceText(1234)).toBe('1.2 km')
    expect(distanceText(2960)).toBe('3 km')
  })

  test('the sentences keep the house rules', () => {
    const line = pricedAsLine({ hotelName: 'Casa Marina Beach & Reef', distanceM: 1234 })
    expect(line).toBe('Priced as Casa Marina Beach & Reef, the nearest hotel on our list (1.2 km away).')
    HOUSE(line)
    HOUSE(PLACE_STALE_MESSAGE)
  })
})

describe('a place on a cart line (shape only; the server checks the signature)', () => {
  const ok: PlaceOnRide = {
    id: 'ChIJvillaPlaceId001', name: 'Villa Serenity', address: 'Calle Pedro Clisante, Sosúa', label: 'Villa Serenity, Calle Pedro Clisante, Sosúa',
    hotelId: 'pop-casa-marina-beach-and-reef', hotelName: 'Casa Marina Beach & Reef', distanceM: 330, token: 'abc.def',
  }
  test('a well-formed place for this line passes; anything off is not a place', () => {
    expect(isPlaceOnRide(ok, 'pop-casa-marina-beach-and-reef')).toBe(true)
    expect(isPlaceOnRide(ok, 'pop-ahnvee-resort-and-sports')).toBe(false)
    // The same resort from another airport is another line.
    expect(isPlaceOnRide(ok, 'sdq-casa-marina-beach-and-reef')).toBe(false)
    for (const bad of [
      { ...ok, id: 'x' }, { ...ok, label: '' }, { ...ok, distanceM: 3001 }, { ...ok, distanceM: -1 }, { ...ok, distanceM: NaN },
      { ...ok, token: '' }, { ...ok, token: 'a'.repeat(1201) }, { ...ok, name: 'a'.repeat(101) }, null, [], 'place',
    ]) expect(isPlaceOnRide(bad, 'pop-casa-marina-beach-and-reef')).toBe(false)
  })
  test('every row id on the card is one a cart line can carry', () => {
    for (const d of DESTINATIONS) {
      if (d.id.endsWith('-other')) continue
      expect(isPlaceOnRide({ ...ok, hotelId: d.id, hotelName: d.name }, d.id), d.id).toBe(true)
    }
  })
  test('the box around the Dominican Republic is the country', () => {
    for (const code of AIRPORT_CODES) expect(inCountryBox(AIRPORTS[code].lat, AIRPORTS[code].lng), code).toBe(true)
    expect(inCountryBox(18.6125, -68.3236)).toBe(true) // Cabo Engaño, the eastern tip
    expect(inCountryBox(19.85, -71.65)).toBe(true) // Monte Cristi, the north-west
    expect(inCountryBox(17.6, -71.5)).toBe(true) // Isla Beata, the south
    expect(COUNTRY_BOX.minLat).toBeLessThan(17.5) // Alto Velo, south of Beata
    expect(inCountryBox(18.4655, -66.1057)).toBe(false) // San Juan, Puerto Rico
    expect(inCountryBox(18.5944, -72.3074)).toBe(false) // Port-au-Prince, Haiti
    expect(inCountryBox(25.03, -77.4)).toBe(false) // Nassau
    expect(inCountryBox(NaN, -70)).toBe(false)
  })
})
