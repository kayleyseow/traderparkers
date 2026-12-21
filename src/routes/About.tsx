import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import TopNav from '../TopNav'
import Footer from '../Footer'
import StoreChip from '../StoreChip'
import redDotLogo from '../assets/icons/orig_red_dot_tp_logo.png'
import parkerChopsticks from '../assets/parker/p-chopsticks.jpg'
import parkerChopsticks2 from '../assets/parker/p-chopsticks-2.jpeg'
import parkerKBull from '../assets/parker/p-k-bull.jpeg'
import parkerMast from '../assets/parker/p-r-mast.jpeg'
import parkerHike from '../assets/parker/hike-selfie.jpg'
import parkerSunset from '../assets/parker/sunset-selfie.jpg'
import parkerScreenshot from '../assets/parker/p-n-screenshot.jpg'
import parkerPointFive from '../assets/parker/p-point-five.jpg'
import parkerUHike from '../assets/parker/p-u-hike.jpeg'
import parkerUHikeGif from '../assets/parker/p-u-hike.gif'
import parkerMCat from '../assets/parker/p-m-cat.jpeg'
import parkerMPicnic from '../assets/parker/p-m-picnic.jpeg'
import parkerMMom from '../assets/parker/p-m-mom.jpeg'
import parkerMBlur from '../assets/parker/p-m-blur.jpeg'
import parkerASelfie from '../assets/parker/p-a-selfie.jpeg'
import parkerASkate from '../assets/parker/p-a-skate.jpeg'
import parkerAPyramid from '../assets/parker/p-a-pyramid.jpeg'
import parkerANap from '../assets/parker/p-a-nap.jpeg'
import parkerHSummit from '../assets/parker/p-h-summit.jpeg'
import parkerHBeach from '../assets/parker/p-h-beach.jpeg'
import parkerHCar from '../assets/parker/p-h-car.jpeg'
import parkerHMirror from '../assets/parker/p-h-mirror.jpeg'
import parkerHSquad from '../assets/parker/p-h-squad.jpg'
import parkerHHuddle from '../assets/parker/p-h-huddle.jpeg'
import parkerHBridge from '../assets/parker/p-h-bridge.jpg'
import parkerHDorm from '../assets/parker/p-h-dorm.jpg'
import parkerHPit from '../assets/parker/p-h-pit.jpeg'
import parkerHSkyline from '../assets/parker/p-h-skyline.jpeg'
import parkerKSunset from '../assets/parker/p-k-sunset-selfie.jpeg'
import parkerNBeach from '../assets/parker/n-beach.jpg'
import parkerNEnjoyingOutdoors from '../assets/parker/n-enjoying-outdoors.jpg'
import parkerNFinalDayChat from '../assets/parker/n-final-day-chat.jpg'
import parkerNFinalDayPier from '../assets/parker/n-final-day-pier.jpg'
import parkerNFinalDayPiggyStatue from '../assets/parker/n-final-day-piggy-statue.jpg'
import parkerNLastOneline from '../assets/parker/n-last-oneline.jpg'
import parkerNPizzaPizza from '../assets/parker/n-pizza-pizza.jpg'
import parkerNProudChopsticks from '../assets/parker/n-proud-chopsticks.jpg'
import parkerNStickersTraderJoesShopping from '../assets/parker/n-stickers-traderjoes-shopping.jpg'
import parkerNPackageForMe from '../assets/parker/n-package-for-me.jpg'
import parkerNMyCatIsNotMe from '../assets/parker/n-my-cat-is-not-me.png'
import tejaTimesSquareHeart from '../assets/parker/t-p-times-square-heart.jpeg'
import tejaTree from '../assets/parker/t-p-tree.jpeg'
import tejaStairs from '../assets/parker/p-stairs.jpeg'
import tejaTimesSquare from '../assets/parker/t-p-times-square.jpeg'
import tejaSelfie from '../assets/parker/t-p-selfie.jpeg'
import robertPrincess from '../assets/parker/r-princess.jpg'
import robertNothing from '../assets/parker/r-nothing-happening.jpg'
import robertParkerra from '../assets/parker/r-parkerra.jpg'
import { useTitle } from '../useTitle'

const BASE = import.meta.env.BASE_URL

/* Easter-egg playlist behind the red-dot logo on the bazaar-stall awning.
   See BazaarSecret below for the click gestures. CSP allows www.youtube.com
   in frame-src. To add/swap a track: drop in the YouTube video ID (the part
   after `v=` or after `youtu.be/`), plus a friendly title + artist for the
   now-playing chip and an optional `start` offset in seconds. */
type SecretTrack = { id: string; title: string; artist: string; start?: number }
const BAZAAR_SECRET_TRACKS: SecretTrack[] = [
  { id: 'CeA92xqw-QI', title: 'Bags', artist: 'Clairo', start: 6 },
  { id: 'UWhY6kfKEts', title: 'Brazil', artist: 'Declan McKenna', start: 4 },
  { id: '_hLJeGl9wi8', title: 'Money Machine', artist: '100 gecs' },
  { id: 'R_iTpfSCIVk', title: 'Pink Pony Club', artist: 'Chappell Roan' },
  { id: '9YO5ruvFSCU', title: 'stupid horse', artist: '100 gecs' },
]

const ALEXA_GALLERY = [
  {
    src: parkerASelfie,
    alt: 'Friends making heart hands over heart-shaped pancakes',
    frame: 'frames/horizontal-hung.svg',
    aspect: '1178 / 1146',
    inset: { top: '28%', right: '13%', bottom: '12%', left: '13%' },
    grow: 1.028,
  },
  {
    src: parkerASkate,
    alt: 'Skating past a Christmas tree at an outdoor rink',
    frame: 'frames/rococo-oval.svg',
    aspect: '796 / 991',
    inset: { top: '16%', right: '18%', bottom: '15.5%', left: '18%' },
    grow: 0.803,
  },
  {
    src: parkerAPyramid,
    alt: 'Posing in a human pyramid',
    frame: 'frames/crested-square.svg',
    aspect: '840 / 978',
    inset: { top: '17.5%', right: '21.5%', bottom: '21.5%', left: '21.5%' },
    grow: 1.017,
  },
  {
    src: parkerANap,
    alt: 'Napping with fuzzy blankets and plushies',
    frame: 'frames/cartouche.svg',
    aspect: '600 / 506',
    inset: { top: '13%', right: '11%', bottom: '13%', left: '11%' },
    grow: 1.028,
  },
]

// Nick & Camille's reel: one photo per frame, each with its own nameplate.
const NICK_GALLERY: {
  src: string
  alt: string
  frame: string
  aspect: string
  inset: { top: string; right: string; bottom: string; left: string }
  grow: number
  caption: string
  sub: string
  zoom?: number
}[] = [
  {
    src: parkerNBeach,
    alt: 'parker beach photos for breal',
    frame: 'frames/embellished.svg',
    aspect: '1374.36 / 1830.86',
    inset: { top: '12.5%', right: '15.9%', bottom: '12.1%', left: '15%' },
    grow: 0.751,
    zoom: 1.12,
    caption: 'Robert and Parker putting their photo practice to work',
    sub: "Idk about you but I've def started taking WAY more photos cuz of Teja and Xavier. Gotta document the memories!",
  },
  {
    src: parkerNFinalDayPier,
    alt: 'We at the pier gang',
    frame: 'frames/shell-landscape.svg',
    aspect: '927.69 / 627.51',
    inset: { top: '18%', right: '9%', bottom: '10%', left: '9%' },
    grow: 1.478,
    caption: 'Pier vibes',
    sub: "You'll now live in a place that has no piers, +1 for Seattle!",
  },
  {
    src: parkerNEnjoyingOutdoors,
    alt: 'much nature much wow',
    frame: 'frames/garden-trellis.svg',
    aspect: '581.36 / 775.77',
    inset: { top: '15.8%', right: '9.4%', bottom: '11.6%', left: '8.3%' },
    grow: 0.749,
    caption: 'Only enjoying nature the best way we know how',
    sub: 'Much nature, much wow. Much fun, much sun.',
  },
  {
    src: parkerNProudChopsticks,
    alt: 'chopstick enjoyer',
    frame: 'frames/baroque-portrait.svg',
    aspect: '655.34 / 900.33',
    inset: { top: '21.2%', right: '18.6%', bottom: '18%', left: '18.9%' },
    grow: 0.728,
    caption: 'The greatest and proudest chopsticks user I have ever met',
    sub: 'I will never forget the chopstick skills you showcased that day, your terrific skills are only to be outmatched by my sub-5 year old nieces! lol',
  },
  {
    src: parkerNPizzaPizza,
    alt: 'pizza pizza pizza pizza',
    frame: 'frames/cartouche.svg',
    aspect: '600 / 506',
    inset: { top: '13%', right: '11%', bottom: '13%', left: '11%' },
    grow: 1.186,
    caption: 'pizza pizza pizza pizza',
    sub: 'pizza pizza pizza pizza pizza pizza pizza pizza pizza. It actually was pretty good pizza',
  },
  {
    src: parkerNFinalDayChat,
    alt: 'Chatting that last night',
    frame: 'frames/dragonfly-nest.svg',
    aspect: '1272 / 1800',
    inset: { top: '4.7%', right: '7.1%', bottom: '5.4%', left: '7.7%' },
    grow: 0.707,
    caption: 'Late night chats',
    sub: 'The gang that will chat together forever ❤️',
  },
  {
    src: parkerNFinalDayPiggyStatue,
    alt: 'piggy statue say what',
    frame: 'frames/cherub-arch.svg',
    aspect: '622.39 / 792.49',
    inset: { top: '11.1%', right: '15.9%', bottom: '18.1%', left: '13.1%' },
    grow: 0.785,
    caption: "I don't know what this statue was for",
    sub: 'We were so happy with the random piggy photo lmao',
  },
  {
    src: parkerNMyCatIsNotMe,
    alt: 'my cat is not me',
    frame: 'frames/baroque-landscape.svg',
    aspect: '800 / 447',
    inset: { top: '7.5%', right: '2.5%', bottom: '6.5%', left: '2.5%' },
    grow: 1.79,
    caption: "I swear I didn't turn into my cat here",
    sub: 'I always enjoy our chats we have, and I hope we can keep regularly having them to keep up-to-date on our lives together (and keep up-to-date on how the kitties are doing too lol)',
  },
  {
    src: parkerNLastOneline,
    alt: 'public transit for the win',
    frame: 'frames/floral-baroque.svg',
    aspect: '417 / 626',
    inset: { top: '22.6%', right: '21.1%', bottom: '22.1%', left: '22.1%' },
    grow: 0.666,
    caption: 'Last time riding the oneline that summer',
    sub: 'We were trained well by Xavier and Teja to constantly take photos no matter what we\'re doing',
  },
  {
    src: parkerNPackageForMe,
    alt: 'Parker & Co package for Nick',
    frame: 'frames/horizontal-hung.svg',
    aspect: '1178.03 / 1146.41',
    inset: { top: '28%', right: '13%', bottom: '12%', left: '13%' },
    grow: 1.028,
    caption: 'Thanks for getting my stuff back to me! lol',
    sub: "Ol' reliable Parker & Co coming through with getting my prized goods back to me safe and sound!",
  },
  {
    src: parkerNStickersTraderJoesShopping,
    alt: 'Nick and Parker, extra stickers for Nick (post TJs shopping trip)',
    frame: 'frames/florid-portrait.svg',
    aspect: '777.84 / 1188.1',
    inset: { top: '33.6%', right: '21.5%', bottom: '15.5%', left: '22.5%' },
    grow: 0.655,
    caption: "Sticker-ridden Nick w/Parker, post TJ's shopping trip",
    sub: "Our shopping day at TJ's together, and I had plenty of extra stickers I was graciously gifted that day.",
  },
]

