import { describe, test, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * MAPL Tours Dominican Republic is a fork of MAPL Tours Jamaica (Dec 5 2026), and Jamaica's copy kept turning up in
 * places nobody reads twice: every email's footer listed Montego Bay and Negril, the ride checkout said "Arriving at
 * MBJ", the arrival emails gave directions to Collin's spot at Sangster, the trip tips linked Jamaica's arrival form.
 * This scans the source that ships (app, components, emails, lib, netlify), ignoring comments, for Jamaica's places,
 * people, airport, currency and domain, and (since Dec 12 2026, when the driver forms still showed them) its phone
 * numbers (+1 876), its taxi plates (PJ 1234) and the sample driver of its forms.
 *
 * Two kinds of mention may stay, pinned by count so a new one fails and a cleared one must be taken off the list:
 *  - the sister brand by name ("Sister of MAPL Tours Jamaica", and its address in llms.txt);
 *  - the legal pages, which only the owner rewrites (the Terms, the Privacy Policy and the checkout's terms and
 *    waiver still say MAPL Tours Limited is registered in Jamaica, under Jamaican law: GO-LIVE.md step 2).
 */

const ROOT = fileURLToPath(new URL('../..', import.meta.url))
const DIRS = ['app', 'components', 'emails', 'lib', 'netlify', 'supabase/templates']

/** Data, not copy: Wise's address rules for every country it serves, Jamaica among them. */
const NOT_COPY = new Set(['lib/referrals/wise-address.json'])

const TERMS = /\bJamaica\b|\bJamaican|\bJamaïque|\bJamaika|ジャマイカ|牙买加|자메이카|\bMBJ\b|Sangster|Montego|\bMoBay\b|Negril|Ocho Rios|\bOchi\b|\bKingston\b|Port Antonio|Falmouth|Runaway Bay|\bLucea\b|\bTrelawny\b|\bCollin\b|Dunn'?s River|Rick'?s Caf|mapltours\.com|\bJMD\b|J\$|enterjamaica|Bob Marley|Blue Mountains?|\bpatois\b|\+1[ -]?\(?876|\b1876\d{7}\b|\bPJ \d{4}\b|Devon Brown/gi

const SISTER = 'the sister brand by name, as the owner set it out on Dec 5 2026'
const LEGAL = 'legal text, rewritten only on the owner\'s word (GO-LIVE.md step 2)'
const EXCEPTIONS: Record<string, { count: number; why: string }> = {
  'app/about/page.tsx': { count: 1, why: SISTER },
  'app/careers/page.tsx': { count: 1, why: SISTER },
  'app/press/page.tsx': { count: 2, why: SISTER },
  'components/PartnerView.tsx': { count: 1, why: SISTER },
  'app/llms.txt/route.ts': { count: 2, why: `${SISTER}, with its address` },
  // Recognises the sister brand's own social handles (@mapltoursjamaica) as MAPL's own clips, never a guest's.
  'lib/creator.ts': { count: 2, why: 'the sister brand\'s handles, so its clips are never credited to a guest' },
  'app/terms/page.tsx': { count: 7, why: LEGAL },
  'app/privacy/page.tsx': { count: 1, why: LEGAL },
  'components/checkout/LegalModal.tsx': { count: 11, why: LEGAL },
}

function walk(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) walk(p, out)
    // .html too (Dec 12 2026): the contact signature, emails/signature-contact.html, was still Jamaica's and no scan read it.
    else if (/\.(ts|tsx|mjs|mts|json|html)$/.test(e.name)) out.push(p)
  }
  return out
}

/** Source with block comments (JS and JSX) and whole-line // comments removed, as tests/unit/brand-name.spec.ts reads it. */
function copyOf(file: string): string {
  return fs.readFileSync(file, 'utf8')
    .replace(/(^|[\s{])\/\*[\s\S]*?\*\//g, '$1')
    .split('\n')
    .filter((l) => !l.trim().startsWith('//'))
    .join('\n')
}

const found: Record<string, string[]> = {}
for (const dir of DIRS) {
  for (const file of walk(path.join(ROOT, dir))) {
    const rel = path.relative(ROOT, file)
    if (NOT_COPY.has(rel)) continue
    const hits = Array.from(copyOf(file).matchAll(TERMS), (m) => m[0])
    if (hits.length) found[rel] = hits
  }
}

describe('no Jamaica copy ships on the Dominican site', () => {
  test('no Jamaican place, person, airport, currency or domain outside the documented exceptions', () => {
    const wrong = Object.entries(found)
      .filter(([f, hits]) => EXCEPTIONS[f]?.count !== hits.length)
      .map(([f, hits]) => `${f}: ${hits.length} (allowed: ${EXCEPTIONS[f]?.count ?? 0}): ${Array.from(new Set(hits)).join(', ')}`)
    expect(wrong).toEqual([])
  })

  test('every documented exception still exists, and the sister-brand ones name only the sister brand', () => {
    expect(Object.keys(EXCEPTIONS).filter((f) => !found[f]).map((f) => `${f}: nothing left, remove it from EXCEPTIONS`)).toEqual([])
    for (const [f, e] of Object.entries(EXCEPTIONS)) {
      if (e.why.startsWith(SISTER)) expect(copyOf(path.join(ROOT, f)).match(TERMS)?.every((h) => /^(Jamaica|mapltours\.com)$/i.test(h)), f).toBe(true)
    }
  })

  test('the scan sees what it should', () => {
    // If this reads zero the scan has stopped looking: the legal pages are known to hold Jamaica's text today.
    expect(found['components/checkout/LegalModal.tsx']?.length).toBeGreaterThan(0)
    expect('Arriving at MBJ'.match(TERMS)).toEqual(['MBJ'])
    expect('a ride to Negril or Ocho Rios'.match(TERMS)).toEqual(['Negril', 'Ocho Rios'])
  })
})
