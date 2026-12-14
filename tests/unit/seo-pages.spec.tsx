import { describe, test, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'

// The pages' own views are large client components; these tests read what the routes say about themselves.
vi.mock('@/components/FeedView', () => ({ default: () => null }))
vi.mock('@/components/ExploreView', () => ({ default: () => null }))
vi.mock('@/components/BlogIndex', () => ({ default: () => null }))
vi.mock('@/components/transfers/TransfersView', () => ({ default: () => null }))

import Home, { metadata as homeMetadata } from '../../app/page'
import { generateMetadata as exploreMetadata } from '../../app/explore/page'
import TransfersPage, { metadata as transfersMetadata } from '../../app/transfers/page'
import { generateMetadata as areaMetadata } from '../../app/transfers/to/[area]/page'
import BlogPage, { generateMetadata as blogMetadata } from '../../app/blog/page'
import { generateMetadata as postMetadata } from '../../app/blog/[slug]/page'
import { BRAND, GOOGLE_BUSINESS_PROFILE, SITE_ORIGIN, SOCIAL_PLATFORM_HOMES, TRIPADVISOR_LISTING } from '../../lib/region'
import { cheapestFare, DESTINATIONS, getTransferPrice } from '../../lib/airport-transfers'
import { singleExperiences } from '../../lib/experiences'
import { BLOG_POSTS, blockStrings } from '../../lib/blog'
import { TRANSFER_AREAS, areaFares, areaPath, areaZone, driveWords } from '../../lib/transfer-areas'
import { absoluteUrl, canonicalUrl, pageMetadata, TITLE_SUFFIX } from '../../lib/page-metadata'
import { exploreCard, homeCard, shareImage } from '../../lib/og/card-data'
import { BLOG_NAME, BLOG_TITLE, DESCRIPTION_MAX, EXPLORE_TITLE, HOME_TITLE, TITLE_MAX, lowestTourPrice } from '../../lib/seo-copy'
import { ORGANIZATION_ID, WEBSITE_ID } from '../../lib/structured-data'
import { FEATURED_TOURS, organizationJsonLd, priceSpan } from '../../lib/organization-ld'
import { tourPriceFacts } from '../../lib/tour-facts'

const ldOf = (html: string) => Array.from(html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g), (m) => JSON.parse(m[1]))

describe('lib/page-metadata: one page\'s head, the same on every card', () => {
  test('title, description, canonical, Open Graph and X card from one title and one description', () => {
    const m = pageMetadata({ title: 'A page', description: 'What it is.', path: '/a', image: { url: '/media/a.webp', width: 10, height: 5, alt: 'A' } })
    expect(m.title).toBe('A page')
    expect(m.alternates?.canonical).toBe(`${SITE_ORIGIN}/a`)
    expect(m.openGraph).toMatchObject({ type: 'website', url: `${SITE_ORIGIN}/a`, title: 'A page', description: 'What it is.', siteName: BRAND, locale: 'en_US' })
    expect((m.openGraph as { images: unknown[] }).images).toEqual([{ url: `${SITE_ORIGIN}/media/a.webp`, width: 10, height: 5, alt: 'A' }])
    expect(m.twitter).toMatchObject({ card: 'summary_large_image', title: 'A page', description: 'What it is.' })
    expect(m.robots).toBeUndefined()
  })

  test('without an image the site\'s own card is written, on Open Graph and X alike; noindex keeps links followed', () => {
    const m = pageMetadata({ title: { absolute: 'Whole title' }, description: 'D.', path: '/', noindex: true })
    // A page that set its own openGraph without an image went out with none (Next applies a folder's opengraph-image
    // only to a page that names no image): the footer pages unfurled bare until Dec 12 2026.
    const site = shareImage(homeCard())
    expect((m.openGraph as { images: unknown[] }).images).toEqual([site])
    expect((m.twitter as { images: unknown[] }).images).toEqual([site])
    expect(m.openGraph?.title).toBe('Whole title')
    expect(m.alternates?.canonical).toBe(SITE_ORIGIN)
    expect(m.robots).toMatchObject({ index: false, follow: true })
  })

  test('addresses are absolute on this site\'s own host', () => {
    expect(absoluteUrl('https://x.test/a')).toBe('https://x.test/a')
    expect(absoluteUrl('/og/home?v=1')).toBe(`${SITE_ORIGIN}/og/home?v=1`)
    expect(canonicalUrl('')).toBe(SITE_ORIGIN)
    expect(TITLE_SUFFIX).toBe(` | ${BRAND}`)
  })
})