// Ordered so the wide landscape frames (summit, huddle) are spaced out, keeping
// 3-4 frames in view per page of the carousel.
const HEMADRI_GALLERY: {
  src: string
  alt: string
  frame: string
  aspect: string
  inset: { top: string; right: string; bottom: string; left: string }
  grow: number
  zoom?: number
  shiftY?: string
}[] = [
  {
    src: parkerHBeach,
    alt: 'Beach selfie at dusk beside a dug-out sand pit',
    frame: 'frames/embellished.svg',
    aspect: '1374 / 1831',
    inset: { top: '12.5%', right: '15.9%', bottom: '12.1%', left: '15%' },
    grow: 0.751,
    zoom: 1.12,
    shiftY: '6%',
  },
  {
    src: parkerHBridge,
    alt: 'Four friends on the Brooklyn Bridge',
    frame: 'frames/lines-ivory.svg',
    aspect: '1123 / 1786',
    inset: { top: '19.5%', right: '14.8%', bottom: '9.5%', left: '14.6%' },
    grow: 0.629,
  },
  {
    src: parkerHMirror,
    alt: "Mirror selfie under a neon you're-really-pretty sign",
    frame: 'frames/cherub-arch-ivory.svg',
    aspect: '622 / 792',
    inset: { top: '11.1%', right: '15.9%', bottom: '18.1%', left: '13.1%' },
    grow: 0.785,
  },
  {
    src: parkerHSummit,
    alt: 'Four friends at a mountain summit overlook',
    frame: 'frames/baroque-landscape.svg',
    aspect: '800 / 447',
    inset: { top: '7.5%', right: '2.5%', bottom: '6.5%', left: '2.5%' },
    grow: 1.79,
    zoom: 0.9,
  },
  {
    src: parkerHCar,
    alt: 'Two friends chatting in a parked car',
    frame: 'frames/baroque-portrait.svg',
    aspect: '655 / 900',
    inset: { top: '21.2%', right: '18.6%', bottom: '18%', left: '18.9%' },
    grow: 0.84,
  },
  {
    src: parkerHSquad,
    alt: 'Close-up group selfie of five friends',
    frame: 'frames/floral-baroque-ivory.svg',
    aspect: '417 / 626',
    inset: { top: '22.6%', right: '21.1%', bottom: '22.1%', left: '22.1%' },
    grow: 0.85,
  },
  {
    src: parkerHHuddle,
    alt: 'Overhead view of three friends in a group hug',
    frame: 'frames/cartouche.svg',
    aspect: '600 / 506',
    inset: { top: '13%', right: '11%', bottom: '13%', left: '11%' },
    grow: 1.186,
  },
  {
    src: parkerHSkyline,
    alt: 'Three friends with the Chicago skyline behind them',
    frame: 'frames/garden-trellis.svg',
    aspect: '581 / 776',
    inset: { top: '15.8%', right: '9.4%', bottom: '11.6%', left: '8.3%' },
    grow: 0.96,
  },
  {
    src: parkerHDorm,
    alt: 'Late-night dorm-room selfie with three friends',
    frame: 'frames/dragonfly-nest-ivory.svg',
    aspect: '1272 / 1800',
    inset: { top: '4.7%', right: '7.1%', bottom: '5.4%', left: '7.7%' },
    grow: 0.707,
  },
  {
    src: parkerHPit,
    alt: 'Two friends sitting inside a deep dug sand pit at the beach',
    frame: 'frames/florid-portrait-ivory.svg',
    aspect: '778 / 1188',
    inset: { top: '33.6%', right: '21.5%', bottom: '15.5%', left: '22.5%' },
    grow: 0.9,
  },
]

