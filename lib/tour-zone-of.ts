/**
 * Which pickup zone a guest is in (lib/tour-zones), worked out the same way
 * everywhere: the checkout page, the checkout server, the agent tools and the
 * tour email all call zoneOfPickup, so the zone a guest is quoted is the zone
 * checkout charges.
 *
 * Kept apart from lib/tour-zones because it reads the 200 transfer hotels;
 * the catalog, which every page loads, only needs the zone names.
 */
import { DESTINATIONS, aliasOf, type TransferDestination } from './airport-transfers'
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

/** Lowercase with the accents taken off, so "Baní" is "bani" and "Higüey" is "higuey". */
export const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/**
 * Towns guests name that are on no ride area (lib/ride-card.json) and in no
 * tour region: quoted by email, never booked online. Matched on folded text
 * (fold). Since Dec 10 2026 every ride area and every tour pickup is on the
 * north coast, so the regions the old ride partner served (Punta Cana, La
 * Romana, Santo Domingo, Samaná...) are here too. A town with hotels on the
 * card is not. Moved here from lib/webmcp-tools on Dec 12 2026, so the
 * checkout and the agent tools read one list.
 */
export const OUT_OF_AREA = /\b(?:punta cana|bavaro|cap cana|uvero alto|macao|miches|la romana|bayahibe|dominicus|casa de campo|santo domingo|boca chica|juan dolio|samana|las terrenas|las galeras|cabrera|santiago|jarabacoa|constanza|monte ?cristi|luperon|punta rucia|rio san juan|nagua|bani|azua|san cristobal|higuey|barahona|dajabon|san juan de la maguana)\b/

/**
 * Whether typed text names a town off the north coast (OUT_OF_AREA). Puerto
 * Plata's own airport carries the name of the town of Luperón, which is off
 * the card, so "Gregorio Luperón" is taken out before the test: a villa "near
 * Gregorio Luperón airport" is a pickup we serve.
 */
export function inTownOffTheCard(text: string | null | undefined): boolean {
  const t = fold(text ?? '').replace(/\bgregorio luperon\b/g, ' ')
  return OUT_OF_AREA.test(t)
}

/**
 * A hotel on the ride card by its name, or by a name it carried before (lib/airport-transfers NAME_ALIASES): a guest
 * who types "Riu Bachata" means Senator Puerto Plata, its name since 2017, and is not asked which area it is in.
 */
function knownHotel(name: string): TransferDestination | undefined {
  return DESTINATIONS.find((d) => {
    if (norm(d.name) === name) return true
    const alias = aliasOf(d)
    return alias ? norm(alias) === name : false
  })
}

/**
 * The zone a tour is picked up from.
 *  1. A place on the checkout's pickup list: that place's zone, or none.
 *  2. A transfer hotel, by its exact name (a tour email's or an agent's link
 *     carries one): that hotel's zone.
 *  3. Anything else, a typed hotel or villa: the area the guest chose for it,
 *     unless it names a town off the north coast (inTownOffTheCard). Then it
 *     has no zone whatever area is sent, and checkout refuses it, as the agent
 *     tools already did (Dec 12 2026): "Hard Rock Hotel Punta Cana" with the
 *     area "Puerto Plata, Sosúa & Cabarete" was sold a pickup five hours from
 *     every tour.
 * The guest's area never overrides a place we already know, so nobody is
 * quoted a tour for a pickup it does not serve by picking the wrong area.
 */
export function zoneOfPickup(pickup: string | null | undefined, area?: string | null): TourZone | null {
  const name = norm(pickup ?? '')
  if (!name) return null
  const listed = PICKUP_PLACES.find((p) => norm(p.name) === name)
  if (listed) return listed.zone ?? null
  const hotel = knownHotel(name)
  if (hotel) return zoneOfDestination(hotel)
  if (inTownOffTheCard(name)) return null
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
  if (name && (PICKUP_PLACES.some((p) => norm(p.name) === name) || knownHotel(name))) return null
  // Accents off, so "Bávaro" and "Bavaro" read alike (a regex \b does not see á as a letter).
  const t = norm(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  if (!t) return null
  const hits = AREA_WORDS.filter(([, re]) => re.test(t)).map(([z]) => z)
  return hits.length === 1 ? hits[0] : null
}

/**
 * Whether the guest still has to say which area an unlisted pickup is in:
 * true for a typed place (or "Other hotel or villa" with no name yet) that no
 * list knows. A listed place or a known transfer hotel never asks, and nor
 * does a place in a town off the north coast (Dec 12 2026): no area could
 * make it a pickup we serve, so the page says so at once instead of asking,
 * and the server's refusal names where the tour is booked
 * (lib/checkout-pricing, a known pickup with no zone).
 */
export function pickupNeedsArea(pickup: string | null | undefined): boolean {
  const name = norm(pickup ?? '')
  if (!name) return false
  return !PICKUP_PLACES.some((p) => norm(p.name) === name) && !knownHotel(name) && !inTownOffTheCard(name)
}
