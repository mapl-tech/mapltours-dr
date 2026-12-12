import { describe, expect, test } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { CLIP_COPIES_AUDIENCE, CLIP_COPIES_JOB } from '@/lib/clip-copies'

/**
 * This site's scripts, workflows and functions never call MAPL Tours Jamaica's site, and the clip job trusts only this
 * site's repository. Found Dec 12 2026, before the first push to mapl-tech/mapltours-dr: the fork's clip-copies
 * workflow still asked mapltours.com every 15 minutes, its route trusted mapl-tech/mapltours, and the Wise webhook
 * script subscribed Jamaica's URL by default. Comments may name Jamaica; code may not.
 */
const ROOTS = ['scripts', '.github', 'netlify']
const CODE = /\.(m?js|ts|mts|ya?ml|toml|sh)$/

function walk(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(p, out)
    else if (CODE.test(entry.name)) out.push(p)
  }
  return out
}

/** The code alone: block comments, and whole lines that are // or # comments, removed. */
function codeOf(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((line) => !/^\s*(\/\/|#)/.test(line))
    .join('\n')
}

describe('no call to MAPL Tours Jamaica from this site', () => {
  const files = ROOTS.flatMap((root) => walk(path.join(process.cwd(), root)))

  test('there are scripts and workflows to check', () => {
    expect(files.some((f) => f.includes(`${path.sep}.github${path.sep}`))).toBe(true)
    expect(files.length).toBeGreaterThan(5)
  })

  test('no script, workflow or function calls mapltours.com or names Jamaica\'s repository', () => {
    const hits = files.flatMap((f) => {
      const code = codeOf(fs.readFileSync(f, 'utf8'))
      return [/mapltours\.com/, /mapl-tech\/mapltours(?![-\w])/]
        .filter((re) => re.test(code))
        .map((re) => `${path.relative(process.cwd(), f)}: ${re}`)
    })
    expect(hits).toEqual([])
  })

  test('the clip job is this repository\'s, asking this site', () => {
    expect(CLIP_COPIES_JOB.repository).toBe('mapl-tech/mapltours-dr')
    expect(CLIP_COPIES_JOB.workflowRef.startsWith('mapl-tech/mapltours-dr/')).toBe(true)
    expect(CLIP_COPIES_AUDIENCE).toBe('https://mapltoursdr.com/api/clip-copies')
    const script = fs.readFileSync(path.join(process.cwd(), 'scripts/encode-tour-clips.mjs'), 'utf8')
    expect(script).toContain(`'${CLIP_COPIES_AUDIENCE}'`)
  })
})
