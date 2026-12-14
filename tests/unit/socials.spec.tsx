import { describe, test, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { SOCIALS } from '../../components/Socials'
import { SOCIAL_HANDLE, SOCIAL_LINKS, SOCIAL_PLATFORM_HOMES, TRIPADVISOR_LISTING } from '../../lib/region'

/**
 * The footer's and the contact page's social icons (components/Socials). Every platform shows (owner, Dec 12 2026);
 * an icon opens the brand's own account once lib/region SOCIAL_LINKS names it, and the platform's home page until
 * then. Since Dec 14 2026 every platform is the brand's own: @mapltoursdr on Instagram, TikTok and YouTube, and the
 * Facebook Page at its own address (it has no username yet).
 */
describe('social icons', () => {
  test('every platform opens the brand\'s own account, named as the brand\'s', () => {
    const byLabel = Object.fromEntries(SOCIALS.map((s) => [s.label, s]))
    expect(byLabel.Instagram).toMatchObject({ href: 'https://www.instagram.com/mapltoursdr/', own: true })
    expect(byLabel.TikTok).toMatchObject({ href: 'https://www.tiktok.com/@mapltoursdr', own: true })
    expect(byLabel.Facebook).toMatchObject({ href: 'https://www.facebook.com/people/MAPL-Tours-Dominican-Republic/61597721995058/', own: true })
    expect(byLabel.YouTube).toMatchObject({ href: 'https://www.youtube.com/@mapltoursdr', own: true })
  })

  test('a platform with no account yet opens its home page and is named by the platform alone', () => {
    for (const s of SOCIALS) {
      const key = s.label.toLowerCase() as keyof typeof SOCIAL_LINKS
      if (SOCIAL_LINKS[key]) continue
      expect(s).toMatchObject({ href: SOCIAL_PLATFORM_HOMES[key], own: false })
    }
  })

  test('every account linked is the brand\'s handle on that platform, or its Facebook Page by id; never MAPL Tours Jamaica\'s', () => {
    for (const [platform, url] of Object.entries(SOCIAL_LINKS)) {
      if (!url) continue
      expect(url).not.toMatch(/jamaica/i)
      // The Facebook Page has no username yet: its address is its name and id (Dec 14 2026).
      if (platform === 'facebook') expect(url).toMatch(/^https:\/\/www\.facebook\.com\/people\/MAPL-Tours-Dominican-Republic\/61597721995058\/$/)
      else expect(new URL(url).pathname.replace(/^\/@?|\/$/g, '')).toBe(SOCIAL_HANDLE)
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
