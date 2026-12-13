import { describe, test, expect, vi } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'

// The pages' own views are large client components; these tests read only what the routes say about themselves.
vi.mock('@/components/FeedView', () => ({ default: () => null }))
vi.mock('@/components/ExploreView', () => ({ default: () => null }))
vi.mock('@/components/BlogIndex', () => ({ default: () => null }))
vi.mock('@/components/GiftCardsView', () => ({ default: () => null }))
vi.mock('@/components/ExperienceDetail', () => ({ default: () => null }))
vi.mock('@/components/transfers/TransfersView', () => ({ default: () => null }))
vi.mock('react-dom', async (orig) => ({ ...(await orig<typeof import('react-dom')>()), preload: () => {} }))

import * as route from '../../app/og/[...card]/route'
import { metadata as homeMetadata } from '../../app/page'
import { generateMetadata as exploreMetadata } from '../../app/explore/page'
import { metadata as giftsMetadata } from '../../app/gifts/page'
import { metadata as transfersMetadata } from '../../app/transfers/page'
import { generateMetadata as areaMetadata } from '../../app/transfers/to/[area]/page'
import { generateMetadata as hotelMetadata } from '../../app/transfers/[resort]/page'
import { generateMetadata as tourMetadata } from '../../app/experience/[slug]/page'
import { generateMetadata as postMetadata } from '../../app/blog/[slug]/page'
import { generateMetadata as blogMetadata } from '../../app/blog/page'
import { metadata as aboutMetadata } from '../../app/about/page'
import {
  allCards, areaCard, blogCard, cardAt, cardPath, cardVersion, exploreCard, FOOTER_PARTS, giftsCard, homeCard,
  hotelCard, hotelPageCard, OG_HEIGHT, OG_WIDTH, shareImage, tourCard, transfersCard, type OgCard,
} from '../../lib/og/card-data'
import { cardElement, MAX_CARD_BYTES, renderCardDetailed } from '../../lib/og/render'
import { breakLines, fitTitle, FONT_DIR, fontMetrics, measure, parseMetrics } from '../../lib/og/type'
import { experiences, singleExperiences, slugify } from '../../lib/experiences'
import { isTourPaused } from '../../lib/tour-pause'
import { TRANSFER_AREAS } from '../../lib/transfer-areas'
import { DESTINATIONS } from '../../lib/airport-transfers'
import { isIndexedRidePage } from '../../lib/ride-pages'
import { BLOG_POSTS } from '../../lib/blog'
import { BRAND, SITE_ORIGIN } from '../../lib/region'

/**
 * The share cards (Dec 12 2026; owner: "The social share cards need to be award winning"): one per page, drawn at
 * build time by app/og/[...card]/route.tsx from lib/og/card-data, named by each page's metadata on og:image and
 * twitter:image alike. No prices since Dec 13 2026 (owner: "do not add prices to our social share card").
 */

type Img = { url: string; width?: number; height?: number; alt?: string }
const ogImages = (m: { openGraph?: unknown }) => ((m.openGraph as { images?: Img[] })?.images ?? [])
const xImages = (m: { twitter?: unknown }) => ((m.twitter as { images?: Img[] })?.images ?? [])

/** Every string a card holds, its alt text included (not the photo's file path). */
function cardWords(card: OgCard): string[] {
  const out: string[] = []
  const walk = (v: unknown, key = '') => {
    if (typeof v === 'string') { if (key !== 'src' && key !== 'position') out.push(v) }
    else if (Array.isArray(v)) v.forEach((x) => walk(x))
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, k)
  }
  walk(card)
  return out
}

const onSale = experiences.filter((e) => e.kind === 'single' && !isTourPaused(e.id))
const paused = experiences.filter((e) => isTourPaused(e.id))
const indexedHotels = DESTINATIONS.filter(isIndexedRidePage)

