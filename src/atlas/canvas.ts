import { NE_CROP, type View } from '../map/geometry'

// The atlas canvas is just the map itself (975x610 Albers USA units, with
// Alaska and Hawaii in their usual corner). The Pantry/Encyclopedia map keeps
// its wider canvas with the Northeast box beside Maine; the atlas's close-up
// is an optional lens that rises out over the Atlantic instead.
export const ATLAS_W = 975
export const ATLAS_H = 610
export const ATLAS_FULL: View = { x: 0, y: 0, w: ATLAS_W, h: ATLAS_H }

// Extra room the view may scroll past the map's bottom edge, as a fraction of
// the view's height. Normally 0; the road trip raises it so a stop on the Gulf
// coast can sit above the trip's card instead of under it.
let bottomSlack = 0
export const setBottomSlack = (f: number) => {
  bottomSlack = Math.max(0, f)
}

export function clampAtlas(v: View, maxZoom: number): View {
  const w = Math.min(ATLAS_W, Math.max(ATLAS_W / maxZoom, v.w))
  const h = (w * ATLAS_H) / ATLAS_W
  return { w, h, x: Math.min(ATLAS_W - w, Math.max(0, v.x)), y: Math.min(ATLAS_H - h + h * bottomSlack, Math.max(0, v.y)) }
}

// The Northeast close-up: the same crop as the Pantry map's, magnified into a
// box over the Atlantic and the Southeast, below and left of where it comes from.
const LENS_W = 250
export const LENS = { x: 712, y: 318, w: LENS_W, h: (NE_CROP.h * LENS_W) / NE_CROP.w }
export const LENS_SCALE = LENS.w / NE_CROP.w

/** A point inside the open close-up, converted back to main-map units (others pass through). */
export function fromLens(x: number, y: number, open: boolean): [number, number] {
  if (!open || x < LENS.x || x > LENS.x + LENS.w || y < LENS.y || y > LENS.y + LENS.h) return [x, y]
  return [NE_CROP.x + (x - LENS.x) / LENS_SCALE, NE_CROP.y + (y - LENS.y) / LENS_SCALE]
}

/**
 * CSS transform that shrinks the close-up box exactly onto the dashed crop
 * rectangle it magnifies, so it can rise out of it and sink back in.
 */
export const LENS_CLOSED = (() => {
  const s = NE_CROP.w / LENS.w
  return `translate(${NE_CROP.x - LENS.x * s}px, ${NE_CROP.y - LENS.y * s}px) scale(${s})`
})()

/**
 * Quick jumps, west to east. Metros frame their own stores (every store
 * within `mi` miles of the center), so each lands at a useful zoom; the two
 * regional ones use a fixed box in map units.
 */
export type Jump = { id: string; label: string } & ({ center: [number, number]; mi: number } | { box: [number, number, number, number] })
export const JUMPS: Jump[] = [
  { id: 'seattle', label: 'Seattle', center: [-122.3, 47.6], mi: 30 },
  { id: 'portland', label: 'Portland', center: [-122.7, 45.5], mi: 20 },
  { id: 'bay', label: 'Bay Area', center: [-122.2, 37.6], mi: 45 },
  { id: 'la', label: 'Los Angeles', center: [-118.2, 34.05], mi: 45 },
  { id: 'sd', label: 'San Diego', center: [-117.15, 32.9], mi: 30 },
  { id: 'phoenix', label: 'Phoenix', center: [-111.95, 33.5], mi: 30 },
  { id: 'denver', label: 'Denver', center: [-104.95, 39.7], mi: 30 },
  { id: 'dfw', label: 'Dallas–Fort Worth', center: [-97.0, 32.85], mi: 35 },
  { id: 'houston', label: 'Houston', center: [-95.45, 29.8], mi: 30 },
  { id: 'chicago', label: 'Chicago', center: [-87.85, 41.9], mi: 35 },
  { id: 'atlanta', label: 'Atlanta', center: [-84.35, 33.85], mi: 30 },
  { id: 'florida', label: 'Florida', box: [680, 445, 860, 605] },
  { id: 'dc', label: 'Washington DC', center: [-77.1, 38.95], mi: 30 },
  { id: 'philly', label: 'Philadelphia', center: [-75.2, 40.0], mi: 25 },
  { id: 'nyc', label: 'New York', center: [-73.97, 40.75], mi: 30 },
  { id: 'boston', label: 'Boston', center: [-71.1, 42.36], mi: 30 },
  { id: 'northeast', label: 'Northeast', box: [780, 125, 945, 300] },
]
