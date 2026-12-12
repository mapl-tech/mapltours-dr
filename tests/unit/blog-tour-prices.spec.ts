import { describe, test, expect } from 'vitest'
import { BLOG_POSTS, blockStrings, type BlogBlock } from '@/lib/blog'
import { experiences, slugify, tourPrice, zonesSold, isZonePriced, type Experience } from '@/lib/experiences'
import { TOUR_ZONES, type TourZone } from '@/lib/tour-zones'
import { areaClause, BLOG_AREA_FALLBACKS, blogFrom, blogInArea, blogIsGroupPrice, blogNotPerHead, blogPrice, blogShare, blogUnit } from '@/lib/blog-prices'
import { HELP_CATEGORIES, GROUP_PARTY_LIMITS, TOUR_PRICING_SENTENCE } from '@/lib/help-faqs'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'

// Taken as soon as the posts have loaded, before any test below calls a helper itself.
const fallbacksWhenThePostsLoaded = [...BLOG_AREA_FALLBACKS]

/**
 * A post or a help answer that quotes one of our tours has to quote what the
 * rate card charges, in the unit the card charges it in.
 *
 * Nov 14 2026: the raft had been $115 per person for a day while a post still
 * said "$128 for up to three", three passages said Nine Mile was "$459 for up
 * to three" after its price covered four, one split the falls "three ways"
 * into "$117 a head" from a price two changes old, and the help page said
 * group prices cover "usually up to 3 or 4 guests" when none covered three.
 * Each was typed. They are read from the cards now (lib/blog-prices).
 *
 * What this file reads, in every post: each "$123" (never "US$25", which is
 * how the posts write someone else's price) in a sentence that links one of
 * our tours. Each amount is held to the tour linked before it in the
 * sentence (or the first one after it, when none comes before):
 *  - it must be a price that tour's card charges a party of 1 to 6 from some
 *    pickup area, or one guest's share of such a price;
 *  - "for up to N" after it: the tour must be one price for the party, N its
 *    card's number, and the amount that flat price;
 *  - "per person" or "a head" after it: a price for one guest of a per-person
 *    tour, or a share of a group price;
 *  - "picked up in <area>" or "in <area>" after it: that area's price.
 * In a sentence that links no tour it reads one thing only, a share ("$90 a
 * head"), which has to be a guest's share of some tour the post links. And
 * it fails on a helper that was never rendered ("${" on the page).
 *
 * A clause that quotes one pickup area's price is written through blogInArea
 * (lib/blog-prices), which also holds what to print once that area is no
 * longer sold: an area can be switched off at the prices desk, and neither a
 * false sentence nor a failed build is acceptable then. This file fails when
 * a post is on that other wording, so the passage gets rewritten.
 *
 * What it cannot see, so nobody relies on it for these: any other price in a
 * sentence that links no tour (matching tours by name was tried and caught
 * other people's prices: "Sandals Dunn's River ... clears $1,500", the Rio
 * Grande raft); a unit put in other words ("covers a party of three", "for
 * the two of you"); our own price written "US$128" or "128 USD"; a helper
 * called with the right tour and the wrong party size. The rule for writers
 * is in AUTOMATED-BLOGS.md: use the helpers.
 */

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']
const bySlug = new Map(experiences.map((e) => [slugify(e.title), e]))
const byId = (id: number) => experiences.find((e) => e.id === id)!

/**
 * A pickup region as the posts name it (lib/tour-zones; each place a town or resort area of that region). One
 * region since Dec 10 2026: the north coast from Maimón to Cabarete, all priced as Puerto Plata.
 */
const PLACES: Array<[RegExp, TourZone]> = [
  [/^(Puerto Plata|Playa Dorada|Costa Dorada|Cofresí|Costambar|Maimón|Sosúa|Cabarete)/, 'puerto_plata'],
]
const PLACE = '(Puerto Plata|Playa Dorada|Costa Dorada|Cofresí|Costambar|Maimón|Sosúa|Cabarete)'
const zoneOfPlace = (name: string) => PLACES.find(([re]) => re.test(name))?.[1]

const strings = (b: BlogBlock): string[] =>
  blockStrings(b)

