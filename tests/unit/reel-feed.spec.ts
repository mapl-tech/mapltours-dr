import { describe, expect, test, vi } from 'vitest'
import { closeTarget, orderFeed, swapReason, tripDayLabel } from '@/lib/reel-feed'
import { minutesBetween, tourPoint } from '@/lib/drive-times'
import { singleExperiences, slugify } from '@/lib/experiences'

describe('orderFeed', () => {
  const slugs = (list: typeof singleExperiences) => list.map((e) => slugify(e.title))

  test('the requested tour is first and every tour appears once', () => {
    for (const e of singleExperiences) {
      const out = orderFeed(singleExperiences, slugify(e.title))
      expect(out[0]).toBe(e)
      expect(new Set(slugs(out))).toEqual(new Set(slugs(singleExperiences)))
      expect(out).toHaveLength(singleExperiences.length)
    }
  })

  test('the rest run nearest-first from the requested tour', () => {
    const damajagua = 'damajagua-falls-climb-jump-and-slide'
    const out = orderFeed(singleExperiences, damajagua)
    expect(slugify(out[0].title)).toBe(damajagua)
    // Measured as the feed measures: the routed drive between the tours' own sites (lib/drive-times).
    const minutes = out.slice(1).map((e) => minutesBetween(tourPoint(out[0]), tourPoint(e)))
    const known = minutes.filter((m): m is number => m !== null)
    expect(known).toEqual([...known].sort((a, b) => a - b))
    // Unknown drive times trail the known ones.
    const firstNull = minutes.indexOf(null)
    if (firstNull >= 0) expect(minutes.slice(firstNull).every((m) => m === null)).toBe(true)
    // Every tour runs from the town of our tour partner's one region (lib/drive-points), so none is a drive from
    // another, and the tie keeps the catalogue order.
    expect(minutes.every((m) => m === 0)).toBe(true)
    expect(out.slice(1)).toEqual(singleExperiences.filter((e) => e !== out[0]))
  })

  test('nearest first, ties in catalogue order, unknown drives last: on made-up drive times', async () => {
    // No two real tours are a drive apart, so the order is held to made-up
    // drives from Damajagua's site to five other tours' sites: the zip line
    // and lunch day 5 min, the Monkey Park and the city tour with a double ATV
    // 20 min each, and the city tour with lunch and the ATV ride not measured.
    // (The cable car stood where the double ATV is until Dec 12 2026, when the
    // cable car's closure paused it.)
    const from = 'site:104'
    const made: Record<string, number | null> = { 'site:111': 5, 'site:108': 20, 'site:110': 20, 'site:101': null, 'site:103': null }
    vi.resetModules()
    vi.doMock('@/lib/drive-times', async (orig) => ({
      ...(await orig<typeof import('@/lib/drive-times')>()),
      minutesBetween: (a: string | null, b: string | null) => {
        if (a === b) return 0
        const other = a === from ? b : b === from ? a : null
        return other !== null && other in made ? made[other] : null
      },
    }))
    try {
      const { orderFeed: order } = await import('@/lib/reel-feed')
      const list = singleExperiences.filter((e) => [101, 103, 104, 108, 110, 111].includes(e.id))
      expect(list.map((e) => e.id)).toEqual([101, 103, 104, 108, 110, 111])
      expect(order(list, 'damajagua-falls-climb-jump-and-slide').map((e) => e.id)).toEqual([104, 111, 108, 110, 101, 103])
    } finally {
      vi.doUnmock('@/lib/drive-times')
      vi.resetModules()
    }
  })

  test('an unknown slug leaves the catalogue order alone', () => {
    expect(orderFeed(singleExperiences, 'nope')).toBe(singleExperiences)
  })

  test('is deterministic, so the server and the browser agree', () => {
    const a = slugs(orderFeed(singleExperiences, 'atv-trail-ride-in-puerto-plata'))
    const b = slugs(orderFeed([...singleExperiences], 'atv-trail-ride-in-puerto-plata'))
    expect(a).toEqual(b)
  })
})

describe('closeTarget', () => {
  test.each([
    // Landed on the reel (an ad, a shared link): never Back, even after checkout and back.
    ['/experience/damajagua-falls-climb-jump-and-slide', 4, '/explore'],
    ['/experience/atv-trail-ride-in-puerto-plata', 1, '/explore'],
    // Came from inside the site: Back returns them where they were.
    ['/', 3, 'back'],
    ['/explore', 2, 'back'],
    ['/checkout', 5, 'back'],
    // Nothing to go back to.
    ['/', 1, '/explore'],
    [null, 3, '/explore'],
  ] as const)('entry %s, history %i -> %s', (entry, length, want) => {
    expect(closeTarget(entry, length)).toBe(want)
  })
})

describe('tripDayLabel', () => {
  test('names the day in every time zone', () => {
    expect(tripDayLabel('2026-10-16')).toBe('Fri, Oct 16')
    expect(tripDayLabel('2027-03-07')).toBe('Sun, Mar 7')
  })
  test('refuses anything that is not a real date', () => {
    for (const bad of ['', '2027-02-30', '16/10/2026', 'tomorrow']) expect(tripDayLabel(bad)).toBeNull()
  })
})

describe('swapReason', () => {
  test('says how far and what booking it does', () => {
    expect(swapReason({ minutes: 44, nearest: 'Puerto Plata' })).toBe('45 min from Puerto Plata, so it replaces that day.')
  })
  test('says a drive over an hour the way the day total says time', () => {
    expect(swapReason({ minutes: 74, nearest: 'Puerto Plata' })).toBe('1 hr 15 min from Puerto Plata, so it replaces that day.')
    expect(swapReason({ minutes: 193, nearest: 'Mount Isabel de Torres' })).toBe('3 hrs 15 min from Mount Isabel de Torres, so it replaces that day.')
  })
  test('says the day is full when that is why', () => {
    // Two of our partner's tours are never a drive apart: a day refused for its hours names no drive.
    expect(swapReason({ minutes: 0, nearest: 'Puerto Plata', why: 'hours' })).toBe('Your day is full, so this replaces it.')
  })
  test('still explains itself without a drive time', () => {
    expect(swapReason({ minutes: null, nearest: null })).toMatch(/replaces/)
  })
})
