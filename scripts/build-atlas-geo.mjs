#!/usr/bin/env node
/**
 * Precomputes the atlas's geography layers into public/data/atlas-geo.json,
 * all in the 975x610 Albers USA map units the state shapes use:
 *
 * - contours: lines of equal distance (miles, great-circle) to the nearest
 *   Trader Joe's, by marching squares over a grid
 * - far: grid cells more than FAR_MI from any store, run-length merged into
 *   one path (hatched on the map)
 * - territories: each store's Voronoi cell (half-plane clipping against its
 *   nearest neighbors), in map units
 * - farthest: the spot in the lower 48 farthest from any store, its nearest
 *   store and distance, and the empty circle around it
 * - stats: nearest-neighbor clustering (Clark-Evans) and a multi-scale
 *   clustering curve (Ripley's L) for the stats panel
 *
 * Re-run after stores.json / store-coords.json change:
 *   node scripts/build-atlas-geo.mjs
 */
import fs from 'node:fs'
import { geoAlbersUsa, geoCircle, geoPath } from 'd3-geo'

const projection = geoAlbersUsa().scale(1300).translate([487.5, 305])
const coords = JSON.parse(fs.readFileSync('public/data/store-coords.json', 'utf8'))
const map = JSON.parse(fs.readFileSync('public/data/us-map.json', 'utf8'))

const R_MI = 3958.8
const rad = Math.PI / 180
function miles([lng1, lat1], [lng2, lat2]) {
  const dLat = (lat2 - lat1) * rad
  const dLng = (lng2 - lng1) * rad
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2
  return 2 * R_MI * Math.asin(Math.min(1, Math.sqrt(a)))
}
const r1 = (n) => Math.round(n * 10) / 10

const stores = Object.entries(coords).map(([n, ll]) => ({ n, ll, p: projection(ll) })).filter((s) => s.p)
console.log(`${stores.length} stores`)

// ── Distance field ────────────────────────────────────────────────────────
const STEP = 2.5
const W = map.width
const H = map.height
const nx = Math.ceil(W / STEP) + 1
const ny = Math.ceil(H / STEP) + 1
const field = new Float32Array(nx * ny)
const nearest = new Int32Array(nx * ny)
for (let j = 0; j < ny; j++) {
  for (let i = 0; i < nx; i++) {
    const ll = projection.invert([i * STEP, j * STEP])
    let best = Infinity
    let who = -1
    if (ll) {
      for (let s = 0; s < stores.length; s++) {
        const d = miles(ll, stores[s].ll)
        if (d < best) {
          best = d
          who = s
        }
      }
    }
    field[j * nx + i] = best
    nearest[j * nx + i] = who
  }
}

// ── Contours (marching squares, linear interpolation) ─────────────────────
const LEVELS = [30, 60, 120, 240]
function contour(level) {
  const segs = []
  const v = (i, j) => field[j * nx + i]
  const lerp = (a, b, va, vb) => a + ((level - va) / (vb - va)) * (b - a)
  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const a = v(i, j), b = v(i + 1, j), c = v(i + 1, j + 1), d = v(i, j + 1)
      if (![a, b, c, d].every(Number.isFinite)) continue
      const x0 = i * STEP, y0 = j * STEP, x1 = x0 + STEP, y1 = y0 + STEP
      const pts = []
      if ((a < level) !== (b < level)) pts.push([lerp(x0, x1, a, b), y0])
      if ((b < level) !== (c < level)) pts.push([x1, lerp(y0, y1, b, c)])
      if ((c < level) !== (d < level)) pts.push([lerp(x1, x0, c, d), y1])
      if ((d < level) !== (a < level)) pts.push([x0, lerp(y1, y0, d, a)])
      if (pts.length === 2) segs.push(pts)
      else if (pts.length === 4) segs.push([pts[0], pts[1]], [pts[2], pts[3]])
    }
  }
  return joinSegments(segs)
}
// Chain touching segments into polylines so the path is short and smooth.
function joinSegments(segs) {
  const key = ([x, y]) => `${r1(x)},${r1(y)}`
  const ends = new Map()
  const add = (k, idx) => (ends.get(k) ?? ends.set(k, []).get(k)).push(idx)
  segs.forEach((s, idx) => {
    add(key(s[0]), idx)
    add(key(s[1]), idx)
  })
  const used = new Uint8Array(segs.length)
  const lines = []
  for (let s = 0; s < segs.length; s++) {
    if (used[s]) continue
    used[s] = 1
    const line = [segs[s][0], segs[s][1]]
    for (const dir of [1, -1]) {
      for (;;) {
        const tip = dir === 1 ? line[line.length - 1] : line[0]
        const next = (ends.get(key(tip)) ?? []).find((idx) => !used[idx])
        if (next === undefined) break
        used[next] = 1
        const [p, q] = segs[next]
        const other = key(p) === key(tip) ? q : p
        if (dir === 1) line.push(other)
        else line.unshift(other)
      }
    }
    lines.push(line)
  }
  return lines
}
const pathOf = (lines) => lines.map((l) => 'M' + l.map(([x, y]) => `${r1(x)},${r1(y)}`).join('L')).join('')

