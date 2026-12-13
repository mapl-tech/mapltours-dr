import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import Footer from '@/components/Footer'
import ReviewCarousel from '@/components/ReviewCarousel'
import AreaHotelList from '@/components/transfers/AreaHotelList'
import AreaMap from '@/components/transfers/AreaMap'
import AreaStickyBar from '@/components/transfers/AreaStickyBar'
import Arrow from '@/components/ui/Arrow'
import { PARTNER_RATING, PICKUP_QUOTE } from '@/lib/partner-reviews'
import { ADMIN_CHARGE_RATE, CANCELLATION_WINDOW_HOURS } from '@/lib/refund-pricing'
import { BRAND, SITE_ORIGIN } from '@/lib/region'
import { pageMetadata } from '@/lib/page-metadata'
import { areaCard, shareImage } from '@/lib/og/card-data'
import { areaPageDescription, areaPageTitle } from '@/lib/seo-copy'
import { ORGANIZATION_ID } from '@/lib/structured-data'
import {
  HOME_AIRPORT,
  TRANSFER_AREAS,
  areaAirports,
  areaBySlug,
  areaFareSentence,
  areaFares,
  areaHeading,
  areaHotels,
  areaInWords,
  areaName,
  areaPath,
  areaUsualFare,
  areaZone,
  driveShort,
  driveWords,
  faqsFor,
  fareWords,
} from '@/lib/transfer-areas'

const SITE_URL = SITE_ORIGIN

/**
 * Puerto Plata airport to a ride area (owner, Dec 12 2026, of MAPL Tours Jamaica's town pages: "bring them over, make
 * them perfect and award winning. Use Sentinel"). Built short and answer-first, as Jamaica's (Dec 8 2026):
 *   1. The top: the route as the heading, the fare every hotel here pays as large numerals with what it covers, the
 *      three other airports' fares in one line, one filled action ("Find your hotel"), one traveller's words about
 *      being picked up on time, three reassurances, and a map that draws the road from the airport (AreaMap).
 *   2. "Where are you staying?": the airport the guest flies into, a search, and the area's hotels, each a link to
 *      its own booking page from that airport.
 *   3. What travellers say: the local team's Google reviews (ReviewCarousel), ending on the page's one action.
 *   4. How the ride goes, in three steps.
 *   5. The questions, folded (the first open), with the same words in the FAQPage structured data.
 *   6. The other areas.
 * Every figure is the rate card's (lib/transfer-areas); nothing here prices or takes a payment.
 * Styles: the .town-*, .tm and .rv blocks in app/globals.css.
 */
export const dynamicParams = false

export function generateStaticParams() {
  return TRANSFER_AREAS.map((a) => ({ area: a.slug }))
}

// "Puerto Plata Airport to Sosúa Transfer, $61 per Vehicle" before the layout's brand suffix, and the drive and both
// fares in the description, all from the rate card (lib/seo-copy); the same on every card. The share image is the
// area's own card (/og/area/<area>: the route on a map of the coast, both fares and the other airports' fares).
export function generateMetadata({ params }: { params: { area: string } }): Metadata {
  const area = areaBySlug(params.area)
  if (!area) return { title: 'Transfer not found', robots: { index: false, follow: false } }
  return pageMetadata({
    title: areaPageTitle(area),
    description: areaPageDescription(area),
    path: areaPath(area),
    image: shareImage(areaCard(area)),
  })
}

/* Small drawn icons (the site types no icon glyphs). Decorative: the words beside them carry the meaning. */
const Check = () => (
  <svg className="town-chip-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M5 12.5l4.2 4.2L19 7" />
  </svg>
)
const STEP_ICONS = [
  <svg key="plane" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 2c.8 0 1.4.7 1.4 1.5V9l7.6 4.4v2l-7.6-2.2v4.9l2.2 1.6V21L12 20.2 8.4 21v-1.3l2.2-1.6v-4.9L3 15.4v-2L10.6 9V3.5C10.6 2.7 11.2 2 12 2z" /></svg>,
  <svg key="sign" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><rect x="3" y="4" width="18" height="11" rx="2" /><path d="M7 8h10M7 11.5h6M12 15v5" /></svg>,
  <svg key="van" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M2.5 16.5V8a2 2 0 0 1 2-2h9.5l4.5 4.5h1a2 2 0 0 1 2 2v4h-1.6M6.2 16.5h8.6" /><circle cx="8" cy="17" r="1.9" /><circle cx="17" cy="17" r="1.9" /><path d="M14 6v4.5h4.5" /></svg>,
]

