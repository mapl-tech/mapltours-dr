import { describe, test, expect, beforeEach } from 'vitest'
import { operatorAlertRecipients, tourOperatorEmail } from '@/lib/email/send'

/**
 * Two partners, two inboxes (Dec 5 2026). MAPL Tours Jamaica has one operator who drives its rides and runs
 * its tours, so every booking alert went to DRIVER_NOTIFY_EMAIL. Here the rides are run by the transport partner
 * and the tours by the tour partner, two different companies: a tour guest's name, hotel and phone must never
 * reach the ride partner, nor a ride guest's the tour partner. lib/email/send operatorAlertRecipients routes by
 * the booking's kind; its callers are the webhook and lib/email/booking.ts (by booking type), the tour
 * checkout's gift-covered page ('tour'), the hourly paid-but-pending digest ('ops') and the cancellation
 * stand-down (by booking type).
 */

const OPS = ['office@example.com']

beforeEach(() => {
  process.env.DRIVER_NOTIFY_EMAIL = 'rides@partner.example.com'
  process.env.TOUR_OPERATOR_EMAIL = 'tours@partner.example.com'
  delete process.env.DRIVER_ALLOWED_EMAILS
})

describe('who hears about a booking', () => {
  test('a ride: operations and the transport partner, never the tour partner', () => {
    expect(operatorAlertRecipients(OPS, 'transfer')).toEqual(['office@example.com', 'rides@partner.example.com'])
    // The default is a ride, as every alert was before tours had their own inbox.
    expect(operatorAlertRecipients(OPS)).toEqual(operatorAlertRecipients(OPS, 'transfer'))
  })

  test('a tour: operations and the tour partner, never the transport partner', () => {
    expect(operatorAlertRecipients(OPS, 'tour')).toEqual(['office@example.com', 'tours@partner.example.com'])
  })

  test('a tour with no tour inbox set goes to operations alone, still never to the transport partner', () => {
    delete process.env.TOUR_OPERATOR_EMAIL
    expect(tourOperatorEmail()).toBeNull()
    expect(operatorAlertRecipients(OPS, 'tour')).toEqual(['office@example.com'])
  })

  test('a ride with no ride inbox set goes to operations alone: who may open the driver portal is not an inbox', () => {
    // As on a developer's machine and a Netlify preview, where a test ride must never reach the partner (Dec 17 2026).
    delete process.env.DRIVER_NOTIFY_EMAIL
    process.env.DRIVER_ALLOWED_EMAILS = 'driver@partner.example.com'
    expect(operatorAlertRecipients(OPS, 'transfer')).toEqual(['office@example.com'])
    expect(operatorAlertRecipients(OPS, 'tour')).toEqual(['office@example.com', 'tours@partner.example.com'])
  })

  test('an alert about our own records (a digest across rides and tours) goes to operations alone', () => {
    expect(operatorAlertRecipients(OPS, 'ops')).toEqual(['office@example.com'])
  })

  test('a malformed tour inbox is ignored, so it can never take the operations alert down with it', () => {
    process.env.TOUR_OPERATOR_EMAIL = 'tours@partner'
    expect(tourOperatorEmail()).toBeNull()
    expect(operatorAlertRecipients(OPS, 'tour')).toEqual(['office@example.com'])
    process.env.TOUR_OPERATOR_EMAIL = '  Tours@Partner.Example.com  '
    expect(operatorAlertRecipients(OPS, 'tour')).toEqual(['office@example.com', 'tours@partner.example.com'])
  })
})
