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
const numberOf = (key: SourceKey) => SOURCES.findIndex((s) => s.key === key) + 1
export const sourceId = (key: SourceKey) => `atlas-source-${numberOf(key)}`

/** Open the Sources fold-out (if it's shut), scroll to a source and flash it. */
function goTo(key: SourceKey) {
  const el = document.getElementById(sourceId(key))
  if (!el) return
  const details = el.closest('details')
  if (details && !details.open) details.open = true
  el.scrollIntoView({ behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' })
  el.classList.remove('atlas-source-flash')
  void (el as HTMLElement).offsetWidth
  el.classList.add('atlas-source-flash')
}

/** A citation: [n] in small type, as on the site's About page, linking to source n. Several sources: <Cite to={['census', 'locator']} />. */
export function Cite({ to }: { to: SourceKey | SourceKey[] }) {
  const keys = Array.isArray(to) ? to : [to]
  return (
    <sup className="ml-0.5 whitespace-nowrap">
      {keys.map((k) => (
        <a
          key={k}
          href={`#${sourceId(k)}`}
          onClick={(e) => {
            e.preventDefault()
            goTo(k)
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

/** The numbered list itself, for the About card's Sources. */
export function SourceList({ link }: { link: string }): ReactNode {
  return (
    <ol className="max-w-3xl list-none p-0 space-y-1.5">
      <style>{`@keyframes atlas-source-flash { from { background: rgba(240,168,28,0.45) } to { background: transparent } } .atlas-source-flash { animation: atlas-source-flash 1.6s ease-out }`}</style>
      {SOURCES.map((s, i) => (
        <li key={s.key} id={sourceId(s.key)} className="flex gap-2 scroll-mt-24 rounded-sm">
          <span className="font-[var(--tj-body)] tracking-[0.15em] text-[0.6rem] shrink-0 w-7 mt-[0.2em] opacity-75 tabular-nums">[{i + 1}]</span>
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
