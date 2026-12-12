import { BRAND, SITE_HOST } from './region'
import { bookingRef } from './dispatch'

/**
 * How this site's PaymentIntents name themselves (Dec 12 2026).
 *
 * The Stripe account is shared with MAPL Tours Jamaica (owner, Dec 12 2026), so its Dashboard lists
 * both sites' payments side by side, and a refund made there by hand has to be made on the right one.
 * Every intent this site mints (the tour, ride and gift card checkouts) carries the site in its
 * metadata and a description naming the brand and the booking or gift card. Nothing reads them to
 * decide anything: a payment is matched to its booking by the database, as before.
 */

/** metadata.site on every PaymentIntent this site mints. */
export const PAYMENT_SITE = SITE_HOST

/** "MAPL Tours Dominican Republic MAPL-1A2B3C4D": the booking reference the guest's confirmation shows. */
export function bookingPaymentDescription(bookingId: string): string {
  return `${BRAND} ${bookingRef(bookingId)}`
}

/**
 * A gift card's reference in Stripe: its id's first eight characters, never its code. The code is a
 * bearer instrument, and anyone who can read the Dashboard must not be able to spend it.
 */
export function giftRef(giftCardId: string): string {
  return 'GIFT-' + giftCardId.slice(0, 8).toUpperCase()
}

/** "MAPL Tours Dominican Republic GIFT-1A2B3C4D". */
export function giftPaymentDescription(giftCardId: string): string {
  return `${BRAND} ${giftRef(giftCardId)}`
}
