import { TOUR_DESTINATIONS, singleExperiences } from './experiences'
import { filterExperiences } from './explore-search'

/**
 * The home page's "Popular destinations", most popular first, in an endless rail (owner, Dec 6 2026: "make Popular
 * destinations the cities and make it infinite scroll with the most popular first").
 *
 * Since Dec 10 2026 every tour we sell runs from one city: our tour partner, Lasanc Transfers Tours, works the north
 * coast from Puerto Plata. A rail of cities would be one tile, so it is the city and then the places its tours go:
 *  - Puerto Plata, ranked by hotel rooms filled on an average night (rooms times occupancy), SITUR's figures (the
 *    Ministry of Tourism's Sistema de Inteligencia Turística) as Acento reported them on May 6 2026 ("La Altagracia
 *    lidera la oferta hotelera con 54 mil habitaciones, pero La Romana registra la mayor ocupación"): 9,438 rooms at
 *    55.7%, about 5,260 a night;
 *  - then the places, which have no hotel figures of their own, by how many tours their search finds: Damajagua's
 *    waterfalls, then Mount Isabel de Torres (its tile shows only while a tour on sale goes there: both of its
 *    tours rode the cable car, which is closed for a rebuild, so both are paused and the tile is out since
 *    Dec 12 2026).
 * The order is worked out from those figures and counts below, never typed.
 *
 * A tile is shown only with a photo taken there and with tours to find. Its tile opens /explore searching its name
 * (lib/explore-search, the search that page runs), and the count on the tile is what that search finds. A tile never
 * shows somewhere else (lib/images): each photo is one of our tour partner's, taken there and listed against a tour at
 * that place. Sosúa and
 * Cabarete, where many guests stay and every tour picks up, have no photo of their own yet, and the search does not
 * read a tour's pickup line, so they are left out until both exist.
 */

export interface HotelFigures {
  /** Hotel rooms in the destination. */
  rooms: number
  /** Average occupancy, 0 to 1. */
  occupancy: number
}

interface PlaceEntry {
  name: string
  /** The province, as the catalogue writes a tour's (`parish`). */
  province: string
  /** A photo taken there: one of the partner's tour photos from a tour at that place (lib/partner-media.json). */
  image: string
  /** The point a portrait crop keeps (CSS object-position). */
  imagePosition: string
  /** SITUR's figures for the destination, or null where it has none of its own (a sight, not a town). */
  hotels: HotelFigures | null
}

const photo = (page: string, file: string) => `/media/partners/lasanc/${page}/${file}`

/** Where SITUR's figures were read. */
export const POPULARITY_SOURCE = {
  url: 'https://acento.com.do/turismo/la-altagracia-lidera-la-oferta-hotelera-con-54-mil-habitaciones-pero-la-romana-registra-la-mayor-ocupacion-9672736.html',
  published: '2026-05-06',
} as const

const PLACES: PlaceEntry[] = [
  // The whole city along its bay from the top of Mount Isabel de Torres, no one in it (Lasanc's own gallery; listed
  // against tour 102, whose cable car climbs to this view). Since the evening of Dec 12 2026 (owner: "Do we have any better
  // images for Puerto Plata?"); for a few hours before, the painted front of an old-town house (Adobe Stock), and until
  // then the Umbrella Street the culture section now shows. 40% across keeps the city in a phone's 3:4 tile.
  { name: 'Puerto Plata', province: 'Puerto Plata', image: photo('city-tour-cable-car', 'gallery-9e9a0167ec5b.webp'), imagePosition: '40% 50%', hotels: { rooms: 9_438, occupancy: 0.557 } },
  // The first pool at Damajagua, its fall and the stairs and ladders up the canyon (also the share image, lib/images HERO).
  { name: 'Damajagua', province: 'Puerto Plata', image: photo('waterfall-damajagua', '01.webp'), imagePosition: '62% 50%', hotels: null },
  // The Christ statue on the summit. Shown only while a tour on sale goes there (see above).
  { name: 'Mount Isabel de Torres', province: 'Puerto Plata', image: photo('cable-car', '01.webp'), imagePosition: '50% 50%', hotels: null },
]

/** Rooms filled on an average night, or null without figures. */
export function filledRooms(h: HotelFigures | null): number | null {
  return h ? h.rooms * h.occupancy : null
}

export interface PopularCity {
  name: string
  province: string
  image: string
  imagePosition: string
  /** /explore, searching the place's name. */
  href: string
  /** How many tours that search finds. */
  tours: number
  filledRooms: number | null
}

/**
 * The places, most popular first: most rooms filled a night, then those without figures by the tours they find
 * (more first), then in the order listed.
 */
export const POPULAR_CITIES: PopularCity[] = PLACES
  .map((c) => ({
    name: c.name,
    province: c.province,
    image: c.image,
    imagePosition: c.imagePosition,
    href: `/explore?q=${encodeURIComponent(c.name)}`,
    tours: filterExperiences(singleExperiences, { search: c.name }).length,
    filledRooms: filledRooms(c.hotels),
  }))
  .filter((c) => c.tours > 0)
  .sort((a, b) => (b.filledRooms ?? -1) - (a.filledRooms ?? -1) || (a.filledRooms === null && b.filledRooms === null ? b.tours - a.tours : 0))

/** The places as the header search lists them before anything is typed, under "Popular destinations". */
export const CITY_PLACES: { name: string; parish: string }[] = POPULAR_CITIES.map((c) => ({ name: c.name, parish: c.province }))

/**
 * Every place the header search can suggest once words are typed: the places above, then each other place a tour
 * goes, one per name and province, so a place that is also a tour's place is listed once.
 */
export const SEARCH_PLACES: { name: string; parish: string }[] = [
  ...CITY_PLACES,
  ...TOUR_DESTINATIONS
    .filter((d) => !CITY_PLACES.some((c) => c.name === d.name && c.parish === d.parish))
    .map((d) => ({ name: d.name, parish: d.parish })),
]
