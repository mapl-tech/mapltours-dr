import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * "Continue with Google" for every sign-in on the site: the guest login, the admin, the driver portal and the
 * referral page.
 *
 * Supabase answers a sign-in with a provider it has switched off only after the browser has left the site, with a
 * bare JSON page: {"code":400,"error_code":"validation_failed","msg":"Unsupported provider: provider is not
 * enabled"} (the owner met it on Dec 12 2026, before the project had its own Google client). So the button first
 * asks the project's public settings (/auth/v1/settings, which lists the providers that are on) and, while Google is
 * off, says so on the page instead. If that question cannot be answered, the sign-in goes ahead as before.
 */

/** What a sign-in button says while Google is off in Supabase. */
export const GOOGLE_OFF_MESSAGE = 'Google sign-in is not available yet. Please try again later.'

/** True unless the project says plainly that Google is off. */
export async function googleSignInIsOn(fetcher: typeof fetch = fetch): Promise<boolean> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) return true
  try {
    const r = await fetcher(`${url.replace(/\/$/, '')}/auth/v1/settings`, { headers: { apikey: key }, cache: 'no-store' })
    if (!r.ok) return true
    const settings = (await r.json()) as { external?: { google?: boolean } }
    return settings?.external?.google !== false
  } catch {
    return true
  }
}

export type GoogleSignInResult = 'started' | 'off' | 'failed'

/**
 * Sends the browser to Google, to come back through /auth/callback to `returnPath` (a path on this site, already
 * checked by the caller). `chooseAccount` makes Google ask which account to use.
 */
export async function startGoogleSignIn(
  supabase: SupabaseClient,
  returnPath: string,
  { chooseAccount = false, fetcher = fetch }: { chooseAccount?: boolean; fetcher?: typeof fetch } = {},
): Promise<GoogleSignInResult> {
  if (!(await googleSignInIsOn(fetcher))) return 'off'
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${window.location.origin}/auth/callback?redirect=${encodeURIComponent(returnPath)}`,
      ...(chooseAccount ? { queryParams: { prompt: 'select_account' } } : {}),
    },
  })
  return error ? 'failed' : 'started'
}
