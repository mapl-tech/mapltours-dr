import { describe, test, expect, vi } from 'vitest'
import { DESTINATIONS, ZONES } from '@/lib/airport-transfers'
import { AIRPORT_CODES, airportLabel } from '@/lib/airports'
import { PICKUP_PLACES } from '@/components/checkout/one-page/pickup-places'
import { pickupText } from '@/lib/agent/booking-link'
import { TOUR_ZONES, TOUR_ZONE_LABEL, TOUR_ZONE_OF_AREA, isTourZone } from '@/lib/tour-zones'
import { inTownOffTheCard, OUT_OF_AREA, pickupNeedsArea, zoneFromPlaceText, zoneOfDestination, zoneOfPickup } from '@/lib/tour-zone-of'

/**
 * Which tour region a guest is in decides which tours they can book online.
 * Since Dec 10 2026 every tour is picked up in our tour partner's one region,
 * Puerto Plata, Sosúa & Cabarete (lib/tour-zones), and a guest staying
 * anywhere else is in none. The checkout page, the checkout server, the agent
 * tools and the tour email all ask lib/tour-zone-of, so these pin the answer
 * for every place any of them can name.
 */

/**
 * The checkout's own pickup places, beside the ride card's hotels. The list
 * ships Puerto Plata's airport and its two cruise piers, all in the region,
 * so this file adds places of its own to the real list before anything reads
 * it, to keep the code that consults the list tested for what the shipped
 * list does not hold; "the tour checkout pickup list" pins the list as it
 * ships.
 */
const st = vi.hoisted(() => ({ shipped: null as null | unknown[] }))
vi.mock('@/components/checkout/one-page/pickup-places', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/components/checkout/one-page/pickup-places')>()
  st.shipped = [...real.PICKUP_PLACES]
  real.PICKUP_PLACES.push(
    // Also a ride-card hotel: the two lists must agree on it.
    { name: 'Casa Marina Beach & Reef', address: 'Sosúa, Puerto Plata', kind: 'hotel', zone: 'puerto_plata' },
    // A place in no region.
    { name: 'Sans Souci Cruise Terminal, Santo Domingo', address: 'Santo Domingo', kind: 'cruise' },
    // Made up: a place in no region whose name carries the region's town.
    { name: 'Puerto Plata Coach Terminal, Santiago', address: 'Santiago' },
  )
  return { ...real }
})

/**
 * Ride areas no tour is picked up from: none since Dec 10 2026. Our tour
 * partner drives the rides and runs the tours, and picks up in every area it
 * drives to (lib/tour-zones).
 */
const IN_NO_REGION: string[] = []
/** The regions tours were picked up in until Dec 10 2026 (Runners Adventures'), outside every region now. */
const FORMER_REGIONS = ['punta_cana', 'la_romana', 'juan_dolio', 'samana']

describe('the regions', () => {
  test('one, with a label guests read', () => {
    expect([...TOUR_ZONES]).toEqual(['puerto_plata'])
    for (const z of TOUR_ZONES) expect(TOUR_ZONE_LABEL[z].length).toBeGreaterThan(3)
    expect(isTourZone('puerto_plata')).toBe(true)
    for (const z of FORMER_REGIONS) expect(isTourZone(z), z).toBe(false)
    expect(isTourZone('santo_domingo')).toBe(false)
    // MAPL Tours Jamaica's zones are not regions here.
    expect(isTourZone('negril')).toBe(false)
    expect(isTourZone(undefined)).toBe(false)
  })
})

