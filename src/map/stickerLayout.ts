import type { EncyclopediaBag } from '../types'
import { NE_CROP, hash, type MapData } from './geometry'

export type OpenTest = (x: number, y: number) => boolean

/**
 * Open water (and other non-land space) on the main map, for moving
 * overlapping stickers out to with a leader line; and the same inside the
 * Northeast inset (in main-map units), kept clear of its frame.
 */
export function openWaterTests(map: MapData | null): { main: OpenTest; inset: OpenTest } | null {
  if (!map) return null
  const ctx = document.createElement('canvas').getContext('2d')
  if (!ctx) return null
  const land = new Path2D(map.nation)
  const m = 3
  return {
    main: (x, y) =>
      x > 4 &&
      x < map.width - 4 &&
      y > 4 &&
      y < map.height - 4 &&
      !(x > NE_CROP.x - 6 && x < NE_CROP.x + NE_CROP.w + 6 && y > NE_CROP.y - 6 && y < NE_CROP.y + NE_CROP.h + 6) &&
      !ctx.isPointInPath(land, x, y),
    inset: (x, y) =>
      x > NE_CROP.x + m &&
      x < NE_CROP.x + NE_CROP.w - m &&
      y > NE_CROP.y + m &&
      y < NE_CROP.y + NE_CROP.h - m &&
      !ctx.isPointInPath(land, x, y),
  }
}

export type Placed = { size: number; cx: number; cy: number; spot: boolean; owned: { entry: EncyclopediaBag } }

// Sticker layouts are the same every time a map mounts (e.g. switching Gallery <-> Dictionary),
// so the open-water search runs once per page load, not once per map instance.
const CALLOUT_CACHE = new Map<string, [number, number, boolean][]>()

/**
 * Big stickers keep their spot; any sticker that would overlap one already placed
 * moves to the nearest open water that fits it, joined back by a dashed leader.
 * Mutates the items' cx/cy/spot in place.
 */
export function calloutOverlaps(items: Placed[], open: OpenTest | undefined, inset: boolean, mapSize: { width: number; height: number }) {
  if (!open) return
  const area = inset
    ? { x0: NE_CROP.x, y0: NE_CROP.y, x1: NE_CROP.x + NE_CROP.w, y1: NE_CROP.y + NE_CROP.h, step: 2 }
    : { x0: 0, y0: 0, x1: mapSize.width, y1: mapSize.height, step: 6 }
  const key = (inset ? 'inset|' : '') + items.map((i) => `${i.cx},${i.cy},${i.size},${i.spot}`).join('|')
  const cached = CALLOUT_CACHE.get(key)
  if (cached) {
    items.forEach((p, i) => ([p.cx, p.cy, p.spot] = cached[i]))
    return
  }
  // Slight touching is fine (the bag photos have soft margins); real overlaps are not.
  const GAP = inset ? 1 : 2
  // Bounding box of the (about 4:5) bag photo after its little tilt.
  const rect = (p: Placed) => {
    const t = (Math.abs((hash(p.owned.entry.id) % 21) - 10) * Math.PI) / 180
    const w = p.size * 0.8
    const h = p.size
    return { w: w * Math.cos(t) + h * Math.sin(t) + GAP, h: w * Math.sin(t) + h * Math.cos(t) + GAP }
  }
  const hits = (a: Placed, b: Placed) => {
    const ra = rect(a)
    const rb = rect(b)
    return Math.abs(a.cx - b.cx) * 2 < ra.w + rb.w && Math.abs(a.cy - b.cy) * 2 < ra.h + rb.h
  }
  const fitsWater = (x: number, y: number, size: number) => {
    const hw = (size * 0.8) / 2
    const hh = size / 2
    for (const fx of [-1, 0, 1]) for (const fy of [-1, 0, 1]) if (!open(x + fx * hw, y + fy * hh)) return false
    return true
  }
  const done: Placed[] = []
  const order = [...items].sort((a, b) => Number(b.spot) - Number(a.spot) || b.size - a.size)
  const free = (q: Placed) => !done.some((d) => hits(q, d))
  for (const p of order) {
    if (p.spot || free(p)) {
      done.push(p)
      continue
    }
    // First try nudging it while staying over land.
    let moved = false
    for (const r of [0.15, 0.3, 0.45, 0.6]) {
      for (let a = 0; a < 8 && !moved; a++) {
        const x = p.cx + Math.cos((a * Math.PI) / 4) * r * p.size
        const y = p.cy + Math.sin((a * Math.PI) / 4) * r * p.size
        const q = { ...p, cx: x, cy: y }
        const inBox = !inset || (x > area.x0 + q.size * 0.45 && x < area.x1 - q.size * 0.45 && y > area.y0 + q.size * 0.55 && y < area.y1 - q.size * 0.55)
        if (inBox && !open(x, y) && free(q)) {
          Object.assign(p, { cx: x, cy: y })
          moved = true
        }
      }
      if (moved) break
    }
    if (moved) {
      done.push(p)
      continue
    }
    let best: [number, number] | null = null
    let bestD = Infinity
    for (let y = area.y0 + area.step; y < area.y1; y += area.step) {
      for (let x = area.x0 + area.step; x < area.x1; x += area.step) {
        const d = (x - p.cx) ** 2 + (y - p.cy) ** 2
        if (d >= bestD) continue
        if (!fitsWater(x, y, p.size)) continue
        if (done.some((q) => hits({ ...p, cx: x, cy: y }, q))) continue
        best = [x, y]
        bestD = d
      }
    }
    if (best) {
      p.cx = best[0]
      p.cy = best[1]
      p.spot = true
    }
    done.push(p)
  }
  CALLOUT_CACHE.set(key, items.map((p) => [p.cx, p.cy, p.spot]))
}
