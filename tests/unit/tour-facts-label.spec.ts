import { describe, expect, test, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { experiences } from '../../lib/experiences'
import { factsOpenerLabel } from '../../lib/tour-facts'
import { languages, useI18nStore } from '../../lib/i18n'

/**
 * What opens a tour's facts dialog names what that dialog holds, and no more (lib/tour-facts factsOpenerLabel). From a
 * live walk on Dec 12 2026: every tour's line read "What's included, ages and what to bring", and the Puerto Plata City
 * Tour's dialog has no bring list. The dialog (components/TourFacts) shows "Ages and fitness" only with an age or a
 * fitness note and "What to bring" only with a bring list, so the label follows the same fields.
 */

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const byTitle = (title: string) => experiences.find((e) => e.title === title)!

describe('the label follows the catalogue', () => {
  test.each(experiences.map((e) => [e.id, e] as const))('tour %i', (_, e) => {
    for (const lead of ["What's included", 'All details'] as const) {
      const label = factsOpenerLabel(e, lead)
      expect(label.startsWith(lead === "What's included" && !e.included?.length ? 'Details' : lead)).toBe(true)
      expect(/\bages\b/.test(label)).toBe(!!e.ages)
      expect(/\bfitness\b/.test(label)).toBe(!e.ages && !!e.fitness)
      expect(label.includes('what to bring')).toBe(!!e.bring?.length)
      expect(label).not.toMatch(/[–—]/)
    }
  })

  test('the walk\'s tour, and each shape a label can take', () => {
    expect(factsOpenerLabel(byTitle('Puerto Plata City Tour'))).toBe("What's included and ages")
    expect(factsOpenerLabel(byTitle('Puerto Plata City Tour'), 'All details')).toBe('All details and ages')
    expect(factsOpenerLabel(byTitle('Damajagua Falls: Climb, Jump & Slide'))).toBe("What's included, ages and what to bring")
    expect(factsOpenerLabel({ included: ['A guide'], bring: ['A towel'] })).toBe("What's included and what to bring")
    expect(factsOpenerLabel({ included: ['A guide'] })).toBe("What's included")
    expect(factsOpenerLabel({ included: ['A guide'], fitness: 'Some climbing.' })).toBe("What's included and fitness")
    expect(factsOpenerLabel({})).toBe('Details')
    expect(factsOpenerLabel({}, 'All details')).toBe('All details')
  })

  test('every side-panel label the catalogue gives is translated into each language the site offers', () => {
    const labels = Array.from(new Set(experiences.map((e) => factsOpenerLabel(e, 'All details'))))
    const store = useI18nStore.getState()
    // No localStorage under Node: the store says so when the language changes, which is not what this test is about.
    const quiet = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      for (const lang of languages.filter((l) => !l.code.startsWith('en'))) {
        store.setLang(lang)
        for (const label of labels) expect(useI18nStore.getState().t(label), `${lang.code}: ${label}`).not.toBe(label)
      }
    } finally {
      store.setLang(languages[0])
      quiet.mockRestore()
    }
  })
})

describe('every opener of the dialog uses it', () => {
  test('the reel\'s lines, the phone line\'s name and the side panel\'s button; the old fixed words are gone', () => {
    const reel = read('components/ExperienceDetail.tsx')
    expect(reel).toContain('const factsLabel = t(factsOpenerLabel(exp))')
    expect(reel).toContain('<span className="reel-included" style={includedStyle}>{factsLabel}</span>')
    expect(reel).toContain('aria-label={`${exp.destination}, ${exp.duration}. ${factsLabel}`}')
    expect(reel.match(/(?<!\$)\{factsLabel\}/g)?.length).toBe(2) // the summary's line and the other cards' button
    expect(reel).toContain("{t(factsOpenerLabel(exp, 'All details'))}")
    expect(reel).not.toMatch(/ages and what to bring/)
  })
})
