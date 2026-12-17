import { describe, test, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  BRAND, COUNTRY_CODE, SITE_HOST, SITE_ORIGIN, CONTACT_EMAIL,
  TIME_ZONE, LOCAL_UTC_OFFSET_HOURS, LOCAL_OFFSET_MS, UTC_OFFSET_SUFFIX, ANALYTICS,
} from '../../lib/region'

/**
 * lib/region.ts is the one place the site's country, brand and clock are written.
 * The clock constants are held to the time-zone database itself, every month for
 * years, so a wrong offset (or the Dominican Republic ever adopting daylight
 * saving) fails here before a pickup, a day-of email or a payout is an hour out.
 * And the shipped code may not type an offset or a zone of its own again: on
 * Dec 5 2026 the fork from Jamaica found it typed in 37 places, one of them as
 * minutes (-300) that a first search for "5 * 3_600_000" missed.
 */

/** The zone's offset from UTC in minutes at an instant, read from Intl (negative west of Greenwich). */
function zoneOffsetMin(zone: string, at: Date): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(at)
  const n = (t: string) => Number(parts.find((p) => p.type === t)!.value)
  const wall = Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'))
  return Math.round((wall - Math.floor(at.getTime() / 60_000) * 60_000) / 60_000)
}

describe('the clock', () => {
  test('the offset agrees with the time-zone database on the 1st and 15th of every month, 2026 to 2032', () => {
    for (let y = 2026; y <= 2032; y++) {
      for (let m = 0; m < 12; m++) {
        for (const d of [1, 15]) {
          const at = new Date(Date.UTC(y, m, d, 12))
          expect(zoneOffsetMin(TIME_ZONE, at), at.toISOString()).toBe(LOCAL_UTC_OFFSET_HOURS * 60)
        }
      }
    }
  })

  test('the three spellings of the offset say the same thing', () => {
    expect(LOCAL_OFFSET_MS).toBe(-LOCAL_UTC_OFFSET_HOURS * 3_600_000)
    const sign = LOCAL_UTC_OFFSET_HOURS < 0 ? '-' : '+'
    expect(UTC_OFFSET_SUFFIX).toBe(`${sign}${String(Math.abs(LOCAL_UTC_OFFSET_HOURS)).padStart(2, '0')}:00`)
    // A local wall-clock time written with the suffix is the same instant as the wall clock plus the offset.
    expect(Date.parse(`2027-02-13T10:35:00${UTC_OFFSET_SUFFIX}`)).toBe(Date.parse('2027-02-13T10:35:00Z') + LOCAL_OFFSET_MS)
  })

  test('the site is the Dominican Republic one', () => {
    expect(TIME_ZONE).toBe('America/Santo_Domingo')
    expect(COUNTRY_CODE).toBe('DO')
    expect(BRAND).toBe('MAPL Tours Dominican Republic')
    expect(SITE_ORIGIN).toBe(`https://${SITE_HOST}`)
    expect(CONTACT_EMAIL).toBe(`contact@${SITE_HOST}`)
  })
})

const ROOT = fileURLToPath(new URL('../..', import.meta.url))
const SHIPPED = ['app', 'components', 'emails', 'lib', 'netlify', 'middleware.ts']

function walk(p: string): string[] {
  if (!fs.existsSync(p)) return []
  if (fs.statSync(p).isFile()) return [p]
  return fs.readdirSync(p, { withFileTypes: true })
    .filter((e) => e.name !== 'node_modules' && !e.name.startsWith('.'))
    .flatMap((e) => walk(path.join(p, e.name)))
}

