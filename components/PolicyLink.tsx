'use client'

import { useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import LegalModal from '@/components/checkout/LegalModal'

/**
 * Above the tour details dialog (zIndex 2200, components/TourDetailsSheet) and below the trip notice (2300).
 * LegalModal's own layers (1000 and 1001) are pinned by consent-wiring.spec and shared with the checkouts, so the popup
 * is lifted here instead: this wrapper makes a stacking context at this level, and LegalModal's two layers order
 * themselves inside it.
 */
export const POLICY_LAYER = 2250

/**
 * "Full policy", under a tour's price and in its details (Dec 21 2026): the cancellation policy opens in place, in the
 * checkout's own window (LegalModal, led by the plain-language answer), never as /terms in a new tab. A guest choosing
 * a tour who leaves the page to read a policy has left the tour.
 *
 * - A real link, opened as a popup by a plain click. It is in the page's own HTML (components/TourAboutSection), so it
 *   works before the page's script has loaded, for a reader with none, and in a new tab for a guest who asks for one.
 * - Portaled to <body>: the desktop panel and the details dialog are scroll and stacking contexts of their own.
 * - Escape, Tab and focus are LegalModal's focus trap, which stacks: Escape closes the popup alone and the details
 *   dialog stays open under it. The link takes the focus first, because Safari does not focus a link that is clicked,
 *   and focus would otherwise come back to nowhere.
 * - A click inside the popup never reaches what it was opened from (the reel's handlers, the details dialog's scrim).
 * - The policy is in English on every page, and says so to a screen reader.
 */
export default function PolicyLink({ children, className, style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  const [open, setOpen] = useState(false)
  const show = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.focus({ preventScroll: true })
    setOpen(true)
  }
  return (
    <>
      <a href="/terms" aria-haspopup="dialog" className={className} style={style} onClick={show}>{children}</a>
      {open && createPortal(
        <div lang="en" style={{ position: 'relative', zIndex: POLICY_LAYER }} onClick={(e) => e.stopPropagation()}>
          <LegalModal kind="terms" answer="cancellation" onClose={() => setOpen(false)} />
        </div>,
        document.body,
      )}
    </>
  )
}
