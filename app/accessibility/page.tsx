import type { Metadata } from 'next'
import EditorialPage, { Section, ValueCard } from '@/components/EditorialPage'
import { BRAND, CONTACT_EMAIL, COUNTRY, SITE_ORIGIN } from '@/lib/region'

export const metadata: Metadata = {
  title: 'Accessibility',
  description: `${BRAND} is committed to making travel accessible to everyone. Learn about our accessibility features and accommodations.`,
  alternates: {
    canonical: `${SITE_ORIGIN}/accessibility`,
  },
}

export default function AccessibilityPage() {
  return (
    <EditorialPage slug="accessibility" label="For Everyone" title="Accessibility">
      <Section title="Travel for Everyone">
        <p>We believe the {COUNTRY} should be open to every traveler, regardless of ability. We are continuously working to improve the accessibility of our platform, and to be clear about what each ride and tour asks of you before you book.</p>
      </Section>

      <Section title="Platform Accessibility">
        <ValueCard title="Website Standards" desc="We build to WCAG 2.2 AA: semantic HTML, measured colour contrast, keyboard navigation and screen reader support, and we audit the booking pages against it. If something on the site does not work for you, tell us and we will fix it." />
        <ValueCard title="Language Support" desc="The interface is available in eight languages, chosen from the language switcher. Buttons, labels, prices and navigation are translated; some longer pages are English only." />
        <ValueCard title="Mobile Optimized" desc="Our platform is fully responsive and designed for touch-first interactions on mobile devices, with generous touch targets, clear typography, and high-contrast interfaces." />
      </Section>

      <Section title="Experience Accessibility">
        <ValueCard title="Airport Rides" desc="Every airport ride is private, so your driver takes the time you need. If you travel with a wheelchair or need a particular vehicle, write to us before you book and we will check what can be arranged." />
        <ValueCard title="Tours" desc="Our tours are run by a local operator in Puerto Plata, which sets who can join. Several mean climbing, jumping into water, riding an ATV or a buggy, or walking on uneven ground, and each tour page gives its ages and fitness notes where they apply. Write to us before booking and we will ask the operator whether a tour can work for you." />
        <ValueCard title="Dietary Accommodations" desc="Many tours include a meal. Put dietary needs and allergies in the special requests box at checkout, and we pass them on to the tour operator with your booking." />
      </Section>

      <Section title="Feedback">
        <p>We are always working to improve accessibility. If you encounter any barriers or have suggestions, please contact us at <span style={{ color: 'var(--accent)', fontWeight: 600 }}>{CONTACT_EMAIL}</span>.</p>
      </Section>
    </EditorialPage>
  )
}
