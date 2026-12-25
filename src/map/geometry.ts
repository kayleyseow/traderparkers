// Shared layout of the US map canvas, used by the Pantry/Encyclopedia map
// (UsMap) and the /map atlas. Everything is in the 975x610 Albers USA units
// the state shapes were projected into (scripts/build-us-map.mjs).

export type MapRegion = { id: string; state: string; name: string; d: string; centroid: [number, number] }
export type MapData = { width: number; height: number; nation: string; regions: MapRegion[] }
export type View = { x: number; y: number; w: number; h: number }

// Northeast inset: the crop of the main map it magnifies, and where the
// magnified copy sits to the right of Maine.
export const NE_CROP = { x: 798, y: 151, w: 138, h: 141 }
export const NE_BOX = { x: 985, y: 18, w: 330 }
export const NE_SCALE = NE_BOX.w / NE_CROP.w
export const NE_BOX_H = NE_CROP.h * NE_SCALE
export const VIEW_W = NE_BOX.x + NE_BOX.w + 8
// Vintage compass-star engraving in the open water below the inset.
export const COMPASS = { x: 1038, y: 418, size: 224 }
// North is straight up on the map.
export const COMPASS_NORTH_DEG = 0
// Room below the compass for its S label.
export const VIEW_H = Math.max(610, NE_BOX.y + NE_BOX_H + 8, COMPASS.y + COMPASS.size + 30)
export const FULL_VIEW: View = { x: 0, y: 0, w: VIEW_W, h: VIEW_H }
export const MAX_ZOOM = 4

export function clampView(v: View, maxZoom = MAX_ZOOM): View {
  const w = Math.min(VIEW_W, Math.max(VIEW_W / maxZoom, v.w))
  const h = (w * VIEW_H) / VIEW_W
  return { w, h, x: Math.min(VIEW_W - w, Math.max(0, v.x)), y: Math.min(VIEW_H - h, Math.max(0, v.y)) }
}

export function starPath(cx: number, cy: number, r: number) {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const rad = i % 2 === 0 ? r : r * 0.45
    return `${(cx + rad * Math.cos(a)).toFixed(2)},${(cy + rad * Math.sin(a)).toFixed(2)}`
  })
  return `M${pts.join('L')}Z`
}

/** Is a main-map point inside the Northeast crop (and so also drawn in the inset)? */
export function inNeCrop(x: number, y: number) {
  return x > NE_CROP.x && x < NE_CROP.x + NE_CROP.w && y > NE_CROP.y && y < NE_CROP.y + NE_CROP.h
}

/** A point clicked inside the Northeast close-up, converted back to main-map units (others pass through). */
export function fromInset(x: number, y: number): [number, number] {
  if (x < NE_BOX.x || x > NE_BOX.x + NE_BOX.w || y < NE_BOX.y || y > NE_BOX.y + NE_BOX_H) return [x, y]
  return [NE_CROP.x + (x - NE_BOX.x) / NE_SCALE, NE_CROP.y + (y - NE_BOX.y) / NE_SCALE]
}

/** Width and height of each state's outline. */
export function regionBoxes(map: MapData | null) {
  const out = new Map<string, { w: number; h: number }>()
  for (const r of map?.regions ?? []) {
    const n = r.d.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? []
    const xs = n.filter((_, i) => i % 2 === 0)
    const ys = n.filter((_, i) => i % 2 === 1)
    out.set(r.id, { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) })
  }
  return out
}

export function hash(str: string) {
  let h = 0
  for (const c of str) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return h
}

// Encyclopedia heat map: no bag is blacked out; more designs, deeper TJ red.
export function heatFill(count: number) {
  return ['#2a1f14', '#cc5f55', '#9a151b', '#6b0c10'][Math.min(count, 3)]
}

// No bag (yet): warm faded gray with the same thin ink outline as every state.
export const NOBAG = { fill: '#8c8574', outline: 'var(--tj-ink)', outlineWidth: 0.8, outlineOpacity: 0.85 }

// City bags' cities on the 975x610 Albers USA canvas (same projection as
// scripts/build-store-points.mjs: geoAlbersUsa().scale(1300).translate([487.5, 305])).
export const CITY_POINTS: Record<string, [number, number]> = {
  'or-portland': [79.5, 90.1],
  'il-chicago': [638.2, 226.1],
  'pa-philadelphia': [854.2, 237.1],
  'ma-boston': [908.7, 167.1],
  'tn-nashville': [665.1, 355.1],
  'ga-atlanta': [715, 405.1],
}

// Sticker spots for states with more than one bag (catalog map), same projection as above.
export const MULTI_SPOTS: Record<string, [number, number]> = {
  'ca-norcal': [70, 222],
  'ca-socal': [92, 384],
  'nv': [128, 212],
  'nv-poker-chips': [156, 296],
  'az': [208, 344],
  'az-sonoran-voyage': [212, 430],
  'ga': [756, 462],
  'ga-atlanta': [720, 414],
  'tn': [706, 350],
  'tn-nashville': [650, 356],
}

// Every sticker on the catalog map's main view is the same size.
export const CATALOG_STICKER = 60
// Inset stickers are drawn in main-map units and magnified by NE_SCALE, so this lands near CATALOG_STICKER on screen.
export const CATALOG_INSET_STICKER = 24
