import type { Metadata } from 'next'
import EditorialPage, { Section } from '@/components/EditorialPage'
import { singleExperiences, packageExperiences } from '@/lib/experiences'
import { DESTINATIONS as TRANSFER_DESTINATIONS, ZONES } from '@/lib/airport-transfers'
import { AIRPORTS, AIRPORT_CODES } from '@/lib/airports'
import { BRAND, CONTACT_EMAIL, COUNTRY, SITE_ORIGIN } from '@/lib/region'

export const metadata: Metadata = {
  title: 'Press',
  description: `Press kit for ${BRAND}: what we sell, key facts and a media contact for journalists covering Caribbean travel.`,
  alternates: {
    canonical: `${SITE_ORIGIN}/press`,
  },
}

// Counted from the live catalogue and the ride card, never typed: a press
// page is the one page a journalist will check.
const TOURS_ON_SALE = singleExperiences.length + packageExperiences.length
const HOTELS = new Set(TRANSFER_DESTINATIONS.flatMap((d) => (d.hotelId ? [d.hotelId] : []))).size
/** The north-coast areas the rides serve, each once (the card has a row per airport). */
const AREAS_SERVED = new Set(Object.values(ZONES).map((z) => z.area)).size
const AIRPORT_TOWNS = (() => {
  const towns = AIRPORT_CODES.map((c) => AIRPORTS[c].city)
  return towns.length < 2 ? towns.join('') : `${towns.slice(0, -1).join(', ')} and ${towns[towns.length - 1]}`
})()

export default function PressPage() {
  return (
    <EditorialPage slug="press" label="Media" title="Press & Media">
      <Section title={`About ${BRAND}`}>
        {/* The examples name tours that are in the catalogue today. */}
        <p>{BRAND} sells private airport rides from {AIRPORT_CODES.length} airports in the {COUNTRY} ({AIRPORT_TOWNS}) to the north coast, and private tours from Puerto Plata with pickup at the hotel or the cruise terminal: the waterfalls of Damajagua, ATV and buggy rides, zip lines, a monkey park, and the old town&rsquo;s rum, cigars and amber. It is the sister of MAPL Tours Jamaica.</p>
        <p style={{ marginTop: 16 }}>The site sells {TOURS_ON_SALE} tours alongside flat-rate private airport rides to {HOTELS > 0 ? `${HOTELS} hotels and resorts` : 'hotels and resorts'} from Maimón to Cabarete, all run by one local operator in Puerto Plata with its own guides, drivers and air-conditioned minivans.</p>
      </Section>

      {/* "In the News" is deliberately absent: there is no coverage yet, and a
          press page inventing its own press is the single least defensible
          thing on a site. Restore it when there is real coverage, and name the
          publication and the date so it can be verified. The same goes for a
          founding year, ratings or reviews: none is quoted until it is real. */}

      <Section title="Key facts">
        {/* A fact sheet a journalist can lift: each value from the catalogue, the ride card or lib/region, never
            typed; the values set larger than their labels so they read as the facts (Dec 12 2026: the four cards before
            set both at body size, and two repeated the paragraph above). */}
        <dl className="press-facts">
          {[
            { label: 'Based in', value: `Puerto Plata, ${COUNTRY}` },
            { label: 'Serves', value: `${AREAS_SERVED} north-coast areas, from Maimón to Cabarete` },
            { label: 'Airport rides', value: `From ${AIRPORT_CODES.length} airports: ${AIRPORT_CODES.join(', ')}` },
            { label: 'Tours', value: `${TOURS_ON_SALE} private tours from Puerto Plata` },
            { label: 'Sister brand', value: 'MAPL Tours Jamaica' },
            { label: 'Media contact', value: CONTACT_EMAIL, href: `mailto:${CONTACT_EMAIL}` },
          ].map((item) => (
            <div key={item.label} className="press-fact">
              <dt>{item.label}</dt>
              <dd>{item.href ? <a href={item.href}>{item.value}</a> : item.value}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section title="Brand assets">
        <p>Our logo and icon, free to use in coverage of {BRAND}. Please keep the logo whole and unaltered.</p>
        <ul className="press-assets">
          {[
            { label: 'Logo, for light backgrounds', meta: 'SVG', href: '/mapl-logo.svg' },
            { label: 'Logo, for dark backgrounds', meta: 'SVG', href: '/mapl-logo-dark.svg' },
            { label: 'Icon', meta: 'PNG, 1024 by 1024 pixels', href: '/brand/mapl-icon-1024.png' },
          ].map((a) => (
            <li key={a.href}>
              <a href={a.href} download>
                <span>{a.label}</span>
                <span className="press-assets-meta">{a.meta}, download</span>
              </a>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Media inquiries">
        <p>For interviews, facts to check or photographs, write to <a href={`mailto:${CONTACT_EMAIL}`} style={{ color: 'var(--accent)', fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 3 }}>{CONTACT_EMAIL}</a>. A person replies within 24 hours.</p>
      </Section>
    </EditorialPage>
  )
}
