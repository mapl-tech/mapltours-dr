import { describe, test, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { DESTINATIONS, groupDestinationsByZone } from '../../lib/airport-transfers'
import { AIRPORTS, AIRPORT_CODES } from '../../lib/airports'
import { SITE_ORIGIN } from '../../lib/region'
import { BLOG_POSTS } from '../../lib/blog'
import { experiences, slugify } from '../../lib/experiences'
import { isTourPaused } from '../../lib/tour-pause'
import { OUTDATED_HOTEL_IDS, isIndexedRidePage } from '../../lib/ride-pages'

// The quote calculator is a large client component with its own stores; these
// tests only need the props each page hands it.
const { seen } = vi.hoisted(() => ({ seen: [] as Array<Record<string, unknown>> }))
vi.mock('@/components/transfers/TransfersView', () => ({
  default: (props: Record<string, unknown>) => {
    seen.push(props)
    return null
  },
}))

import HotelDirectory from '../../components/transfers/HotelDirectory'
import TransfersPage from '../../app/transfers/page'
import ResortTransferPage from '../../app/transfers/[resort]/page'
import sitemap from '../../app/sitemap'

/**
 * Search Console, Nov 24 2026 (MAPL Tours Jamaica): Google had never crawled
 * one of the /transfers/<hotel> pages. Nothing on the site linked to them and
 * Google had not re-read the sitemap since April. /transfers now links every
 * one (HotelDirectory), by the airport the guest lands at and then by area,
 * and the sitemap stopped stamping every page with the build time.
 */

const html = renderToStaticMarkup(<HotelDirectory />)
const hrefs = Array.from(html.matchAll(/href="([^"]+)"/g), (m) => m[1])
const escape = (s: string) => s.replace(/&/g, '&amp;')

describe('/transfers links every hotel page', () => {
  test('one plain link per hotel page, and nothing else', () => {
    expect(hrefs).toHaveLength(DESTINATIONS.length)
    expect(new Set(hrefs).size).toBe(DESTINATIONS.length)
    for (const d of DESTINATIONS) expect(hrefs).toContain(`/transfers/${d.id}`)
  })

  test('every hotel page in the sitemap is one of those links, on this site\'s own address', () => {
    expect(SITE_ORIGIN).toBe('https://mapltoursdr.com')
    const host = SITE_ORIGIN.replace(/[.]/g, '\\.')
    const pages = sitemap()
      .map((e) => e.url)
      .filter((u) => new RegExp(`^${host}/transfers/[^/]+$`).test(u))
    // Dec 12 2026: the indexed ones only (lib/ride-pages): every hotel from Puerto Plata airport but the out-of-date names.
    expect(pages).toHaveLength(DESTINATIONS.filter(isIndexedRidePage).length)
    for (const u of pages) expect(hrefs).toContain(u.replace(SITE_ORIGIN, ''))
  })

  // Dec 11 2026: one closed row per airport, opening to its areas. Until then each airport was a heading over six
  // closed areas, 24 rows that ran to 2,370px on a phone, because every airport serves the same hotels.
  test('one closed row per airport the guest lands at, in the airports\' order, opening to its areas, each with its own rows', () => {
    const groups = groupDestinationsByZone()
    expect(html.match(/<details/g)).toHaveLength(AIRPORT_CODES.length)
    expect(html).not.toMatch(/<details[^>]*\sopen/)
    const rows = html.split('<details').slice(1)
    AIRPORT_CODES.forEach((code, i) => {
      const row = rows[i]
      // The airport is the row's heading, inside its summary, with the number of hotels it serves.
      const summary = /<summary>([\s\S]*?)<\/summary>/.exec(row)?.[1] ?? ''
      expect(summary, code).toMatch(new RegExp(`<h3[^>]*>From ${AIRPORTS[code].name.replace(/[()]/g, '\\$&')} \\(${code}\\)</h3>`))
      const own = groups.filter((g) => g.zone.airport === code)
      expect(own.length, code).toBeGreaterThan(0)
      // A hotel is counted once; each area's "Other hotel or villa" page is not a hotel.
      const hotels = own.flatMap((g) => g.items).filter((d) => !d.id.endsWith('-other')).length
      expect(hotels, code).toBeGreaterThan(0)
      expect(summary, code).toContain(`${hotels} ${hotels === 1 ? 'hotel' : 'hotels'}`)
      // Then its areas, in the card's order, each a heading over exactly that area's rows from this airport.
      const blocks = row.split('<h4').slice(1)
      expect(blocks, code).toHaveLength(own.length)
      own.forEach((g, j) => {
        expect(blocks[j], g.zone.code).toMatch(new RegExp(`^[^>]*>${escape(g.zone.label).replace(/[()]/g, '\\$&')}</h4>`))
        const links = Array.from(blocks[j].matchAll(/href="\/transfers\/([^"]+)"/g), (m) => m[1]).sort()
        expect(links, g.zone.code).toEqual(g.items.map((d) => d.id).sort())
      })
    })
  })

  test('each area reads A to Z, with "Other hotel or villa" last', () => {
    const names = (block: string) => Array.from(block.matchAll(/<a [^>]*>([^<]+)<\/a>/g), (m) => m[1].replace(/&amp;/g, '&').replace(/&#x27;/g, "'"))
    const blocks = html.split('<h4').slice(1)
    expect(blocks).toHaveLength(groupDestinationsByZone().length)
    for (const block of blocks) {
      const list = names(block)
      const others = list.filter((n) => n.startsWith('Other hotel or villa'))
      expect(list.slice(list.length - others.length)).toEqual(others)
      const named = list.slice(0, list.length - others.length)
      expect(named).toEqual([...named].sort((a, b) => a.localeCompare(b, 'en')))
    }
  })

  test('no prefetch: opening an area must not fetch every hotel page in it on a phone', () => {
    // next/link renders a bare <a href>; anything else here would be per-link weight.
    expect(html).not.toMatch(/<a [^>]*(style|data-prefetch)=/)
  })

  test('/transfers asks for the list and a hotel page does not', () => {
    seen.length = 0
    renderToStaticMarkup(<TransfersPage />)
    expect(seen.at(-1)).toMatchObject({ hotelDirectory: true })
    seen.length = 0
    renderToStaticMarkup(<ResortTransferPage params={{ resort: DESTINATIONS[0].id }} />)
    expect(seen.at(-1)?.hotelDirectory).toBeFalsy()
  })
})

describe('the sitemap dates only what has a date of its own', () => {
  test('lastmod on the blog only (each post its own date, the index its newest post\'s), and never the build time', () => {
    const before = Date.now()
    const entries = sitemap()
    const newest = Math.max(...BLOG_POSTS.map((p) => new Date(p.updatedAt ?? p.publishedAt).getTime()))
    for (const e of entries) {
      if (/\/blog(\/[^/]+)?$/.test(e.url)) {
        expect(e.lastModified, e.url).toBeInstanceOf(Date)
        expect((e.lastModified as Date).getTime(), e.url).toBeLessThan(before)
      } else {
        expect(e.lastModified, e.url).toBeUndefined()
      }
    }
    expect((entries.find((e) => e.url === `${SITE_ORIGIN}/blog`)?.lastModified as Date).getTime()).toBe(newest)
  })

  test('each page once, every one on this site\'s own address, only the pages meant for search results', () => {
    const urls = sitemap().map((e) => e.url)
    expect(new Set(urls).size).toBe(urls.length)
    expect(urls.filter((u) => /\/transfers\/[^/]+$/.test(u))).toHaveLength(DESTINATIONS.filter(isIndexedRidePage).length)
    for (const u of urls) expect(u === SITE_ORIGIN || u.startsWith(`${SITE_ORIGIN}/`), u).toBe(true)
  })

  test('every indexed hotel page is a hotel from Puerto Plata airport, and no catch-all, other airport or out-of-date name', () => {
    const urls = new Set(sitemap().map((e) => e.url))
    const indexed = DESTINATIONS.filter((d) => urls.has(`${SITE_ORIGIN}/transfers/${d.id}`))
    expect(indexed.length).toBe(DESTINATIONS.filter((d) => d.airport === 'POP' && !d.id.endsWith('-other')).length - OUTDATED_HOTEL_IDS.size)
    for (const d of indexed) {
      expect(d.airport, d.id).toBe('POP')
      expect(d.id.endsWith('-other'), d.id).toBe(false)
      expect(OUTDATED_HOTEL_IDS.has(d.hotelId ?? ''), d.id).toBe(false)
    }
    for (const id of ['sti-casa-marina-beach-and-reef', 'pop-sosua-other']) {
      expect(urls.has(`${SITE_ORIGIN}/transfers/${id}`), id).toBe(false)
    }
    // The Riu complex's hotels under today's names are in (their old rows left the card on Dec 12 2026).
    for (const id of ['pop-senator-puerto-plata-spa-resort', 'pop-playabachata-resort']) {
      expect(urls.has(`${SITE_ORIGIN}/transfers/${id}`), id).toBe(true)
    }
  })

  test('a paused tour is left out; every tour on sale is in', () => {
    const urls = new Set(sitemap().map((e) => e.url))
    for (const e of experiences) {
      expect(urls.has(`${SITE_ORIGIN}/experience/${slugify(e.title)}`), e.title).toBe(!isTourPaused(e.id))
    }
  })
})
