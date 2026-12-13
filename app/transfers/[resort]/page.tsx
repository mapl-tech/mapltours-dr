import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import TransfersView from '@/components/transfers/TransfersView'
import { hotelIntroFor } from '@/lib/hotel-intro'
import { AIRPORTS } from '@/lib/airports'
import { SITE_ORIGIN } from '@/lib/region'
import { pageMetadata } from '@/lib/page-metadata'
import { hotelPageCard, shareImage } from '@/lib/og/card-data'
import { breadcrumbList, orgRef } from '@/lib/structured-data'
import { isIndexedRidePage, ridePageDescription, ridePageName, ridePageTitle } from '@/lib/ride-pages'
import { areaName, areaOf, areaPath } from '@/lib/transfer-areas'
import {
  DESTINATIONS,
  getTransferPrice,
  reopensAhead,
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
 *
 * In search results: the hotels from Puerto Plata airport only (lib/ride-pages isIndexedRidePage). The same hotel
 * from the other three airports, each area's "Other hotel or villa" and the out-of-date hotel names stay up and
 * linked, noindex,follow, and out of the sitemap.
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
  // "Barceló Puerto Plata Airport Transfer from POP: $61" before the layout's brand suffix, and one sentence with the
  // airport, the hotel, its area and drive and both fares (lib/ride-pages). The share image is the hotel's own card
  // when the page is in search results (/og/hotel/<id>); else its area's (an area's "Other hotel or villa" from POP) or
  // the rides card, which covers every airport (lib/og/card-data hotelPageCard). No card shows a fare.
  return pageMetadata({
    title: ridePageTitle(dest),
    description: ridePageDescription(dest),
    path: `/transfers/${dest.id}`,
    image: shareImage(hotelPageCard(dest)),
    noindex: !isIndexedRidePage(dest),
  })
}

export default function ResortTransferPage({ params }: { params: { resort: string } }) {
  const dest = destinationFromSlug(params.resort)
  if (!dest) notFound()

  const oneWay = getTransferPrice(dest.id, 'one_way')
  const roundTrip = getTransferPrice(dest.id, 'round_trip')
  const from = AIRPORTS[dest.airport]
  const area = areaOf(dest)
  const url = `${SITE_URL}/transfers/${dest.id}`
  const place = ridePageName(dest)

  // The price a visitor sees here is the same function the quote calculator
  // and the checkout use, so the ad's number, this page's number and the
  // amount Stripe takes cannot drift apart. Each fare is for the vehicle, 1 to
  // 4 guests (from 5 it is per person, never less than the fare for 4: the
  // page's own words), so the offer says what the figure buys and for how many.
  const availability = reopensAhead(dest.reopens) ? 'https://schema.org/PreOrder' : 'https://schema.org/InStock'
  const offer = (name: string, price: number) => ({
    '@type': 'Offer',
    name,
    url,
    price,
    priceCurrency: 'USD',
    availability,
    priceSpecification: {
      '@type': 'UnitPriceSpecification',
      price,
      priceCurrency: 'USD',
      referenceQuantity: { '@type': 'QuantitativeValue', value: 1, unitCode: 'C62', unitText: 'vehicle' },
    },
    eligibleQuantity: { '@type': 'QuantitativeValue', minValue: 1, maxValue: 4, unitText: 'passengers' },
  })

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'TaxiService',
        '@id': `${url}#service`,
        serviceType: 'Airport transfer',
        name: `${from.short} (${dest.airport}) to ${place} private transfer`,
        description: ridePageDescription(dest),
        url,
        provider: orgRef,
        ...(area ? { areaServed: { '@type': 'Place', name: `${areaName(area)}, Puerto Plata, Dominican Republic`, url: `${SITE_URL}${areaPath(area)}` } } : {}),
        offers: [
          ...(oneWay != null ? [offer('One way', oneWay)] : []),
          ...(roundTrip != null ? [offer('Round trip', roundTrip)] : []),
        ],
      },
      breadcrumbList(
        [
          ['Home', '/'],
          ['Airport transfers', '/transfers'],
          ...(area ? [[areaName(area), areaPath(area)] as [string, string]] : []),
          [place, `/transfers/${dest.id}`],
        ],
        `${url}#breadcrumb`,
      ),
    ],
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