/** Sentences. A full stop after "St", "Mt" or an initial does not end one ("the St. Ann hills"). */
function sentences(s: string): string[] {
  const out: string[] = []
  for (const part of s.split(/(?<=[.!?])\s+(?=[A-Z[])/)) {
    const last = out[out.length - 1]
    if (last !== undefined && /\b(St|Mt|Dr|Mr|Mrs|Ms|No|vs|[A-Z])\.$/.test(last)) out[out.length - 1] = `${last} ${part}`
    else out.push(part)
  }
  return out
}

const zonesOf = (e: Experience): Array<TourZone | undefined> => (isZonePriced(e.pricing) ? [undefined, ...zonesSold(e.pricing)] : [undefined])
const flatGroup = (e: Experience) => e.pricing.mode === 'group' && !e.pricing.perPersonAddon

/** Every total a party of 1 to 6 pays, from the given area or from any, and each guest's share of one. */
function prices(e: Experience, zone?: TourZone): Set<number> {
  const out = new Set<number>()
  for (const z of zone ? [zone] : zonesOf(e)) {
    for (let n = 1; n <= 6; n++) {
      const total = tourPrice(e.pricing, n, z)
      out.add(total)
      out.add(Math.ceil(total / n))
    }
  }
  return out
}
/** The one price a group tour charges a party it covers, from each area. */
const flatPrices = (e: Experience) => new Set(zonesOf(e).map((z) => tourPrice(e.pricing, e.pricing.tierMax, z)))
/** What one guest pays: alone, or as their share of any party up to 12 (bigger parties can pay less each). */
function guestPrices(e: Experience): Set<number> {
  const out = new Set<number>()
  for (const z of zonesOf(e)) for (let n = 1; n <= 12; n++) out.add(Math.ceil(tourPrice(e.pricing, n, z) / n))
  return out
}
/** A share of a group price: the flat price over 2 to tierMax guests, or a bigger party's total over its size. */
function shares(e: Experience): Set<number> {
  const out = new Set<number>()
  for (const z of zonesOf(e)) for (let n = 2; n <= 12; n++) out.add(Math.ceil(tourPrice(e.pricing, n, z) / n))
  return out
}

interface Quote { post: string; sentence: string; amount: number; after: string; tour: Experience }
interface Share { post: string; sentence: string; amount: number; tours: Experience[] }

const quotes: Quote[] = []
const loneShares: Share[] = []
const deadLinks: string[] = []
const unrendered: string[] = []
let sentencesWithATour = 0
// "$357", never "US$25" (someone else's price), never part of a longer token.
const AMOUNT = /(?<![A-Za-z$])\$([0-9][0-9,]*)(?![0-9])/g
const LINK = /\]\(\/experience\/([a-z0-9-]+)\)/g

