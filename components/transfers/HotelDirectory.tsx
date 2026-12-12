import Link from 'next/link'
import type { AreaLink } from '@/lib/transfer-areas'
import { groupDestinationsByZone } from '@/lib/airport-transfers'
import { AIRPORTS, AIRPORT_CODES } from '@/lib/airports'

/**
 * Every hotel ride page on /transfers, by airport and then by area, as plain links.
 *
 * Search Console, Nov 24 2026: Google had never crawled any of the
 * /transfers/<hotel> pages. They had been in the sitemap since Sept 24, but
 * nothing on the site linked to them (the rate card's hotel names are buttons
 * that fill the quote card), and Google had not re-read the sitemap since
 * April. This list is that link.
 *
 * Each airport is one closed <details> (Dec 11 2026): the guest picks the
 * airport they land at, and it opens on that airport's areas, each a short
 * heading over its hotels, reading down the columns the way a directory reads.
 * Until then each airport was a heading over six closed areas, 24 rows that ran
 * to 2,370px on a phone with nothing opened, because every airport serves the
 * same hotels. A closed <details> is still in the HTML, so crawlers read every
 * link. The markup stays bare (classes on the containers only, no per-link
 * styles): it ships in the HTML of a page most guests open on a phone.
 * prefetch is off because opening an airport shows over fifty links at once,
 * and prefetching each would cost a phone a request apiece.
 *
 * Names and areas come from the catalogue, the same as the rate card. The
 * count is of hotels: each area's "Other hotel or villa" page closes the area
 * and is not counted as one.
 */
export default function HotelDirectory({ areas = [] }: {
  /** The area pages (/transfers/to/<area>), worked out on the server (lib/transfer-areas areaLinks). */
  areas?: AreaLink[]
}) {
  const groups = groupDestinationsByZone().map(({ zone, items }) => ({
    zone,
    items: [...items].sort((a, b) => {
      const otherA = a.id.endsWith('-other') ? 1 : 0
      const otherB = b.id.endsWith('-other') ? 1 : 0
      return otherA - otherB || a.name.localeCompare(b.name, 'en')
    }),
  }))
  const hotelsIn = (items: { id: string }[]) => items.filter((d) => !d.id.endsWith('-other')).length

  return (
    <section className="xfer-hotels" aria-labelledby="hotel-pages">
      <div className="container" style={{ maxWidth: 1180 }}>
        <p className="xfer-hotels-kicker">Hotel pages</p>
        <h2 id="hotel-pages" className="xfer-section-h2">
          Every hotel we drive to.
        </h2>
        <p className="xfer-hotels-intro">
          Pick the airport you land at, then your hotel. Each one has its own page with its fare.
        </p>
        {areas.length ? (
          <nav className="xfer-towns" aria-labelledby="hotel-areas">
            <h3 id="hotel-areas" className="xfer-towns-h">By area, from Puerto Plata airport</h3>
            <ul className="xfer-towns-list">
              {areas.map((a) => (
                <li key={a.href}>
                  <Link href={a.href} prefetch={false}>
                    <span className="xfer-towns-name">{a.name}</span>{' '}
                    <span className="xfer-towns-from">{`from $${a.fromUsd}, ${a.drive}`}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
        {areas.length ? <h3 className="xfer-towns-h xfer-towns-h--areas">Every hotel, by airport</h3> : null}
        <div className="xfer-hotels-groups">
          {AIRPORT_CODES.map((code) => {
            const areas = groups.filter(({ zone }) => zone.airport === code)
            const count = areas.reduce((n, { items }) => n + hotelsIn(items), 0)
            return (
              <details key={code} className="xfer-hotels-group">
                <summary>
                  {/* The space keeps the spoken name "... (POP) 46 hotels", not "(POP)46"; flex layout drops it visually.
                      On a narrow phone the count drops under the name whole instead of splitting "46 / hotels".
                      The count is one string: as {count} {word}, React writes the space as a text node of its own,
                      which Chrome leaves out of the row's spoken name ("46hotels", measured Dec 11 2026). */}
                  <span className="xfer-hotels-head">
                    <h3 className="xfer-hotels-area">{`From ${AIRPORTS[code].name} (${code})`}</h3>{' '}
                    <span className="xfer-hotels-count">{`${count} ${count === 1 ? 'hotel' : 'hotels'}`}</span>
                  </span>
                </summary>
                <div className="xfer-hotels-areas">
                  {areas.map(({ zone, items }) => (
                    <div key={zone.code} className="xfer-hotels-areablock">
                      <h4 className="xfer-hotels-areaname">{zone.label}</h4>
                      <ul className="xfer-hotels-list">
                        {items.map((d) => (
                          <li key={d.id}>
                            <Link href={`/transfers/${d.id}`} prefetch={false}>
                              {d.name}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </details>
            )
          })}
        </div>
      </div>
    </section>
  )
}
