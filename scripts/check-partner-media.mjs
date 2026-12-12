/**
 * Refuses a deploy build while the site would publish something we may not
 * publish yet: a partner's photo or video still awaiting their permission, or
 * prices that are still samples rather than the partners' agreed rates.
 *
 * Why: on Dec 5 2026 the owner said to use Runners Adventures' media now, on
 * this machine, while their permission is asked for in the partnership email;
 * and neither partner has sent net rates, so the rate cards carry sample
 * prices worked out from drive times (rides) and the operator's public prices
 * (tours). Everything under public/ is served, used or not, so any pending file
 * present there blocks the deploy.
 *
 * Runs before `next build` (package.json prebuild). It refuses on Netlify
 * (NETLIFY=true, any deploy context) or when PARTNER_CHECK=strict; a local
 * build only warns, so the site can still be built and walked here.
 *
 * Clearing it: record the written permission in lib/partner-media.json
 * (licence "granted", with who and when), and set each rate card to "agreed"
 * in lib/partner-status.json once the partner's own rates are on it.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const strict = process.env.NETLIFY === 'true' || process.env.PARTNER_CHECK === 'strict'

const problems = []

// 1. Partner media: every file under public/media/partners must be listed, and granted.
const manifestPath = path.join(ROOT, 'lib/partner-media.json')
const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : { files: [] }
const listed = new Map(manifest.files.map((f) => [f.file, f]))
const partnerDir = path.join(ROOT, 'public/media/partners')
function* walk(dir) {
  if (!fs.existsSync(dir)) return
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) yield* walk(p)
    else if (!e.name.startsWith('.')) yield p
  }
}
let pending = 0
let unlisted = 0
for (const abs of walk(partnerDir)) {
  const rel = '/' + path.relative(path.join(ROOT, 'public'), abs).split(path.sep).join('/')
  const entry = listed.get(rel)
  if (!entry) unlisted++
  else if (entry.licence !== 'granted') pending++
}
if (pending) problems.push(`${pending} partner media file(s) in public/media/partners are awaiting the partner's written permission (lib/partner-media.json).`)
if (unlisted) problems.push(`${unlisted} file(s) in public/media/partners are not in lib/partner-media.json, so nobody has recorded where they came from.`)

// 2. Rates: each partner's card must carry the partner's agreed rates, not samples.
const statusPath = path.join(ROOT, 'lib/partner-status.json')
const status = fs.existsSync(statusPath) ? JSON.parse(fs.readFileSync(statusPath, 'utf8')) : {}
for (const [card, s] of Object.entries(status.rates ?? {})) {
  if (s.state !== 'agreed') problems.push(`The ${card} rate card still has ${s.state} prices (${s.note}).`)
}

if (problems.length) {
  const head = strict ? 'Deploy refused: this build would publish what we may not publish yet.' : 'Partner check (local build, so only a warning):'
  console[strict ? 'error' : 'warn'](`\n${head}\n${problems.map((p) => `  - ${p}`).join('\n')}\n`)
  if (strict) process.exit(1)
} else {
  console.log('Partner check: media licensed and rates agreed.')
}
