import { describe, expect, test } from 'vitest'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { HERO_VIDEO_PHONE, HERO_VIDEO_PHONE_HEVC, HERO_POSTER_PHONE, HERO_POSTER, HERO_VIDEO_540, HERO_VIDEO_720, HERO_VIDEO_1080 } from '@/lib/images'
import partnerMedia from '../../lib/partner-media.json'
import plan from '../../docs/partners/lasanc-catalogue-plan.json'

/**
 * The home hero (Dec 12 2026; owner, Dec 11: "I need a better more award winning hero video, can you use these and some
 * clips from the youtube video? I need everything to be award winning"): five shots of what we sell, Puerto Plata from
 * Mount Isabel de Torres (Adobe Stock), a jump at Damajagua (Lasanc's film), Cayo Arena (Adobe Stock), the rock slide at
 * Damajagua (Lasanc's film), Umbrella Street's umbrellas (Lasanc's city film; since the evening of Dec 12, owner: "I do
 * not like this clip int he hero, use a different one", of the Pixabay coast shot before it). Lasanc's three shots put
 * every file under the deploy guard (public/media/partners/hero) until Lasanc agrees in writing.
 */
type Stretch = { from: number; to: number }
type Src = { adobeStock?: number; youtubeFilm?: string; pixabayId?: number; stretches: Stretch[]; shot: string; download?: string; licence?: string }
type Rec = { file: string; hero?: boolean; owner: string; licence: string; bytes: number; sha256: string; sources: Src[] }
type Film = { lengthS: number; cutFor?: { from: number; to: number }; heroCut?: { from: number; to: number; files: string[]; shows: string } }
const pub = (p: string) => join(process.cwd(), 'public', p)
const HERO = [HERO_VIDEO_1080, HERO_VIDEO_720, HERO_VIDEO_540, HERO_VIDEO_PHONE, HERO_VIDEO_PHONE_HEVC, HERO_POSTER, HERO_POSTER_PHONE] as string[]
const records = (partnerMedia as unknown as { files: Rec[] }).files.filter((f) => f.hero)
const films = (plan as unknown as { films: { list: Record<string, Film> } }).films.list

describe('the home hero', () => {
  test('every file the hero plays is under the deploy guard, listed byte for byte, and granted with who and when', () => {
    expect(HERO.every((f) => f && f.startsWith('/media/partners/hero/'))).toBe(true)
    const onDisk = readdirSync(pub('media/partners/hero')).filter((n) => !n.startsWith('.')).map((n) => `/media/partners/hero/${n}`).sort()
    expect(records.map((r) => r.file).sort()).toEqual(onDisk)
    expect([...HERO].sort()).toEqual(onDisk)
    for (const r of records) {
      expect(existsSync(pub(r.file)), r.file).toBe(true)
      expect(statSync(pub(r.file)).size, r.file).toBe(r.bytes)
      expect(createHash('sha256').update(readFileSync(pub(r.file))).digest('hex'), r.file).toBe(r.sha256)
      // Pending until the owner recorded every partner file's permission on Dec 12 2026 (lib/partner-media.json grantedOn, grantedBy).
      expect(r.licence, r.file).toBe('granted')
      expect((r as { grantedOn?: string }).grantedOn, r.file).toBe('2026-12-12')
    }
  })

  test('five shots of the north coast we sell: two licensed Adobe Stock films and three stretches of Lasanc\'s own films', () => {
    for (const r of records) {
      expect(r.sources.map((s) => s.adobeStock ?? s.youtubeFilm ?? s.pixabayId), r.file).toEqual([
        2028605383, 'https://www.youtube.com/watch?v=-CVUyyUbGDk', 543220635, 'https://www.youtube.com/watch?v=8pCgbqaWvzM',
        'https://www.youtube.com/watch?v=ASr--u_e8S8',
      ])
      for (const s of r.sources) {
        expect(s.shot, r.file).toBeTruthy()
        expect(s.stretches.length, r.file).toBe(1)
        expect(s.stretches[0].from < s.stretches[0].to, r.file).toBe(true)
      }
      // No Pixabay shot since the evening of Dec 12 (the owner turned down its coast shot, 202393); of the owner's other
      // Pixabay downloads, 375458 is Waikiki, Hawaii, and 227214 the Mediterranean.
      expect(r.sources.map((s) => s.pixabayId).filter(Boolean)).toEqual([])
    }
  })

  test("Lasanc's three stretches are on record with the films, and never a second a tour's own clip plays", () => {
    for (const r of records) {
      for (const s of r.sources.filter((x) => x.youtubeFilm)) {
        const id = s.youtubeFilm!.split('v=')[1]
        const f = films[id]
        expect(f, id).toBeDefined()
        expect(f.heroCut, id).toBeDefined()
        expect([{ from: f.heroCut!.from, to: f.heroCut!.to }], id).toEqual(s.stretches)
        expect(f.heroCut!.files.sort(), id).toEqual([...HERO].sort())
        expect(f.heroCut!.to <= f.lengthS, id).toBe(true)
        if (f.cutFor) expect(f.heroCut!.to <= f.cutFor.from || f.cutFor.to <= f.heroCut!.from, `${id}: the hero and the tour share seconds`).toBe(true)
      }
    }
  })
})
