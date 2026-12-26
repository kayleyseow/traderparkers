#!/usr/bin/env node
/**
 * Builds public/data/atlas-water.json for the atlas's Rivers & lakes layer
 * from Natural Earth's public-domain 1:10m GeoJSON, in the 975x610 Albers USA
 * map units the state shapes use:
 *
 * - rivers: the big US rivers (by name), cut to the parts inside the states,
 *   simplified, one path per river
 * - lakes: inland lakes and reservoirs that sit inside the states (the Great
 *   Lakes are already gaps in the state shapes, so they're only labeled)
 * - labels: a few river names, each with a short smoothed stretch of its
 *   river to set the name along, and lake names with an angle
 *
 * Download ne_10m_rivers_lake_centerlines.geojson and ne_10m_lakes.geojson
 * from github.com/nvkelso/natural-earth-vector (geojson/) into a folder, then:
 *
 *   node scripts/build-atlas-water.mjs <that folder>
 */
import fs from 'node:fs'
import path from 'node:path'
import { geoAlbersUsa } from 'd3-geo'

const dir = process.argv[2]
if (!dir) throw new Error('Usage: node scripts/build-atlas-water.mjs <folder with the Natural Earth geojson>')
const read = (f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))
const projection = geoAlbersUsa().scale(1300).translate([487.5, 305])
const map = JSON.parse(fs.readFileSync('public/data/us-map.json', 'utf8'))
const r1 = (n) => Math.round(n * 10) / 10

// ── Geometry helpers (shared shape with build-cities / build-atlas-geo) ────
const rings = map.regions
  .filter((r) => r.id !== 'DC')
  .flatMap((r) =>
    r.d
      .split(/Z/i)
      .filter((s) => s.trim())
      .map((part) => part.replace(/^M/i, '').split(/[LM]/i).map((xy) => xy.split(',').map(Number))),
  )
const segs = rings.flatMap((ring) => ring.map((p, i) => [p, ring[(i + 1) % ring.length]]))
function inStates([x, y]) {
  let inside = false
  for (const poly of rings)
    for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) {
      const [xa, ya] = poly[a], [xb, yb] = poly[b]
      if (ya > y !== yb > y && x < ((xb - xa) * (y - ya)) / (yb - ya) + xa) inside = !inside
    }
  return inside
}
function distToEdge([x, y]) {
  let best = Infinity
  for (const [[xa, ya], [xb, yb]] of segs) {
    if (Math.max(xa, xb) < x - best || Math.min(xa, xb) > x + best || Math.max(ya, yb) < y - best || Math.min(ya, yb) > y + best) continue
    const dx = xb - xa, dy = yb - ya
    const t = Math.max(0, Math.min(1, ((x - xa) * dx + (y - ya) * dy) / (dx * dx + dy * dy || 1)))
    best = Math.min(best, Math.hypot(x - xa - t * dx, y - ya - t * dy))
  }
  return best
}
// On US land, or within a hair of it (border rivers like the Rio Grande run along the edge).
const onUs = (p) => inStates(p) || distToEdge(p) < 2.5

function simplify(pts, tol) {
  if (pts.length < 3) return pts
  const keep = new Uint8Array(pts.length)
  keep[0] = keep[pts.length - 1] = 1
  const stack = [[0, pts.length - 1]]
  while (stack.length) {
    const [a, b] = stack.pop()
    const [xa, ya] = pts[a], [xb, yb] = pts[b]
    let best = -1, at = -1
    for (let i = a + 1; i < b; i++) {
      const [x, y] = pts[i]
      const d = Math.abs((yb - ya) * x - (xb - xa) * y + xb * ya - yb * xa) / (Math.hypot(xb - xa, yb - ya) || 1)
      if (d > best) (best = d), (at = i)
    }
    if (best > tol) {
      keep[at] = 1
      stack.push([a, at], [at, b])
    }
  }
  return pts.filter((_, i) => keep[i])
}
const pathOf = (lines) => lines.map((l) => 'M' + l.map(([x, y]) => `${r1(x)},${r1(y)}`).join('L')).join('')
const lengthOf = (l) => l.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) : 0), 0)

// ── Rivers ─────────────────────────────────────────────────────────────────
const RIVERS = [
  'Mississippi', 'Missouri', 'Ohio', 'Colorado', 'Columbia', 'Rio Grande', 'Arkansas', 'Tennessee', 'Red',
  'Platte', 'North Platte', 'South Platte', 'Yellowstone', 'Hudson', 'Potomac', 'Susquehanna', 'Connecticut',
  'Sacramento', 'San Joaquin', 'Brazos', 'Pecos', 'Gila', 'Green', 'Wabash', 'Savannah', 'Alabama', 'Willamette',
  'Kansas', 'Illinois', 'Cumberland', 'Canadian', 'Delaware', 'Minnesota', 'Wisconsin', 'Chattahoochee', 'Trinity',
  'Yukon', 'Niobrara', 'Cheyenne', 'James', 'Roanoke', 'Altamaha', 'Pearl', 'Tombigbee',
]
// (Natural Earth's 1:10m centerlines only carry a stub of the Snake, so it's left out.)
// Named on the map: [river, how far along its longest stretch (0-1) to put the name].
const LABELED = [
  ['Mississippi', 0.55],
  ['Missouri', 0.42],
  ['Ohio', 0.45],
  ['Colorado', 0.3],
  ['Columbia', 0.6],
  ['Rio Grande', 0.35],
  ['Arkansas', 0.45],
  ['Tennessee', 0.5],
]

