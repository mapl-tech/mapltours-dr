'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useCallback, useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import type { PopularCity } from '@/lib/popular-cities'

/** The photo's width at each layout (globals.css .dest-rail): the carousel's tile, then its share of the row (a third of it, or half while two places show). */
const sizesFor = (n: number) => `(min-width: 1024px) ${Math.round(100 / Math.max(1, n)) + 1}vw, (min-width: 768px) 380px, 360px`

/**
 * The home page's Popular destinations: the city and the places its tours go (lib/popular-cities), most popular first.
 *
 * Owner, Dec 11 2026: "We do not have many options here, only make it in to a carousel on tablet and mobile, it does
 * not need to infinite scroll on desktop". So each place is one tile, once:
 *   - below 1024px a carousel the guest swipes (native scrolling with snap points, so a finger, a trackpad, the
 *     keyboard and a screen reader all move it the usual way), with Previous and Next buttons that move one tile and
 *     are disabled at each end (and hidden where every tile already fits);
 *   - from 1024px the tiles stand side by side in one row, with no buttons.
 * Nothing moves on its own, so there is nothing to pause (until Dec 11 the strip drifted and came round endlessly,
 * with a pause button).
 */
export default function DestinationRail({ cities }: { cities: PopularCity[] }) {
  const { t } = useI18n()
  const titleId = useId()
  const listRef = useRef<HTMLUListElement>(null)
  const [atStart, setAtStart] = useState(true)
  const [atEnd, setAtEnd] = useState(false)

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

  if (!cities.length) return null

  const step = (dir: 1 | -1) => {
    const el = listRef.current
    const first = el?.firstElementChild as HTMLElement | null
    if (!el || !first) return
    const gap = parseFloat(getComputedStyle(el).columnGap) || 0
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollBy({ left: dir * (first.offsetWidth + gap), behavior: reduce ? 'auto' : 'smooth' })
  }

  const countLabel = (n: number) => (n === 1 ? t('1 tour') : t('{n} tours').replace('{n}', String(n)))

  return (
    <section className="section-y dest-rail reveal" aria-labelledby={titleId} data-count={cities.length} style={{ '--dest-n': cities.length } as CSSProperties}>
      <div className="container dest-rail__head">
        <h2 id={titleId} className="text-label dest-rail__title">{t('Popular destinations')}</h2>
        <div className="dest-rail__controls" hidden={atStart && atEnd}>
          <button type="button" className="dest-rail__btn" aria-label={t('Previous destination')} disabled={atStart} onClick={() => step(-1)}>
            <ChevronLeft size={20} aria-hidden="true" />
          </button>
          <button type="button" className="dest-rail__btn dest-rail__btn--next" aria-label={t('Next destination')} disabled={atEnd} onClick={() => step(1)}>
            <ChevronRight size={20} aria-hidden="true" />
          </button>
        </div>
      </div>
      <ul ref={listRef} className="dest-rail__list">
        {cities.map((c) => (
          <li key={c.name} className="dest-rail__item">
            <Link href={c.href} prefetch={false} className="dest-card">
              <Image src={c.image} alt="" fill sizes={sizesFor(cities.length)} style={{ objectFit: 'cover', objectPosition: c.imagePosition }} />
              <span className="dest-card__text">
                <span className="dest-card__name">{c.name}</span>
                <span className="dest-card__count">{countLabel(c.tours)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
