import { starPath } from '../../map/geometry'
import { ATLAS_H, ATLAS_W } from '../canvas'
import { ATLAS_MAX_ZOOM } from '../useZoom'
import type { AtlasData } from '../types'
import { LabelGrid, SIDES, labelScale, inView, sideBox, sideText, textWidth, type Box } from '../labels'
import { useJson } from '../useJson'
import { placeStateNames } from './stateNames'
import { placeLandmarks, type Landmark } from './landmarks'
import type { AtlasOverlay, DrawContext } from '../types'

/** scripts/build-cities.mjs: t1 = big cities and capitals (p = population in thousands, c = capital); t2 = store towns (k = stores). */
export type Cities = {
  t1: { n: string; s: string; x: number; y: number; p: number; c?: 1 }[]
  t2: { n: string; s: string; x: number; y: number; k: number }[]
}

// Zoom (on screen, so the close-up's magnification counts) where each tier shows.
export const TIER1_ZOOM = 1.5
export const TIER2_ZOOM = 4

type Placed = { key: string; x: number; y: number; size: number; text: string; state: string; tx: ReturnType<typeof sideText>; mark: 'dot' | 'star' | 'tiny'; big?: boolean }

const BY_PLACE = new WeakMap<AtlasData, Map<string, string[]>>()
/** Store numbers by "city|ST" (lowercase city), so a place's name can find its stores. */
function storesByPlace(d: AtlasData) {
  let m = BY_PLACE.get(d)
  if (!m) {
    m = new Map()
    for (const [n, st] of d.stores) {
      if (!st.city) continue
      const key = `${st.city.toLowerCase()}|${st.state}`
      m.set(key, [...(m.get(key) ?? []), n])
    }
    BY_PLACE.set(d, m)
  }
  return m
}

function place(cities: Cities, ctx: DrawContext, landmarks: Landmark[] | null): Placed[] {
  const { scale, zoom, view, unitPx, inset } = ctx
  const eff = scale * zoom
  if (eff < TIER1_ZOOM) return []
  const u = 1 / (unitPx * eff) // map units per screen pixel
  const fit = labelScale(unitPx)
  const grid = new LabelGrid(40 * u)
  // Make room for the state names when they're on.
  if (ctx.layers.has('states')) for (const s of placeStateNames(ctx)) grid.add(s.box)
  // And for the landmark pins and their names, which go in first.
  if (landmarks && ctx.layers.has('landmarks')) {
    const lm = placeLandmarks(landmarks, ctx)
    lm.pins.forEach((b) => grid.add(b))
    lm.labels.forEach(({ box }) => grid.add(box))
  }
  // And for the open store's pin (about 22 px wide, 30 tall, standing on the store), so no name runs under it.
  const pin = ctx.activeStore ? ctx.data.storePoints[ctx.activeStore] : undefined
  if (pin) grid.add([pin[0] - 11 * u, pin[1] - 32 * u, pin[0] + 11 * u, pin[1] + 5 * u])
  const out: Placed[] = []
  const margin = 60 * u
  const tryPlace = (key: string, x: number, y: number, text: string, state: string, sizePx: number, markPx: number, mark: Placed['mark'], big?: boolean) => {
    if (!inView(view, x, y, margin)) return
    const size = sizePx * fit * u
    const w = textWidth(text, size)
    const h = size * 1.05
    const r = markPx * u
    const markBox: Box = [x - r, y - r, x + r, y + r]
    for (const side of SIDES) {
      const box = sideBox(side, x, y, w, h, r + 2 * u)
      // The close-up is a small window: keep its labels whole.
      if (inset && !(inView(view, box[0], box[1]) && inView(view, box[2], box[3]))) continue
      const pad: Box = [box[0] - 2 * u, box[1], box[2] + 2 * u, box[3]]
      if (grid.tryAdd(markBox, pad)) {
        out.push({ key, x, y, size, text, state, tx: sideText(side, box), mark, big })
        return
      }
    }
  }
  for (const c of cities.t1) {
    const big = c.p >= 1000
    tryPlace(`1-${c.n}-${c.s}`, c.x, c.y, c.n, c.s, big ? 12.5 : c.p >= 300 ? 11 : 10, c.c ? 4.2 : 2.4, c.c ? 'star' : 'dot', big)
  }
  // Store towns are only worth the room once zoomed right in (and never in the close-up, which is small).
  if (eff >= TIER2_ZOOM && !inset) for (const t of cities.t2) tryPlace(`2-${t.n}-${t.s}`, t.x, t.y, t.n, t.s, 9, 1.4, 'tiny')
  return out
}

