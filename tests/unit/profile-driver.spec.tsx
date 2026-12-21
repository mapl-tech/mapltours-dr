import { beforeEach, describe, expect, test, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'

/**
 * The driver on a guest's own account page (Dec 21 2026). The page and the emails promise the driver's details "by email
 * and here", but the route waited for two steps ticked by hand on the dispatch desk, and the desk counts both as done by
 * themselves: no guest ever saw their driver. The name, vehicle and plate show once all four details are on the booking,
 * or once an email or a message has named the driver; the driver's own number only once one of those has given it.
 */
const state = vi.hoisted(() => ({ rows: [] as Array<Record<string, unknown>> }))

vi.mock('@/lib/supabase/server', () => ({
  createClient: () => ({ auth: { getUser: async () => ({ data: { user: { id: 'u1', email: 'ada@example.com', email_confirmed_at: '2026-01-01T00:00:00Z' } } }) } }),
}))
vi.mock('@/lib/supabase/service', () => ({
  createServiceClient: () => ({
    from: () => {
      const chain: Record<string, unknown> = {}
      const self = () => chain
      Object.assign(chain, {
        select: self, in: self, order: self, limit: self, or: self, eq: self, update: self, is: self,
        then: (resolve: (v: unknown) => unknown) => Promise.resolve({ data: state.rows, error: null }).then(resolve),
      })
      return chain
    },
  }),
}))

// The page's own browser client, never used here: the block is drawn from what the route answers.
vi.mock('@/lib/supabase/client', () => ({ createClient: () => ({}) }))

import { GET } from '../../app/api/profile/bookings/route'
import { DriverBlock } from '../../components/ProfileView'
import { DEFAULT_DRIVER } from '../../lib/dispatch'

const DRIVER = { driver_name: 'Luis Rodríguez', driver_phone: '+1 829 555 0100', driver_vehicle: 'Toyota Sienna, white', driver_plate: 'A123456' }
const ride = (over: Record<string, unknown> = {}) => ({
  id: '3f2a9c10-0000-4000-8000-000000000001', created_at: '2026-12-01T12:00:00Z', paid_at: '2026-12-01T12:00:00Z', total_paid: 108, status: 'paid',
  booking_type: 'transfer', email: 'ada@example.com', user_id: 'u1', dispatch: {}, driver_name: null, driver_phone: null, driver_vehicle: null, driver_plate: null,
  booking_items: [{ item_type: 'transfer', hotel: 'Senator Puerto Plata Spa Resort', airport: 'POP', zone: 'POP:maimon', trip_type: 'round_trip', passengers: 2, arrival_at: '2027-01-10T15:00:00+00:00', departure_at: '2027-01-17T11:00:00+00:00' }],
  ...over,
})
type Shown = { name: string; vehicle: string | null; plate: string | null; phone: string | null } | null
const shown = async (row: Record<string, unknown>) => {
  state.rows = [row]
  return ((await (await GET()).json()) as { data: Array<{ driver: Shown }> }).data[0].driver
}

beforeEach(() => { state.rows = [] })

describe('the driver a guest sees on their account page', () => {
  test('nobody, while a detail is missing and nothing has named them to the guest', async () => {
    expect(await shown(ride())).toBeNull()
    for (const missing of Object.keys(DRIVER)) expect(await shown(ride({ ...DRIVER, [missing]: null })), missing).toBeNull()
  })

  test('then the name, the vehicle and the plate, with no hand ticking anything; the number waits for the email that gives it', async () => {
    const before = { name: 'Luis Rodríguez', vehicle: 'Toyota Sienna, white', plate: 'A123456', phone: null }
    expect(await shown(ride(DRIVER))).toEqual(before)
    // Confirming the booking by email names nobody, so it gives no number either.
    expect(await shown(ride({ ...DRIVER, confirmation_email_sent_at: 'x' }))).toEqual(before)
    // Nor does a send that was withheld.
    expect(await shown(ride({ ...DRIVER, dispatch: { dayof_arrival_withheld: 'x' } }))).toEqual(before)
    for (const given of ['dayof_arrival_sent', 'dayof_departure_sent', 'driver_update_arrival_sent', 'driver_update_departure_sent', 'customer_confirmed']) {
      expect(await shown(ride({ ...DRIVER, dispatch: { [given]: 'x' } })), given).toEqual({ ...before, phone: '+1 829 555 0100' })
    }
  })

  test('the default driver, who has no plate until his van is saved: nobody at first, then what the day-of email said', async () => {
    expect(DEFAULT_DRIVER?.driver_plate).toBe('')
    expect(await shown(ride({ ...DEFAULT_DRIVER }))).toBeNull()
    expect(await shown(ride({ ...DEFAULT_DRIVER, dispatch: { dayof_arrival_sent: 'x' } }))).toEqual({
      name: DEFAULT_DRIVER!.driver_name, vehicle: DEFAULT_DRIVER!.driver_vehicle, plate: null, phone: DEFAULT_DRIVER!.driver_phone,
    })
  })

  test('nobody on a refunded booking, whatever was sent before', async () => {
    expect(await shown(ride({ ...DRIVER, status: 'refunded', dispatch: { dayof_arrival_sent: 'x' } }))).toBeNull()
  })
})

describe('what the page says', () => {
  const text = (el: React.ReactElement) => renderToStaticMarkup(el).replace(/<[^>]+>/g, ' ').replace(/&#x27;|’/g, "'").replace(/\s+/g, ' ').trim()

  test('before: a ride promises the email, a tour what the confirmation page promises, because no email names a tour\'s driver', () => {
    expect(text(<DriverBlock driver={null} tour={false} />)).toBe("Your driver's name, vehicle and plate reach you before pickup, by email and here.")
    expect(text(<DriverBlock driver={null} tour />)).toBe('We confirm your driver with you 24 to 48 hours before your tour.')
  })

  test('after: the name, the vehicle and the plate, said to be one, and a number to call only when there is one', () => {
    const full = renderToStaticMarkup(<DriverBlock driver={{ name: 'Luis Rodríguez', vehicle: 'Toyota Sienna, white', plate: 'A123456', phone: '+1 829 555 0100' }} tour={false} />)
    expect(full).toContain('Luis Rodríguez')
    expect(full).toContain('Toyota Sienna, white, plate\u00A0A123456<')
    expect(full).toContain('href="tel:+18295550100"')
    const noPlate = renderToStaticMarkup(<DriverBlock driver={{ name: 'Alfredo', vehicle: 'Air-conditioned minivan', plate: null, phone: null }} tour={false} />)
    expect(noPlate).toContain('Air-conditioned minivan<')
    expect(noPlate).not.toContain('plate')
    expect(noPlate).not.toContain('tel:')
  })
})