describe('the main pages\' titles and descriptions: searched words first, every number worked out', () => {
  const pages = async () => [
    { path: '/', meta: homeMetadata },
    { path: '/explore', meta: exploreMetadata() },
    { path: '/transfers', meta: transfersMetadata },
    ...TRANSFER_AREAS.map((a) => ({ path: areaPath(a), meta: areaMetadata({ params: { area: a.slug } }) })),
    { path: '/blog', meta: blogMetadata() },
    ...BLOG_POSTS.map((p) => ({ path: `/blog/${p.slug}`, meta: postMetadata({ params: { slug: p.slug } }) })),
  ]

  test('each has its own canonical, og:url, site name and locale, and its X card says what its Open Graph card says', async () => {
    for (const { path, meta } of await pages()) {
      const url = path === '/' ? SITE_ORIGIN : `${SITE_ORIGIN}${path}`
      expect(meta.alternates?.canonical, path).toBe(url)
      expect(meta.openGraph, path).toMatchObject({ url, siteName: BRAND, locale: 'en_US', description: meta.description })
      expect(meta.twitter, path).toMatchObject({ card: 'summary_large_image', title: meta.openGraph?.title, description: meta.description })
      const title = typeof meta.title === 'string' ? meta.title : (meta.title as { absolute: string }).absolute
      if (path !== '/') expect(title.length, `${path}: ${title}`).toBeLessThanOrEqual(TITLE_MAX)
      expect((meta.description as string).length, `${path}: ${meta.description}`).toBeLessThanOrEqual(DESCRIPTION_MAX)
      expect(`${title} ${meta.description}`, path).not.toMatch(/meet-and-greet|\blasanc\b/i)
      // The posts' own excerpts give drive times as the ride card writes them ("10–15 min"); every other page here says "to".
      if (!path.startsWith('/blog/')) expect(`${title} ${meta.description}`, path).not.toMatch(/[–—]/)
    }
  })

  test('home: the brand, then Puerto Plata tours and transfers; the lowest fare, the count and the lowest tour price', () => {
    expect(homeMetadata.title).toEqual({ absolute: HOME_TITLE })
    expect(HOME_TITLE).toBe(`${BRAND}: Puerto Plata Tours & Transfers`)
    expect(homeMetadata.description).toBe(
      `Private airport transfers to Puerto Plata, Sosúa and Cabarete from $${cheapestFare('one_way')} per vehicle, and ${singleExperiences.length} private tours from $${lowestTourPrice()} with hotel or cruise pickup. Book online.`,
    )
    expect(lowestTourPrice()).toBe(Math.min(...singleExperiences.map((e) => tourPriceFacts(e).amount)))
    // The site's own card, named: the same address the pages without a card of their own share.
    expect((homeMetadata.openGraph as { images: Array<{ url: string }> }).images[0].url).toBe(shareImage(homeCard()).url)
  })

  test('/explore has its own card and /blog the site\'s; /blog names its subject first', () => {
    const explore = exploreMetadata()
    const blog = blogMetadata()
    expect(explore.title).toBe(EXPLORE_TITLE)
    expect(blog.title).toBe(BLOG_TITLE)
    expect((explore.openGraph as { images: Array<{ url: string }> }).images[0].url).toBe(shareImage(exploreCard()).url)
    expect((blog.openGraph as { images: Array<{ url: string }> }).images[0].url).toBe(shareImage(homeCard()).url)
    expect(explore.description).toContain(`${singleExperiences.length} private tours from Puerto Plata from $${lowestTourPrice()}`)
  })

  test('/transfers: the lowest one-way fare in the title', () => {
    expect(transfersMetadata.title).toBe(`Puerto Plata Airport Transfers from $${cheapestFare('one_way')} per Vehicle`)
    expect(cheapestFare('one_way')).toBe(Math.min(...DESTINATIONS.map((d) => getTransferPrice(d.id, 'one_way') ?? Infinity)))
  })

  test('an area page: its fare in the title, its drive and both fares in the description', () => {
    for (const a of TRANSFER_AREAS) {
      const m = areaMetadata({ params: { area: a.slug } })
      const f = areaFares(a)
      expect(m.title, a.slug).toMatch(/^(Puerto Plata|POP) Airport to .+ Transfer, /)
      expect(m.title, a.slug).toContain(`$${f.oneWay.min}`)
      expect(m.description, a.slug).toContain(driveWords(areaZone(a, 'POP')!))
      expect(m.description, a.slug).toContain(`$${f.oneWay.min} one way or $${f.roundTrip.min} round trip per vehicle for 1 to 4 guests.`)
    }
    expect(areaMetadata({ params: { area: 'sosua' } }).title).toBe(`Puerto Plata Airport to Sosúa Transfer, $${areaFares({ slug: 'sosua' }).oneWay.min} per Vehicle`)
  })
})

