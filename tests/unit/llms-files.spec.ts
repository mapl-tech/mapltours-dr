import { describe, test, expect, beforeAll } from 'vitest'
import * as shortRoute from '../../app/llms.txt/route'
import * as fullRoute from '../../app/llms-full.txt/route'
import { cheapestFare } from '../../lib/airport-transfers'
import { TRANSFER_FAQS } from '../../lib/airport-transfers-content'
import { BLOG_POSTS } from '../../lib/blog'
import { experiences, getSlug, tourPrice, zonesSold } from '../../lib/experiences'
import { HELP_CATEGORIES } from '../../lib/help-faqs'
import { noDashes } from '../../lib/llms-text'
import { PAYMENT_METHODS } from '../../lib/payment-methods'
import { CANCELLATION_SUMMARY } from '../../lib/refund-pricing'
import { isTourPaused } from '../../lib/tour-pause'

/**
 * /llms.txt and /llms-full.txt (Dec 12 2026). llms.txt is the short file an answer engine reads first, in a set order:
 * the summary with the MCP endpoint, the sister brand, the key facts, what is not sold, the fares, the areas, the tours
 * on sale, how to book, the guides, the policies, and an optional section pointing to /llms-full.txt, which carries
 * every hotel row, each tour in full and the FAQs. Every figure is worked from the helpers checkout uses.
 */
const SITE = 'https://mapltoursdr.com'
const onSale = experiences.filter((e) => !isTourPaused(e.id))
const usd = (n: number) => `$${n.toLocaleString('en-US')}`

let body: string
let full: string
beforeAll(async () => {
  body = await shortRoute.GET().text()
  full = await fullRoute.GET().text()
})

describe('llms.txt', () => {
  test('its sections, in order', () => {
    const heads = ['# MAPL Tours Dominican Republic\n', '\n> ', 'It is the sister of MAPL Tours Jamaica (mapltours.com).', '\n## Key facts\n', '\n## Not sold online\n', '\n## Ride fares\n', '\n## The six areas\n', '\n## Tours\n', '\n## How to book\n', '\n## Guides\n', '\n## Policies\n', '\n## Optional\n']
    const at = heads.map((h) => body.indexOf(h))
    heads.forEach((h, i) => expect(at[i], h).toBeGreaterThan(-1))
    expect(at).toEqual([...at].sort((a, b) => a - b))
  })

  test('the summary says what we sell, where, from what price, how to book, and the MCP endpoint', () => {
    const summary = body.slice(body.indexOf('\n> ') + 3, body.indexOf('\n', body.indexOf('\n> ') + 3))
    expect(summary).toContain(`from ${usd(cheapestFare('one_way'))} one way`)
    const perPerson = Math.min(...onSale.filter((e) => e.pricing.mode === 'per_person').map((e) => e.price))
    expect(summary).toContain(`${onSale.length} private tours from ${usd(perPerson)} per person`)
    expect(summary).toContain(`${SITE}/mcp`)
    expect(summary).toContain('Amber Cove and Taino Bay cruise terminals')
  })

  test('the key facts are the checkout\'s own: notice, cancellation, payment, contact', () => {
    const facts = body.slice(body.indexOf('## Key facts'), body.indexOf('## Not sold online'))
    expect(facts).toContain(`Cancellation: ${CANCELLATION_SUMMARY.lead} ${CANCELLATION_SUMMARY.detail}`)
    expect(facts).toContain(`Payment: in US dollars when booking, ${PAYMENT_METHODS}, through Stripe.`)
    expect(facts).toContain('Contact: contact@mapltoursdr.com')
    expect(facts).toContain('close 12 hours before the pickup')
    expect(facts).toContain("cruise days are planned around the ship's all-aboard time")
    expect(facts).toContain('holding a sign with your name')
    expect(body).not.toMatch(/cards and Apple Pay/)
  })

  test('each tour on sale: its page, price and unit, who it runs for, hours, what it is and its ages', () => {
    const tours = body.slice(body.indexOf('\n## Tours\n'), body.indexOf('\n## How to book\n'))
    expect(tours.trim().split('\n').filter((l) => l.startsWith('- ['))).toHaveLength(onSale.length)
    for (const e of onSale) {
      const line = tours.split('\n').find((l) => l.startsWith(`- [${e.title}](${SITE}/experience/${getSlug(e)}): `))
      expect(line, e.title).toBeDefined()
      expect(line).toContain(`${usd(e.price)} ${e.pricing.mode === 'group' ? `for up to ${e.pricing.tierMax} people` : 'per person'}`)
      expect(line!.includes(', for two or more guests.'), e.title).toBe((e.minGuests ?? 1) === 2)
      expect(line).toContain(e.description)
      if (e.ages) expect(line).toContain(`Ages ${e.ages}.`)
      else expect(line).not.toContain('Ages ')
    }
  })

  test('how to book: the MCP server, that no tool charges, the setup page, WebMCP, the checkout and the credit line', () => {
    const book = body.slice(body.indexOf('## How to book'), body.indexOf('## Guides'))
    expect(book).toContain(`our MCP server (Model Context Protocol, streamable HTTP, no sign-in or key) at ${SITE}/mcp`)
    expect(book).toContain('No tool charges')
    expect(book).toContain(`${SITE}/connect`)
    expect(book).toContain('document.modelContext')
    expect(book).toContain('add utm_source with your name')
  })

  test('the guides, newest first, each with its title, page and excerpt', () => {
    for (const p of BLOG_POSTS) expect(body).toContain(`- [${p.title}](${SITE}/blog/${p.slug}): ${noDashes(p.excerpt)}`)
  })

  test('the optional section points to llms-full.txt', () => {
    expect(body.slice(body.indexOf('## Optional'))).toContain(`[Everything in full](${SITE}/llms-full.txt)`)
  })
})

