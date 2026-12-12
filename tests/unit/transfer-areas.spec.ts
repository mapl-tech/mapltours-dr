import { describe, expect, test } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { DESTINATIONS, ZONES, getTransferPrice } from '@/lib/airport-transfers'
import { TRANSFER_FAQS } from '@/lib/airport-transfers-content'
import { AIRPORT_CODES } from '@/lib/airports'
import { hotelIntroFor } from '@/lib/hotel-intro'
import {
  AREA_GENERAL_FAQS,
  HOME_AIRPORT,
  TRANSFER_AREAS,
  areaAirports,
  areaBySlug,
  areaFaqs,
  areaFares,
  areaHeading,
  areaHotels,
  areaLinks,
  areaName,
  areaOf,
  areaPath,
  areaUsualFare,
  areaZone,
  driveShort,
  driveWords,
  faqsFor,
  fareWords,
} from '@/lib/transfer-areas'
import { GET as llms } from '@/app/llms.txt/route'
import { GET as llmsFull } from '@/app/llms-full.txt/route'
import { OUT_OF_DATE_HOTEL_IDS } from '@/lib/llms-text'
import sitemap from '@/app/sitemap'

/**
 * The area pages (/transfers/to/<area>, Dec 12 2026, ported from MAPL Tours Jamaica's town pages): every figure on them
 * is the ride card's, every hotel links its own page from the airport the guest picks, and the rides page, the hotel
 * pages, the sitemap and llms.txt link them.
 */
const src = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const cardAreas = Array.from(new Set(Object.values(ZONES).filter((z) => z.airport === HOME_AIRPORT).map((z) => z.area)))

describe('the areas are the ride card\'s', () => {
  test('one page per area the card sells from POP, west to east, nothing more', () => {
    expect(TRANSFER_AREAS.map((a) => a.slug).sort()).toEqual([...cardAreas].sort())
    expect(TRANSFER_AREAS.map((a) => a.slug)).toEqual(['maimon', 'cofresi', 'puerto-plata', 'playa-dorada', 'sosua', 'cabarete'])
  })

  test('each area is sold from every airport, and from each with the same hotels', () => {
    for (const a of TRANSFER_AREAS) {
      const home = areaHotels(a).map((h) => h.key).sort()
      for (const code of AIRPORT_CODES) {
        expect(areaZone(a, code), `${code}:${a.slug}`).not.toBeNull()
        // The hotel list rewrites each row's link to `${code}-${key}`: that row must exist on the card.
        expect(areaHotels(a, code).map((h) => h.key).sort(), `${code}:${a.slug}`).toEqual(home)
        for (const key of home) expect(DESTINATIONS.some((d) => d.id === `${code.toLowerCase()}-${key}`), `${code.toLowerCase()}-${key}`).toBe(true)
      }
    }
  })

  test('names, headings, paths and slugs are read, not typed', () => {
    for (const a of TRANSFER_AREAS) {
      expect(areaName(a)).toBe(ZONES[`POP:${a.slug}` as keyof typeof ZONES].label)
      expect(areaHeading(a)).toBe(`Puerto Plata airport to ${areaName(a)}`)
      expect(areaPath(a)).toBe(`/transfers/to/${a.slug}`)
      expect(areaBySlug(a.slug)).toBe(a)
      expect(areaBySlug(a.slug.toUpperCase())).toBeUndefined()
      expect(a.title).toMatch(/^Puerto Plata Airport to .+ Transfers$/)
      expect(`${a.title} | MAPL Tours Dominican Republic`.length).toBeLessThanOrEqual(90)
    }
  })

  test('every fare is getTransferPrice\'s, and the hotels come A to Z with the "other" row last', () => {
    for (const a of TRANSFER_AREAS) {
      const hs = areaHotels(a)
      expect(hs.at(-1)!.other).toBe(true)
      expect(hs.filter((h) => h.other)).toHaveLength(1)
      const named = hs.filter((h) => !h.other).map((h) => h.name)
      expect(named).toEqual([...named].sort((x, y) => x.localeCompare(y, 'en')))
      for (const h of hs) {
        expect(h.oneWayUsd).toBe(getTransferPrice(h.id, 'one_way'))
        expect(h.roundTripUsd).toBe(getTransferPrice(h.id, 'round_trip'))
      }
      const f = areaFares(a)
      expect(f.oneWay.min).toBe(Math.min(...hs.map((h) => h.oneWayUsd)))
      expect(areaUsualFare(a).of).toBe(hs.length - 1)
    }
  })

  test('the drive reads every duration the card uses, in both forms', () => {
    for (const z of Object.values(ZONES)) {
      expect(driveShort(z)).not.toMatch(/from [A-Z]{3}/)
      expect(driveWords(z)).toMatch(/^about \d+½?( to \d+½?)? (minutes|hours)$/)
    }
  })

  test('the airports come nearest first, POP leading', () => {
    for (const a of TRANSFER_AREAS) {
      const xs = areaAirports(a)
      expect(xs.map((x) => x.code)[0]).toBe('POP')
      expect(xs.map((x) => x.driveMaxMin)).toEqual([...xs.map((x) => x.driveMaxMin)].sort((p, q) => p - q))
    }
  })

  test('the answers are the area\'s own, from the card, then the rides\' general ones', () => {
    for (const a of TRANSFER_AREAS) {
      const own = areaFaqs(a)
      const f = areaFares(a)
      expect(own[0].a).toContain(`${fareWords(f.oneWay)} one way or ${fareWords(f.roundTrip)} round trip`)
      expect(own[1].a).toContain(driveWords(areaZone(a, HOME_AIRPORT)!))
      for (const o of areaAirports(a).filter((x) => x.code !== 'POP')) expect(own[2].a).toContain(`from ${o.city} (${o.code}), ${fareWords(o.oneWay)} one way`)
      expect(faqsFor(a).slice(own.length).map((x) => x.q)).toEqual(AREA_GENERAL_FAQS)
    }
    for (const q of AREA_GENERAL_FAQS) expect(TRANSFER_FAQS.some((f) => f.q === q), q).toBe(true)
  })
})

