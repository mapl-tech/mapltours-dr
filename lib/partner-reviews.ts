/**
 * What travellers say about the local team that drives our airport rides and runs our tours, from its Google reviews
 * (owner, Dec 12 2026, pasting them: "Here are the reviews for the trasnfer page, feel free to Infinite scroll").
 *
 * The source is docs/partners/lasanc-google-reviews.md, the owner's paste word for word, and
 * tests/unit/partner-reviews.spec.ts finds every quote below in it. Each quote is a run of the review's own words,
 * never edited; a review cut short on the listing ("… More") is quoted only to its last whole sentence. Left out: any
 * review that names the operator (the site never does) or Viator, one about changing a date without fees (our change
 * policy differs), and the reviews with no words. A reviewer shows as a first name and an initial, as on MAPL Tours
 * Jamaica's transfer pages.
 *
 * The rating is the team's own Google listing, said as such ("of our local team"), never as the site's: the site has
 * no listing of its own yet. No quote carries stars of its own, and none is marked up as structured data.
 */

export interface PartnerReview {
  /** The reviewer as the listing names them: the test's key into the source. */
  reviewer: string
  /** As the site shows them: "Andrea C." */
  name: string
  /** The review's own words. */
  quote: string
  /** Google's translation of a review written in Spanish, said under it. */
  translated?: 'Spanish'
  /**
   * The phrase a skimmer should catch, set heavier on the card: a run of the quote's own words, never edited (the test
   * finds it in the quote). What a ride or a day out is judged on: the pickup, the time kept, the people.
   */
  highlight?: string
}

/**
 * One line of proof under a page's booking button, where the guest decides: a pickup kept to time, in the guest's own
 * words (a run of Andrea C.'s review below, word for word). Her review is of a tour, and the same team drives the
 * rides, so the caption says where it came from (`note`), as MAPL Tours Jamaica's line under its Book button does.
 */
export const PICKUP_QUOTE = {
  reviewer: 'Andrea Chavez',
  name: 'Andrea C.',
  quote: 'He picked us up at the hotel as agreed and brought us back right on time as needed!',
  note: 'on Google, after a tour with our local team',
} as const

/** The listing that day: 5.0 from 41 reviews. */
export const PARTNER_RATING = { score: '5.0', count: 41, readOn: '2026-12-12' } as const

/** The pickup, the punctuality and the drivers first: the transfer pages lead with what a ride is judged on. */
export const PARTNER_REVIEWS: PartnerReview[] = [
  { reviewer: 'Andrea Chavez', name: 'Andrea C.', quote: 'Great tour and Alfredo was THE best tour guide. He picked us up at the hotel as agreed and brought us back right on time as needed!', highlight: 'picked us up at the hotel as agreed and brought us back right on time' },
  { reviewer: 'Tricia Deardorff', name: 'Tricia D.', quote: 'Our drivers met us as we got off the cruise ship and took us to the falls! We had great guides and amazing drivers!', highlight: 'Our drivers met us as we got off the cruise ship' },
  { reviewer: 'Jamele Wiggins', name: 'Jamele W.', quote: "Alfredo S. was AWESOME! He safely took care of us to & from our adventure. Definitely recommend him-he's GREAT!", highlight: 'safely took care of us to & from our adventure' },
  { reviewer: 'Warlyn Henriquez', name: 'Warlyn H.', quote: 'Excellent service, very organized and punctual. The tour was an incredible experience, the guide was very attentive and knowledgeable. I would definitely book with you again. 100% recommended!', translated: 'Spanish', highlight: 'very organized and punctual' },
  { reviewer: 'Blake Deardorff', name: 'Blake D.', quote: 'Great time for all involved! Easy pick up at the port just head out to where the vans are. Great ride to the falls and a exciting trip!', highlight: 'Easy pick up at the port' },
  { reviewer: 'Ana Ventura Javier', name: 'Ana V.', quote: 'Junior was great for our trip in puerto plata, very friendly, kind and very knowledgeable! And is bilingual. Highly recommend always going with him if you need a taxi here for your excursions!!!!', highlight: 'very friendly, kind and very knowledgeable' },
  { reviewer: 'Joanna Prieto', name: 'Joanna P.', quote: 'This experience was a true blessing. From the moment we were picked up directly from our Airbnb we were received by Alfredo who was very professional and attentive and so much fun!!!', highlight: 'picked up directly from our Airbnb' },
  { reviewer: 'Chase Radcliff', name: 'Chase R.', quote: 'Alfredo did an awesome job making sure we had a great time with lots of laughs! Took amazing care and felt like a long time friend! Highly recommend!', highlight: 'felt like a long time friend' },
  { reviewer: 'Mari Erci Stene', name: 'Mari S.', quote: 'Excellent experience! Everything was organized and on time, Alfredo Sánchez was the best guide and the food was delicious.', translated: 'Spanish', highlight: 'Everything was organized and on time' },
  { reviewer: 'Don MacCormack', name: 'Don M.', quote: 'They had such great service and very personable. Our family had a great time with the tours. I would recommend them to anyone.', highlight: 'I would recommend them to anyone' },
  { reviewer: 'Jessica Clarke', name: 'Jessica C.', quote: 'Alfredo is an AMAZING tour guide. He is attentive and tailors the tour to your individual requests.', highlight: 'tailors the tour to your individual requests' },
  { reviewer: 'Elias Kolling', name: 'Elias K.', quote: 'Great experience and Great service. Very helpful and amazing hospitality', highlight: 'amazing hospitality' },
  { reviewer: 'Ian MacCormack', name: 'Ian M.', quote: 'Alfredo & Elvin were AMAZING! Been to a bunch of counties and around the world, and these guys were the best. Next time we visit we will be getting them again! So friendly with the kids.', highlight: 'these guys were the best' },
]
