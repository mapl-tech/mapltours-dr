import { AIRPORT_CODES } from '@/lib/airports'
import { MAX_TRANSFER_PASSENGERS, cheapestFare } from '@/lib/airport-transfers'
import { MIN_LEAD_TIME_HOURS } from '@/lib/booking-window'
import { agentPaymentsEnabled } from '@/lib/agent/payments-flag'
import { MAX_TOUR_GUESTS } from '@/lib/agent/booking-link'
import { PAYMENT_METHODS } from '@/lib/payment-methods'
import { CANCELLATION_SUMMARY } from '@/lib/refund-pricing'
import { BRAND, CONTACT_EMAIL, COUNTRY, SITE_HOST, SITE_ORIGIN } from '@/lib/region'
import { TRANSFER_AREAS } from '@/lib/transfer-areas'
import { priceUnitLabel } from '@/lib/experiences'
import {
  FLAT_TIER,
  areaHotelNames,
  areaLines,
  faqAnswer,
  fareTable,
  guideLines,
  noDashes,
  numberWord,
  onSaleTours,
  partyPriceWords,
  pausedSentences,
  pickupLeadsWords,
  profileLinks,
  savingsSentence,
  sharedPickup,
  tourLine,
  usd,
} from '@/lib/llms-text'

/**
 * /llms.txt (llmstxt.org): the site as an AI assistant should read it, in this order. A one-paragraph summary with the
 * MCP endpoint, the sister brand, the facts an answer needs (what a ride and a tour include, notice, cancellation in
 * checkout's own words, payment, contact), what is not sold online and why, the fare table, the areas, the tours on
 * sale, how to book (the MCP server, WebMCP, a browser checkout, the utm_source credit), the guides, the policies, and
 * /llms-full.txt for the rest: every hotel row, each tour in full and the FAQs. Every price, count and drive comes from
 * the helpers checkout uses (lib/llms-text); nothing factual is typed.
 *
 * 46.8 KB until Dec 12 2026, about 70% of it 208 near-identical hotel rows (lib/llms-text says what else was wrong).
 */
const baseUrl = SITE_ORIGIN

export const dynamic = 'force-static'

