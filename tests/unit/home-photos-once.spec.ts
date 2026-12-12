import { describe, test, expect } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { CATALOG } from '../../lib/catalogue'
import { CULTURE_IMAGE } from '../../lib/images'
import { POPULAR_CITIES } from '../../lib/popular-cities'

/**
 * Owner, Dec 10 2026: "Try not to use the same images twice for tours". The home page shows each tour's card photo
 * (`image`), its story circle (`storyImage`, a photo of its own since Dec 10 2026), the culture band and the place
 * tiles, and its desktop grid ("More experiences") leaves out the tours it has already led with. No picture may
 * stand for two things there. Files are compared by their bytes too, so the same photo saved under two names counts
 * as one. Look-alike pictures (one photo cropped or graded twice) are the fingerprint check in the media workflow
 * (CLAUDE.md, "Photos"); this test holds the files.
 */
const sha = (src: string) => createHash('sha256').update(readFileSync(`public${src}`)).digest('hex')
const tours = CATALOG.map((t) => ({ id: t.id, image: t.image as string, story: t.storyImage as string | undefined }))

describe('each photo on the home page stands for one thing', () => {
  test('every tour has a card photo of its own, on disk', () => {
    for (const t of tours) expect(existsSync(`public${t.image}`), `${t.id} ${t.image}`).toBe(true)
    const files = tours.map((t) => sha(t.image))
    expect(new Set(files).size, 'two tours open on the same file').toBe(tours.length)
  })

  test('every story circle has a photo of its own tour, not its card photo, shared with no other tour', () => {
    const cards = new Set(tours.map((t) => sha(t.image)))
    const stories = new Set<string>()
    for (const t of tours) {
      expect(t.story, `tour ${t.id} has no story photo, so its circle would repeat its card`).toBeTruthy()
      const story = t.story as string
      expect(existsSync(`public${story}`), `${t.id} ${story}`).toBe(true)
      // From the tour's own folder: the circle shows this tour, not a neighbour's day. A tour whose card is a licensed
      // stock photo (public/media/partners/adobe-stock, since Dec 12 2026) keeps a story of its own from Lasanc.
      if (t.image.startsWith('/media/partners/adobe-stock/')) expect(story.startsWith('/media/partners/lasanc/'), `${t.id}`).toBe(true)
      else expect(story.split('/').slice(0, -1).join('/'), `${t.id}`).toBe(t.image.split('/').slice(0, -1).join('/'))
      const h = sha(story)
      expect(cards.has(h), `tour ${t.id}'s story photo is a card photo`).toBe(false)
      expect(stories.has(h), `tour ${t.id}'s story photo is another tour's`).toBe(false)
      stories.add(h)
    }
  })

  test('the culture band and the place tiles use no tour\'s card or story photo', () => {
    const used = new Set(tours.flatMap((t) => [sha(t.image), ...(t.story ? [sha(t.story)] : [])]))
    expect(used.has(sha(CULTURE_IMAGE)), CULTURE_IMAGE).toBe(false)
    for (const c of POPULAR_CITIES) {
      expect(used.has(sha(c.image)), `${c.name} ${c.image}`).toBe(false)
      expect(sha(c.image), `${c.name} repeats the culture band`).not.toBe(sha(CULTURE_IMAGE))
    }
    expect(new Set(POPULAR_CITIES.map((c) => sha(c.image))).size, 'two place tiles share a photo').toBe(POPULAR_CITIES.length)
  })

  test('the desktop grid leaves out the tours the page has already led with', () => {
    const src = readFileSync('components/FeedView.tsx', 'utf8')
    expect(src).toMatch(/const rest = singleExperiences\.filter\(\(e\) => !viralExperiences\.some\(\(v\) => v\.id === e\.id\)\)/)
    expect(src).toMatch(/const visible = rest\.slice\(0, visibleCount\)/)
  })
})