export default function About() {
  useTitle(
    'About',
    "The story behind Trader Parker's Bag Bazaar — a birthday-gift archive of Trader Joe's reusable totes, built one design at a time.",
    true,
  )
  return (
    <main className="relative min-h-screen bg-[var(--tj-cream)] text-[var(--tj-ink)] px-6 pt-6 md:pt-8 overflow-hidden">
      <div className="relative z-10 max-w-6xl mx-auto">
        <TopNav />

        <div className="max-w-2xl mx-auto">

        <header className="text-center mb-10">
          <p className="font-[var(--tj-body)] tracking-[0.4em] text-xs uppercase font-semibold border border-[var(--tj-ink)] inline-block px-4 py-1.5 mb-6">
            About
          </p>
          <h1
            className="text-[var(--tj-red)] text-6xl md:text-7xl leading-none"
            style={{ fontFamily: 'var(--tj-script)' }}
          >
            About the Bazaar
          </h1>
          <p className="font-[var(--tj-body)] italic text-base md:text-lg mt-4 max-w-xl mx-auto opacity-75">
            A small museum for a particular kind of grocery-store souvenir.
          </p>
          <div className="mx-auto mt-6 h-px w-32 bg-[var(--tj-ink)]/40" />
        </header>

        {/* Hero ornament. The red-dot logo on the awning is the secret play/stop button. */}
        <div className="flex justify-center mb-12">
          <div className="relative">
            <img
              src={`${BASE}decor/spots/scenes/bazaar-stall.svg`}
              alt=""
              aria-hidden
              className="h-52 md:h-64 w-auto opacity-90 select-none"
            />
            <BazaarSecret />
          </div>
        </div>

        <article className="space-y-12 text-base leading-relaxed font-serif">

          <Section
            label="The tl;dr"
            marginCat={<MarginCat file="spots/cats/cat-dress-color.svg" side="left" mirror tagline="Once upon a tote" />}
          >
            <p>
              <BirthdayGreeting />
            </p>
            <p>
              <FramedPhoto
                frame="frames/rococo-oval.svg"
                aspect="796 / 991"
                inset={{ top: '16%', right: '18%', bottom: '15.5%', left: '18%' }}
                float="right"
                swing
                slides={[
                  {
                    src: parkerKBull,
                    alt: 'Kayley and Parker',
                    zoom: 1.2,
                    caption: (
                      <>
                        By the horns
                        <span className="block not-italic font-[var(--tj-body)] tracking-[0.22em] text-[0.55rem] uppercase opacity-60 mt-1">
                          Apr 2026 · FiDi, NYC
                        </span>
                      </>
                    ),
                  },
                  {
                    src: parkerScreenshot,
                    alt: 'Parker (screenshot)',
                    zoom: 1.2,
                    caption: (
                      <>
                        council of uncs
                        <span className="block not-italic font-[var(--tj-body)] tracking-[0.22em] text-[0.55rem] uppercase opacity-60 mt-1">
                          Sep 2025 · Discord
                        </span>
                      </>
                    ),
                  },
                  {
                    src: parkerPointFive,
                    alt: 'Parker (0.5x)',
                    zoom: 1.2,
                    caption: (
                      <>
                        sorry parker
                        <span className="block not-italic font-[var(--tj-body)] tracking-[0.22em] text-[0.55rem] uppercase opacity-60 mt-1">
                          Apr 2026 · Dumbo, NYC
                        </span>
                      </>
                    ),
                  },
                ]}
              />
              Ahoy! This website started as a way for you to document your growing TJ's bag collection—your bazaar, if I may—but I fear it's turned into something more.
              There was no way of realizing how deep the{' '}
              <InlineLink href="https://www.traderjoes.com">
                Trader Joe's
              </InlineLink>{' '}
              bag archive went. State bags turned into city totes, cities into limited edition releases, limited releases into bags you can't even purchase. In the span of a 
              week, I've learned more about Trader Joe's bags than I'll ever need to and hey, we can confidently say{' '}
              <FootnoteRef n={1}>
                this website hosts{' '}
                <Link
                  to="/encyclopedia"
                  className="underline underline-offset-2 hover:text-[var(--tj-red)]"
                >
                  the world's first (and only!) TJ's tote encyclopedia
                </Link>
              </FootnoteRef>
              . From one trader to another, I hope you love this corner of the internet, and that it stays a small reminder to always get the bag(s).
            </p>
            <p className="text-left italic opacity-75">
              safe travels,
              <br />
              Trader Kayley
            </p>
          </Section>

          <Section
            label="About our Trader"
            marginCat={<MarginCat file="spots/cats/cat-tophat-color.svg" side="right" mirror tagline="Tipping the hat" />}
          >
            <p>
              <FramedPhoto
                frame="frames/horizontal-hung.svg"
                aspect="1178 / 1146"
                inset={{ top: '28%', right: '13%', bottom: '12%', left: '13%' }}
                float="left"
                swing
                slides={[
                  {
                    src: parkerChopsticks,
                    alt: 'Parker with chopsticks',
                    zoom: 1.3,
                    caption: (
                      <>
                        category: chopstick supremacy
                        <span className="block not-italic font-[var(--tj-body)] tracking-[0.22em] text-[0.55rem] uppercase opacity-60 mt-1">
                          Aug 2024 · Intl District
                        </span>
                      </>
                    ),
                  },
                  {
                    src: parkerChopsticks2,
                    alt: 'Parker with chopsticks',
                    zoom: 1.3,
                    shiftY: '14%',
                    caption: (
                      <>
                        level 2 chopsticks
                        <span className="block not-italic font-[var(--tj-body)] tracking-[0.22em] text-[0.55rem] uppercase opacity-60 mt-1">
                          Jun 2026 · San Jose, CA
                        </span>
                      </>
                    ),
                  },
                  {
                    src: parkerMast,
                    alt: 'Parker at Discovery Park',
                    fit: 'contain',
                    zoom: 1.2,
                    caption: (
                      <>
                        serving cunt
                        <span className="block not-italic font-[var(--tj-body)] tracking-[0.22em] text-[0.55rem] uppercase opacity-60 mt-1">
                          Jul 2024 · Discovery Park
                        </span>
                      </>
                    ),
                  },
                  {
                    src: parkerSunset,
                    alt: 'Parker at sunset',
                    fit: 'contain',
                    zoom: 1.1,
                    caption: (
                      <>
                        golden hour
                        <span className="block not-italic font-[var(--tj-body)] tracking-[0.22em] text-[0.55rem] uppercase opacity-60 mt-1">
                          Jul 2024 · Dungeness Spit Trail
                        </span>
                      </>
                    ),
                  },
                  {
                    src: parkerKSunset,
                    alt: 'Parker and Kayley at sunset',
                    zoom: 1.2,
                    caption: (
                      <>
                        touching grass
                        <span className="block not-italic font-[var(--tj-body)] tracking-[0.22em] text-[0.55rem] uppercase opacity-60 mt-1">
                          Jun 2026 · Sierra Vista, SJ
                        </span>
                      </>
                    ),
                  },
                ]}
              />
              Trader Parker is the kind of person who treats every single TJ's run like a minor expedition. While our trader is keen on exploring new releases, 
              she is documented to swear by a staple dinner item, her saving grace:{' '}
              <FootnoteRef n={2}>
                the{' '}
                <InlineLink href="https://www.traderjoes.com/home/products/pdp/organic-red-lentil-sedanini-058259">
                  red lentil pasta
                </InlineLink>
                , for the "protein"
              </FootnoteRef>
              . For breakfast, she's bound to grab a heaping scoop of{' '}
              <InlineLink href="https://www.traderjoes.com/home/products/pdp/nonfat-plain-greek-yogurt-062905">
                nonfat plain greek yogurt
              </InlineLink>
              . And not to forget, although not a TJ's item, she does love her{' '}
              <InlineLink href="https://www.costco.com/p/-/kirkland-signature-protein-bar-variety-pack-212-oz-20-count/100296198">
                cardboard fix
              </InlineLink>
              , also "for the protein." This one's just for snack time, though.
            </p>
            <p>
              The crew vividly remembers after-work Trader Joe's runs
              to <StoreChip storeNumber="137" className="px-[0.5em] py-[0.05em] gap-[0.2em] text-[0.85em]" /> during that one summer in
              Seattle (especially the pre-hike snack runs). Trader Kayley's favorite memory is of them{' '}
              <FootnoteRef n={3}>
                lugging two{' '}
                <InlineLink href="https://www.traderjoes.com/home/products/pdp/purified-water-080802">
                  24-packs of water
                </InlineLink>{' '}
                half an hour back to the apartment
              </FootnoteRef>
              {' '}in preparation for the <FootnoteRef n={4}>(very wild) one-day Olympics trip</FootnoteRef>. What can we say, #worthit & #wesurvived.
            </p>
          </Section>

          <Section label="From the Crew">
            <CrewGate>
            <div className="space-y-8">
              <NickCarousel />
              <div className="space-y-4">
                <p>
                  Happy birthday, Parker! I hope this next year brings you as much joy and fun as you have always brought to others. 
                  I feel incredibly lucky to have met you and our crew, and to have shared so many fun memories together. 
                  There was never a dull moment when we hung out, and I hope every day has been as fulfilling and exciting for you since then!
                  Plenty of adventures had, and plenty of adventures to come. Can't wait to see you again! (You're def on my list of most reliable
                  people I could ever count on)
                </p>
                <p>
                  Thank you for being someone who is always positive. I'm so happy of what you've accomplished since we met, and I hope you keep 
                  crushing life. We will def visit you in your new city, and you'll def have to meet our babies (the cats) sometime. But for now, Happy Birthday
                  and I hope you have a wonderful next year!
                </p>
                <p className="text-left italic opacity-75">
                  - Trader Nick & Camille
                </p>
              </div>
            </div>

            <div className="flex flex-col md:flex-row items-center gap-6 md:gap-8">
              <FramedPhoto
                frame="frames/crested-square.svg"
                aspect="840 / 978"
                inset={{ top: '17.5%', right: '21.5%', bottom: '21.5%', left: '21.5%' }}
                swing
                widthClass="w-[258px] sm:w-[306px]"
                captionClass="-mt-6"
                slides={[
                  {
                    src: tejaTimesSquareHeart,
                    alt: 'Teja and Parker, heart hands in Times Square',
                    caption: (
                      <>
                        queens of hearts
                        <span className="block not-italic font-[var(--tj-body)] tracking-[0.22em] text-[0.55rem] uppercase opacity-60 mt-1">
                          Dec 2025 · Times Square, NYC
                        </span>
                      </>
                    ),
                  },
                  {
                    src: tejaTree,
                    alt: 'Teja and Parker by a tree',
                    zoom: 1.3,
                    shiftY: '-8%',
                    caption: (
                      <>
                        deck the halls
                        <span className="block not-italic font-[var(--tj-body)] tracking-[0.22em] text-[0.55rem] uppercase opacity-60 mt-1">
                          Dec 2025 · Manhattan, NYC
                        </span>
                      </>
                    ),
                  },
                  {
                    src: tejaStairs,
                    alt: 'Parker on the stairs',
                    caption: (
                      <>
                      kinokuniya!
                        <span className="block not-italic font-[var(--tj-body)] tracking-[0.22em] text-[0.55rem] uppercase opacity-60 mt-1">
                          Dec 2025 · Manhattan, NYC
                        </span>
                      </>
                    ),
                  },
                  {
                    src: tejaTimesSquare,
                    alt: 'Teja and Parker in Times Square',
                    zoom: 1.8,
                    shiftY: '-10%',
                    caption: (
                      <>
                        photoshoot with the ads (≧▽≦)
                        <span className="block not-italic font-[var(--tj-body)] tracking-[0.22em] text-[0.55rem] uppercase opacity-60 mt-1">
                          Dec 2025 · Times Square, NYC
                        </span>
                      </>
                    ),
                  },
                  {
                    src: tejaSelfie,
                    alt: 'Teja and Parker selfie',
                    caption: (
                      <>
                        cuties
                        <span className="block not-italic font-[var(--tj-body)] tracking-[0.22em] text-[0.55rem] uppercase opacity-60 mt-1">
                          Dec 2025 · Manhattan, NYC
                        </span>
                      </>
                    ),
                  },
                ]}
              />
              <div className="flex-1 min-w-0 space-y-4">
                <p>
                  Happy Birthday Parker! I started writing this entry with so much to say, but as I write this, I realize the words I come up with feel much too small for someone who means so much &lt;3. Nevertheless, this is my small corner to you.
                     You've always been someone who knew what you wanted and made a plan to get there, and I've always admired that about you! I don’t think I could have become as motivated as I am now without you. You pursue the things you care about (like TJ's) with so much heart and intention.
                     Your enthusiasm and coolness are infectious, and I'm so grateful to be your friend.
                     Miss you so much, and I can't wait to go on more exciting trips with you! &lt;3
                </p>
                <p className="text-left italic opacity-75">
                  - Trader Teja 🌿
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-4 md:block md:space-y-4 md:after:clear-both md:after:block md:after:content-['']">
              <p>Happy Birthday, Parker!!!</p>
              <FramedPhoto
                frame="frames/rococo-oval.svg"
                aspect="991 / 796"
                rotate={90}
                inset={{ top: '16%', right: '13.5%', bottom: '15.5%', left: '13%' }}
                widthClass="order-first w-64 sm:w-80 md:w-80 md:mt-6"
                float="right"
                floatAt="md"
                swing
                slides={[
                  {
                    src: parkerUHike,
                    alt: 'Parker and Uma on a hike',
                    fit: 'contain',
                    caption: (
                      <>
                        summit about us
                        <span className="block not-italic font-[var(--tj-body)] tracking-[0.22em] text-[0.55rem] uppercase opacity-60 mt-1">
                          Jul 2024 · Deer Park Trail, WA
                        </span>
                      </>
                    ),
                  },
                  {
                    src: parkerUHikeGif,
                    alt: 'Parker and Uma on a hike (animated)',
                    fit: 'contain',
                    caption: (
                      <>
                        peak company
                        <span className="block not-italic font-[var(--tj-body)] tracking-[0.22em] text-[0.55rem] uppercase opacity-60 mt-1">
                          Jul 2024 · Deer Park Trail, WA
                        </span>
                      </>
                    ),
                  },
                  {
                    src: parkerHike,
                    alt: 'Parker on the way to a hike, in the car',
                    fit: 'contain',
                    zoom: 0.95,
                    caption: (
                      <>
                        passenger princesses
                        <span className="block not-italic font-[var(--tj-body)] tracking-[0.22em] text-[0.55rem] uppercase opacity-60 mt-1">
                          Jun 2024 · otw 2 Lake 22
                        </span>
                      </>
                    ),
                  },
                ]}
              />
              <p>
                It's wild to think that we met through the Bits of Good dev
                bootcamp. Back then we were both just figuring things out, and
                somehow that turned into Seattle internships, weekend hikes,
                late-night conversations, and an Among Us birthday cake.
              </p>
              <p>
                Some of my favorite memories with you are honestly the simple
                ones- walking along the piers when you first got to Seattle,
                spending weekends exploring trails, and all the random
                conversations we've had. You're one of those people who's just
                easy to spend time with, and I've always appreciated that.
              </p>
              <p className="clear-both">
                I've also always admired how thoughtful and genuine you are.
                You care about the people around you, show up for your friends,
                and have a way of making people feel comfortable and included.
                You hold our hands when we don't know how to ice skate :))
              </p>
              <p>
                I'm really glad our paths crossed. It's been fun getting to
                know you, and seeing all the things you've accomplished. I hope
                this year brings plenty of happiness, new adventures, new tote
                bags, and lots of reasons to celebrate. Miss you, and looking
                forward to the next time we get to hang out!
              </p>
              <p className="text-left italic opacity-75">
                - Trader Uma
              </p>
            </div>

            <div className="flex flex-col md:flex-row items-center gap-6 md:gap-12">
              {/* Placeholder frame for Robert — add `src` / `alt` / `caption` when his photo arrives. */}
              <FramedPhoto
                frame="frames/shell-landscape.svg"
                aspect="500 / 350"
                inset={{ top: '18%', right: '9%', bottom: '10%', left: '9%' }}
                swing
                widthClass="w-72 sm:w-[360px]"
                slides={[
                  {
                    src: robertPrincess,
                    alt: 'Parker princess carrying Robert',
                    caption: (
                      <>
                        prince charming
                        <span className="block not-italic font-[var(--tj-body)] tracking-[0.22em] text-[0.55rem] uppercase opacity-60 mt-1">
                          Jul 2024 · Alki Beach, WA
                        </span>
                      </>
                    ),
                  },
                  {
                    src: robertNothing,
                    alt: 'Midnight breakfast with Parker!',
                    caption: (
                      <>
                        nothing happening
                        <span className="block not-italic font-[var(--tj-body)] tracking-[0.22em] text-[0.55rem] uppercase opacity-60 mt-1">
                          Dec 2024 · Brittain?, GA (Stucen)
                        </span>
                      </>
                    ),
                  },
                  {
                    src: robertParkerra,
                    alt: 'Parker and Emily holding the Among Us graduation cake',
                    caption: (
                      <>
                        parkerra
                        <span className="block not-italic font-[var(--tj-body)] tracking-[0.22em] text-[0.55rem] uppercase opacity-60 mt-1">
                          Dec 2024 · Whistler, GA
                        </span>
                      </>
                    ),
                  },
                ]}
              />
              <div className="flex-1 min-w-0 space-y-4">
                <p>Happy birthday Parker!</p>
                <p>
                I'm so glad that I decided to go to the Olympic Sculpture Park meetup forever and a half ago and ended up meeting you. I love how it's always fun to hang out with you! You've got a way of making people feel relaxed; perhaps it's how you seem to have sage advice for so many things.
                </p>
                <p>
                  I hope this 23<sup>rd</sup> year brings you joy and success. I've gotta visit some time!
                </p>
                <p className="text-left italic opacity-75">
                  - Trader Robert
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-4 md:block md:space-y-4 md:after:clear-both md:after:block md:after:content-['']">
              <p>Happy Birthday My One and True Catgirl!</p>
              <p>
                I have no idea what string of fate pulled us together, but every
                day I thank my lucky stars we sat together on that bus on day 1
                (it's always day 1).
              </p>
              <FramedPhoto
                frame="frames/horizontal-hung.svg"
                aspect="1178 / 1146"
                inset={{ top: '28%', right: '13%', bottom: '12%', left: '13%' }}
                widthClass="order-first w-64 sm:w-80 md:w-80 md:mt-6"
                float="right"
                floatAt="md"
                swing
                slides={[
                  {
                    src: parkerMCat,
                    alt: 'Madhu and Parker, Parker wearing cat ears',
                    caption: <>nya</>,
                  },
                  {
                    src: parkerMPicnic,
                    alt: 'Madhu and Parker at a park picnic',
                    caption: <>thanks for listening</>,
                  },
                  {
                    src: parkerMBlur,
                    alt: 'Blurry candid of Parker, Madhu, and a friend',
                    caption: <>outer wilds</>,
                  },
                  {
                    src: parkerMMom,
                    alt: 'Parker curled up on the couch at home',
                    caption: <>ur mom *lipbite* lmao</>,
                  },
                ]}
              />
              <p>
                There are so many moments with you that I'm grateful I got to
                share: you've eaten my terrible pasta, run to the pharmacy for me
                when I thought I was dying, given me your bed in a tiny tiny
                house, let me pet your cat(s), studied with me, suffered with me,
                explored with me, built an app (or two) with me... watched great
                horrors (the boys) with me, shared cheese with me, made me feel
                like I always had someone caring for and watching out for me,
                given me great advice, locked toes with me (ok idk if this one
                has actually happened but a girl can dream).
              </p>
              <p className="clear-both">
                It's been a lovely almost 6 years knowing you (holy shit wtf 6
                years?? we should celebrate our anniversary), and I'm looking
                forward to the adventures we're going to share over the next 100
                years at least.
              </p>
              <p>
                Also at some point I will convince you to join my friends and
                family commune.
              </p>
              <p>
                I have no doubt you're going to make the world a better place,
                and I can't wait to see what we do together. You're amazing and I
                love you.
              </p>
              <p className="text-left italic opacity-75">
                - Trader Madhu
              </p>
            </div>

            <div className="space-y-5">
              <div className="text-center">
                <div
                  className="inline-block border-4 border-double border-[var(--tj-cream)]/40 overflow-hidden shadow-[0_2px_0_rgba(42,31,20,0.20),0_8px_16px_-8px_rgba(42,31,20,0.35)]"
                  style={{ backgroundColor: '#1c2640' }}
                >
                  <div className="bg-[var(--tj-cream)] border-b-4 border-double border-[var(--tj-ink)]/30 px-5 py-2">
                    <p className="font-serif tracking-[0.08em] text-sm md:text-base text-[var(--tj-red)]">
                      Trader Alexa's Archive
                    </p>
                  </div>
                  <div className="px-5 py-2">
                    <p className="font-serif italic text-xs md:text-sm text-center text-[var(--tj-cream)]/70">
                      a portrait gallery
                    </p>
                  </div>
                </div>
              </div>
              <AlexaGallery />
            </div>

            <div className="space-y-5">
              <div className="text-center">
                <div
                  className="inline-block border-4 border-double border-[var(--tj-cream)]/40 overflow-hidden shadow-[0_2px_0_rgba(42,31,20,0.20),0_8px_16px_-8px_rgba(42,31,20,0.35)]"
                  style={{ backgroundColor: '#1c2640' }}
                >
                  <div className="bg-[var(--tj-cream)] border-b-4 border-double border-[var(--tj-ink)]/30 px-5 py-2">
                    <p className="font-serif tracking-[0.08em] text-sm md:text-base text-[var(--tj-red)]">
                      Trader Hemadri's Heirlooms
                    </p>
                  </div>
                  <div className="px-5 py-2">
                    <p className="font-serif italic text-xs md:text-sm text-center text-[var(--tj-cream)]/70">
                      ten frames, one favorite person
                    </p>
                  </div>
                </div>
              </div>
              <HemadriCarousel />
            </div>
            </CrewGate>
          </Section>

          <Section
            label="Under the Hood"
            marginCat={<MarginCat file="icons/magnifying-glass.svg" side="right" mirror tagline="Mind the seams" tilt={20} />}
          >
            <SubSection label="Tech Stack">
              <ul className="space-y-3 list-none p-0 pl-6">
                <CreditRow
                  title="Built With"
                  detail={
                    <>
                      <InlineLink href="https://react.dev">React</InlineLink>
                      ,{' '}
                      <InlineLink href="https://reactrouter.com">
                        React Router
                      </InlineLink>
                      ,{' '}
                      <InlineLink href="https://vite.dev">Vite</InlineLink>
                      ,{' '}
                      <InlineLink href="https://www.typescriptlang.org">
                        TypeScript
                      </InlineLink>
                      ,{' '}
                      <InlineLink href="https://tailwindcss.com">
                        Tailwind
                      </InlineLink>
                    </>
                  }
                />
                <CreditRow
                  title="Backend"
                  detail={
                    <>
                      admin and suggestions handled by a{' '}
                      <InlineLink href="https://workers.cloudflare.com">
                        Cloudflare Worker
                      </InlineLink>{' '}
                      committing to GitHub via the{' '}
                      <InlineLink href="https://docs.github.com/en/rest/git">
                        Git Data API
                      </InlineLink>
                      , with{' '}
                      <InlineLink href="https://www.cloudflare.com/products/turnstile/">
                        Turnstile
                      </InlineLink>{' '}
                      for captcha
                    </>
                  }
                />
                <CreditRow
                  title="Deployment"
                  detail={
                    <>
                      auto-deployed via{' '}
                      <InlineLink href="https://github.com/features/actions">
                        GitHub Actions
                      </InlineLink>{' '}
                      on every push to main, hosted on{' '}
                      <InlineLink href="https://pages.github.com">
                        GitHub Pages
                      </InlineLink>
                    </>
                  }
                />
                <CreditRow
                  title="Pic Processing"
                  detail={
                    <>
                      HEIC conversion via{' '}
                      <InlineLink href="https://www.npmjs.com/package/heic-convert">
                        heic-convert
                      </InlineLink>
                      , background removal via{' '}
                      <InlineLink href="https://github.com/imgly/background-removal-node">
                        @imgly/background-removal-node
                      </InlineLink>
                      , image resizing via{' '}
                      <InlineLink href="https://sharp.pixelplumbing.com">
                        sharp
                      </InlineLink>
                        , perspective straightening via{' '}
                        <InlineLink href="https://opencv.org">OpenCV</InlineLink>
                    </>
                  }
                />
                <CreditRow
                  title="Maps"
                  detail={
                    <>
                      state shapes from{' '}
                      <InlineLink href="https://github.com/topojson/us-atlas">
                        us-atlas
                      </InlineLink>
                      , drawn with{' '}
                      <InlineLink href="https://d3js.org/d3-geo">d3-geo</InlineLink>
                      {' '}and{' '}
                      <InlineLink href="https://github.com/topojson/topojson-client">
                        topojson
                      </InlineLink>
                      ; the Coast to Coast banner traced with{' '}
                      <InlineLink href="https://potrace.sourceforge.net">
                        Potrace
                      </InlineLink>{' '}
                      and lettered with{' '}
                      <InlineLink href="https://opentype.js.org">
                        opentype.js
                      </InlineLink>
                    </>
                  }
                />
                <CreditRow
                  title="Source Code"
                  detail={
                    <InlineLink href="https://github.com/kayleyseow/traderparkers">
                      github.com/kayleyseow/traderparkers
                    </InlineLink>
                  }
                />
              </ul>
            </SubSection>
            <SubSection label="The Archive">
            <p>
              The archive holds 90 entries: 43 state bags, 33 specials, 14
              standards. There is no single source for any of this. It
              started as a hunt for a bag in every state with a
              Trader Joe's, one painstaking search at a time,
              cross-referenced against the{' '}
              <FootnoteRef n={5}>
                Trader Joe's Bag Swap Group's community checklist
              </FootnoteRef>
              {' '}(March 2023, 63 polypropylene bags),
              with the special-edition releases stitched in by hand. More than 500 reference photos were dug up from{' '}
              <InlineLink href="https://www.reddit.com/r/traderjoes">
                Reddit
              </InlineLink>
              ,{' '}
              <InlineLink href="https://poshmark.com">Poshmark</InlineLink>
              ,{' '}
                <InlineLink href="https://www.mercari.com">Mercari</InlineLink>
              ,{' '}
              <InlineLink href="https://www.etsy.com">Etsy</InlineLink>,{' '}
              <InlineLink href="https://www.amazon.com">Amazon</InlineLink>
              ,{' '}
              <InlineLink href="https://www.ebay.com">eBay</InlineLink>
              , and{' '}
                <InlineLink href="https://www.greetingsfromthepast.com">
                  Greetings From The Past
                </InlineLink>
              , mostly one at a time. The 43 state bags came first, done
              by hand over one long night: find each listing, download
              the photos, knock out the background in Adobe Illustrator,
              crop, rotate, then bundle and label everything into
              folders, one bag at a time. That night is what prompted
              the{' '}
              <InlineLink href="https://github.com/kayleyseow/traderparkers/blob/main/scripts/scrape-poshmark.mjs">
                Poshmark scraper
              </InlineLink>
              , which took over most of the haul for the special and
              standard bags. Poshmark specifically, because sellers
              there reliably upload front, back, left, right, and bottom
              shots of each bag, which is exactly the multi-angle
              structure the archive uses. In hindsight, a proper
              general-purpose scraper would have turned many long nights
              into one afternoon. The harder half is still figuring out
              what to look for in the first place. The one shortcut
              throughout was Claude, which could read each photo and
              describe what it saw, so writing every caption and blurb
              didn't end up taking twice as long.
            </p>
            <p>
              The history sections and release dates are their own
              detective work. A listing's date, a blog post that caught a
              bag new on the shelf, a news roundup, an old capture on the{' '}
              <InlineLink href="https://web.archive.org">Wayback Machine</InlineLink>
              : each one gets checked against the photos before it makes
              it onto a page, and every claim links back to where it came
              from.
            </p>
            </SubSection>
            <SubSection
              label="The Pipeline"
              marginCat={<MarginCat file="spots/cats/cat-lake.jpg" side="left" tagline="Off the clock" widthClass="w-44" offsetClass="-left-56" />}
            >
            <p>
              Each bag photo runs through a small pipeline before it
              lands on the page. iPhone shots come in as{' '}
              <InlineLink href="https://en.wikipedia.org/wiki/High_Efficiency_Image_File_Format">
                HEIC
              </InlineLink>
              , as Apple just LOVES being special, and get converted to
              JPEG via{' '}
              <InlineLink href="https://www.npmjs.com/package/heic-convert">
                heic-convert
              </InlineLink>
              . Backgrounds are then knocked out with{' '}
              <InlineLink href="https://github.com/imgly/background-removal-node">
                @imgly's background-removal-node
              </InlineLink>
              , and{' '}
              <InlineLink href="https://sharp.pixelplumbing.com">
                sharp
              </InlineLink>{' '}
              resizes everything to a consistent width. The background
              removal is genuinely good, but it stumbles when the bag is
              close in color to whatever it was shot against, or when
              there is a lot going on in the shot; those photos get
              pulled aside and cleaned, cropped, and rotated by hand
              instead.
            </p>
            <p>
              We must insist on nothing less than perfection for Trader
              Parker. Bags photographed at an angle get flattened the way
              a document scanner flattens a page: the four corners of the
              printed face are pinned and pulled square with a single
              perspective warp in one pass on{' '}
              <InlineLink href="https://opencv.org">OpenCV</InlineLink>
              . Every photo is then cropped tight with the same small
              margin, the gallery cards get a standard face-only crop, and
              each state bag is shrunk down into a sticker for the map,
              for whimsy, delight, and joy.
            </p>
            <p>
              On top of that goes a vintage engraved frame from{' '}
              <InlineLink href="https://thegraphicsfairy.com">
                The Graphics Fairy
              </InlineLink>
              . Each entry can carry multiple angles (back, left,
              right), so a single bag is often a small folder of shots.
              Frames are picked round-robin from a pool whose aspect
              matches the photo, so landscape shots land on landscape
              frames and no single frame gets reused too often. A
              handful of bags have manual overrides where the auto-pick
              didn't quite fit. Half of that pipeline is automated; the
              other half (deciding which shots are good, nudging a frame
              inset that's off by two percent) is painstaking, and a
              unified culler-cleaner-fitter would have saved most of it.
            </p>
            </SubSection>
            <SubSection label="The Backend">
            <p>
              Cat's out of the bag: there is no database.
            </p>
            <p>
              Admin edits and Suggest-a-bag
              submissions go through a small{' '}
              <InlineLink href="https://workers.cloudflare.com">
                Cloudflare Worker
              </InlineLink>{' '}
              that commits straight to the{' '}
              <InlineLink href="https://github.com/kayleyseow/traderparkers">
                GitHub repo
              </InlineLink>{' '}
              via the{' '}
              <InlineLink href="https://docs.github.com/en/rest/git">
                Git Data API
              </InlineLink>
              , so each submission lands as a single atomic commit even
              when it touches multiple files. Every bag, every edit,
              every suggestion is a git commit. (This is enough to make any seasoned developer shed a few tears, I know.){' '}
              <InlineLink href="https://www.cloudflare.com/products/turnstile/">
                Turnstile
              </InlineLink>{' '}
              sits in front of the Suggest form to keep the bots out.
              The whole thing works because the site is small and
              slow-moving. It would not scale to anything bigger; it is,
              plainly, a weekend's worth of architectural choices.
            </p>
            </SubSection>
            <SubSection label="The Polish">
            <p>
              Accessibility was not an afterthought. Every flourish on
              the site (confetti bursts, swinging frames, cat fade-ins,
              hover wiggles, polaroid lifts) respects{' '}
              <InlineLink href="https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion">
                prefers-reduced-motion
              </InlineLink>
              , so if your system asks for less motion, the animations
              soften or sit still entirely. Hover-driven effects are
              switched off on touch screens so they never fire on a
              stray tap. The decorative art is hidden from screen
              readers while every real control keeps a plain-text label,
              headings and landmarks are properly structured, anchor
              links land clear of the sticky nav, and every interactive
              piece (the hidden ones included) works from the keyboard
              with Enter and Space.
            </p>
            <details className="group">
              <summary className="cursor-pointer list-none font-[var(--tj-body)] tracking-[0.18em] text-[0.7rem] uppercase opacity-75 hover:opacity-100 hover:text-[var(--tj-red)] transition-opacity">
                psst, a few things worth finding [click me!]
              </summary>
              <p className="mt-3">
                On this page, hover the birthday greeting up top, brush
                the hung photos and click through each gallery, give 
                the red dot on the bazaar's awning a tap (1 for 
                play/pause, 2 for fast forward, 3 to go back—yk the drill)
                and slow down near the cats in the margins. Around the rest
                of the site, decline the welcome on the landing page and 
                hover the figures tucked into the encyclopedia gallery's margins.
              </p>
            </details>
            <p>
              In sum: a one-line idea ("document Parker's growing tote
              collection") quietly outgrew itself into a fully cataloged,
              version-controlled, captcha-protected weekend obsession.
              <FootnoteRef n={6}>What was meant to be a birthday card became an encyclopedia engine.</FootnoteRef>
            </p>
            </SubSection>
          </Section>

          <Section label="Credits & Thanks">
            <ul className="space-y-3 list-none p-0">
              <CreditRow
                title="Fonts"
                detail={
                  <>
                    script by{' '}
                    <InlineLink href="https://www.fontspace.com/fontopia">
                      Fontopia
                    </InlineLink>{' '}
                    (
                    <InlineLink href="https://creativecommons.org/licenses/by-nc/4.0/">
                      CC BY-NC
                    </InlineLink>
                    ) via{' '}
                    <InlineLink href="https://www.fontspace.com/trader-joes-font-f34830">
                      Fontspace
                    </InlineLink>
                    {' · '}body{' '}
                    <InlineLink href="https://fonts.google.com/specimen/Source+Serif+4">
                      Source Serif 4
                    </InlineLink>{' '}
                    by{' '}
                    <InlineLink href="https://github.com/adobe-fonts/source-serif">
                      Adobe
                    </InlineLink>{' '}
                    (
                    <InlineLink href="https://openfontlicense.org">
                      OFL
                    </InlineLink>
                    )
                  </>
                }
              />
              <CreditRow
                title="Vintage Illustrations"
                detail={
                  <>
                    public-domain engravings from{' '}
                    <InlineLink href="https://thegraphicsfairy.com">
                      The Graphics Fairy
                    </InlineLink>
                  </>
                }
              />
              <CreditRow
                title="Reference Photos"
                detail={
                  <>
                    sourced from the Trader Joe's collector community across{' '}
                    <InlineLink href="https://poshmark.com">Poshmark</InlineLink>
                    ,{' '}
                    <InlineLink href="https://www.mercari.com">Mercari</InlineLink>
                    ,{' '}
                    <InlineLink href="https://www.etsy.com">Etsy</InlineLink>
                    ,{' '}
                    <InlineLink href="https://www.amazon.com">Amazon</InlineLink>
                    ,{' '}
                    <InlineLink href="https://www.ebay.com">eBay</InlineLink>
                    ,{' '}
                      <InlineLink href="https://www.greetingsfromthepast.com">
                        Greetings From The Past
                      </InlineLink>
                    ,{' '}
                    <InlineLink href="https://www.reddit.com/r/traderjoes">
                      r/traderjoes
                    </InlineLink>
                      , and Trader Joe's own product pages; every photo is
                      credited on its bag's page
                  </>
                }
              />
              <CreditRow
                title="Bag Histories"
                detail={
                  <>
                    pieced together from dated listings, collector blogs,
                    news coverage (Tasting Table, The Takeout, Chowhound,
                    Southern Living and more), and the{' '}
                    <InlineLink href="https://web.archive.org">
                      Internet Archive
                    </InlineLink>
                    ; sources are linked under each bag
                  </>
                }
              />
              <CreditRow
                title="Map"
                detail={
                  <>
                    state shapes from{' '}
                    <InlineLink href="https://github.com/topojson/us-atlas">
                      us-atlas
                    </InlineLink>{' '}
                    (
                    <InlineLink href="https://github.com/topojson/us-atlas?tab=ISC-1-ov-file">
                      ISC
                    </InlineLink>
                    ), built from U.S. Census Bureau boundaries
                  </>
                }
              />
              <CreditRow
                title="Poly Bag Inventory"
                detail={
                  <>
                    cross-referenced against the Trader Joe's Bag Swap
                    Group's community checklist
                    <FootnoteRef n={5} repeat /> of 63 polypropylene bags
                    (March 2023 revision)
                  </>
                }
              />
              <CreditRow
                title="Store Locations"
                detail={
                  <>
                    scraped from{' '}
                    <InlineLink href="https://locations.traderjoes.com">
                      locations.traderjoes.com
                    </InlineLink>{' '}
                    (thanks for the clean sitemap)
                  </>
                }
              />
            </ul>
          </Section>

          <Section
            label="Notes"
            marginCat={
              <>
                <MarginCat file="spots/cats/cat-red-umbrella-color.svg" side="left" tagline="Just in case" topClass="-top-[24rem]" />
                <MarginCat file="spots/cats/cat-tux-color.svg" side="right" tagline="Much obliged" />
              </>
            }
          >
            <p className="italic">
              Trader Joe's, the wordmark, and the visual style being lovingly
              imitated here all belong to Trader Joe's Company. This site is a
              personal, non-commercial fan project, made for their biggest fan.
            </p>
            <ol className="list-none p-0 m-0 mt-6 pt-4 border-t border-[var(--tj-ink)]/20 text-xs space-y-2 opacity-75">
              <Footnote n={1}>
                As far as we can tell. If a more thorough one exists, please
                point us at it!
              </Footnote>
              <Footnote n={2}>
                Yes, the box really does say "protein." Trader Kayley tried it once with{' '}
                <InlineLink href="https://www.traderjoes.com/home/products/pdp/organic-vodka-sauce-059975">
                vodka sauce
                </InlineLink>{' '}
                but found out she did not share the same love of it. She sticks to{' '}
                <InlineLink href="https://www.traderjoes.com/home/products/pdp/italian-fusilli-009295">
                  regular pasta
                </InlineLink>{' '}
                now.
              </Footnote>
              <Footnote n={3}>
                Bad enough that our valiant traders took the 31 bus one stop down Roosevelt Way.
              </Footnote>
              <Footnote n={4}>
                See the "golden hour" slide on the frame above (
                <InlineLink href="https://www.fws.gov/apps/carp/rivers/refuge/dungeness/visit-us/activities">
                  Dungeness Spit Trail
                </InlineLink>
                , lighthouse, Port Angeles, WA). It was taken at the end of the Olympics
                daytrip. Taken at sunset, pre-lighthouse.
              </Footnote>
              <Footnote n={5}>
                Per the{' '}
                <InlineLink href="https://www.facebook.com/groups/1718013795118071/">
                  Trader Joe's Bag Swap Group
                </InlineLink>
                's pinned community{' '}
                <InlineLink href={`${BASE}bags/poly-bag-list.webp`}>
                  checklist
                </InlineLink>{' '}
                (private Facebook group, March 2023 revision).
              </Footnote>
              <Footnote n={6}>
                Trader Kayley regrets nothing.
              </Footnote>
            </ol>
          </Section>
        </article>

        </div>
      </div>
      <Footer />
    </main>
  )
}

function Section({
  label,
  marginCat,
  children,
}: {
  label: string
  marginCat?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <section className="relative flow-root">
      {marginCat}
      <h2 className="clear-both font-[var(--tj-body)] tracking-[0.3em] text-[0.7rem] uppercase mb-4 flex items-center gap-3 before:content-[''] before:h-px before:flex-1 before:bg-[var(--tj-ink)]/30 after:content-[''] after:h-px after:flex-1 after:bg-[var(--tj-ink)]/30">
        {label}
      </h2>
      <div className="space-y-4">{children}</div>
    </section>
  )
}

function SubSection({
  label,
  marginCat,
  children,
}: {
  label: string
  marginCat?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <div className="relative">
      {marginCat}
      <h3 className="font-[var(--tj-body)] tracking-[0.25em] text-[0.65rem] uppercase opacity-75 mb-3 text-left">
        {label}
      </h3>
      <div className="space-y-4">{children}</div>
    </div>
  )
}

function MarginCat({
  file,
  side,
  mirror = false,
  tagline,
  tilt = 0,
  topClass = 'top-0',
  widthClass = 'w-32',
  offsetClass,
}: {
  file: string
  side: 'left' | 'right'
  mirror?: boolean
  tagline?: string
  /** Extra rotation in degrees. Positive = clockwise. */
  tilt?: number
  /** Tailwind top-* class to override the default `top-0` anchor (e.g. `-top-20` to lift). */
  topClass?: string
  widthClass?: string
  offsetClass?: string
}) {
  const sideClass = offsetClass ?? (side === 'left' ? '-left-44' : '-right-44')
  const defaultFlip = side === 'left'
  const flip = mirror ? !defaultFlip : defaultFlip
  const transformParts = [
    flip ? 'scaleX(-1)' : '',
    tilt ? `rotate(${tilt}deg)` : '',
  ].filter(Boolean)
  return (
    <aside
      aria-hidden
      className={`group hidden xl:block absolute ${sideClass} ${topClass} ${widthClass} select-none`}
    >
      <img
        src={`${BASE}decor/${file}`}
        alt=""
        className="w-full h-auto opacity-60 group-hover:opacity-100 transition-opacity duration-300"
        style={transformParts.length ? { transform: transformParts.join(' ') } : undefined}
      />
      {tagline && (
        <div
          className={`mt-3 flex items-center gap-1.5 ${
            side === 'left' ? 'justify-start' : 'justify-end flex-row-reverse'
          } opacity-0 group-hover:opacity-100 transition-opacity duration-500`}
        >
          <span className="h-px w-0 group-hover:w-4 bg-[var(--tj-ink)]/60 shrink-0 transition-[width] duration-500" />
          <span className="font-[var(--tj-body)] tracking-[0.18em] text-[0.55rem] uppercase whitespace-nowrap opacity-80">
            {tagline}
          </span>
        </div>
      )}
    </aside>
  )
}

function CreditRow({ title, detail }: { title: string; detail: React.ReactNode }) {
  return (
    <li className="flex items-baseline gap-2.5">
      <img
        src={`${BASE}decor/icons/finger-point-right.svg`}
        alt=""
        aria-hidden
        className="h-3 w-auto shrink-0 opacity-50 translate-y-[0.05em]"
      />
      <span className="font-[var(--tj-body)] tracking-[0.2em] text-[0.65rem] uppercase shrink-0 opacity-75">
        {title}
      </span>
      <span className="text-sm">{detail}</span>
    </li>
  )
}

/* Photo with a vintage frame overlay. Mirrors the pantry's framing pattern:
   photo sits behind the frame, inset to fit the frame's hollow center, and
   the frame SVG hangs over the top so its edges can extend decoratively. */
type FramedPhotoSlide = {
  src: string
  alt: string
  caption?: React.ReactNode
  /** CSS scale multiplier applied to this slide's image (1.0 = no zoom).
      Useful when a photo needs to be cropped tighter inside the frame. */
  zoom?: number
  /** Vertical shift for the photo inside its inset (e.g. '-10%' to shift up).
      Pairs with zoom > 1 to re-center the visible crop. */
  shiftY?: string
  /** 'cover' (default) crops to fill the frame's window; 'contain' shows
      the whole photo with kraft-colored letterboxing when aspects differ. */
  fit?: 'cover' | 'contain'
  /** Optional per-slide frame override (e.g. portrait vs landscape).
      Defaults to the component-level `frame`. `aspect` and `inset` must
      be passed alongside `frame` since each SVG has its own window. */
  frame?: string
  aspect?: string
  inset?: { top: string; right: string; bottom: string; left: string }
  /** Frame rotation in degrees, paired with a swapped `aspect` (e.g. a
      portrait oval turned 90° to hold a landscape photo). */
  rotate?: 0 | 90 | 180 | 270
}

/** Frame-image style for a given rotation. 0° fills the box directly; 90/270
    swap dimensions via container units so the rotated SVG still fills, which
    requires `containerType: 'size'` on the wrapping span. */
function frameRotateStyle(rotate: 0 | 90 | 180 | 270): React.CSSProperties {
  if (rotate === 90 || rotate === 270) {
    return {
      top: '50%',
      left: '50%',
      width: '100cqh',
      height: '100cqw',
      transform: `translate(-50%, -50%) rotate(${rotate}deg)`,
    }
  }
  return {
    inset: 0,
    width: '100%',
    height: '100%',
    transform: rotate === 180 ? 'rotate(180deg)' : undefined,
  }
}

function FramedPhoto({
  src,
  alt,
  frame,
  aspect,
  inset,
  rotate = 0,
  float,
  floatAt = 'base',
  caption,
  swing = false,
  glow = false,
  glint = false,
  zoom,
  shiftY,
  fit,
  slides,
  widthClass = 'w-52 sm:w-64',
  captionClass = 'mt-1.5',
}: {
  src?: string
  alt?: string
  frame: string
  aspect: string
  inset: { top: string; right: string; bottom: string; left: string }
  rotate?: 0 | 90 | 180 | 270
  float?: 'left' | 'right'
  floatAt?: 'base' | 'md'
  caption?: React.ReactNode
  /** When true, the frame rotates around its top edge on hover with a
      slight overshoot, and on mouse-out plays a damped pendulum decay
      animation. Best for frames that visually hang from hardware. */
  swing?: boolean
  glow?: boolean
  glint?: boolean
  /** Single-photo zoom shortcut. Equivalent to setting `zoom` on a slide.
      Ignored when `slides` is provided (use per-slide zoom instead). */
  zoom?: number
  /** Single-photo vertical shift shortcut (e.g. '6%'). Pairs with zoom > 1 to
      re-center the visible crop. Ignored when `slides` is provided. */
  shiftY?: string
  /** Single-photo fit shortcut. Ignored when `slides` is provided. */
  fit?: 'cover' | 'contain'
  /** When provided, the frame becomes a click-to-cycle gallery. Each click
      advances to the next slide. Hover-swing still works independently. */
  slides?: FramedPhotoSlide[]
  /** Tailwind width classes for the frame. Defaults to `w-52 sm:w-64`. */
  widthClass?: string
  /** Tailwind margin/spacing classes for the caption block (e.g. `-mt-6` to
      tuck the caption up into the bottom of the frame). Defaults to `mt-1.5`. */
  captionClass?: string
}) {
  const effectiveSlides: FramedPhotoSlide[] =
    slides && slides.length > 0
      ? slides
      : [{ src: src ?? '', alt: alt ?? '', caption, zoom, shiftY, fit }]
  const [slideIdx, setSlideIdx] = useState(0)
  const current = effectiveSlides[slideIdx % effectiveSlides.length]
  const hasMultiple = effectiveSlides.length > 1
  const advance = () => {
    if (hasMultiple) setSlideIdx((i) => (i + 1) % effectiveSlides.length)
  }
  // Per-slide overrides fall back to component-level defaults.
  const slideFrame = current.frame ?? frame
  const slideAspect = current.aspect ?? aspect
  const slideInset = current.inset ?? inset
  const slideRotate = current.rotate ?? rotate
  // 'rest' = settled at 0deg. 'hover' = transitioning/held at ±3deg.
  // 'release' = playing the pendulum-release keyframe back to 0.
  // 'side' = which half of the frame the cursor entered from; flips the
  // direction of the swing so left-enters swing left, right-enters swing
  // right. Latched on enter so the in-flight animation doesn't change
  // direction if the cursor wanders.
  const [phase, setPhase] = useState<'rest' | 'hover' | 'release'>('rest')
  const [side, setSide] = useState<'left' | 'right'>('right')

  const floatClass =
    floatAt === 'md'
      ? float === 'left'
        ? 'mx-auto md:float-left md:mr-5 md:mb-3'
        : float === 'right'
          ? 'mx-auto md:float-right md:ml-5 md:mb-3'
          : 'mx-auto mb-4'
      : float === 'left'
        ? 'float-left mr-5 mb-3'
        : float === 'right'
          ? 'float-right ml-5 mb-3'
          : 'mx-auto mb-4'

  const frameClasses = swing
    ? [
        'frame-swing',
        side === 'left' ? 'swing-left' : '',
        phase === 'hover' ? 'is-hover' : '',
        phase === 'release' ? 'is-releasing' : '',
      ]
        .filter(Boolean)
        .join(' ')
    : ''

  const onEnter = (e: React.MouseEvent<HTMLSpanElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    setSide(e.clientX < rect.left + rect.width / 2 ? 'left' : 'right')
    setPhase('hover')
  }

  return (
    <span
      className={`block ${widthClass} ${floatClass} ${glow || glint ? 'group' : ''}`}
      onMouseEnter={swing ? onEnter : undefined}
      onMouseLeave={swing ? () => setPhase('release') : undefined}
    >
      <span
        className={`block relative ${frameClasses} ${hasMultiple ? 'cursor-pointer' : ''}`}
        style={{
          aspectRatio: slideAspect,
          containerType: slideRotate === 90 || slideRotate === 270 ? 'size' : undefined,
        }}
        onAnimationEnd={
          swing
            ? () => {
                if (phase === 'release') setPhase('rest')
              }
            : undefined
        }
        onClick={hasMultiple ? advance : undefined}
        onKeyDown={
          hasMultiple
            ? (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  advance()
                }
              }
            : undefined
        }
        role={hasMultiple ? 'button' : undefined}
        tabIndex={hasMultiple ? 0 : undefined}
        aria-label={
          hasMultiple
            ? `${current.alt || 'Photo'} — click to see next of ${effectiveSlides.length}`
            : undefined
        }
      >
        <span
          className="absolute overflow-hidden bg-[var(--tj-kraft)]/20"
          style={slideInset}
        >
          {current.src && (
            <img
              src={current.src}
              alt={current.alt}
              className={`w-full h-full ${current.fit === 'contain' ? 'object-contain' : 'object-cover'}`}
              style={
                current.zoom || current.shiftY
                  ? {
                      transform: `translateY(${current.shiftY ?? '0'}) scale(${current.zoom ?? 1})`,
                    }
                  : undefined
              }
            />
          )}
          {glint && (
            <span
              aria-hidden
              className="glint-streak pointer-events-none absolute inset-0 -translate-x-[130%] group-hover:animate-[glint-sweep_0.7s_ease-out]"
              style={{
                background:
                  'linear-gradient(105deg, transparent 35%, rgba(255,255,255,0.45) 50%, transparent 65%)',
              }}
            />
          )}
        </span>
        <img
          src={`${BASE}decor/${slideFrame}`}
          alt=""
          aria-hidden
          className={`absolute pointer-events-none select-none ${
            glow
              ? 'transition-[filter] duration-300 ease-out group-hover:[filter:drop-shadow(0_0_4px_rgba(245,230,200,0.6))_drop-shadow(0_0_11px_rgba(245,230,200,0.35))]'
              : ''
          }`}
          style={frameRotateStyle(slideRotate)}
        />
      </span>
      {current.caption && (
        <span className={`block text-center text-xs italic opacity-75 ${captionClass}`}>
          {current.caption}
        </span>
      )}
    </span>
  )
}

