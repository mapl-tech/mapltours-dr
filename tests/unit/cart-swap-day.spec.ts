import { describe, test, expect, beforeEach } from 'vitest'
import { useCartStore, type FoodStop } from '../../lib/cart'
import { getExperienceBySlug } from '../../lib/experiences'
import { fitTourToDay } from '../../lib/day-route'

/**
 * The cart is one day. A tour that cannot join it (no room left in its eight
 * hours, or more than an hour's drive from every tour in it) used to get a
 * dead grey "Another day" button on the reel. swapDayFor is the honest
 * alternative: this tour in place of that day, keeping the date and party
 * already chosen, with an undo.
 *
 * Here every tour is timed from the town of its one region, Puerto Plata, so
 * no two are a drive apart, and what keeps a tour out of a Dominican day is
 * its hours: a 5-hour day has no room for a 4-hour tour.
 */
// 5 hrs, hotel to hotel. (The city tour with the cable car until Dec 12 2026, when the cable car's closure paused it.)
const longDay = getExperienceBySlug('puerto-plata-city-tour-zip-line')!
// 4 hrs, from the same region.
const damajagua = getExperienceBySlug('damajagua-falls-climb-jump-and-slide')!
const s = () => useCartStore.getState()

const lunch: FoodStop = {
  name: 'Test lunch stop',
  town: 'Puerto Plata',
  parish: 'Puerto Plata',
  knownFor: 'fish and coconut rice',
  image: '/x.webp',
  mapsQuery: 'Puerto Plata',
  afterId: longDay.id,
}

describe('swapping the day for a tour that cannot join it', () => {
  beforeEach(() => s().clearCart())

  test('the pair is one the add refuses, so the swap is the only way to book it', () => {
    s().addItem(longDay)
    const fit = fitTourToDay(damajagua, { items: s().items, stops: s().stops })
    expect(fit.allowed).toBe(false)
    expect(fit.why).toBe('hours')
    s().addItem(damajagua)
    expect(s().items.map((i) => i.id)).toEqual([longDay.id])
  })

  test('replaces the day, keeps its date and party, and names the stops that left', () => {
    s().addItem(longDay)
    s().updateDate(longDay.id, '2027-03-09')
    s().updateTravelers(longDay.id, 3)
    useCartStore.setState({ stops: [lunch] })
    const snapshot = s().swapDayFor(damajagua)
    expect(snapshot).not.toBeNull()
    expect(s().items).toHaveLength(1)
    expect(s().items[0].id).toBe(damajagua.id)
    expect(s().items[0].date).toBe('2027-03-09')
    expect(s().items[0].travelers).toBe(3)
    expect(s().stops).toEqual([])
    expect(s().droppedStops).toEqual(['Test lunch stop'])
  })

  test('undo puts back exactly the day it replaced', () => {
    s().addItem(longDay)
    s().updateTravelers(longDay.id, 2)
    useCartStore.setState({ stops: [lunch] })
    const before = { items: s().items, stops: s().stops }
    const snapshot = s().swapDayFor(damajagua)!
    s().restoreDay(snapshot)
    expect(s().items).toEqual(before.items)
    expect(s().stops).toEqual(before.stops)
    expect(s().droppedStops).toEqual([])
  })

  test('a tour already in the cart is not swapped and nothing changes', () => {
    s().addItem(longDay)
    const before = s().items
    expect(s().swapDayFor(longDay)).toBeNull()
    expect(s().items).toBe(before)
  })

  test('into an empty cart it books the tour with the first-tour defaults', () => {
    const snapshot = s().swapDayFor(damajagua)
    expect(snapshot).toEqual({ items: [], stops: [] })
    expect(s().items).toHaveLength(1)
    expect(s().items[0].travelers).toBe(1)
    expect(s().items[0].date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})
