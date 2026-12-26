#!/usr/bin/env node
/**
 * Builds public/data/atlas-rails.json for the atlas's Amtrak routes layer from
 * the Bureau of Transportation Statistics' NTAD Amtrak Routes (public domain,
 * US DOT), in the 975x610 Albers USA map units the state shapes use.
 *
 * Many routes share track (the Northeast Corridor carries half a dozen), so
 * routes are laid down longest first and each later one keeps only the
 * stretches no earlier route already covers: one line per track, so the
 * cross-ties don't double up.
 *
 * - d: the whole network as one path
 * - labels: the long-distance trains' names, each with a smoothed stretch of
 *   its own track to set the name along
 *
 * Download the routes as GeoJSON into a folder:
 *
 *   curl -o <folder>/NTAD_Amtrak_Routes.json "https://services.arcgis.com/xOi1kZaI0eWDREZv/arcgis/rest/services/NTAD_Amtrak_Routes/FeatureServer/0/query?where=1%3D1&outFields=*&f=geojson&maxAllowableOffset=0.005&outSR=4326"
 *
 * then:
 *
 *   node scripts/build-atlas-rails.mjs <that folder>
 */
import fs from 'node:fs'
import path from 'node:path'
import { geoAlbersUsa } from 'd3-geo'

const dir = process.argv[2]
if (!dir) throw new Error('Usage: node scripts/build-atlas-rails.mjs <folder with NTAD_Amtrak_Routes.json>')
const src = JSON.parse(fs.readFileSync(path.join(dir, 'NTAD_Amtrak_Routes.json'), 'utf8'))
const OUT = 'public/data/atlas-rails.json'
const projection = geoAlbersUsa().scale(1300).translate([487.5, 305])
const r1 = (n) => Math.round(n * 10) / 10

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
const lengthOf = (l) => l.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) : 0), 0)
const pathOf = (lines) => lines.map((l) => 'M' + l.map(([x, y]) => `${r1(x)},${r1(y)}`).join('L')).join('')
// Points every `step` units along a line.
function densify(line, step) {
  const out = [line[0]]
  for (let i = 1; i < line.length; i++) {
    const [xa, ya] = line[i - 1], [xb, yb] = line[i]
    const n = Math.max(1, Math.ceil(Math.hypot(xb - xa, yb - ya) / step))
    for (let k = 1; k <= n; k++) out.push([xa + ((xb - xa) * k) / n, ya + ((yb - ya) * k) / n])
  }
  return out
}

// Each route's lines, projected (Alaska and Hawaii have no Amtrak).
const routes = []
for (const f of src.features) {
  const name = String(f.properties.name ?? '').replace(/^Amtrak /, '').replace('Lincol Service ', '').trim()
  if (!f.geometry) continue
  const parts = f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates
  const lines = []
  for (const part of parts) {
    let cur = []
    const flush = () => {
      if (cur.length > 1) lines.push(cur)
      cur = []
    }
    for (const ll of part) {
      const p = projection(ll)
      if (p) cur.push(p)
      else flush()
    }
    flush()
  }
  if (lines.length) routes.push({ name, lines, len: lines.reduce((s, l) => s + lengthOf(l), 0) })
}
routes.sort((a, b) => b.len - a.len)

// Lay routes down longest first; a later route keeps only what's farther than NEAR from track already laid.
const NEAR = 1.1
const CELL = 2
const grid = new Map()
const cellKey = (x, y) => `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`
const covered = ([x, y]) => {
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++)
      for (const [px, py] of grid.get(`${Math.floor(x / CELL) + i},${Math.floor(y / CELL) + j}`) ?? []) if (Math.hypot(px - x, py - y) < NEAR) return true
  return false
}
const kept = []
const own = new Map()
for (const r of routes) {
  const mine = []
  for (const line of r.lines) {
    const pts = densify(line, 0.4)
    let cur = []
    const flush = () => {
      if (cur.length > 1 && lengthOf(cur) > 1.5) mine.push(cur)
      cur = []
    }
    for (const p of pts) {
      if (covered(p)) flush()
      else cur.push(p)
    }
    flush()
  }
  // Laid after the whole route is checked, so a route never hides its own track.
  for (const line of r.lines)
    for (const p of densify(line, 0.4)) {
      const k = cellKey(p[0], p[1])
      ;(grid.get(k) ?? grid.set(k, []).get(k)).push(p)
    }
  const simple = mine.map((l) => simplify(l, 0.25)).filter((l) => l.length > 1)
  own.set(r.name, simple)
  kept.push(...simple)
}

// A smoothed stretch, `len` units long, centered `at` of the way along a line, running left to right.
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
  let pts = simplify(out, 4)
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
// The long-distance trains, named on their own stretch of track: [name, how far along it].
const NAMED = [
  ['Empire Builder', 0.5], ['California Zephyr', 0.45], ['Southwest Chief', 0.5], ['Sunset Limited', 0.45],
  ['Coast Starlight', 0.5], ['Texas Eagle', 0.5], ['City Of New Orleans', 0.5], ['Crescent', 0.5],
  ['Lake Shore Limited', 0.5], ['Capitol Limited', 0.5], ['Cardinal', 0.5], ['Silver Meteor', 0.5], ['Auto Train', 0.5],
]
const labels = []
for (const [name, at] of NAMED) {
  const lines = own.get(name)
  if (!lines?.length) {
    console.warn(`  no track of its own for ${name}`)
    continue
  }
  const longest = lines.reduce((a, b) => (lengthOf(b) > lengthOf(a) ? b : a))
  if (lengthOf(longest) < 40) {
    console.warn(`  ${name}: own track too short to name (${lengthOf(longest).toFixed(0)})`)
    continue
  }
  labels.push({ n: name.replace(/ Of /, ' of '), d: pathOf([stretch(longest, at, Math.min(110, lengthOf(longest) * 0.9))]) })
}

const out = { d: pathOf(kept), labels }
fs.writeFileSync(OUT, JSON.stringify(out))
console.log(`Wrote ${OUT}: ${routes.length} routes, ${labels.length} names, ${(fs.statSync(OUT).size / 1024).toFixed(0)} KB`)