describe('every ride area is in the tour region, or deliberately in none', () => {
  const zoneOf = (id: string) => zoneOfDestination(DESTINATIONS.find((d) => d.id === id)!)
  const areas = Array.from(new Set(DESTINATIONS.map((d) => d.area)))

  test('all 6 areas, by our tour partner’s own zones and pickup lines', () => {
    expect(areas).toHaveLength(6)
    expect(TOUR_ZONE_OF_AREA).toEqual({
      'puerto-plata': 'puerto_plata', 'playa-dorada': 'puerto_plata', cofresi: 'puerto_plata',
      maimon: 'puerto_plata', sosua: 'puerto_plata', cabarete: 'puerto_plata',
    })
    // Every mapped area is on the ride card, every region has an area, and the rest are in none on purpose.
    for (const a of Object.keys(TOUR_ZONE_OF_AREA)) expect(areas, a).toContain(a)
    for (const z of TOUR_ZONES) expect(Object.values(TOUR_ZONE_OF_AREA), z).toContain(z)
    expect(areas.filter((a) => !(a in TOUR_ZONE_OF_AREA)).sort()).toEqual(IN_NO_REGION)
  })

  test('one hotel, one region, whichever airport its ride starts from', () => {
    const byHotel = new Map<string, Set<string | null>>()
    for (const d of DESTINATIONS) {
      if (!d.hotelId) continue
      if (!byHotel.has(d.hotelId)) byHotel.set(d.hotelId, new Set())
      byHotel.get(d.hotelId)!.add(zoneOfDestination(d))
    }
    for (const [hotel, zones] of Array.from(byHotel)) expect(zones.size, hotel).toBe(1)
    // Casa Marina Beach & Reef is sold from all four airports.
    expect(['pop', 'sti', 'sdq', 'puj'].map((a) => zoneOf(`${a}-casa-marina-beach-and-reef`))).toEqual(['puerto_plata', 'puerto_plata', 'puerto_plata', 'puerto_plata'])
  })

  test('the region is the area’s, never the province’s', () => {
    const province = (id: string) => ZONES[DESTINATIONS.find((d) => d.id === id)!.zone].province
    // Every hotel on the ride card is in Puerto Plata province, and in the region by its area.
    expect(Array.from(new Set(Object.values(ZONES).map((z) => z.province)))).toEqual(['Puerto Plata'])
    expect(province('pop-senator-puerto-plata-spa-resort')).toBe('Puerto Plata')
    expect(zoneOf('pop-senator-puerto-plata-spa-resort')).toBe('puerto_plata')
    // A hotel in an area of the same province that our tour partner does not pick up in (made up: Luperón, on the
    // coast west of Maimón, where no ride is sold) is in no region, where the province alone would sell it the tours.
    const luperon = { area: 'luperon', parish: 'Puerto Plata' }
    expect(zoneOfDestination(luperon)).toBeNull()
  })

  test('outside every region: no area on the ride card, since our tour partner picks up wherever it drives', () => {
    const none = Array.from(new Set(DESTINATIONS.filter((d) => !zoneOfDestination(d)).map((d) => d.area))).sort()
    expect(none).toEqual(IN_NO_REGION)
  })

  test('a hotel keeps its region through a booking link, whose cleaning can change its name', () => {
    for (const d of DESTINATIONS) {
      const cleaned = pickupText(d.name)
      const viaLink = zoneOfPickup(cleaned, pickupNeedsArea(cleaned) ? zoneFromPlaceText(cleaned) ?? '' : '')
      expect(viaLink, d.name).toBe(zoneOfDestination(d))
    }
  })
})

describe('the tour checkout pickup list', () => {
  test('ships Puerto Plata’s airport and its two cruise piers, each in the region; hotels come from the ride card (lib/area-pickups)', () => {
    const shipped = st.shipped as { kind?: string; name: string; zone?: string }[]
    expect(shipped.map(({ kind, name, zone }) => ({ kind, name, zone }))).toEqual([
      { kind: 'airport', name: 'Gregorio Luperón International Airport (POP)', zone: 'puerto_plata' },
      { kind: 'cruise', name: 'Amber Cove Cruise Port', zone: 'puerto_plata' },
      { kind: 'cruise', name: 'Taino Bay Cruise Port', zone: 'puerto_plata' },
    ])
  })

  test('agrees with the transfer list wherever both name the same place', () => {
    expect(PICKUP_PLACES.some((p) => DESTINATIONS.some((d) => d.name === p.name))).toBe(true)
    for (const p of PICKUP_PLACES) {
      const d = DESTINATIONS.find((x) => x.name === p.name)
      if (d) expect(p.zone ?? null, p.name).toBe(zoneOfDestination(d))
    }
  })

  test('Puerto Plata’s airport is a pickup in the region; Santiago’s and Santo Domingo’s are typed places, in no region until an area is chosen for them; Punta Cana’s is in none at all', () => {
    expect(PICKUP_PLACES.some((p) => p.name === airportLabel('POP'))).toBe(true)
    expect(zoneOfPickup(airportLabel('POP'))).toBe('puerto_plata')
    expect(pickupNeedsArea(airportLabel('POP'))).toBe(false)
    expect(AIRPORT_CODES.filter((c) => c !== 'POP')).toEqual(['STI', 'SDQ', 'PUJ'])
    for (const c of ['STI', 'SDQ'] as const) {
      expect(zoneOfPickup(airportLabel(c)), c).toBeNull()
      expect(pickupNeedsArea(airportLabel(c)), c).toBe(true)
    }
    // Its name is a town off the north coast (lib/tour-zone-of OUT_OF_AREA), so since Dec 12 2026 no
    // area is asked for and none can make it a pickup.
    expect(zoneOfPickup(airportLabel('PUJ'))).toBeNull()
    expect(zoneOfPickup(airportLabel('PUJ'), 'puerto_plata')).toBeNull()
    expect(pickupNeedsArea(airportLabel('PUJ'))).toBe(false)
  })

  test('a listed place prices from its own region, or from none', () => {
    expect(zoneOfPickup('Taino Bay Cruise Port')).toBe('puerto_plata')
    expect(zoneOfPickup('Amber Cove Cruise Port')).toBe('puerto_plata')
    expect(zoneOfPickup('Sans Souci Cruise Terminal, Santo Domingo')).toBeNull()
  })
})

