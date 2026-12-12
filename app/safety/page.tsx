import type { Metadata } from 'next'
import EditorialPage, { Section, ValueCard } from '@/components/EditorialPage'
import { ADMIN_CHARGE_PERCENT, CANCELLATION_WINDOW_HOURS } from '@/lib/refund-pricing'
import { BRAND, CONTACT_EMAIL, COUNTRY, SITE_ORIGIN } from '@/lib/region'

export const metadata: Metadata = {
  title: 'Safety',
  description: `How ${BRAND} keeps you safe: private airport rides with your driver named before pickup, private tours run by a local operator in Puerto Plata, and a person on email within 24 hours.`,
  alternates: {
    canonical: `${SITE_ORIGIN}/safety`,
  },
}

export default function SafetyPage() {
  return (
    <EditorialPage slug="safety" label="Your Safety" title="Safety at MAPL&nbsp;Tours Dominican&nbsp;Republic">
      <Section title="Who looks after you">
        <p>Every airport ride we sell is private: your party, your driver, your vehicle. Nobody is pooled, nobody waits at a meeting point, and the person driving you is the person named in your email. Every tour is private, picks you up at your hotel or cruise terminal, and is run by the same local operator in Puerto Plata, with its own guides and air-conditioned minivans. Here is what that means in practice, and what we ask of you.</p>
      </Section>

      <Section title="How We Keep You Safe">
        <ValueCard title="Your driver, by name" desc={`Before your airport pickup you receive your driver's name, vehicle, plate number and WhatsApp, so you know who is meeting you before you see them. Rides are run by our local partner on the north coast, with its own drivers and air-conditioned minivans.`} />
        <ValueCard title="Met at arrivals" desc="For airport rides your flight is tracked, so a late landing is no surprise, and your driver meets you at arrivals holding a sign with your name." />
        <ValueCard title="Guides and rules on every tour" desc="Zip lines, the climbs, jumps and slides at the Damajagua falls, ATV and buggy rides and the monkey park run under the rules of our local operator and of the parks it takes you to, with the equipment and guides each one needs. Fitness notes and age rules are printed on the tour pages where the operator sets them, and nobody is pushed to do anything." />
        <ValueCard title="Tell us before you go" desc="There is a special requests box at checkout. Use it for medical conditions, mobility limits or allergies, so they are known before the day rather than found out on the road." />
        <ValueCard title="A person on email" desc={`Write to ${CONTACT_EMAIL} and a person replies within 24 hours. On the day of an airport ride, your driver's WhatsApp is the fastest line, and your confirmation email has everything you need in one place.`} />
        <ValueCard title="Travel insurance" desc={`We recommend every guest carries travel insurance for the trip. Cancellation on every booking is flexible within ${CANCELLATION_WINDOW_HOURS} hours of booking, less a ${ADMIN_CHARGE_PERCENT} administration charge; after that the booking is committed to your driver or tour operator.`} />
      </Section>

      <Section title="Traveler Tips">
        <p>A few habits make any day out in the {COUNTRY} easier:</p>
        <ul style={{ marginTop: 12, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <li>Follow your guides and your driver on the water and on the trails; they do this every day</li>
          <li>Stay hydrated and wear sunscreen, the tropical sun is strong (some tours ask you to leave sunscreen and insect repellent behind; the tour page says so)</li>
          <li>Tell us about medical conditions or physical limits at booking, not at the start of the tour</li>
          <li>Keep valuables secure and use the hotel safe for passports</li>
          <li>Keep your booking confirmation on your phone; it carries your booking reference and, for an airport ride, your driver&rsquo;s contact</li>
        </ul>
      </Section>
    </EditorialPage>
  )
}
