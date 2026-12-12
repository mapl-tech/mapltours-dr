/**
 * Shared FAQ + review copy for the transfers flow. Lives in its own file so
 * the server-side /transfers page can import the FAQ array for FAQPage
 * JSON-LD alongside the client-side TransfersView component that renders it.
 */

import { AIRPORT_TIME_MIN, MIN_LEAD_TIME_HOURS, MIN_PICKUP_LEAD_MIN, leadHoursText } from './booking-window'
import { ZONES, zonePickupLeadMin, type TransferZone } from './airport-transfers'
import { AIRPORTS, AIRPORT_CODES } from './airports'
import { CONTACT_EMAIL } from './region'
import { ADMIN_CHARGE_PERCENT } from './refund-pricing'

/**
 * The checkout's suggested hotel pickup before the flight home, in words, read
 * from the zones (lib/airport-transfers zonePickupLeadMin): "3½ hours before
 * the flight" from every north-coast area, whose drives to Puerto Plata
 * airport are all short.
 */
const listAnd = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)

/** "Puerto Plata (POP), Santiago (STI), Santo Domingo (SDQ) and Punta Cana (PUJ)". */
const AIRPORT_LIST = listAnd(AIRPORT_CODES.map((c) => `${AIRPORTS[c].city} (${c})`))

/** The airport every ride area calls home (lib/ride-card.json): Puerto Plata's. Read from the card, so it moves with it. */
const HOME = (() => {
  const homes = Array.from(new Set(Object.values(ZONES).filter((z) => z.home).map((z) => z.airport)))
  if (homes.length !== 1) throw new Error(`the rides FAQ names one home airport, and the card has ${homes.length}`)
  return homes[0]
})()

const PICKUP_LEADS = (() => {
  // From each area's own airport only: a ride home from a farther airport is the guest's choice, and
  // the checkout shows its own lead. Areas with the same lead are named together.
  // An area keeps its "&" ("Las Galeras & Playa Rincón" is one place): written "and" it ran into the list's own
  // "and" ("from Miches and Las Galeras and Playa Rincón", Dec 5 2026).
  const words = (label: string) => label
  const byLead = new Map<number, string[]>()
  for (const z of Object.keys(ZONES) as TransferZone[]) {
    if (!ZONES[z].home) continue
    const lead = zonePickupLeadMin(z)
    if (lead <= MIN_PICKUP_LEAD_MIN) continue
    byLead.set(lead, [...(byLead.get(lead) ?? []), words(ZONES[z].label)])
  }
  const far = Array.from(byLead.entries()).sort((a, b) => a[0] - b[0]).map(([lead, areas]) => `${leadHoursText(lead)} from ${listAnd(areas)}`)
  const most = `${leadHoursText(MIN_PICKUP_LEAD_MIN)} before the flight from most hotels`
  if (!far.length) return `${leadHoursText(MIN_PICKUP_LEAD_MIN)} before the flight`
  // Groups apart by semicolons throughout, as each group can hold its own "and".
  return far.length === 1 ? `${most}, and ${far[0]}` : `${most}; ${far.slice(0, -1).join('; ')}; and ${far[far.length - 1]}`
})()


/**
 * Guest reviews shown on the transfers page.
 *
 * EMPTY, and it must stay empty until these are real. This array previously
 * held three invented five-star reviews attributed to invented people, which
 * is unlawful in MAPL's main markets (FTC Act s5, Canada's Competition Act,
 * the UK DMCC Act 2024) quite apart from being untrue. The section renders
 * nothing at all when this is empty, which is the honest state for a business
 * whose real review count is currently zero.
 *
 * Add entries here ONLY by copying what a real guest actually wrote, with
 * their permission.
 */
export interface TransferFaq {
  q: string
  a: string
}

