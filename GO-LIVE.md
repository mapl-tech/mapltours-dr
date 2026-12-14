# MAPL Tours Dominican Republic: go-live checklist

The order to launch mapltoursdr.com (the site's domain since Dec 12 2026: the owner attached it to Netlify that day, and
mapltours.do, the name used until then, was never registered). Each step says what must be true before the next one. Jamaica's own checklist
(`docs/jamaica-reference/GO-LIVE-jamaica.md`) has the detail behind each system; this file is the Dominican order.
Nothing here is done yet (Dec 10 2026): the site is built and tested on this machine only. Since Dec 10 2026 one partner,
Lasanc Transfers Tours (lasanc.com.do), runs both the tours and the airport rides (CLAUDE.md "The partner").

## 0. What blocks a deploy today, by design

- `scripts/check-partner-media.mjs` (prebuild) refuses a Netlify build while any partner photo is not "granted" in
  `lib/partner-media.json`, or while either rate card in `lib/partner-status.json` is not "agreed". Clear it by
  recording the written permission of each file's owner (its `owner`: Lasanc for its own photos and films, the
  traveller, blogger or channel for theirs) and the agreed rates, never by editing the check.

## 1. The partners (owner)

1. **Lasanc Transfers Tours, the rides:** agreed net rates per vehicle from each of the four airports (replace the samples:
   `airports[].fareUsd` in `docs/partners/dr-transfer-areas.json`, then `scripts/build-ride-card.mts`), what a party of 5 to 7
   pays (its quote tool sorts 1 to 4 into a Toyota Sienna and 5 to 8 into a Hyundai Starex, with no prices yet), whether a round
   trip is cheaper, a price from the cruise piers to the hotels if we are to sell it, the cancellation terms for an agent (its own
   is free up to 24 hours; our charge is `ADMIN_CHARGE_PERCENT`), where its drivers wait at each of the four airports, and its
   booking inbox (`DRIVER_NOTIFY_EMAIL`). Then set `lib/partner-status.json` rides to "agreed".
