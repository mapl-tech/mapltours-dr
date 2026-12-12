import { describe, test, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { getRouteRegex } from 'next/dist/shared/lib/router/utils/route-regex'
import { getRouteMatcher } from 'next/dist/shared/lib/router/utils/route-matcher'
import { isNotFoundError } from 'next/dist/client/components/not-found'
import {
  DESTINATIONS,
  destinationFromSlug,
  getDestination,
  getTransferPrice,
  resortSlug,
} from '../../lib/airport-transfers'
import { BRAND } from '../../lib/region'

// The quote calculator is a large client component with its own stores; the
// page's own job is resolving the slug and writing the intro, so stub it.
// The props are kept, so the tests can check the page hands it this hotel's own top and details.
const captured = vi.hoisted(() => ({ props: null as null | Record<string, unknown> }))
vi.mock('@/components/transfers/TransfersView', () => ({
  default: (props: Record<string, unknown>) => {
    captured.props = props
    return null
  },
}))
import { HotelDetails, HotelTop } from '../../components/transfers/HotelIntro'
import { hotelIntroFor } from '../../lib/hotel-intro'

import ResortTransferPage, {
  generateMetadata,
  generateStaticParams,
} from '../../app/transfers/[resort]/page'

/**
 * /transfers/[resort] is where the Google Ads final URLs land. Two things
 * must hold: every real resort slug resolves (in the ads' title case and the
 * canonical lower case), and anything else is a 404, never a 500. A crafted
 * `/transfers/%25E0` used to throw URIError, because Next had already decoded
 * the segment once and the helper decoded it a second time.
 */

const BAD_SEGMENTS = ['%E0', '%', '100%', '%zz', '%E0%A4%A']

const matchResort = getRouteMatcher(getRouteRegex('/transfers/[resort]'))

describe('slug resolution', () => {
  test('Next hands the page an already-decoded segment', () => {
    // The premise of the fix: the route matcher decodes, so the page sees
    // "%E0" for the path /transfers/%25E0. Decoding that again is what threw.
    expect(matchResort('/transfers/%25E0')).toEqual({ resort: '%E0' })
    expect(matchResort('/transfers/Pop-Riu-Bachata')).toEqual({ resort: 'Pop-Riu-Bachata' })
  })

  test('every id is plain [a-z0-9-], so a slug never needs a second decode', () => {
    // destinationFromSlug compares the segment as Next hands it over. That is
    // only safe while no id contains a character a browser would percent-encode.
    for (const d of DESTINATIONS) expect(d.id, d.id).toMatch(/^[a-z0-9-]+$/)
  })

  test.each(BAD_SEGMENTS)('a malformed segment %s resolves to nothing instead of throwing', (seg) => {
    expect(() => destinationFromSlug(seg)).not.toThrow()
    expect(destinationFromSlug(seg)).toBeUndefined()
  })

  test('every pre-rendered param resolves, in both casings', () => {
    const params = generateStaticParams()
    expect(params).toHaveLength(DESTINATIONS.length * 2)
    for (const d of DESTINATIONS) {
      expect(destinationFromSlug(d.id)?.id).toBe(d.id)
      expect(destinationFromSlug(resortSlug(d.id))?.id).toBe(d.id)
    }
    for (const p of params) expect(destinationFromSlug(p.resort)).toBeDefined()
  })

  test('any other casing still resolves (dynamicParams stays on for these)', () => {
    const d = DESTINATIONS[0]
    expect(destinationFromSlug(d.id.toUpperCase())?.id).toBe(d.id)
  })

  test('an unknown resort resolves to nothing', () => {
    expect(destinationFromSlug('not-a-real-resort')).toBeUndefined()
    expect(destinationFromSlug('')).toBeUndefined()
  })
})

describe('the page answers a bad slug with a 404', () => {
  test.each(BAD_SEGMENTS)('metadata for %s is the noindex not-found shape', async (seg) => {
    const meta = await generateMetadata({ params: { resort: seg } })
    expect(meta.title).toBe('Transfer not found')
    expect(meta.robots).toEqual({ index: false, follow: false })
  })

  test.each(BAD_SEGMENTS)('rendering %s throws notFound(), not URIError', (seg) => {
    let thrown: unknown
    try {
      ResortTransferPage({ params: { resort: seg } })
    } catch (err) {
      thrown = err
    }
    expect(thrown).toBeDefined()
    expect(thrown).not.toBeInstanceOf(URIError)
    expect(isNotFoundError(thrown)).toBe(true)
  })
})

describe('intro copy', () => {
  // The words a guest reads: the hotel's top (above the quote card) and its details (just under it), Dec 5 2026.
  const strip = (html: string) => html
    .replace(/<script[\s\S]*?<\/script>/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, '&')
  const render = (id: string) => {
    const html = renderToStaticMarkup(ResortTransferPage({ params: { resort: resortSlug(id) } }))
    const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)?.[1] ?? '{}')
    const intro = hotelIntroFor(getDestination(id)!)
    const top = strip(renderToStaticMarkup(<HotelTop hotel={intro} />))
    const details = strip(renderToStaticMarkup(<HotelDetails hotel={intro} trustItems={<></>} />))
    return { top, details, text: `${top} ${details}`, ld, intro, props: captured.props }
  }

  test('the page hands the quote card this hotel\'s own top and details', () => {
    const { intro, props } = render('pop-riu-bachata')
    expect(props?.initialDestinationId).toBe('pop-riu-bachata')
    expect(props?.hotel).toEqual(intro)
  })

  test('one heading, and the fares read as one sentence', () => {
    const d = getDestination('pop-riu-bachata')!
    expect(d.reopens).toBeUndefined()
    const { top } = render(d.id)
    const oneWay = getTransferPrice(d.id, 'one_way')
    const roundTrip = getTransferPrice(d.id, 'round_trip')
    expect(top).toContain(`Puerto Plata Airport (POP) to ${d.name}`)
    expect(top).toContain(
      `Private transfer from Gregorio Luperón International Airport (POP): $${oneWay} one way or $${roundTrip} round trip for the whole vehicle, 1 to 4 guests.`,
    )
    expect(top.trim().split(/\s+/).length).toBeLessThan(50)
  })

  test("each page names its own airport: the same resort from Santo Domingo is another page, at that airport's fare", () => {
    const fromPop = render('pop-riu-bachata')
    const fromSdq = render('sdq-riu-bachata')
    expect(fromPop.top).toContain('Puerto Plata Airport (POP) to Riu Bachata')
    expect(fromSdq.top).toContain('Santo Domingo Airport (SDQ) to Riu Bachata')
    expect(fromSdq.top).toContain(
      `Private transfer from Las Américas International Airport (SDQ): $${getTransferPrice('sdq-riu-bachata', 'one_way')} one way`,
    )
    expect(getTransferPrice('sdq-riu-bachata', 'one_way')!).toBeGreaterThan(getTransferPrice('pop-riu-bachata', 'one_way')!)
    for (const d of DESTINATIONS) expect(render(d.id).text, d.id).not.toMatch(/Jamaica|Sangster|\bMBJ\b|Montego Bay/)
  })

  // Nov 24 2026 (owner): 168 pages promised "we confirm it before you pay" (the guest pays at
  // checkout), and every page said "per vehicle, not per person", true only up to 4 guests.
  test('every page states the party-size rule the card charges, and makes no confirmation promise', () => {
    for (const d of DESTINATIONS) {
      const { text, details } = render(d.id)
      expect(details, d.id).toContain('One fare covers the whole vehicle for 1 to 4 guests. It seats 7, and from 5 guests the fare is per person, never less than the fare for 4.')
      expect(text, d.id).not.toMatch(/confirm it before you pay|not per person|standard zone rate/i)
      for (const trip of ['one_way', 'round_trip'] as const) {
        const p = (n: number) => getTransferPrice(d.id, trip, n)
        for (const n of [2, 3, 4]) expect(p(n), `${d.id} ${trip} ${n}`).toBe(p(1))
        for (const n of [5, 6, 7]) {
          expect(p(n)!, `${d.id} ${trip} ${n}`).toBeGreaterThanOrEqual(p(4)!)
          expect(p(n)!, `${d.id} ${trip} ${n}`).toBeGreaterThanOrEqual(p(n - 1)!)
        }
      }
    }
  })

  test('a reopening still ahead is said above the card, and only then', () => {
    for (const d of DESTINATIONS) {
      const { top, intro } = render(d.id)
      if (intro.reopens) expect(top, d.id).toContain(`This resort reopens ${intro.reopens}.`)
      else expect(top, d.id).not.toContain('reopens')
    }
  })

  test('the details say where the hotel is and how far, once: never "from POP from the airport"', () => {
    // Dec 10 2026: the zone's duration ends with its airport code, and " from the airport" followed it.
    expect(render('pop-casa-marina-beach-and-reef').details).toContain('Casa Marina Beach & Reef is in Puerto Plata: Sosúa, 10–15 min from the airport.')
    expect(render('pop-aparta-hotel-lomar').details).toContain('is in Puerto Plata: Puerto Plata city, about 25 min from the airport.')
    for (const d of DESTINATIONS) {
      const { details } = render(d.id)
      expect(details, d.id).not.toMatch(/from (POP|STI|SDQ|PUJ) from the airport|, About /)
      expect(details.match(/from the airport/g)?.length ?? 0, d.id).toBeLessThanOrEqual(1)
    }
  })

  test('holds for every destination: no stray space before punctuation, no em dash', () => {
    for (const d of DESTINATIONS) {
      const { text } = render(d.id)
      expect(text, d.id).not.toMatch(/\s[,.:]/)
      expect(text, d.id).not.toContain('—')
    }
  })

  test('structured data names the brand the way the rest of the site does', () => {
    const { ld } = render(DESTINATIONS[0].id)
    expect(ld.provider?.name).toBe('MAPL Tours Dominican Republic')
    expect(ld.provider?.name).toBe(BRAND)
  })
})