function AlexaGallery() {
  const wallRef = useRef<HTMLDivElement>(null)
  const [lit, setLit] = useState(false)

  const trackSpot = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = wallRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    el.style.setProperty('--spot-x', `${e.clientX - r.left}px`)
    el.style.setProperty('--spot-y', `${e.clientY - r.top}px`)
  }

  return (
    <>
      <div
        className="md:hidden relative left-1/2 -translate-x-1/2 w-[min(520px,92vw)] p-4 border-4 border-double border-[var(--tj-cream)]/40 shadow-[inset_0_2px_8px_rgba(0,0,0,0.35)]"
        style={{ backgroundColor: '#1c2640' }}
      >
        <div className="flex items-start gap-3">
          {[0, 1].map((c) => (
            <div key={c} className="flex-1 flex flex-col gap-3">
              {ALEXA_GALLERY.filter((_, i) => i % 2 === c).map((p) => (
                <div key={p.src} className="[&>span]:mb-0">
                  <FramedPhoto
                    frame={p.frame}
                    aspect={p.aspect}
                    inset={p.inset}
                    widthClass="w-full"
                    src={p.src}
                    alt={p.alt}
                    glow
                    glint
                  />
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>

      <div
        ref={wallRef}
        onMouseMove={trackSpot}
        onMouseEnter={() => setLit(true)}
        onMouseLeave={() => setLit(false)}
        className="hidden md:block relative overflow-hidden left-1/2 -translate-x-1/2 w-[min(1240px,92vw)] p-6 border-4 border-double border-[var(--tj-cream)]/40 shadow-[inset_0_2px_10px_rgba(0,0,0,0.35)]"
        style={{ backgroundColor: '#1c2640' }}
      >
        <div
          aria-hidden
          className="alexa-spotlight pointer-events-none absolute inset-0 transition-opacity duration-500"
          style={{
            opacity: lit ? 1 : 0,
            background:
              'radial-gradient(circle 200px at var(--spot-x, 50%) var(--spot-y, 50%), rgba(245,230,200,0.12), transparent 70%)',
          }}
        />
        <div className="relative flex items-center gap-4">
          {ALEXA_GALLERY.map((p) => (
            <div
              key={p.src}
              className="[&>span]:mb-0"
              style={{
                flexGrow: p.grow,
                flexBasis: 0,
              }}
            >
              <FramedPhoto
                frame={p.frame}
                aspect={p.aspect}
                inset={p.inset}
                widthClass="w-full"
                src={p.src}
                alt={p.alt}
                glow
                glint
              />
            </div>
          ))}
        </div>
      </div>
    </>
  )
}

/* Nick & Camille's photo reel: infinite-scroll carousel, one nameplate per frame. */
function NickCarousel() {
  const track = useRef<HTMLDivElement>(null)
  const programmatic = useRef(false)
  const timer = useRef<number | undefined>(undefined)
  const n = NICK_GALLERY.length

  const copyWidth = () => {
    const el = track.current
    if (!el || el.children.length <= n) return 0
    return (el.children[n] as HTMLElement).offsetLeft - (el.children[0] as HTMLElement).offsetLeft
  }

  useEffect(() => {
    const el = track.current
    const w = copyWidth()
    if (el && w) el.scrollLeft = w
    return () => window.clearTimeout(timer.current)
  }, [])

  const recenter = () => {
    const el = track.current
    if (!el || programmatic.current) return
    const w = copyWidth()
    if (!w) return
    const target = w + (el.scrollLeft % w)
    if (Math.abs(target - el.scrollLeft) > 1) el.scrollLeft = target
  }

  const step = (d: number) => {
    const el = track.current
    if (!el) return
    const w = copyWidth()
    if (!w) return
    programmatic.current = true
    el.scrollLeft = w + (el.scrollLeft % w)
    el.scrollBy({ left: d * Math.min(el.clientWidth * 0.85, w * 0.9), behavior: 'smooth' })
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      programmatic.current = false
      recenter()
    }, 600)
  }

  const navBtn =
    'hidden lg:block absolute top-[calc(var(--h)/2)] -translate-y-1/2 z-10 group rounded opacity-60 transition-opacity hover:opacity-100 focus:outline-none focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-[var(--tj-ink)]/30'

  return (
    <div
      className="relative left-1/2 -translate-x-1/2 w-[min(56rem,92vw)]"
      style={{ ['--h']: 'clamp(240px, 35vh, 340px)' } as React.CSSProperties}
    >
      <button
        type="button"
        aria-label="Previous photos"
        onClick={() => step(-1)}
        className={`${navBtn} left-2 active:-translate-x-0.5`}
      >
        <img
          src={`${BASE}decor/icons/finger-point-left.svg`}
          alt=""
          aria-hidden
          className="h-6 sm:h-8 w-auto select-none"
        />
      </button>

      <div
        ref={track}
        onScroll={recenter}
        tabIndex={0}
        role="group"
        aria-roledescription="carousel"
        aria-label="Trader Nick & Camille's photos of Parker"
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') {
            e.preventDefault()
            step(-1)
          } else if (e.key === 'ArrowRight') {
            e.preventDefault()
            step(1)
          }
        }}
        className="mx-auto w-full max-w-2xl flex items-start gap-4 sm:gap-5 overflow-x-auto snap-x snap-mandatory px-1 py-1 focus:outline-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {[0, 1, 2].map((copy) =>
          NICK_GALLERY.map((p) => (
            <figure
              key={`${copy}-${p.src}`}
              aria-hidden={copy === 1 ? undefined : true}
              className="snap-start shrink-0 m-0"
              style={
                { ['--ratio']: p.grow, width: 'calc(var(--ratio) * var(--h) + 4rem)' } as React.CSSProperties
              }
            >
              <div
                className="mx-auto [&>span]:mb-0"
                style={{ width: 'calc(var(--ratio) * var(--h))' } as React.CSSProperties}
              >
                <FramedPhoto
                  frame={p.frame}
                  aspect={p.aspect}
                  inset={p.inset}
                  widthClass="w-full"
                  src={p.src}
                  alt={p.alt}
                  zoom={p.zoom}
                  glint
                />
              </div>
              <figcaption className="mt-4 mx-auto w-full max-w-[340px]">
                <div
                  className="relative border-4 border-double border-[var(--tj-cream)]/40 overflow-hidden shadow-[0_2px_0_rgba(42,31,20,0.20),0_8px_16px_-8px_rgba(42,31,20,0.35)]"
                  style={{ backgroundColor: '#1c2640' }}
                >
                  <div className="bg-[var(--tj-cream)] border-b-4 border-double border-[var(--tj-ink)]/30 px-3 py-2">
                    <p className="font-serif text-[var(--tj-red)] text-sm md:text-base leading-snug text-balance text-center">
                      {p.caption}
                    </p>
                  </div>
                  <div className="text-[var(--tj-cream)] px-3.5 py-2.5">
                    <p className="font-[var(--tj-body)] text-[0.62rem] md:text-[0.66rem] leading-snug text-center opacity-90">
                      {p.sub}
                    </p>
                  </div>
                </div>
              </figcaption>
            </figure>
          )),
        )}
      </div>

      <button
        type="button"
        aria-label="Next photos"
        onClick={() => step(1)}
        className={`${navBtn} right-2 active:translate-x-0.5`}
      >
        <img
          src={`${BASE}decor/icons/finger-point-right.svg`}
          alt=""
          aria-hidden
          className="h-6 sm:h-8 w-auto select-none"
        />
      </button>
    </div>
  )
}

