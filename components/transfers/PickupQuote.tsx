import { PICKUP_QUOTE } from '@/lib/partner-reviews'

/**
 * One short quote under the quote card's Book button, where the decision is made (Dec 12 2026, from MAPL Tours
 * Jamaica's line under its Book button): what a rider worries about at that moment is being picked up on time. Word for
 * word from a Google review (lib/partner-reviews PICKUP_QUOTE), with where it came from; no stars, no review markup.
 * Styles: .pickup-quote in globals.css.
 */
export default function PickupQuote() {
  return (
    <figure className="pickup-quote">
      <blockquote>
        <p>&ldquo;{PICKUP_QUOTE.quote}&rdquo;</p>
      </blockquote>
      <figcaption>
        <strong>{PICKUP_QUOTE.name}</strong> {PICKUP_QUOTE.note}
      </figcaption>
    </figure>
  )
}
