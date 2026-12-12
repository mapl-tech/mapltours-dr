import { describe, test, expect, beforeAll } from 'vitest'
import { GET } from '../../app/llms.txt/route'
import { GET as FULL } from '../../app/llms-full.txt/route'
import { DESTINATIONS, MAX_TRANSFER_PASSENGERS, cheapestFare, getTransferPrice, reopensAhead, type TransferTripType } from '../../lib/airport-transfers'
import { AIRPORT_CODES, AIRPORTS } from '../../lib/airports'
import { OUT_OF_DATE_HOTEL_IDS } from '../../lib/llms-text'

/**
 * llms.txt and llms-full.txt are read verbatim by answer engines, which lift fare sentences straight into
 * recommendations ("POP to Sosúa costs $61 one way"). These tests hold every fare to what checkout charges today,
 * worked here from getTransferPrice, so a rate card change flows through with no edit and a typed or rounded figure
 * fails.
 *
 * Until Dec 12 2026 llms.txt said a round trip saved "about 10% (9% to 12%, by hotel)" (a floating-point floor; it is
 * 10.0% to 11.5% and depends on the airport), put the fare range as "from $61 (Puerto Plata city from POP) up to $550
 * (Puerto Plata city from PUJ)" (read as if the area set the fare), and called parties of 5 to 7 "priced per person"
 * (five pay the 1 to 4 fare). It was 46.8 KB, 208 of its lines hotel rows; those rows now live in llms-full.txt.
 */
const SITE = 'https://mapltoursdr.com'
const usd = (n: number) => `$${n.toLocaleString('en-US')}`
const fare = (id: string, trip: TransferTripType, n = 1) => {
  const p = getTransferPrice(id, trip, n)
  if (p == null) throw new Error(`${id} has no ${trip} fare`)
  return p
}
/** The one fare every row from an airport has for this party (the card prices by airport); a second fails here. */
const airportFare = (code: string, trip: TransferTripType, n: number) => {
  const all = new Set(DESTINATIONS.filter((d) => d.airport === code).map((d) => fare(d.id, trip, n)))
  expect(all.size, `${code} ${trip} ${n}`).toBe(1)
  return Array.from(all)[0]
}

describe('llms.txt and llms-full.txt ride fares', () => {
  let body: string
  let full: string

  beforeAll(async () => {
    body = await GET().text()
    full = await FULL().text()
  })

  test('the fare table is what checkout charges, from every airport, for 1 to 4 and each party to the seats', () => {
    const sizes = Array.from({ length: MAX_TRANSFER_PASSENGERS - 3 }, (_, i) => 4 + i)
    expect(body).toContain(`| From | Trip | 1 to 4 guests | ${sizes.slice(1).map((n) => `${n} guests`).join(' | ')} |`)
    for (const code of AIRPORT_CODES) {
      for (const [trip, label] of [['one_way', 'One way'], ['round_trip', 'Round trip']] as const) {
        const row = `| ${AIRPORTS[code].city} (${code}) | ${label} | ${sizes.map((n) => usd(airportFare(code, trip, n))).join(' | ')} |`
        expect(body, row).toContain(row)
        expect(full, row).toContain(row)
      }
    }
  })

  test('five ride at the 1 to 4 fare and the words say so; no file calls a party "priced per person"', () => {
    for (const d of DESTINATIONS) expect(fare(d.id, 'one_way', 5), d.id).toBe(fare(d.id, 'one_way', 4))
    for (const text of [body, full]) {
      expect(text).toContain(`5 to ${MAX_TRANSFER_PASSENGERS} ride together at a party price (five pay the 1 to 4 fare)`)
      expect(text).toContain(`${MAX_TRANSFER_PASSENGERS + 1} or more are quoted by email`)
      expect(text).not.toMatch(/(5|five) to (7|seven)[^.]*priced per person/i)
    }
    // From POP today: six pay $72 and seven $84 one way (a fifth of the vehicle's rate a head).
    expect([airportFare('POP', 'one_way', 6), airportFare('POP', 'one_way', 7)]).toEqual([72, 84])
  })

  test('the round-trip saving is worked from the two prices, airport by airport, to one decimal', () => {
    const pcts: number[] = []
    for (const code of AIRPORT_CODES) {
      const ow = airportFare(code, 'one_way', 1)
      const rt = airportFare(code, 'round_trip', 1)
      const pct = Math.round((1 - rt / (2 * ow)) * 1000) / 10
      pcts.push(pct)
      expect(body).toContain(`${pct.toFixed(1)}% from ${code} (${usd(rt)} against two one-ways at ${usd(ow)})`)
    }
    // 10.0% to 11.5% today: by airport, never "by hotel", and never the floor that read 9%.
    expect(Math.min(...pcts)).toBeGreaterThanOrEqual(10)
    expect(Math.max(...pcts)).toBeLessThanOrEqual(11.5)
    for (const text of [body, full]) {
      expect(text).not.toMatch(/by hotel|9% to 12%|about 10%/)
    }
  })

  test('the floor is the true cheapest one-way fare, and no fare is tied to an area', () => {
    expect(body).toContain(`from ${usd(cheapestFare('one_way'))} one way`)
    for (const m of Array.from(body.matchAll(/\$(\d[\d,]*) one way/g))) expect(Number(m[1].replace(/,/g, ''))).toBeGreaterThanOrEqual(cheapestFare('one_way'))
    // The fare depends on the airport, so no sentence prices an area against another.
    expect(body).not.toMatch(/up to \$\d+ \(/)
    expect(full).toContain('The fare depends on the airport, not the hotel')
  })

  test('llms-full lists every hotel by area with its page from each airport, the out-of-date Riu names aside', () => {
    for (const d of DESTINATIONS) {
      const listed = !d.hotelId || !OUT_OF_DATE_HOTEL_IDS.has(d.hotelId)
      expect(full.includes(`[from ${d.airport}](${SITE}/transfers/${d.id})`), d.id).toBe(listed)
    }
    // Senator bought and renamed them in 2017 (CLAUDE.md, "Rides"): no assistant is handed a hotel name that is gone.
    for (const name of ['Riu Bachata', 'Riu Mambo', 'Riu Merengue']) {
      expect(body).not.toContain(name)
      expect(full).not.toContain(name)
    }
  })

  test('a hotel listed as closed says so in llms-full, until that date has passed', async () => {
    const row = DESTINATIONS.find((d) => d.id === 'pop-viva-tangerine-by-wyndham')!
    row.reopens = 'Q1 2099'
    try {
      expect(reopensAhead(row.reopens)).toBe('Q1 2099')
      expect(await FULL().text()).toContain(`- ${row.name} (reopening Q1 2099): [from POP](${SITE}/transfers/${row.id})`)
      row.reopens = '2001'
      expect(await FULL().text()).not.toContain('(reopening 2001)')
    } finally {
      delete row.reopens
    }
  })

  test('llms.txt is short: no hotel rows, about a third of its old 46.8 KB', () => {
    expect(Buffer.byteLength(body)).toBeLessThan(20_000)
    expect(body).not.toMatch(/\/transfers\/(pop|sti|sdq|puj)-/)
    expect(body).toContain(`[Everything in full](${SITE}/llms-full.txt)`)
  })
})
