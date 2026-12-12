import type { TourZone } from './tour-zones'
/**
 * Where the day planner measures drives from and to, more exactly than a town.
 *
 * lib/transportation.ts LOCATIONS places a town. MAPL Tours Jamaica placed
 * each activity at its own site, because its operator drove guests from one
 * activity to the next. Here our tour partner (Lasanc Transfers Tours, since
 * Dec 10 2026) collects guests at their hotel or cruise terminal for each tour
 * and states each tour's time hotel to hotel, so every tour stands on the town
 * of its pickup region (TOUR_SITES below), and a food stop, if one is ever
 * added, would stand at its own door (STOP_VENUES).
 *
 * Changing a point here changes nothing until lib/drive-times.json is built
 * again (scripts/build-drive-times.mts); tests/unit/drive-times.spec.ts fails
 * while the two disagree.
 */

export interface DrivePoint {
  lat: number
  lng: number
  /** The OpenStreetMap feature the point was read from. */
  source: string
}

export interface TourSite extends DrivePoint {
  /** The catalogue destination this site belongs to: a guard against a stale id. */
  destination: string
  /** Short name for the place, used where a sentence names it. */
  name: string
}

export interface StopVenue extends DrivePoint {
  /** The lib/eats town this venue belongs to: a guard against a renamed stop. */
  town: string
}

/**
 * Where each tour's day is measured from, by catalogue id: the town of the
 * region it picks guests up in (lib/tour-zones). Our tour partner (Lasanc
 * Transfers Tours, since Dec 10 2026) collects guests at their hotel or cruise
 * terminal and states each tour's time hotel to hotel, so two tours from one
 * region are no drive apart, and the day planner adds up their hours.
 */
/**
 * Each tour region's point in the drive table (lib/transportation LOCATIONS): the town its tours are measured
 * from, and the one a guest staying there is measured from. Guests read the regions by lib/experiences ZONE_TOWN.
 */
export const ZONE_POINT: Record<TourZone, string> = {
  puerto_plata: 'Puerto Plata',
}

export const TOUR_SITES: Record<number, TourSite> = {
  101: { destination: "Puerto Plata", name: "Puerto Plata", lat: 19.7934, lng: -70.6884, source: 'the region town: pickup at hotels in puerto_plata' },
  102: { destination: "Puerto Plata", name: "Puerto Plata", lat: 19.7934, lng: -70.6884, source: 'the region town: pickup at hotels in puerto_plata' },
  103: { destination: "Puerto Plata", name: "Puerto Plata", lat: 19.7934, lng: -70.6884, source: 'the region town: pickup at hotels in puerto_plata' },
  104: { destination: "Damajagua", name: "Puerto Plata", lat: 19.7934, lng: -70.6884, source: 'the region town: pickup at hotels in puerto_plata' },
  105: { destination: "Puerto Plata", name: "Puerto Plata", lat: 19.7934, lng: -70.6884, source: 'the region town: pickup at hotels in puerto_plata' },
  106: { destination: "Puerto Plata", name: "Puerto Plata", lat: 19.7934, lng: -70.6884, source: 'the region town: pickup at hotels in puerto_plata' },
  107: { destination: "Puerto Plata", name: "Puerto Plata", lat: 19.7934, lng: -70.6884, source: 'the region town: pickup at hotels in puerto_plata' },
  108: { destination: "Puerto Plata", name: "Puerto Plata", lat: 19.7934, lng: -70.6884, source: 'the region town: pickup at hotels in puerto_plata' },
  109: { destination: "Mount Isabel de Torres", name: "Puerto Plata", lat: 19.7934, lng: -70.6884, source: 'the region town: pickup at hotels in puerto_plata' },
  110: { destination: "Puerto Plata", name: "Puerto Plata", lat: 19.7934, lng: -70.6884, source: 'the region town: pickup at hotels in puerto_plata' },
  111: { destination: "Damajagua", name: "Puerto Plata", lat: 19.7934, lng: -70.6884, source: 'the region town: pickup at hotels in puerto_plata' },
  112: { destination: "Damajagua", name: "Puerto Plata", lat: 19.7934, lng: -70.6884, source: 'the region town: pickup at hotels in puerto_plata' },
  113: { destination: "Damajagua", name: "Puerto Plata", lat: 19.7934, lng: -70.6884, source: 'the region town: pickup at hotels in puerto_plata' },
}

/** Food stops at their own door, by lib/eats name. None (lib/eats is empty). */
export const STOP_VENUES: Record<string, StopVenue> = {}

/** The table key for a town or hotel in lib/transportation LOCATIONS. */
export const placeKey = (location: string) => `place:${location}`
/** The table key for a tour's own site. */
export const siteKey = (id: number) => `site:${id}`
/** The table key for a food stop's own door. */
export const venueKey = (name: string) => `stop:${name}`
