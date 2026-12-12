import { describe, test, expect, beforeEach, vi } from 'vitest'
import { PAUSED_TOURS, isTourPaused, pauseNotice } from '@/lib/tour-pause'
import { experiences, singleExperiences, packageExperiences, getExperienceBySlug, getSlug, zonesSold, TOUR_DESTINATIONS } from '@/lib/experiences'
import { priceTourCart, PricingError } from '@/lib/checkout-pricing'
import { useCartStore } from '@/lib/cart'
import { addTourToCart, buildWebMcpTools, type WebMcpActions } from '@/lib/webmcp-tools'
import { bookingLink, parseHandoff } from '@/lib/agent/booking-link'
import { stillBookable } from '@/lib/cart-reminders'
import { DESTINATIONS } from '@/lib/airport-transfers'
import { zoneOfDestination } from '@/lib/tour-zone-of'
import { curateForStay } from '@/lib/tour-upsell'
import { GET as llms } from '@/app/llms.txt/route'
import { GET as llmsFull } from '@/app/llms-full.txt/route'

/**
 * Pausing a tour (lib/tour-pause). Since Dec 12 2026 the Dominican site pauses
 * its two cable car tours (102 and 109: the cable car is closed for a rebuild),
 * which the first test pins. So that every gate below stays tested whatever
 * the shipped list holds, this file also pauses the Cable Car to Mount Isabel
 * de Torres (109) itself, by adding its line to the real list before anything
 * reads it, exactly as a line in PAUSED_TOURS would.
 */
const st = vi.hoisted(() => ({ paused: 109, shipped: null as null | Record<string, string> }))
vi.mock('@/lib/tour-pause', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/tour-pause')>()
  st.shipped = { ...real.PAUSED_TOURS }
  ;(real.PAUSED_TOURS as Record<number, string>)[st.paused] = 'Paused by tests/unit/tour-pause.spec.ts for its own checks.'
  return { ...real }
})

describe('what is paused', () => {
  test('the two cable car tours, on the Dominican site, while the cable car is rebuilt', () => {
    expect(Object.keys(st.shipped ?? {}).map(Number).sort((a, b) => a - b)).toEqual([102, 109])
    for (const why of Object.values(st.shipped ?? {})) expect(why).toMatch(/cable car is closed for rebuilding/)
  })

  test('this file pauses the Cable Car to Mount Isabel de Torres, through the list the site reads', () => {
    expect(isTourPaused(st.paused)).toBe(true)
    expect(experiences.find((e) => e.id === st.paused)?.title).toBe('Cable Car to Mount Isabel de Torres')
  })

  test('only catalogue ids, and nothing else is paused by accident', () => {
    for (const id of Object.keys(PAUSED_TOURS).map(Number)) expect(experiences.some((e) => e.id === id), `tour ${id}`).toBe(true)
    expect(isTourPaused(101)).toBe(false)
    expect(isTourPaused(null)).toBe(false)
    expect(isTourPaused(undefined)).toBe(false)
  })
})

const paused = experiences.filter((e) => isTourPaused(e.id))
/** A tour on sale from the paused one's region: Damajagua Falls: Climb, Jump & Slide (104), around Puerto Plata. */
const ON_SALE = 104
const forEachPaused = (name: string, fn: (exp: (typeof experiences)[number]) => void | Promise<void>) => {
  for (const exp of paused) test(`${name}: ${exp.title}`, () => fn(exp))
}

describe('a paused tour keeps its page and its card, and leaves every list', () => {
  forEachPaused('still in the catalogue and reachable by its link', (exp) => {
    expect(getExperienceBySlug(getSlug(exp))?.id).toBe(exp.id)
  })
  forEachPaused('in no browse list', (exp) => {
    expect(singleExperiences.some((e) => e.id === exp.id)).toBe(false)
    expect(packageExperiences.some((e) => e.id === exp.id)).toBe(false)
    expect(TOUR_DESTINATIONS.reduce((n, d) => n + d.count, 0)).toBe(experiences.length - paused.length)
  })
  test('every tour on sale is still listed', () => {
    for (const e of experiences.filter((x) => !isTourPaused(x.id))) {
      expect(e.kind === 'single' ? singleExperiences : packageExperiences).toContain(e)
    }
  })
})