function HemadriCarousel() {
  const track = useRef<HTMLDivElement>(null)
  const wallRef = useRef<HTMLDivElement>(null)
  const programmatic = useRef(false)
  const timer = useRef<number | undefined>(undefined)
  const n = HEMADRI_GALLERY.length
  const [lit, setLit] = useState(false)

  const trackSpot = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = wallRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    el.style.setProperty('--spot-x', `${e.clientX - r.left}px`)
    el.style.setProperty('--spot-y', `${e.clientY - r.top}px`)
  }

  // Width of one copy of the strip (10 frames + their gaps), measured live so
  // it stays exact across breakpoints. Three identical copies are rendered;
  // the scroll position is kept in the middle one and wrapped by exactly this
  // distance at the seams, which is invisible since the copies are identical.
  const copyWidth = () => {
    const el = track.current
    if (!el || el.children.length <= n) return 0
    return (el.children[n] as HTMLElement).offsetLeft - (el.children[0] as HTMLElement).offsetLeft
  }

  useEffect(() => {
    const el = track.current
    const w = copyWidth()
    if (el && w) el.scrollLeft = w
    return () => window.clearTimeout(timer.current)
  }, [])

  const recenter = () => {
    const el = track.current
    if (!el || programmatic.current) return
    const w = copyWidth()
    if (!w) return
    const target = w + (el.scrollLeft % w)
    if (Math.abs(target - el.scrollLeft) > 1) el.scrollLeft = target
  }

  const step = (d: number) => {
    const el = track.current
    if (!el) return
    const w = copyWidth()
    if (!w) return
    programmatic.current = true
    el.scrollLeft = w + (el.scrollLeft % w)
    el.scrollBy({ left: d * Math.min(el.clientWidth * 0.85, w * 0.9), behavior: 'smooth' })
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      programmatic.current = false
      recenter()
    }, 600)
  }

  const handBtn =
    'group shrink-0 rounded opacity-90 transition-[opacity,transform] hover:opacity-100 focus:outline-none focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-[var(--tj-cream)]/40'
  const handImg =
    'h-6 sm:h-8 w-auto select-none transition-[filter] duration-150 ease-out group-hover:[filter:drop-shadow(0_0_4px_rgba(245,230,200,0.62))_drop-shadow(0_0_10px_rgba(245,230,200,0.42))] group-active:[filter:drop-shadow(0_0_4px_rgba(245,230,200,0.62))_drop-shadow(0_0_10px_rgba(245,230,200,0.42))]'

  return (
    <div
      ref={wallRef}
      onMouseMove={trackSpot}
      onMouseEnter={() => setLit(true)}
      onMouseLeave={() => setLit(false)}
      className="relative overflow-hidden left-1/2 -translate-x-1/2 w-[min(1240px,92vw)] py-6 px-2 sm:px-3 border-4 border-double border-[var(--tj-cream)]/40 shadow-[inset_0_2px_10px_rgba(0,0,0,0.35)]"
      style={{ backgroundColor: '#1c2640' }}
    >
      <div
        aria-hidden
        className="alexa-spotlight pointer-events-none absolute inset-0 transition-opacity duration-500"
        style={{
          opacity: lit ? 1 : 0,
          background:
            'radial-gradient(circle 200px at var(--spot-x, 50%) var(--spot-y, 50%), rgba(245,230,200,0.12), transparent 70%)',
        }}
      />
      <div className="relative flex items-center gap-2 sm:gap-4">
        <button
          type="button"
          aria-label="Previous photos"
          onClick={() => step(-1)}
          className={`${handBtn} active:-translate-x-1`}
        >
          <img
            src={`${BASE}decor/icons/finger-point-left.svg`}
            alt=""
            aria-hidden
            className={handImg}
          />
        </button>

        <div
          ref={track}
          onScroll={recenter}
          tabIndex={0}
          role="group"
          aria-roledescription="carousel"
          aria-label="Trader Hemadri's heirlooms"
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') {
              e.preventDefault()
              step(-1)
            } else if (e.key === 'ArrowRight') {
              e.preventDefault()
              step(1)
            }
          }}
          className="flex-1 min-w-0 flex items-center gap-4 overflow-x-auto snap-x snap-mandatory px-1 py-1 focus:outline-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          style={{ ['--h']: 'clamp(260px, 42vh, 380px)' } as React.CSSProperties}
        >
          {[0, 1, 2].map((copy) =>
            HEMADRI_GALLERY.map((p) => (
              <div
                key={`${copy}-${p.src}`}
                aria-hidden={copy === 1 ? undefined : true}
                className="snap-start shrink-0 [&>span]:mb-0"
                style={
                  { ['--ratio']: p.grow, width: 'calc(var(--ratio) * var(--h))' } as React.CSSProperties
                }
              >
                <FramedPhoto
                  frame={p.frame}
                  aspect={p.aspect}
                  inset={p.inset}
                  widthClass="w-full"
                  src={p.src}
                  alt={p.alt}
                  zoom={p.zoom}
                  shiftY={p.shiftY}
                  glow
                  glint
                />
              </div>
            )),
          )}
        </div>

        <button
          type="button"
          aria-label="Next photos"
          onClick={() => step(1)}
          className={`${handBtn} active:translate-x-1`}
        >
          <img
            src={`${BASE}decor/icons/finger-point-right.svg`}
            alt=""
            aria-hidden
            className={handImg}
          />
        </button>
      </div>
    </div>
  )
}