function Draw(ctx: DrawContext) {
  const cities = useJson<Cities>('cities.json')
  const landmarks = useJson<Landmark[]>('landmarks.json')
  if (!cities) return null
  const placed = place(cities, ctx, landmarks)
  const storesIn = storesByPlace(ctx.data)
  if (!placed.length) return null
  const u = 1 / (ctx.unitPx * ctx.scale * ctx.zoom)
  return (
    <g aria-hidden className="pointer-events-none font-[var(--tj-body)]">
      {placed.map((p) =>
        p.mark === 'star' ? (
          <path key={`m${p.key}`} d={starPath(p.x, p.y, 4.6 * u)} fill="var(--tj-red)" stroke="#fbf5e6" strokeWidth={0.9 * u} strokeLinejoin="round" />
        ) : (
          <circle
            key={`m${p.key}`}
            cx={p.x}
            cy={p.y}
            r={(p.mark === 'tiny' ? 1.4 : 2.3) * u}
            fill={p.mark === 'tiny' ? 'var(--tj-ink)' : '#fbf5e6'}
            stroke="var(--tj-ink)"
            strokeWidth={(p.mark === 'tiny' ? 0.4 : 1.1) * u}
          />
        ),
      )}
      {placed.map((p) => {
        // A place with Trader Joe's stores is clickable: one store opens its
        // card; several zoom in until they separate.
        const here = storesIn.get(`${p.text.toLowerCase()}|${p.state}`)
        const go = (e: React.MouseEvent) => {
          if (!here?.length) return
          e.stopPropagation()
          if (here.length === 1) return ctx.openStore(here[0], e)
          const pts = here.map((n) => ctx.data.storePoints[n]).filter(Boolean)
          const xs = pts.map((q) => q[0])
          const ys = pts.map((q) => q[1])
          const w = Math.max(...xs) - Math.min(...xs)
          const h = Math.max(...ys) - Math.min(...ys)
          const fitZoom = Math.min(ATLAS_W / (w * 2.2 || 1), ATLAS_H / (h * 2.2 || 1))
          const z = Math.min(ATLAS_MAX_ZOOM, Math.max(ctx.zoom * 1.6, fitZoom))
          ctx.flyTo((Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2, z)
        }
        return (
        <text
          key={p.key}
          onClick={here?.length ? go : undefined}
          className={here?.length ? 'pointer-events-auto cursor-pointer hover:fill-[var(--tj-red)] hover:underline' : undefined}
          {...p.tx}
          dy="0.35em"
          fill="var(--tj-ink)"
          stroke="#fbf5e6"
          strokeWidth={2.6 * u}
          strokeLinejoin="round"
          paintOrder="stroke"
          style={{ fontSize: p.size, fontWeight: p.big ? 700 : p.mark === 'tiny' ? 500 : 600, fontStyle: p.mark === 'tiny' ? 'italic' : undefined }}
        >
          {here?.length ? <title>{here.length === 1 ? 'Click for the store' : `${here.length} stores here. Click to zoom in`}</title> : null}
          {p.text}
        </text>
      
        )
      })}
    </g>
  )
}

/** G1: city names as you zoom in: the big cities and capitals first, then every town with a Trader Joe's. */
export const cityNamesOverlay: AtlasOverlay = {
  id: 'places',
  label: 'City names',
  group: 'Geography',
  z: 44,
  icon: (
    <svg aria-hidden width={12} height={12} viewBox="0 0 12 12" className="block shrink-0">
      <path d={starPath(6, 6, 5.5)} fill="var(--tj-red)" stroke="var(--tj-ink)" strokeWidth={0.7} />
    </svg>
  ),
  Draw,
  legend: () => (
    <>
      <li className="flex items-center gap-2">
        <svg aria-hidden width={12} height={12} viewBox="0 0 12 12" className="block shrink-0">
          <path d={starPath(6, 6, 5.5)} fill="var(--tj-red)" stroke="#fbf5e6" strokeWidth={0.7} />
        </svg>
        <span>State capital</span>
      </li>
      <li className="normal-case tracking-normal font-normal italic">Big cities show as you zoom in; every town with a Trader Joe’s at 4×.</li>
    </>
  ),
}