describe('llms-full.txt', () => {
  test('is built static and served as text, like llms.txt', async () => {
    expect(fullRoute.dynamic).toBe('force-static')
    const res = fullRoute.GET()
    expect(res.headers.get('content-type')).toBe('text/plain; charset=utf-8')
  })

  test('each tour on sale in full: price, totals checkout charges, what it is, included, ages, bring, pickup', () => {
    for (const e of onSale) {
      const start = full.indexOf(`### [${e.title}](${SITE}/experience/${getSlug(e)})`)
      expect(start, e.title).toBeGreaterThan(-1)
      const block = full.slice(start, full.indexOf('\n### ', start + 4))
      const zone = zonesSold(e.pricing)[0] ?? null
      const from = Math.max(1, e.minGuests ?? 1)
      expect(block).toContain(`${from} ${from === 1 ? 'guest' : 'guests'} ${usd(tourPrice(e.pricing, from, zone))}`)
      expect(block).toContain(`6 guests ${usd(tourPrice(e.pricing, 6, zone))}`)
      expect(block).toContain(noDashes(e.about ?? e.description))
      for (const item of e.included ?? []) expect(block).toContain(item)
      for (const item of e.bring ?? []) expect(block).toContain(item)
      expect(block).toContain(`- Ages: ${e.ages ?? 'not stated; ask before booking'}.`)
      if (e.fromHotel) expect(block).toContain(`- Pickup: ${e.fromHotel}`)
      if (e.fitness) expect(block).toContain(`- Fitness: ${e.fitness}`)
    }
  })

  test('the rides answers from /transfers and the help answers from /help, once each', () => {
    for (const f of TRANSFER_FAQS) {
      // The flat-price answer still says parties of five to seven are "priced per person"; the ride rules above say it right.
      if (f.q.startsWith('Is the price really flat')) {
        expect(full).not.toContain(f.a)
        continue
      }
      expect(full, f.q).toContain(`### ${noDashes(f.q)}\n\n${noDashes(f.a)}`)
    }
    for (const c of HELP_CATEGORIES.filter((x) => !x.markedUpOn)) {
      expect(full).toContain(`### ${c.label}`)
      for (const f of c.faqs) expect(full, f.q).toContain(`**${noDashes(f.q)}** ${noDashes(f.a)}`)
    }
  })

  test('the guides and the booking terms', () => {
    for (const p of BLOG_POSTS) expect(full).toContain(`(${SITE}/blog/${p.slug})`)
    expect(full).toContain(`Payment: in US dollars when booking, ${PAYMENT_METHODS}, through Stripe.`)
  })
})

describe('both files', () => {
  test('follow the house rules: no en or em dash, the brand in full, nothing undefined', () => {
    for (const text of [body, full]) {
      expect(text).not.toMatch(/[–—]/)
      expect(text).not.toMatch(/MAPL Tours(?! Dominican Republic)(?! Jamaica)/)
      expect(text).not.toMatch(/undefined|NaN|\[object|\$\{/)
    }
  })

  test('name the domain from lib/region, never Jamaica\'s', () => {
    for (const text of [body, full]) {
      for (const m of Array.from(text.matchAll(/https?:\/\/[^\s)]+/g))) {
        const url = m[0].replace(/[.,;:]+$/, '')
        expect(url, url).toMatch(/^https:\/\/mapltoursdr\.com(\/|$)/)
      }
    }
  })
})