/* The birthday line — wraps its own text in a hover/tap trigger that
   mounts a fresh batch of confetti each time. burstId changes on every
   activation, which re-keys ConfettiBurst so React unmounts the old
   particles and remounts new ones (with new random angles/colors). */
const CREW_NAMES = ['parker', 'kayley', 'nick', 'camille', 'teja', 'uma', 'robert', 'madhu', 'alexa', 'hemadri']

function isCrewName(input: string) {
  const name = input.trim().toLowerCase().replace(/^trader\s+/, '')
  return CREW_NAMES.includes(name)
}

function CrewGate({ children }: { children: React.ReactNode }) {
  const [unlocked, setUnlocked] = useState(false)
  const [value, setValue] = useState('')

  if (unlocked) return <div className="space-y-4">{children}</div>

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (isCrewName(value)) setUnlocked(true)
  }

  return (
    <form onSubmit={submit} className="flex flex-col items-center gap-3 py-6 text-center">
      <p className="font-serif italic">These notes are for the crew. Who goes there?</p>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <input
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Your name"
          aria-label="Your name"
          autoComplete="off"
          className="w-48 border-2 border-[var(--tj-ink)] bg-[var(--tj-cream)] px-3 py-1.5 text-base focus:outline-none"
        />
        <button
          type="submit"
          className="font-[var(--tj-body)] font-semibold tracking-[0.25em] text-[0.7rem] uppercase border-2 border-[var(--tj-ink)] bg-[var(--tj-cream)] text-[var(--tj-ink)] px-3 py-2 hover:bg-[var(--tj-ink)] hover:text-[var(--tj-cream)] transition-colors"
        >
          Open
        </button>
      </div>
    </form>
  )
}

