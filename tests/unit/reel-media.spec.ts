import { describe, expect, test } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { experiences, reelMedia, reelPhoto, reelPoster, videoPoster } from '@/lib/experiences'
import partnerMedia from '../../lib/partner-media.json'

/** lib/partner-media.json: every partner file and its size. */
const media = partnerMedia as { files: Array<{ file: string; tourPlanId?: number; width: number; height: number }> }
const src = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const widthAsked = (url: string) => Number(new URL(url, 'https://mapltoursdr.com').searchParams.get('w'))

/**
 * What a tour's reel shows (lib/experiences reelMedia), Dec 5 2026: its own clip (none yet),
 * else its film from the partner's YouTube channel played as a reel under its chosen photo
 * (lib/reel-film, tests/unit/reel-film.spec.ts), else its photo with nothing that plays. Before,
 * the reel showed a source-less <video> on a blurred slice of a banner, or YouTube's player with
 * its previous, pause and next buttons over a film's title card.
 *
 * Since Dec 11 2026 (owner: "I do not like the moving images on the reels, make them like the jamaica site") a
 * tour's reel plays, as MAPL Tours Jamaica's do, one continuous clip of real footage, starting at once on its own first
 * frame: Lasanc's own footage (lib/partner-media.json `shortOf`), from its Instagram reels in 101 and 104 and from
 * stretches of its YouTube films in 102, 105, 107, 109, 111, 112 and 113; Pixabay film of the route in 106 and 110
 * (lib/stock-media.json). The ATV (103) and the monkey park (108) show their photo, still, until real footage of them
 * exists.
 * From Dec 10 2026 each had a short of moving photos, and Damajagua (104) and the buggy (105) also played a film on our
 * tour partner's own YouTube channel; the owner took both off (docs/partners/lasanc-catalogue-plan.json `films`,
 * pinned in tests/unit/lasanc-sheet.spec.ts). How a film would play is still held here, with a made-up one.
 */
/** The tours whose reel plays a film: its id, and the stretch it loops over (seconds). None since Dec 11 2026. */
const FILMED: Record<number, { youtubeId: string; start: number; end: number }> = {}
/** A tour's own clip (lib/partner-media.json `shortOf`, or lib/stock-media.json), '' for none. */
const SHORT = (id: number) => experiences.find((e) => e.id === id)!.video
/** A made-up YouTube film for a tour: its id, and the second its footage starts (no end: it plays to its own). */
const FILM = { youtubeId: 'MadeUpFilm1', youtubeStart: 7, youtubeEnd: undefined }