describe('zoneOfPickup: what a place says beats what the guest picks', () => {
  test('a listed place or a known hotel prices from its own region, whatever area comes with it', () => {
    expect(zoneOfPickup('Casa Marina Beach & Reef', 'elsewhere')).toBe('puerto_plata')
    // An area that is no region now (a cart saved before Dec 10 2026 can carry one).
    expect(zoneOfPickup('Riu Bachata', 'punta_cana')).toBe('puerto_plata')
    expect(zoneOfPickup('Taino Bay Cruise Port', 'elsewhere')).toBe('puerto_plata')
    // A place in no region stays in none: nobody is quoted the Puerto Plata tours for a Santo Domingo pickup by picking the wrong area.
    expect(zoneOfPickup('Sans Souci Cruise Terminal, Santo Domingo', 'puerto_plata')).toBeNull()
    expect(zoneOfPickup('Puerto Plata Coach Terminal, Santiago', 'puerto_plata')).toBeNull()
  })

  test('a typed hotel or villa takes the area chosen for it, and only a real region', () => {
    expect(zoneOfPickup('Seaview Villa', 'puerto_plata')).toBe('puerto_plata')
    expect(zoneOfPickup('Seaview Villa', 'elsewhere')).toBeNull()
    for (const z of FORMER_REGIONS) expect(zoneOfPickup('Seaview Villa', z), z).toBeNull()
    expect(zoneOfPickup('Seaview Villa', 'negril')).toBeNull()
    expect(zoneOfPickup('Seaview Villa')).toBeNull()
    expect(zoneOfPickup('', 'puerto_plata')).toBeNull()
  })

  test('names match whatever their case, spacing or way of writing an accent', () => {
    expect(zoneOfPickup('  casa marina beach & reef ')).toBe('puerto_plata')
    expect(zoneOfPickup('RIU BACHATA')).toBe('puerto_plata')
    // The accents as separate marks (NFD), as some keyboards and pastes send them.
    expect(zoneOfPickup('Cofresí Palm Beach & Spa Resort'.normalize('NFD'))).toBe('puerto_plata')
    expect(zoneOfPickup('Gregorio Luperón International Airport (POP)'.normalize('NFD'))).toBe('puerto_plata')
  })

  test('only a place no list knows asks for its area', () => {
    expect(pickupNeedsArea('Seaview Villa')).toBe(true)
    expect(pickupNeedsArea('Other hotel or villa (tell us in the note)')).toBe(true)
    expect(pickupNeedsArea('Riu Bachata')).toBe(false)
    expect(pickupNeedsArea('Cofresí Palm Beach & Spa Resort')).toBe(false)
    expect(pickupNeedsArea('Taino Bay Cruise Port')).toBe(false)
    // A hotel on the ride card until Dec 10 2026 (from Punta Cana airport) is a place no list knows
    // now, and its name says it is off the north coast: since Dec 12 2026 no area is asked for it,
    // because none could make it a pickup (lib/tour-zone-of inTownOffTheCard).
    expect(pickupNeedsArea('Barceló Bávaro Palace')).toBe(false)
    expect(zoneOfPickup('Barceló Bávaro Palace', 'puerto_plata')).toBeNull()
    // Near Puerto Plata's own airport is a pickup we serve: it still asks.
    expect(pickupNeedsArea('Villa Mar, near Gregorio Luperón airport')).toBe(true)
    expect(pickupNeedsArea('')).toBe(false)
  })
})

