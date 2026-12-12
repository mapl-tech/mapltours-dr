/**
 * The four airports our transport partner (Lasanc Transfers Tours, since Dec
 * 10 2026) meets flights at for a ride to the north coast: Puerto Plata's own,
 * nearest the hotels, then Santiago, Santo Domingo and Punta Cana, in that
 * order of distance. MAPL Tours Jamaica has one airport, Sangster (MBJ), and
 * typed its name wherever a ride is described; here every ride carries its own
 * airport (booking_items.airport, the code), and anything that names it reads
 * it from this table, so a guest landing at Santiago is never told to look for
 * their driver at Puerto Plata.
 *
 * La Romana (LRM) and Samaná (AZS) went with Dominican Airport Transfers on
 * Dec 10 2026: no ride we sell meets a flight there.
 *
 * The names are the airports' own. Pure data: safe in the browser, the
 * server and the emails.
 */
export const AIRPORT_CODES = ['POP', 'STI', 'SDQ', 'PUJ'] as const
export type AirportCode = (typeof AIRPORT_CODES)[number]

export interface Airport {
  code: AirportCode
  /** Its full name, as signs and boarding passes print it. */
  name: string
  /** What a guest calls it: "Puerto Plata airport". */
  short: string
  /** The town it serves, for "near Puerto Plata". */
  city: string
  province: string
  /** The aerodrome's reference point (for structured data; drive times use OpenStreetMap's terminal points). */
  lat: number
  lng: number
}

export const AIRPORTS: Record<AirportCode, Airport> = {
  POP: { code: 'POP', name: 'Gregorio Luperón International Airport', short: 'Puerto Plata airport', city: 'Puerto Plata', province: 'Puerto Plata', lat: 19.7579, lng: -70.57 },
  STI: { code: 'STI', name: 'Cibao International Airport', short: 'Santiago airport', city: 'Santiago', province: 'Santiago', lat: 19.4061, lng: -70.6047 },
  SDQ: { code: 'SDQ', name: 'Las Américas International Airport', short: 'Santo Domingo airport', city: 'Santo Domingo', province: 'Santo Domingo', lat: 18.4297, lng: -69.6689 },
  PUJ: { code: 'PUJ', name: 'Punta Cana International Airport', short: 'Punta Cana airport', city: 'Punta Cana', province: 'La Altagracia', lat: 18.5674, lng: -68.3634 },
}

export function isAirportCode(v: unknown): v is AirportCode {
  return typeof v === 'string' && (AIRPORT_CODES as readonly string[]).includes(v)
}

/** The airport a stored ride names, or null for anything else (an old row, a typo). */
export function airportOf(code: unknown): Airport | null {
  return isAirportCode(code) ? AIRPORTS[code] : null
}

/** "Gregorio Luperón International Airport (POP)": the form a pickup or drop-off line prints. */
export function airportLabel(code: unknown): string {
  const a = airportOf(code)
  return a ? `${a.name} (${a.code})` : 'the airport'
}

/** "Gregorio Luperón International Airport (POP), Puerto Plata": a pickup or drop-off line in an email or a message. */
export function airportLine(code: unknown): string {
  const a = airportOf(code)
  return a ? `${a.name} (${a.code}), ${a.city}` : 'the airport'
}

/** "Gregorio Luperón International Airport (POP), Puerto Plata, Dominican Republic": for a calendar event's location or a map search. */
export function airportPlace(code: unknown): string {
  const a = airportOf(code)
  return a ? `${a.name} (${a.code}), ${a.city}, Dominican Republic` : 'Dominican Republic'
}

/**
 * The airport of a stored ride: its own `airport` column when that names one,
 * else the zone's prefix ("POP:sosua" is Puerto Plata's), which every ride on
 * this site carries. Null for anything else.
 */
export function rideAirport(airport: unknown, zone?: unknown): AirportCode | null {
  if (isAirportCode(airport)) return airport
  const prefix = typeof zone === 'string' ? zone.split(':')[0] : ''
  return isAirportCode(prefix) ? prefix : null
}
