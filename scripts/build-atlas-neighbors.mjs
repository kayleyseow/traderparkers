#!/usr/bin/env node
/**
 * Builds public/data/atlas-neighbors.json for the atlas's Neighbors layer:
 * Canada and Mexico from Natural Earth's public-domain 1:50m countries, in the
 * atlas's 975x610 map units.
 *
 * geoAlbersUsa only draws the US, so they're projected with the conic it uses
 * for the lower 48 (same rotation, parallels, scale and offset), which lines
 * them up with the states. Alaska and Hawaii are moved insets on the map, so
 * their neighbors aren't drawn.
 *
 * - canada, mexico: one path each, cut to a little past the map's frame
 * - lakes: the border through the Great Lakes (the countries_lakes shapes
 *   stop at the shore, so it's taken from the plain countries shapes where
 *   they cross the lakes)
 * - labels: where to put each name
 *
 * Download ne_50m_admin_0_countries.geojson, ne_50m_admin_0_countries_lakes.geojson
 * and ne_50m_lakes.geojson from github.com/nvkelso/natural-earth-vector
 * (geojson/) into a folder, then:
 *
 *   node scripts/build-atlas-neighbors.mjs <that folder>
 */
import fs from 'node:fs'
import path from 'node:path'
import { geoAlbers } from 'd3-geo'

const dir = process.argv[2]
if (!dir) throw new Error('Usage: node scripts/build-atlas-neighbors.mjs <folder with the Natural Earth geojson>')
const read = (f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))
const OUT = 'public/data/atlas-neighbors.json'
// geoAlbersUsa's lower-48 projection at the atlas's scale and offset.
const projection = geoAlbers().rotate([96, 0]).center([-0.6, 38.7]).parallels([29.5, 45.5]).scale(1300).translate([487.5, 305])
const r1 = (n) => Math.round(n * 10) / 10
// A little past the map's 975x610 frame, so panning never shows a cut edge.
const BOX = [-30, -30, 1005, 640]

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

// Sutherland–Hodgman: a ring cut to the box (the box is convex, so one pass per edge).
function clipRing(ring) {
  const edges = [
    (p) => p[0] >= BOX[0], (p) => p[0] <= BOX[2], (p) => p[1] >= BOX[1], (p) => p[1] <= BOX[3],
  ]
  const cross = [
    (a, b) => [BOX[0], a[1] + ((b[1] - a[1]) * (BOX[0] - a[0])) / (b[0] - a[0])],
    (a, b) => [BOX[2], a[1] + ((b[1] - a[1]) * (BOX[2] - a[0])) / (b[0] - a[0])],
    (a, b) => [a[0] + ((b[0] - a[0]) * (BOX[1] - a[1])) / (b[1] - a[1]), BOX[1]],
    (a, b) => [a[0] + ((b[0] - a[0]) * (BOX[3] - a[1])) / (b[1] - a[1]), BOX[3]],
  ]
  let out = ring
  for (let e = 0; e < 4; e++) {
    const inp = out
    out = []
    for (let i = 0; i < inp.length; i++) {
      const cur = inp[i], prev = inp[(i + inp.length - 1) % inp.length]
      const ci = edges[e](cur), pi = edges[e](prev)
      if (ci) {
        if (!pi) out.push(cross[e](prev, cur))
        out.push(cur)
      } else if (pi) out.push(cross[e](prev, cur))
    }
    if (!out.length) break
  }
  return out
}
const ringD = (r) => 'M' + r.map(([x, y]) => `${r1(x)},${r1(y)}`).join('L') + 'Z'
// Lng/lat polygons of a country, densified so the long straight 49th parallel curves like the projection does.
function polysOf(src, name) {
  const f = src.features.find((x) => x.properties.ADMIN === name || x.properties.NAME === name)
  if (!f) throw new Error(`No ${name}`)
  return f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
}
function densify(ring, step = 0.5, closed = true) {
  const out = []
  for (let i = 0; i < ring.length - (closed ? 0 : 1); i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length]
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) / step))
    for (let k = 0; k < n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n])
  }
  return out
}
function countryD(src, name) {
  let d = ''
  for (const poly of polysOf(src, name))
    for (const ring of poly) {
      // Far-off arctic islands and Central America are well off the map; skip anything entirely outside.
      const pts = densify(ring.slice(0, -1)).map((p) => projection(p))
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1])
      if (Math.max(...xs) < BOX[0] || Math.min(...xs) > BOX[2] || Math.max(...ys) < BOX[1] || Math.min(...ys) > BOX[3]) continue
      const cut = clipRing(pts)
      if (cut.length < 3) continue
      const m = cut.length >> 1
      const s = [...simplify(cut.slice(0, m + 1), 0.35), ...simplify(cut.slice(m), 0.35).slice(1)]
      if (s.length > 3) d += ringD(s)
    }
  return d
}

const withLakes = read('ne_50m_admin_0_countries.geojson')
const noLakes = read('ne_50m_admin_0_countries_lakes.geojson')
const canada = countryD(noLakes, 'Canada')
const mexico = countryD(noLakes, 'Mexico')

// The Great Lakes border: the plain Canada shape's edge where it runs through a Great Lake.
const GREAT = ['Lake Superior', 'Lake Huron', 'Lake Erie', 'Lake Ontario', 'Lake Michigan']
const lakes = read('ne_50m_lakes.geojson').features.filter((f) => GREAT.includes(f.properties.name))
if (lakes.length < 4) throw new Error('Great Lakes missing from ne_50m_lakes')
function inPoly(rings, [x, y]) {
  let inside = false
  for (const ring of rings)
    for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) {
      const [xa, ya] = ring[a], [xb, yb] = ring[b]
      if (ya > y !== yb > y && x < ((xb - xa) * (y - ya)) / (yb - ya) + xa) inside = !inside
    }
  return inside
}
const inLake = (p) => lakes.some((f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).some((poly) => inPoly(poly, p)))
const runs = []
for (const poly of polysOf(withLakes, 'Canada')) {
  const ring = poly[0]
  let cur = []
  for (let i = 1; i < ring.length; i++) {
    const a = ring[i - 1], b = ring[i]
    if (inLake([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])) {
      if (!cur.length) cur.push(a)
      cur.push(b)
    } else if (cur.length) runs.push(cur), (cur = [])
  }
  if (cur.length) runs.push(cur)
}
const lakesD = runs
  .map((r) => simplify(densify(r, 0.5, false).concat([r[r.length - 1]]).map((p) => projection(p)), 0.3))
  .filter((r) => r.length > 1)
  .map((r) => 'M' + r.map(([x, y]) => `${r1(x)},${r1(y)}`).join('L'))
  .join('')

const labels = {
  CANADA: projection([-101.5, 50.6]).map(r1),
  MEXICO: projection([-100.9, 26.1]).map(r1),
}
const out = { canada, mexico, lakes: lakesD, labels }
fs.writeFileSync(OUT, JSON.stringify(out))
console.log(`Wrote ${OUT}: ${(fs.statSync(OUT).size / 1024).toFixed(0)} KB`, labels)
