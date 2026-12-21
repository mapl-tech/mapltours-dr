import { describe, test, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { Stepper } from '../../components/checkout/one-page/fields'

/**
 * Dec 21 2026: the ride checkout's count row became the question "How many people are riding?"
 * (on our sister site a party of two was booked with the default 1). The stepper is shared with the
 * tour checkout ("Guests"), so the question is tied to it with `labelledBy`: the group's accessible
 * name is then the words on screen, and nothing changes where it is not used.
 */
describe('Stepper accessible names', () => {
  const noop = () => {}

  test('without labelledBy the group is named by its label, as before (the tour checkout)', () => {
    const html = renderToStaticMarkup(<Stepper value={2} min={1} max={12} onChange={noop} label="Guests" />)
    expect(html).toContain('role="group"')
    expect(html).toContain('aria-label="Guests"')
    expect(html).not.toContain('aria-labelledby')
    expect(html).toContain('aria-label="Fewer guests"')
    expect(html).toContain('aria-label="More guests"')
  })

  test('with labelledBy the group takes the visible question and keeps no second name', () => {
    const html = renderToStaticMarkup(<Stepper value={1} min={1} max={7} onChange={noop} label="Passengers" labelledBy="opc-pax-label" />)
    expect(html).toContain('aria-labelledby="opc-pax-label"')
    expect(html).not.toMatch(/role="group"[^>]*aria-label="Passengers"/)
    expect(html).not.toMatch(/aria-label="Passengers"/)
    // The buttons still say what they change.
    expect(html).toContain('aria-label="Fewer passengers"')
    expect(html).toContain('aria-label="More passengers"')
  })

  test('the ride checkout asks the question and no longer says "Same fare for 1 to 4" beside the count', async () => {
    const fs = await import('node:fs')
    const src = fs.readFileSync(new URL('../../components/transfers/one-page/OnePageTransfersCheckout.tsx', import.meta.url), 'utf8')
    expect(src).toContain('How many people are riding?')
    expect(src).toContain('labelledBy="opc-pax-label"')
    expect(src).toContain('id="opc-pax-label"')
    expect(src).not.toContain('Same fare for 1 to 4')
    // From five the count changes the price, so the line that says so stays, and only then.
    expect(src).toMatch(/\{item\.passengers > 4 && <span [^>]*>\{'Priced per person from\\u00A05'\}<\/span>\}/)
  })
})
