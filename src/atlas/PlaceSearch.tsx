import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { CITY_POINTS } from '../map/geometry'
import { useJson } from './useJson'
import type { Cities } from './overlays/cityNames'
import type { AtlasApi, AtlasData } from './types'

const SMALL_CAPS = 'font-[var(--tj-body)] tracking-[0.18em] text-[0.6rem] uppercase font-semibold'
const MAX_RESULTS = 8

/** rank: kind of place (states first, stores last); weight: bigger first within a kind (population, store count). */
type Hit = { id: string; label: string; sub: string; keys: string[]; rank: number; weight?: number; go: (api: AtlasApi) => void }

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[’'.]/g, '')
    .replace(/[^a-z0-9#]+/g, ' ')
    .trim()

/** Bounding box of an SVG path made of M/L/Z commands. */
function pathBox(d: string): [number, number, number, number] {
  const n = d.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? []
  const xs = n.filter((_, i) => i % 2 === 0)
  const ys = n.filter((_, i) => i % 2 === 1)
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}

function buildIndex(data: AtlasData, cities: Cities | null): Hit[] {
  const out: Hit[] = []
  const boxes = new Map(data.map.regions.map((r) => [r.id, pathBox(r.d)]))
  const goState = (id: string) => (api: AtlasApi) => {
    const r = data.map.regions.find((x) => x.id === id)
    if (!r) return
    if (id === 'DC') {
      api.flyTo(r.centroid[0], r.centroid[1], 6)
      api.mark(r.centroid[0], r.centroid[1])
    } else api.flyToBox(boxes.get(id)!)
  }
  const stateName = new Map(data.map.regions.map((r) => [r.id, r.name]))
  for (const r of data.map.regions)
    out.push({ id: `s-${r.id}`, label: r.name, sub: 'State', keys: [norm(r.name), norm(r.id)], rank: 0, go: goState(r.id) })
  for (const c of cities?.t1 ?? [])
    out.push({
      id: `c-${c.n}-${c.s}`,
      label: `${c.n}, ${c.s}`,
      sub: c.c ? (c.s === 'DC' ? 'Capital' : 'State capital') : 'City',
      keys: [norm(c.n)],
      rank: 1,
      weight: c.p,
      go: (api) => {
        api.flyTo(c.x, c.y, 4)
        api.mark(c.x, c.y)
      },
    })
  for (const t of cities?.t2 ?? [])
    out.push({
      id: `t-${t.n}-${t.s}`,
      label: `${t.n}, ${t.s}`,
      sub: `Town · ${t.k} store${t.k === 1 ? '' : 's'}`,
      keys: [norm(t.n)],
      rank: 2,
      weight: t.k,
      go: (api) => {
        api.flyTo(t.x, t.y, 6)
        api.mark(t.x, t.y)
      },
    })
  for (const b of data.byId.values()) {
    if (b.type !== 'state' || !b.stateCode) continue
    const city = CITY_POINTS[b.id]
    out.push({
      id: `b-${b.id}`,
      label: `${b.name} bag`,
      sub: city ? `City bag · ${b.stateCode}` : `State bag · ${stateName.get(b.stateCode) ?? b.stateCode}`,
      keys: [norm(b.name), norm(`${b.name} bag`)],
      rank: 3,
      go: city
        ? (api) => {
            api.flyTo(city[0], city[1], 4.5)
            api.mark(city[0], city[1])
          }
        : goState(b.stateCode),
    })
  }
  for (const [n, st] of data.stores) {
    const p = data.storePoints[n]
    if (!p) continue
    out.push({
      id: `st-${n}`,
      label: `${st.name} #${n}`,
      sub: `Store · ${st.city}, ${st.state}`,
      keys: [norm(st.name), n, `#${n}`],
      rank: 4,
      go: (api) => {
        api.flyTo(p[0], p[1], 7)
        api.mark(p[0], p[1])
        api.openStore(n)
      },
    })
  }
  return out
}

/** How well a query matches: 0 = the whole name, 1 = its start, 2 = a word's start, 3 = anywhere; -1 = no match. */
function score(q: string, keys: string[]) {
  let best = -1
  for (const k of keys) {
    const s = k === q ? 0 : k.startsWith(q) ? 1 : k.includes(` ${q}`) ? 2 : q.length > 2 && k.includes(q) ? 3 : -1
    if (s >= 0 && (best < 0 || s < best)) best = s
  }
  return best
}

/**
 * Find a place on the atlas: a city, a town with a Trader Joe's, a state, a
 * store (by name or number) or a state or city bag, and fly the map there.
 * A combobox: type, arrow through the results, Enter to go.
 */
export default function PlaceSearch({ data, apiRef, onGo, className = '' }: { data: AtlasData; apiRef: React.RefObject<AtlasApi | null>; onGo?: () => void; className?: string }) {
  const cities = useJson<Cities>('cities.json')
  const index = useMemo(() => buildIndex(data, cities), [data, cities])
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState(0)
  const listId = useId()
  const inputRef = useRef<HTMLInputElement>(null)

  const results = useMemo(() => {
    const nq = norm(q)
    if (!nq) return []
    return index
      .map((h) => ({ h, s: score(nq, h.keys) }))
      .filter((x) => x.s >= 0)
      .sort((a, b) => a.s - b.s || a.h.rank - b.h.rank || (b.h.weight ?? 0) - (a.h.weight ?? 0) || a.h.label.localeCompare(b.h.label))
      .slice(0, MAX_RESULTS)
      .map((x) => x.h)
  }, [q, index])

  // Keep the highlighted result in sight while arrowing through a long list.
  useEffect(() => {
    document.getElementById(`${listId}-${at}`)?.scrollIntoView({ block: 'nearest' })
  }, [at, listId])

  const choose = (h: Hit) => {
    if (!apiRef.current) return
    h.go(apiRef.current)
    setQ(h.label)
    setOpen(false)
    onGo?.()
  }

  const showList = open && q.trim() !== ''
  return (
    <div className={`relative ${className}`}>
      <label className="relative block">
        <span className="sr-only">Find a city, state, store or bag</span>
        <svg aria-hidden viewBox="0 0 16 16" width={13} height={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 opacity-60" fill="none" stroke="currentColor" strokeWidth={1.8}>
          <circle cx={6.5} cy={6.5} r={4.5} />
          <path d="M10 10l4 4" />
        </svg>
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList && results[at] ? `${listId}-${at}` : undefined}
          autoComplete="off"
          spellCheck={false}
          placeholder="Find a city, state, store or bag"
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            setAt(0)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              setOpen(true)
              if (results.length) setAt((a) => (a + (e.key === 'ArrowDown' ? 1 : results.length - 1)) % results.length)
            } else if (e.key === 'Enter') {
              e.preventDefault()
              if (results[at]) choose(results[at])
            } else if (e.key === 'Escape') {
              if (showList) {
                e.preventDefault()
                setOpen(false)
              } else setQ('')
            }
          }}
          className="h-9 w-full border-2 border-[var(--tj-ink)] bg-[var(--tj-cream)] pl-8 pr-8 font-[var(--tj-body)] text-[16px] lg:text-sm text-[var(--tj-ink)] placeholder:text-[var(--tj-ink)]/50 placeholder:italic shadow-[2px_2px_0_var(--tj-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tj-red)] [&::-webkit-search-cancel-button]:appearance-none"
        />
      </label>
      {q && (
        <button
          type="button"
          aria-label="Clear the search"
          onClick={() => {
            setQ('')
            inputRef.current?.focus()
          }}
          className="absolute right-1 top-0 flex h-9 w-7 items-center justify-center opacity-60 hover:opacity-100 hover:text-[var(--tj-red)] focus-visible:outline-2 focus-visible:outline-[var(--tj-red)]"
        >
          <svg aria-hidden viewBox="0 0 10 10" width={10} height={10} stroke="currentColor" strokeWidth={1.6}>
            <path d="M1.5 1.5l7 7M8.5 1.5l-7 7" />
          </svg>
        </button>
      )}
      <ul
        id={listId}
        role="listbox"
        aria-label="Places"
        hidden={!showList}
        className="absolute left-0 right-0 top-full z-30 mt-1 max-h-72 overflow-y-auto border-2 border-[var(--tj-ink)] bg-[var(--tj-cream)] shadow-[3px_3px_0_var(--tj-ink)]"
      >
        {results.length === 0 && <li className="px-3 py-2 font-[var(--tj-body)] italic text-sm opacity-70">No match on the map.</li>}
        {results.map((h, i) => (
          <li
            key={h.id}
            id={`${listId}-${i}`}
            role="option"
            aria-selected={i === at}
            // Pick on mousedown, before the input's blur closes the list.
            onMouseDown={(e) => {
              e.preventDefault()
              choose(h)
            }}
            onMouseEnter={() => setAt(i)}
            className={`cursor-pointer px-3 py-1.5 leading-tight ${i === at ? 'bg-[var(--tj-ink)] text-[var(--tj-cream)]' : ''}`}
          >
            <span className="block truncate font-[var(--tj-body)] text-sm">{h.label}</span>
            <span className={`${SMALL_CAPS} block truncate text-[0.55rem] opacity-70`}>{h.sub}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
