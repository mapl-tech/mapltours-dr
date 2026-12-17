import { describe, expect, test, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { TOUR_DESTINATIONS } from '@/lib/experiences'

const src = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')

/**
 * The search's suggestions list TOUR_DESTINATIONS (the home page's tiles did too until Dec 6 2026), one
 * entry per place AND province. Keyed by the name alone, React logged "Encountered two children
 * with the same key" on every home page load (Dec 5 2026): the catalogue then had a Monkeyland in
 * three provinces. Every tour since Dec 10 2026 (Lasanc Transfers Tours) is in Puerto Plata province,
 * so no name repeats today, and the repeat is held to three made-up tours below.
 */
describe('destination lists keep one React key per entry', () => {
  test('a place name alone repeats; place and province never do', async () => {
    // The real list: one province, so each place once, and each key once.
    const names = TOUR_DESTINATIONS.map((d) => d.name)
    expect(new Set(names).size).toBe(names.length)
    const keys = TOUR_DESTINATIONS.map((d) => `${d.name}|${d.parish}`)
    expect(new Set(keys).size).toBe(keys.length)

    // Three made-up tours to one place name in three provinces, as the Monkeyland parks were: the catalogue is
    // read again with them in it.
    vi.resetModules()
    vi.doMock('@/lib/catalogue', async (importOriginal) => {
      const real = await importOriginal<typeof import('@/lib/catalogue')>()
      const base = real.CATALOG[0]
      const twin = (id: number, parish: string) => ({ ...base, id, title: `Monkeyland ${parish} (test)`, destination: 'Monkeyland', parish })
      return { CATALOG: [...real.CATALOG, twin(991, 'La Altagracia'), twin(992, 'Samaná'), twin(993, 'Puerto Plata')] }
    })
    try {
      const { TOUR_DESTINATIONS: withTwins } = await import('@/lib/experiences')
      expect(withTwins.map((d) => d.name).filter((n) => n === 'Monkeyland')).toHaveLength(3)
      const twinKeys = withTwins.map((d) => `${d.name}|${d.parish}`)
      expect(new Set(twinKeys).size).toBe(twinKeys.length)
    } finally {
      vi.doUnmock('@/lib/catalogue')
      vi.resetModules()
    }
  })

  test('the search keys each destination by place and province', () => {
    // One list for the desktop and the phone since Dec 17 2026 (components/HeaderSearchResults).
    const list = src('components/HeaderSearchResults.tsx')
    expect(list).not.toContain('key={d.name}')
    expect(list.match(/key=\{`\$\{d\.name\}\|\$\{d\.parish\}`\}/g)).toHaveLength(1)
    expect(src('components/TopNav.tsx').match(/<HeaderSearchResults/g)).toHaveLength(2)
  })

  // Since Dec 6 2026 the home page's Popular destinations are the cities (lib/popular-cities, one per name, tested in
  // popular-cities.spec.ts), no longer this list of tour places.
  test('the home page no longer lists the tour places', () => {
    expect(src('components/FeedView.tsx')).not.toContain('TOUR_DESTINATIONS')
  })
})