// Label spots: points along the longest lines, kept apart from each other.
function labelSpots(lines, max = 7, gap = 110) {
  const spots = []
  for (const l of [...lines].sort((a, b) => b.length - a.length)) {
    if (l.length < 12) break
    for (const at of [0.5, 0.2, 0.8]) {
      const p = l[Math.floor(l.length * at)]
      const q = l[Math.min(l.length - 1, Math.floor(l.length * at) + 2)]
      if (spots.some((s) => Math.hypot(s[0] - p[0], s[1] - p[1]) < gap)) continue
      const angle = (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI
      spots.push([r1(p[0]), r1(p[1]), Math.round(((angle + 90) % 180) - 90)])
      if (spots.length >= max) return spots
    }
  }
  return spots
}

// ── Far cells (> FAR_MI), run-length merged per row ───────────────────────
const FAR_MI = 120
let far = ''
for (let j = 0; j < ny - 1; j++) {
  let start = -1
  for (let i = 0; i <= nx - 1; i++) {
    const isFar = i < nx - 1 && field[j * nx + i] > FAR_MI && field[j * nx + i] !== Infinity
    if (isFar && start < 0) start = i
    if (!isFar && start >= 0) {
      far += `M${r1(start * STEP - STEP / 2)},${r1(j * STEP - STEP / 2)}h${r1((i - start) * STEP)}v${STEP}h${r1(-(i - start) * STEP)}z`
      start = -1
    }
  }
}

// ── Territories: Voronoi cells by half-plane clipping ─────────────────────
const BBOX = [[-20, -20], [W + 20, -20], [W + 20, H + 20], [-20, H + 20]]
function clip(poly, a, b) {
  // Keep the side of the perpendicular bisector of a-b that contains a.
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2
  const nxv = b[0] - a[0], nyv = b[1] - a[1]
  const side = (p) => (p[0] - mx) * nxv + (p[1] - my) * nyv
  const out = []
  for (let k = 0; k < poly.length; k++) {
    const p = poly[k], q = poly[(k + 1) % poly.length]
    const sp = side(p), sq = side(q)
    if (sp <= 0) out.push(p)
    if ((sp < 0 && sq > 0) || (sp > 0 && sq < 0)) {
      const t = sp / (sp - sq)
      out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])])
    }
  }
  return out
}
const territories = {}
for (const s of stores) {
  const dist = (o) => Math.hypot(o.p[0] - s.p[0], o.p[1] - s.p[1])
  const others = stores.filter((o) => o !== s && (o.p[0] !== s.p[0] || o.p[1] !== s.p[1])).sort((a, b) => dist(a) - dist(b))
  let poly = BBOX
  for (const o of others) {
    // A store more than twice as far as the cell's farthest corner can't cut it,
    // and neither can anything farther; stop there (exact, not a nearest-k guess).
    const reach = Math.max(...poly.map(([x, y]) => Math.hypot(x - s.p[0], y - s.p[1])))
    if (dist(o) > 2 * reach) break
    poly = clip(poly, s.p, o.p)
    if (poly.length < 3) break
  }
  if (poly.length >= 3) territories[s.n] = 'M' + poly.map(([x, y]) => `${r1(x)},${r1(y)}`).join('L') + 'Z'
}

// ── Farthest point in the lower 48 ────────────────────────────────────────
const inLower48 = ([lng, lat]) => lat > 24.4 && lat < 49.5 && lng > -125 && lng < -66.8
// Land test against the lower-48 state shapes (polygons parsed from the SVG paths).
const polys = map.regions
  .filter((r) => !['AK', 'HI'].includes(r.id))
  .flatMap((r) => r.d.split(/Z/i).filter(Boolean).map((part) => part.replace(/^M/i, '').split(/L|M/i).map((xy) => xy.split(',').map(Number))))
function onLand([x, y]) {
  let inside = false
  for (const poly of polys) {
    for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) {
      const [xa, ya] = poly[a], [xb, yb] = poly[b]
      if (ya > y !== yb > y && x < ((xb - xa) * (y - ya)) / (yb - ya) + xa) inside = !inside
    }
  }
  return inside
}
const contours = LEVELS.map((level) => {
  const lines = contour(level)
  return { miles: level, d: pathOf(lines), labels: labelSpots(lines).filter(([x, y]) => onLand([x, y])) }
})