const riversSrc = read('ne_10m_rivers_lake_centerlines.geojson')
const byName = new Map()
for (const f of riversSrc.features) {
  const name = f.properties.name
  if (!RIVERS.includes(name) || !f.geometry) continue
  const parts = f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates
  for (const part of parts) {
    let cur = []
    const flush = () => {
      if (cur.length > 1) (byName.get(name) ?? byName.set(name, []).get(name)).push(cur)
      cur = []
    }
    for (const ll of part) {
      const p = projection(ll)
      if (p && onUs(p)) cur.push(p)
      else flush()
    }
    flush()
  }
}
const rivers = []
const riverLines = new Map()
for (const [name, lines] of byName) {
  const kept = lines.map((l) => simplify(l, 0.35)).filter((l) => lengthOf(l) > 4)
  if (!kept.length) continue
  riverLines.set(name, kept)
  rivers.push({ n: name, d: pathOf(kept) })
}

// A smoothed stretch of the river, `len` map units long, centered `at` of the way along the given line, running left to right.
function stretch(line, at, len) {
  const total = lengthOf(line)
  const mid = total * at
  const from = Math.max(0, mid - len / 2), to = Math.min(total, mid + len / 2)
  const out = []
  let s = 0
  for (let i = 0; i < line.length; i++) {
    if (i) s += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1])
    if (s >= from && s <= to) out.push(line[i])
  }
  let pts = simplify(out, 6)
  for (let k = 0; k < 2; k++) {
    const next = [pts[0]]
    for (let i = 0; i < pts.length - 1; i++) {
      const [a, b] = [pts[i], pts[i + 1]]
      next.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]], [0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]])
    }
    next.push(pts[pts.length - 1])
    pts = next
  }
  if (pts[0][0] > pts[pts.length - 1][0]) pts.reverse()
  return pts
}
const labels = []
for (const [name, at] of LABELED) {
  const lines = riverLines.get(name)
  if (!lines) throw new Error(`No river named ${name}`)
  const longest = lines.reduce((a, b) => (lengthOf(b) > lengthOf(a) ? b : a))
  labels.push({ n: `${name} River`, kind: 'river', d: pathOf([stretch(longest, at, 180)]) })
}

// ── Lakes ──────────────────────────────────────────────────────────────────
const GREAT = ['Lake Superior', 'Lake Michigan', 'Lake Huron', 'Lake Erie', 'Lake Ontario']
const LAKE_LABELS = [...GREAT, 'Great Salt Lake', 'Lake Okeechobee', 'Lake Champlain']
const lakesSrc = read('ne_10m_lakes.geojson')
const lakes = []
for (const f of lakesSrc.features) {
  const { name, scalerank } = f.properties
  if (scalerank > 6 || !f.geometry) continue
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
  const outer = polys.map((poly) => poly[0].map((ll) => projection(ll)).filter(Boolean))
  const pts = outer.flat()
  if (!pts.length) continue
  // Principal axis, for an angled label that runs the long way across the lake.
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length
  const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length
  let sxx = 0, syy = 0, sxy = 0
  for (const [x, y] of pts) (sxx += (x - cx) ** 2), (syy += (y - cy) ** 2), (sxy += (x - cx) * (y - cy))
  let angle = (Math.atan2(2 * sxy, sxx - syy) / 2) * (180 / Math.PI)
  if (angle > 90) angle -= 180
  if (angle < -90) angle += 180
  if (LAKE_LABELS.includes(name) && !labels.some((l) => l.n === name)) labels.push({ n: name, kind: GREAT.includes(name) ? 'great' : 'lake', x: r1(cx), y: r1(cy), a: Math.round(angle) })
  // The Great Lakes (and their bays) are already gaps in the state shapes.
  if (GREAT.includes(name) || /Bay$/.test(name ?? '')) continue
  // Only lakes that sit inside the states (more than half their shoreline on land).
  if (pts.filter((p) => inStates(p)).length / pts.length < 0.5) continue
  // A closed ring starts and ends on the same point, so simplify it as two halves.
  const ring = (r) => {
    const m = r.length >> 1
    return [...simplify(r.slice(0, m + 1), 0.3), ...simplify(r.slice(m), 0.3).slice(1)]
  }
  const rings2 = outer.map(ring).filter((r) => r.length > 3)
  if (rings2.length) lakes.push({ n: name ?? '', d: pathOf(rings2) + 'Z' })
}
// Hand nudges for lake names whose middle falls badly.
const NUDGE = {}
for (const l of labels) if (NUDGE[l.n]) [l.x, l.y] = NUDGE[l.n]

const out = { rivers, lakes, labels }
fs.writeFileSync('public/data/atlas-water.json', JSON.stringify(out))
console.log(`Wrote ${rivers.length} rivers, ${lakes.length} lakes, ${labels.length} labels: ${(JSON.stringify(out).length / 1024).toFixed(0)} KB`)
for (const l of labels) if (l.kind !== 'river') console.log(' ', l.n, l.x, l.y, l.a)
