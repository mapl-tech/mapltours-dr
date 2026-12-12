import { describe, test, expect } from 'vitest'
import { isAreaPickup, pickupPlaceName } from '../../lib/area-pickups'
import { zoneFromPlaceText } from '../../lib/tour-zone-of'
import { DESTINATIONS } from '../../lib/airport-transfers'
import { PICKUP_PLACES } from '../../components/checkout/one-page/pickup-places'

/**
 * lib/area-pickups pickupPlaceName: the place a traveller's or an assistant's words name, spelled as the pickup lists
 * spell it. Until Dec 12 2026 "Viva Tangerine" matched no name exactly, so get_tour told an assistant the pickup
 * "names no area we know" and checkout asked the guest which area a resort on our own card is in. The pickup is where
 * the driver goes, so a name is resolved only when the words point at one place; anything less certain stays as typed.
 */
describe('pickupPlaceName', () => {
  test('a hotel on the card by the words people use is that hotel, spelled as the list spells it', () => {
    for (const [typed, name] of [
      ['Viva Tangerine', 'Viva Tangerine by Wyndham'],
      ['viva tangerine', 'Viva Tangerine by Wyndham'],
      ['Viva Tangerin', 'Viva Tangerine by Wyndham'],
      ['Casa Marina', 'Casa Marina Beach & Reef'],
      ['casa marina beach and reef', 'Casa Marina Beach & Reef'],
      ['Hotel Casa Marina Sosúa', 'Casa Marina Beach & Reef'],
      ['Senator Puerto Plata', 'Senator Puerto Plata Spa Resort'],
      ['Iberostar', 'Iberostar Waves Costa Dorada'],
      ['Barcelo', 'Barceló Puerto Plata'],
    ]) {
      expect(pickupPlaceName(typed), typed).toBe(name)
      // And so the checkout shows it as chosen, and the tools price it from its own area.
      expect(isAreaPickup(pickupPlaceName(typed)), typed).toBe(true)
      expect(zoneFromPlaceText(pickupPlaceName(typed)), typed).toBe('puerto_plata')
    }
  })

  test('the airport and the cruise ports by their everyday names', () => {
    const airport = PICKUP_PLACES.find((p) => p.kind === 'airport')!.name
    expect(pickupPlaceName('Gregorio Luperón airport')).toBe(airport)
    expect(pickupPlaceName('Puerto Plata airport')).toBe(airport)
    expect(pickupPlaceName('POP airport')).toBe(airport)
    expect(pickupPlaceName('Amber Cove')).toBe('Amber Cove Cruise Port')
    expect(pickupPlaceName('Taino Bay')).toBe('Taino Bay Cruise Port')
    // Both ports are ports: "port" alone is neither.
    expect(pickupPlaceName('port')).toBe('port')
  })

  test('words that are not one place stay as typed', () => {
    for (const typed of [
      'Sosúa', 'Costambar', 'Cofresí', 'Puerto Plata', // an area, never a hotel that carries its name (Tucan Apartments, Costambar)
      'a villa in Cabarete', 'Seaview villa in Cabarete', 'Villa Mariposa', 'Casa Linda Sosua', // a place no list knows
      'Viva', 'Riu', // two hotels or more
      'The Tropical', // a resort inside Lifestyle Holidays, and a word in Celuisma Tropical Hotel's name
      'Iberostar Waves Punta Cana', 'a villa in Punta Cana', 'Barceló Bávaro Palace, Bávaro', // a town off the card
    ]) expect(pickupPlaceName(typed), typed).toBe(typed)
    expect(pickupPlaceName('')).toBe('')
    expect(pickupPlaceName(undefined)).toBe('')
    expect(pickupPlaceName('  Villa   Mariposa ')).toBe('Villa Mariposa')
  })

  test('a name the lists already spell is kept exactly, every hotel on the card included', () => {
    for (const p of PICKUP_PLACES) expect(pickupPlaceName(p.name), p.name).toBe(p.name)
    for (const d of DESTINATIONS.filter((x) => x.hotelId)) expect(pickupPlaceName(d.name), d.name).toBe(d.name)
  })
})
