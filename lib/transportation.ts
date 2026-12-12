/**
 * Named places for the day planner's drive times: the towns our tours pick up
 * around, one per tour region. lib/day-route resolves a place name here
 * (locationKey, exact then by substring) and reads the drive between two
 * points from lib/drive-times.json, which scripts/build-drive-times.mts builds
 * from these coordinates over OpenStreetMap roads: moving or adding one means
 * building the table again (tests/unit/drive-times.spec.ts fails otherwise).
 *
 * (MAPL Tours Jamaica's version of this module also carried a fuel and car
 * rental estimator fed by a scrape of Jamaica's petrol price; nothing here used
 * it, so it and its /api/gas-price route were removed on Dec 5 2026.)
 */
export const LOCATIONS: Record<string, { lat: number; lng: number }> = {
  // The towns our tours pick up around, one per tour region (lib/tour-zones), at a
  // town-centre point on a road (the drive-time build refuses one more than 600 m off).
  'Puerto Plata': { lat: 19.7934, lng: -70.6884 }, // puerto_plata
}

/** Great-circle km, no road correction (drive times come from the routed table, lib/drive-times). */
export function straightLineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371
  const dLat = (b.lat - a.lat) * Math.PI / 180
  const dLng = (b.lng - a.lng) * Math.PI / 180
  const x = Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * Math.PI / 180) * Math.cos(b.lat * Math.PI / 180) *
    Math.sin(dLng / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x))
}

/**
 * The LOCATIONS name a place resolves to: itself when it is one, otherwise
 * the first name it contains or is contained in ("Puerto Plata, Puerto
 * Plata" is Puerto Plata). Null when nothing matches.
 */
export function locationKey(location: string): string | null {
  if (LOCATIONS[location]) return location
  const key = Object.keys(LOCATIONS).find(k =>
    location.toLowerCase().includes(k.toLowerCase()) ||
    k.toLowerCase().includes(location.toLowerCase())
  )
  return key ?? null
}

export function getCoords(location: string): { lat: number; lng: number } | null {
  const key = locationKey(location)
  return key ? LOCATIONS[key] : null
}