export const TRANSFER_FAQS: TransferFaq[] = [
  {
    q: 'Which airport should I choose?',
    a: `The one your flight lands at. We meet flights at ${AIRPORT_LIST}. Choose it first, then your hotel: every hotel we serve can be reached from each of them, and the fare and the drive depend on which. ${AIRPORTS[HOME].city}'s own airport (${HOME}) is the nearest to all of them.`,
  },
  {
    q: 'Is the price really flat for 1–4 passengers?',
    a: 'Yes. The fare shown is per vehicle, not per person, and it is all-in: nothing is added at checkout. A family of four pays the same as a solo traveler on the same route, and a round-trip fare covers both rides, to your hotel and back to the airport. Parties of five to seven are priced per person and still ride together; groups of eight or more get a custom quote.',
  },
  {
    q: 'What vehicle will we ride in?',
    a: 'A private, air-conditioned minivan with WiFi, reserved for your party alone: a Toyota Sienna, or a Hyundai Starex for a bigger party. You never share it with other passengers, and it is never a shuttle or a coach. Bottled water and soft drinks are on board.',
  },
  {
    q: 'How much luggage can we bring?',
    a: 'One large suitcase and one carry-on each. Travelling with more bags, golf clubs, a surfboard or a stroller? Say so under "Anything we should know?" at checkout, so the vehicle fits; extra-large items can cost extra or need a bigger vehicle.',
  },
  {
    q: 'We are travelling with a baby or young children. Do you have car seats?',
    a: 'Dominican law requires a car seat for young children, and a driver may refuse to carry a child without a safe one. Tell us each child\'s age and weight under "Anything we should know?" at checkout and we will arrange the right seat with the ride.',
  },
  {
    q: 'Who drives us?',
    a: 'Our local partner on the north coast, with its own drivers and its own air-conditioned minivans, the same team that runs our tours. The vehicle may not carry our name, so look for the sign with yours.',
  },
  {
    q: 'Will we know who our driver is?',
    a: 'Yes. Before your pickup we send your driver\'s name, the vehicle and its registration plate, and how to reach them.',
  },
  {
    q: 'What happens if my flight is delayed?',
    a: 'We follow your flight, and if you land late your driver waits, at no extra charge. If your flight is cancelled or you miss it, tell us before your planned landing time and we will move your pickup; a ride nobody was told about is a no-show.',
  },
  {
    q: 'How do I find my driver at the airport?',
    a: 'After immigration and customs, walk out through the arrivals doors. Your driver will be holding a sign with your name. If you do not see them within ten minutes, contact us using the details in your confirmation email.',
  },
  {
    q: 'How do we set the pickup for our flight home?',
    a: `You choose it at checkout. Enter the time your flight home departs and we suggest a hotel pickup that leaves time for the drive and ${leadHoursText(AIRPORT_TIME_MIN)} at the airport: ${PICKUP_LEADS}. You can change it. Be checked out and in the lobby at that time.`,
  },
  {
    q: 'How late can I book?',
    a: `Online booking closes ${MIN_LEAD_TIME_HOURS} hours before your pickup: for the ride to your hotel, that is when your flight lands. Need a ride sooner than that? Email ${CONTACT_EMAIL} with your flight number, hotel and party size, and we will tell you whether a driver is free.`,
  },
  {
    q: 'Can I pay in cash?',
    a: 'Payment is taken online up front via Stripe, in USD. That is how we keep the pricing transparent and how you get a real receipt. Cash tips for the driver are welcome but never expected.',
  },
  {
    q: 'My hotel or villa is not on the list. Can you still take us?',
    a: 'Yes. Choose "Other hotel or villa" in its area: it is priced like the hotels around it. Tell us the address under "Anything we should know?" at checkout. For somewhere outside the areas we list, email us your dates and the address and we will send a price.',
  },
  {
    q: 'What is your cancellation policy?',
    a: 'Flexible cancellation within 48 hours of booking. Request it from your Profile page or by replying to your confirmation email, and we review it before refunding, with a refund of the amount paid less an administration charge equivalent to ' + ADMIN_CHARGE_PERCENT + ' of the total amount of fees paid plus taxes (if applicable). Changes to your pickup run on the same 48-hour window, just contact us. After that window the fare is non-refundable, your driver is already booked and is turning down other trips. No-shows are charged in full.',
  },
]
