import { describe, expect, test } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PARTNER_RATING, PARTNER_REVIEWS, PICKUP_QUOTE } from '@/lib/partner-reviews'

/**
 * The local team's Google reviews on the transfer pages (Dec 12 2026): every quote word for word from the owner's
 * paste (docs/partners/lasanc-google-reviews.md), the operator never named, the rating said as the team's, no stars per
 * quote and no review markup.
 */
const SOURCE = readFileSync(join(process.cwd(), 'docs/partners/lasanc-google-reviews.md'), 'utf8')
const flat = (s: string) => s.replace(/\s+/g, ' ').trim()
const src = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')

describe('the reviews are the listing\'s own words', () => {
  test('every quote is in the source, word for word, under its own reviewer', () => {
    const body = flat(SOURCE)
    for (const r of [...PARTNER_REVIEWS, PICKUP_QUOTE]) {
      expect(body, r.reviewer).toContain(flat(r.quote))
      // The quote follows its reviewer's own name in the paste, before the next reviewer's.
      const at = body.indexOf(`${r.reviewer} `)
      expect(at, r.reviewer).toBeGreaterThan(-1)
      expect(body.indexOf(flat(r.quote), at), r.reviewer).toBeGreaterThan(at)
    }
  })

  test('a reviewer shows as a first name and an initial', () => {
    // The initial is a surname's: the first of two in a Spanish name ("Ana Ventura Javier" is Ana V.), else the last.
    for (const r of [...PARTNER_REVIEWS, PICKUP_QUOTE]) {
      const [first, ...rest] = r.reviewer.split(' ')
      expect(rest.map((w) => `${first} ${w[0]}.`), r.reviewer).toContain(r.name)
    }
  })

  test('no quote names the operator or another seller, and each reviewer once', () => {
    for (const r of PARTNER_REVIEWS) expect(r.quote).not.toMatch(/lasanc|viator/i)
    expect(new Set(PARTNER_REVIEWS.map((r) => r.reviewer)).size).toBe(PARTNER_REVIEWS.length)
  })

  test('the translated ones are marked, as the listing marks them', () => {
    const body = flat(SOURCE)
    for (const r of PARTNER_REVIEWS) {
      const after = body.slice(body.indexOf(flat(r.quote)), body.indexOf(flat(r.quote)) + flat(r.quote).length + 80)
      expect(Boolean(r.translated), r.reviewer).toBe(/Translated by Google·See original \(Spanish\)/.test(after))
    }
  })

  test('the rating is the listing\'s that day', () => {
    expect(SOURCE).toContain(`${PARTNER_RATING.score}${PARTNER_RATING.count} reviews`)
  })

  test('no review is marked up and no quote carries stars of its own', () => {
    for (const f of ['components/ReviewCarousel.tsx', 'components/transfers/TransfersView.tsx', 'app/transfers/to/[area]/page.tsx', 'app/transfers/[resort]/page.tsx', 'app/transfers/page.tsx']) {
      expect(src(f), f).not.toMatch(/['"]@type['"]:\s*['"](Review|AggregateRating)['"]|aggregateRating/)
    }
    const carousel = src('components/ReviewCarousel.tsx')
    // The five stars belong to the rating line alone.
    expect(carousel.match(/<Star \/>/g)).toHaveLength(5)
    expect(carousel).toContain('reviews of the team that drives you')
  })

  test('a card\'s heavier phrase is a run of the review\'s own words', () => {
    for (const r of PARTNER_REVIEWS) {
      expect(r.highlight, r.reviewer).toBeTruthy()
      expect(r.quote, r.reviewer).toContain(r.highlight)
    }
  })

  test('the carousel: nothing moves by itself, the arrows are named and wrap, a move is spoken', () => {
    const carousel = src('components/ReviewCarousel.tsx')
    // No motion of its own (WCAG 2.2.2 does not arise): no animation, no timer that advances the cards.
    expect(carousel).not.toMatch(/setInterval|autoplay/i)
    expect(carousel).toContain('aria-label="Previous reviews"')
    expect(carousel).toContain('aria-label="Next reviews"')
    expect(carousel.match(/aria-controls=\{railId\}/g)).toHaveLength(2)
    // From the last card on to the first, and back.
    expect(carousel).toContain('const to = dir > 0 ? 0 : max')
    expect(carousel).toContain('aria-live="polite"')
    // Reduced motion: an instant move, no fade.
    expect(carousel).toContain("matchMedia('(prefers-reduced-motion: reduce)')")
    const css = src('app/globals.css')
    expect(css).not.toMatch(/@keyframes rv-/)
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{ \.rv-rail, \.rv-arrow, \.rv-cta \{ transition: none; \} \}/)
    // The arrows are never hidden: beside the cards from 1024px, under them below.
    expect(css).not.toMatch(/\.rv-arrow[^{]*\{[^}]*display: none/)
  })

  test('the band ends on the page\'s booking action, except where a sticky bar offers it', () => {
    expect(src('components/transfers/TransfersView.tsx')).toContain('className="rv--xfer"')
    expect(src('app/transfers/to/[area]/page.tsx')).toContain('className="rv--area"')
    const css = src('app/globals.css')
    // /transfers and the hotel pages show their sticky bar to 600px, the area pages theirs to 899px.
    expect(css).toContain('@media (max-width: 600px) { .rv--xfer .rv-act { display: none; } }')
    expect(css).toContain('@media (max-width: 899px) { .rv--area .rv-act { display: none; } }')
    expect(css).toMatch(/@media \(min-width: 900px\) \{ \.town-bar \{ display: none; \}/)
  })
})
