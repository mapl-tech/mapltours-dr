import { describe, test, expect, afterEach } from 'vitest'
import { operatorAlertRecipients, confirmationBcc, driverNotifyEmail, opsBcc } from '../../lib/email/send'

/**
 * Who is told a booking just landed.
 *
 * Our ride partner runs every ride (in Jamaica, Collin; here, Dominican Airport
 * Transfers, at a made-up address below; a ride alert is the default kind, and
 * the tour partner's routing is in partner-inboxes.spec), and until now the
 * alert that announces one reached only the operations inbox. The partner was BCCed on the
 * guest's own confirmation, which carries subtotal, booking fee and total paid,
 * so this exposes no money it could not already see; what it adds is the alert
 * itself, addressed to the partner, at the moment the booking happens.
 *
 * The safety rule is the part worth pinning: with no inbox named, nobody is
 * added, whoever the driver portal lets in. The portal's list is set on a
 * developer's machine and on previews, where nothing may reach the partner
 * (Dec 17 2026: one name on it used to stand in for the inbox).
 */

const OPS = ['contact@mapltoursdr.com']

afterEach(() => {
  delete process.env.DRIVER_NOTIFY_EMAIL
  delete process.env.DRIVER_ALLOWED_EMAILS
  delete process.env.OPERATIONS_EMAIL
})

describe('operatorAlertRecipients', () => {
  test('adds the named driver alongside operations', () => {
    process.env.DRIVER_NOTIFY_EMAIL = 'dispatch@ridepartner.example'
    expect(operatorAlertRecipients(OPS)).toEqual([
      'contact@mapltoursdr.com',
      'dispatch@ridepartner.example',
    ])
  })

  test('never takes who may open the driver portal for an inbox, even when that is one person', () => {
    process.env.DRIVER_ALLOWED_EMAILS = 'dispatch@ridepartner.example'
    expect(operatorAlertRecipients(OPS)).toEqual(['contact@mapltoursdr.com'])
    expect(driverNotifyEmail()).toBeNull()
    expect(opsBcc('guest@example.com')).toEqual(['contact@mapltoursdr.com'])
  })

  test('adds NOBODY when several drivers exist and none is named', () => {
    process.env.DRIVER_ALLOWED_EMAILS = 'dispatch@example.com, second@example.com'
    expect(operatorAlertRecipients(OPS)).toEqual(['contact@mapltoursdr.com'])
  })

  test('an explicit notify address still wins over a multi-driver allowlist', () => {
    process.env.DRIVER_ALLOWED_EMAILS = 'dispatch@example.com, second@example.com'
    process.env.DRIVER_NOTIFY_EMAIL = 'dispatch@example.com'
    expect(operatorAlertRecipients(OPS)).toEqual(['contact@mapltoursdr.com', 'dispatch@example.com'])
  })

  test('never duplicates when the driver is already an operations address', () => {
    process.env.DRIVER_NOTIFY_EMAIL = 'Contact@MaplToursDR.com'
    expect(operatorAlertRecipients(OPS)).toEqual(['contact@mapltoursdr.com'])
  })

  test('with no driver configured at all, operations is unchanged', () => {
    expect(operatorAlertRecipients(OPS)).toEqual(['contact@mapltoursdr.com'])
  })

  test('discards anything that is not an address', () => {
    process.env.DRIVER_NOTIFY_EMAIL = 'not-an-email'
    expect(operatorAlertRecipients(OPS)).toEqual(['contact@mapltoursdr.com'])
  })

  // Resend rejects the WHOLE send if any recipient is malformed, so a typo in
  // the driver address would otherwise take the operations alert down with it
  // and a booking would reach nobody at all.
  test.each([
    ['dispatch@gmail', 'no TLD'],
    ['dispatch@', 'no domain'],
    ['@gmail.com', 'no local part'],
    ['dispatch @gmail.com', 'internal space'],
    ['dispatch@gmail..com', 'double dot'],
  ])('a malformed driver address (%s, %s) is dropped without killing the ops alert', (bad) => {
    process.env.DRIVER_NOTIFY_EMAIL = bad
    expect(operatorAlertRecipients(OPS)).toEqual(['contact@mapltoursdr.com'])
  })

  test('surrounding whitespace is trimmed rather than treated as malformed', () => {
    process.env.DRIVER_NOTIFY_EMAIL = '  dispatch@ridepartner.example  '
    expect(operatorAlertRecipients(OPS)).toEqual([
      'contact@mapltoursdr.com',
      'dispatch@ridepartner.example',
    ])
  })

  test('keeps multiple operations addresses and dedupes case-insensitively', () => {
    process.env.DRIVER_NOTIFY_EMAIL = 'dispatch@example.com'
    expect(operatorAlertRecipients(['A@mapltoursdr.com', 'a@mapltoursdr.com', 'b@mapltoursdr.com']))
      .toEqual(['a@mapltoursdr.com', 'b@mapltoursdr.com', 'dispatch@example.com'])
  })
})

/**
 * And who does NOT get the guest's confirmation.
 *
 * The driver used to be BCCed on it, so every booking reached him twice: once
 * as the alert and once as a blind copy of a letter written for the guest. The
 * owner's decision is that he gets the alert and not the confirmation. The
 * day-of mail is a different case and still copies him, because that message is
 * largely his own name, vehicle and number and he should see what the guest was
 * told.
 */
describe('confirmationBcc', () => {
  test('is operations only, never the driver', () => {
    process.env.OPERATIONS_EMAIL = 'contact@mapltoursdr.com'
    process.env.DRIVER_NOTIFY_EMAIL = 'dispatch@ridepartner.example'
    expect(confirmationBcc('guest@example.com')).toEqual(['contact@mapltoursdr.com'])
  })

  test('still never BCCs the guest their own copy', () => {
    process.env.OPERATIONS_EMAIL = 'contact@mapltoursdr.com, guest@example.com'
    expect(confirmationBcc('guest@example.com')).toEqual(['contact@mapltoursdr.com'])
  })

  test('the day-of mail is unaffected and still reaches the driver', () => {
    process.env.OPERATIONS_EMAIL = 'contact@mapltoursdr.com'
    process.env.DRIVER_NOTIFY_EMAIL = 'dispatch@ridepartner.example'
    expect(opsBcc('guest@example.com')).toContain('dispatch@ridepartner.example')
  })

  test('falls back to the default inbox when OPERATIONS_EMAIL is unset', () => {
    expect(confirmationBcc('guest@example.com')).toEqual(['contact@mapltoursdr.com'])
  })
})