describe('nothing types the clock again', () => {
  // Each pattern is a way the Jamaica code wrote UTC-5, or a way to write any fixed offset by hand.
  const TYPED = [
    // The business's own zone, typed (other zones are fine: the owner's Toronto, the consent region's list).
    { what: 'the zone typed', re: /['"]America\/(Jamaica|Santo_Domingo)['"]/ },
    { what: 'an offset suffix', re: /['"`][^'"`\n]*T\d\d:\d\d(:\d\d)?[+-]0[45]:00/ },
    { what: 'an offset in hours', re: /\b[45] \* (3_?600_?000|3600e3|36e5|HOUR|HOUR_MS|MS_PER_HOUR|H)\b(?!\s*\*)/ },
    { what: 'an offset in minutes', re: /OFFSET_MIN|\b(240|300) \* 60_?000\b|=\s*-(240|300)\b/ },
    // Local midnight as an hour of a UTC date: Date.UTC(y, m, d, 5) was Jamaica's.
    { what: 'local midnight as a UTC hour', re: /Date\.UTC\([^)]*,\s*[45]\s*\)/ },
  ]

  test('no shipped file writes an offset or a zone of its own; lib/region.ts is the only one', () => {
    const wrong: string[] = []
    for (const top of SHIPPED) {
      for (const file of walk(path.join(ROOT, top))) {
        if (!/\.(ts|tsx|mts|mjs|js)$/.test(file)) continue
        const rel = path.relative(ROOT, file)
        if (rel === 'lib/region.ts') continue
        fs.readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
          const code = line.replace(/\/\/.*$/, '').replace(/^\s*\*.*$/, '').replace(/\/\*.*?\*\//g, '')
          for (const t of TYPED) if (t.re.test(code)) wrong.push(`${rel}:${i + 1} ${t.what}: ${line.trim().slice(0, 100)}`)
        })
      }
    }
    expect(wrong).toEqual([])
  })

  // A date printed with no zone comes out in whichever one the machine is in: until Dec 17 2026 both receipt pages told a
  // guest who paid at 1:00 PM "5:00 PM" (the server's UTC), and four emails leaned on the server being in UTC.
  // These few run in the guest's own browser and mean the guest's own day.
  const GUESTS_OWN_DAY = [
    'components/ProfileView.tsx', // "member since July 2026"
    'components/TripTimeBar.tsx', // a local noon of the trip day, read back locally
    'lib/mentions.ts', 'lib/supabase/hooks.ts', 'lib/tour-videos.ts', // when a comment or a clip was posted
  ]
  test('every date shipped code prints names its time zone, or is one of the guest\'s own days in their browser', () => {
    const bare: string[] = []
    for (const top of SHIPPED) {
      for (const file of walk(path.join(ROOT, top))) {
        if (!/\.(ts|tsx|mts|mjs|js)$/.test(file)) continue
        const src = fs.readFileSync(file, 'utf8')
        for (const m of Array.from(src.matchAll(/\.toLocale(Date|Time)?String\(|Intl\.DateTimeFormat\(/g))) {
          let end = m.index! + m[0].length
          for (let depth = 1; depth > 0 && end < src.length; end++) depth += src[end] === '(' ? 1 : src[end] === ')' ? -1 : 0
          const call = src.slice(m.index!, end)
          if (/timeZone|WALL_CLOCK/.test(call)) continue
          if (src.startsWith('.resolvedOptions', end)) continue // asks which zone the browser is in; prints nothing
          // A plain toLocaleString with no date option is a number ("1,200").
          if (m[1] === undefined && m[0].startsWith('.toLocale') && !/\b(weekday|month|day|hour|year|dateStyle|timeStyle)\b/.test(call)) continue
          bare.push(path.relative(ROOT, file))
        }
      }
    }
    expect(Array.from(new Set(bare)).sort()).toEqual([...GUESTS_OWN_DAY].sort())
  })
})

describe("never MAPL Tours Jamaica's accounts", () => {
  // Its GA4 property, Google Ads account, Meta dataset and Hotjar site. Counting Dominican visitors
  // and bookings there would mix the two businesses' numbers and fill Jamaica's ad audiences.
  // Jamaica's GA4 stream, Ads account, two Meta pixels (the site's and the bio's), Hotjar site and Meta ad account.
  const JAMAICA_IDS = ['G-2JVWPL4GBE', 'AW-18126709990', '1607953960710055', '1060325803564034', '6688839', '256162459122082']

  test('no shipped file names one, and this site configures none of them', () => {
    const found: string[] = []
    for (const top of SHIPPED) {
      for (const file of walk(path.join(ROOT, top))) {
        if (!/\.(ts|tsx|mts|mjs|js|json)$/.test(file)) continue
        const src = fs.readFileSync(file, 'utf8')
        for (const id of JAMAICA_IDS) if (src.includes(id)) found.push(`${path.relative(ROOT, file)}: ${id}`)
      }
    }
    expect(found).toEqual([])
    for (const v of Object.values(ANALYTICS)) if (v != null) expect(JAMAICA_IDS).not.toContain(String(v))
  })
})
