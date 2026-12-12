/**
 * Pickup zones for tours, one per region our tour partner runs from. Our tour
 * partner since Dec 10 2026, Lasanc Transfers Tours, runs every tour from
 * Puerto Plata and picks guests up at hotels from Maimón and Cofresí in the
 * west to Sosúa and Cabarete in the east, at Gregorio Luperón airport and at
 * the Amber Cove and Taino Bay cruise terminals: one region. So each tour's
 * rate card lists that one zone (a card priced by area, lib/tour-rates kindOf
 * 'area_person' or 'area'), and a guest staying anywhere else is told where the
 * tour IS booked from and offered a price by email, exactly as MAPL Tours
 * Jamaica does for an area a tour is not sold in.
 *
 * Which hotel areas the zone covers is Lasanc's own word: the zones of its
 * transfer quote tool and its pickup lines (docs/partners/lasanc-site.json,
 * read Dec 10 2026). A place outside them gets no zone, and no tour is sold
 * online from there.
 *
 * Runners Adventures' five regions (Punta Cana, La Romana, Juan Dolio, Samaná,
 * Puerto Plata) went with its tours on Dec 10 2026.
 */
export const TOUR_ZONES = ['puerto_plata'] as const

export type TourZone = (typeof TOUR_ZONES)[number]

/** How guests read each zone. "&" as the ride areas write it. */
export const TOUR_ZONE_LABEL: Record<TourZone, string> = {
  puerto_plata: 'Puerto Plata, Sosúa & Cabarete',
}

export function isTourZone(v: unknown): v is TourZone {
  return typeof v === 'string' && (TOUR_ZONES as readonly string[]).includes(v)
}

/**
 * The tour zone of each ride area (lib/airport-transfers AREAS, from
 * docs/partners/dr-transfer-areas.json): every area of the north coast Lasanc
 * picks up in. An area left out is in no zone.
 */
export const TOUR_ZONE_OF_AREA: Readonly<Record<string, TourZone>> = {
  'puerto-plata': 'puerto_plata',
  'playa-dorada': 'puerto_plata',
  cofresi: 'puerto_plata',
  maimon: 'puerto_plata',
  sosua: 'puerto_plata',
  cabarete: 'puerto_plata',
}
