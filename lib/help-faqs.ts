/**
 * Help Center FAQ content. Lives in a plain module (no 'use client') so both
 * the client accordion and the server-rendered FAQPage structured data read
 * the same source and can never drift apart.
 */

import { TRANSFER_FAQS } from './airport-transfers-content'
import { experiences } from './experiences'
import { ADMIN_CHARGE_PERCENT } from './refund-pricing'

/**
 * "4", or "3 or 4": the party sizes one price covers on the tours priced for
 * the group, read from the rate cards. The answer typed "usually up to 3 or 4
 * guests" and no card covered three any longer.
 */
const groupLimits = Array.from(new Set(experiences.filter((e) => e.pricing.mode === 'group').map((e) => e.pricing.tierMax))).sort((a, b) => a - b)
export const GROUP_PARTY_LIMITS = groupLimits.length > 1
  ? `${groupLimits.slice(0, -1).join(', ')} or ${groupLimits[groupLimits.length - 1]}`
  : groupLimits.length === 1 ? String(groupLimits[0]) : ''
/** How tours are priced: with no tour priced for the party left, it says only what is still true. */
export const TOUR_PRICING_SENTENCE = GROUP_PARTY_LIMITS
  ? `Some tours are priced for up to ${GROUP_PARTY_LIMITS} guests together, with a per-person rate for a larger party; the rest are priced per person.`
  : 'Every tour is priced per person.'

/**
 * The youngest age a tour takes, read from its `ages` line the way lib/tour-upsell minAgeOf reads it ("12 and up"
 * is 12). A tour that loses its age line fails the build here instead of the answer below saying "undefined".
 */
function youngestAge(id: number): number {
  const ages = experiences.find((e) => e.id === id)?.ages
  const found = Array.from((ages ?? '').matchAll(/(\d{1,2})\s*(?:\+|and up|and over|or older)/gi)).map((m) => Number(m[1]))
  if (!found.length) throw new Error(`help: tour ${id} has no age line to quote`)
  return Math.min(...found)
}
/** The city tour (106), the ATV ride (103) and the Damajagua falls (104): the ages the children's answer names. */
const CITY_TOUR_AGE = youngestAge(106)
const ATV_AGE = youngestAge(103)
const DAMAJAGUA_AGE = youngestAge(104)

export interface HelpFaq {
  q: string
  a: string
}

export interface HelpCategory {
  id: string
  label: string
  faqs: HelpFaq[]
  /**
   * The page whose FAQPage markup already carries these answers. Google wants
   * a repeated question marked up once, so /help shows them but leaves them
   * out of its own structured data.
   */
  markedUpOn?: string
}