describe('a card for every page type', () => {
  const cards = allCards()

  test('home, explore, gifts and the rides page; each tour on sale, each area, each indexed hotel page and each guide', () => {
    const kinds = (k: string) => cards.filter((c) => c.kind === k).length
    expect(kinds('home') + kinds('explore') + kinds('gifts') + kinds('transfers')).toBe(4)
    expect(kinds('tour')).toBe(onSale.length)
    expect(kinds('tour')).toBe(singleExperiences.length)
    expect(kinds('area')).toBe(TRANSFER_AREAS.length)
    expect(kinds('hotel')).toBe(indexedHotels.length)
    expect(kinds('blog')).toBe(BLOG_POSTS.length)
    // Each path once.
    expect(new Set(cards.map((c) => c.segments.join('/'))).size).toBe(cards.length)
  })

  test('the route builds exactly these cards, and finds each by its path', () => {
    expect(route.dynamic).toBe('force-static')
    expect(route.dynamicParams).toBe(false)
    expect(route.runtime).toBe('nodejs')
    expect(route.generateStaticParams().map((p) => p.card.join('/')).sort()).toEqual(cards.map((c) => c.segments.join('/')).sort())
    for (const c of cards) expect(cardAt(c.segments), c.segments.join('/')).toEqual(c)
  })

  test('a paused tour, a hotel page out of search results and an unknown path have no card', async () => {
    expect(paused.length).toBeGreaterThan(0)
    for (const e of paused) {
      expect(tourCard(e), e.title).toBeNull()
      expect(cardAt(['tour', slugify(e.title)])).toBeNull()
      expect(route.generateStaticParams().some((p) => p.card[1] === slugify(e.title))).toBe(false)
    }
    const outOfSearch = DESTINATIONS.find((d) => !isIndexedRidePage(d))!
    expect(hotelCard(outOfSearch)).toBeNull()
    expect(cardAt(['hotel', outOfSearch.id])).toBeNull()
    for (const segs of [['nope'], ['tour', 'nope'], ['home', 'extra'], ['area'], ['tour', slugify(paused[0].title)]]) {
      const res = await route.GET(new Request('https://x.test/og'), { params: { card: segs } })
      expect(res.status, segs.join('/')).toBe(404)
    }
  })

  test('each card kind resolves through the route as a 1200x630 PNG under 300 KB', async () => {
    const one = (kind: string) => cards.find((c) => c.kind === kind)!
    for (const card of ['home', 'explore', 'gifts', 'transfers', 'tour', 'area', 'hotel', 'blog'].map(one)) {
      const res = await route.GET(new Request(`${SITE_ORIGIN}${cardPath(card)}`), { params: { card: card.segments } })
      const id = card.segments.join('/')
      expect(res.status, id).toBe(200)
      expect(res.headers.get('content-type'), id).toBe('image/png')
      expect(res.headers.get('cache-control'), id).toContain('immutable')
      const body = Buffer.from(await res.arrayBuffer())
      expect(body.length, id).toBeLessThanOrEqual(MAX_CARD_BYTES)
      expect(MAX_CARD_BYTES).toBeLessThan(300 * 1024)
      const meta = await sharp(body).metadata()
      expect([meta.format, meta.width, meta.height], id).toEqual(['png', OG_WIDTH, OG_HEIGHT])
    }
  }, 120_000)

  test('cards drawn at the same time do not leak settings into each other (the build draws many at once)', async () => {
    const card = cards.find((c) => c.kind === 'tour')!
    const alone = (await renderCardDetailed(card, { raw: true, soften: 0 })).png
    const [shown, hidden] = await Promise.all([
      renderCardDetailed(card, { raw: true, soften: 0 }),
      renderCardDetailed(card, { raw: true, soften: 0, hideText: true }),
    ])
    expect(shown.png.equals(alone)).toBe(true)
    expect(hidden.png.equals(alone)).toBe(false)
  }, 60_000)

  test('every card lays out: its words fit their measured lines and their room (a card that cannot throws)', async () => {
    for (const card of cards) await expect(cardElement(card), card.segments.join('/')).resolves.toBeTruthy()
  }, 180_000)
})

