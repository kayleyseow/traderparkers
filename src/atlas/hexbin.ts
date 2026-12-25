import { inNeCrop } from '../map/geometry'
import type { AtlasData } from './types'

// Pointy-top hexagons, this many map units from center to corner.
export const HEX = 9
const SQ3 = Math.sqrt(3)

export type Hex = { q: number; r: number; x: number; y: number; count: number; z: number }

const center = (q: number, r: number): [number, number] => [HEX * SQ3 * (q + r / 2), HEX * 1.5 * r]

function toHex(x: number, y: number) {
  const qf = ((SQ3 / 3) * x - y / 3) / HEX
  const rf = ((2 / 3) * y) / HEX
  let q = Math.round(qf)
  let r = Math.round(rf)
  const s = Math.round(-qf - rf)
  const dq = Math.abs(q - qf), dr = Math.abs(r - rf), ds = Math.abs(s - (-qf - rf))
  if (dq > dr && dq > ds) q = -r - s
  else if (dr > ds) r = -q - s
  return [q, r]
}

export const hexPath = (x: number, y: number, size = HEX) =>
  'M' +
  Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 180) * (60 * i - 30)
    return `${(x + size * Math.cos(a)).toFixed(1)},${(y + size * Math.sin(a)).toFixed(1)}`
  }).join('L') +
  'Z'

const CACHE = new WeakMap<AtlasData, { hexes: Hex[]; neighbors: number }>()

/**
 * Store counts on a hexagon grid over the lower 48, and each hexagon's
 * Getis-Ord Gi* z-score (binary weights: itself and every hexagon within
 * two rings). Gi* > 1.96 is a hot spot at 95% confidence, > 2.58 at 99%.
 */
export function hexbin(d: AtlasData) {
  const hit = CACHE.get(d)
  if (hit) return hit
  const ctx = document.createElement('canvas').getContext('2d')!
  const land = new Path2D(d.map.nation)
  const skip = d.map.regions.filter((r) => r.id === 'AK' || r.id === 'HI').map((r) => new Path2D(r.d))
  const onLand = (x: number, y: number) => ctx.isPointInPath(land, x, y) && !skip.some((p) => ctx.isPointInPath(p, x, y))

  const counts = new Map<string, number>()
  for (const [x, y] of Object.values(d.storePoints)) {
    const [q, r] = toHex(x, y)
    const key = `${q},${r}`
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  const hexes: Hex[] = []
  const rMax = Math.ceil(d.map.height / (HEX * 1.5)) + 1
  for (let r = -1; r <= rMax; r++) {
    for (let q = -Math.ceil(r / 2) - 1; q <= Math.ceil(d.map.width / (HEX * SQ3)) - Math.floor(r / 2) + 1; q++) {
      const [x, y] = center(q, r)
      const count = counts.get(`${q},${r}`) ?? 0
      // Keep land hexagons, plus any coastal one that holds a store.
      if (count === 0 && !onLand(x, y)) continue
      if (count === 0 && x > 940) continue
      hexes.push({ q, r, x, y, count, z: 0 })
    }
  }
  const n = hexes.length
  const mean = hexes.reduce((a, h) => a + h.count, 0) / n
  const sd = Math.sqrt(hexes.reduce((a, h) => a + h.count * h.count, 0) / n - mean * mean)
  const index = new Map(hexes.map((h, i) => [`${h.q},${h.r}`, i]))
  const RINGS = 2
  for (const h of hexes) {
    let sum = 0
    let w = 0
    for (let dq = -RINGS; dq <= RINGS; dq++) {
      for (let dr = Math.max(-RINGS, -dq - RINGS); dr <= Math.min(RINGS, -dq + RINGS); dr++) {
        const j = index.get(`${h.q + dq},${h.r + dr}`)
        if (j === undefined) continue
        sum += hexes[j].count
        w++
      }
    }
    const denom = sd * Math.sqrt((n * w - w * w) / (n - 1))
    h.z = denom ? (sum - mean * w) / denom : 0
  }
  const out = { hexes, neighbors: 3 * RINGS * (RINGS + 1) + 1 }
  CACHE.set(d, out)
  return out
}

/** Whether a hexagon also shows in the Northeast close-up. */
export const hexInInset = (h: Hex) => inNeCrop(h.x, h.y)
