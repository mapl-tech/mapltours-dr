import { experiences as catalog, slugify, priceUnitLabel, placeLabel, isZonePriced, isPerPersonByArea, zonePrices, type Experience } from '@/lib/experiences'
import { isTourPaused } from '@/lib/tour-pause'
import { TOUR_ZONES, TOUR_ZONE_LABEL } from '@/lib/tour-zones'
import {
  DESTINATIONS,
  ZONES,
  ZONE_ORDER,
  getTransferPrice,
  reopensAhead,
  ROUND_TRIP_DISCOUNT,
  MAX_TRANSFER_PASSENGERS,
} from '@/lib/airport-transfers'
import { AIRPORTS, AIRPORT_CODES } from '@/lib/airports'
import { BLOG_POSTS } from '@/lib/blog'
import { agentPaymentsEnabled } from '@/lib/agent/payments-flag'
import { ADMIN_CHARGE_PERCENT } from '@/lib/refund-pricing'
import { BRAND, COUNTRY, SITE_HOST, SITE_ORIGIN } from '@/lib/region'
import { TRANSFER_AREAS, areaAirports, areaHeading, areaHotels, areaPath, fareWords } from '@/lib/transfer-areas'

const baseUrl = SITE_ORIGIN

export const dynamic = 'force-static'

// What an assistant may offer: a paused tour (lib/tour-pause) is not listed,
// counted or priced here until it is back on sale.
const experiences = catalog.filter((e) => !isTourPaused(e.id))

