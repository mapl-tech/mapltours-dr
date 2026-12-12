import { describe, expect, test } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { AREA_POINTS, COAST, EAST, MAP_H, MAP_W, NORTH, POP, ROUTES, SOUTH, WEST, project, type LngLat } from '@/lib/north-coast-map'
import { TRANSFER_AREAS } from '@/lib/transfer-areas'

/**
 * The area pages' map (lib/north-coast-map, Dec 12 2026): OpenStreetMap's coast, OSRM's roads and the ride card's own
 * area points. Every point inside the box, the airport and every area on land, every road from the airport to its area.
 */
const hotels = JSON.parse(readFileSync(join(process.cwd(), 'docs/partners/dr-hotels.json'), 'utf8')) as {
  airports: { code: string; lat: number; lon: number }[]
  areaPoints: { key: string; lat: number; lon: number }[]
}
const inBox = ([lng, lat]: LngLat) => lng >= WEST && lng <= EAST && lat >= SOUTH && lat <= NORTH
const KM_PER_DEG_LAT = 111.32
const km = (a: LngLat, b: LngLat) => {
  const cos = Math.cos((((a[1] + b[1]) / 2) * Math.PI) / 180)
  return Math.hypot((a[0] - b[0]) * KM_PER_DEG_LAT * cos, (a[1] - b[1]) * KM_PER_DEG_LAT)
}
/** The land: the coast, then the box's south-east and south-west corners. */
const LAND: LngLat[] = [...COAST, [EAST, SOUTH], [WEST, SOUTH]]
function onLand([x, y]: LngLat): boolean {
  let inside = false
  for (let i = 0, j = LAND.length - 1; i < LAND.length; j = i++) {
    const [xi, yi] = LAND[i]
    const [xj, yj] = LAND[j]
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}
/** Distance from a point to the coast line, in km (to its nearest vertex: the coast is drawn every ~45 m). */
const toCoast = (p: LngLat) => Math.min(...COAST.map((c) => km(p, c)))

describe('the north coast map', () => {
  test('the box keeps the coast\'s shape and every point is in it', () => {
    expect(MAP_W).toBe(1000)
    expect(MAP_H).toBeGreaterThan(300)
    expect(MAP_H).toBeLessThan(500)
    for (const p of [...COAST, POP, ...Object.values(AREA_POINTS), ...Object.values(ROUTES).flat()]) expect(inBox(p), String(p)).toBe(true)
    for (const p of COAST) {
      const [x, y] = project(p)
      expect(x).toBeGreaterThanOrEqual(0)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThanOrEqual(MAP_W)
      expect(y).toBeLessThanOrEqual(MAP_H)
    }
  })

  test('the coast runs west to east from edge to edge', () => {
    expect(COAST[0][0]).toBeCloseTo(WEST, 6)
    expect(COAST.at(-1)![0]).toBeCloseTo(EAST, 6)
    expect(COAST.length).toBeGreaterThan(100)
  })

  test('the airport and every area are the card\'s own points, on land', () => {
    const pop = hotels.airports.find((a) => a.code === 'POP')!
    expect(POP).toEqual([pop.lon, pop.lat])
    for (const a of TRANSFER_AREAS) {
      const p = hotels.areaPoints.find((x) => x.key === a.slug)!
      expect(AREA_POINTS[a.slug], a.slug).toEqual([p.lon, p.lat])
    }
    // On land, or on the beach itself: a point a few metres into the sea of a coast thinned to ~45 m still reads as the shore.
    for (const [k, p] of [['POP', POP], ...Object.entries(AREA_POINTS)] as [string, LngLat][]) {
      expect(onLand(p) || toCoast(p) < 0.15, `${k} at ${p}`).toBe(true)
    }
  })

  test('every road starts at the airport and ends at its area, over land', () => {
    for (const a of TRANSFER_AREAS) {
      const r = ROUTES[a.slug]
      expect(r, a.slug).toBeTruthy()
      // OSRM starts and ends on the nearest road to each point.
      expect(km(r[0], POP), `${a.slug} start`).toBeLessThan(1)
      expect(km(r.at(-1)!, AREA_POINTS[a.slug]), `${a.slug} end`).toBeLessThan(1)
      for (const p of r) expect(onLand(p) || toCoast(p) < 0.15, `${a.slug} road point ${p}`).toBe(true)
    }
  })
})
