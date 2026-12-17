'use client'

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import Arrow from '@/components/ui/Arrow'
import { useI18n } from '@/lib/i18n'
import { HOME_AIRPORT, TRANSFER_AREAS, areaFares, areaName, areaZone, driveShort } from '@/lib/transfer-areas'

/**
 * Where are you headed? The six ride areas as a row of cards, each a photo, the area, its drive and its lowest round
 * trip, and a tap that opens the quote card's hotel list on that area (TransfersView browseArea). Owner, Dec 12 2026:
 * "I like the Where are you headed? section on the Jamaica site"; first drawn as map cards ("A drawn map card for all
 * six"), then, seeing them: "I want image here for the pictures, they can even be tour images". So a card shows the
 * place itself where a licensed photo of it exists (Maimón's Amber Cove, Cabarete Beach, Puerto Plata from the
 * mountain) and otherwise one of the owner's favourite tour photos, each at its tour card's face-checked crop. The
 * photo is decorative (the button names the area), so a tour photo is never announced as the area.
 *
 * Ordered by how many hotels each area has from POP, the most first (computed, as Jamaica's is by bookings). Nothing
 * moves on its own: a swipe, a trackpad, the keyboard or the two arrows move it, and the arrows hide where every card
 * fits (the home page's DestinationRail, the same way). Styles: the .areas block in globals.css.
 *
 * `sizes` is the width the photo is drawn at, not the box's: a 16:9 photo filling a 298px 4:3 box is 398px wide, and
 * asked for at 300 it came a third too small for a Retina screen (Dec 17 2026).
 */

const L = (page: string, file: string) => `/media/partners/lasanc/${page}/${file}`

/** Each area's photo and where it is held in the 4:3 frame (a tour photo keeps its tour card's position). */
const AREA_PHOTOS: Record<string, { src: string; position: string }> = {
  'playa-dorada': { src: L('city-tour-with-food', '12.webp'), position: '30% 50%' }, // tour 101: the merengue dancer and a guest
  sosua: { src: '/media/partners/adobe-stock/zip-line-kid-green-forest.webp', position: '50% 40%' }, // tour 107's zip line
  cabarete: { src: '/media/partners/pixabay/cabarete-beach.webp', position: '50% 60%' }, // Cabarete Beach itself
  cofresi: { src: L('buggy-per-couples', '01-card.webp'), position: '60% 50%' }, // tour 105: the buggy through the mud
  maimon: { src: '/media/partners/adobe-stock/amber-cove-sunset.webp', position: '75% 55%' }, // Amber Cove itself, at dusk
  'puerto-plata': { src: L('city-tour-cable-car', 'gallery-9e9a0167ec5b.webp'), position: '40% 50%' }, // the city from the mountain
}

