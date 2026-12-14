import { AIRPORT_CODES, AIRPORTS } from '@/lib/airports'
import { MAX_TRANSFER_PASSENGERS, cheapestFare } from '@/lib/airport-transfers'
import { TRANSFER_FAQS } from '@/lib/airport-transfers-content'
import { MAX_TOUR_GUESTS } from '@/lib/agent/booking-link'
import { MIN_LEAD_TIME_HOURS } from '@/lib/booking-window'
import { HELP_CATEGORIES } from '@/lib/help-faqs'
import { PAYMENT_METHODS } from '@/lib/payment-methods'
import { CANCELLATION_SUMMARY } from '@/lib/refund-pricing'
import { BRAND, CONTACT_EMAIL, COUNTRY, SITE_ORIGIN } from '@/lib/region'
import { TRANSFER_AREAS, areaName, areaPath } from '@/lib/transfer-areas'
import {
  FLAT_TIER,
  areaHotelNames,
  areaFacts,
  areaFareWords,
  areaHotelRows,
  fareTable,
  guideLines,
  noDashes,
  numberWord,
  onePricePerAirport,
  onSaleTours,
  partyPriceWords,
  pausedSentences,
  pickupLeadsWords,
  profileLinks,
  savingsSentence,
  tourBlock,
  usd,
} from '@/lib/llms-text'

/**
 * /llms-full.txt: everything /llms.txt points to, in one file for an assistant that wants it all: the ride rules and
 * fares, every hotel on the card by area with its fare and page from each airport, each tour on sale in full, the
 * rides answers from /transfers, the help answers from /help, and the guides. Built from the same helpers as llms.txt
 * and checkout (lib/llms-text), so the two files and the pages agree.
 */
const baseUrl = SITE_ORIGIN

export const dynamic = 'force-static'

/**
 * Left out of the rides answers here: the ride rules at the top of this file state the same from the rate card, and
 * the page's answer still calls parties of five to seven "priced per person", which reads as five times the fare (five
 * pay the 1 to 4 fare; six and seven a little more).
 */
const STATED_ABOVE = new Set(['Is the price really flat for 1–4 passengers?'])

export function GET() {
  const tours = onSaleTours()
  const areas = numberWord(TRANSFER_AREAS.length)
  const hotelCount = TRANSFER_AREAS.reduce((n, a) => n + areaHotelNames(a).length, 0)
  const faq = (items: { q: string; a: string }[]) => items.map((f) => `### ${f.q}\n\n${f.a}`).join('\n\n')

  const body = `# ${BRAND}: everything in full

> Private airport transfers and private tours on the ${COUNTRY}'s north coast (Puerto Plata, Sosúa and Cabarete), booked and paid online at ${baseUrl}, or through an AI assistant with the MCP server at ${baseUrl}/mcp. This is the long form of ${baseUrl}/llms.txt.

## Ride rules

- One all-in price for the whole private vehicle, from the airport the flight lands at (${AIRPORT_CODES.map((c) => `${AIRPORTS[c].city}, ${c}`).join('; ')}) to the hotel or villa, or back: from ${usd(cheapestFare('one_way'))} one way. The fare depends on the airport, not the hotel: every hotel and villa in the ${areas} areas has the same fare from a given airport.
- 1 to ${FLAT_TIER} passengers pay one fare; ${partyPriceWords()}; the vehicle seats ${MAX_TRANSFER_PASSENGERS}. ${MAX_TRANSFER_PASSENGERS + 1} or more are quoted by email at ${CONTACT_EMAIL}.
- A round trip is the ride to the hotel and the ride back to the airport, booked together. ${savingsSentence()}
- Every ride includes meet and greet just outside arrivals with a sign with your name, flight tracking (a late landing moves the pickup at no extra charge), and an email before the pickup with the driver's name, the vehicle, its plate and how to reach them. Nothing is added at checkout.
- For the flight home, checkout suggests a hotel pickup this long before the flight departs: ${pickupLeadsWords()}.
- Booking closes ${MIN_LEAD_TIME_HOURS} hours before the pickup, on ${COUNTRY} time (UTC-4, no daylight saving). Sooner than that, email ${CONTACT_EMAIL}.
- A hotel or villa outside the ${areas} areas (in Punta Cana or Santo Domingo, for example) is quoted by email at ${CONTACT_EMAIL}; it cannot be booked online.

## Ride fares

All-in, in US dollars, for the whole private vehicle:

${fareTable()}

## Hotels by area

${hotelCount} hotels on our list, in ${areas} areas west to east. Each line is one hotel and its booking page from each airport${onePricePerAirport() ? ', at the fares in the table above (the same for every hotel from a given airport)' : ', with its fare for 1 to ' + FLAT_TIER + ' passengers'}. A hotel or villa that is not listed books as "Any other hotel or villa" in its area, at the same fare.

${TRANSFER_AREAS.map((a) => `### [${areaName(a)}](${baseUrl}${areaPath(a)})\n\n${areaFacts(a)} For 1 to ${FLAT_TIER} passengers: ${areaFareWords(a)}.\n\n${areaHotelRows(a, baseUrl)}`).join('\n\n')}

## Tours on sale

${tours.length} private tours: your group only, with your own guide and air-conditioned vehicle, picked up and brought back. Booking closes ${MIN_LEAD_TIME_HOURS} hours before the tour day starts (midnight ${COUNTRY} time), so a tour can be booked until noon the day before; tours are booked online for 1 to ${MAX_TOUR_GUESTS} guests. Every total below is all-in, the price checkout charges.

${tours.map((e) => tourBlock(e, baseUrl)).join('\n\n')}

## Not sold online

${pausedSentences(baseUrl).map((s) => `- ${s}`).join('\n')}
- Rides for ${MAX_TRANSFER_PASSENGERS + 1} or more passengers, tours for ${MAX_TOUR_GUESTS + 1} or more guests, and any hotel or villa outside the ${areas} areas: email ${CONTACT_EMAIL} for a price.

## Booking terms

- Cancellation: ${CANCELLATION_SUMMARY.lead} ${CANCELLATION_SUMMARY.detail} No-shows are charged in full.
- Payment: in US dollars when booking, ${PAYMENT_METHODS}, through Stripe. No account is needed.
- Contact: ${CONTACT_EMAIL}
- Find us on: ${profileLinks()}
- [Terms](${baseUrl}/terms) and [Privacy](${baseUrl}/privacy)

## Airport transfer answers (from ${baseUrl}/transfers)

${faq(TRANSFER_FAQS.filter((f) => !STATED_ABOVE.has(f.q)))}

## Help answers (from ${baseUrl}/help)

${HELP_CATEGORIES.filter((c) => !c.markedUpOn).map((c) => `### ${c.label}\n\n${c.faqs.map((f) => `**${f.q}** ${f.a}`).join('\n\n')}`).join('\n\n')}

## Guides

${guideLines(baseUrl)}
`

  return new Response(noDashes(body), {
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'public, max-age=3600, s-maxage=3600',
    },
  })
}
