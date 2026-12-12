import { describe, expect, test } from 'vitest'
import { closeSync, existsSync, openSync, readSync } from 'node:fs'
import { join } from 'node:path'
import { experiences, mobileVideo, mobileHevcVideo, videoPoster, cardVideo } from '@/lib/experiences'
import { HERO_VIDEO_PHONE, HERO_VIDEO_PHONE_HEVC, HERO_POSTER_PHONE, HERO_POSTER, HERO_VIDEO_540, HERO_VIDEO_720, HERO_VIDEO_1080 } from '@/lib/images'

const pub = (p: string) => join(process.cwd(), 'public', p)

/**
 * Display width and height from an MP4's first track header, rounded: three
 * clips carry a pixel aspect a hair off square and read 719.86 wide. The phone
 * clips keep their moov box first, so it sits in the first 256 KB.
 */
function mp4Size(file: string): [number, number] {
  const buf = Buffer.alloc(256 * 1024)
  const fd = openSync(file, 'r')
  const n = readSync(fd, buf, 0, buf.length, 0)
  closeSync(fd)
  const i = buf.subarray(0, n).indexOf('tkhd')
  if (i < 0) return [0, 0]
  const at = i + 4 + (buf[i + 4] === 1 ? 88 : 76)
  return [Math.round(buf.readUInt32BE(at) / 65536), Math.round(buf.readUInt32BE(at + 4) / 65536)]
}

const tourClips = () => Array.from(new Set(experiences.map((e) => e.video).filter((v): v is string => !!v)))