describe('the area pages are linked from everywhere a traveller or a crawler looks', () => {
  test('every hotel page links its own area', () => {
    for (const d of DESTINATIONS) {
      const a = areaOf(d)
      expect(a, d.id).not.toBeNull()
      expect(hotelIntroFor(d).area).toEqual({ name: areaName(a!), href: areaPath(a!) })
    }
  })

  test('the rides page lists every area with its lowest fare from POP', () => {
    expect(areaLinks().map((l) => l.href)).toEqual(TRANSFER_AREAS.map(areaPath))
    for (const l of areaLinks()) expect(l.fromUsd).toBeGreaterThan(0)
    expect(src('app/transfers/page.tsx')).toContain('areas={areaLinks()}')
    expect(src('components/transfers/HotelDirectory.tsx')).toContain('By area, from Puerto Plata airport')
  })

  test('the sitemap lists every area page', () => {
    const urls = sitemap().map((u) => u.url)
    for (const a of TRANSFER_AREAS) expect(urls).toContain(`https://mapltoursdr.com${areaPath(a)}`)
  })

  test('llms.txt has an area section; llms-full.txt links every hotel row to its own page', async () => {
    // Since Dec 12 2026 llms.txt names each area once (its page, hotels and drives) and the hotel rows are in
    // llms-full.txt, each area under its own heading, every hotel with its page from each airport.
    const body = await llms().text()
    const full = await llmsFull().text()
    expect(body).toContain('## The six areas')
    for (const a of TRANSFER_AREAS) {
      expect(body).toContain(`- [${areaName(a)}](https://mapltoursdr.com${areaPath(a)}): `)
      expect(full).toContain(`### [${areaName(a)}](https://mapltoursdr.com${areaPath(a)})`)
    }
    for (const d of DESTINATIONS) {
      if (getTransferPrice(d.id, 'one_way') == null) continue
      // The three Riu names at Maimón are out of date (CLAUDE.md, "Rides") and named nowhere written for assistants.
      if (d.hotelId && OUT_OF_DATE_HOTEL_IDS.has(d.hotelId)) continue
      expect(full, d.id).toContain(`[from ${d.airport}](https://mapltoursdr.com/transfers/${d.id})`)
    }
  })

  test('/transfers/to alone goes to /transfers, and an area page books nothing itself', () => {
    expect(src('app/transfers/to/page.tsx')).toContain("permanentRedirect('/transfers')")
    const page = src('app/transfers/to/[area]/page.tsx')
    expect(page).toContain('export const dynamicParams = false')
    expect(page).not.toMatch(/checkout|stripe|addQuote/i)
  })
})
