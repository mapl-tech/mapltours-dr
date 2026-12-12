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

      <Section title="Key Facts">
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 8 }}>
          {[
            { label: 'Tours', value: String(TOURS_ON_SALE) },
            { label: 'North-coast areas', value: String(AREAS_SERVED) },
            { label: 'Airports for rides', value: String(AIRPORT_CODES.length) },
            { label: 'Sister brand', value: 'MAPL Tours Jamaica' },
          ].map((item) => (
            <div key={item.label} style={{
              padding: '18px 20px', borderRadius: 'var(--r-lg)',
              border: '1px solid var(--border)',
            }}>
              <p style={{ fontSize: 12, color: 'var(--text-tertiary)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4 }}>{item.label}</p>
              <p style={{ fontSize: 16, fontWeight: 700, fontFamily: 'var(--font-dm-sans)', color: 'var(--text-primary)' }}>{item.value}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Media Inquiries">
        <p>For press inquiries, interviews, or brand assets, contact us at <span style={{ color: 'var(--accent)', fontWeight: 600 }}>{CONTACT_EMAIL}</span>.</p>
      </Section>
    </EditorialPage>
  )
}