describe('phone video derivatives', () => {
  test('every tour with real footage has one clip of its own, and the home hero is a film', () => {
    // MAPL Tours Jamaica's clips show Jamaica and did not come across with the fork. Since Dec 11 2026
    // (owner: "I do not like the moving images on the reels, make them like the jamaica site") a tour's
    // reel plays, as Jamaica's do, one continuous clip of real footage: Lasanc's own in 101 and 104 (its
    // Instagram reels) and in 102, 105, 107, 109, 111, 112 and 113 (stretches of its YouTube films), all
    // lib/partner-media.json `shortOf`; Pixabay film of the route in 106 and 110 (lib/stock-media.json).
    // The monkey park (108) plays a squirrel monkey take from Adobe Stock and Wander World Journeys' own
    // footage (partners/wander-world-journeys/shorts). The ATV (103) plays a rider's own Short from the seat of an ATV in Puerto
    // Plata (partners/blue-collar-traveler/shorts, since Dec 12 2026). The hero is a montage of Puerto Plata, Damajagua and
    // the coast (lib/partner-media.json `hero`, since Dec 12 2026).
    expect(tourClips()).toHaveLength(13)
    expect(new Set(tourClips()).size).toBe(tourClips().length)
    expect(tourClips().every((v) => /^\/media\/(partners\/(lasanc|wander-world-journeys|blue-collar-traveler)\/shorts|video)\//.test(v))).toBe(true)
    expect([HERO_VIDEO_PHONE, HERO_VIDEO_PHONE_HEVC, HERO_VIDEO_540, HERO_VIDEO_720, HERO_VIDEO_1080, HERO_POSTER_PHONE].every((f) => typeof f === 'string')).toBe(true)
  })

  test('the derivatives of a clip are found where the encoders write them', () => {
    // A made-up clip, since none exists here yet: the phone copy, its HEVC twin and the
    // first-frame poster under m/, the desktop card crop under c/.
    const v = '/media/video/monkeyland-punta-cana.mp4'
    expect(mobileVideo(v)).toBe('/media/video/m/monkeyland-punta-cana.mp4')
    expect(mobileHevcVideo(v)).toBe('/media/video/m/monkeyland-punta-cana.hevc.mp4')
    expect(videoPoster(v)).toBe('/media/video/m/monkeyland-punta-cana.webp')
    expect(cardVideo(v)).toBe('/media/video/c/monkeyland-punta-cana.mp4')
    // Only a clip directly in /media/video is derived: a copy is never derived again.
    expect(mobileVideo(mobileVideo(v))).toBe(mobileVideo(v))
    expect(cardVideo(cardVideo(v))).toBe(cardVideo(v))
    expect(mobileHevcVideo('/media/video/m/monkeyland-punta-cana.mp4')).toBe('/media/video/m/monkeyland-punta-cana.mp4')
    // A partner's shorts folder keeps the same layout (Dec 10 2026), so the deploy guard, which reads
    // public/media/partners, holds them until the partner agrees.
    const p = '/media/partners/lasanc/shorts/buggy-ride.mp4'
    expect(mobileVideo(p)).toBe('/media/partners/lasanc/shorts/m/buggy-ride.mp4')
    expect(mobileHevcVideo(p)).toBe('/media/partners/lasanc/shorts/m/buggy-ride.hevc.mp4')
    expect(videoPoster(p)).toBe('/media/partners/lasanc/shorts/m/buggy-ride.webp')
    expect(cardVideo(p)).toBe('/media/partners/lasanc/shorts/c/buggy-ride.mp4')
    expect(mobileVideo(mobileVideo(p))).toBe(mobileVideo(p))
    expect(mobileVideo('/media/partners/lasanc/buggy-per-couples/01.webp')).toBe('/media/partners/lasanc/buggy-per-couples/01.webp')
  })

  test('every clip has a 720x1280 phone version, its HEVC twin and a first-frame poster', () => {
    const clips = tourClips()
    for (const v of clips) {
      expect(mobileVideo(v), v).not.toBe(v)
      expect(existsSync(pub(mobileVideo(v))), mobileVideo(v)).toBe(true)
      // The home rail (MobileShort) plays the HEVC twin alone wherever the
      // browser can, with no H.264 fallback, so a missing twin is a still card.
      expect(existsSync(pub(mobileHevcVideo(v))), mobileHevcVideo(v)).toBe(true)
      expect(existsSync(pub(videoPoster(v))), videoPoster(v)).toBe(true)
      expect(mp4Size(pub(mobileVideo(v))), mobileVideo(v)).toEqual([720, 1280])
      expect(mp4Size(pub(mobileHevcVideo(v))), mobileHevcVideo(v)).toEqual([720, 1280])
    }
  })

  test('every clip has a desktop card version', () => {
    const clips = tourClips()
    for (const v of clips) {
      expect(cardVideo(v), v).not.toBe(v)
      expect(existsSync(pub(cardVideo(v))), cardVideo(v)).toBe(true)
    }
  })

  test('every home hero file the component can pick exists', () => {
    // A null film or phone still is one FeedView never picks (it plays a loop only when they are
    // set); the still it always shows must be on disk.
    const set = [HERO_VIDEO_PHONE, HERO_VIDEO_PHONE_HEVC, HERO_POSTER_PHONE, HERO_POSTER, HERO_VIDEO_540, HERO_VIDEO_720, HERO_VIDEO_1080].filter((f): f is string => f !== null)
    expect(set).toContain(HERO_POSTER)
    for (const f of set) {
      expect(existsSync(pub(f)), f).toBe(true)
    }
  })

  test('each hero film is the size FeedView picks it for, with its index first so iOS starts it inline', () => {
    // FeedView.HeroVideo: phones (up to 767px) the upright 2:3 cut, the shape of their hero box;
    // otherwise by width times pixel ratio, 540 up to 900, 720 up to 1600, then 1080.
    const sizes: Array<[string | null, [number, number]]> = [
      [HERO_VIDEO_PHONE, [720, 1080]], [HERO_VIDEO_PHONE_HEVC, [720, 1080]],
      [HERO_VIDEO_540, [960, 540]], [HERO_VIDEO_720, [1280, 720]], [HERO_VIDEO_1080, [1920, 1080]],
    ]
    for (const [f, size] of sizes) {
      expect(mp4Size(pub(f!)), f!).toEqual(size)
      // moov before mdat: the player can start before the whole file has arrived.
      const head = Buffer.alloc(64 * 1024)
      const fd = openSync(pub(f!), 'r')
      readSync(fd, head, 0, head.length, 0)
      closeSync(fd)
      const moov = head.indexOf('moov'), mdat = head.indexOf('mdat')
      expect(moov, f!).toBeGreaterThan(0)
      expect(mdat < 0 || moov < mdat, f!).toBe(true)
    }
  })

  test('helpers leave unknown paths alone', () => {
    expect(mobileVideo('/elsewhere/clip.mp4')).toBe('/elsewhere/clip.mp4')
    expect(cardVideo('/elsewhere/clip.mp4')).toBe('/elsewhere/clip.mp4')
  })
})
