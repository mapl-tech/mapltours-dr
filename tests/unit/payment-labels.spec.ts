import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { STATEMENT_SUFFIX } from '@/lib/payment-labels'

// The owner, Dec 22 2026: "Can you add the the label to the sister sites as well and push? for the DR site it should be
// *DR". The shared Stripe account prints "MAPL TOURS" on a card statement; Stripe joins a payment's suffix to it with
// "* " and allows 22 characters in all, so this site's charges read "MAPL TOURS* DR".
describe('the card statement names this site', () => {
  it('fits after the shared account\'s prefix, in the characters Stripe allows', () => {
    expect(STATEMENT_SUFFIX).toBe('DR')
    expect(STATEMENT_SUFFIX).toMatch(/^[A-Z0-9 ]+$/)
    expect(`MAPL TOURS* ${STATEMENT_SUFFIX}`.length).toBeLessThanOrEqual(22)
  })

  it('is on every payment this site makes: the ride, tour and gift card checkouts', () => {
    for (const f of ['app/api/transfers/checkout/route.ts', 'app/api/checkout/route.ts', 'app/api/gifts/checkout/route.ts']) {
      expect(readFileSync(f, 'utf8'), f).toContain('statement_descriptor_suffix: STATEMENT_SUFFIX')
    }
  })

  it('starts a booking\'s payment on a fresh request key, so a checkout begun before the suffix is not refused after it', () => {
    // Stripe refuses a key reused with other details, and the suffix is a new one (v1 until Dec 22 2026).
    for (const f of ['app/api/transfers/checkout/route.ts', 'app/api/checkout/route.ts']) {
      expect(readFileSync(f, 'utf8'), f).toMatch(/idempotencyKey: `pi:\$\{bookingId\}:\$\{[^}]+stripe_payment_id \?\? 'v2'\}`/)
    }
  })
})
