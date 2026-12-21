import { afterEach, describe, expect, test, vi } from 'vitest'
import { driveClipsFolderId, driveConfigured } from '../../lib/google-drive'

/**
 * Guest clips may be copied to a Google Drive folder of this site's own, and nowhere else. A default folder in the code
 * would belong to whoever made it, and a Google service account added here for anything else (the bookings calendar uses
 * the same two settings) would start copying guests' clips into it. No folder set means no copies.
 */
const ENV = ['GOOGLE_DRIVE_CLIPS_FOLDER_ID', 'GOOGLE_SERVICE_ACCOUNT_EMAIL', 'GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY', 'GOOGLE_DRIVE_OAUTH_CLIENT_ID', 'GOOGLE_DRIVE_OAUTH_CLIENT_SECRET', 'GOOGLE_DRIVE_OAUTH_REFRESH_TOKEN']
const set = (values: Record<string, string>) => { for (const k of ENV) vi.stubEnv(k, values[k] ?? '') }
const ACCOUNT = { GOOGLE_SERVICE_ACCOUNT_EMAIL: 'sa@example.com', GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: 'pem' }
const OAUTH = { GOOGLE_DRIVE_OAUTH_CLIENT_ID: 'id', GOOGLE_DRIVE_OAUTH_CLIENT_SECRET: 'secret', GOOGLE_DRIVE_OAUTH_REFRESH_TOKEN: 'token' }

afterEach(() => { vi.unstubAllEnvs() })

describe('the clips folder', () => {
  test('none is assumed: without one, Drive is off however the account signs in', () => {
    for (const signIn of [{}, ACCOUNT, OAUTH, { ...ACCOUNT, ...OAUTH }]) {
      for (const folder of [undefined, '', '   ']) {
        set({ ...signIn, ...(folder === undefined ? {} : { GOOGLE_DRIVE_CLIPS_FOLDER_ID: folder }) })
        expect(driveClipsFolderId()).toBe('')
        expect(driveConfigured()).toBe(false)
      }
    }
  })

  test('with this site\'s own folder and a way in, it is on; the folder alone is not enough', () => {
    set({ GOOGLE_DRIVE_CLIPS_FOLDER_ID: ' our-folder ' })
    expect(driveConfigured()).toBe(false)
    for (const signIn of [ACCOUNT, OAUTH]) {
      set({ ...signIn, GOOGLE_DRIVE_CLIPS_FOLDER_ID: ' our-folder ' })
      expect(driveClipsFolderId()).toBe('our-folder')
      expect(driveConfigured()).toBe(true)
    }
  })
})
