import { describe, test, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { SOCIALS } from '../../components/Socials'
import { SOCIAL_HANDLE, SOCIAL_LINKS, SOCIAL_PLATFORM_HOMES, TRIPADVISOR_LISTING } from '../../lib/region'

/**
 * The footer's and the contact page's social icons (components/Socials). Every platform shows (owner, Dec 12 2026);
 * an icon opens the brand's own account once lib/region SOCIAL_LINKS names it, and the platform's home page until
 * then. Instagram opened Dec 14 2026 as @mapltoursdr; TikTok, Facebook and YouTube take the same handle when they open.
 */
describe('social icons', () => {
  test('Instagram opens the brand\'s own account, named as the brand\'s', () => {
    const ig = SOCIALS.find((s) => s.label === 'Instagram')!
    expect(ig).toMatchObject({ href: 'https://www.instagram.com/mapltoursdr/', own: true })
  })

  test('a platform with no account yet opens its home page and is named by the platform alone', () => {
    for (const s of SOCIALS) {
      const key = s.label.toLowerCase() as keyof typeof SOCIAL_LINKS
      if (SOCIAL_LINKS[key]) continue
      expect(s).toMatchObject({ href: SOCIAL_PLATFORM_HOMES[key], own: false })
    }
  })

  test('every account linked is the brand\'s handle on that platform, never MAPL Tours Jamaica\'s', () => {
    for (const url of Object.values(SOCIAL_LINKS)) {
      if (!url) continue
      expect(url).not.toMatch(/jamaica/i)
      expect(new URL(url).pathname.replace(/^\/@?|\/$/g, '')).toBe(SOCIAL_HANDLE)
    }
  })
})

describe('the footer\'s "Find us on"', () => {
  test('links this site\'s own Tripadvisor listing (Dec 14 2026), with no rating, never MAPL Tours Jamaica\'s', () => {
    expect(TRIPADVISOR_LISTING).toMatch(/^https:\/\/www\.tripadvisor\.[a-z.]+\/Attraction_Review-g147290-d34874844-Reviews-MAPL_Tours_Dominican_Republic-/)
    const footer = readFileSync('components/Footer.tsx', 'utf8')
    expect(footer).toContain('href={TRIPADVISOR_LISTING}')
    expect(footer).toContain("{t('Find us on')}")
    expect(footer).not.toMatch(/MAPL_Tours_Jamaica|d34605425/)
    // No rating until Tripadvisor shows one (the note above the row, which quotes the old badge, is not the row).
    const row = footer.slice(footer.indexOf('className="footer-trust"'), footer.indexOf('</a>', footer.indexOf('className="footer-trust"')))
    expect(row).toContain('href={TRIPADVISOR_LISTING}')
    expect(row).not.toMatch(/★|Excellent|out of 5/)
  })
})
