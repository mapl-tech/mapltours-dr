import type { Metadata } from 'next'
import TransfersView from '@/components/transfers/TransfersView'
import { ZONES, DESTINATIONS, getTransferPrice, zoneFromPrice, reopensAhead, cheapestFare } from '@/lib/airport-transfers'
import { TRANSFER_FAQS } from '@/lib/airport-transfers-content'
import { HERO, HERO_ALT, HERO_SIZE } from '@/lib/images'
import { AIRPORTS, AIRPORT_CODES } from '@/lib/airports'
import { BRAND, COUNTRY, SITE_ORIGIN } from '@/lib/region'
import { areaLinks } from '@/lib/transfer-areas'

const SITE_URL = SITE_ORIGIN
const PAGE_URL = `${SITE_URL}/transfers`
const listAnd = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)
/** "Puerto Plata, Santiago, Santo Domingo and Punta Cana": the airports, read from lib/airports. */
const AIRPORT_TOWNS = listAnd(AIRPORT_CODES.map((c) => AIRPORTS[c].city))
/** "Puerto Plata city, Playa Dorada, Cofresí, Maimón, Sosúa and Cabarete": each area once, read from the card. */
const AREA_NAMES = listAnd(Array.from(new Set(Object.values(ZONES).map((z) => z.label.split(' & ')[0]))))
const AIRPORT_COUNT_WORD = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'][AIRPORT_CODES.length] ?? String(AIRPORT_CODES.length)
const AIRPORT_COUNT_TITLE = AIRPORT_COUNT_WORD.charAt(0).toUpperCase() + AIRPORT_COUNT_WORD.slice(1)

export const metadata: Metadata = {
  title: 'Puerto Plata Airport Transfers: POP to Sosúa, Cabarete & Playa Dorada',
  description:
    `Private airport transfers from ${AIRPORT_TOWNS} to ${AREA_NAMES}. Flat rates from $${cheapestFare('one_way')} per vehicle, meet-and-greet, flight tracking.`,
  keywords: [
    'Puerto Plata airport transfer',
    'POP airport transfer',
    'Gregorio Luperón airport transfer',
    'POP to Sosúa',
    'POP to Cabarete',
    'POP to Playa Dorada',
    'POP to Cofresí',
    'Puerto Plata airport to Maimón',
    'Santiago airport to Puerto Plata',
    'STI to Sosúa',
    'Santo Domingo airport to Puerto Plata',
    'SDQ to Puerto Plata',
    'Punta Cana to Puerto Plata transfer',
    'PUJ to Puerto Plata',
    'Puerto Plata private transfer',
    'Dominican Republic private transfer',
  ],
  alternates: { canonical: PAGE_URL },
  openGraph: {
    title: `Puerto Plata Airport Transfers, Flat Rates from ${AIRPORT_COUNT_TITLE} Airports`,
    description:
      `Private flat-rate airport transfers from ${AIRPORT_TOWNS} to hotels, resorts and villas on the north coast: ${AREA_NAMES}. Meet-and-greet, flight tracking, flexible cancellation.`,
    type: 'website',
    url: PAGE_URL,
    siteName: BRAND,
    locale: 'en_US',
    images: [{ url: HERO, ...HERO_SIZE, alt: HERO_ALT }],
  },
  twitter: {
    card: 'summary_large_image',
    title: `Puerto Plata Airport Transfers, Flat Rates from ${AIRPORT_COUNT_TITLE} Airports`,
    description: `Flat-rate private transfers from ${AIRPORT_TOWNS} to ${AREA_NAMES}. Meet-and-greet, flight tracking, flexible cancellation.`,
    images: [HERO],
  },
  robots: { index: true, follow: true },
}

/**
 * Build the structured-data payload the /transfers page emits. Google and
 * LLM crawlers ingest these as separate entities:
 *
 *  • Service, the offering, with an AggregateOffer and price range that
 *    renders as a rich price snippet in some search UIs.
 *  • FAQPage, the full FAQ, which Google can surface as "People also ask".
 *  • BreadcrumbList, home > transfers crumb trail.
 */