describe("the reel: the tour's own clip, else its film, else its photo", () => {
  test('a tour with real footage plays it at once, the rest show their photo, and none plays a film', () => {
    expect(experiences).toHaveLength(13)
    expect(experiences.filter((e) => e.youtubeId).map((e) => e.id).sort((a, b) => a - b)).toEqual(Object.keys(FILMED).map(Number))
    expect(experiences.filter((e) => e.video).map((e) => e.id).sort((a, b) => a - b)).toEqual([101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113])
    expect(SHORT(101)).toBe('/media/partners/lasanc/shorts/merengue-dance.mp4')
    for (const e of experiences) {
      const position = e.imagePosition ?? '50% 50%'
      const film = FILMED[e.id]
      // Of the tour itself (its route, or Lasanc's own footage of it), never stock of the activity elsewhere: the reel
      // opens on the clip's own first frame.
      expect(e.genericClip, e.title).toBeFalsy()
      if (e.video) expect(e.video, e.title).toMatch(/^\/media\/(partners\/(lasanc|wander-world-journeys|blue-collar-traveler)\/shorts|video)\/[a-z0-9-]+\.mp4$/)
      if (film) expect(reelMedia(e), e.title).toEqual({ kind: 'film', ...film, photo: videoPoster(e.video), position, cover: e.video })
      else if (e.video) expect(reelMedia(e), e.title).toEqual({ kind: 'clip', poster: videoPoster(e.video) })
      else expect(reelMedia(e), e.title).toEqual({ kind: 'photo', src: reelPhoto(e), position: e.imagePosition ?? '50% 50%' })
      // A film with no end plays to its own end: no `end` at all, never a made-up one. (A clip comes
      // before a film, so the made-up film is tried without the tour's own clip.)
      const filmed = reelMedia({ ...e, ...FILM, video: '' })
      expect(filmed, e.title).toEqual({ kind: 'film', youtubeId: FILM.youtubeId, start: FILM.youtubeStart, photo: reelPhoto(e), position })
      expect(filmed, e.title).not.toHaveProperty('end')
    }
    // Held where its photo is held: the photo's own crop point, else the middle.
    const held = experiences.find((e) => e.imagePosition)!
    expect(reelMedia({ ...held, ...FILM, video: '' })).toMatchObject({ position: held.imagePosition })
    const centred = experiences.find((e) => !e.imagePosition)!
    expect(reelMedia({ ...centred, ...FILM, video: '' })).toMatchObject({ position: '50% 50%' })
    // With no short and no film, the photo, with nothing that plays.
    expect(reelMedia({ ...held, video: '', youtubeId: undefined })).toEqual({ kind: 'photo', src: reelPhoto(held), position: held.imagePosition })
  })

  test('a tour with a clip of its own plays it, on its first frame, or on its photo when the clip is stock footage', () => {
    // A made-up clip on a tour with no film: it plays on its own first frame, or on the tour's photo when the clip is
    // stock footage of the activity elsewhere (genericClip).
    const own = { ...experiences[0], youtubeId: undefined, video: '/media/video/made-up-clip.mp4' }
    expect(reelMedia(own)).toEqual({ kind: 'clip', poster: videoPoster(own.video) })
    expect(reelMedia({ ...own, genericClip: true })).toEqual({ kind: 'clip', poster: reelPhoto(own) })
    // With a film as well, the film plays and the clip is its cover, still and all (Dec 10 2026).
    const both = { ...own, ...FILM }
    expect(reelMedia(both)).toMatchObject({ kind: 'film', youtubeId: FILM.youtubeId, cover: own.video, photo: videoPoster(own.video) })
  })

  test('the photo comes through the optimiser at its full size, and the page preloads that same request', () => {
    // The optimiser answers only the widths in next.config.mjs and never enlarges, so asking for
    // at least the widest partner photo's width is every pixel each file has. The reel used to ask
    // for 750: Monkeyland's 1400x535 photo came back 287px tall and was stretched to fill a phone.
    const deviceSizes = /deviceSizes:\s*\[([^\]]+)\]/.exec(src('next.config.mjs'))![1].split(',').map(Number)
    const widest = Math.max(...media.files.filter((f) => f.tourPlanId).map((f) => f.width))
    for (const e of experiences) {
      const url = reelPhoto(e)
      expect(url.startsWith(`/_next/image?url=${encodeURIComponent(e.image)}&`), url).toBe(true)
      expect(deviceSizes, url).toContain(widthAsked(url))
      expect(widthAsked(url), url).toBeGreaterThanOrEqual(widest)
      // app/experience/[slug] preloads reelPoster: the same URL as the reel's photo, over a film too; a
      // tour with a clip of its own place preloads the clip's first frame instead (videoPoster).
      expect(reelPoster(e), e.title).toBe(e.video && !e.genericClip ? videoPoster(e.video) : url)
    }
  })

  test('the film plays only in the reel: the cards keep their photo (YouTube showed the partner\'s channel name there)', () => {
    for (const f of ['components/ExpCard.tsx', 'components/MobileShort.tsx']) {
      expect(src(f), f).not.toMatch(/youtube(-nocookie)?\.com|youtubeId|reel-film/)
    }
    const reel = src('components/ExperienceDetail.tsx')
    // Through lib/reel-film's address, never a YouTube URL typed in the component.
    expect(reel).not.toMatch(/youtube(-nocookie)?\.com\/embed/)
    expect(reel).toContain('filmEmbedSrc(')
  })

  test('the reel draws a play button only for something that plays, and a progress line only for a <video>', () => {
    const reel = src('components/ExperienceDetail.tsx')
    expect(reel).toContain("const playable = !!clip || media.kind === 'clip' || !!film")
    expect(reel).toContain("const hasVideoElement = !!clip || media.kind === 'clip'")
    expect(reel.match(/\{playable && \(/g)).toHaveLength(1)
    expect(reel.match(/\{hasVideoElement && \(/g)).toHaveLength(1)
  })
})
