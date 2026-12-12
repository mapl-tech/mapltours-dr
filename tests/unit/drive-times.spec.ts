import { describe, test, expect, vi } from 'vitest'
import table from '../../lib/drive-times.json'
import meta from '../../lib/drive-times.meta.json'
import { LOCATIONS } from '../../lib/transportation'
import { TOUR_SITES, STOP_VENUES, placeKey, siteKey, venueKey } from '../../lib/drive-points'
import { minutesBetween, placePoint, stopPoint, tourPlaceName, tourPoint } from '../../lib/drive-times'
import { experiences, zonesSold } from '../../lib/experiences'
import { EATS } from '../../lib/eats'
import type { TourZone } from '../../lib/tour-zones'

/**
 * lib/drive-times.json is built from the points in lib/transportation and
 * lib/drive-points by scripts/build-drive-times.mts (OSRM over OpenStreetMap,
 * the Dominican Republic's roads). It ships with the site, so nothing here may
 * go stale quietly: a point moved or added without building the table again
 * fails here, before the planner times a day from a place the table never saw.
 */

const registry: [string, number, number][] = [
  ...Object.entries(LOCATIONS).map(([name, p]) => [placeKey(name), p.lat, p.lng] as [string, number, number]),
  ...Object.entries(TOUR_SITES).map(([id, p]) => [siteKey(Number(id)), p.lat, p.lng] as [string, number, number]),
  ...Object.entries(STOP_VENUES).map(([name, p]) => [venueKey(name), p.lat, p.lng] as [string, number, number]),
]

describe('the drive-time table', () => {
  test('holds every point, where the registry puts it, and nothing else', () => {
    expect(table.keys).toEqual(registry.map(([key]) => key))
    expect(meta.keys).toEqual(table.keys)
    expect(meta.points).toEqual(registry.map(([, lat, lng]) => [lat, lng]))
  })

  test('ships only what the site reads', () => {
    expect(Object.keys(table).sort()).toEqual(['keys', 'minutes'])
  })

  test('has one whole, plausible time for every pair', () => {
    const n = table.keys.length
    expect(table.minutes).toHaveLength((n * (n - 1)) / 2)
    for (const m of table.minutes) {
      expect(Number.isInteger(m)).toBe(true)
      expect(m).toBeGreaterThanOrEqual(0)
      // Every point is in Puerto Plata today, so every time is 0. No two places on the island are eight hours
      // apart by road: the farthest pair the table has held, Bávaro to Puerto Plata, routed at 341 minutes.
      expect(m).toBeLessThan(8 * 60)
    }
  })

  test('says where it comes from and credits OpenStreetMap', () => {
    expect(meta.about).toContain('© OpenStreetMap contributors')
    expect(meta.about).toContain('Open Database License')
    expect(meta.source.md5).toMatch(/^[0-9a-f]{32}$/)
    expect(meta.source.downloaded).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    // Routed over Hispaniola's roads (Geofabrik's Haiti and Dominican Republic extract), not Jamaica's.
    expect(meta.source.extract).toBe('https://download.geofabrik.de/central-america/haiti-and-domrep/haiti-and-domrep-latest.osm.pbf')
  })

  test('reads the same either way, and nothing between a point and itself', () => {
    for (const a of table.keys.slice(0, 12)) {
      expect(minutesBetween(a, a)).toBe(0)
      for (const b of table.keys) expect(minutesBetween(a, b)).toBe(minutesBetween(b, a))
    }
  })

  test('keeps the road roughly honest: no leg beats driving a straight line at 130 km/h', () => {
    // A guard against a point snapped to the wrong road: the table may be
    // slow, but it can never be faster than the crow at highway speed.
    const R = 6371
    const crowKm = (a: [number, number], b: [number, number]) => {
      const dLat = ((b[0] - a[0]) * Math.PI) / 180
      const dLng = ((b[1] - a[1]) * Math.PI) / 180
      const x = Math.sin(dLat / 2) ** 2 + Math.cos((a[0] * Math.PI) / 180) * Math.cos((b[0] * Math.PI) / 180) * Math.sin(dLng / 2) ** 2
      return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x))
    }
    const pts = meta.points as [number, number][]
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const minutes = minutesBetween(table.keys[i], table.keys[j])!
        expect(minutes + 2, `${table.keys[i]} to ${table.keys[j]}`).toBeGreaterThanOrEqual((crowKm(pts[i], pts[j]) / 130) * 60)
      }
    }
  })
})