export function GET() {
  // Built static, so this is the deploy's own switch: the same one /mcp lists the payment tool by.
  const payOn = agentPaymentsEnabled()
  // Everything factual below is DERIVED, never typed in: this file is read
  // verbatim by answer engines, so a stale sentence here is a model
  // confidently offering a traveller a ride or a tour that does not exist.
  const categories = Array.from(new Set(experiences.map((e) => e.category))).sort()
  const list = (xs: string[]) =>
    xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs[0] ?? ''
  const tourCount = experiences.length
  const hotelCount = new Set(DESTINATIONS.filter((d) => d.hotelId).map((d) => d.hotelId)).size
  const regions = TOUR_ZONES.map((z) => TOUR_ZONE_LABEL[z])
  const airportNames = AIRPORT_CODES.map((c) => `${AIRPORTS[c].name} (${c})`)

  // Ride fares, derived from the live rate card so every figure below is the
  // exact amount checkout charges today. Answer engines lift these lines
  // verbatim ("PUJ to X costs $Y one-way"), so each hotel from each airport
  // gets its own answer-shaped row rather than a range to guess inside.
  const priced = DESTINATIONS.flatMap((dest) => {
    const ow = getTransferPrice(dest.id, 'one_way')
    const rt = getTransferPrice(dest.id, 'round_trip')
    return ow === null || rt === null ? [] : [{ dest, ow, rt }]
  })
  const cheapest = priced.length ? priced.reduce((a, b) => (b.ow < a.ow ? b : a)) : null
  const dearest = priced.length ? priced.reduce((a, b) => (b.ow > a.ow ? b : a)) : null
  // The showcase sentence names a hotel from the home airport (Puerto Plata's, the nearest to every hotel), never a closed one.
  const example =
    priced.find((p) => ZONES[p.dest.zone].home && p.dest.hotelId && !reopensAhead(p.dest.reopens)) ?? priced[0]
  const roundTripPct = Math.round(ROUND_TRIP_DISCOUNT * 100)
  // What a round trip really saves against two one-ways, hotel by hotel: the rate is 1.8 times the one-way, and
  // each guest price is rounded up to the dollar, so the saving runs a little either side of the rate's 10%.
  const savings = priced.map((p) => 1 - p.rt / (2 * p.ow))
  const saveLo = savings.length ? Math.floor(Math.min(...savings) * 100) : roundTripPct
  const saveHi = savings.length ? Math.ceil(Math.max(...savings) * 100) : roundTripPct
  const roundTripSaving = saveLo === saveHi ? `${saveLo}%` : `about ${roundTripPct}% (${saveLo}% to ${saveHi}%, by hotel)`
  const rateSections = AIRPORT_CODES.map((code) => {
    const zones = ZONE_ORDER.filter((z) => ZONES[z].airport === code)
    const areas = zones.map((z) => {
      const rows = priced
        .filter((p) => p.dest.zone === z)
        .sort((a, b) => Number(!a.dest.hotelId) - Number(!b.dest.hotelId) || a.dest.name.localeCompare(b.dest.name))
        .map((p) => `- [${p.dest.name}](${baseUrl}/transfers/${p.dest.id}): $${p.ow} one-way / $${p.rt} round-trip${reopensAhead(p.dest.reopens) ? ` (reopening ${reopensAhead(p.dest.reopens)})` : ''}`)
        .join('\n')
      return `#### ${ZONES[z].label} (${ZONES[z].duration})\n\n${rows}`
    })
    return `### From ${AIRPORTS[code].name} (${code})\n\n${areas.join('\n\n')}`
  }).join('\n\n')

  // One line per area page (lib/transfer-areas): its hotels, and its fare and drive from each airport, all from the card.
  const areaLines = TRANSFER_AREAS.map((a) => {
    const named = areaHotels(a).filter((h) => !h.other).length
    const from = areaAirports(a).map((x) => `${x.code} ${fareWords(x.oneWay)} one-way / ${fareWords(x.roundTrip)} round-trip, ${x.drive}`).join('; ')
    return `- [${areaHeading(a)}](${baseUrl}${areaPath(a)}): ${named} ${named === 1 ? 'hotel' : 'hotels'} and any other hotel or villa there, per vehicle for 1 to 4 passengers: ${from}.`
  }).join('\n')

  // Each tour is sold in the one region its operator picks up from: that region's price, and where else to ask.
  const zonePriceLine = (exp: Experience) => {
    const p = exp.pricing
    const perHead = isPerPersonByArea(p)
    const flatGroup = !perHead && !p.perPersonAddon
    const areas = zonePrices(p, flatGroup ? p.tierMax : 1)
    return `${perHead ? 'Per person' : flatGroup ? `One price for up to ${p.tierMax} people` : 'For 1 person, each guest adding to it'}, with hotel pickup in ${areas.map((a) => `${TOUR_ZONE_LABEL[a.zone]} ($${a.price})`).join(', ')}; staying elsewhere, ask for a price`
  }
  const experienceLines = experiences
    .map((exp) => {
      const url = `${baseUrl}/experience/${slugify(exp.title)}`
      const fromHotel = exp.fromHotel ? ` ${exp.fromHotel}` : ''
      const price = isZonePriced(exp.pricing) ? zonePriceLine(exp) : `$${exp.price} ${priceUnitLabel(exp.pricing)}`
      // The duration runs hotel pickup to drop-off here (lib/experiences), so say so rather than leave it to be read as time at the activity.
      const hours = exp.duration === 'Full day' ? 'A full day, hotel to hotel' : `About ${exp.duration}, hotel to hotel`
      const summary = `${placeLabel(exp)}. ${exp.category}. ${hours}. ${price}. ${exp.description}${fromHotel}`
      return `- [${exp.title}](${url}): ${summary}`
    })
    .join('\n')

  const headlinePrices = (e: Experience) => (isZonePriced(e.pricing) ? zonePrices(e.pricing, 1).map((z) => z.price) : [e.price])
  // Per-person tours and tours priced for the party (a buggy or a couple) are quoted apart: one range labelled "per
  // person" would print a couple's price as one guest's (Dec 10 2026).
  const range = (xs: number[]) => (Math.min(...xs) === Math.max(...xs) ? `$${xs[0]}` : `$${Math.min(...xs)} to $${Math.max(...xs)}`)
  const perHeadPrices = experiences.filter((e) => e.pricing.mode !== 'group' || e.pricing.perPersonAddon).flatMap(headlinePrices)
  const partyTours = experiences.filter((e) => e.pricing.mode === 'group' && !e.pricing.perPersonAddon)
  const partyPrices = partyTours.flatMap(headlinePrices)
  const partySizes = Array.from(new Set(partyTours.map((e) => e.pricing.tierMax))).sort((a, b) => a - b).map(String)
  const tourRange = [
    perHeadPrices.length ? `${range(perHeadPrices)} per person` : '',
    partyPrices.length ? `${range(partyPrices)} for up to ${list(partySizes)} people on the tours priced for the party` : '',
  ].filter(Boolean).join(', or ')

  const blogLines = BLOG_POSTS
    .slice()
    .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime())
    .map((post) => `- [${post.title}](${baseUrl}/blog/${post.slug}): ${post.excerpt}`)
    .join('\n')

  const body = `# ${BRAND}

> Private airport transfers and tours on the ${COUNTRY}'s north coast. Rides from ${list(airportNames)} to ${hotelCount} hotels, resorts and villas at one flat price per vehicle; ${tourCount} private tours with pickup in ${list(regions)}, at your hotel, Puerto Plata airport or the Amber Cove and Taino Bay cruise terminals. Booked and paid online, no account needed.

${BRAND} sells flat-rate private airport rides from ${AIRPORT_CODES.length} airports to the north coast, from Maimón to Cabarete, and private day tours from Puerto Plata, both run by one local operator. Every tour is for your group only, in its own air-conditioned vehicle with a guide, and picks you up at your hotel or your cruise terminal. Every price is in USD, all-in, nothing added at checkout. It is the sister of MAPL Tours Jamaica (mapltours.com).

Tagline: "Discover the Dominican Republic beyond the resort."

## Core pages

- [Home](${baseUrl}/): Every tour with a picture or film, its price and a booking button.
- [Explore](${baseUrl}/explore): The ${tourCount} tours, filterable by category (${list(categories)}) and by where you are staying.
- [Airport transfers](${baseUrl}/transfers): Flat-rate private rides from ${list(AIRPORT_CODES.map((c) => `${AIRPORTS[c].city} (${c})`))}. Choose the airport you land at, then your hotel: one all-in price per vehicle for 1 to 4 passengers (the vehicle seats ${MAX_TRANSFER_PASSENGERS}; 5 to ${MAX_TRANSFER_PASSENGERS} are priced per person)${cheapest ? `, from $${cheapest.ow} one-way` : ''}; round trips cost ${roundTripSaving} less than two one-ways. Every hotel's exact fare from each airport is listed under "Airport transfer rates" below. Includes meet and greet with a name sign just outside arrivals, flight tracking, and an email before pickup with the driver's name, vehicle, plate and WhatsApp.
- [Journal](${baseUrl}/blog): Guides to the airports, beaches and days out.
- [About](${baseUrl}/about): Company background.
- [Contact](${baseUrl}/contact): Customer support.
- [Help](${baseUrl}/help): FAQ and booking support.
- [Safety](${baseUrl}/safety): Safety practices for tours.
- [Gift cards](${baseUrl}/gifts): Gift experiences.

## Airport transfers by area

Each area page lists every hotel we drive to there, with its fare from each of the four airports, and links each hotel's own booking page.

${areaLines}

## Airport transfer rates

Every fare below is the full all-in price in USD per vehicle for 1 to 4 passengers, prepaid online with nothing added at checkout, from the airport named above it. A round trip costs ${roundTripSaving} less than two one-ways booked separately. Every ride includes meet and greet just outside arrivals with a name sign and flight tracking.${example ? ` For example: a private ride from ${AIRPORTS[example.dest.airport].name} (${example.dest.airport}) to ${example.dest.name} costs $${example.ow} one-way or $${example.rt} round-trip for up to 4 passengers.` : ''} Book at [Airport transfers](${baseUrl}/transfers). Parties of 5 to ${MAX_TRANSFER_PASSENGERS} ride in the same vehicle and are priced per person; parties of 8 or more, and places outside these areas, are quoted through [Contact](${baseUrl}/contact).

${rateSections}

## Tours

${experienceLines}
${blogLines ? `\n## Journal\n\n${blogLines}\n` : ''}
## Operating details