for (const post of BLOG_POSTS) {
  const all = [post.title, post.excerpt, ...post.body.flatMap(strings)]
  const linkedInPost = Array.from(new Set(all.flatMap((s) => Array.from(s.matchAll(LINK)).map((m) => bySlug.get(m[1])).filter((e): e is Experience => !!e))))
  for (const s of all) {
    if (/\$\{|\bblog(From|Price|Unit|Share|NotPerHead)\(|\bundefined\b|\bNaN\b/.test(s)) unrendered.push(`${post.slug}: ${s.slice(0, 120)}`)
    for (const sentence of sentences(s)) {
      const links = Array.from(sentence.matchAll(LINK)).map((m) => ({ slug: m[1], at: m.index ?? 0 }))
      for (const l of links) if (!bySlug.has(l.slug)) deadLinks.push(`${post.slug}: /experience/${l.slug}`)
      const named = links.filter((l) => bySlug.has(l.slug)).map((l) => ({ tour: bySlug.get(l.slug)!, at: l.at }))
      const amounts = Array.from(sentence.matchAll(AMOUNT)).map((m) => ({ value: Number(m[1].replace(/,/g, '')), at: m.index ?? 0, end: (m.index ?? 0) + m[0].length }))
      if (!named.length) {
        // No tour linked: only a share is read, against the tours the post links anywhere.
        for (const a of amounts) if (linkedInPost.length && /^\s*(a head|each\b)/.test(sentence.slice(a.end, a.end + 12))) loneShares.push({ post: post.slug, sentence, amount: a.value, tours: linkedInPost })
        continue
      }
      sentencesWithATour++
      for (const a of amounts) {
        // The tour linked before the amount, the nearest one; with none before it, the first one after.
        const before = named.filter((n) => n.at <= a.at)
        const tour = (before.length ? before[before.length - 1] : named[0]).tour
        quotes.push({ post: post.slug, sentence, amount: a.value, after: sentence.slice(a.end, a.end + 80), tour })
      }
    }
  }
}

const say = (q: Quote, why: string) => `${q.post}: $${q.amount} ${why} (${q.tour.title}) :: ${q.sentence.slice(0, 170)}`

describe('blog posts quote the prices the rate cards charge', () => {
  test('the posts link real tours, render their helpers, and there is something to check', () => {
    expect(deadLinks).toEqual([])
    expect(unrendered).toEqual([])
    // If these ever read zero the test has stopped looking at anything.
    expect(sentencesWithATour).toBeGreaterThanOrEqual(25)
    expect(quotes.length).toBeGreaterThanOrEqual(8)
    expect(loneShares.length).toBeGreaterThanOrEqual(1)
  })

  test('a share quoted in a sentence with no link ("$90 a head") is a guest\'s share of a tour the post links', () => {
    const wrong = loneShares.filter((x) => !x.tours.some((t) => shares(t).has(x.amount) || guestPrices(t).has(x.amount)))
    expect(wrong.map((x) => `${x.post}: $${x.amount} a head is no guest's share of ${x.tours.map((t) => t.title).join(', ')} :: ${x.sentence.slice(0, 160)}`)).toEqual([])
  })

  test('every dollar amount beside a tour is a price that tour charges, or a guest\'s share of one', () => {
    expect(quotes.filter((q) => !prices(q.tour).has(q.amount)).map((q) => say(q, 'is not a price of the tour named nearest it'))).toEqual([])
  })

  test('"for up to N" follows only a group tour\'s own flat price, with that card\'s number', () => {
    const wrong: string[] = []
    for (const q of quotes) {
      const m = /^\s*for up to (\w+)/.exec(q.after)
      if (!m) continue
      const said = WORDS.indexOf(m[1].toLowerCase()) >= 0 ? WORDS.indexOf(m[1].toLowerCase()) : Number(m[1])
      if (!flatGroup(q.tour)) wrong.push(say(q, `is called a price "for up to ${m[1]}", and the tour is not one price for the party`))
      else if (said !== q.tour.pricing.tierMax) wrong.push(say(q, `is said to cover up to ${m[1]}; the card covers ${q.tour.pricing.tierMax}`))
      else if (!flatPrices(q.tour).has(q.amount)) wrong.push(say(q, 'is not the flat price the card charges a party it covers'))
    }
    expect(wrong).toEqual([])
  })

  test('"per person" and "a head" follow one guest\'s price, never a party\'s total', () => {
    const wrong: string[] = []
    for (const q of quotes) {
      if (!/^\s*(per person|per guest|a person|a head|each\b)/.test(q.after)) continue
      if (flatGroup(q.tour)) { if (!shares(q.tour).has(q.amount)) wrong.push(say(q, 'is called per person, and the tour is one price for the party')) }
      else if (!guestPrices(q.tour).has(q.amount)) wrong.push(say(q, 'is called per person and is not what one guest pays'))
    }
    expect(wrong).toEqual([])
  })

  test('"for one person" is said only of a tour where every guest adds to the price', () => {
    expect(quotes.filter((q) => /^\s*for one person/.test(q.after) && !q.tour.pricing.perPersonAddon).map((q) => say(q, 'is called a price for one person'))).toEqual([])
  })

  test('a price said to be from a pickup area is that area\'s price', () => {
    const wrong: string[] = []
    let checked = 0
    for (const q of quotes) {
      const m = new RegExp(`^[^.$;(]{0,45}?picked up in ${PLACE}`).exec(q.after) ?? new RegExp(`^\\s*in ${PLACE}`).exec(q.after)
      if (!m || !isZonePriced(q.tour.pricing)) continue
      const zone = zoneOfPlace(m[1])
      checked++
      if (!zone || !zonesSold(q.tour.pricing).includes(zone)) wrong.push(say(q, `is said to be from ${m[1]}, where the card has no price`))
      else if (!prices(q.tour, zone).has(q.amount)) wrong.push(say(q, `is not the price from ${m[1]}`))
    }
    expect(wrong).toEqual([])
    expect(checked).toBeGreaterThanOrEqual(3)
  })
})

describe('the helpers the posts quote with', () => {
  test('the unit is read from the card', () => {
    // Every tour is picked up in one region (lib/catalogue), so its headline is one price, with no "from": a "from"
    // says the price depends on where we pick the guest up, and here it does not. Since Dec 10 2026 the card has two
    // kinds: most tours per person, and a few priced for the party (the buggy, and two Damajagua days priced for
    // a couple), whose headline says whom it covers in the card's own number: "for up to two people".
    // The shapes no tour has today (a per-guest add-on, several regions) are in blog-prices-shapes.spec.ts.
    let perPerson = 0
    let forTheParty = 0
    for (const e of experiences) {
      expect(zonesSold(e.pricing), `tour ${e.id}`).toHaveLength(1)
      const party = e.pricing.mode === 'group' && !e.pricing.perPersonAddon
      const unit = e.pricing.mode !== 'group' ? 'per person' : e.pricing.perPersonAddon ? 'for one person' : `for up to ${WORDS[e.pricing.tierMax]} people`
      expect(blogUnit(e.id), `tour ${e.id}`).toBe(unit)
      expect(blogFrom(e.id), `tour ${e.id}`).toBe(`$${tourPrice(e.pricing, 1)} ${unit}`)
      expect(blogFrom(e.id)).toBe(`$${e.price} ${unit}`)
      expect(blogFrom(e.id)).not.toMatch(/^from /)
      expect(blogIsGroupPrice(e.id), `tour ${e.id}`).toBe(party)
      expect(blogNotPerHead(e.id), `tour ${e.id}`).toBe(party ? ' rather than per head' : '')
      if (party) forTheParty++
      else if (e.pricing.mode === 'per_person') perPerson++
    }
    // Both readings are on the card today, so both were checked.
    expect(perPerson).toBeGreaterThan(0)
    expect(forTheParty).toBeGreaterThan(0)
  })

  test('a share is the total over the party, rounded up, never less than the share', () => {
    for (const [id, party, zone] of [[104, 3, 'puerto_plata'], [112, 2, 'puerto_plata'], [113, 3, 'puerto_plata'], [106, 3, undefined], [105, 5, undefined]] as const) {
      const total = tourPrice(byId(id).pricing, party, zone)
      // One named area's share comes through the area clause; without an area, blogShare.
      const printed = zone ? areaClause(byId(id).pricing, party, zone, (_price, share) => share, 'not sold from there') : blogShare(id, party)
      const share = Number(printed.slice(1))
      expect(printed).toMatch(/^\$[0-9]+$/)
      expect(share * party).toBeGreaterThanOrEqual(total)
      expect((share - 1) * party).toBeLessThan(total)
    }
    expect(blogPrice(106, 3)).toBe(`$${tourPrice(byId(106).pricing, 3)}`)
    // Without an area, a tour priced by area answers with its cheapest area: a "from".
    expect(blogPrice(104, 1)).toBe(`$${tourPrice(byId(104).pricing, 1)}`)
    expect(blogPrice(104, 1)).toBe(`$${Math.min(...zonesSold(byId(104).pricing).map((z) => tourPrice(byId(104).pricing, 1, z)))}`)
  })

  test('a clause about one pickup area prints that area\'s price while it is sold', () => {
    const falls = byId(104)
    // Sold from there: that area's own price and share reach the sentence.
    expect(blogInArea(104, 1, 'puerto_plata', (price) => `${price} picked up in Puerto Plata`, 'the other wording')).toBe(`$${tourPrice(falls.pricing, 1, 'puerto_plata')} picked up in Puerto Plata`)
    expect(blogInArea(104, 4, 'puerto_plata', (_price, share) => `about ${share}`, 'the other wording')).toBe(`about $${Math.ceil(tourPrice(falls.pricing, 4, 'puerto_plata') / 4)}`)
    // A price for the party: the area's price is the party's, and the share is that over the party.
    const couple = byId(112)
    expect(blogInArea(112, 2, 'puerto_plata', (price, share) => `${price}, ${share} each`, 'the other wording')).toBe(`$${tourPrice(couple.pricing, 2, 'puerto_plata')}, $${Math.ceil(tourPrice(couple.pricing, 2, 'puerto_plata') / 2)} each`)
    // A tour that is one price from everywhere has no area price to quote.
    const everywhere = { mode: 'group' as const, baseRate: 200, tierMax: 4, extraPerPerson: 50 }
    expect(areaClause(everywhere, 2, 'puerto_plata', (price) => `${price} picked up in Puerto Plata`, 'one price everywhere')).toBe('one price everywhere')
    // The other wording for a region a tour is not sold from, and for an area the prices desk leaves off a card,
    // needs a second region, which this site does not have yet (lib/tour-zones): blog-prices-shapes.spec.ts adds
    // one and checks both there, along with the trap (tourPrice alone gives the cheapest area's price) and that
    // the clause never throws.
  })

  test('no post is on its other wording today: every pickup area a post quotes is still sold', () => {
    // If this fails, the site is fine (it published, and the sentence it printed is true), but the post was
    // written around an area that is no longer sold. Read the passage and rewrite it.
    expect(fallbacksWhenThePostsLoaded).toEqual([])
    // The clauses exist and were counted: every area price in the tour posts goes through pickedUpIn, which is
    // blogInArea with the tour's own unit (lib/blog-posts-tours.ts); 24 of them on Dec 5 2026, 8 on Dec 10 2026,
    // 6 on Dec 12 2026 (the cable car guide's two went with its tours, paused while the cable car is rebuilt).
    const src = readFileSync(resolve(process.cwd(), 'lib/blog-posts-tours.ts'), 'utf8')
    expect(src).toMatch(/function pickedUpIn\([^)]*\): string \{\s*return blogInArea\(/)
    expect((src.match(/pickedUpIn\(\d+, '[a-z_]+'/g) ?? []).length).toBe(6)
    // And no post passes an area to the plain helpers, where the area's name would be typed beside a price
    // that is not tied to it (TypeScript refuses a third argument; this reads the source as well).
    const AREA_ARG = new RegExp(`blog(Price|Share)\\([^)]*'(${TOUR_ZONES.join('|')})'`)
    for (const f of readdirSync(resolve(process.cwd(), 'lib')).filter((n) => /^blog.*\.ts$/.test(n) && n !== 'blog-prices.ts')) {
      const text = readFileSync(resolve(process.cwd(), 'lib', f), 'utf8')
      expect(text, f).not.toMatch(AREA_ARG)
      expect(text, f).not.toMatch(/blog(Price|Share)\(\s*\d+\s*,[^,)]*,/)
    }
  })
})

describe('the help page says who a group price covers from the cards', () => {
  test('the party sizes named are the ones the group cards cover', () => {
    const limits = Array.from(new Set(experiences.filter((e) => e.pricing.mode === 'group').map((e) => e.pricing.tierMax))).sort((a, b) => a - b)
    // Since Dec 10 2026 a few tours are priced for two people together (the buggy, two Damajagua days); the rest
    // per person. The help answer names exactly the party sizes the group cards cover, read from them.
    expect(limits.length).toBeGreaterThan(0)
    expect(GROUP_PARTY_LIMITS.split(/, | or /).map(Number)).toEqual(limits)
    expect(TOUR_PRICING_SENTENCE).toContain(`up to ${GROUP_PARTY_LIMITS} guests`)
    expect(TOUR_PRICING_SENTENCE).not.toBe('Every tour is priced per person.')
    const answer = HELP_CATEGORIES.flatMap((c) => c.faqs).find((f) => f.q === 'Can I book for a group?')?.a ?? ''
    expect(answer).toContain(`Yes. ${TOUR_PRICING_SENTENCE}`)
    // The tours are private since Dec 10 2026 (our tour partner's: your group only), never "shared".
    expect(answer).toMatch(/private/i)
    expect(answer).not.toMatch(/\bshared\b/i)
    for (const f of HELP_CATEGORIES.flatMap((c) => c.faqs)) expect(`${f.q} ${f.a}`, f.q).not.toMatch(/\$\{|\bundefined\b|\bNaN\b/)
  })
})
