import type { ReactNode } from 'react'

/**
 * Every source the atlas draws on, numbered in this order: [1] is the first.
 * Text cites one with <Cite to="census" />, which links to its line in the
 * About card's Sources (as the site's About page does with its footnotes).
 */
export const SOURCES = [
  {
    key: 'locator',
    who: 'Trader Joe’s store locator',
    what: 'Every store’s name, address, phone, coordinates and opening hours (traderjoes.com, read December 2026).',
    href: 'https://locations.traderjoes.com/',
  },
  { key: 'encyclopedia', who: 'This site’s Encyclopedia', what: 'The state and city bags, their years and photos; each photo is credited on its bag’s page.' },
  { key: 'landmarks', who: 'Landmarks', what: 'Spotted in each bag’s artwork, all five sides, and placed on the map by hand.' },
  {
    key: 'census',
    who: 'US Census Bureau, 2020 Census',
    what: 'Population: the center of population and count for all 84,414 census tracts in the 50 states and DC, the 2020 Gazetteer files (tract land areas and city locations) and the April 2020 population base for cities. Also the four Census regions.',
    href: 'https://www.census.gov/geographies/reference-files/time-series/geo/centers-population.html',
  },
  {
    key: 'usatlas',
    who: 'US Census Bureau, through us-atlas',
    what: 'State and county shapes, from the Census cartographic boundary files as packaged by Mike Bostock’s us-atlas (ISC license).',
    href: 'https://github.com/topojson/us-atlas',
  },
  {
    key: 'cities',
    who: 'City names',
    what: 'The biggest US cities and every state capital, compiled from Census population figures; every town with a store comes from the store addresses.',
  },
  {
    key: 'usgs',
    who: 'USGS, The National Map',
    what: 'Each store’s ground elevation, from the Elevation Point Query Service (3D Elevation Program).',
    href: 'https://apps.nationalmap.gov/epqs/',
  },
  {
    key: 'naturalearth',
    who: 'Natural Earth',
    what: 'Rivers, lakes, Interstates, the shaded relief, and Canada, Mexico and the Great Lakes.',
    href: 'https://www.naturalearthdata.com/',
  },
  {
    key: 'bts',
    who: 'US DOT, Bureau of Transportation Statistics',
    what: 'Time zone boundaries and Amtrak routes, from the National Transportation Atlas Database.',
    href: 'https://www.bts.gov/ntad',
  },
  {
    key: 'usno',
    who: 'US Naval Observatory',
    what: 'The sun’s position for day and night, from its approximate solar coordinates formula, worked out for this moment (checked against NOAA’s solar calculator).',
    href: 'https://aa.usno.navy.mil/faq/sun_approx',
  },
] as const

export type SourceKey = (typeof SOURCES)[number]['key']

/**
 * By the numbers and About this map are still being worked on: they show in
 * development only, not on the live site, and neither do the citation markers
 * that point into About's Sources. Set to true to publish them.
 */
export const SHOW_NOTES = import.meta.env.DEV
const numberOf = (key: SourceKey) => SOURCES.findIndex((s) => s.key === key) + 1
// "source-" and "cite-" ids pick up the site's footnote flash styles (index.css).
export const sourceId = (key: SourceKey) => `source-atlas-${numberOf(key)}`
const claimId = (n: number) => `cite-atlas-${n}`

const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

/** Scroll to an element and pulse the site's kraft-yellow footnote highlight on it. */
function flash(el: Element) {
  el.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'center' })
  el.classList.remove('atlas-flash')
  void (el as HTMLElement).offsetWidth
  el.classList.add('atlas-flash')
  window.setTimeout(() => el.classList.remove('atlas-flash'), 2700)
}

/** A marker was clicked: open the Sources fold-out if it's shut, then go to the source. */
function toSource(key: SourceKey) {
  const el = document.getElementById(sourceId(key))
  if (!el) return
  const details = el.closest('details')
  if (details && !details.open) details.open = true
  flash(el)
}

/** A source's number was clicked: back to the phrase it backs, or (if that isn't on the page) the first place citing it. */
function toClaim(n: number) {
  const claim = document.getElementById(claimId(n))
  if (claim) return flash(claim)
  const mark = document.querySelector(`a[data-cite="${n}"]`)
  const where = mark?.closest('p, li, h4, span[id]') ?? mark
  if (where) flash(where)
}

/** A citation: [n] in small type, as on the site's About page, linking to source n. Several sources: <Cite to={['census', 'locator']} />. */
export function Cite({ to }: { to: SourceKey | SourceKey[] }) {
  if (!SHOW_NOTES) return null
  const keys = Array.isArray(to) ? to : [to]
  return (
    <sup className="ml-0.5 whitespace-nowrap">
      {keys.map((k) => (
        <a
          key={k}
          href={`#${sourceId(k)}`}
          data-cite={numberOf(k)}
          onClick={(e) => {
            e.preventDefault()
            toSource(k)
          }}
          title={SOURCES[numberOf(k) - 1].who}
          className="font-[var(--tj-body)] tracking-[0.1em] text-[0.55rem] no-underline opacity-75 hover:text-[var(--tj-red)] hover:opacity-100"
        >
          [{numberOf(k)}]
        </a>
      ))}
    </sup>
  )
}

/**
 * The phrase a source backs, with its marker after it. A source's number in the
 * list links back here, and the phrase flashes, as on the site's About page.
 */
export function Claim({ to, children }: { to: SourceKey; children: ReactNode }) {
  return (
    <span id={claimId(numberOf(to))} className="scroll-mt-24 rounded-[0.2rem]">
      {children}
      <Cite to={to} />
    </span>
  )
}

/** The numbered list itself, for the About card's Sources. */
export function SourceList({ link }: { link: string }): ReactNode {
  return (
    <ol className="max-w-3xl list-none p-0 space-y-1.5">
      {SOURCES.map((s, i) => (
        <li key={s.key} id={sourceId(s.key)} className="flex gap-2 scroll-mt-24 rounded-sm">
          <a
            href={`#${claimId(i + 1)}`}
            aria-label={`Back to where source ${i + 1} is cited`}
            onClick={(e) => {
              e.preventDefault()
              toClaim(i + 1)
            }}
            className="font-[var(--tj-body)] tracking-[0.15em] text-[0.6rem] shrink-0 w-7 mt-[0.2em] opacity-75 tabular-nums no-underline hover:text-[var(--tj-red)] hover:opacity-100"
          >
            [{i + 1}]
          </a>
          <span>
            <strong>
              {'href' in s ? (
                <a href={s.href} target="_blank" rel="noopener noreferrer" className={link}>
                  {s.who}
                </a>
              ) : (
                s.who
              )}
              .
            </strong>{' '}
            {s.what}
          </span>
        </li>
      ))}
    </ol>
  )
}
