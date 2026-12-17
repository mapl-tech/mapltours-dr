import { describe, expect, test } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { CITY_PLACES, POPULAR_CITIES, POPULARITY_SOURCE, SEARCH_PLACES, filledRooms } from '@/lib/popular-cities'
import { TOUR_DESTINATIONS, experiences, singleExperiences } from '@/lib/experiences'
import { filterExperiences } from '@/lib/explore-search'
import { headerSearch } from '@/lib/header-search'
import media from '@/lib/partner-media.json'

const src = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')

/**
 * The home page's Popular destinations, most popular first, in an endless rail (owner, Dec 6 2026: "make Popular
 * destinations the cities and make it infinite scroll with the most popular first"). Since Dec 10 2026 every tour runs
 * from one city, Puerto Plata (Lasanc Transfers Tours), so the rail is that city and then the places its tours go.
 */
describe('Popular destinations: the city and the places its tours go, most popular first', () => {
  test('the city by hotel rooms filled a night (SITUR, as Acento reported it on May 6 2026), then the places with no figure of their own by the tours they find', () => {
    // Mount Isabel de Torres was third until Dec 12 2026: both of its tours rode the cable car, which is closed for a
    // rebuild, so both are paused (lib/tour-pause), its search finds no tour on sale, and its tile is out.
    expect(POPULAR_CITIES.map((c) => c.name)).toEqual(['Puerto Plata', 'Damajagua'])
    const ranked = POPULAR_CITIES.filter((c) => c.filledRooms !== null)
    expect(ranked.map((c) => c.name)).toEqual(['Puerto Plata'])
    for (let i = 1; i < ranked.length; i++) expect(ranked[i - 1].filledRooms!).toBeGreaterThan(ranked[i].filledRooms!)
    // Puerto Plata: 9,438 rooms at 55.7%, 5,256.97 filled a night.
    expect(Math.round(POPULAR_CITIES[0].filledRooms!)).toBe(5_257)
    // Rooms filled, not rooms: in the same SITUR figures La Romana's 2,335 rooms at 83% (1,938 a night) fill more
    // than Samaná's 3,134 at 58.2% (1,824), so a town with fewer rooms can rank above one with more.
    expect(Math.round(filledRooms({ rooms: 2_335, occupancy: 0.83 })!)).toBe(1_938)
    expect(Math.round(filledRooms({ rooms: 3_134, occupancy: 0.582 })!)).toBe(1_824)
    // The places without figures come after, by how many tours their search finds: Damajagua's falls (4).
    const unranked = POPULAR_CITIES.filter((c) => c.filledRooms === null)
    expect(unranked.map((c) => [c.name, c.tours])).toEqual([['Damajagua', 4]])
    expect(POPULAR_CITIES.indexOf(unranked[0])).toBe(ranked.length)
    expect(POPULAR_CITIES.at(-1)!.filledRooms).toBeNull()
    expect(filledRooms(null)).toBeNull()
    expect(POPULARITY_SOURCE.url).toMatch(/^https:\/\/acento\.com\.do\/turismo\//)
  })

  test('each tile opens /explore on its own name, and its count is what that search lists: never an empty page', () => {
    for (const c of POPULAR_CITIES) {
      expect(c.href, c.name).toBe(`/explore?q=${encodeURIComponent(c.name)}`)
      expect(c.tours, c.name).toBe(filterExperiences(singleExperiences, { search: c.name }).length)
      expect(c.tours, c.name).toBeGreaterThan(0)
    }
  })

  test('each photo is listed for the deploy guard and was taken there: a photo from a tour to that place, in its province', () => {
    const files = (media as { files: { file: string; tourPlanId: number }[] }).files
    for (const c of POPULAR_CITIES) {
      const entry = files.find((f) => f.file === c.image)
      expect(entry, c.name).toBeTruthy()
      expect(existsSync(join(process.cwd(), 'public', c.image)), c.image).toBe(true)
      const from = experiences.find((e) => e.id === entry!.tourPlanId)
      expect(from?.parish, c.name).toBe(c.province)
      // Every place is in Puerto Plata province, so the province alone would not tell Damajagua from the city.
      expect(from?.destination, c.name).toBe(c.name)
    }
  })

  test('one tile per city, and the home page shows them in the Popular destinations carousel', () => {
    const names = POPULAR_CITIES.map((c) => c.name)
    expect(new Set(names).size).toBe(names.length)
    expect(src('components/FeedView.tsx')).toContain('<DestinationRail cities={POPULAR_CITIES} />')
  })

  test('a carousel on phones and tablets, one row on a desktop, each place once and nothing moving on its own', () => {
    // Owner, Dec 11 2026: "We do not have many options here, only make it in to a carousel on tablet and mobile, it
    // does not need to infinite scroll on desktop". Until then the strip held the list four times and drifted.
    const rail = src('components/DestinationRail.tsx')
    const css = src('app/globals.css')
    expect(rail).not.toContain('aria-hidden="true">') // no hidden copies of the list
    expect(rail.match(/cities\.map\(/g)).toHaveLength(1)
    expect(rail).not.toMatch(/requestAnimationFrame|Pause destinations/)
    // Native sideways scrolling with snap points below 1024px; the buttons move one tile and are off at each end.
    expect(css).toMatch(/\.dest-rail__list \{[^}]*overflow-x: auto;[^}]*scroll-snap-type: x mandatory;/)
    expect(css).toMatch(/\.dest-rail__item \{[^}]*scroll-snap-align: start;/)
    expect(rail).toContain('disabled={atStart}')
    expect(rail).toContain('disabled={atEnd}')
    // From 1024px one row of tiles, no buttons.
    expect(css).toMatch(/@media \(min-width: 1024px\) \{\n  \.dest-rail__controls \{ display: none; \}\n  \.dest-rail__list \{[^}]*grid-template-columns: repeat\(var\(--dest-n, 3\), minmax\(0, 1fr\)\);/)
  })

  test('the header search lists the same cities under Popular destinations, and typed words still find every tour place once', () => {
    expect(CITY_PLACES.map((d) => d.name)).toEqual(POPULAR_CITIES.map((c) => c.name))
    expect(SEARCH_PLACES.slice(0, CITY_PLACES.length)).toEqual(CITY_PLACES)
    const keys = SEARCH_PLACES.map((d) => `${d.name}|${d.parish}`)
    expect(new Set(keys).size).toBe(keys.length)
    for (const d of TOUR_DESTINATIONS) expect(keys, d.name).toContain(`${d.name}|${d.parish}`)
    // Both lists, the desktop's and the phone's, show what lib/header-search finds.
    expect(headerSearch('').places).toEqual(CITY_PLACES)
    for (const d of SEARCH_PLACES) expect(headerSearch(d.name).places, d.name).toContainEqual(d)
    expect(src('components/TopNav.tsx')).toContain('const hits = useMemo(() => headerSearch(where), [where])')
  })
})