describe('every tour and every food stop is on the map', () => {
  test('each tour resolves to a point in the table', () => {
    for (const e of experiences) {
      const point = tourPoint(e)
      expect(point, e.title).not.toBeNull()
      expect(table.keys, e.title).toContain(point)
    }
  })

  test('a named site belongs to the tour it is filed under', () => {
    for (const [id, site] of Object.entries(TOUR_SITES)) {
      const e = experiences.find((x) => x.id === Number(id))
      expect(e, `site ${id}`).toBeTruthy()
      expect(site.destination, e!.title).toBe(e!.destination)
      expect(tourPoint(e!)).toBe(siteKey(Number(id)))
      expect(tourPlaceName(e!)).toBe(site.name)
    }
  })

  test('each food stop is timed from its own door', () => {
    for (const eat of EATS) {
      const venue = STOP_VENUES[eat.name]
      expect(venue, eat.name).toBeTruthy()
      expect(venue.town, eat.name).toBe(eat.town)
      expect(stopPoint(eat)).toBe(venueKey(eat.name))
    }
    expect(Object.keys(STOP_VENUES).sort()).toEqual(EATS.map((e) => e.name).sort())
  })

  test('the Dominican site has no food stops yet, and so no doors', () => {
    expect(EATS).toEqual([])
    expect(STOP_VENUES).toEqual({})
  })

  test('a stop is timed from its own door, and from its town when the door is not its own', async () => {
    // A made-up stop with its door in Sosúa: the Dominican list has none yet,
    // and the rule has to hold the day the first one is added. The planner's
    // one town is Puerto Plata (lib/transportation), so that is the town a
    // stop filed elsewhere, or with no door of its own, is timed from.
    vi.resetModules()
    vi.doMock('@/lib/drive-points', async (orig) => ({
      ...(await orig<typeof import('@/lib/drive-points')>()),
      STOP_VENUES: { 'Malecón Grill': { town: 'Sosúa', lat: 19.7527, lng: -70.517, source: 'made up for this test' } },
    }))
    try {
      const { stopPoint: pointOf } = await import('../../lib/drive-times')
      expect(pointOf({ name: 'Malecón Grill', town: 'Sosúa' })).toBe(venueKey('Malecón Grill'))
      // Filed under another town (a renamed stop): never the old door, the town it names.
      expect(pointOf({ name: 'Malecón Grill', town: 'Puerto Plata' })).toBe(placeKey('Puerto Plata'))
      // No door of its own: its town, or nothing.
      expect(pointOf({ name: 'Harbour Bakery', town: 'Puerto Plata' })).toBe(placeKey('Puerto Plata'))
      expect(pointOf({ name: 'Harbour Bakery', town: 'Nowhere In Particular' })).toBeNull()
    } finally {
      vi.doUnmock('@/lib/drive-points')
      vi.resetModules()
    }
  })

  test('a tour id that no longer matches its site falls back to its town, never to the wrong site', () => {
    // Site 104 is filed under Damajagua, the falls tour's place. A line with
    // that id and another destination (a stale cart line, an id reused) is
    // timed from the town it names, never from site 104.
    expect(tourPoint({ id: 104, destination: 'Puerto Plata' })).toBe(placePoint('Puerto Plata'))
    expect(tourPoint({ id: 104, destination: 'Puerto Plata' })).not.toBe(siteKey(104))
    expect(placePoint('Puerto Plata')).not.toBeNull()
    expect(tourPlaceName({ id: 104, destination: 'Puerto Plata' })).toBe('Puerto Plata')
    // Every site is named for the Puerto Plata town, so a destination of its
    // own shows the line is named by what it names, not by the site.
    expect(tourPlaceName({ id: 104, destination: 'Mount Isabel de Torres' })).toBe('Mount Isabel de Torres')
    // And a place the map has no town for is not timed at all, rather than from the wrong site.
    expect(tourPoint({ id: 104, destination: 'Mount Isabel de Torres' })).toBeNull()
  })

  test('every tour is timed from the town of the region it picks up in', () => {
    // Our tour partner collects guests at their hotel (or cruise terminal)
    // and runs every tour from Puerto Plata, its one region, so two tours
    // are as far apart as their towns: no drive at all.
    const town: Record<TourZone, string> = { puerto_plata: 'Puerto Plata' }
    for (const e of experiences) {
      const zones = zonesSold(e.pricing)
      expect(zones, e.title).toHaveLength(1)
      expect(minutesBetween(tourPoint(e), placePoint(town[zones[0]])), e.title).toBe(0)
    }
    // Damajagua's falls and the cable car up Mount Isabel de Torres: two places, one region.
    expect(minutesBetween(siteKey(104), siteKey(109))).toBe(0)
    for (const a of experiences) {
      for (const b of experiences) {
        const [za, zb] = [zonesSold(a.pricing)[0], zonesSold(b.pricing)[0]]
        expect(minutesBetween(tourPoint(a), tourPoint(b)), `${a.title} to ${b.title}`).toBe(minutesBetween(placePoint(town[za]), placePoint(town[zb])))
      }
    }
  })
})