export const HELP_CATEGORIES: HelpCategory[] = [
  {
    id: 'booking',
    label: 'Booking',
    faqs: [
      {
        q: 'How do I book an experience?',
        a: 'Browse experiences on the homepage or Explore page. Tap "Add to Trip" on any experience, then head to checkout. You\'ll choose your date, your number of guests and where we pick you up, then pay securely through Stripe. You do not need an account.',
      },
      {
        q: 'Can I book for a group?',
        a: `Yes. ${TOUR_PRICING_SENTENCE} Set your guest count at checkout and the total updates. Every tour is private: your group only, with your own guide and air-conditioned vehicle. For a large group, email us and we will send you a price.`,
      },
      {
        q: 'How far in advance should I book?',
        a: 'Bookings close 12 hours before an experience or pickup begins, and experience days are counted from midnight in the Dominican Republic, so a tour can be booked until noon the day before. Book earlier where you can, especially from December to April, the busiest months.',
      },
      {
        q: 'Can I modify my booking after checkout?',
        a: 'Changes run on the same window as cancellations: within 48 hours of booking, and before the experience has started. Contact our support team with the date or guest count you need and we\'ll sort it out with your driver. Once that 48-hour window closes the booking is locked in, the same point at which it stops being refundable.',
      },
    ],
  },
  {
    // The /transfers page's own answers, so the two can never disagree.
    id: 'transfers',
    label: 'Airport Transfers',
    faqs: TRANSFER_FAQS,
    markedUpOn: '/transfers',
  },
  {
    id: 'cancellations',
    label: 'Cancellations & Refunds',
    faqs: [
      {
        q: 'Can I cancel my booking?',
        a: 'Yes, within 48 hours of booking. Request the cancellation from your Profile page, where we quote you the exact refund before you confirm, and our team reviews it. Your booking stays confirmed until we approve the request. Refunds are the amount you paid less an administration charge equivalent to ' + ADMIN_CHARGE_PERCENT + ' of the total amount of fees paid plus taxes (if applicable). After the 48-hour window bookings are non-refundable, a booking whose experience has already started can no longer be refunded, and no-shows are charged in full.',
      },
      {
        q: 'What if MAPL Tours Dominican Republic has to cancel my booking?',
        a: 'If we have to cancel, you receive a full refund with no administration charge, or you can choose to rebook at no additional cost. We\'ll notify you as soon as we know and help arrange an alternative experience if you prefer.',
      },
      {
        q: 'How long do refunds take to process?',
        a: 'Once your request is approved we send the refund to Stripe straight away, usually within 24 hours of the request. It then typically appears in your account within 5-10 business days, depending on your bank or card issuer.',
      },
    ],
  },
  {
    id: 'experience',
    label: 'Your Experience',
    faqs: [
      {
        q: 'What should I bring?',
        a: 'Each experience has specific recommendations in its description. Generally: comfortable shoes, sunscreen, a water bottle, and a sense of adventure. We confirm your pickup time with you before the day, and anything you\'re unsure about goes to contact@mapltoursdr.com.',
      },
      {
        q: 'Is transportation included?',
        a: 'Yes. Every tour picks you up and brings you back in a private air-conditioned vehicle, just your group and your guide: at your hotel anywhere from Maimón and Cofresí to Sosúa and Cabarete, at Puerto Plata airport, or just outside the Amber Cove or Taino Bay cruise terminal. Staying somewhere else? Write to us for a price. Airport rides are private too: just your party, from the airport to your door. Either way the transport is in the price you see, with nothing to arrange on the day.',
      },
      {
        q: 'What happens if it rains?',
        a: 'The Dominican Republic gets brief tropical showers, most experiences run rain or shine (it\'s part of the adventure). If severe weather forces a cancellation, we reschedule you at no cost, to another day or another experience of the same value. A full refund is issued only where no reschedule works, for example if you are leaving the country before the next available date.',
      },
      {
        q: 'Are experiences suitable for children?',
        a: `Many are family-friendly: the Puerto Plata city tour takes guests from age ${CITY_TOUR_AGE}. Some have limits: riding your own ATV starts at ${ATV_AGE}, and the climb at the Damajagua waterfalls at ${DAMAJAGUA_AGE}, though younger children can do the first fall with an adult. Each experience's details list its own. When in doubt, email contact@mapltoursdr.com with your children's ages and we'll confirm for you.`,
      },
    ],
  },
  {
    id: 'payments',
    label: 'Payments & Pricing',
    faqs: [
      {
        q: 'What currencies and payment methods do you accept?',
        a: 'We accept all major credit and debit cards, and Apple Pay, Google Pay or Link where your device offers them. Prices are in USD and your card is charged in USD. To see approximate amounts in your own currency while you browse, use the currency switcher: in the header on a computer, in the menu on a phone.',
      },
      {
        q: 'Is my payment information secure?',
        a: 'Completely. All payments are processed through Stripe, a PCI Level 1 certified payment processor, the highest security standard in the industry. We never store your card details.',
      },
    ],
  },
  {
    id: 'account',
    label: 'Your Account',
    faqs: [
      {
        q: 'How do I create an account?',
        a: 'You do not need an account to book: checkout only asks for your name, email and phone. An account keeps your trips in one place. Sign up with Google or your email address in under 30 seconds, and bookings made with that email appear in your profile once the address is verified.',
      },
      {
        q: 'Can I update my personal information?',
        a: 'Yes. Head to your Profile page where you can edit your name, email, phone number, and location. Changes save instantly.',
      },
      {
        q: 'How do I delete my account?',
        a: 'Contact contact@mapltoursdr.com with your request. We\'ll process it within 48 hours and delete all your personal data in accordance with our privacy policy.',
      },
    ],
  },
]
