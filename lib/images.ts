/**
 * The site's photographs. Every one is a tour photo of our tour partner's own
 * (Lasanc Transfers Tours, since Dec 10 2026), from its tour pages, used on
 * this machine while Lasanc's written permission is asked for (the owner's
 * rule for the tour partner's photos, Dec 5 2026): each file is in
 * lib/partner-media.json, and scripts/check-partner-media.mjs refuses a deploy
 * until it is granted. MAPL Tours Jamaica's photographs are of Jamaica and none
 * came across with the fork; Runners Adventures' went with its tours.
 *
 * The ride pages carry no photographs (owner, Dec 5 2026: "We do not use
 * images for our transfers page"); HERO is still the share image that a link
 * to them shows, because a link with no picture is easy to scroll past.
 *
 * A tour's own picture is its catalogue `image`. The home page's place tiles
 * (Popular destinations) each show one of the tour photos taken at that place
 * (lib/popular-cities, tested against the photo's tour), so a place never
 * shows a photo of somewhere else.
 */
const L = (page: string, file: string) => `/media/partners/lasanc/${page}/${file}`

/**
 * The first pool and its waterfall at Damajagua, turquoise water under the canyon's forest: the site's first picture
 * and its share image. The coast's best-known day out (four of the tours go there), and the photo with the most
 * colour and the clearest subject Lasanc has (Dec 10 2026). The panorama from Mount Isabel de Torres was tried first
 * and read as sky and leaves under the hero's ink wash.
 */
export const HERO = L('waterfall-damajagua', '01.webp')
/** HERO's size, for the share image's width and height (Open Graph). */
export const HERO_SIZE = { width: 1920, height: 1440 } as const
/** What HERO shows, for the share image's alt text. */
export const HERO_ALT = 'The first pool and waterfall at Damajagua, near Puerto Plata, Dominican Republic.'
/**
 * The home hero's film (Dec 12 2026; owner, Dec 11: "I need a better more award winning hero video, can you use these
 * and some clips from the youtube video? I need everything to be award winning"). Five shots of what we sell,
 * alternating calm and action, 0.5 s crossfades, 16.0 s, 24 fps, no sound: Puerto Plata and its bay from the top of
 * Mount Isabel de Torres (Adobe Stock), a guest's jump into the big pool at Damajagua (Lasanc's own film, 2x slow
 * motion), Cayo Arena (Adobe Stock), a slide down the rock slide at Damajagua (Lasanc's, 2x slow motion), then Umbrella
 * Street in Puerto Plata, looking up at its rainbow umbrellas against the sky (Lasanc's city film, 2x slow motion).
 * On a desktop the action is kept clear of the headline on the left. Lasanc's three shots put the files under
 * public/media/partners/hero, held by the deploy guard until Lasanc agrees in writing, like its tour clips; every file,
 * its sources and their seconds are in lib/partner-media.json (`hero`). The fifth shot since the evening of Dec 12
 * (owner: "I do not like this clip int he hero, use a different one"): until then the coast, a reef and a palm-lined
 * beach over a resort's roofs (the owner's Pixabay pick 202393), in the puerto-plata-* files. Until Dec 12 the hero was
 * three Pixabay shots of the seafront (the Malecón, the San Felipe park, the surf), 13.4 s.
 * One file per screen size, H.264 with the index first so iOS starts it inline (FeedView.HeroVideo picks by width);
 * phones get an upright 2:3 cut, the shape of their hero box, and its HEVC twin where the browser plays HEVC.
 */
export const HERO_VIDEO_540: string | null = '/media/partners/hero/north-coast-540.mp4'
export const HERO_VIDEO_720: string | null = '/media/partners/hero/north-coast-720.mp4'
export const HERO_VIDEO_1080: string | null = '/media/partners/hero/north-coast-1080.mp4'
export const HERO_VIDEO_PHONE: string | null = '/media/partners/hero/north-coast-phone.mp4'
/** The phone loop in HEVC (hvc1, level 3.1): about two thirds of the H.264 file's bytes at the same look. */
export const HERO_VIDEO_PHONE_HEVC: string | null = '/media/partners/hero/north-coast-phone.hevc.mp4'
/**
 * The hero's still on a phone: the phone loop's first frame, 960x1440 from the source, so nothing swaps scene when the
 * loop starts. FeedView serves it through the optimiser at the width a phone's tall box needs.
 */
