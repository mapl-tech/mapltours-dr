'use client'

import { useEffect, useState } from 'react'
import Arrow from '@/components/ui/Arrow'

/**
 * Phones only (CSS hides it from 900px): a bar at the foot of the screen that brings the area page's one action back
 * once its button has scrolled away (Sentinel, Dec 12 2026, on a 5,200px phone page with one action at the top). It
 * appears only while the hero's button is off screen and neither the hotel list (where it leads) nor the page's
 * closing links are on screen, so it never doubles an action in view or covers the end of the page. It is not shown
 * until the observers have run, so a guest without JavaScript never meets a bar that cannot react.
 * Styles: .town-bar in app/globals.css.
 */
export default function AreaStickyBar({ label, from }: { label: string; from: string }) {
  const [show, setShow] = useState(false)
  useEffect(() => {
    const cta = document.getElementById('town-cta')
    const hotels = document.getElementById('hotels')
    const end = document.getElementById('town-others-h')
    if (!cta || !hotels || !end || typeof IntersectionObserver === 'undefined') return
    const seen = new Map<Element, boolean>([[cta, true], [hotels, false], [end, false]])
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) seen.set(e.target, e.isIntersecting)
      setShow(!seen.get(cta) && !seen.get(hotels) && !seen.get(end))
    })
    io.observe(cta)
    io.observe(hotels)
    io.observe(end)
    return () => io.disconnect()
  }, [])
  return (
    <div className="town-bar" data-show={show ? 'true' : undefined} aria-hidden={show ? undefined : true}>
      <p className="town-bar-text">
        <span className="town-bar-label">{label}</span>{' '}
        <span className="town-bar-from">{from}</span>
      </p>
      <a href="#hotels" className="town-bar-cta" tabIndex={show ? undefined : -1}>
        Find your hotel
        <Arrow dir="down" />
      </a>
    </div>
  )
}
