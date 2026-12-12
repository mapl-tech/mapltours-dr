'use client'

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import Arrow from '@/components/ui/Arrow'
import { useI18n } from '@/lib/i18n'
import { HOME_AIRPORT, TRANSFER_AREAS, areaFares, areaName, areaZone, driveShort } from '@/lib/transfer-areas'
import { AREA_POINTS, MAP_H, MAP_W, POP, ROUTES, landPath, linePath, project } from '@/lib/north-coast-map'

/**
 * Where are you headed? The six ride areas as a row of cards, each the stretch of coast from Puerto Plata airport to
 * the area with the road drawn, its drive and its lowest round trip, and a tap that opens the quote card's hotel list
 * on that area (TransfersView browseArea). Owner, Dec 12 2026: "I like the Where are you headed? section on the
 * Jamaica site"; asked how the cards should look with licensed photos of only four areas, "A drawn map card for all
 * six". So each card is a map, zoomed to its own route, never a photo of somewhere else.
 *
 * Ordered by how many hotels each area has from POP, the most first (computed, as Jamaica's is by bookings). Nothing
 * moves on its own: a swipe, a trackpad, the keyboard or the two arrows move it, and the arrows hide where every card
 * fits (the home page's DestinationRail, the same way). Styles: the .areas block in globals.css.
 */

/** The map's frame on a card: 4 wide by 3 tall. */
const ASPECT = 4 / 3

interface View { x: number; y: number; w: number; h: number }

/** The part of the coast a card shows: the airport, the road and the area, with room around them, never outside the map. */
function viewFor(slug: string): View | null {
  const route = ROUTES[slug]
  const here = AREA_POINTS[slug]
  if (!route || !here) return null
  const pts = [POP, here, ...route].map(project)
  let x0 = Math.min(...pts.map((p) => p[0]))
  let x1 = Math.max(...pts.map((p) => p[0]))
  let y0 = Math.min(...pts.map((p) => p[1]))
  let y1 = Math.max(...pts.map((p) => p[1]))
  // Room for the pins and their names, and a floor so the nearest area is not drawn as a blur of one street.
  const pad = Math.max(60, 0.22 * Math.max(x1 - x0, y1 - y0))
  x0 -= pad; x1 += pad; y0 -= pad; y1 += pad
  let w = Math.max(x1 - x0, 260)
  let h = y1 - y0
  if (w / h < ASPECT) w = h * ASPECT
  else h = w / ASPECT
  if (h > MAP_H) { h = MAP_H; w = h * ASPECT }
  const cx = (x0 + x1) / 2
  const cy = (y0 + y1) / 2
  const x = Math.min(Math.max(cx - w / 2, 0), MAP_W - w)
  const y = Math.min(Math.max(cy - h / 2, 0), MAP_H - h)
  return { x, y, w, h }
}

/** A point's place on a card, in percent of its frame. */
const at = (v: View, p: [number, number]) => ({ left: ((p[0] - v.x) / v.w) * 100, top: ((p[1] - v.y) / v.h) * 100 })

export default function AreaCarousel({ onPick }: { onPick: (query: string) => void }) {
  const { formatPrice } = useI18n()
  const titleId = useId()
  const listRef = useRef<HTMLUListElement>(null)
  const [atStart, setAtStart] = useState(true)
  const [atEnd, setAtEnd] = useState(false)

  const cards = useMemo(() => {
    return TRANSFER_AREAS.map((a, order) => {
      const zone = areaZone(a, HOME_AIRPORT)
      const fares = areaFares(a, HOME_AIRPORT)
      const view = viewFor(a.slug)
      return zone && view && fares.hotels >= 0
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
            view,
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

  const land = landPath()

  return (
    <section className="xfer-areas areas" aria-labelledby={titleId}>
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
        {cards.map((c) => {
          const v = c.view
          const pop = at(v, project(POP))
          const here = at(v, project(AREA_POINTS[c.slug]))
          const r = v.w * 0.024
          // The area's name sits under its pin, or above it when the pin is near the bottom of the frame.
          const nameBelow = here.top < 70
          return (
            <li key={c.slug}>
              <button
                type="button"
                className="areas-card"
                onClick={() => onPick(c.query)}
                aria-label={`${c.name}: ${c.drive} from Puerto Plata airport, from ${formatPrice(c.fromRoundTrip)} round trip. Find my hotel`}
              >
                <span className="areas-map" aria-hidden="true">
                  <svg viewBox={`${v.x} ${v.y} ${v.w} ${v.h}`} preserveAspectRatio="xMidYMid slice" focusable="false">
                    <rect x={v.x} y={v.y} width={v.w} height={v.h} className="areas-map-sea" />
                    <path d={land} className="areas-map-land" vectorEffect="non-scaling-stroke" />
                    <path d={linePath(ROUTES[c.slug])} className="areas-map-road-under" vectorEffect="non-scaling-stroke" />
                    <path d={linePath(ROUTES[c.slug])} className="areas-map-road" vectorEffect="non-scaling-stroke" />
                    <circle cx={project(POP)[0]} cy={project(POP)[1]} r={r} className="areas-map-airport" vectorEffect="non-scaling-stroke" />
                    <circle cx={project(AREA_POINTS[c.slug])[0]} cy={project(AREA_POINTS[c.slug])[1]} r={r * 1.9} className="areas-map-halo" />
                    <circle cx={project(AREA_POINTS[c.slug])[0]} cy={project(AREA_POINTS[c.slug])[1]} r={r} className="areas-map-here" vectorEffect="non-scaling-stroke" />
                  </svg>
                  <span className="areas-pin areas-pin--pop" style={{ left: `${pop.left}%`, top: `${pop.top}%` }}>POP</span>
                  <span className={`areas-pin areas-pin--here${nameBelow ? '' : ' areas-pin--above'}`} style={{ left: `${here.left}%`, top: `${here.top}%` }}>{c.mapName}</span>
                </span>
                <span className="areas-info">
                  <span className="areas-name">{c.name}</span>
                  <span className="areas-drive">{c.drive} from Puerto Plata airport</span>
                  <span className="areas-price">
                    <span>From</span> <strong>{formatPrice(c.fromRoundTrip)}</strong> <span>round trip</span>
                  </span>
                  <span className="areas-go">Find my hotel<Arrow /></span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      <p className="container areas-foot" style={{ maxWidth: 1180 }}>
        Somewhere else, or 8 or more? <Link href="/contact">Ask us for a price</Link>
      </p>
    </section>
  )
}
