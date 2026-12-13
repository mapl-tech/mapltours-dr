import { describe, expect, test } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

/**
 * The site wears MAPL Tours Dominican Republic's own colours (owner, Dec 6 2026: "the site does not follow the
 * brand colors"): the logo's flag navy and red, its panel blue and, on dark ground, its sky blue. The code came
 * from a site whose brand is black, gold and green, and that gold kept the buttons, labels and icons until this
 * pass, so this pins the tokens to the logo files and refuses the old gold and green anywhere the site ships.
 */

const ROOT = process.cwd()
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')

function walk(dir: string): string[] {
  return readdirSync(join(ROOT, dir)).flatMap((name) => {
    const rel = `${dir}/${name}`
    return statSync(join(ROOT, rel)).isDirectory() ? walk(rel) : /\.(tsx?|mts|css|html)$/.test(name) ? [rel] : []
  })
}

/** Gold, its ink and its washes, and the green of the old flag ring, as hex and as rgba. */
const OLD_BRAND = /#(?:C9A94E|D6BB63|1A1508|5A4A16|6E5A1C|C4A44A|A58326|E2CB7E|E8CB7A|322B1D|26231E|009B3A|FFB300|A68B3C|B7873A|B8942F|8A6224)\b|rgba\(\s*(?:201,\s*169,\s*78|214,\s*187,\s*99|196,\s*164,\s*74|166,\s*139,\s*60|255,\s*199,\s*90|255,\s*179,\s*0)\b/gi

/** Not part of this pass, each for a reason. */
const LEFT_AS_IS: Record<string, string> = {
  // A fallback inside var(--gold-dim, ...) that never renders (--gold-dim is always set); the checkout's own files
  // were not touched in this pass.
  'components/checkout/LegalModal.tsx': 'checkout file, unrendered fallback',
}

describe("the site wears the logo's colours", () => {
  test("the brand tokens are the logo's own, read from the logo files", () => {
    const css = read('app/globals.css')
    const logo = read('public/mapl-logo.svg').toUpperCase()
    const darkLogo = read('public/mapl-logo-dark.svg').toUpperCase()
    for (const [token, hex] of [['--brand-navy', '#002D62'], ['--brand-red', '#CE1126'], ['--brand-blue', '#0A44A6']]) {
      expect(css, token).toMatch(new RegExp(`${token}:\\s*${hex};`, 'i'))
      expect(logo, `${hex} in the logo`).toContain(hex)
    }
    expect(css).toMatch(/--brand-sky:\s*#4F8EF7;/i)
    expect(darkLogo).toContain('#4F8EF7')
    // The roles take the brand: the call to action is the flag red with white, the ink accent the flag navy.
    expect(css).toMatch(/--cta:\s*var\(--brand-red\);/)
    expect(css).toMatch(/--cta-ink:\s*#FFFFFF;/i)
    expect(css).toMatch(/--accent:\s*var\(--brand-navy\);/)
    expect(css).toMatch(/--accent-text:\s*var\(--brand-navy\);/)
    // The shared code's names point at those roles.
    for (const [alias, role] of [['--gold', '--cta'], ['--gold-hover', '--cta-hover'], ['--gold-ink', '--cta-ink'], ['--gold-text', '--accent-text'], ['--gold-warm', '--accent-on-dark'], ['--gold-dim', '--accent-wash']]) {
      expect(css, alias).toMatch(new RegExp(`${alias}:\\s*var\\(${role}\\);`))
    }
    expect(css).toMatch(/--focus-ring:\s*var\(--brand-red\);/)
    expect(css).toMatch(/\*:focus-visible \{\s*outline: 2px solid var\(--focus-ring\) !important;/)
    expect(css).toMatch(/--bg-dark:\s*#001B3D;/i)
  })

  test('no gold or green of the old brand is left in what the site ships', () => {
    const offenders: string[] = []
    // The emails too since Dec 12 2026 (the emails, the trip tips, the sign-in templates and the contact signature took the
    // logo's red and navy in place of MAPL Tours Jamaica's gold).
    for (const f of ['app', 'components', 'lib', 'emails', 'supabase/templates'].flatMap(walk)) {
      if (LEFT_AS_IS[f]) continue
      const hits = read(f).match(OLD_BRAND)
      if (hits) offenders.push(`${f}: ${Array.from(new Set(hits)).join(', ')}`)
    }
    expect(offenders).toEqual([])
    // The exceptions are still needed (a cleared one comes off the list).
    for (const f of Object.keys(LEFT_AS_IS)) expect(read(f).match(OLD_BRAND), f).toBeTruthy()
  })

  // Owner, Dec 6 2026: "Do not change the stripe payment". The card form's own theme is as it was, and the pay
  // buttons, the phone's pay bar and the gift card's payment box keep their near-black through one pinned rule.
  test('the payment step keeps the colours it had', () => {
    for (const f of ['components/checkout/StripePaymentPanel.tsx', 'components/checkout/one-page/DeferredPaymentPanel.tsx']) {
      const src = read(f)
      expect(src, f).toContain("colorPrimary: '#171614',")
      expect(src, f).toContain("'.Tab--selected': { borderColor: '#171614', backgroundColor: '#171614', color: '#fff' },")
    }
    expect(read('app/globals.css')).toMatch(
      /\[data-checkout-cta\],\s*\.opc-sticky,\s*div:has\(> \.btn-primary\[data-checkout-cta\]:not\(\.opc-pay\)\) \{\s*--accent: #171614;\s*--accent-hover: #2A2926;\s*\}/,
    )
  })
})
