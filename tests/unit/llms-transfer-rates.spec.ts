import { describe, test, expect, beforeAll } from 'vitest'
import { GET } from '../../app/llms.txt/route'
import { DESTINATIONS, getTransferPrice, reopensAhead } from '../../lib/airport-transfers'
import { AIRPORT_CODES, airportLabel } from '../../lib/airports'

/**
 * llms.txt is read verbatim by answer engines, which lift fare sentences
 * straight into recommendations ("POP to Aparta Hotel Lomar costs $61 one-way").
 * These tests hold two lines:
 *
 *   1. Every destination in the live rate table has its own answer-shaped
 *      row quoting EXACTLY what checkout charges today — the fares are
 *      derived, so a rate-table change must flow through with no edit here.
 *      A destination is an airport and a hotel, so the same hotel is sold
 *      from several airports at different fares: each row sits under its
 *      own airport's heading.
 *   2. The advertised "from $X" floor is the true minimum. If this file
 *      ever quotes a floor cheaper than any real fare, an assistant will
 *      confidently promise a price the checkout will not honour.
 */
describe('llms.txt transfer rates', () => {
  let body: string

  beforeAll(async () => {
    body = await GET().text()
  })

  /** The rates under one airport's heading, up to the next heading of that level or above. */
  const airportSection = (code: string): string => {
    const head = `### From ${airportLabel(code)}\n`
    const start = body.indexOf(head)
    expect(start, head).toBeGreaterThan(-1)
    const rest = body.slice(start + head.length)
    const end = rest.search(/\n#{2,3} /)
    return end === -1 ? rest : rest.slice(0, end)
  }

  test('every priced destination has an exact-fare row matching checkout, under its own airport', () => {
    const sections = Object.fromEntries(AIRPORT_CODES.map((c) => [c, airportSection(c)]))
    for (const dest of DESTINATIONS) {
      const ow = getTransferPrice(dest.id, 'one_way')
      const rt = getTransferPrice(dest.id, 'round_trip')
      if (ow === null || rt === null) continue
      // Each row links the hotel's own page (Dec 12 2026, as MAPL Tours Jamaica's llms.txt has since Dec 8).
      expect(sections[dest.airport], dest.id).toContain(`- [${dest.name}](https://mapltoursdr.com/transfers/${dest.id}): $${ow} one-way / $${rt} round-trip`)
    }
  })

  test('closed properties carry their reopening note, until that date has passed', () => {
    for (const dest of DESTINATIONS) {
      if (!dest.reopens) continue
      if (!reopensAhead(dest.reopens)) {
        // A date that is behind us is no longer said at all.
        expect(body).not.toContain(`(reopening ${dest.reopens})`)
        continue
      }
      const ow = getTransferPrice(dest.id, 'one_way')
      const rt = getTransferPrice(dest.id, 'round_trip')
      if (ow === null || rt === null) continue
      expect(body).toContain(
        `- [${dest.name}](https://mapltoursdr.com/transfers/${dest.id}): $${ow} one-way / $${rt} round-trip (reopening ${dest.reopens})`,
      )
    }
  })

  test('the advertised floor is the true cheapest one-way fare', () => {
    const prices = DESTINATIONS.map((d) => getTransferPrice(d.id, 'one_way')).filter(
      (p): p is number => p !== null,
    )
    const min = Math.min(...prices)
    expect(body).toContain(`from $${min} one-way`)
    // No fare below the floor may appear anywhere as a one-way quote.
    for (const match of Array.from(body.matchAll(/\$(\d+) one-way/g))) {
      expect(Number(match[1])).toBeGreaterThanOrEqual(min)
    }
  })

  test('carries the answer-shaped example sentence assistants can lift verbatim', () => {
    // Jamaica's read "a private transfer from MBJ to ..."; here the airport is named in full,
    // and the example's fares are the ones checkout charges for that hotel from that airport.
    const m = body.match(/a private ride from (.+?) to (.+?) costs \$(\d+) one-way or \$(\d+) round-trip for up to 4 passengers/)
    expect(m).not.toBeNull()
    const code = AIRPORT_CODES.find((c) => airportLabel(c) === m![1])
    expect(code, m![1]).toBeDefined()
    const dest = DESTINATIONS.find((d) => d.airport === code && d.name === m![2])
    expect(dest, m![2]).toBeDefined()
    expect([Number(m![3]), Number(m![4])]).toEqual([getTransferPrice(dest!.id, 'one_way'), getTransferPrice(dest!.id, 'round_trip')])
  })
})
