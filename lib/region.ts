/**
 * What makes this site MAPL Tours Dominican Republic rather than MAPL Tours Jamaica, in one place.
 *
 * Forked from mapltours.com (MAPL Tours Jamaica) at 7de3714 on Dec 5 2026. Anything that names the
 * country, the brand, the domain or the local clock reads it from here, never a typed value: Jamaica's
 * code had its UTC-5 offset typed into 36 files, and one missed copy would put a pickup, a day-of email
 * or a partner's payment an hour out.
 *
 * Pure constants, safe in the browser, the server and the emails.
 */

export const BRAND = 'MAPL Tours Dominican Republic'
export const COUNTRY = 'Dominican Republic'
export const COUNTRY_CODE = 'DO'
export const SITE_HOST = 'mapltoursdr.com'
export const SITE_ORIGIN = `https://${SITE_HOST}`
/** The mailbox guests and partners write to. It has to exist before launch (GO-LIVE). */
export const CONTACT_EMAIL = `contact@${SITE_HOST}`

/**
 * The Dominican Republic keeps Atlantic Standard Time, UTC-4, all year: it does not observe
 * daylight saving (Jamaica is UTC-5, also without daylight saving). A trip's times are stored as
 * the local wall clock ("2027-02-13T10:35"), and these turn that into a real instant and back.
 */
export const TIME_ZONE = 'America/Santo_Domingo'
export const LOCAL_UTC_OFFSET_HOURS = -4
/** Milliseconds the local wall clock is behind UTC. */
export const LOCAL_OFFSET_MS = 4 * 3_600_000
/** The offset as an ISO suffix, for a local wall-clock time written as an instant. */
export const UTC_OFFSET_SUFFIX = '-04:00'

/**
 * This site's own analytics accounts. None exists yet, so every one is null and
 * components/Trackers loads no tag at all. Never put MAPL Tours Jamaica's ids
 * here: its GA4 property, Google Ads account, Meta dataset and Hotjar site
 * would then count Dominican visitors and bookings as Jamaican ones, and its
 * ad audiences would fill with them (tests/unit/region.spec.ts refuses them).
 */
/**
 * The welcome discount code: the popup's code, the third cart reminder's and the prospect
 * trip tips'. MAPL Tours Jamaica's is JAMAICA5; this one is a stand-in until the owner names
 * it, and it works only once a coupon of that code exists in this site's own database.
 */
export const WELCOME_CODE = 'DOMINICAN5'

/**
 * This site's own sign-in accounts (Supabase user ids in this site's database), whose clips are the
 * brand's. None yet: MAPL Tours Jamaica's account lives in Jamaica's database and means nothing here.
 */
export const OWN_ACCOUNT_IDS: readonly string[] = []

/**
 * The brand's own social accounts, null until the owner opens them. The footer and the contact page show every
 * platform's icon all the same (owner, Dec 12 2026: "put the social media icons up even if we dont have links yet,
 * just make them link to the social media platforms"): an account linked here replaces its platform's home page
 * (components/Socials). Only an account here is the brand's own, so nothing else (structured data, llms.txt) may
 * treat a platform's home page as one.
 *
 * The brand's accounts (Dec 14 2026): Instagram from the link the owner sent; TikTok and YouTube at the brand's
 * handle, SOCIAL_HANDLE, on the owner's word ("set the other social media links to use @mapltoursdr as the handle as
 * well"), each at its platform's own address for a handle, so each account must hold exactly that handle (a link to a
 * handle nobody holds is a dead page, or a stranger's if someone else takes it); Facebook at the Page's own address,
 * as the owner sent it: the Page has no username yet, so facebook.com/mapltoursdr does not reach it.
 */
export const SOCIAL_LINKS: { instagram: string | null; tiktok: string | null; facebook: string | null; youtube: string | null } = {
  instagram: 'https://www.instagram.com/mapltoursdr/',
  tiktok: 'https://www.tiktok.com/@mapltoursdr',
  facebook: 'https://www.facebook.com/people/MAPL-Tours-Dominican-Republic/61597721995058/',
  youtube: 'https://www.youtube.com/@mapltoursdr',
}

/**
 * The brand's Tripadvisor listing (owner, Dec 14 2026), as the owner sent it: Tripadvisor cuts a listing address's
 * place words at 50 characters ("..._Dominican_Repub"). Its write-a-review page is REVIEW_URL on Netlify
 * (lib/email/review-request). The footer's "Find us on" links it, with no rating until Tripadvisor shows one.
 */
export const TRIPADVISOR_LISTING =
  'https://www.tripadvisor.ca/Attraction_Review-g147290-d34874844-Reviews-MAPL_Tours_Dominican_Republic-Puerto_Plata_Puerto_Plata_Province_Dominican_Repub.html'

/**
 * The brand's Google Business Profile on Google Maps (owner, Dec 14 2026): the listing whose review link the owner
 * sent, https://g.page/r/Cdcg1nR5DIePECE/review, which opens Google's review box for place
 * ChIJ-XOxM7JDKWUR1yDWdHkMh48. This is the same place by its Maps id (cid), the address Google gives a listing.
 */
export const GOOGLE_BUSINESS_PROFILE = 'https://www.google.com/maps?cid=10342248785070399703'

const SOCIAL_NAMES: Record<keyof typeof SOCIAL_LINKS, string> = { instagram: 'Instagram', tiktok: 'TikTok', facebook: 'Facebook', youtube: 'YouTube' }

