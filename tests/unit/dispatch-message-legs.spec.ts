import { describe, test, expect } from 'vitest'
import { moneyBlock, msgCustomerConfirmation, msgDriverRequest, type Bk } from '../../lib/dispatch'

/**
 * The messages the operator pastes into WhatsApp must describe the ride the
 * guest actually booked.
 *
 * Both builders printed an ARRIVAL block for every transfer ("Pick up: the
 * airport") and only added the DEPARTURE block for a round trip. For a
 * one-way hotel-to-airport ride the driver was told to collect the guest at
 * the airport on a date of "-", the departure never appeared, and the guest's
 * own copy promised a driver "in the airport arrivals area".
 */

// Every ride names its own airport (lib/airports airportPlace): these are Puerto Plata rides.
const AIRPORT = 'Gregorio Luperón International Airport (POP), Puerto Plata, Dominican Republic'

const booking = (item: Record<string, unknown>): Bk => ({
  id: '1a2b3c4d-0000-0000-0000-000000000000',
  first_name: 'Ada',
  last_name: 'Lovelace',
  phone: '+1 555 0100',
  country: 'US',
  subtotal: 100,
  booking_fee: 26,
  total_paid: 126,
  driver_name: 'Rafael Peña',
  driver_phone: '+1 809 555 0142',
  driver_vehicle: 'Toyota Hiace van, white',
  driver_plate: 'A 000142',
  booking_items: [{ hotel: 'Playabachata Resort', airport: 'POP', zone: 'POP:maimon', passengers: 2, price_per_person: 126, ...item }],
})

const departureOnly = booking({
  trip_type: 'one_way', departure_at: '2026-09-20T14:30:00+00:00', departure_flight: 'VS0166',
})
const arrivalOnly = booking({
  trip_type: 'one_way', arrival_at: '2026-09-20T21:05:00+00:00', arrival_flight: 'VS0165',
})
const roundTrip = booking({
  trip_type: 'round_trip',
  arrival_at: '2026-09-20T21:05:00+00:00', arrival_flight: 'VS0165',
  departure_at: '2026-09-27T14:30:00+00:00', departure_flight: 'VS0166',
})

// Recent ICU puts a narrow no-break space before "PM"; read it as a plain space.
const norm = (s: string) => s.replace(/[\u202f\u00a0]/g, ' ')
const driverMsg = (b: Bk) => norm(msgDriverRequest(b, moneyBlock(b, null)))
const customerMsg = (b: Bk) => norm(msgCustomerConfirmation(b))

describe('the driver request', () => {
  test('a hotel-to-airport one-way sends the driver to the hotel, not the airport', () => {
    const m = driverMsg(departureOnly)
    expect(m).toContain('DEPARTURE')
    expect(m).toContain('Pick up: Playabachata Resort')
    expect(m).toContain(`Drop-off: ${AIRPORT}`)
    expect(m).toContain('Date: Sunday, September 20, 2026')
    expect(m).toContain('Hotel pickup: 2:30 PM Dominican Republic time')
    expect(m).toContain('Departure flight: VS0166')
    expect(m).not.toContain('ARRIVAL')
    expect(m).not.toContain('Flight lands')
    expect(m).not.toContain(`Pick up: ${AIRPORT}`)
    expect(m).not.toContain('Date: -')
  })

  test('an airport-to-hotel one-way is unchanged', () => {
    const m = driverMsg(arrivalOnly)
    expect(m).toContain('ARRIVAL')
    expect(m).toContain(`Pick up: ${AIRPORT}`)
    expect(m).toContain('Drop-off: Playabachata Resort')
    expect(m).toContain('Flight lands: 9:05 PM Dominican Republic time (flight VS0165)')
    expect(m).not.toContain('DEPARTURE')
  })

  test('a round trip carries both legs, paid per leg', () => {
    const m = driverMsg(roundTrip)
    expect(m).toContain('ARRIVAL')
    expect(m).toContain('DEPARTURE')
    expect(m).toContain('Hotel pickup: 2:30 PM Dominican Republic time')
    expect(m).toContain('per leg')
  })
})

describe('both messages name the brand in full (owner rule: "MAPL Tours Dominican Republic", never "MAPL Tours" alone)', () => {
  const shapes: Array<[string, Bk]> = [
    ['a hotel-to-airport one-way', departureOnly],
    ['an airport-to-hotel one-way', arrivalOnly],
    ['a round trip', roundTrip],
  ]

  test.each(shapes)('the customer message for %s', (_name, b) => {
    const m = customerMsg(b)
    expect(m).toContain('Your MAPL Tours Dominican Republic airport transfer is confirmed.')
    expect(m).toContain('contact MAPL Tours Dominican Republic at contact@mapltoursdr.com right away.')
    expect(m).not.toMatch(/MAPL Tours(?! Dominican Republic)/)
  })

  test.each(shapes)('the driver request for %s', (_name, b) => {
    expect(driverMsg(b)).not.toMatch(/MAPL Tours(?! Dominican Republic)/)
  })
})