2. **Lasanc Transfers Tours, the tours:** agreed net rates per tour (`docs/partners/lasanc-catalogue-plan.json`, then
   `scripts/build-tour-catalogue.mts`) and the open questions in `docs/partners/lasanc-catalogue-copy.json` (`questions`: the City
   Tour & ATV Double's unit, a third rider on the buggy, what the Damajagua and cable car prices include, the monkeys), what its two
   cable car tours (102 and 109) do while Puerto Plata's cable car is closed for its rebuild (since mid-2024; reopening planned for
   early 2028): both are paused in `lib/tour-pause.ts` until Lasanc says and their copy matches, then which hotels the ride card's
   three Riu rows at Maimón are now (Senator bought and renamed them in 2017; CLAUDE.md "Rides"), a child price
   or not, its booking inbox (`TOUR_OPERATOR_EMAIL`, which may be the same as the rides'), written permission for its photos and
   videos (and that recognisable guests agreed), and the original photo and video files (its site keeps 1920 px at most, its ATV
   photos 1280). No reel embeds a YouTube film since Dec 11 2026 (the owner took them off); if one comes back, the permission
   must name it and Lasanc confirms the channel "Lasanc Tranfers Tours (Alfredo Sanchez)" (the plan's `films`), which its website
   does not link, is theirs (an embedded film is not a file, so the deploy guard cannot see it). The permission must cover the
   stretches of its Instagram reels in two tours' clips (101, 104) and of seven of its YouTube films in seven more (102, 105,
   107, 109, 111, 112, 113; downloaded and cut on Dec 11 2026 with the owner's go-ahead, the plan's `films` `cutFor`), and two
   more stretches of those films and one of its city film in the home hero (Damajagua's big jump and its rock slide, and
   Umbrella Street's umbrellas, the films' `heroCut`; the hero's files are `public/media/partners/hero`), most of which show
   its guests (`docs/partners/lasanc-instagram.json` `reels`); and
   Lasanc confirms that YouTube channel is its own. Ask too for the original video files, and a short phone clip of the ATV
   trail: the ATV (103), which none of its films shows, still opens on its photo, and the monkey park (108) plays stock and a
   traveller's footage until Lasanc's own exists (CLAUDE.md "Shorts and the hero film"). The email cuts in
   `lasanc/email-tips` and `lasanc/email-tours` are cut from its photos and listed with them. The permission must also cover
   the photos taken from its Instagram for the City Tour (`docs/partners/lasanc-instagram.json`: the fourth and fifth photos of its
   "City Tour" post of Oct 19 2022, a guest under a rainbow umbrella and a couple kissing under one on Umbrella Street) and for
   Damajagua Falls, Zip Line & Lunch (post DcKMUUyjvcJ, a guest diving into the pool as the group cheers); Lasanc confirms the
   guests agreed. And tell Lasanc
   that its photos are shown colour-graded and two of them cropped (each file's `edit` in `lib/partner-media.json`). Then mark its media
   "granted" and the rates "agreed".
3. **Paying Lasanc:** it is a Dominican company, and the Dominican Republic is not on Wise's list of countries where a business
   can hold an account, so the payout job cannot pay it balance to balance. Wise to its Dominican bank pays out in pesos at about
   5%, which the prices would have to carry (lib/experiences TOUR_MARGIN, lib/airport-transfers TRANSFER_MARGIN say so); it also
   takes PayPal and cards. The owner decides the route; until then `WISE_PAYOUT_RECIPIENTS` and `WISE_TOUR_PAYEE` stay unset.
4. **Anyone else's media:** a photo or video made by a traveller, a blogger or a channel (not by Lasanc) needs that owner's own
   written permission before it is marked "granted"; Lasanc cannot give it. Today that is Wander World Journeys (YouTube
   Snyx57Wv2fk, 99.95 to 101.45 s, two squirrel monkeys, in 108's reel: `public/media/partners/wander-world-journeys`): the
   owner reports their approval (Dec 11 2026); file it in writing, then mark the four files "granted". And Blue Collar Traveler
   (YouTube Short MKpMgj1VpLQ, 23.2 to 29.2 s, an ATV ride in Puerto Plata, in 103's reel:
   `public/media/partners/blue-collar-traveler`): the owner reports their permission (Dec 12 2026); file it in writing, then
   mark the four files "granted". The Adobe Stock photos and
   takes (`public/media/partners/adobe-stock`, and in the hero and 108's reel) are licensed already (standard licence, Dec 11 and 12
   2026, through the Adobe connector), and the Adobe account that licensed them must stay the one on record.

## 2. Legal (owner, with a lawyer)

The Terms (`app/terms/page.tsx`), the Privacy Policy (`app/privacy/page.tsx`) and the checkout's terms and activity waiver
(`components/checkout/LegalModal.tsx`) are still MAPL Tours Jamaica's: a company registered in Jamaica, Jamaican law and courts,
Jamaica's activities and Jamaica's analytics. They need the Dominican selling entity, its law, the activities sold (the waterfall
climb, jumps and slides at Damajagua, zip lines, ATVs and buggies, the cable car once its tours are back on sale, and contact with animals at the monkey park) and
this site's processors. `tests/unit/legal-pricing-claims.spec.ts` fails until the waiver names every activity sold (today: the
monkey park). "Private door-to-door transport" on tours is true again with Lasanc. Also: any MITUR licence the entity needs.

## 3. Accounts (never Jamaica's)

- **Domain (done Dec 12 2026):** mapltoursdr.com, its DNS on Netlify DNS (as mapltours.com's is), serving the Netlify site, www
  redirecting to it. The contact mailbox is at Zoho Mail (the owner added the domain that evening: MX, SPF and DKIM in Netlify
  DNS); check that `contact@mapltoursdr.com` exists as a mailbox or alias and that a test message arrives.
- **Supabase (created Dec 5 2026):** project "MAPL Tours Dominican Republic" (`vtpbjgguqlwhypayklkr`, us-east-1) in this
  site's own Supabase account, never Jamaica's. `node scripts/setup-supabase.mjs` made it and is safe to run again: it applies any
  migration not yet recorded (001 to 047 are in, each recorded in `supabase_migrations.schema_migrations`), sets sign-in, writes
  the keys to `.env.local` without printing them, and checks every table, function and bucket the code uses, row-level security
  on every table, and both keys. Its structure was compared with Jamaica's production the same day: identical (columns, the 25
  function bodies, the 36 policies, grants, indexes, constraints) except what Jamaica made in its dashboard: two tables no code
  uses (`contact_submissions`, `newsletter_subscribers`), an unused `email-media` bucket, and the two webhooks in step 3. Still to do:
  1. **A mail server (done Dec 12 2026):** Resend's SMTP (`smtp.resend.com`, port 465, user `resend`) with a key of this
     site's own Resend account ("mapltoursdr") that can send from mapltoursdr.com only (`DR_RESEND_API_KEY` in `.env.local`),
     sender `contact@mapltoursdr.com`, name "MAPL Tours Dominican Republic", 60 emails an hour. `node scripts/setup-supabase.mjs`
     sets it from that key and uploaded the three branded emails. Checked: a sign-up confirmation sent to Resend's test inbox
     was delivered, from the brand at mapltoursdr.com.
  2. **Google sign-in (done Dec 12 2026, night):** this site's own OAuth client in Google Cloud project
     `mapl-tours-dominican-republic` (account contact@mapltoursdr.com; consent screen "MAPL Tours Dominican Republic",
     External, in production), redirect `https://vtpbjgguqlwhypayklkr.supabase.co/auth/v1/callback`, its ID and secret in
     Supabase and in `.env.local`. Tested live. Never Jamaica's client: its consent screen names Jamaica.
  3. **The two database webhooks (done Dec 12 2026, night):** Database Webhooks enabled through the Management API (pg_net and
     `supabase_functions`), then two triggers calling `supabase_functions.http_request`, as the dashboard makes them:
     `reward_unlocked`, after **insert** on `user_rewards` (the route acts on an insert: migration 003 inserts the reward when a
     guest's fifth approved clip lands; this step used to say after update, which the route would always skip), POST
     `https://mapltoursdr.com/api/hooks/reward-unlocked`; `video_status`, after insert or update on `user_tour_videos`, POST
     `https://mapltoursdr.com/api/hooks/video-status`. Headers `Content-Type: application/json` and `x-supabase-secret` set to
     `SUPABASE_WEBHOOK_SECRET` (`.env.local`, the same value on Netlify), timeout 5000 ms. Checked live: each route answers a
     signed event it does not act on with 200 "skipped" and a wrong secret with 401. Not a migration: the secret is in the
     trigger, and the repository is public.
  4. **Admins:** sign in once on the site, then add that user to `public.admins`.
  5. **Localhost out of the redirect list (done Dec 12 2026, night):** the list holds only mapltoursdr.com, www, the Netlify
     site and its previews, live and in `scripts/setup-supabase.mjs`.
  Seed the welcome coupon (`WELCOME_CODE`, today the stand-in `DOMINICAN5`) if it is sold.
- **Stripe (done Dec 12 2026, night)** (the account shared with MAPL Tours Jamaica): this site's own webhook endpoint,
  `we_1UlzYb2MCGUtPfFNrPfYvbnQ` at `https://mapltoursdr.com/api/webhooks/stripe`, with the four events and API version of
  Jamaica's, its signing secret as `STRIPE_WEBHOOK_SECRET` on Netlify (production, secret), and mapltoursdr.com registered as a
  payment method domain (Apple Pay, Google Pay, Link and PayPal active). Payments are open (`lib/payments-ready`).
- **Resend (done Dec 12 2026):** mapltoursdr.com verified in this site's own account, "mapltoursdr" (DKIM, the `send` and
  `rsend` CNAMEs, DMARC `p=none`, all in Netlify DNS); `RESEND_API_KEY` on Netlify (production, secret) is its mapltoursdr.com-only key; `EMAIL_FROM` = `MAPL Tours
  Dominican Republic <contact@mapltoursdr.com>`, `EMAIL_SUPPORT` and `OPERATIONS_EMAIL` = `contact@mapltoursdr.com` (or the
  inboxes chosen), `NEXT_PUBLIC_SITE_URL` = `https://mapltoursdr.com`. Never Jamaica's `contact@mapltours.com`.
- **Wise:** a profile and token for the payout job (`WISE_API_TOKEN`, `WISE_PROFILE_ID`, `WISE_BALANCE_ID`, `WISE_ENV`), then the webhook subscription.
- **Google:** a Places API key restricted to Autocomplete and Place Details (`GOOGLE_PLACES_API_KEY`), a bookings calendar and
  service account if the ops calendar is wanted, Search Console for mapltoursdr.com (submit `/sitemap.xml`).
- **Analytics** (optional, each off until its id is set in `lib/region.ts` `ANALYTICS`): GA4, Google Ads, a Meta pixel and dataset,
  Hotjar. Never Jamaica's ids (`tests/unit/region.spec.ts` refuses them). The consent prompt covers them.
- **GitHub** repo (the clip-copies job reads `CLIP_COPIES_JOB`), **Netlify** site (production context only for the money switches).
- **Review page** for review requests (`REVIEW_URL`), done Dec 14 2026: this site's Tripadvisor review page (https://www.tripadvisor.ca/UserReviewEdit-g147290-d34874844-MAPL_Tours_Dominican_Republic-Puerto_Plata_Puerto_Plata_Province_Dominican_Republic.html), on Netlify for production only. The email names the site its link is on (Tripadvisor or Google; no site for any other), so the Google listing's link, https://g.page/r/Cdcg1nR5DIePECE/review, can replace it with no code change.
- **Social accounts** (`lib/region.ts` `SOCIAL_LINKS`), linked Dec 14 2026: @mapltoursdr on Instagram, TikTok and YouTube (each account must hold exactly that handle), and the Facebook Page at its own address, https://www.facebook.com/people/MAPL-Tours-Dominican-Republic/61597721995058/ (no username yet). The MCP registry key is done (Dec 13 2026).

## 4. Environment variables (Netlify, production context)

Core: `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`,
`NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_SUPPORT`,
`OPERATIONS_EMAIL`, `CRON_SECRET`, `SUPABASE_WEBHOOK_SECRET` (the value in `.env.local`). Never `SUPABASE_ACCESS_TOKEN` or
`SUPABASE_DB_PASSWORD`: they are for `scripts/setup-supabase.mjs` on this machine only.
Partners: `DRIVER_NOTIFY_EMAIL` (the rides' inbox) and `TOUR_OPERATOR_EMAIL` (the tours' inbox), both Lasanc's (one address
or two), `DRIVER_ALLOWED_EMAILS` (portal sign-in fallback). The driver portal shows Lasanc's team the tours too
(`FEATURES.toursInDriverPortal`, on since Dec 10 2026).
Secrets for signed links (long and random, never changed once mail has gone): `CART_REMINDER_SECRET`, `MENTIONS_SECRET`, `TRIP_TIPS_SECRET`.
Switches, each off until its own step: `WISE_PAYOUTS_ENABLED` (+ `PAYOUT_FROM`, `WISE_PAYOUT_RECIPIENTS`, `PAYOUT_TRANSIT_BUSINESS_DAYS`),
`REFERRAL_PAYOUTS_ENABLED`, `REFERRAL_DIGESTS_ENABLED`, `TRIP_TIPS_ENABLED` (+ `TIPS_SEGMENT_ID`), `TOUR_UPSELL_ENABLED`,
`AGENT_PAYMENTS_ENABLED`. Leave `WISE_TOUR_PAYEE` and `WISE_PAYOUT_RECIPIENTS` unset until the owner chooses how Lasanc is paid (1.3).

## 5. Before the first deploy

- `npx tsc --noEmit -p .` clean; `npx vitest run` all green (re-pinned to Lasanc's data on Dec 10 2026), except the activity
  waiver test for the monkey park until the owner's waiver names contact with animals (section 2).
- Walk the site on the dev server at 390 and 1440 (Jamaica's rules): home, a tour, /explore, /transfers, a hotel page, both
  checkouts with an `@example.com` email and a test card on test keys, the confirmation pages, /help, /blog, the driver portal,
  /admin. Remove the test rows afterwards.
- The trip tips content (`lib/trip-tips/emails.ts`) is still being rewritten for the Dominican Republic: keep `TRIP_TIPS_ENABLED` unset until it is.

## 6. Deploy, then the money checks

Deploy; check the Netlify deploy; read `/llms.txt`, `/robots.txt`, `/sitemap.xml` and one hotel page on the live domain; one real
small booking of each kind on the owner's own card (a ride and a tour), refunded through the admin, watching the webhook, the
emails (guest, operations, the right partner and only that partner) and the admin. Then switch on the jobs one at a time, each
after a dry run (`?dry=1`), as Jamaica's checklist describes.

- **The clip copies job** (`.github/workflows/clip-copies.yml`, GitHub Actions in `mapl-tech/mapltours-dr`): its 15-minute
  schedule is on again since the night of Dec 12 2026 (off until the domain served this site, when every run would have
  failed); its runs can be read on the repository's Actions tab, or without signing in from GitHub's public API. It asks this site's `/api/clip-copies` with
  GitHub's OIDC token, and the route trusts only this repository's workflow on main (`lib/clip-copies.ts`).