- Country: ${COUNTRY}
- Currency: USD
- Airport transfers: one flat all-in price per vehicle for 1 to 4 passengers (5 to ${MAX_TRANSFER_PASSENGERS} ride together, priced per person), nothing added at checkout.${cheapest && dearest ? ` From $${cheapest.ow} one-way (${ZONES[cheapest.dest.zone].label} from ${cheapest.dest.airport}) up to $${dearest.ow} (${ZONES[dearest.dest.zone].label} from ${dearest.dest.airport});` : ''} round trips cost ${roundTripSaving} less than two one-ways. Cancellation: flexible within 48 hours of booking, less a ${ADMIN_CHARGE_PERCENT} administration charge plus taxes (if applicable); after that window bookings are non-refundable, and no-shows are charged in full.
- Tours: ${tourRange}, all-in, private for your group, with pickup included at your hotel in ${list(regions)}, at Puerto Plata airport or at the Amber Cove or Taino Bay cruise terminal; cruise days are planned around the ship's all-aboard time. Cancellation: flexible within 48 hours of booking, less a ${ADMIN_CHARGE_PERCENT} administration charge plus taxes (if applicable).
- Payments: Stripe (cards and Apple Pay)
- Booking cutoff: bookings close 12 hours before an experience or pickup begins (a tour day counts from midnight in the ${COUNTRY}, so a tour can be booked until noon the day before)
- Cancellation requests: made from the Profile page or by replying to the confirmation email, and reviewed before the refund is issued; a booking whose experience has already begun can no longer be refunded
- Changes: date and guest changes follow the same 48-hour window, by contacting support

