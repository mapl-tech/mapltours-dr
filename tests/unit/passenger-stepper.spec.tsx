import { describe, expect, test, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {}, back: () => {} }),
  usePathname: () => '/transfers',
  useSearchParams: () => new URLSearchParams(),
}))

import TransfersView from '../../components/transfers/TransfersView'

/**
 * The transfer quote's passenger stepper (components/transfers/TransfersView), from a live walk on Dec 12 2026: "Add
 * passenger" was not disabled at 7 and "Remove passenger" not at 1, and pressing either there did nothing. Each now
 * says it is unavailable at its end with aria-disabled, not disabled: a focused button that becomes disabled drops the
 * keyboard focus to the page (measured in Chrome and WebKit), and this one keeps it. Measured on the dev server in
 * Chrome at 1440 and WebKit (iPhone 13): focus stays on the button at both ends, axe 0 (session scratchpad, uifix/p4.mjs).
 */

const src = readFileSync(join(process.cwd(), 'components/transfers/TransfersView.tsx'), 'utf8')

describe('the passenger stepper at its ends', () => {
  test('rendered at its first count (one passenger), Remove says it is unavailable and Add does not; neither is disabled', () => {
    // The render warns about styled-jsx's attributes (no Next transform here); nothing it says matters to this test.
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    const html = renderToStaticMarkup(<TransfersView />)
    quiet.mockRestore()
    const row = html.slice(html.indexOf('class="xfer-pax-row"'), html.indexOf('class="xfer-pax-note"'))
    const remove = row.match(/<button[^>]*aria-label="Remove passenger"[^>]*>/)?.[0] ?? ''
    const add = row.match(/<button[^>]*aria-label="Add passenger"[^>]*>/)?.[0] ?? ''
    expect(remove).toContain('aria-disabled="true"')
    expect(add).not.toContain('aria-disabled')
    expect(`${remove}${add}`).not.toMatch(/\sdisabled(=|\s|>)/)
  })

  test('Add says so at the most a ride seats, and an unavailable button looks it without dimming its focus ring', () => {
    expect(src).toContain('aria-disabled={passengers <= 1 || undefined}')
    expect(src).toContain('aria-disabled={passengers >= MAX_TRANSFER_PASSENGERS || undefined}')
    // The presses stay clamped, so an unavailable button does nothing.
    expect(src).toContain('onClick={() => setPassengers((p) => Math.max(1, p - 1))}')
    expect(src).toContain('onClick={() => setPassengers((p) => Math.min(MAX_TRANSFER_PASSENGERS, p + 1))}')
    expect(src).toContain(".xfer-pax-row .btn-outline[aria-disabled='true'] { color: rgba(23, 22, 20, 0.35); border-color: var(--border); cursor: not-allowed; }")
    expect(src).toContain(".xfer-pax-row .btn-outline[aria-disabled='true']:hover { background: transparent; }")
    expect(src).not.toMatch(/\.xfer-pax-row[^{]*aria-disabled[^{]*\{[^}]*opacity/)
  })
})
