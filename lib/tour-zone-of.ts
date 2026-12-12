/**
 * Which pickup zone a guest is in (lib/tour-zones), worked out the same way
 * everywhere: the checkout page, the checkout server, the agent tools and the
 * tour email all call zoneOfPickup, so the zone a guest is quoted is the zone
 * checkout charges.
 *
 * Kept apart from lib/tour-zones because it reads the 200 transfer hotels;
 * the catalog, which every page loads, only needs the zone names.
 */
import { DESTINATIONS, type TransferDestination } from './airport-transfers'
import { PICKUP_PLACES } from '@/components/checkout/one-page/pickup-places'
import { isTourZone, TOUR_ZONE_OF_AREA, type TourZone } from './tour-zones'

/**
 * The tour zone of a ride-card hotel: its area's (lib/tour-zones
 * TOUR_ZONE_OF_AREA, from our tour partner's own zones). The same hotel is the
 * same zone from every airport's row. An area in no zone gives none.
 */
export function zoneOfDestination(d: Pick<TransferDestination, 'area'>): TourZone | null {
  return TOUR_ZONE_OF_AREA[d.area] ?? null
}

const norm = (s: string) => s.normalize('NFC').trim().toLowerCase()

/**
 * The zone a tour is picked up from.
 *  1. A place on the checkout's pickup list: that place's zone, or none.
 *  2. A transfer hotel, by its exact name (a tour email's or an agent's link
 *     carries one): that hotel's zone.
 *  3. Anything else, a typed hotel or villa: the area the guest chose for it.
 * The guest's area never overrides a place we already know, so nobody is
 * quoted a tour for a pickup it does not serve by picking the wrong area.
 */
export function zoneOfPickup(pickup: string | null | undefined, area?: string | null): TourZone | null {
  const name = norm(pickup ?? '')
  if (!name) return null
  const listed = PICKUP_PLACES.find((p) => norm(p.name) === name)
  if (listed) return listed.zone ?? null
  const hotel = DESTINATIONS.find((d) => norm(d.name) === name)
  if (hotel) return zoneOfDestination(hotel)
  return isTourZone(area) ? area : null
}

/**
 * Area words an assistant or a booking link may use for where a traveller is
 * staying, for text that names no hotel we know ("Playa Dorada", "a villa in
 * Cabarete"), the two cruise piers (Amber Cove, Taino Bay) a cruise guest
 * names, and Puerto Plata's airport by its own name (Gregorio Luperón, a
 * pickup place: not the town of Luperón, which is off the card). Matched with
 * the accents taken off.
 */
const AREA_WORDS: Array<[TourZone, RegExp]> = [
  ['puerto_plata', /\bpuerto plata\b|\bplaya dorada\b|\bcosta dorada\b|\bcofresi\b|\bcostambar\b|\bmaimon\b|\bamber cove\b|\btaino bay\b|\bsosua\b|\bcabarete\b|\bgregorio luperon\b/],
]

/**
 * The zone a free-text place names, for a traveller an assistant describes:
 * a known place or hotel first (zoneOfPickup), then area words. Text that
 * names two areas is ambiguous and gets none, so nobody is quoted the cheaper
 * one by accident.
 */
export function zoneFromPlaceText(text: string | null | undefined): TourZone | null {
  const known = zoneOfPickup(text)
  if (known) return known
  // A hotel we know decides, even when its area is in no tour region: a known hotel whose name carries a town in
  // the region but which stands outside it must not be sold the region's tours (checkout would then refuse them,
  // as zoneOfPickup gives it no zone).
  const name = norm(text ?? '')
  if (name && (PICKUP_PLACES.some((p) => norm(p.name) === name) || DESTINATIONS.some((d) => norm(d.name) === name))) return null
  // Accents off, so "Bávaro" and "Bavaro" read alike (a regex \b does not see á as a letter).
  const t = norm(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  if (!t) return null
  const hits = AREA_WORDS.filter(([, re]) => re.test(t)).map(([z]) => z)
  return hits.length === 1 ? hits[0] : null
}

/**
 * Whether the guest still has to say which area an unlisted pickup is in:
 * true for a typed place (or "Other hotel or villa" with no name yet) that no
 * list knows. A listed place or a known transfer hotel never asks.
 */
export function pickupNeedsArea(pickup: string | null | undefined): boolean {
  const name = norm(pickup ?? '')
  if (!name) return false
  return !PICKUP_PLACES.some((p) => norm(p.name) === name) && !DESTINATIONS.some((d) => norm(d.name) === name)
}