describe('each page names its own card on Open Graph and X, with its size and words', () => {
  const expectCard = (m: { openGraph?: unknown; twitter?: unknown }, card: OgCard, id: string) => {
    const want = shareImage(card)
    expect(ogImages(m), id).toEqual([want])
    expect(xImages(m), id).toEqual([want])
    expect(want.url.startsWith(`${SITE_ORIGIN}/og/`), id).toBe(true)
    expect(want).toMatchObject({ width: 1200, height: 630 })
    expect(want.alt.length, id).toBeGreaterThan(20)
  }

  test('home, /explore, /gifts and /transfers', () => {
    expectCard(homeMetadata, homeCard(), '/')
    expectCard(exploreMetadata(), exploreCard(), '/explore')
    expectCard(giftsMetadata, giftsCard(), '/gifts')
    expectCard(transfersMetadata, transfersCard(), '/transfers')
  })

  test('every tour on sale has its card; a paused tour shares the site card, never a card of its own', async () => {
    for (const e of onSale) expectCard(await tourMetadata({ params: { slug: slugify(e.title) } }), tourCard(e)!, e.title)
    for (const e of paused) expectCard(await tourMetadata({ params: { slug: slugify(e.title) } }), homeCard(), e.title)
  })

  test('every area page and every indexed hotel page has its card; the rest share their area\'s or the rides card', async () => {
    for (const a of TRANSFER_AREAS) expectCard(areaMetadata({ params: { area: a.slug } }), areaCard(a), a.slug)
    for (const d of indexedHotels) expectCard(await hotelMetadata({ params: { resort: d.id } }), hotelCard(d)!, d.id)
    for (const d of DESTINATIONS.filter((x) => !isIndexedRidePage(x)).slice(0, 12)) {
      const m = await hotelMetadata({ params: { resort: d.id } })
      expectCard(m, hotelPageCard(d), d.id)
      expect(['area', 'transfers']).toContain(hotelPageCard(d).kind)
    }
  })

  test('every guide has its card; the journal index and a footer page share the site card', () => {
    for (const p of BLOG_POSTS) expectCard(postMetadata({ params: { slug: p.slug } }), blogCard(p), p.slug)
    expectCard(blogMetadata(), homeCard(), '/blog')
    expectCard(aboutMetadata, homeCard(), '/about')
  })
})