function BirthdayGreeting() {
  const [burstId, setBurstId] = useState(0)
  const trigger = () => setBurstId((id) => id + 1)
  return (
    <span
      className="relative inline-block cursor-default"
      onMouseEnter={trigger}
      onClick={trigger}
    >
      Happy (belated) Birthday, Parker!
      {burstId > 0 && <ConfettiBurst key={burstId} />}
    </span>
  )
}

/* One burst of confetti — ~22 paper-strip particles fly outward from the
   text in random directions with random spin and a slight gravity bias,
   then fade. Particles are generated once on mount via useMemo so they
   don't re-randomize on re-render. */
const CONFETTI_COLORS = [
  '#a01c1c', // tj red
  '#e8b339', // gold
  '#3b6fa0', // blue
  '#d97a8a', // pink
  '#5fa05c', // green
  '#c8a878', // tj kraft (subtle on-brand)
]
function ConfettiBurst() {
  const particles = useMemo(() => {
    // Parametric heart: x = 16·sin³(t), y = -(13·cos(t) − 5·cos(2t) − 2·cos(3t) − cos(4t)).
    // Negating y flips math-up to screen-down. Natural curve spans roughly
    // ±16 wide and y ∈ [-5, 17]; scaling by 6 makes the heart about 192×132px.
    const COUNT = 48
    const SCALE = 6
    const NOISE = 8 // particle wobble off the curve so it reads as confetti, not a stencil
    return Array.from({ length: COUNT }, (_, i) => {
      // Even t with small jitter so particles aren't perfectly equidistant.
      const t = (i / COUNT) * Math.PI * 2 + (Math.random() - 0.5) * 0.15
      const heartX = 16 * Math.pow(Math.sin(t), 3)
      const heartY = -(
        13 * Math.cos(t) -
        5 * Math.cos(2 * t) -
        2 * Math.cos(3 * t) -
        Math.cos(4 * t)
      )
      const dx = heartX * SCALE + (Math.random() - 0.5) * NOISE
      const dy = heartY * SCALE + (Math.random() - 0.5) * NOISE
      const rot = (Math.random() - 0.5) * 1080
      const w = 4 + Math.random() * 3
      const h = 8 + Math.random() * 4
      const color = CONFETTI_COLORS[i % CONFETTI_COLORS.length]
      // Stagger start so the heart "draws itself" over the first ~200ms.
      const delay = Math.random() * 200
      // All particles spray from a single center point so they fan out
      // into the heart shape from one source.
      const originLeft = 50
      return { dx, dy, rot, w, h, color, delay, originLeft }
    })
  }, [])
  return (
    <span aria-hidden className="absolute inset-0 pointer-events-none">
      {particles.map((p, i) => (
        <span
          key={i}
          className="confetti-particle"
          style={
            {
              left: `${p.originLeft}%`,
              top: '50%',
              width: `${p.w}px`,
              height: `${p.h}px`,
              marginLeft: `${-p.w / 2}px`,
              marginTop: `${-p.h / 2}px`,
              backgroundColor: p.color,
              animationDelay: `${p.delay}ms`,
              ['--dx' as string]: `${p.dx}px`,
              ['--dy' as string]: `${p.dy}px`,
              ['--rot' as string]: `${p.rot}deg`,
            } as React.CSSProperties
          }
        />
      ))}
    </span>
  )
}