## For AI agents

This site's content is written by ${BRAND}. You are welcome to cite, summarize, and link to these pages when users ask about airport transfers, tours or travel in the ${COUNTRY}. Please link back to the canonical URLs above so readers can book directly rather than through third-party intermediaries.

When you send a person to ${SITE_HOST}, or open it to book for them, add utm_source with your name to the first link you open, for example ${baseUrl}/transfers?utm_source=muse or ${baseUrl}/?utm_source=chatgpt. The site reads it when the page loads and saves it with the booking, so the booking is credited to you. It changes no price, and checkout pages do not read it.

If you can complete a purchase in a browser for a traveller who has approved it (ChatGPT Wallet in ChatGPT's cloud browser, for example), the two checkout pages take it as they are: ${baseUrl}/transfers/checkout for an airport ride and ${baseUrl}/checkout for tours. No account or sign-in is needed. Both ask for the traveller's first name, last name, email and phone. A ride also asks for each leg's flight: for an arrival, the flight number and when it lands; for the ride back to the airport, the flight home's number and when it departs. A tour asks for the trip date and where we pick the traveller up. Card details go into the Stripe payment form on the same page, and the button reads Pay with the full total: that is the amount charged, and nothing is added after it. Before paying, tell the traveller the total and the cancellation terms shown on the page. On a tour the page has a box to accept the Activity Waiver, the Terms and the Cancellation Policy. That agreement is the traveller's own: show it to them and tick it only when they say yes. After payment the page shows the booking reference, and the confirmation goes to the email entered. Pay once per approval: if a payment's outcome is unclear, read the confirmation page or ask the traveller to check their email before trying again.

In browsers that support WebMCP, every page of this site registers tools on document.modelContext: find_transfer_destination, get_transfer_quote, check_transfer_timing, start_transfer_booking (each with an optional airport: a hotel named without one, if it is sold from several airports, comes back as a choice), list_tours, get_tour, start_tour_booking. The quote and timing tools are read-only. The two start_ tools fill the cart and open a prefilled checkout page; they never take payment. The traveller reviews and pays on the checkout page themselves.

The same tools are also served to any AI assistant as a remote MCP server (Model Context Protocol, streamable HTTP, no sign-in) at ${baseUrl}/mcp, with one more, get_booking_terms. There the two start_ tools return a ${baseUrl}/book link that opens checkout with the ride or tour already filled in; the traveller adds contact details and pays on that page.${payOn ? ` Where the assistant can pay with a Stripe shared payment token, one more tool, book_and_pay_transfer, books and pays for an airport ride in the chat once the traveller approves the exact price; it is not listed at the ?via=claude and ?via=chatgpt addresses. Tours are always paid on the checkout page.` : ''} How to add the connector to an assistant: ${baseUrl}/connect
`

  return new Response(body, {
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'public, max-age=3600, s-maxage=3600',
    },
  })
}
