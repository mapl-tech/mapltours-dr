import { describe, expect, test } from 'vitest'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { experiences, mobileVideo, mobileHevcVideo, videoPoster, cardVideo } from '@/lib/experiences'
import { HERO_VIDEO_PHONE, HERO_VIDEO_PHONE_HEVC, HERO_POSTER_PHONE, HERO_POSTER, HERO_VIDEO_540, HERO_VIDEO_720, HERO_VIDEO_1080 } from '@/lib/images'
import stock from '../../lib/stock-media.json'
import partnerMedia from '../../lib/partner-media.json'

/**
 * Stock footage on the site (lib/stock-media.json), Dec 10 2026. The owner asked for Pixabay footage
 * "related to what we offer, there can be no mistakes": the city tours 106 and 110 play stretches of places on their
 * route. (Until Dec 12 2026 the home hero was a montage of three Pixabay films of Puerto Plata; it is now a montage with
 * Lasanc's footage, held by the deploy guard: tests/unit/hero-film.spec.ts.)
 * Each file is held to its record: on disk byte for byte, cut from a listed source, inside that source's length.
 */
type Source = (typeof stock.sources)[number]
type File = (typeof stock.files)[number] & { tourPlanId?: number }
const files = stock.files as File[]
const pub = (p: string) => join(process.cwd(), 'public', p)
const sha = (p: string) => createHash('sha256').update(readFileSync(pub(p))).digest('hex')
const walk = (dir: string): string[] => readdirSync(dir).flatMap((n) => {
  const p = join(dir, n)
  return statSync(p).isDirectory() ? walk(p) : n.startsWith('.') ? [] : ['/' + p.split('/public/')[1]]
})

describe('stock footage is ours to use and shows what we sell', () => {
  test('every source is a Pixabay film shot in Puerto Plata, under the Pixabay Content License, made by a person', () => {
    expect(stock.licence.name).toBe('Pixabay Content License')
    expect(stock.sources.length).toBeGreaterThan(0)
    for (const s of stock.sources as Source[]) {
      expect(s.page, String(s.pixabayId)).toBe(`https://pixabay.com/videos/id-${s.pixabayId}/`)
      expect(s.aiGenerated, String(s.pixabayId)).toBe(false)
      // Named for the place it shows, and that place is on the north coast we serve (its tags say so too).
      expect(s.shows, String(s.pixabayId)).toMatch(/Puerto Plata/)
      expect(s.pixabayTags.toLowerCase(), String(s.pixabayId)).toMatch(/puerto[ -]plata/)
      // At least 1440p: every cut is downscaled, never enlarged.
      expect(s.height, String(s.pixabayId)).toBeGreaterThanOrEqual(1440)
      expect(s.sha256, String(s.pixabayId)).toMatch(/^[0-9a-f]{64}$/)
    }
  })

  test('every file under public/media/video is listed, byte for byte, and every listed file is there', () => {
    // public/media/video holds the tours' stock clips (Dec 11 2026, as MAPL Tours Jamaica's reels play them). The old
    // stock hero's folder, public/media/hero, is gone (Dec 12 2026).
    expect(existsSync(pub('media/hero'))).toBe(false)
    const onDisk = walk(pub('media/video')).sort()
    expect(files.map((f) => f.file).sort()).toEqual(onDisk)
    for (const f of files) {
      expect(existsSync(pub(f.file)), f.file).toBe(true)
      expect(statSync(pub(f.file)).size, f.file).toBe(f.bytes)
      expect(sha(f.file), f.file).toBe(f.sha256)
    }
  })

  test('every file is cut from a listed source, inside its length', () => {
    const byId = new Map((stock.sources as Source[]).map((s) => [s.pixabayId, s]))
    for (const f of files) {
      expect(f.shots.length, f.file).toBeGreaterThan(0)
      for (const shot of f.shots) {
        const s = byId.get(shot.pixabayId)
        expect(s, `${f.file}: source ${shot.pixabayId}`).toBeDefined()
        expect(shot.from, f.file).toBeGreaterThanOrEqual(0)
        expect(shot.to, f.file).toBeGreaterThanOrEqual(shot.from)
        expect(shot.to, f.file).toBeLessThanOrEqual(s!.seconds)
      }
    }
  })

  test('no stock file is the hero any more, and each stock clip a tour plays is listed for that tour', () => {
    const listed = new Set(files.map((f) => f.file))
    for (const f of [HERO_VIDEO_PHONE, HERO_VIDEO_PHONE_HEVC, HERO_POSTER_PHONE, HERO_POSTER, HERO_VIDEO_540, HERO_VIDEO_720, HERO_VIDEO_1080]) {
      expect(listed.has(f!), String(f)).toBe(false)
    }
    expect(files.every((f) => f.tourPlanId), 'a stock file that no tour plays').toBe(true)
    // A tour's clip is partner media (public/media/partners/<owner>/shorts, held by the deploy guard: Lasanc's own, or 108's
    // with Wander World Journeys' footage), a stock clip of its route listed here for it (public/media/video), or none.
    for (const e of experiences) {
      if (!e.video) continue
      if (/^\/media\/partners\/[a-z0-9-]+\/shorts\//.test(e.video)) continue
      expect(e.video, e.title).toMatch(/^\/media\/video\/[a-z0-9-]+\.mp4$/)
      for (const f of [mobileVideo(e.video), mobileHevcVideo(e.video), videoPoster(e.video), cardVideo(e.video)]) {
        expect(files.find((x) => x.file === f)?.tourPlanId, `${e.title}: ${f}`).toBe(e.id)
      }
    }
    // And every stock file of a tour is one its tour plays.
    for (const f of files.filter((x) => x.tourPlanId)) {
      const e = experiences.find((x) => x.id === f.tourPlanId)!
      expect([mobileVideo(e.video), mobileHevcVideo(e.video), videoPoster(e.video), cardVideo(e.video)], f.file).toContain(f.file)
    }
  })

  test("each tour's stock clip shows a place its route names, and no second plays twice", () => {
    // Dec 11 2026: the city tours 106 and 110 each play one take of a Pixabay film of their route, the Malecón
    // (147197) or the seafront park at San Felipe (146792), as MAPL Tours Jamaica's reels play stock clips. No stretch
    // overlaps another's, so the home page never shows the same footage twice.
    const PLACE: Record<number, RegExp> = { 147197: /Malecón/, 146792: /San Felipe/ }
    const ids = (stock.sources as Source[]).map((s) => s.pixabayId)
    const owner = (f: File) => (f.tourPlanId ? `tour ${f.tourPlanId}` : 'the hero')
    const spans: Array<{ id: number; from: number; to: number; who: string; file: string }> = []
    for (const f of files) {
      for (const sh of f.shots) {
        expect(ids, f.file).toContain(sh.pixabayId)
        if (f.tourPlanId) {
          const e = experiences.find((x) => x.id === f.tourPlanId)!
          expect([e.about, ...(e.highlights ?? [])].join(' '), `${e.title}: ${sh.pixabayId}`).toMatch(PLACE[sh.pixabayId])
        }
        spans.push({ id: sh.pixabayId, from: sh.from, to: sh.to, who: owner(f), file: f.file })
      }
    }
    expect(Array.from(new Set(spans.map((s) => s.who))).sort()).toEqual(['tour 106', 'tour 110'])
    for (const a of spans) {
      for (const b of spans) {
        if (a === b || a.id !== b.id || a.who === b.who) continue
        expect(a.to <= b.from || b.to <= a.from, `${a.file} and ${b.file} share seconds of ${a.id}`).toBe(true)
      }
    }
  })
})
