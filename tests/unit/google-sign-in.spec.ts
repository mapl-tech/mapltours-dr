import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { GOOGLE_OFF_MESSAGE, googleSignInIsOn, startGoogleSignIn } from '@/lib/google-sign-in'

/**
 * Every "Continue with Google" asks Supabase's public settings first (lib/google-sign-in). On Dec 12 2026 the
 * owner pressed it while Google was off in the project and the browser left the site for a bare JSON page:
 * {"code":400,"error_code":"validation_failed","msg":"Unsupported provider: provider is not enabled"}.
 */

const settings = (google: boolean | undefined, ok = true) =>
  vi.fn(async () => ({ ok, json: async () => ({ external: google === undefined ? {} : { google, email: true } }) }) as unknown as Response)

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://project.supabase.example/')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'public-anon-key')
  vi.stubGlobal('window', { location: { origin: 'https://site.example' } })
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('googleSignInIsOn', () => {
  test('asks the project settings with the public key, and believes a plain "off"', async () => {
    const f = settings(false)
    expect(await googleSignInIsOn(f)).toBe(false)
    expect(f).toHaveBeenCalledWith('https://project.supabase.example/auth/v1/settings', expect.objectContaining({ headers: { apikey: 'public-anon-key' } }))
  })

  test('on when the settings say on', async () => {
    expect(await googleSignInIsOn(settings(true))).toBe(true)
  })

  test('goes ahead when it cannot tell: no answer, an error page, no providers listed, no settings to ask', async () => {
    expect(await googleSignInIsOn(vi.fn(async () => { throw new Error('offline') }) as unknown as typeof fetch)).toBe(true)
    expect(await googleSignInIsOn(settings(false, false))).toBe(true)
    expect(await googleSignInIsOn(settings(undefined))).toBe(true)
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', '')
    expect(await googleSignInIsOn(settings(false))).toBe(true)
  })
})

describe('startGoogleSignIn', () => {
  const client = (error: { message: string } | null = null) => {
    const signInWithOAuth = vi.fn(async (args: unknown) => ({ data: { args }, error }))
    return { signInWithOAuth, supabase: { auth: { signInWithOAuth } } as never }
  }

  test('while Google is off it never leaves the site', async () => {
    const { signInWithOAuth, supabase } = client()
    expect(await startGoogleSignIn(supabase, '/profile', { fetcher: settings(false) })).toBe('off')
    expect(signInWithOAuth).not.toHaveBeenCalled()
  })

  test('comes back through /auth/callback on the page\'s own domain, to the path asked for', async () => {
    const { signInWithOAuth, supabase } = client()
    expect(await startGoogleSignIn(supabase, '/experience/x?y=1', { fetcher: settings(true) })).toBe('started')
    expect(signInWithOAuth).toHaveBeenCalledWith({
      provider: 'google',
      options: { redirectTo: 'https://site.example/auth/callback?redirect=%2Fexperience%2Fx%3Fy%3D1' },
    })
  })

  test('chooseAccount makes Google ask which account', async () => {
    const { signInWithOAuth, supabase } = client()
    await startGoogleSignIn(supabase, '/admin', { chooseAccount: true, fetcher: settings(true) })
    expect(signInWithOAuth.mock.calls[0][0]).toMatchObject({ options: { queryParams: { prompt: 'select_account' } } })
  })

  test('a refusal from Supabase reads as failed', async () => {
    const { supabase } = client({ message: 'nope' })
    expect(await startGoogleSignIn(supabase, '/profile', { fetcher: settings(true) })).toBe('failed')
  })

  test('the message is one plain sentence pair, with no em dash', () => {
    expect(GOOGLE_OFF_MESSAGE).toBe('Google sign-in is not available yet. Please try again later.')
    expect(GOOGLE_OFF_MESSAGE).not.toMatch(/—/)
  })
})

describe('every Google button goes through the guard', () => {
  const files = [
    'app/login/page.tsx',
    'app/driver/login/page.tsx',
    'components/admin/AdminSignIn.tsx',
    'components/referrals/ReferralLogin.tsx',
    'components/referrals/ReferralApp.tsx',
  ]
  test.each(files)('%s', (file) => {
    const src = readFileSync(file, 'utf8')
    expect(src).toContain('startGoogleSignIn(')
    expect(src).not.toMatch(/signInWithOAuth\(/)
  })
})
