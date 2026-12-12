import { describe, test, expect, vi } from 'vitest'
import { render } from '@react-email/render'
import BookingConfirmed from '@/emails/BookingConfirmed'
import { experiences, tourPrice } from '@/lib/experiences'

/**
 * The tour confirmation's line caption. A tour sold at one price for the party
 * must never print a per-person price: the stored per-head figure is only the
 * total divided by the heads, and "3 travelers · $42.67 each" beside a $128.00
 * total is a price nobody was charged (found Nov 13 2026).
 *
 * Lasanc Transfers Tours prices three of its tours for the party (the first
 * test pins which), each by its one pickup region. A group tour with one price
 * from everywhere has no Lasanc tour, so it is this file's own, added to the
 * catalogue the email reads: id 901.
 */
vi.mock('@/lib/catalogue', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/catalogue')>()
  const base = real.CATALOG.find((e) => e.id === 103)!
  return {
    ...real,
    CATALOG: [
      ...real.CATALOG,
      // One price for the group from everywhere: $360 for 1 to 4.
      { ...base, id: 901, title: 'Test tour for the group', pricing: { mode: 'group', baseRate: 360, tierMax: 4, extraPerPerson: 100 } },
    ],
  }
})

const text = async (el: React.ReactElement) => (await render(el, { plainText: true })).replace(/\s+/g, ' ')
const base = { bookingRef: 'MAPL-TEST0001', firstName: 'Alex', lastName: 'Morgan', email: 'alex.morgan@example.com', phone: null, pickup: 'Casa Marina Beach & Reef', dropoff: 'Casa Marina Beach & Reef', currency: 'USD' }
const line = (id: number, travelers: number, total: number) => {
  const e = experiences.find((x) => x.id === id)!
  return { experienceId: id, title: e.title, destination: e.destination, date: '2026-12-05', travelers, pricePerPerson: Math.round((total / travelers) * 100) / 100, linePrice: total }
}

describe('the tour confirmation never invents a per-person price', () => {
  test('Lasanc prices three tours for the party, each by its one pickup region; the rest per person', async () => {
    const { CATALOG } = await vi.importActual<typeof import('@/lib/catalogue')>('@/lib/catalogue')
    expect(CATALOG.length).toBeGreaterThan(0)
    // The buggy for two and the two Damajagua days for a couple.
    const party = CATALOG.filter((e) => e.pricing.mode !== 'per_person')
    expect(party.map((e) => e.id)).toEqual([105, 112, 113])
    for (const e of party) expect(Object.keys(e.pricing.zoneRates ?? {}), e.title).toEqual(['puerto_plata'])
  })

  test('a flat group tour (3 guests): the party and the total, no "each"', async () => {
    const group = experiences.find((e) => e.id === 901)!
    expect(group.pricing.mode).toBe('group')
    const total = tourPrice(group.pricing, 3)
    const t = await text(BookingConfirmed({ ...base, totalPaid: total, items: [line(901, 3, total)] }))
    expect(t).toContain('3 travelers')
    expect(t).not.toMatch(/ each/)
    expect(t).toContain(`$${total.toFixed(2)}`)
  })

  test('a per-person tour that multiplies back (Monkey Park & Plantation, 2 guests at $78): "each" is the real price', async () => {
    const monkeyPark = experiences.find((e) => e.id === 108)!
    expect(monkeyPark.pricing.mode).toBe('per_person')
    // 2 x $65 = $130: ($130 x 1.15 + $0.30) / 0.963 = 155.56, so $156, which is $78 each.
    const total = tourPrice(monkeyPark.pricing, 2, 'puerto_plata')
    expect(total).toBe(156)
    const t = await text(BookingConfirmed({ ...base, totalPaid: total, items: [line(108, 2, total)] }))
    expect(t).toContain('2 travelers · $78.00 each')
    expect(t).toContain('$156.00')
  })

  test('a tour priced by pickup area for the group (2 guests): no "each" even though it divides evenly', async () => {
    // The Countryside Buggy Ride for Two, $150 for 1 or 2 from Puerto Plata, Sosúa & Cabarete:
    // ($150 x 1.15 + $0.30) / 0.963 = 179.44, so $180, which would read $90 a head.
    const buggy = experiences.find((e) => e.id === 105)!
    expect(buggy.pricing.mode).toBe('group')
    expect(tourPrice(buggy.pricing, 2, 'puerto_plata')).toBe(180)
    const t = await text(BookingConfirmed({ ...base, totalPaid: 180, items: [line(105, 2, 180)] }))
    expect(t).toContain('2 travelers')
    expect(t).not.toMatch(/ each/)
  })

  test('a per-person tour says its per-person price when it multiplies back exactly', async () => {
    const damajagua = experiences.find((e) => e.id === 104)!
    expect(damajagua.pricing.mode).toBe('per_person')
    // Damajagua Falls: Climb, Jump & Slide, $55 a person, 2 guests: ($110 x 1.15 + $0.30) / 0.963 = 131.67, so $132: $66 each.
    expect(tourPrice(damajagua.pricing, 2, 'puerto_plata')).toBe(132)
    const t = await text(BookingConfirmed({ ...base, totalPaid: 132, items: [line(104, 2, 132)] }))
    expect(t).toContain('2 travelers · $66.00 each')
  })

  test('a per-person tour whose total does not divide evenly prints no per-person price', async () => {
    // The ATV Trail Ride in Puerto Plata, $90 a person, 3 guests: ($270 x 1.15 + $0.30) / 0.963 = 322.74, so $323,
    // which is $107.666... each.
    const atv = experiences.find((e) => e.id === 103)!
    expect(atv.pricing.mode).toBe('per_person')
    expect(tourPrice(atv.pricing, 3, 'puerto_plata')).toBe(323)
    const t = await text(BookingConfirmed({ ...base, totalPaid: 323, items: [line(103, 3, 323)] }))
    expect(t).toContain('3 travelers')
    expect(t).not.toMatch(/ each/)
  })

  test('a line with no tour id (an older caller) prints no per-person price', async () => {
    const t = await text(BookingConfirmed({ ...base, totalPaid: 132, items: [{ title: 'Damajagua Falls: Climb, Jump & Slide', destination: 'Damajagua', date: '2026-12-05', travelers: 2, pricePerPerson: 66, linePrice: 132 }] }))
    expect(t).not.toMatch(/ each/)
  })
})