describe('nobody can book it', () => {
  beforeEach(() => useCartStore.setState({ items: [], stops: [] }))

  forEachPaused('the cart will not take it, alone or in a day\'s place', (exp) => {
    const s = useCartStore.getState()
    s.addItem(exp)
    expect(useCartStore.getState().items).toHaveLength(0)
    expect(s.swapDayFor(exp)).toBeNull()
    expect(useCartStore.getState().items).toHaveLength(0)
  })

  forEachPaused('checkout pricing refuses it, with a sentence the guest can act on', (exp) => {
    const go = () => priceTourCart([{ id: exp.id, travelers: 2, date: '2027-06-15' }], {}, {})
    expect(go).toThrow(PricingError)
    try { go() } catch (e) {
      expect((e as PricingError).code).toBe('paused')
      expect((e as PricingError).detail).toBe(`${exp.title} is not taking bookings right now. Remove it from your trip to book the rest, or write to contact@mapltoursdr.com.`)
    }
    // Beside a tour on sale from the same region too, which prices on its own: the cart is one booking.
    const zone = zonesSold(exp.pricing)[0] ?? null
    expect(() => priceTourCart([{ id: ON_SALE, travelers: 2, date: '2027-06-15' }], {}, { zone })).not.toThrow()
    expect(() => priceTourCart([{ id: ON_SALE, travelers: 2, date: '2027-06-15' }, { id: exp.id, travelers: 2, date: '2027-06-15' }], {}, { zone })).toThrow(/not taking bookings/)
  })
})

describe('agents are told, never handed it', () => {
  const NOW = new Date('2026-11-16T15:00:00Z')
  const actions = (calls: string[] = []): WebMcpActions => ({
    origin: 'https://mapltoursdr.com', now: () => NOW,
    addTransferQuote: () => 'x', updateTransferItem: () => {},
    addTour: (exp) => { calls.push(`addTour:${exp.id}`); return { added: true, replaced: [], sharedWith: [] } },
    navigate: (p) => { calls.push(`navigate:${p}`) },
  })
  const run = async (name: string, input: Record<string, unknown>, calls: string[] = []) =>
    (await buildWebMcpTools(actions(calls)).find((t) => t.name === name)!.execute(input)) as Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

  forEachPaused('list_tours leaves it out, searched for or not', async (exp) => {
    const all = await run('list_tours', {})
    expect(all.count).toBe(experiences.length - paused.length)
    const byName = await run('list_tours', { query: exp.title })
    expect((byName.tours as Array<{ title: string }>).map((t) => t.title)).not.toContain(exp.title)
  })

  /** What a paused tour answers: why (PAUSE_NOTICE), and the tour on sale to offer instead, with its page and price. */
  const pausedAnswer = (exp: (typeof experiences)[number]) => {
    const n = pauseNotice(exp.id)!
    const alt = experiences.find((e) => e.id === n.instead)!
    return {
      error: `${exp.title} is not taking bookings right now. ${n.reason} Offer the traveller ${alt.title} instead (alternatives), or another tour from list_tours.`,
      alternatives: [{ slug: getSlug(alt), title: alt.title, url: `https://mapltoursdr.com/experience/${getSlug(alt)}`, fromPriceUsd: alt.price, priceUnit: expect.stringMatching(/^per person|^up to/) }],
    }
  }

  forEachPaused('get_tour and start_tour_booking answer why, and what to offer instead; nothing is added', async (exp) => {
    const calls: string[] = []
    for (const q of [getSlug(exp), exp.title]) {
      expect(await run('get_tour', { tour: q })).toEqual(pausedAnswer(exp))
      expect(await run('start_tour_booking', { tour: q, guests: 2, date: '2026-12-10' }, calls)).toEqual(pausedAnswer(exp))
    }
    expect(calls).toEqual([])
  })

  test('asked for by what it is ("cable car", "teleférico", "Isabel de Torres"), list_tours says why, and get_tour too', async () => {
    const cableCar = experiences.filter((e) => isTourPaused(e.id) && /cable car/i.test(e.title))
    expect(cableCar.length).toBeGreaterThan(0)
    for (const query of ['cable car', 'teleférico', 'Teleferico', 'Isabel de Torres']) {
      const r = await run('list_tours', { query })
      expect(r.count, query).toBe(0)
      expect(r.notice, query).toMatch(/is not taking bookings right now\.|are not taking bookings right now\./)
      expect(r.notice, query).toContain(pauseNotice(cableCar[0].id)!.reason)
      expect(r.alternatives.map((a: { slug: string }) => a.slug), query).toEqual([getSlug(experiences.find((e) => e.id === pauseNotice(cableCar[0].id)!.instead)!)])
    }
    // A search on sale says nothing of paused tours.
    expect((await run('list_tours', { query: 'waterfall' })).notice).toBeUndefined()
    // get_tour by what it is, not its name: the same reason, never "no tour matches".
    const byWhat = await run('get_tour', { tour: 'cable car' })
    expect(byWhat.error).toContain(pauseNotice(cableCar[0].id)!.reason)
    expect(byWhat.alternatives).toHaveLength(1)
  })

  forEachPaused('a fuzzy search never resolves to it', async (exp) => {
    const r = await run('get_tour', { tour: exp.title.split(' ').slice(0, 2).join(' ') })
    if ('title' in r) expect(r.title).not.toBe(exp.title)
    if (r.matches) expect((r.matches as Array<{ title: string }>).map((m) => m.title)).not.toContain(exp.title)
  })

  forEachPaused('addTourToCart (the tools\' real cart path) refuses it', (exp) => {
    useCartStore.setState({ items: [], stops: [] })
    expect(addTourToCart(useCartStore.getState, exp, 2, '2026-12-10')).toEqual({ added: false, reason: `${exp.title} is not taking bookings right now.` })
    expect(useCartStore.getState().items).toHaveLength(0)
  })

  forEachPaused('a /book link made before the pause opens nothing, says why, and points to the tour on sale instead', (exp) => {
    const link = bookingLink('https://mapltoursdr.com', { kind: 'tour', slug: getSlug(exp), guests: 2, date: '2026-12-10' }, 'claude', 'start_tour_booking')
    const parsed = parseHandoff(new URL(link).searchParams, NOW)
    expect(parsed.ok).toBe(false)
    const n = pauseNotice(exp.id)!
    const alt = experiences.find((e) => e.id === n.instead)!
    expect(parsed).toMatchObject({ reason: `${exp.title} is not taking bookings right now. ${n.reason}`, fallbackPath: `/experience/${getSlug(alt)}`, fallbackLabel: `See the ${alt.title}` })
  })

  forEachPaused('llms.txt and llms-full.txt never list or link it for sale, and say why it is not sold', async (exp) => {
    for (const body of [await (llms() as Response).text(), await (llmsFull() as Response).text()]) {
      expect(body).not.toContain(`/experience/${getSlug(exp)}`)
      // Named once, under "Not sold online", with its reason and the tour on sale instead.
      const notSold = body.slice(body.indexOf('## Not sold online'))
      expect(body.indexOf('## Not sold online')).toBeGreaterThan(-1)
      expect(body.split(exp.title).length - 1).toBe(1)
      expect(notSold).toContain(exp.title)
      expect(notSold).toContain(pauseNotice(exp.id)!.reason)
      expect(body).not.toContain(`[${exp.title}]`)
    }
  })
})

