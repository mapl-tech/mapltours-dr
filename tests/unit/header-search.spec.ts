import { describe, expect, test } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { singleExperiences } from '../../lib/experiences'
import { filterExperiences } from '../../lib/explore-search'
import { headerSearch, headerSearchHref } from '../../lib/header-search'
import { DESTINATIONS } from '../../lib/airport-transfers'
import { TRANSFER_AREAS } from '../../lib/transfer-area-list'

/**
 * The header's search (components/TopNav), from a live walk on Dec 12 2026:
 * - on a desktop, typing "Damajagua" in Where and then opening Who left the results list open under the guests panel,
 *   the two overlapping: the close-on-outside handler stood down for a press inside ANY dropdown, so opening one never
 *   closed another. Each dropdown now has a name, and every one that does not hold the press or the focus closes;
 * - the phone sheet listed four tours for "city tour" and its Search opened "5 of 11 experiences": the list stopped at
 *   four. It now lists every tour the explore page counts, by the explore page's own filter.
 * Measured in Chrome at 1440 and WebKit (iPhone 13) on the dev server (session scratchpad, uifix/p2*.mjs, p3.mjs).
 */

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const nav = read('components/TopNav.tsx')

describe('opening one header panel puts the others away', () => {
  test('each dropdown is named, and the handler closes every one the press or the focus is not inside', () => {
    expect(nav).toContain('data-dropdown="where"')
    expect(nav).toContain('data-dropdown="who"')
    expect(nav).toContain('data-dropdown="profile"')
    expect(nav).not.toMatch(/\sdata-dropdown(?=\s|>)/) // no unnamed dropdown left in the header
    expect(nav).toContain("const own = (e.target as HTMLElement).closest?.('[data-dropdown]')?.getAttribute('data-dropdown')")
    expect(nav).toContain("if (own !== 'who') setShowGuests(false)")
    expect(nav).toContain("if (own !== 'where') setShowWhere(false)")
    expect(nav).toContain("if (own !== 'profile') setShowProfileMenu(false)")
    // The old stand-down for a press in any dropdown is gone.
    expect(nav).not.toContain("if (target.closest?.('[data-dropdown]')) return")
    // Pressed and focused alike (a tab into another panel closes this one).
    expect(nav).toContain("document.addEventListener('mousedown', close)")
    expect(nav).toContain("document.addEventListener('focusin', close)")
  })
})

describe('the tours the search lists are the tours its results page counts', () => {
  test('every match, by the explore page\'s own filter, with no cap', () => {
    for (const q of ['city tour', 'waterfall', 'atv', 'private tour', 'umbrella']) {
      expect(headerSearch(q).tours.map((e) => e.id), q).toEqual(filterExperiences(singleExperiences, { search: q }).map((e) => e.id))
    }
    expect(read('components/ExploreView.tsx')).toContain('filterExperiences(singleExperiences, { search, cat: activeCat })')
  })

  test('"city tour", the walk\'s query: more than the four the list used to stop at, the Damajagua combo among them', () => {
    const hits = headerSearch('city tour').tours
    expect(hits.length).toBeGreaterThan(4)
    expect(hits.map((e) => e.title)).toContain('Damajagua Falls + Puerto Plata City Tour')
  })
})

/**
 * What a guest types for their hotel, from the walk of Dec 17 2026: without its accents "Barceló", "Sosúa", "Cofresí"
 * and "Maimón" each read "No destinations found", a hotel that was found was listed once per airport with the same
 * message under it, and Search opened an empty tours page.
 */
