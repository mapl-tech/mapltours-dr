import { describe, test, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { BLOG_POSTS, BLOG_ROUTE_CARDS, blockStrings, type BlogBlock } from '@/lib/blog'
import { DESTINATIONS, MAX_TRANSFER_PASSENGERS, ZONES, getTransferPrice, zoneFromPrice, zonePriceRange, areaFromPrice } from '@/lib/airport-transfers'
import { blogRideCheapest, blogRideFrom, blogRideRange, blogRideZoneFrom } from '@/lib/blog-prices'

/**
 * A post that quotes our own airport rides has to quote what the rate card
 * charges. On Nov 21 2026, the day Stripe's 2% conversion came out of the
 * fares, five posts still typed $22, $99, $111 and $199; they read the card
 * through lib/blog-prices now (blogRideFrom, blogRideRange, blogRideCheapest).
 *
 * Two readings:
 *  - the source: a line about our rides (it links /transfers, or names MAPL
 *    Tours Dominican Republic beside a ride word) types no dollar figure. Our fares go
 *    through the helpers; someone else's price is written "US$25", which is
 *    how the posts mark a price that is not ours.
 *  - the rendered posts: every "$123" in a sentence that links /transfers is
 *    a fare the card charges today, for some hotel, trip and party.
 */

const BLOG_FILES = readdirSync(resolve(__dirname, '../../lib'))
  // The post files: lib/blog.ts, the automated posts and this site's own (lib/blog-posts-rides.ts, -tours.ts).
  .filter((f) => /^blog(-auto(-\d+)?|-posts-[a-z]+)?\.ts$/.test(f))
  .map((f) => resolve(__dirname, '../../lib', f))

const RIDE_WORD = /transfer|airport|one[- ]way|round[- ]trip|fare|ride|driver|shuttle/i
const ABOUT_OUR_RIDES = /\(\/transfers|MAPL Tours Dominican Republic/
// A typed figure: "$109", never "US$25" (not ours) and never "${" (a helper).
const TYPED = /(?<![US{])\$[0-9]/

const fares = new Set<number>()
for (const d of DESTINATIONS) for (const t of ['one_way', 'round_trip'] as const) for (let p = 1; p <= MAX_TRANSFER_PASSENGERS; p++) {
  const f = getTransferPrice(d.id, t, p)
  if (f) fares.add(f)
}

const strings = (b: BlogBlock): string[] =>
  blockStrings(b)

describe('ride fares in the blog', () => {
  test('the posts are found', () => {
    // lib/blog.ts, lib/blog-auto.ts and the two post files (Dec 10 2026: 5 ride posts and 5 tour posts, all about
    // the north coast; Dec 5 2026 had 6 and 7 about the old partners' places).
    expect(BLOG_FILES.map((f) => f.split('/').pop()).sort()).toEqual(expect.arrayContaining(['blog-posts-rides.ts', 'blog-posts-tours.ts', 'blog.ts']))
    expect(BLOG_POSTS.length).toBeGreaterThanOrEqual(10)
  })

  test('no line about our rides types a dollar figure: our fares come from the helpers, other prices are US$', () => {
    const typed: string[] = []
    for (const file of BLOG_FILES) {
      readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
        if (ABOUT_OUR_RIDES.test(line) && RIDE_WORD.test(line) && TYPED.test(line)) typed.push(`${file.split('/').pop()}:${i + 1} ${line.trim().slice(0, 160)}`)
      })
    }
    expect(typed).toEqual([])
  })

  test('every $ amount in a sentence that links /transfers is a fare the rate card charges', () => {
    const stale: string[] = []
    let checked = 0
    for (const post of BLOG_POSTS) {
      for (const s of [post.title, post.excerpt, ...post.body.flatMap(strings)]) {
        expect(s, post.slug).not.toMatch(/\$\{|\bblogRide(From|Range|Cheapest)\(|\bundefined\b|\bNaN\b/)
        for (const sentence of s.split(/(?<=[.!?])\s+(?=[A-Z[])/)) {
          if (!/\]\(\/transfers/.test(sentence)) continue
          for (const m of Array.from(sentence.matchAll(/(?<![A-Za-z$])\$([0-9][0-9,]*)(?![0-9])/g))) {
            checked++
            const n = Number(m[1].replace(/,/g, ''))
            if (!fares.has(n)) stale.push(`${post.slug}: $${n} in "${sentence.slice(0, 140)}"`)
          }
        }
      }
    }
    expect(stale).toEqual([])
    expect(checked).toBeGreaterThanOrEqual(6)
  })

  test('the helpers read the card, and a fare always names its airport', () => {
    for (const t of ['one_way', 'round_trip'] as const) {
      // A zone is an airport and an area: its fares are that airport's rows only.
      for (const zone of ['POP:sosua', 'STI:sosua', 'SDQ:playa-dorada', 'PUJ:cabarete']) {
        expect(ZONES[zone], zone).toBeDefined()
        const r = zonePriceRange(zone, t)
        expect(blogRideRange(zone, t)).toBe(r.min === r.max ? `$${r.min}` : `$${r.min} to $${r.max}`)
        expect(blogRideZoneFrom(zone, t)).toBe(`$${zoneFromPrice(zone, t)}`)
        expect(zoneFromPrice(zone, t)).toBe(r.min)
      }
      // The same area from a farther airport is a dearer ride, so a fare quoted without its airport would mislead:
      // Sosúa from Puerto Plata's own airport, then from Santiago's, Santo Domingo's and Punta Cana's.
      const sosua = ['POP', 'STI', 'SDQ', 'PUJ'].map((a) => zoneFromPrice(`${a}:sosua`, t))
      for (let i = 1; i < sosua.length; i++) expect(sosua[i], `${t}, airport ${i + 1} of 4`).toBeGreaterThan(sosua[i - 1])
      // A name-matched "from" is the cheapest row of any airport (Puerto Plata's, for a place in Sosúa).
      expect(blogRideFrom('Sosúa', t)).toBe(`$${areaFromPrice('Sosúa', t)}`)
      expect(areaFromPrice('Sosúa', t)).toBe(zoneFromPrice('POP:sosua', t))
      expect(blogRideCheapest(t)).toBe(`$${Math.min(...DESTINATIONS.map((d) => getTransferPrice(d.id, t)!))}`)
    }
    expect(() => blogRideFrom('Atlantis', 'one_way')).toThrow()
    expect(() => blogRideZoneFrom('PUJ:atlantis', 'one_way')).toThrow()
  })

  test('a post\'s route card books a ride on the card, from the airport the post is about', () => {
    // The card under a route post (app/blog/[slug]) prints "Getting there from <airport>" and that ride's fares.
    expect(Object.keys(BLOG_ROUTE_CARDS).length).toBeGreaterThanOrEqual(4)
    for (const [slug, id] of Object.entries(BLOG_ROUTE_CARDS)) {
      const post = BLOG_POSTS.find((p) => p.slug === slug)
      const dest = DESTINATIONS.find((d) => d.id === id)
      expect(post, slug).toBeDefined()
      expect(dest, `${slug}: ${id}`).toBeDefined()
      const lead = post!.body.find((b) => b.type === 'p')
      expect(lead?.type === 'p' ? lead.text : '', `${slug} opens on the airport its card rides from`).toContain(`(${dest!.airport})`)
    }
  })
})