describe('no email offers it', () => {
  forEachPaused('a cart reminder for a cart holding it is not bookable, link or no link', (exp) => {
    const now = Date.parse('2026-11-16T15:00:00Z')
    const b = { booking_type: 'tour', booking_items: [{ experience_id: exp.id, date: '2026-12-10', travelers: 2 }] }
    const link = bookingLink('https://mapltoursdr.com', { kind: 'tour', slug: getSlug(exp), guests: 2, date: '2026-12-10' }, 'mcp', 'reminder_2')
    expect(stillBookable(b, link, now)).toBe(false)
    expect(stillBookable(b, null, now)).toBe(false)
    // The same cart with a tour on sale is.
    expect(stillBookable({ ...b, booking_items: [{ experience_id: ON_SALE, date: '2026-12-10', travelers: 2 }] }, null, now)).toBe(true)
  })

  forEachPaused('the tour email never picks it, even where it would otherwise fit the stay', (exp) => {
    // Ride-card hotels across the region: Playa Dorada, Maimón, Sosúa and Cabarete.
    for (const hotel of ['Barceló Puerto Plata', 'Senator Puerto Plata Spa Resort', 'Casa Marina Beach & Reef', 'Viva Tangerine by Wyndham']) {
      for (const party of [1, 2, 4, 6]) {
        expect(curateForStay(hotel, party).map((p) => p.id)).not.toContain(exp.id)
      }
    }
    // Its long day may keep it out anyway, so the pause is shown on its own:
    // the same tour with a short day is picked when on sale (999), never when
    // paused (its own id).
    const short = { ...exp, fromHotel: undefined, ages: undefined, minGuests: 1 }
    // A hotel in the region the tour picks up in.
    const near = DESTINATIONS.find((d) => d.hotelId && zoneOfDestination(d) === zonesSold(exp.pricing)[0])!.name
    expect(curateForStay(near, 2, [{ ...short, id: 999 }], { youngest: null }).map((p) => p.id)).toContain(999)
    expect(curateForStay(near, 2, [short], { youngest: null }).map((p) => p.id)).not.toContain(exp.id)
  })
})

describe('every paused tour says why and what to book instead (lib/tour-pause PAUSE_NOTICE)', () => {
  test('each paused id has a reason sentence and an alternative that is on sale', async () => {
    const { PAUSED_TOURS, PAUSE_NOTICE, pauseNotice, isTourPaused } = await import('@/lib/tour-pause')
    const { experiences } = await import('@/lib/experiences')
    for (const id of Object.keys(PAUSED_TOURS).map(Number)) {
      const n = pauseNotice(id)
      expect(n, `tour ${id}`).not.toBeNull()
      expect(n!.reason).toMatch(/^[A-Z].*\.$/)
      expect(n!.reason).not.toMatch(/[–—]/)
      expect(isTourPaused(n!.instead), `tour ${id}'s alternative is on sale`).toBe(false)
      expect(experiences.some((e) => e.id === n!.instead), `tour ${id}'s alternative exists`).toBe(true)
    }
    expect(Object.keys(PAUSE_NOTICE).sort()).toEqual(Object.keys(PAUSED_TOURS).sort())
    expect(pauseNotice(106)).toBeNull()
  })
})