describe('a hotel or a town, as a guest types it', () => {
  const names = (q: string) => headerSearch(q).hotels.map((d) => d.name)

  test('with or without its accents, the same hotels', () => {
    for (const [plain, accented] of [['barcelo', 'Barceló'], ['cofresi', 'Cofresí'], ['sosua', 'Sosúa'], ['maimon', 'Maimón']]) {
      expect(names(plain).length, plain).toBeGreaterThan(0)
      expect(names(plain), plain).toEqual(names(accented))
      expect(headerSearch(plain).none, plain).toBe(false)
    }
    expect(names('barcelo')).toEqual(['Barceló Puerto Plata'])
  })

  test('each hotel once, from Puerto Plata\'s airport', () => {
    for (const q of ['iberostar', 'cofresi', 'cabarete', 'viva', 'senator', 'puerto plata']) {
      const { hotels } = headerSearch(q)
      expect(new Set(hotels.map((d) => d.name)).size, q).toBe(hotels.length)
      expect(hotels.every((d) => d.airport === 'POP'), q).toBe(true)
    }
  })

  test('a hotel\'s former name finds the hotel it is now', () => {
    expect(names('riu bachata')).toEqual(['Senator Puerto Plata Spa Resort'])
  })

  test('a town we drive to leads with its own page', () => {
    for (const [q, slug] of [['sosua', 'sosua'], ['Cabarete', 'cabarete'], ['cofresi', 'cofresi'], ['amber cove', 'maimon'], ['playa dorada', 'playa-dorada']]) {
      expect(headerSearch(q).area?.slug, q).toBe(slug)
    }
    expect(headerSearch('iberostar').area).toBeNull()
  })

  test('beside a tour or a place, only hotels with the words in their own name: "atv" is tours, not a guess at a hotel', () => {
    expect(names('atv')).toEqual([])
    expect(names('city tour')).toEqual([])
    const pp = headerSearch('puerto plata')
    expect(pp.places.map((p) => p.name)).toContain('Puerto Plata')
    expect(pp.hotels.length).toBeGreaterThan(0)
    expect(pp.hotels.every((d) => d.name.includes('Puerto Plata') && !d.id.endsWith('-other'))).toBe(true)
  })

  test('the ride itself, and the cities we meet flights in', () => {
    for (const q of ['airport', 'airport transfer', 'taxi', 'punta cana', 'Santo Domingo', 'SDQ']) {
      expect(headerSearch(q).rides, q).toBe(true)
      expect(headerSearch(q).none, q).toBe(false)
    }
  })

  test('nothing found says so once, and only then', () => {
    expect(headerSearch('zzzz').none).toBe(true)
    expect(headerSearch('b')).toMatchObject({ browsing: true, none: false })
    expect(headerSearch('  ')).toMatchObject({ browsing: true, none: false })
    const list = read('components/HeaderSearchResults.tsx')
    expect(list.match(/t\('No destinations found'\)/g)).toHaveLength(1)
    expect(list).toContain('{hits.none && (')
  })
})

describe('Search goes where the list points', () => {
  test('a tour or a place to the explore page, a town to its page, a hotel to its fare, the ride to the rides page', () => {
    expect(headerSearchHref('')).toBe('/explore')
    expect(headerSearchHref('waterfall')).toBe('/explore?q=waterfall')
    expect(headerSearchHref('Puerto Plata')).toBe('/explore?q=Puerto%20Plata')
    expect(headerSearchHref('sosua')).toBe('/transfers/to/sosua')
    expect(headerSearchHref('barcelo')).toBe('/transfers?to=pop-barcelo-puerto-plata')
    expect(headerSearchHref('punta cana')).toBe('/transfers')
    expect(headerSearchHref('villa')).toBe('/transfers')
    expect(headerSearchHref('zzzz')).toBe('/explore?q=zzzz')
  })

  test('every town and every hotel on the card, typed without accents, opens a ride and never an empty tours page', () => {
    const plain = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    for (const a of TRANSFER_AREAS) {
      if (a.slug === 'puerto-plata') continue // the city: its tours come first
      expect(headerSearchHref(plain(a.mapName)), a.mapName).toBe(`/transfers/to/${a.slug}`)
    }
    for (const d of DESTINATIONS.filter((x) => x.airport === 'POP' && !x.id.endsWith('-other'))) {
      const href = headerSearchHref(plain(d.name))
      expect(href.startsWith('/transfers') || headerSearch(plain(d.name)).tours.length > 0, `${d.name} -> ${href}`).toBe(true)
    }
  })

  test('the box, the button and the phone\'s sheet all use it', () => {
    expect(nav.match(/router\.push\(headerSearchHref\(where\)\)/g)).toHaveLength(4)
  })
})