export const HERO_POSTER_PHONE: string | null = '/media/partners/hero/north-coast-phone.webp'
/** The desktop still: the montage's first frame (the city and the bay from the summit), 1920x1080, graded as the loop is. */
export const HERO_POSTER = '/media/partners/hero/north-coast.webp'
/**
 * The point the hero's still keeps when its box crops it: the loop's own (FeedView draws the video at
 * 'center 35%'), so the still and the first frame line up when the loop fades in.
 */
export const HERO_POSITION = 'center 35%'

/**
 * The culture section ("The authenticity of local culture."): Umbrella Street in Puerto Plata's old town, the rainbow
 * umbrellas hung over the lane, pink bougainvillea and painted shopfronts, no one in it but two small figures at the
 * left (106's photo 03 from Lasanc's City Tour page, pending Lasanc's permission like its other photos,
 * lib/partner-media.json). Since the evening of Dec 12 2026, the owner's pick ("This image should be the one for the city
 * with the umbrella", then "Use the image with no people inside"): until then it was the Puerto Plata tile's photo, and
 * the tile took the painted house front (Adobe Stock 617908747) that stood here for a few hours on Dec 12. Before that: a
 * cigar roller's hands on a tobacco leaf (Adobe Stock 569701463) for a few hours, until Dec 12 a dancer spreading a skirt
 * in the flag's colours among a crowd of guests, and before Dec 10 a cigar roller from the monkey park's page, blurred at
 * the section's 720 px. For an hour on the evening of Dec 12, on a misreading, the City Tour's guest under a rainbow
 * umbrella; the owner wanted no people here.
 */
export const CULTURE_IMAGE = '/media/partners/lasanc/city-tour/03.webp'
/**
 * The point the culture section's crop keeps. The photo is 1600x1066, wider than every box it fills: 422x320 on a phone,
 * 346x1536 at 768, 461x1050 at 1024, 576x968 at 1280, 648x951 at 1440, 778x841 at 1728 and 864x820 at 1920, the box's
 * right half fading into the navy and its foot into the section. So it always shows the photo's full height, and the
 * centre keeps the lane's vanishing point and its umbrellas left of the fade at every one of those widths; from 768 to
 * 1920 it also leaves out the legs of the figure behind the tree at the left. The file is Lasanc's largest (1600 wide),
 * so on a large Retina screen the band is drawn up to 1.8 times its pixels: a larger original from Lasanc would sharpen it.
 */
export const CULTURE_IMAGE_POSITION = '50% 50%'

/**
 * Pages that set a scene with a photo, chosen for the page rather than named
 * after a place (Jamaica's pages asked for "Negril" or "Ocho Rios", and a
 * renamed place silently broke them). Each `*_ALT` below says what the photo
 * shows, for the pages that describe it.
 */
export const SITE_IMAGES = {
  /** Sign-in and the driver sign-in: the city and the bay from Mount Isabel de Torres. */
  login: L('cable-car', '04.webp'),
  driverLogin: L('cable-car', '04.webp'),
  /** About: the city and the bay from Mount Isabel de Torres, then Umbrella Street. */
  about: L('cable-car', '04.webp'),
  aboutStory: L('city-tour', '03.webp'),
  /** Help, contact and the partner page's top: a waterfall at Damajagua, with the canyon's ladders. */
  help: L('damajagua-city-tour', '14.webp'),
  /** Careers and the partner page: the gazebo in Independencia Central Park. */
  careers: L('city-tour', '10.webp'),
  /** Press: the PUERTO PLATA letters by the sea. */
  press: L('cable-car', '20.webp'),
  blog: L('buggy-per-couples', '13.webp'),
  safety: L('city-tour-zip-line', '03.webp'),
  accessibility: L('monkeys-home', '17.webp'),
} as const

/** What each of those photos shows, for the pages that give it alt text. */
export const SITE_IMAGE_ALT = {
  about: 'Puerto Plata and its bay from Mount Isabel de Torres',
  aboutStory: 'Umbrella Street in Puerto Plata',
  help: 'A waterfall at Damajagua, Puerto Plata',
  careers: 'The gazebo in Independencia Central Park, Puerto Plata',
} as const

/** Place tiles take their photos from lib/popular-cities; none are typed here. */
export const DESTINATIONS: Record<string, string> = {}