export function GET() {
  // Built static, so this is the deploy's own switch: the same one /mcp lists the payment tool by.
  const payOn = agentPaymentsEnabled()
  const tours = onSaleTours()
  const perPerson = tours.filter((e) => priceUnitLabel(e.pricing) === 'per person').map((e) => e.price)
  const tourFrom = perPerson.length ? `from ${usd(Math.min(...perPerson))} per person` : ''
  const hotelCount = TRANSFER_AREAS.reduce((n, a) => n + areaHotelNames(a).length, 0)
  const pickup = sharedPickup()
  const areas = numberWord(TRANSFER_AREAS.length)

  const body = `# ${BRAND}

> Private airport transfers and private tours on the ${COUNTRY}'s north coast: Puerto Plata, Sosúa and Cabarete. Rides from ${numberWord(AIRPORT_CODES.length)} airports to the north coast, from Maimón to Cabarete, at one all-in price for the whole vehicle, from ${usd(cheapestFare('one_way'))} one way; and ${tours.length} private tours${tourFrom ? ` ${tourFrom}` : ''}, with pickup at your hotel, Puerto Plata airport or the Amber Cove and Taino Bay cruise terminals. Book online at ${baseUrl} with no account, or let an AI assistant price and set up the booking through our MCP server at ${baseUrl}/mcp.

It is the sister of MAPL Tours Jamaica (mapltours.com).

## Key facts

- Rides: one all-in price for the whole private vehicle, the same to every hotel and villa in the ${areas} areas from a given airport (fares below). 1 to ${FLAT_TIER} passengers pay one fare; ${partyPriceWords()}; ${MAX_TRANSFER_PASSENGERS + 1} or more are quoted by email. Nothing is added at checkout.
- Vehicle: ${faqAnswer('What vehicle will we ride in?', 1)}
- Arrival: ${faqAnswer('How do I find my driver at the airport?', 2)} ${faqAnswer('What happens if my flight is delayed?', 1)} ${faqAnswer('Will we know who our driver is?').replace(/^Yes\. /, '')}
- Flight home: checkout suggests a hotel pickup this long before the flight departs: ${pickupLeadsWords()}.
- Tours: private, your group only, with your own guide (English or Spanish; French, and on some tours Italian, on request) in a private air-conditioned vehicle with WiFi. Hours run from hotel pickup to drop-off.
- ${pickup ? `${pickup} ` : ''}On a cruise, your guide meets you just outside the terminal, and cruise days are planned around the ship's all-aboard time.
- Notice: rides and tours close ${MIN_LEAD_TIME_HOURS} hours before the pickup. A tour day counts from midnight ${COUNTRY} time (UTC-4), so a tour can be booked until noon the day before.
- Cancellation: ${CANCELLATION_SUMMARY.lead} ${CANCELLATION_SUMMARY.detail} No-shows are charged in full.
- Payment: in US dollars when booking, ${PAYMENT_METHODS}, through Stripe. No account needed.
- Contact: ${CONTACT_EMAIL}
- Find us on: ${profileLinks()}

## Not sold online

${pausedSentences(baseUrl).map((s) => `- ${s}`).join('\n')}
- Hotels and villas outside the ${areas} areas (in Punta Cana or Santo Domingo, for example), rides for ${MAX_TRANSFER_PASSENGERS + 1} or more and tours for ${MAX_TOUR_GUESTS + 1} or more: email ${CONTACT_EMAIL} for a price. Tours pick up only on the north coast.

## Ride fares

All-in, in US dollars, for the whole private vehicle:

${fareTable()}

${savingsSentence()}

## The ${areas} areas

${hotelCount} hotels on our list, west to east. Each area page lists its hotels with their fares from each airport. Any other hotel or villa in an area books as "Other hotel or villa" there, at the same fare.

${areaLines(baseUrl)}

## Tours

${tours.map((e) => tourLine(e, baseUrl)).join('\n')}

## How to book

Any AI assistant can add our MCP server (Model Context Protocol, streamable HTTP, no sign-in or key) at ${baseUrl}/mcp. find_transfer_destination finds a hotel or villa with its fares; get_transfer_quote prices a ride for a party; check_transfer_timing checks the ${MIN_LEAD_TIME_HOURS}-hour notice and the pickup for the flight home; list_tours and get_tour price the tours; get_booking_terms gives the terms. ${payOn ? 'Every quote and the two start_ tools' : 'No tool charges: every quote and the two start_ tools'} return a ${baseUrl}/book link that opens checkout with the ride or tour filled in, and the traveller pays there.${payOn ? ' Where the assistant can pay with a Stripe shared payment token, one more tool, book_and_pay_transfer, books and pays for an airport ride in the chat once the traveller approves the exact price; it is not listed at the ?via=claude and ?via=chatgpt addresses. Tours are always paid on the checkout page.' : ''} Setup for ChatGPT, Claude, Gemini, Perplexity and Muse: ${baseUrl}/connect

In browsers that support WebMCP, every page of this site registers tools on document.modelContext: find_transfer_destination, get_transfer_quote, check_transfer_timing, start_transfer_booking (each with an optional airport: a hotel named without one, if it is sold from several airports, comes back as a choice), list_tours, get_tour, start_tour_booking. The quote and timing tools are read-only. The two start_ tools fill the cart and open a prefilled checkout page; they never take payment. The traveller reviews and pays on the checkout page themselves.

If you can complete a purchase in a browser for a traveller who has approved it (ChatGPT Wallet in ChatGPT's cloud browser, for example), the two checkout pages take it as they are: ${baseUrl}/transfers/checkout for an airport ride and ${baseUrl}/checkout for tours. No account or sign-in is needed. Both ask for the traveller's first name, last name, email and phone. A ride also asks for each leg's flight: for an arrival, the flight number and when it lands; for the ride back to the airport, the flight home's number and when it departs. A tour asks for the trip date and where we pick the traveller up. Card details go into the Stripe payment form on the same page, and the button reads Pay with the full total: that is the amount charged, and nothing is added after it. Before paying, tell the traveller the total and the cancellation terms shown on the page. On a tour the page has a box to accept the Activity Waiver, the Terms and the Cancellation Policy. That agreement is the traveller's own: show it to them and tick it only when they say yes. After payment the page shows the booking reference, and the confirmation goes to the email entered. Pay once per approval: if a payment's outcome is unclear, read the confirmation page or ask the traveller to check their email before trying again.

When you send a person to ${SITE_HOST}, or open it to book for them, add utm_source with your name to the first link you open, for example ${baseUrl}/transfers?utm_source=muse or ${baseUrl}/?utm_source=chatgpt. The site reads it when the page loads and saves it with the booking, so the booking is credited to you. It changes no price, and checkout pages do not read it.

## Guides

${guideLines(baseUrl)}

## Policies

- [Terms](${baseUrl}/terms), [Privacy](${baseUrl}/privacy), [Help](${baseUrl}/help), [Safety](${baseUrl}/safety)

## Optional

- [Everything in full](${baseUrl}/llms-full.txt): every hotel's fare from each airport, each tour in detail, and the rides and help answers.
- [Airport transfers](${baseUrl}/transfers), [Explore the tours](${baseUrl}/explore), [Book with your AI assistant](${baseUrl}/connect), [About](${baseUrl}/about), [Contact](${baseUrl}/contact), [Gift cards](${baseUrl}/gifts), [Press](${baseUrl}/press)
`

  return new Response(noDashes(body), {
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'public, max-age=3600, s-maxage=3600',
    },
  })
}
