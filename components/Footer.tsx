'use client'

import Link from 'next/link'
import LanguageSwitcher from './LanguageSwitcher'
import { useI18n } from '@/lib/i18n'
import { requestConsentPrompt } from '@/lib/consent'
import { SOCIALS } from './Socials'
import { BRAND, TRIPADVISOR_LISTING } from '@/lib/region'
import { POPULAR_CITIES } from '@/lib/popular-cities'
import { TRANSFER_AREAS, areaPath } from '@/lib/transfer-area-list'

/**
 * Follow links, shown as brand icons rather than a text list. Each `<a>` is a
 * 44px tile (.footer-social) with an aria-label, because an icon with no text
 * has no accessible name otherwise. Glyphs are inline single-colour SVGs
 * (currentColor), the same approach as the Tripadvisor mark above, so no icon
 * font is pulled in and they inherit the footer's hover/focus colours.
 */

export default function Footer() {
  const { t } = useI18n()

  return (
    <footer style={{ background: 'var(--bg-dark)', borderTop: '1px solid var(--border-on-dark)', padding: '56px 0 32px' }}>
      <div className="container">
        {/* Logo + tagline */}
        <div className="footer-brand" style={{ marginBottom: 40 }}>
          {/* Dark-ground variant, sitting directly on --bg-dark. It carries a
              white wordmark and an outlined bus, so it needs no white plate
              behind it, the plate was a workaround from before that variant
              existed. Same 42px as the header lockup so the mark reads at one
              consistent size top and bottom. */}
          <div style={{ display: 'inline-block', marginBottom: 16 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              className="logo-on-dark"
              src="/mapl-logo-dark.svg"
              alt="MAPL Tours Dominican Republic"
              width={185}
              height={42}
              style={{ height: 42, width: 'auto', display: 'block' }}
            />
          </div>
          <p className="body-copy" style={{
            fontSize: 14, color: 'var(--text-on-dark-2)',
            fontFamily: 'var(--font-dm-sans)', lineHeight: 1.65, maxWidth: 300,
          }}>
            {t('Discover the Dominican Republic beyond the resort. Private airport rides and tours, run with the people who know it best.')}
          </p>
        </div>

        {/* Language switcher */}
        <div className="footer-lang" style={{ paddingBottom: 24, marginBottom: 24, borderBottom: '1px solid var(--border-on-dark)' }}>
          <LanguageSwitcher variant="footer" />
        </div>

        {/* Tripadvisor link.
            This block used to read "Recommended on [Tripadvisor] ★ 4.9
            Excellent" and pointed at tripadvisor.com generally. MAPL's actual
            listing has zero reviews and no rating at all, so the badge
            asserted a rating from a named third party that did not exist,
            using their trademark to do it. That is unlawful in MAPL's main
            markets (FTC Act s5, Canada's Competition Act, the UK DMCC Act
            2024) and is grounds for Tripadvisor to suspend the listing.
            What remains is a plain link to the real listing, with no rating
            claimed. Add a rating here only when Tripadvisor shows one, and
            only the number they actually show. */}
        {/* This site's own listing (owner, Dec 14 2026), as on MAPL Tours Jamaica, whose listing is its own. */}
        <div className="footer-trust" style={{
          paddingBottom: 36, marginBottom: 36,
          borderBottom: '1px solid var(--border-on-dark)',
          display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap',
        }}>
          <span style={{ fontSize: 12, color: 'var(--text-on-dark-3)', fontFamily: 'var(--font-dm-sans)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            {t('Find us on')}
          </span>
          <a href={TRIPADVISOR_LISTING} target="_blank" rel="noopener noreferrer" aria-label={`${BRAND} on Tripadvisor`} style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 44, opacity: 0.8 }}>
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="12" cy="12" r="12" fill="#34E0A1" />
              <circle cx="8.5" cy="13" r="2.5" stroke="white" strokeWidth="1.5" fill="none" />
              <circle cx="15.5" cy="13" r="2.5" stroke="white" strokeWidth="1.5" fill="none" />
              <path d="M12 7C9.5 7 7.5 8 6 9.5M12 7C14.5 7 16.5 8 18 9.5M12 7V5" stroke="white" strokeWidth="1.5" strokeLinecap="round" />
              <circle cx="8.5" cy="13" r="0.8" fill="white" />
              <circle cx="15.5" cy="13" r="0.8" fill="white" />
            </svg>
            <span style={{ fontFamily: 'var(--font-dm-sans)', fontWeight: 700, fontSize: 15, color: 'white' }}>Tripadvisor</span>
          </a>
        </div>

        {/* Link columns */}
        <div className="grid-footer" style={{
          paddingBottom: 36, borderBottom: '1px solid var(--border-on-dark)',
        }}>
          {[
            { title: 'Company', links: [
              { label: 'About', href: '/about' },
              { label: 'Contact us', href: '/contact' },
              { label: 'Careers', href: '/careers' },
              { label: 'Partner with us', href: '/partner' },
              { label: 'Press', href: '/press' },
              { label: 'Blog', href: '/blog' },
            ]},
            { title: 'Resources', links: [
              { label: 'Help Center', href: '/help' },
              { label: 'Safety', href: '/safety' },
              { label: 'Accessibility', href: '/accessibility' },
              { label: 'Gift Cards', href: '/gifts' },
              // The page that sets up the MCP connector: linked from nowhere else until Dec 12 2026.
              { label: 'Book with your AI assistant', href: '/connect' },
            ]},
            // The six area pages, west to east (lib/transfer-area-list): the pages that answer "Puerto Plata airport to
            // Sosúa", which no page but /transfers linked until Dec 12 2026. Place names are not translated.
            { title: 'Airport transfers', links: [
              ...TRANSFER_AREAS.map((a) => ({ label: a.linkName ?? a.mapName, href: areaPath(a), name: true })),
              { label: 'All airport transfers', href: '/transfers' },
            ]},
            // The home page's Popular destinations (lib/popular-cities), so a link here always finds tours.
            { title: 'Destinations', links: [
              ...POPULAR_CITIES.map((c) => ({ label: c.name, href: c.href, name: true })),
              { label: 'All experiences', href: '/explore' },
            ]},
          ].map((col) => (
            <div key={col.title}>
              {/* A heading over a list, as it looks (WCAG 1.3.1): the reset gives h2 and ul no margins, sizes or
                  bullets of their own, so this renders exactly as the styled paragraph and bare links did. */}
              <h2 style={{
                fontSize: 12, fontWeight: 600, fontFamily: 'var(--font-dm-sans)',
                color: 'white', marginBottom: 14, textTransform: 'uppercase',
                letterSpacing: '0.06em',
              }}>
                {t(col.title)}
              </h2>
              <ul>
              {col.links.map((l) => {
                const isExternal = l.href.startsWith('http')
                return (
                  <li key={l.label}>
                  <a
                    href={l.href}
                    // Rows and spacing are CSS (.footer-link): 44px rows on
                    // touch screens, where 21px links sat 12px apart.
                    className="footer-link"
                    {...(isExternal ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                    style={{
                      fontSize: 14, color: 'var(--text-on-dark-2)',
                      fontFamily: 'var(--font-dm-sans)',
                      cursor: 'pointer', transition: 'color 0.15s ease',
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.color = 'white' }}
                    onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-on-dark-2)' }}
                  >
                    {'name' in l && l.name ? l.label : t(l.label)}
                  </a>
                  </li>
                )
              })}
              </ul>
            </div>
          ))}

          {/* Connect: brand icons, not a text list. Every platform shows (owner, Dec 12 2026); an icon links to the
              brand's own account once lib/region SOCIAL_LINKS names it, and to the platform's home page until then. */}
          {SOCIALS.length > 0 && (
          <div className="footer-connect">
            <h2 style={{
              fontSize: 12, fontWeight: 600, fontFamily: 'var(--font-dm-sans)',
              color: 'white', marginBottom: 14, textTransform: 'uppercase',
              letterSpacing: '0.06em',
            }}>
              {t('Connect')}
            </h2>
            {/* A nav landmark so assistive tech announces these as one named
                group rather than three unrelated links. No `title`: it would
                duplicate the aria-label, which some screen readers then read
                twice, and a tooltip never appears on touch anyway. */}
            <nav className="footer-social" aria-label={t('Social media')}>
              {SOCIALS.map((s) => (
                <a
                  key={s.label}
                  href={s.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={s.own ? `MAPL Tours Dominican Republic on ${s.label}` : s.label}
                >
                  {s.icon}
                </a>
              ))}
            </nav>
          </div>
          )}
        </div>

        {/* Bottom bar */}
        <div className="footer-bottom" style={{
          paddingTop: 20,
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          fontSize: 12, color: 'var(--text-on-dark-3)',
          fontFamily: 'var(--font-dm-sans)', flexWrap: 'wrap', gap: 16,
        }}>
          {/* The brand only (owner, Nov 11 2026). The company's legal name is on /terms and /privacy. */}
          <p>© 2026 MAPL Tours Dominican Republic. {t('All rights reserved.')}</p>
          <div className="footer-legal" style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
            {[
              { label: 'Privacy Policy', href: '/privacy' },
              { label: 'Terms of Service', href: '/terms' },
            ].map(({ label, href }) => (
              <Link key={label} href={href} style={{ color: 'var(--text-on-dark-3)', textDecoration: 'none', cursor: 'pointer', transition: 'color 0.15s ease' }}
                onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--text-on-dark-2)' }}
                onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-on-dark-3)' }}
              >{t(label)}</Link>
            ))}
            {/* Opens the cookie question again, for anyone: the way to change an answer, or to give one unasked. */}
            <button type="button" className="footer-cookie-choices" onClick={(e) => requestConsentPrompt(e.currentTarget)}>{t('Cookie Preferences')}</button>
          </div>
        </div>
      </div>
    </footer>
  )
}