describe('what the cards say', () => {
  const cards = allCards()

  test('no card says anything with an em or en dash, names the partner, or shortens the brand', () => {
    for (const card of cards) {
      for (const w of cardWords(card)) {
        expect(w, card.segments.join('/')).not.toMatch(/[–—]/)
        expect(w, card.segments.join('/')).not.toMatch(/lasanc|alfredo/i)
        expect(w, card.segments.join('/')).not.toMatch(/MAPL Tours(?! Dominican Republic)/)
      }
      expect(card.alt, card.segments.join('/')).toContain(BRAND)
    }
    expect(FOOTER_PARTS[0]).toBe('mapltoursdr.com')
  })

  test('no card shows a price, in its words or its alt text (owner, Dec 13 2026: "do not add prices to our social share card")', () => {
    for (const card of cards) {
      for (const w of cardWords(card)) expect(w, card.segments.join('/')).not.toMatch(/\$|\bUSD\b|\bper (person|vehicle|couple|buggy)\b/i)
    }
    // Nor does the drawing print an amount of its own: no dollar sign set before a value, no amount formatted.
    for (const file of ['lib/og/render.tsx', 'lib/og/card-data.ts']) {
      expect(readFileSync(join(process.cwd(), file), 'utf8'), file).not.toMatch(/\$\$\{|toLocaleString\(/)
    }
  })

  test('titles, counts and drives come from the helpers', () => {
    // The card's own drive shapes: one range with "to" ("10 to 40 min", "about 75 min", "3 to 3½ hrs").
    const DRIVE = /^(about )?\d+½?( to \d+½?)? (min|hrs?)$/
    for (const e of onSale) {
      const c = tourCard(e)!
      expect(c.title).toBe(e.title)
      expect(c.note).toBe(e.minGuests && e.minGuests > 1 ? 'For two or more guests' : null)
      expect(c.alt).toContain(e.title)
    }
    for (const a of TRANSFER_AREAS) {
      const c = areaCard(a)
      expect(c.title.startsWith('Puerto Plata Airport to ')).toBe(true)
      // The other airports, nearest first, each with its drive to the area.
      expect(c.airports.map((x) => x.code)).toEqual(['STI', 'SDQ', 'PUJ'])
      for (const x of c.airports) expect(x.drive, `${a.slug} ${x.code}`).toMatch(DRIVE)
    }
    expect(transfersCard().airports.map((a) => a.code)).toEqual(['POP', 'STI', 'SDQ', 'PUJ'])
    for (const r of transfersCard().airports) expect(r.drive, r.code).toMatch(DRIVE)
    expect(exploreCard().title).toBe(`${singleExperiences.length} private tours from Puerto Plata`)
    expect(giftsCard().face).toBe('Any tour or ride')
    // Every guide's card is its photo and search title, the fares guide's too (a fare table until Dec 13 2026).
    for (const p of BLOG_POSTS) expect(blogCard(p).kind, p.slug).toBe('blog')
  })

  test('a card\'s address changes with what it shows (cached cards refresh) and not otherwise', () => {
    const c = tourCard(onSale[0])!
    expect(cardVersion(c)).toBe(cardVersion(tourCard(onSale[0])!))
    expect(cardVersion({ ...c, title: `${c.title} today` })).not.toBe(cardVersion(c))
    expect(cardVersion({ ...c, photo: { ...c.photo, src: '/media/other.webp' } })).not.toBe(cardVersion(c))
    expect(cardPath(c)).toMatch(/^\/og\/tour\/[a-z0-9-]+\?v=[a-z0-9]+$/)
  })
})

describe('the type: committed static DM Sans, measured lines', () => {
  test('three static weights and their licence, read from the repository', () => {
    for (const [file, weight] of [['DMSans-Medium.ttf', 500], ['DMSans-Bold.ttf', 700], ['DMSans-ExtraBold.ttf', 800]] as const) {
      const buf = readFileSync(join(process.cwd(), FONT_DIR, file))
      expect(buf.readUInt32BE(0), file).toBe(0x00010000)
      // No fvar table: a static instance (the renderer reads no variable fonts).
      const tables = Array.from({ length: buf.readUInt16BE(4) }, (_, i) => buf.toString('latin1', 12 + i * 16, 16 + i * 16))
      expect(tables, file).not.toContain('fvar')
      const os2 = buf.readUInt32BE(12 + tables.indexOf('OS/2') * 16 + 8)
      expect(buf.readUInt16BE(os2 + 4), file).toBe(weight)
      expect(parseMetrics(buf).unitsPerEm).toBeGreaterThan(0)
    }
    expect(readFileSync(join(process.cwd(), FONT_DIR, 'OFL.txt'), 'utf8')).toContain('SIL OPEN FONT LICENSE Version 1.1')
    expect(existsSync(join(process.cwd(), FONT_DIR, 'DMSans-Bold.ttf'))).toBe(true)
  })

  test('measuring follows the font: a wider word measures wider, and the accents the cards print have glyphs', () => {
    const style = { size: 60, weight: 700 as const }
    expect(measure('Sosúa', style)).toBeGreaterThan(measure('Sosa', style))
    expect(measure('WWW', style)).toBeGreaterThan(measure('iii', style))
    for (const ch of 'úóíé·½$&') expect(fontMetrics(700).has(ch.codePointAt(0)!), ch).toBe(true)
  })

  test('titles break as phrases: sentences on their own lines, names kept whole, no stray short word', () => {
    const style = { size: 56, weight: 700 as const, tracking: -0.02 }
    const t = fitTitle('Airport to your hotel. Avoid the hassle.', { width: 458, maxLines: 3, min: 38, max: 60, weight: 700, tracking: -0.02 })
    expect(t.lines[t.lines.length - 1]).toBe('Avoid the hassle.')
    const zip = breakLines('Damajagua Falls, Zip Line & Lunch', 458, 3, style)!
    expect(zip.some((l) => l.endsWith('Zip'))).toBe(false)
    const car = fitTitle('Is the Puerto Plata Cable Car Open? The 2028 Rebuild', { width: 458, maxLines: 4, min: 38, max: 64, weight: 700, tracking: -0.02 })
    expect(car.lines[0]).not.toBe('Is')
    expect(car.lines.some((l) => l.endsWith('Puerto'))).toBe(false)
  })
})