describe('the customer confirmation message', () => {
  test('a hotel-to-airport one-way promises a pickup at the hotel, not a driver in arrivals', () => {
    const m = customerMsg(departureOnly)
    expect(m).toContain('DEPARTURE')
    expect(m).toContain('Pick up: Playabachata Resort')
    expect(m).toContain(`Drop-off: ${AIRPORT}`)
    expect(m).toContain('Hotel pickup: 2:30 PM Dominican Republic time')
    expect(m).toContain('Your driver will pick you up at your hotel and take you to Gregorio Luperón International Airport (POP).')
    expect(m).toContain('If you have any difficulty finding your driver, contact MAPL Tours Dominican Republic at contact@mapltoursdr.com right away.')
    expect(m).toContain('Driver: Rafael Peña')
    expect(m).not.toContain('ARRIVAL')
    expect(m).not.toContain('arrivals area')
    expect(m).not.toContain('clearing customs')
    expect(m).not.toContain('Flight lands')
  })

  test('an airport-to-hotel one-way is unchanged', () => {
    const m = customerMsg(arrivalOnly)
    expect(m).toContain('ARRIVAL')
    // Our ride partner's driver holds a sign with the guest's name (lib/airport-transfers-content: the car
    // may not carry anyone's logo), where MAPL Tours Jamaica's driver held a branded sign.
    expect(m).toContain('Your driver will meet you in the airport arrivals area holding a sign with your name.')
    expect(m).toContain('after clearing customs')
    expect(m).not.toContain('DEPARTURE')
  })

  test('a round trip keeps the arrival promise and lists the departure', () => {
    const m = customerMsg(roundTrip)
    expect(m).toContain('ARRIVAL')
    expect(m).toContain('DEPARTURE')
    expect(m).toContain('Your driver will meet you in the airport arrivals area')
    expect(m).not.toContain('pick you up at your hotel')
  })
})

/**
 * Four airports, not one (lib/airports): a ride's airport is the one it was
 * booked from, read from the stored booking_items.airport, or from the zone
 * ("STI:sosua") when an older row has no airport column. A guest landing at
 * Santo Domingo must never be sent to Puerto Plata's airport.
 */
describe("each message names the ride's own airport", () => {
  test('a Santo Domingo ride names Las Américas, in both messages and both directions', () => {
    const sdq = (item: Record<string, unknown>) => booking({ airport: 'SDQ', zone: 'SDQ:maimon', ...item })
    const arrives = sdq({ trip_type: 'one_way', arrival_at: '2026-09-20T21:05:00+00:00', arrival_flight: 'VS0165' })
    const leaves = sdq({ trip_type: 'one_way', departure_at: '2026-09-20T14:30:00+00:00', departure_flight: 'VS0166' })
    expect(driverMsg(arrives)).toContain('Pick up: Las Américas International Airport (SDQ), Santo Domingo, Dominican Republic')
    expect(customerMsg(arrives)).toContain('Pick up: Las Américas International Airport (SDQ), Santo Domingo, Dominican Republic')
    expect(driverMsg(leaves)).toContain('Drop-off: Las Américas International Airport (SDQ), Santo Domingo, Dominican Republic')
    expect(customerMsg(leaves)).toContain('Your driver will pick you up at your hotel and take you to Las Américas International Airport (SDQ).')
    for (const m of [driverMsg(arrives), customerMsg(arrives), driverMsg(leaves), customerMsg(leaves)]) expect(m).not.toMatch(/Gregorio Luperón|\bPOP\b|Puerto Plata|Sangster|MBJ|Jamaica/)
  })

  test('a stored row without its airport column reads it from its zone', () => {
    const b = booking({ airport: undefined, zone: 'STI:sosua', hotel: 'Casa Marina Beach & Reef', trip_type: 'one_way', arrival_at: '2026-09-20T21:05:00+00:00', arrival_flight: 'VS0165' })
    expect(driverMsg(b)).toContain('Pick up: Cibao International Airport (STI), Santiago, Dominican Republic')
    expect(customerMsg(b)).toContain('Drop-off: Casa Marina Beach & Reef')
  })
})