/**
 * Every profile that is the brand's own, by name: its social accounts that exist, then its Tripadvisor and Google
 * listings. What the structured data says the business is the same as (lib/organization-ld sameAs), and where
 * llms.txt says to find it.
 */
export function brandProfiles(): { name: string; url: string }[] {
  const socials = (Object.keys(SOCIAL_LINKS) as (keyof typeof SOCIAL_LINKS)[])
    .flatMap((k) => { const url = SOCIAL_LINKS[k]; return url ? [{ name: SOCIAL_NAMES[k], url }] : [] })
  return [...socials, { name: 'Tripadvisor', url: TRIPADVISOR_LISTING }, { name: 'Google Maps', url: GOOGLE_BUSINESS_PROFILE }]
}

/** Each platform's own home page: where its icon links until the brand's account is in SOCIAL_LINKS. */
export const SOCIAL_PLATFORM_HOMES: Record<keyof typeof SOCIAL_LINKS, string> = {
  instagram: 'https://www.instagram.com/',
  tiktok: 'https://www.tiktok.com/',
  facebook: 'https://www.facebook.com/',
  youtube: 'https://www.youtube.com/',
}

/** The brand's social handle on every platform (Instagram, TikTok, Facebook, YouTube), shown on its own clips. */
export const SOCIAL_HANDLE = 'mapltoursdr'

/**
 * Jamaica features that lean on something this site does not have yet. The 5% popup's email
 * goes out through a lead function (Jamaica's lives on its bio site, bio.mapltours.com, which
 * would put a Dominican guest on Jamaica's list and send Jamaica's code), so it stays off until
 * this site has its own lead function (LEAD_UPSTREAM_URL) and its welcome coupon.
 */
export const FEATURES = {
  couponPopup: false,
  /**
   * Whether the driver portal (/driver) shows tour bookings and lets a fleet manager change them
   * (lib/driver-portal-data, lib/dispatch-change-server). On, as on MAPL Tours Jamaica, whose one operator drives
   * its rides and runs its tours: since Dec 10 2026 one partner, Lasanc Transfers Tours, does both here too. It was
   * off from Dec 5 while the rides and the tours were two companies' (Dominican Airport Transfers and Runners
   * Adventures), because a tour guest's name, hotel and phone had no business in the ride partner's portal. Turn
   * it off again if the tours and the rides are ever run by different companies.
   */
  toursInDriverPortal: true,
}

/**
 * The site's own Google sign-in client (Google Cloud project mapl-tours-dominican-republic, account contact@mapltoursdr.com,
 * Dec 12 2026). Public by nature: Google's button sends it from every browser. components/GoogleSignInButton renders
 * Google's own button with it on mapltoursdr.com and hands the token to Supabase (signInWithIdToken), so Google names
 * mapltoursdr.com, and once the brand is verified MAPL Tours Dominican Republic, never the Supabase project's address.
 * Its secret lives only in Supabase and .env.local.
 */
export const GOOGLE_SIGN_IN_CLIENT_ID = '285974148979-a974qc7v90q984k67ktvpabpmcte39ke.apps.googleusercontent.com'

export const ANALYTICS: { ga4: string | null; ga4InContainer: boolean; googleAds: string | null; metaPixel: string | null; hotjar: number | null; gtm: string | null } = {
  // MAPL Tours Dominican Republic's Google Analytics 4: the Google tag inside the Tag Manager container below,
  // G-K3XEWWTGRQ (property "MAPL Tours Dominican Republic", 569443395, in the owner's "MAPL Tours" account; web stream
  // https://mapltoursdr.com, 16537723487). The site's own events name it (lib/analytics send_to), and the server
  // reports purchases to it (lib/ga4-server, GA4_API_SECRET on Netlify).
  // Owner, Dec 13 2026, asked which of two to keep, since the site's own tag and the container's counted every visit
  // twice: "Tag Manager's only". Until then the site loaded its own property, G-0DMSB9LNLS (569453980, made Dec 12
  // 2026), which now receives nothing.
  ga4: 'G-K3XEWWTGRQ',
  // The container loads and configures ga4 (page views, enhanced measurement), so this site loads no Google tag and
  // sends no config for it (components/Trackers): a second config would count every page view twice.
  ga4InContainer: true,
  googleAds: null,
  // MAPL Tours Dominican Republic's own Meta pixel (dataset 1433056861974157, owned by the ad account "MAPL Tours
  // Dominican Republic", act_2008992273395538, in the owner's business portfolio), created Dec 12 2026 at the owner's
  // request ("Can you create and add a pixel for this site?"). Never MAPL Tours Jamaica's two pixels (region.spec refuses
  // them). components/Trackers loads it on mapltoursdr.com only, behind the cookie question where the law asks for one.
  metaPixel: '1433056861974157',
  // MAPL Tours Dominican Republic's own Google Tag Manager container (owner, Dec 12 2026: "This is the Google Tag"),
  // never Jamaica's. components/Trackers loads it as Google's snippet does, after the one consent line, on
  // mapltoursdr.com only and behind the cookie question where the law asks for one. GA4 is set up inside it
  // (ga4InContainer). Google Ads goes inside it too or in googleAds here, never both: both would count every visit twice.
  gtm: 'GTM-PNTLWTVJ',
  // MAPL Tours Dominican Republic's own Hotjar site (owner, Dec 12 2026: "This is the hotjar ... for this site, I need it
  // added"), never Jamaica's. components/Trackers loads it with hjsv 6, on mapltoursdr.com only, and behind the cookie
  // question where the law asks for one.
  hotjar: 6857406,
}
