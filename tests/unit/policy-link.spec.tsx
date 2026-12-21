import { describe, expect, test } from 'vitest'
import { readFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import PolicyLink, { POLICY_LAYER } from '../../components/PolicyLink'
import TourFacts from '../../components/TourFacts'
import { experiences } from '../../lib/experiences'

const src = (f: string) => readFileSync(f, 'utf8')

/**
 * "Full policy", under a tour's price on the desktop panel and in the tour's details, opens the cancellation policy in
 * place (Dec 21 2026, owner: "add the full policy popup"; first asked for on our sister site: "show the policy as a
 * popup and not redirect to a new page"). It is the checkout's own window, led by the plain-language answer.
 */
describe('"Full policy" opens the policy in place', () => {
  test('a real link, which works before the page\'s script has loaded, that says it opens a dialog and never asks for a new tab', () => {
    const html = renderToStaticMarkup(<PolicyLink style={{ color: 'white' }}>Full policy</PolicyLink>)
    expect(html).toBe('<a href="/terms" aria-haspopup="dialog" style="color:white">Full policy</a>')
    const facts = renderToStaticMarkup(<TourFacts exp={experiences.find((e) => e.id === 104)!} />)
    expect(facts).toMatch(/<a href="\/terms" aria-haspopup="dialog" class="[^"]+">Full policy<\/a>/)
  })

  test('a plain click opens the popup; a guest who asks for a new tab still gets one', () => {
    const s = src('components/PolicyLink.tsx')
    expect(s).toContain('if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return')
    expect(s).toMatch(/e\.preventDefault\(\)\s+e\.stopPropagation\(\)\s+e\.currentTarget\.focus\(\{ preventScroll: true \}\)\s+setOpen\(true\)/)
  })

  test('every "Full policy" on the site is this link', () => {
    for (const f of ['components/ExperienceDetail.tsx', 'components/TourFacts.tsx']) {
      expect(src(f), f).toMatch(/<PolicyLink[^>]*>\{t\('Full policy'\)\}<\/PolicyLink>/)
      expect(src(f), f).not.toContain('href="/terms"')
      expect(src(f), f).not.toContain('opens in a new tab')
    }
  })

  test('it is the checkout\'s window on the cancellation clause, in English to a screen reader, with clicks kept inside it', () => {
    const s = src('components/PolicyLink.tsx')
    expect(s).toContain('<LegalModal kind="terms" answer="cancellation"')
    expect(s).toMatch(/createPortal\(\s*<div lang="en" style=\{\{ position: 'relative', zIndex: POLICY_LAYER \}\} onClick=\{\(e\) => e\.stopPropagation\(\)\}>/)
    expect(s).toContain('document.body')
  })

  test('it opens on the cancellation clause with Reduce Motion on too: nothing in the window blends between its two shapes', () => {
    const css = src('app/globals.css')
    // The site's rule for everyone who asks for less motion: a one-frame transition on everything, this window aside.
    expect(css).toMatch(/transition-duration: 0\.001ms !important/)
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.legal-sheet, \.legal-dialog \{ animation: none; \}[\s\S]{0,400}\.legal-sheet, \.legal-sheet \*, \.legal-dialog, \.legal-dialog \* \{ transition-property: none !important; \}\s*\}/)
    expect(css).toContain('.legal-sheet:focus, .legal-dialog:focus { outline: none; }')
  })

  test('above the details dialog and below the trip notice, whatever the window\'s own layers are', () => {
    const sheet = Number(/position: 'fixed', inset: 0, zIndex: (\d+)/.exec(src('components/TourDetailsSheet.tsx'))?.[1])
    const notice = Number(/position: 'fixed', zIndex: (\d+)/.exec(src('components/TripNotice.tsx'))?.[1])
    expect(sheet).toBeGreaterThan(0)
    expect(POLICY_LAYER).toBeGreaterThan(sheet)
    expect(POLICY_LAYER).toBeLessThan(notice)
    // Shared with the checkouts, and its layers are pinned there (consent-wiring.spec): the lift is the wrapper's.
    expect(src('components/checkout/LegalModal.tsx')).toContain('zIndex: 1000')
  })
})
