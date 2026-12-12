import { AIRPORTS } from './airports'
import { ZONES, getTransferPrice, reopensAhead, type TransferDestination } from './airport-transfers'
import type { HotelIntro } from '../components/transfers/HotelIntro'
import { areaName, areaOf, areaPath } from './transfer-areas'

/**
 * How long the drive is, as a hotel page's details say it ("Sosúa, 10–15 min
 * from the airport"): the zone's duration ("10–15 min from POP", "About 25 min
 * from POP") without its airport code, which the page's heading already names,
 * and lower-cased to sit mid-sentence. Until Dec 10 2026 the code stayed and
 * " from the airport" followed it: "10–15 min from POP from the airport".
 */
export function driveFromAirport(duration: string): string {
  const d = duration.replace(/\s+from\s+[A-Z]{3}$/, '')
  return `${d.charAt(0).toLowerCase()}${d.slice(1)} from the airport`
}

/** What a hotel page says at its top and under its quote card (components/transfers/HotelIntro), from the rate card. */
export function hotelIntroFor(dest: TransferDestination): HotelIntro {
  const zone = ZONES[dest.zone]
  const from = AIRPORTS[dest.airport]
  return {
    name: dest.name,
    parish: dest.parish,
    heading: `${from.city} Airport (${dest.airport}) to ${dest.name}`,
    fromLabel: `${from.name} (${dest.airport})`,
    areaLine: zone ? `${zone.label}${zone.duration ? `, ${driveFromAirport(zone.duration)}` : ''}` : from.city,
    oneWayUsd: getTransferPrice(dest.id, 'one_way') ?? null,
    roundTripUsd: getTransferPrice(dest.id, 'round_trip') ?? null,
    reopens: reopensAhead(dest.reopens) ?? null,
    // The area page that lists this hotel beside its neighbours, from every airport (lib/transfer-areas).
    area: (() => { const a = areaOf(dest); return a ? { name: areaName(a), href: areaPath(a) } : null })(),
  }
}