export default function AreaTransferPage({ params }: { params: { area: string } }) {
  const area = areaBySlug(params.area)
  if (!area) notFound()

  const name = areaName(area)
  const place = areaInWords(area)
  const hotels = areaHotels(area)
  const fares = areaFares(area)
  const usual = areaUsualFare(area)
  const home = areaZone(area, HOME_AIRPORT)!
  const airports = areaAirports(area)
  const others = airports.filter((a) => a.code !== HOME_AIRPORT)
  const faqs = faqsFor(area)
  const neighbours = TRANSFER_AREAS.filter((a) => a.slug !== area.slug)
  const url = `${SITE_URL}${areaPath(area)}`
  const refundPct = Math.round((1 - ADMIN_CHARGE_RATE) * 100)
  const named = hotels.filter((h) => !h.other).length

  const steps = [
    { title: 'We watch your flight', body: 'Land late and your driver is still there. No charge for the wait.' },
    { title: 'Your driver meets you', body: 'Just outside arrivals, holding a sign with your name.' },
    { title: 'Straight to your hotel', body: `A private vehicle for your party alone, ${driveWords(home)} from Puerto Plata airport.` },
  ]

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'TaxiService',
        '@id': `${url}#service`,
        serviceType: 'Airport transfer',
        name: `Puerto Plata airport (POP) to ${place} private transfer`,
        description: `${areaFareSentence(area)} The drive is ${driveWords(home)}.`,
        url,
        provider: { '@type': 'Organization', '@id': ORGANIZATION_ID, name: BRAND, url: SITE_URL },
        areaServed: { '@type': 'Place', name: `${name}, Puerto Plata, Dominican Republic` },
        offers: {
          '@type': 'AggregateOffer',
          priceCurrency: 'USD',
          lowPrice: String(fares.oneWay.min),
          highPrice: String(fares.roundTrip.max),
          offerCount: hotels.length * 2,
          availability: 'https://schema.org/InStock',
        },
        hasOfferCatalog: {
          '@type': 'OfferCatalog',
          name: `Airport transfers to ${place} hotels`,
          itemListElement: hotels.map((h) => ({
            '@type': 'Offer',
            name: h.name,
            url: `${SITE_URL}/transfers/${h.id}`,
            price: String(h.oneWayUsd),
            priceCurrency: 'USD',
            priceSpecification: { '@type': 'UnitPriceSpecification', name: 'Round trip', price: String(h.roundTripUsd), priceCurrency: 'USD' },
            availability: h.reopens ? 'https://schema.org/PreOrder' : 'https://schema.org/InStock',
          })),
        },
      },
      {
        '@type': 'FAQPage',
        '@id': `${url}#faq`,
        mainEntity: faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: SITE_URL },
          { '@type': 'ListItem', position: 2, name: 'Airport transfers', item: `${SITE_URL}/transfers` },
          { '@type': 'ListItem', position: 3, name, item: url },
        ],
      },
    ],
  }

  return (
    <div className="town-page">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <section className="town-hero">
        <div className="container town-wrap town-hero-grid">
          <div className="town-hero-head">
            <nav aria-label="Breadcrumb" className="town-crumbs">
              <Link href="/transfers">Airport transfers</Link>
              <span aria-hidden="true"> / </span>
              <span aria-current="page">{name}</span>
            </nav>
            <h1 className="town-h1">{areaHeading(area)}</h1>
          </div>

          <div className="town-price">
            <p className="town-price-who">
              {usual.every ? `Every hotel here, from POP` : `Most hotels here (${usual.count} of ${usual.of}), from POP`}
            </p>
            <div className="town-price-row">
              <p className="town-price-fare">
                <span className="town-amt">${usual.oneWayUsd}</span> <span className="town-unit">one way</span>
              </p>
              <p className="town-price-fare">
                <span className="town-amt">${usual.roundTripUsd}</span> <span className="town-unit">round trip</span>
              </p>
            </div>
            <p className="town-price-note">
              For the whole vehicle, 1 to 4 guests. All-in, and locked when you pay.
              {usual.every ? '' : ` Every hotel's own fare is on its page (${fareWords(fares.oneWay)} one way).`}
            </p>
            {others.length ? (
              <p className="town-price-others">
                <a href="#airports">{`Fares from ${others.map((o) => o.city).join(', ').replace(/, ([^,]*)$/, ' and $1')}`}<Arrow dir="down" /></a>
              </p>
            ) : null}
            <a href="#hotels" id="town-cta" className="town-cta">
              Find your hotel
              <Arrow dir="down" />
            </a>
            <figure className="town-proof">
              <blockquote>
                <p>&ldquo;{PICKUP_QUOTE.quote}&rdquo;</p>
              </blockquote>
              <figcaption>{PICKUP_QUOTE.name}, Google review</figcaption>
            </figure>
          </div>

          <div className="town-hero-map">
            <AreaMap area={area} drive={driveShort(home)} />
            <table className="town-airports" id="airports">
              <caption>From each airport, the whole vehicle for 1 to 4 guests</caption>
              <thead>
                <tr>
                  <th scope="col">Airport</th>
                  <th scope="col">One way</th>
                  <th scope="col">Round trip</th>
                </tr>
              </thead>
              <tbody>
                {airports.map((a) => (
                  <tr key={a.code} className={a.code === HOME_AIRPORT ? 'is-home' : undefined}>
                    <th scope="row">
                      <span className="town-airports-city">{a.city} ({a.code})</span>{' '}
                      <span className="town-airports-drive">{a.drive}</span>
                    </th>
                    <td>{fareWords(a.oneWay)}</td>
                    <td>{fareWords(a.roundTrip)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="town-chips" aria-label="Every ride includes">
            <li><Check />Flight tracked</li>
            <li><Check />Met at arrivals with your name</li>
            <li><Check />{refundPct}% back if you cancel within {CANCELLATION_WINDOW_HOURS} hours of booking</li>
          </ul>
        </div>
      </section>

      <section className="town-hotels" id="hotels" aria-labelledby="town-hotels-h">
        <div className="container town-wrap">
          <h2 id="town-hotels-h" className="town-h2">Where are you staying?</h2>
          <p className="town-lede">Pick the airport you fly into and your hotel, and book the ride on its own page.</p>
          <AreaHotelList
            hotels={hotels.map((h) => ({ key: h.key, name: h.name, shortName: h.shortName, reopens: h.reopens, other: h.other }))}
            airports={airports.map((a) => ({ code: a.code, city: a.city, oneWay: fareWords(a.oneWay), roundTrip: fareWords(a.roundTrip), drive: a.drive }))}
            areaName={name}
            search={named > 10}
            labelledBy="town-hotels-h"
          />
        </div>
      </section>

      <ReviewCarousel
        headingId="town-reviews-h"
        className="rv--area"
        action={{ label: 'Find your hotel', href: '#hotels', arrow: 'up', note: `${fareWords(fares.oneWay)} one way from Puerto Plata airport, for the whole vehicle and 1 to 4 guests.` }}
      />

      <section className="town-steps" aria-labelledby="town-steps-h">
        <div className="container town-wrap">
          <h2 id="town-steps-h" className="town-h2">How the ride goes</h2>
          <ol className="town-steps-list">
            {steps.map((s, i) => (
              <li key={s.title} className="town-step">
                <span className="town-step-icon">{STEP_ICONS[i]}</span>
                <span className="town-step-text">
                  <span className="town-step-title">{s.title}</span>
                  <span className="town-step-body">{s.body}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="town-faq" aria-labelledby="town-faq-h">
        <div className="container town-wrap">
          <h2 id="town-faq-h" className="town-h2">Questions about the ride to {place}</h2>
          <div className="town-faq-list">
            {faqs.map((f, i) => (
              <details key={f.q} className="town-faq-item" open={i === 0}>
                <summary><h3>{f.q}</h3></summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
          <p className="town-again">
            <a href="#hotels" className="town-cta town-cta--again">
              Find your hotel
              <Arrow dir="up" />
            </a>
          </p>
        </div>
      </section>

      <nav className="town-others" aria-labelledby="town-others-h">
        <div className="container town-wrap">
          <h2 id="town-others-h" className="town-h2">Other areas we drive to</h2>
          <ul className="town-others-list">
            {neighbours.map((a) => {
              const z = areaZone(a, HOME_AIRPORT)!
              return (
                <li key={a.slug}>
                  <Link href={areaPath(a)} prefetch={false} className="town-other">
                    <span className="town-other-name">{areaName(a)}</span>{' '}
                    <span className="town-other-meta">{`from $${areaFares(a).oneWay.min}, ${driveShort(z)} from POP`}</span>
                    <Arrow className="town-row-arrow" />
                  </Link>
                </li>
              )
            })}
          </ul>
          <p className="town-all">
            <Link href="/transfers">All airport transfers, and the fare for any hotel</Link>
          </p>
          <p className="town-rating-note">
            The reviews on this page are of our local team in Puerto Plata on Google ({PARTNER_RATING.score} from {PARTNER_RATING.count} reviews), quoted word for word.
          </p>
        </div>
      </nav>
      <AreaStickyBar label={`${area.mapName}, any hotel`} from={`from $${usual.oneWayUsd} one way`} />
      <Footer />
    </div>
  )
}