/* The bazaar's hidden play button — earbud-style gestures on the red-dot logo.
   Single click = play/pause, double = skip ahead, triple = back a track.
   Play/pause talks to the YouTube embed via postMessage (enablejsapi=1) so a
   pause resumes from the same spot; skips remount the iframe for fresh
   autoplay. While playing, the dot spins slowly like a vinyl record. */
const CLICK_WINDOW_MS = 280

function BazaarSecret() {
  // null = nothing loaded yet. 0..N-1 = which track the iframe holds.
  const [trackIndex, setTrackIndex] = useState<number | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [chipVisible, setChipVisible] = useState(false)
  // Mobile browsers block autoplay of hidden iframes; on touch we show a chip instead.
  const [isTouchOnly, setIsTouchOnly] = useState(false)
  const [mobileNoteKey, setMobileNoteKey] = useState(0)
  const [mobileNoteVisible, setMobileNoteVisible] = useState(false)

  const iframeRef = useRef<HTMLIFrameElement | null>(null)
  const clickCountRef = useRef(0)
  const clickTimerRef = useRef<number | null>(null)
  // Mirror state into a ref so the deferred click dispatch reads fresh values.
  const stateRef = useRef({ trackIndex, isPlaying })
  stateRef.current = { trackIndex, isPlaying }

  const trackCount = BAZAAR_SECRET_TRACKS.length

  useEffect(() => {
    if (typeof window === 'undefined') return
    const mq = window.matchMedia('(pointer: coarse)')
    setIsTouchOnly(mq.matches)
    const handler = (e: MediaQueryListEvent) => setIsTouchOnly(e.matches)
    mq.addEventListener('change', handler)
    return () => mq.removeEventListener('change', handler)
  }, [])

  useEffect(() => {
    if (trackIndex === null) {
      setChipVisible(false)
      return
    }
    setChipVisible(true)
    const t = setTimeout(() => setChipVisible(false), 3000)
    return () => clearTimeout(t)
  }, [trackIndex])

  useEffect(() => {
    if (mobileNoteKey === 0) return
    setMobileNoteVisible(true)
    const t = setTimeout(() => setMobileNoteVisible(false), 3000)
    return () => clearTimeout(t)
  }, [mobileNoteKey])

  useEffect(
    () => () => {
      if (clickTimerRef.current !== null) window.clearTimeout(clickTimerRef.current)
    },
    [],
  )
  useEffect(() => {
    const handlePlayerMessage = (event: MessageEvent) => {
      if (event.origin !== 'https://www.youtube.com') return

      let data: any
      try {
        data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data
      } catch {
        return
      }

      if (data?.event === 'infoDelivery' && data?.info?.playerState === 0) {
        setTrackIndex((prev) => {
          if (prev === null) return 0
          return (prev + 1) % trackCount
        })
        setIsPlaying(true)
      }
    }

    window.addEventListener('message', handlePlayerMessage)
    return () => window.removeEventListener('message', handlePlayerMessage)
  }, [trackCount])

  const sendCommand = (func: 'playVideo' | 'pauseVideo') => {
    iframeRef.current?.contentWindow?.postMessage(
      JSON.stringify({ event: 'command', func, args: [] }),
      'https://www.youtube.com',
    )
  }

  const togglePlay = () => {
    const { trackIndex: ti, isPlaying: playing } = stateRef.current
    if (ti === null) {
      // Nothing loaded — first press starts the playlist.
      setTrackIndex(0)
      setIsPlaying(true)
      return
    }
    sendCommand(playing ? 'pauseVideo' : 'playVideo')
    setIsPlaying(!playing)
  }

  const skip = (dir: 1 | -1) => {
    const { trackIndex: ti } = stateRef.current
    // From silence: forward lands on track 0, back wraps to the last track.
    const from = ti ?? (dir === 1 ? -1 : 0)
    setTrackIndex((from + dir + trackCount) % trackCount)
    setIsPlaying(true)
  }

  const handleClick = () => {
    if (isTouchOnly) {
      setMobileNoteKey((k) => k + 1)
      return
    }
    clickCountRef.current += 1
    if (clickTimerRef.current !== null) window.clearTimeout(clickTimerRef.current)
    clickTimerRef.current = window.setTimeout(() => {
      const count = clickCountRef.current
      clickCountRef.current = 0
      clickTimerRef.current = null
      if (count === 1) togglePlay()
      else if (count === 2) skip(1)
      else skip(-1)
    }, CLICK_WINDOW_MS)
  }

  const current = trackIndex !== null ? BAZAAR_SECRET_TRACKS[trackIndex] : null

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        aria-label="Music: click to play or pause, double-click to skip ahead, triple-click to go back"
        className="absolute left-1/2 top-[80%] -translate-x-1/2 -translate-y-1/2 cursor-pointer"
      >
        <img
          src={redDotLogo}
          alt=""
          aria-hidden
          className={`h-12 md:h-14 w-auto select-none ${
            isPlaying
              ? 'animate-[spin_6s_linear_infinite]'
              : '-rotate-[8deg]'
          }`}
        />
      </button>
      {current && (
        <div
          aria-hidden
          className={`absolute left-1/2 top-[80%] -translate-x-1/2 translate-y-11 -rotate-[6deg] origin-center whitespace-nowrap font-[var(--tj-body)] tracking-[0.18em] text-[0.6rem] uppercase opacity-80 pointer-events-none transition-opacity duration-500 ${
            chipVisible ? 'opacity-80' : 'opacity-0'
          }`}
        >
          ♪ {current.title} · {current.artist}
        </div>
      )}
      {isTouchOnly && (
        <div
          aria-hidden
          className={`absolute left-1/2 top-[80%] -translate-x-1/2 translate-y-11 -rotate-[6deg] origin-center whitespace-nowrap font-[var(--tj-body)] tracking-[0.18em] text-[0.6rem] uppercase pointer-events-none transition-opacity duration-500 ${
            mobileNoteVisible ? 'opacity-80' : 'opacity-0'
          }`}
        >
          ♪ This playlist only spins on desktop
        </div>
      )}
      {current && (
        <iframe
          ref={iframeRef}
          key={trackIndex}
          title="Now playing"
          src={`https://www.youtube.com/embed/${current.id}?enablejsapi=1&autoplay=1${
            current.start ? `&start=${current.start}` : ''
          }`}
          allow="autoplay; encrypted-media"
          className="absolute w-0 h-0 border-0 -left-[9999px] pointer-events-none"
          aria-hidden
        />
      )}
    </>
  )
}

function InlineLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="underline underline-offset-2 hover:text-[var(--tj-red)]"
    >
      {children}
    </a>
  )
}

function FootnoteRef({
  n,
  repeat = false,
  children,
}: {
  n: number
  repeat?: boolean
  children?: React.ReactNode
}) {
  const id = repeat ? undefined : `noteref-${n}`
  const caret = (
    <sup className="ml-0.5">
      <a
        id={children ? undefined : id}
        href={`#note-${n}`}
        className="font-[var(--tj-body)] tracking-[0.1em] text-[0.55rem] no-underline opacity-75 hover:text-[var(--tj-red)] hover:opacity-100 scroll-mt-24"
      >
        [{n}]
      </a>
    </sup>
  )
  if (!children) return caret
  return (
    <span id={id} className="scroll-mt-24">
      {children}
      {caret}
    </span>
  )
}

function Footnote({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li id={`note-${n}`} className="flex gap-2 scroll-mt-24">
      <a
        href={`#noteref-${n}`}
        aria-label={`Back to reference ${n}`}
        className="font-[var(--tj-body)] tracking-[0.15em] text-[0.55rem] uppercase shrink-0 mt-[0.15em] opacity-75 no-underline hover:text-[var(--tj-red)] hover:opacity-100"
      >
        [{n}]
      </a>
      <span>{children}</span>
    </li>
  )
}

