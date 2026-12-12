/**
 * The tour checkout's pickup list for the area the guest said they are
 * staying in (lib/stay-area), A to Z: the tour list's own places there (the
 * airport and a cruise port included) and every hotel on the ride rate card
 * in that area that the tour list does not already name. Before this, a
 * guest at Riu Aquarelle or Excellence Oyster Bay (where 6 of the 18 paid
 * ride guests stayed) found no hotel of theirs in a list of 26 and had to
 * type it under "Other hotel or villa".
 *
 * Every name here resolves to this area through zoneOfPickup, as the
 * checkout server resolves it, so the price a guest is shown for the place
 * they pick is the price they are charged (tests/unit/stay-area.spec.ts).
 */
import { DESTINATIONS, ZONES, searchDestinations } from './airport-transfers'
import { PICKUP_PLACES } from '@/components/checkout/one-page/pickup-places'
import { inTownOffTheCard, zoneOfDestination, zoneOfPickup } from './tour-zone-of'
import type { TourZone } from './tour-zones'

/**
 * A name as two lists may spell the same hotel: no case, no accents, no "the". (MAPL Tours Jamaica's also
 * dropped a ", Town" after the name; here a comma is part of resorts' own names, and cutting there made
 * "Hilton La Romana, an All-Inclusive Family Resort" the Adult Only resort and left it off the list.)
 */
function sameHotel(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/^the\s+/, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

export function areaPickups(zone: TourZone): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  const add = (name: string) => {
    const key = sameHotel(name)
    if (!key || seen.has(key)) return
    seen.add(key)
    out.push(name)
  }
  // The tour list first, so its spelling (and its address hint) wins a tie.
  for (const p of PICKUP_PLACES) if (p.zone === zone && zoneOfPickup(p.name) === zone) add(p.name)
  for (const d of DESTINATIONS) {
    if (d.id.endsWith('-other')) continue
    if (zoneOfDestination(d) !== zone || zoneOfPickup(d.name) !== zone) continue
    add(d.name)
  }
  return out.sort((a, b) => a.localeCompare(b, 'en'))
}

/** Whether a pickup is one of the names some area's list offers (so checkout shows it as chosen, not as a typed place). */
export function isAreaPickup(name: string | null | undefined): boolean {
  if (!name) return false
  const zone = zoneOfPickup(name)
  return !!zone && areaPickups(zone).includes(name)
}

/** Words that say nothing about which place: left out before a typed name is compared with a list's names. */
const FILLER = new Set(['the', 'and', 'our', 'hotel', 'hotels', 'resort', 'resorts', 'spa', 'all', 'inclusive', 'dominican', 'republic', 'republica'])

/**
 * The ride areas' own words ("Cofresí & Costambar": cofresi, costambar), and words that only say where. Typed alone
 * they name a place, never a hotel: "Costambar" is one hotel's name too (Tucan Apartments, Costambar), and must not
 * become that hotel.
 */
const PLACE_WORDS = new Set([
  ...Object.values(ZONES).flatMap((z) => sameHotel(`${z.label} ${z.province}`).split(' ')),
  'city', 'town', 'beach', 'bay', 'coast', 'north', 'near', 'centre', 'center', 'downtown',
])

/** A typed name's own words: three letters or more, filler out. */
const contentWords = (text: string) => sameHotel(text).split(' ').filter((w) => w.length > 2 && !FILLER.has(w))

/** True when every word is somewhere in the name (a word may be part of a longer one: "tangerin" in "tangerine"). */
const allIn = (words: string[], name: string) => {
  const own = sameHotel(name)
  return words.every((w) => own.includes(w))
}

/**
 * The place a traveller's words name, spelled as the pickup lists spell it, so the tour checkout shows it as chosen
 * and the tools price it from its own area: a listed place (Puerto Plata's airport, a cruise port), or a hotel on the
 * ride card, found the way find_transfer_destination finds it. Before Dec 12 2026 an assistant's "Viva Tangerine"
 * matched no name exactly, so get_tour said the pickup "names no area we know" and checkout asked the guest which
 * area a resort on our own card is in (Viva Tangerine by Wyndham, Cabarete).
 *
 * A name is resolved only when the search finds ONE hotel (its rows from four airports are one hotel) and every word
 * typed, the area's own words aside, is in that hotel's name: "Casa Marina Sosúa" is Casa Marina Beach & Reef. The
 * pickup is where the driver goes, so anything less certain comes back as typed: a villa or a street (checkout asks
 * for its area), words two hotels answer to ("The Tropical" is a resort inside Lifestyle Holidays, and also in
 * Celuisma Tropical Hotel's name), words that only name an area ("Sosúa", "Costambar"), and a place in a town off the
 * card, which no hotel here may stand in for ("Iberostar Waves Punta Cana" is not Iberostar Waves Costa Dorada).
 */
export function pickupPlaceName(text: string | null | undefined): string {
  const typed = (text ?? '').replace(/\s+/g, ' ').trim()
  if (!typed) return ''
  const key = sameHotel(typed)
  const listed = PICKUP_PLACES.find((p) => sameHotel(p.name) === key) ?? DESTINATIONS.find((d) => d.hotelId && sameHotel(d.name) === key)
  if (listed) return listed.name
  if (inTownOffTheCard(typed)) return typed
  const words = contentWords(typed)
  if (!words.length) return typed
  // The airport and the cruise ports by the words people use: "Amber Cove", "Taino Bay", "Gregorio Luperón airport",
  // and "Puerto Plata airport" (the area's own words aside, as for a hotel below).
  const nameWords = words.filter((w) => !PLACE_WORDS.has(w))
  let places = PICKUP_PLACES.filter((p) => allIn(words, p.name))
  if (!places.length && nameWords.length) places = PICKUP_PLACES.filter((p) => allIn(nameWords, p.name))
  if (places.length === 1) return places[0].name
  if (places.length > 1 || !nameWords.length) return typed
  const found = searchDestinations(typed, 12).filter((d) => d.hotelId)
  if (new Set(found.map((d) => d.hotelId)).size !== 1) return typed
  return allIn(nameWords, found[0].name) ? found[0].name : typed
}