let far0 = { d: -1 }
for (let j = 0; j < ny; j++) {
  for (let i = 0; i < nx; i++) {
    const d = field[j * nx + i]
    if (!(d > far0.d) || d === Infinity) continue
    const pt = [i * STEP, j * STEP]
    const ll = projection.invert(pt)
    if (!ll || !inLower48(ll) || !onLand(pt)) continue
    far0 = { d, ll, pt }
  }
}
// Refine on a fine local grid around the coarse best.
let best = far0
for (let dy = -3; dy <= 3; dy += 0.1) {
  for (let dx = -3; dx <= 3; dx += 0.1) {
    const pt = [far0.pt[0] + dx, far0.pt[1] + dy]
    const ll = projection.invert(pt)
    if (!ll || !onLand(pt)) continue
    let d = Infinity
    for (const s of stores) d = Math.min(d, miles(ll, s.ll))
    if (d > best.d) best = { d, ll, pt }
  }
}
let nearestStore = null
for (const s of stores) if (!nearestStore || miles(best.ll, s.ll) < miles(best.ll, nearestStore.ll)) nearestStore = s
const stateAt = map.regions.find((r) => !['AK', 'HI'].includes(r.id) && (() => {
  const ps = r.d.split(/Z/i).filter(Boolean).map((part) => part.replace(/^M/i, '').split(/L|M/i).map((xy) => xy.split(',').map(Number)))
  let inside = false
  for (const poly of ps) for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) {
    const [xa, ya] = poly[a], [xb, yb] = poly[b]
    if (ya > best.pt[1] !== yb > best.pt[1] && best.pt[0] < ((xb - xa) * (best.pt[1] - ya)) / (yb - ya) + xa) inside = !inside
  }
  return inside
})())
const circle = geoPath(projection)(geoCircle().center(best.ll).radius(best.d / (R_MI * rad)).precision(2)())
const farthest = {
  x: r1(best.pt[0]),
  y: r1(best.pt[1]),
  lng: +best.ll[0].toFixed(3),
  lat: +best.ll[1].toFixed(3),
  miles: Math.round(best.d),
  store: nearestStore.n,
  state: stateAt?.id ?? null,
  circle: circle.replace(/(\d+\.\d)\d+/g, '$1'),
}

// ── Clustering statistics ─────────────────────────────────────────────────
const l48 = stores.filter((s) => inLower48(s.ll))
const nn = l48.map((s) => Math.min(...l48.filter((o) => o !== s).map((o) => miles(s.ll, o.ll))))
const meanNN = nn.reduce((a, b) => a + b, 0) / nn.length
const AREA_SQMI = 3119885 // lower 48 total area (US Census)
const n = l48.length
const expected = 0.5 / Math.sqrt(n / AREA_SQMI)
const se = 0.26136 / Math.sqrt((n * n) / AREA_SQMI)
const R = meanNN / expected
const z = (meanNN - expected) / se
// Ripley's L(d) - d: observed pairs within d vs complete spatial randomness (no edge correction).
const pairsWithin = (d) => {
  let c = 0
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) if (miles(l48[a].ll, l48[b].ll) <= d) c++
  return 2 * c
}
const ripley = [5, 10, 25, 50, 100, 200, 300, 500].map((d) => {
  const K = (AREA_SQMI * pairsWithin(d)) / (n * n)
  return [d, Math.round(Math.sqrt(K / Math.PI) - d)]
})
const stats = {
  stores: n,
  meanNearestMi: +meanNN.toFixed(1),
  expectedMi: +expected.toFixed(1),
  ratio: +R.toFixed(3),
  z: +z.toFixed(1),
  medianNearestMi: +[...nn].sort((a, b) => a - b)[Math.floor(nn.length / 2)].toFixed(1),
  loneliest: (() => {
    const i = nn.indexOf(Math.max(...nn))
    return { store: l48[i].n, miles: Math.round(nn[i]) }
  })(),
  ripley,
}

const out = { levels: LEVELS, farMiles: FAR_MI, contours, far, territories, farthest, stats }
fs.writeFileSync('public/data/atlas-geo.json', JSON.stringify(out))
const kb = (fs.statSync('public/data/atlas-geo.json').size / 1024).toFixed(0)
console.log(`Wrote public/data/atlas-geo.json (${kb} KB)`)
console.log('farthest', JSON.stringify({ ...farthest, circle: undefined }))
console.log('stats', JSON.stringify(stats))
