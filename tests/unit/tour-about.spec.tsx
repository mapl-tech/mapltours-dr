import { describe, test, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'

// The reel is a large client component with its own stores; the page's job here is the facts it hands it (the
// server-rendered "About this tour"), its metadata and its structured data. React 18.3's react-dom has no preload
// (Next's own build of React does), so it is a no-op here.
const captured = vi.hoisted(() => ({ props: null as null | Record<string, unknown> }))
vi.mock('@/components/ExperienceDetail', () => ({
  default: (props: Record<string, unknown>) => {
    captured.props = props
    return null
  },
}))
vi.mock('react-dom', async (orig) => ({ ...(await orig<typeof import('react-dom')>()), preload: () => {} }))

import ExperienceRoute, { generateMetadata } from '../../app/experience/[slug]/page'
import TourAboutSection from '../../components/TourAboutSection'
import TourFacts from '../../components/TourFacts'
import { experiences, singleExperiences, slugify, zonePrices, type Experience } from '../../lib/experiences'
import { CANCELLATION_SUMMARY } from '../../lib/refund-pricing'
import { pauseNotice, isTourPaused } from '../../lib/tour-pause'
import { BLOG_POSTS } from '../../lib/blog'
import { SITE_ORIGIN } from '../../lib/region'
import { ORGANIZATION_ID } from '../../lib/structured-data'
import { cheapestFare } from '../../lib/airport-transfers'
import {
  TOUR_GUIDE_BY_TAG, DAMAJAGUA_GUIDE, SHORE_GUIDE,
  hoursWords, tourFaqs, tourGuideSlug, tourMetaDescription, tourPageTitle, tourPath, tourPriceFacts, relatedTours,
} from '../../lib/tour-facts'

/**
 * Dec 12 2026, from an audit of the live site: a tour page's HTML held the one-line summary, the length, the price
 * and five inclusions; the long description, ages, fitness and what to bring were only in JSON-LD and the RSC
 * payload, so a reader that does not run scripts never saw them. The page now renders "About this tour" on the
 * server (components/TourAboutSection, the facts in components/TourFacts, shared with the details dialog).
 */

/** A node of the page's JSON-LD, read as parsed JSON. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type LdNode = Record<string, any>

const decode = (html: string) => html.replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
const text = (html: string) => decode(html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ')
const section = (e: Experience) => renderToStaticMarkup(<TourAboutSection exp={e} rideFrom={61} />)

function page(e: Experience) {
  captured.props = null
  const html = renderToStaticMarkup(ExperienceRoute({ params: { slug: slugify(e.title) } }))
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)?.[1] ?? '{}')
  const props = captured.props as unknown as { about?: React.ReactElement; paused?: unknown; slug?: string }
  return { ld, props, aboutHtml: props.about ? renderToStaticMarkup(props.about) : '' }
}

describe('"About this tour" is in the page\'s own HTML', () => {
  test.each(experiences.map((e) => [e.id, e] as const))('tour %i: the section, its heading and every fact the catalogue holds', (_, e) => {
    const html = section(e)
    const words = text(html)
    expect(html).toContain('id="details"')
    expect(html).toMatch(/<h2[^>]*>About this tour<\/h2>/)
    expect(words).toContain(e.about ?? e.description)
    for (const x of e.included ?? []) expect(words, x).toContain(x)
    for (const x of e.notIncluded ?? []) expect(words, x).toContain(x)
    for (const x of e.bring ?? []) expect(words, x).toContain(x)
    if (e.ages) expect(words).toContain(`Ages ${e.ages}.`)
    if (e.fitness) expect(words).toContain(e.fitness)
    // Pickup: hotels from Maimón to Cabarete, the airport, both cruise terminals, planned around the ship.
    expect(words).toContain(e.fromHotel!)
    expect(words).toMatch(/Maimón/)
    expect(words).toMatch(/Cabarete/)
    expect(words).toContain('Gregorio Luperón airport (POP)')
    expect(words).toMatch(/Amber Cove and Taino Bay cruise terminals/)
    expect(words).toContain("planned around your ship's all-aboard time")
    expect(words).toContain(`${CANCELLATION_SUMMARY.lead} ${CANCELLATION_SUMMARY.detail}`)
    // A breadcrumb (Home, Tours, the tour), a way to the rides, other tours and the journal.
    expect(html).toMatch(/<nav aria-label="Breadcrumb"[\s\S]*href="\/"[\s\S]*href="\/explore"[\s\S]*aria-current="page">[^<]*<\/span>/)
    expect(html).toMatch(/<a [^>]*href="\/transfers"[^>]*>Getting here/)
    expect(html).toContain('href="/explore"')
    expect(html).toContain('href="/blog"')
    expect(html).not.toMatch(/[–—]/)
    expect(words).not.toMatch(/\blasanc\b/i)
  })

  test('the price is the price rule\'s own (zonePrices), with "For two or more guests" where the tour takes no fewer', () => {
    for (const e of singleExperiences) {
      const words = text(section(e))
      const p = e.pricing
      const party = p.mode === 'group' && !p.perPersonAddon ? p.tierMax : 1
      const prices = zonePrices(p, party).map((z) => z.price)
      expect(words, e.title).toContain(`$${Math.min(...prices)} ${tourPriceFacts(e).unit}`)
      expect(words.includes('For two or more guests.'), e.title).toBe((e.minGuests ?? 1) === 2)
    }
  })

  test('the ways on are tours on sale, never the tour itself, and its guide is a post in the journal', () => {
    for (const e of experiences) {
      const html = section(e)
      const tours = Array.from(html.matchAll(/href="\/experience\/([^"]+)"/g), (m) => m[1])
      for (const slug of tours) {
        const t = experiences.find((x) => slugify(x.title) === slug)!
        expect(t, slug).toBeDefined()
        if (!isTourPaused(e.id)) expect(slug).not.toBe(slugify(e.title))
        expect(isTourPaused(t.id) && t.id !== e.id, slug).toBe(false)
      }
      expect(relatedTours(e).length).toBeGreaterThan(0)
      const guide = BLOG_POSTS.find((p) => p.slug === tourGuideSlug(e))
      expect(guide, e.title).toBeDefined()
      expect(html, e.title).toContain(`href="/blog/${guide!.slug}"`)
    }
    for (const slug of [...TOUR_GUIDE_BY_TAG.map((g) => g.slug), DAMAJAGUA_GUIDE, SHORE_GUIDE]) {
      expect(BLOG_POSTS.some((p) => p.slug === slug), slug).toBe(true)
    }
    expect(tourGuideSlug(experiences.find((e) => e.id === 109)!)).toBe('puerto-plata-cable-car')
    expect(tourGuideSlug(experiences.find((e) => e.id === 102)!)).toBe('puerto-plata-cable-car')
  })

  test('the page hands the reel that section for the tour\'s own card, with the lowest ride fare from the card', () => {
    for (const e of experiences) {
      const { props, aboutHtml } = page(e)
      expect(props.slug).toBe(slugify(e.title))
      expect(aboutHtml).toBe(renderToStaticMarkup(<TourAboutSection exp={e} rideFrom={cheapestFare('one_way')} />))
      expect(aboutHtml).toContain(`Getting here: private airport transfers from $${cheapestFare('one_way')} per vehicle`)
    }
  })

  test('the details dialog shows the same facts and questions (components/TourFacts in both)', () => {
    const dialog = readFileSync('components/TourDetailsSheet.tsx', 'utf8')
    expect(dialog).toMatch(/<TourFacts exp=\{exp\} t=\{t\} formatPrice=\{formatPrice\} \/>/)
    for (const e of singleExperiences) {
      const inDialog = text(renderToStaticMarkup(<TourFacts exp={e} />))
      for (const f of tourFaqs(e)) {
        expect(inDialog).toContain(f.q)
        expect(inDialog).toContain(f.a)
      }
    }
  })

  test('the server renders only the requested tour\'s card; the rest join at hydration', () => {
    const reel = readFileSync('components/ExperienceDetail.tsx', 'utf8')
    expect(reel).toContain('(hydrated ? entries : entries.slice(0, Math.max(0, startIdx) + 1)).map(')
    // Every card's title is a link to its own page.
    expect(reel).toMatch(/<Link\s+href=\{`\/experience\/\$\{slug\}`\}\s+prefetch=\{false\}\s+className=\{aboutStyles\.titleLink\}/)
  })
})

describe('five questions, from the catalogue alone, in the page and its FAQPage in the same words', () => {
  test.each(singleExperiences.map((e) => [e.id, e] as const))('tour %i', (_, e) => {
    const faqs = tourFaqs(e)
    expect(faqs).toHaveLength(5)
    const qs = faqs.map((f) => f.q)
    expect(qs[0]).toMatch(/ private\?$/)
    expect(qs[1]).toMatch(/from hotel to hotel\?$/)
    expect(faqs[1].a).toContain(hoursWords(e).replace(/^./, (c) => c.toUpperCase()))
    if (e.ages) expect(faqs.find((f) => /minimum age/.test(f.q))?.a).toBe(`Ages ${e.ages}.${e.fitness ? ` ${e.fitness}` : ''}`)
    else expect(qs.some((q) => /minimum age/.test(q))).toBe(false)
    expect(faqs.find((f) => /Amber Cove or Taino Bay/.test(f.q))?.a).toContain("planned around your ship's all-aboard time")
    if (e.bring?.length) expect(qs.some((q) => /bring/.test(q))).toBe(true)
    for (const f of faqs) expect(`${f.q} ${f.a}`).not.toMatch(/[–—]|\blasanc\b/i)

    const { ld } = page(e)
    const faqLd = (ld['@graph'] as Array<LdNode>).find((n) => n['@type'] === 'FAQPage')!
    expect(faqLd['@id']).toBe(`${SITE_ORIGIN}${tourPath(e)}#faq`)
    expect(faqLd.mainEntity.map((q: LdNode) => [q.name, q.acceptedAnswer.text])).toEqual(faqs.map((f) => [f.q, f.a]))
    const words = text(section(e))
    for (const f of faqs) {
      expect(words).toContain(f.q)
      expect(words).toContain(f.a)
    }
  })
})

describe('titles, descriptions and structured data', () => {
  test.each(experiences.map((e) => [e.id, e] as const))('tour %i', async (_, e) => {
    const meta = await generateMetadata({ params: { slug: slugify(e.title) } })
    const url = `${SITE_ORIGIN}${tourPath(e)}`
    const paused = pauseNotice(e.id)
    expect(meta.title).toBe(tourPageTitle(e))
    expect((meta.title as string).length).toBeLessThanOrEqual(60)
    expect(meta.description).toBe(tourMetaDescription(e, experiences))
    expect((meta.description as string).length).toBeLessThanOrEqual(160)
    expect(meta.alternates?.canonical).toBe(url)
    expect(meta.openGraph).toMatchObject({ url, title: meta.title, description: meta.description, siteName: 'MAPL Tours Dominican Republic', locale: 'en_US' })
    expect(meta.twitter).toMatchObject({ card: 'summary_large_image', title: meta.title, description: meta.description })

    const { ld } = page(e)
    const graph = ld['@graph'] as Array<LdNode>
    const trip = graph.find((n) => n['@type'] === 'TouristTrip')!
    expect(trip['@id']).toBe(`${url}#tour`)
    expect(trip.url).toBe(url)
    expect(trip.provider).toEqual({ '@id': ORGANIZATION_ID })
    expect(trip.brand).toEqual({ '@id': ORGANIZATION_ID })
    expect(JSON.stringify(ld)).not.toMatch(/aggregateRating|"review"/)
    const crumbs = graph.find((n) => n['@type'] === 'BreadcrumbList')!.itemListElement.map((c: LdNode) => [c.name, c.item])
    expect(crumbs).toEqual([['Home', SITE_ORIGIN], ['Tours', `${SITE_ORIGIN}/explore`], [e.title, url]])

    if (paused) {
      const instead = experiences.find((x) => x.id === paused.instead)!
      const sentence = `Not on sale: ${paused.reason} See ${instead.title} instead.`
      expect(meta.robots).toMatchObject({ index: false, follow: true })
      expect(meta.description).toBe(sentence)
      expect(meta.openGraph?.description).toBe(sentence)
      expect(trip.offers).toBeUndefined()
      expect(trip.description.startsWith(sentence)).toBe(true)
      expect(graph.some((n) => n['@type'] === 'FAQPage')).toBe(false)
      const html = section(e)
      expect(text(html)).toContain(`Not on sale: ${paused.reason}`)
      expect(html).toContain(`href="${tourPath(instead)}"`)
      expect(html).toContain('href="/blog/puerto-plata-cable-car"')
      const { props } = page(e)
      expect(props.paused).toMatchObject({ reason: paused.reason, instead: { href: tourPath(instead) }, guide: { href: '/blog/puerto-plata-cable-car' } })
    } else {
      expect(meta.robots).toBeUndefined()
      expect(meta.description).toContain(`Private for your group, ${hoursWords(e)} with hotel or cruise pickup. ${tourPriceFacts(e).short}.`)
      const offer = trip.offers
      expect(offer['@type']).toBe('Offer')
      expect(offer.url).toBe(url)
      expect(offer.price).toBe(tourPriceFacts(e).amount)
      expect(offer.availability).toBe('https://schema.org/InStock')
      const group = e.pricing.mode === 'group' && !e.pricing.perPersonAddon
      expect(offer.priceSpecification['@type']).toBe('UnitPriceSpecification')
      expect(offer.priceSpecification.referenceQuantity).toMatchObject({ value: 1, unitText: group ? 'group' : 'person' })
      expect(offer.eligibleQuantity.minValue).toBe(e.minGuests ?? 1)
      if (group) expect(offer.eligibleQuantity.maxValue).toBe(e.pricing.tierMax)
      const { props } = page(e)
      expect(props.paused).toBeNull()
    }
  })

  test('every tour on sale has a search title of its own, true to its facts, with no dash and no operator', () => {
    for (const e of singleExperiences) {
      expect(e.seoTitle, e.title).toBeTruthy()
      expect(e.seoTitle!.length, e.seoTitle).toBeLessThanOrEqual(60)
      expect(e.seoTitle).not.toMatch(/[–—]|\blasanc\b/i)
      expect(e.seoLead).toBeTruthy()
    }
    const by = (id: number) => experiences.find((e) => e.id === id)!
    expect(by(104).about).toContain('27 Charcos')
    expect(by(105).pricing).toMatchObject({ mode: 'group', tierMax: 2 })
    expect(by(112).pricing).toMatchObject({ mode: 'group', tierMax: 2 })
    expect(by(113).pricing).toMatchObject({ mode: 'group', tierMax: 2 })
    expect(by(103).included).toContain('Your own ATV and a helmet')
  })

  test('the ATV and the buggy no longer say how long you ride: their length is hotel to hotel', () => {
    for (const id of [103, 105]) {
      const e = experiences.find((x) => x.id === id)!
      expect(`${e.description} ${e.about}`, e.title).not.toMatch(/\b(two|three) hours\b/i)
      expect(e.duration).toMatch(/^\d hrs$/)
    }
  })
})
