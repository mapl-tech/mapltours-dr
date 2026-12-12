/**
 * Places a tour day can start from besides the hotels on the ride rate card.
 * Our tour partner (Lasanc Transfers Tours, since Dec 10 2026) picks guests up
 * at their hotel in the Puerto Plata area, at Gregorio Luperón airport and at
 * both cruise terminals, Amber Cove at Maimón and Taino Bay in the city, where
 * most of its guests arrive and its day is planned around the ship's
 * all-aboard time. So the airport and the two piers are offered, as MAPL Tours
 * Jamaica offers Sangster and its cruise ports. The checkout lists every
 * ride-card hotel in the guest's area (lib/area-pickups), and "Other hotel or
 * villa" takes any other.
 */
import type { TourZone } from '@/lib/tour-zones'

export type PlaceKind = 'airport' | 'cruise' | 'hotel'

/**
 * `zone` is the pickup zone a tour is quoted from (lib/tour-zones). No zone
 * means outside every region our tours pick up from: a tour is not sold
 * online from there, and the guest writes for a price.
 */
export const PICKUP_PLACES: { name: string; address: string; kind?: PlaceKind; zone?: TourZone }[] = [
  { kind: 'airport', name: 'Gregorio Luperón International Airport (POP)', address: 'Between Puerto Plata and Sosúa', zone: 'puerto_plata' },
  { kind: 'cruise', name: 'Amber Cove Cruise Port', address: 'Maimón, Puerto Plata', zone: 'puerto_plata' },
  { kind: 'cruise', name: 'Taino Bay Cruise Port', address: 'The old port, Puerto Plata city', zone: 'puerto_plata' },
]

/**
 * A hotel that is not on the list still needs to be sayable. The stored value
 * keeps its old wording on purpose: carts saved before the checkout asked for
 * the name right under the list hold exactly this string, and a new spelling
 * would make it read as a typed hotel name. Guests see OTHER_PLACE_LABEL.
 */
export const OTHER_PLACE = 'Other hotel or villa (tell us in the note)'
export const OTHER_PLACE_LABEL = 'Other hotel or villa'

export function isListedPlace(name: string): boolean {
  return PICKUP_PLACES.some((p) => p.name === name)
}

/** The pickup as a guest should read it: never the stored instruction. */
export function placeShown(pickup: string): string {
  return pickup === OTHER_PLACE ? OTHER_PLACE_LABEL : pickup
}
