import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import TransfersView from '@/components/transfers/TransfersView'
import { hotelIntroFor } from '@/lib/hotel-intro'
import { HERO, HERO_ALT, HERO_SIZE } from '@/lib/images'
import { AIRPORTS } from '@/lib/airports'
import { BRAND, SITE_ORIGIN } from '@/lib/region'
import {
  DESTINATIONS,
  getTransferPrice,
  resortSlug,
  destinationFromSlug,
} from '@/lib/airport-transfers'

const SITE_URL = SITE_ORIGIN

/**
 * One landing page per ride destination: a hotel from one airport
 * ("Puerto Plata Airport to Casa Marina Beach & Reef"), the way our ride
 * partner's own route pages are built, and the page an ad or an assistant
 * links to.
 *
 * The path segment is matched CASE-INSENSITIVELY on purpose. The ads use the
 * title-cased form the copywriter typed (`/Transfers/Sandals-Ochi`), the
 * sitemap and every internal link use the canonical lower-case id, and both
 * have to resolve. The canonical tag always points at the lower-case form so
 * only one of them can rank.
 */
export function generateStaticParams() {
  // Both casings are pre-rendered: the ads' title-cased slug and the canonical
  // lower-case one. `dynamicParams` stays on, so any other casing still
  // resolves, it is just rendered on demand the first time.
  return DESTINATIONS.flatMap((d) => [{ resort: resortSlug(d.id) }, { resort: d.id }])
}

export async function generateMetadata({ params }: { params: { resort: string } }): Promise<Metadata> {
  const dest = destinationFromSlug(params.resort)
  if (!dest) return { title: 'Transfer not found', robots: { index: false, follow: false } }

  const oneWay = getTransferPrice(dest.id, 'one_way')
  // The layout template appends " | MAPL Tours Dominican Republic", so the per-page part
  // stays short enough that the resort name itself is not truncated.
  const from = AIRPORTS[dest.airport]
  const title = `${from.city} Airport (${dest.airport}) to ${dest.name} Transfer`
  const description =
    `Private airport transfer from ${from.name} (${dest.airport}) to ${dest.name}, ${dest.parish}` +
    (oneWay ? `, from $${oneWay} per vehicle one way` : '') +
    `. Flat fare locked at checkout, met at arrivals with a name sign, flight tracked.`

  return {
    title,
    description,
    keywords: [
      `${dest.name} airport transfer`,
      `${from.city} airport to ${dest.name}`,
      `${dest.airport} to ${dest.name} transfer`,
      `${dest.parish} airport transfer`,
      'Dominican Republic private transfer',
      `${dest.airport} airport transfer`,
    ],
    alternates: { canonical: `${SITE_URL}/transfers/${dest.id}` },
    openGraph: {
      title,
      description,
      url: `${SITE_URL}/transfers/${dest.id}`,
      type: 'website',
      // A page that sets its own openGraph loses the site's share image
      // unless it names one, so a hotel page sent on WhatsApp had no picture.
      // The same photo /transfers shares.
      images: [{ url: HERO.startsWith('http') ? HERO : `${SITE_URL}${HERO}`, ...HERO_SIZE, alt: HERO_ALT }],
    },
  }
}

export default function ResortTransferPage({ params }: { params: { resort: string } }) {
  const dest = destinationFromSlug(params.resort)
  if (!dest) notFound()

  const oneWay = getTransferPrice(dest.id, 'one_way')
  const roundTrip = getTransferPrice(dest.id, 'round_trip')
  const from = AIRPORTS[dest.airport]

  // The price a visitor sees here is the same function the quote calculator
  // and the checkout use, so the ad's number, this page's number and the
  // amount Stripe takes cannot drift apart.
  const offers = [
    oneWay ? { name: 'One way', price: oneWay } : null,
    roundTrip ? { name: 'Round trip', price: roundTrip } : null,
  ].filter(Boolean) as Array<{ name: string; price: number }>

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Service',
    serviceType: 'Airport transfer',
    name: `${from.name} (${dest.airport}) to ${dest.name} private transfer`,
    areaServed: { '@type': 'Place', name: `${dest.parish}, Dominican Republic` },
    provider: { '@type': 'Organization', name: BRAND, url: SITE_URL },
    url: `${SITE_URL}/transfers/${dest.id}`,
    offers: offers.map((o) => ({
      '@type': 'Offer',
      name: o.name,
      price: o.price,
      priceCurrency: 'USD',
      availability: 'https://schema.org/InStock',
    })),
  }

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* The hotel's own top (one heading naming the airport, its fares, any reopening), then the quote calculator
          with this resort already chosen, then the details: components/transfers/HotelIntro via TransfersView. */}
      <TransfersView initialDestinationId={dest.id} hotel={hotelIntroFor(dest)} />
    </>
  )
}