describe('structured data', () => {
  test('the home page names the site, its publisher and its search, which /explore runs on the server', () => {
    const [site] = ldOf(renderToStaticMarkup(<Home />))
    expect(site).toMatchObject({
      '@type': 'WebSite', '@id': WEBSITE_ID, url: SITE_ORIGIN, name: BRAND, inLanguage: 'en',
      publisher: { '@id': ORGANIZATION_ID },
      potentialAction: { '@type': 'SearchAction', target: { urlTemplate: `${SITE_ORIGIN}/explore?q={search_term_string}` }, 'query-input': 'required name=search_term_string' },
    })
    expect(WEBSITE_ID).toBe(`${SITE_ORIGIN}/#website`)
    expect(ORGANIZATION_ID).toBe(`${SITE_ORIGIN}/#organization`)
  })

  test('the business: its @id, a price range from the real lowest and highest prices, no map point, a contact point', () => {
    const org = organizationJsonLd('Description.')
    const fares = DESTINATIONS.map((d) => getTransferPrice(d.id, 'one_way')!)
    const tours = singleExperiences.map((e) => tourPriceFacts(e).amount)
    expect(priceSpan()).toEqual({ low: Math.min(...fares, ...tours), high: Math.max(...fares, ...tours) })
    expect(org).toMatchObject({
      '@type': 'TravelAgency', '@id': ORGANIZATION_ID, name: BRAND,
      priceRange: `$${priceSpan().low} to $${priceSpan().high}`,
      address: { addressCountry: 'DO', addressRegion: 'Puerto Plata' },
      contactPoint: { '@type': 'ContactPoint', contactType: 'customer service', availableLanguage: ['English', 'Spanish'] },
    })
    expect(org.slogan).toBeTruthy()
    expect(org).not.toHaveProperty('geo')
    // The same as: the brand's own accounts, Tripadvisor and Google listings (Dec 14 2026), never a platform's home
    // page or Jamaica's.
    expect(org.sameAs).toContain('https://www.instagram.com/mapltoursdr/')
    expect(org.sameAs).toContain('https://www.tiktok.com/@mapltoursdr')
    expect(org.sameAs).toContain('https://www.facebook.com/people/MAPL-Tours-Dominican-Republic/61597721995058/')
    expect(org.sameAs).toContain('https://www.youtube.com/@mapltoursdr')
    expect(org.sameAs).toContain(TRIPADVISOR_LISTING)
    expect(org.sameAs).toContain(GOOGLE_BUSINESS_PROFILE)
    for (const url of org.sameAs) {
      expect(Object.values(SOCIAL_PLATFORM_HOMES)).not.toContain(url)
      expect(url).not.toMatch(/jamaica/i)
    }
    const items = org.hasOfferCatalog.itemListElement
    expect(items).toHaveLength(FEATURED_TOURS.length)
    for (const o of items) {
      expect(o.url).toMatch(new RegExp(`^${SITE_ORIGIN}/experience/`))
      expect(o.availability).toBe('https://schema.org/InStock')
      expect(o.itemOffered).not.toHaveProperty('touristType')
    }
    // The layout uses it, its first script still the whitespace fix (tests/unit/head-whitespace-fix.spec.ts).
    expect(readFileSync('app/layout.tsx', 'utf8')).toContain('organizationJsonLd(DESCRIPTION)')
  })

  test('/transfers lists each hotel\'s ride as a TaxiService with a name and its page; the journal\'s images are absolute', () => {
    const lds = ldOf(renderToStaticMarkup(<TransfersPage />))
    const service = lds.find((l) => l['@type'] === 'TaxiService')
    expect(service.provider['@id']).toBe(ORGANIZATION_ID)
    for (const o of service.hasOfferCatalog.itemListElement) {
      expect(o.itemOffered['@type']).toBe('TaxiService')
      expect(o.itemOffered.name).toMatch(/ private transfer$/)
      expect(o.itemOffered.url).toMatch(new RegExp(`^${SITE_ORIGIN}/transfers/pop-`))
    }
    const [blog, crumbs] = ldOf(renderToStaticMarkup(<BlogPage />))
    expect(blog.name).toBe(BLOG_NAME)
    for (const p of blog.blogPost) expect(p.image).toMatch(/^https:\/\//)
    expect(crumbs.itemListElement.map((c: { name: string }) => c.name)).toEqual(['Home', BLOG_NAME])
  })
})

describe('the journal links the area pages where it names an area to stay in or ride to', () => {
  const links = (slug: string) => {
    const post = BLOG_POSTS.find((p) => p.slug === slug)!
    return Array.from(post.body.flatMap(blockStrings).join(' ').matchAll(/\]\((\/transfers\/to\/[a-z-]+)\)/g), (m) => m[1])
  }
  test('every area link is to an area that has a page', () => {
    const paths = new Set(TRANSFER_AREAS.map(areaPath))
    for (const p of BLOG_POSTS) for (const l of links(p.slug)) expect(paths.has(l), `${p.slug}: ${l}`).toBe(true)
  })
  test('the where-to-stay guide links all six; the airport and route guides link the areas they price', () => {
    expect(new Set(links('where-to-stay-puerto-plata'))).toEqual(new Set(TRANSFER_AREAS.map(areaPath)))
    expect(links('puerto-plata-airport-transfers')).toEqual(expect.arrayContaining(['/transfers/to/sosua', '/transfers/to/playa-dorada', '/transfers/to/cabarete']))
    for (const slug of ['santiago-airport-to-puerto-plata', 'santo-domingo-airport-to-puerto-plata', 'punta-cana-airport-to-puerto-plata']) {
      expect(links(slug), slug).toContain('/transfers/to/puerto-plata')
    }
    expect(BLOG_POSTS.filter((p) => links(p.slug).length > 0).length).toBeGreaterThanOrEqual(12)
  })
})