// Dec 12 2026: checkout sold a typed "Hard Rock Hotel Punta Cana" with the area "Puerto Plata,
// Sosúa & Cabarete" a tour pickup five hours from every tour; the agent tools already refused it.
// One list of the towns off the north coast (OUT_OF_AREA) now serves both.
describe('inTownOffTheCard: a typed place off the north coast is in no region, whatever area comes with it', () => {
  test.each([
    'Hard Rock Hotel & Casino Punta Cana',
    'Barceló Bávaro Palace',
    'Casa de Campo Resort, La Romana',
    'Hotel in Santo Domingo',
    'Villa Serena, Las Terrenas',
    'Apartment in Santiago de los Caballeros',
    'Cabaña in Jarabacoa',
    'Hotel Higüey centro',
    'Villa in Luperón town',
  ])('%s', (place) => {
    expect(inTownOffTheCard(place)).toBe(true)
    expect(zoneOfPickup(place, 'puerto_plata')).toBeNull()
    expect(pickupNeedsArea(place)).toBe(false)
  })

  test.each([
    'Seaview Villa',
    'Our Airbnb in Cabarete',
    'Casa Linda, Sosúa',
    'Villa Mar, near Gregorio Luperón airport',
    'Condo at Costambar',
  ])('%s is not off the card: its area decides', (place) => {
    expect(inTownOffTheCard(place)).toBe(false)
    expect(zoneOfPickup(place, 'puerto_plata')).toBe('puerto_plata')
  })

  test('a place a list knows is never read for a town: its own region decides', () => {
    // Listed and rate-card names come first, so a hotel whose name carries a town keeps its region.
    expect(zoneOfPickup(airportLabel('POP'), 'elsewhere')).toBe('puerto_plata')
    expect(zoneOfPickup('Riu Bachata', 'elsewhere')).toBe('puerto_plata')
  })

  test('the agent tools read the same list', () => {
    expect(OUT_OF_AREA.test('punta cana')).toBe(true)
    expect(OUT_OF_AREA.test('cabarete')).toBe(false)
  })
})

describe('zoneFromPlaceText: an assistant describing where someone stays', () => {
  test('a place we know first, then area words', () => {
    expect(zoneFromPlaceText('Casa Marina Beach & Reef')).toBe('puerto_plata')
    expect(zoneFromPlaceText('Taino Bay Cruise Port')).toBe('puerto_plata')
    expect(zoneFromPlaceText('our Airbnb in Cabarete')).toBe('puerto_plata')
    expect(zoneFromPlaceText('Playa Dorada')).toBe('puerto_plata')
    expect(zoneFromPlaceText('a villa near Costambar')).toBe('puerto_plata')
    expect(zoneFromPlaceText('a condo in Maimón')).toBe('puerto_plata')
    expect(zoneFromPlaceText('on the ship at Amber Cove')).toBe('puerto_plata')
    // With or without its accent.
    expect(zoneFromPlaceText('Sosua')).toBe('puerto_plata')
    expect(zoneFromPlaceText('Sosúa')).toBe('puerto_plata')
    expect(zoneFromPlaceText('Cofresi')).toBe('puerto_plata')
  })

  test('a place we know beats the words in its name, even when it is in no region', () => {
    // The made-up coach terminal stands in Santiago, in no region, though its name carries Puerto Plata: checkout
    // prices it from no region, so an assistant describing it must not be quoted the Puerto Plata tours.
    expect(zoneOfPickup('Puerto Plata Coach Terminal, Santiago')).toBeNull()
    expect(zoneFromPlaceText('Puerto Plata Coach Terminal, Santiago')).toBe(zoneOfPickup('Puerto Plata Coach Terminal, Santiago'))
    // And every place we know is quoted the region checkout prices it from.
    for (const name of [...PICKUP_PLACES.map((p) => p.name), ...DESTINATIONS.map((d) => d.name)]) expect(zoneFromPlaceText(name), name).toBe(zoneOfPickup(name))
  })

  test('a place outside the region gets none; two towns of the one region are that region', () => {
    // The towns of the regions tours were sold from until Dec 10 2026 are outside it now, with the rest of the country.
    for (const place of ['a villa in Las Terrenas', 'Bayahibe', 'near Boca Chica', 'Bávaro', 'a condo in Cap Cana', 'between Bávaro and La Romana', 'Santo Domingo', 'Miches', 'Santiago']) {
      expect(zoneFromPlaceText(place), place).toBeNull()
    }
    expect(zoneFromPlaceText('between Sosúa and Cabarete')).toBe('puerto_plata')
    expect(zoneFromPlaceText('')).toBeNull()
    expect(zoneFromPlaceText(null)).toBeNull()
  })
})
