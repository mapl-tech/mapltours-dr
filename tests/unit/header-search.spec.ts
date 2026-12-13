import { describe, expect, test } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { singleExperiences } from '../../lib/experiences'
import { filterExperiences } from '../../lib/explore-search'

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
    expect(nav).toContain("() => (where.trim() && !whereMatchesPlace ? filterExperiences(singleExperiences, { search: where }) : []),")
    expect(nav).not.toMatch(/tourHits[\s\S]{0,200}\.slice\(0, \d+\)/)
    expect(read('components/ExploreView.tsx')).toContain('filterExperiences(singleExperiences, { search, cat: activeCat })')
  })

  test('"city tour", the walk\'s query: more than the four the list used to stop at, the Damajagua combo among them', () => {
    const hits = filterExperiences(singleExperiences, { search: 'city tour' })
    expect(hits.length).toBeGreaterThan(4)
    expect(hits.map((e) => e.title)).toContain('Damajagua Falls + Puerto Plata City Tour')
  })
})