function buildStructuredData() {
  const allOneWay = DESTINATIONS.map((d) => getTransferPrice(d.id, 'one_way') ?? 0).filter(Boolean)
  const allRound = DESTINATIONS.map((d) => getTransferPrice(d.id, 'round_trip') ?? 0).filter(Boolean)
  const minPrice = Math.min(...allOneWay)
  const maxPrice = Math.max(...allRound)

  const serviceSchema = {
    '@context': 'https://schema.org',
    // TaxiService is the schema.org subtype for ground transport; it inherits
    // everything Service has but classifies the page precisely for
    // airport-transfer intent in search engines and AI crawlers.
    '@type': 'TaxiService',
    '@id': `${PAGE_URL}#service`,
    serviceType: 'Airport transfer',
    name: `${BRAND}, Private Airport Transfers`,
    description:
      `Private flat-rate airport transfers from ${AIRPORT_TOWNS} to hotels, resorts and villas on the Dominican Republic's north coast: ${AREA_NAMES}. Private drivers, flight tracking, meet-and-greet at arrivals, flexible cancellation within 48 hours of booking.`,
    image: HERO.startsWith('http') ? HERO : `${SITE_URL}${HERO}`,
    url: PAGE_URL,
    brand: { '@type': 'Brand', name: BRAND },
    provider: {
      '@type': 'Organization',
      name: BRAND,
      url: SITE_URL,
      logo: `${SITE_URL}/brand/mapl-icon-1024.png`,
    },
    // Geographic coverage: every province on the ride card, from the live
    // destination table, so search engines tie the service to each area.
    areaServed: [
      { '@type': 'Country', name: COUNTRY },
      ...Array.from(new Set(DESTINATIONS.map((d) => d.parish))).sort().map((name) => ({ '@type': 'AdministrativeArea', name })),
    ],
    // Departure points: the airports (lib/airports), each with its code and coordinates.
    location: AIRPORT_CODES.map((code) => ({
      '@type': 'Airport',
      name: AIRPORTS[code].name,
      iataCode: code,
      address: { '@type': 'PostalAddress', addressLocality: AIRPORTS[code].city, addressRegion: AIRPORTS[code].province, addressCountry: 'DO' },
      geo: { '@type': 'GeoCoordinates', latitude: AIRPORTS[code].lat, longitude: AIRPORTS[code].lng },
    })),
    availableChannel: {
      '@type': 'ServiceChannel',
      serviceUrl: PAGE_URL,
      availableLanguage: ['en'],
    },
    offers: {
      '@type': 'AggregateOffer',
      priceCurrency: 'USD',
      lowPrice: String(minPrice),
      highPrice: String(maxPrice),
      offerCount: Object.keys(ZONES).length * 2,
      availability: 'https://schema.org/InStock',
      offers: Object.values(ZONES).flatMap((z) => [
        {
          '@type': 'Offer',
          name: `One-way transfer, ${z.label}, from ${z.airport}`,
          priceSpecification: {
            '@type': 'PriceSpecification',
            minPrice: String(zoneFromPrice(z.code, 'one_way')),
            priceCurrency: 'USD',
          },
          priceCurrency: 'USD',
          availability: 'https://schema.org/InStock',
          areaServed: z.label,
          description: `${z.duration}. Flat price per vehicle for 1 to 4 passengers; the vehicle seats 7, priced per person from 5. One fare for every hotel in the area.`,
        },
        {
          '@type': 'Offer',
          name: `Round-trip transfer, ${z.label}, from ${z.airport}`,
          priceSpecification: {
            '@type': 'PriceSpecification',
            minPrice: String(zoneFromPrice(z.code, 'round_trip')),
            priceCurrency: 'USD',
          },
          priceCurrency: 'USD',
          availability: 'https://schema.org/InStock',
          areaServed: z.label,
          description: `${z.duration}. Flat price per vehicle for 1 to 4 passengers, both legs; the vehicle seats 7, priced per person from 5. One fare for every hotel in the area.`,
        },
      ]),
    },
    hasOfferCatalog: {
      '@type': 'OfferCatalog',
      name: 'Airport-transfer destinations',
      // Every entry carries its real fare. This catalogue listed all 199
      // properties with no price at all, which made the site's single most
      // quotable asset invisible: the exact per-property fares existed only
      // in llms.txt, a file no HTML parser reads. The numbers come from
      // getTransferPrice, the same function the checkout prices with, so a
      // published figure cannot drift from the charged one.
      // Each hotel once, from the airport that serves it: every airport's row would triple the page.
      itemListElement: DESTINATIONS.filter((d) => ZONES[d.zone].home).map((d) => {
        const ow = getTransferPrice(d.id, 'one_way')
        const rt = getTransferPrice(d.id, 'round_trip')
        // Kept deliberately lean: 200 entries, so every field here is paid
        // for 200 times and again in the RSC payload. `price` is the one-way
        // fare (the figure people compare on) and the round trip rides in a
        // single extra spec rather than an array of two. The per-vehicle
        // 1-4 passenger term is stated once on the service above rather than
        // repeated on every offer.
        return {
          '@type': 'Offer',
          priceCurrency: 'USD',
          ...(ow != null ? { price: String(ow) } : {}),
          ...(rt != null
            ? {
                priceSpecification: {
                  '@type': 'UnitPriceSpecification',
                  name: 'Round trip',
                  price: String(rt),
                  priceCurrency: 'USD',
                },
              }
            : {}),
          // A resort shut for renovation is not in stock, and saying so beats
          // quoting a fare for a closed hotel.
          availability: reopensAhead(d.reopens)
            ? 'https://schema.org/PreOrder'
            : 'https://schema.org/InStock',
          itemOffered: {
            '@type': 'Place',
            name: d.name,
            address: {
              '@type': 'PostalAddress',
              addressRegion: d.parish,
              addressCountry: 'DO',
            },
          },
        }
      }),
    },
  }

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: TRANSFER_FAQS.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: {
        '@type': 'Answer',
        text: f.a,
      },
    })),
  }

  const breadcrumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: SITE_URL },
      { '@type': 'ListItem', position: 2, name: 'Airport transfers', item: PAGE_URL },
    ],
  }

  return { serviceSchema, faqSchema, breadcrumbs }
}

// The activity line changes hourly, so the page cannot be baked at build
// time. Five minutes means a new hour's figures appear within five minutes of
// the hour turning.
//
// To show REAL bookings instead, swap the import for getRealTransferActivity
// and await it; it returns null on a quiet day and the line hides itself.
export const revalidate = 300

export default function TransfersPage() {
  const { serviceSchema, faqSchema, breadcrumbs } = buildStructuredData()
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(serviceSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbs) }}
      />
      <TransfersView hotelDirectory areas={areaLinks()} />
    </>
  )
}