export default function AreaCarousel({ onPick }: { onPick: (query: string) => void }) {
  const { formatPrice } = useI18n()
  const titleId = useId()
  const listRef = useRef<HTMLUListElement>(null)
  const [atStart, setAtStart] = useState(true)
  const [atEnd, setAtEnd] = useState(false)
  const sectionRef = useRef<HTMLElement>(null)
  // All six photos together as the row comes near, not one by one as each slides in: the browser does not look ahead
  // inside a sideways row, so a card arrived blank and filled a moment later (MAPL Tours Jamaica's row, the same way).
  const [near, setNear] = useState(false)
  useEffect(() => {
    const el = sectionRef.current
    if (!el) return
    if (typeof IntersectionObserver === 'undefined') { setNear(true); return }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); io.disconnect() } }, { rootMargin: '600px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  const cards = useMemo(() => {
    return TRANSFER_AREAS.map((a, order) => {
      const zone = areaZone(a, HOME_AIRPORT)
      const fares = areaFares(a, HOME_AIRPORT)
      const photo = AREA_PHOTOS[a.slug]
      return zone && photo
        ? {
            slug: a.slug,
            name: areaName(a),
            mapName: a.mapName,
            // What the hotel box searches: the area's own name finds exactly its hotels ("Puerto Plata city", not
            // "Puerto Plata", which every hotel on the card matches).
            query: a.linkName ?? a.mapName,
            drive: driveShort(zone),
            fromRoundTrip: fares.roundTrip.min,
            hotels: fares.hotels,
            order,
            photo,
          }
        : null
    })
      .filter((c): c is NonNullable<typeof c> => c !== null)
      .sort((p, q) => q.hotels - p.hotels || p.order - q.order)
  }, [])

  const update = useCallback(() => {
    const el = listRef.current
    if (!el) return
    const max = el.scrollWidth - el.clientWidth
    setAtStart(el.scrollLeft <= 1)
    setAtEnd(max <= 1 || el.scrollLeft >= max - 1)
  }, [])

  useEffect(() => {
    const el = listRef.current
    if (!el) return
    update()
    el.addEventListener('scroll', update, { passive: true })
    const resized = new ResizeObserver(update)
    resized.observe(el)
    return () => {
      el.removeEventListener('scroll', update)
      resized.disconnect()
    }
  }, [update])

  const step = (dir: 1 | -1) => {
    const el = listRef.current
    const first = el?.firstElementChild as HTMLElement | null
    if (!el || !first) return
    const gap = parseFloat(getComputedStyle(el).columnGap) || 0
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollBy({ left: dir * (first.offsetWidth + gap), behavior: reduce ? 'auto' : 'smooth' })
  }

  return (
    <section ref={sectionRef} className="xfer-areas areas" aria-labelledby={titleId}>
      <div className="container areas-head" style={{ maxWidth: 1180 }}>
        <div>
          <p className="areas-kicker">Flat fares from Puerto Plata airport</p>
          <h2 id={titleId} className="areas-title">
            Where are you <em>headed?</em>
          </h2>
          <p className="areas-sub">One price for the whole vehicle, for up to four. Tap your area to see your hotel&rsquo;s fare.</p>
        </div>
        <div className="areas-controls" hidden={atStart && atEnd}>
          <button type="button" className="areas-btn" onClick={() => step(-1)} disabled={atStart} aria-label="Previous area">
            <ChevronLeft size={20} aria-hidden="true" />
          </button>
          <button type="button" className="areas-btn" onClick={() => step(1)} disabled={atEnd} aria-label="Next area">
            <ChevronRight size={20} aria-hidden="true" />
          </button>
        </div>
      </div>
      <ul ref={listRef} className="areas-track" data-more-start={atStart ? undefined : ''} data-more-end={atEnd ? undefined : ''}>
        {cards.map((c) => (
          <li key={c.slug}>
            <button
              type="button"
              className="areas-card"
              onClick={() => onPick(c.query)}
              aria-label={`${c.name}: ${c.drive} from Puerto Plata airport, from ${formatPrice(c.fromRoundTrip)} round trip. Find my hotel`}
            >
              <span className="areas-photo" aria-hidden="true">
                {near ? (
                  <Image src={c.photo.src} alt="" fill loading="eager" sizes="(max-width: 767px) 104vw, 400px" style={{ objectFit: 'cover', objectPosition: c.photo.position }} />
                ) : null}
              </span>
              <span className="areas-info">
                <span className="areas-name">{c.name}</span>
                {/* The drive is written for mid-sentence ("about 25 min"); here it starts the line. */}
                <span className="areas-drive">{c.drive.charAt(0).toUpperCase() + c.drive.slice(1)} from Puerto Plata airport</span>
                <span className="areas-price">
                  <span>From</span> <strong>{formatPrice(c.fromRoundTrip)}</strong> <span>round trip</span>
                </span>
                <span className="areas-go">Find my hotel<Arrow /></span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="container areas-foot" style={{ maxWidth: 1180 }}>
        Somewhere else, or 8 or more? <Link href="/contact">Ask us for a price</Link>
      </p>
    </section>
  )
}
