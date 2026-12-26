#!/usr/bin/env node
/**
 * Builds public/data/atlas-roads.json for the atlas's Interstates layer from
 * Natural Earth's public-domain 1:10m roads, in the 975x610 Albers USA map
 * units the state shapes use:
 *
 * - roads: every Interstate (sov_a3 USA, level Interstate), projected,
 *   simplified and joined into one path per route number
 * - shields: candidate spots for route shields along the two-digit routes,
 *   about every 45 map units; the map shows the ones that fit at each zoom
 *
 * Download ne_10m_roads.geojson from github.com/nvkelso/natural-earth-vector
 * (geojson/) into a folder, then:
 *
 *   node scripts/build-atlas-roads.mjs <that folder>
 */
import fs from 'node:fs'
import path from 'node:path'
import { geoAlbersUsa } from 'd3-geo'

const dir = process.argv[2]
if (!dir) throw new Error('Usage: node scripts/build-atlas-roads.mjs <folder with ne_10m_roads.geojson>')
const src = JSON.parse(fs.readFileSync(path.join(dir, 'ne_10m_roads.geojson'), 'utf8'))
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

const byRoute = new Map()
for (const f of src.features) {
  const p = f.properties
  if (p.sov_a3 !== 'USA' || p.level !== 'Interstate' || p.featurecla !== 'Road' || !f.geometry) continue
  const n = String(p.name ?? '').trim()
  if (!/^\d{1,3}$/.test(n)) continue
  const parts = f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates
  for (const part of parts) {
    let cur = []
    const flush = () => {
      if (cur.length > 1) (byRoute.get(n) ?? byRoute.set(n, []).get(n)).push(cur)
      cur = []
    }
    for (const ll of part) {
      const q = projection(ll)
      if (q) cur.push(q)
      else flush()
    }
    flush()
  }
}

const roads = []
const shields = []
const SHIELD_EVERY = 45
for (const [n, lines] of [...byRoute].sort((a, b) => +a[0] - +b[0])) {
  const kept = lines.map((l) => simplify(l, 0.3)).filter((l) => lengthOf(l) > 1.5)
  if (!kept.length) continue
  roads.push({ n, d: kept.map((l) => 'M' + l.map(([x, y]) => `${r1(x)},${r1(y)}`).join('L')).join('') })
  if (n.length > 2) continue
  // Shield spots about every SHIELD_EVERY units of the route's length. Natural
  // Earth cuts each route into many short pieces, so the count carries across them.
  let next = SHIELD_EVERY / 2
  let s = 0
  for (const l of kept)
    for (let i = 1; i < l.length; i++) {
      const seg = Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1])
      while (s + seg >= next) {
        const t = (next - s) / (seg || 1)
        shields.push({ n, x: r1(l[i - 1][0] + (l[i][0] - l[i - 1][0]) * t), y: r1(l[i - 1][1] + (l[i][1] - l[i - 1][1]) * t) })
        next += SHIELD_EVERY
      }
      s += seg
    }
}

const out = { roads, shields }
fs.writeFileSync('public/data/atlas-roads.json', JSON.stringify(out))
console.log(`Wrote ${roads.length} Interstates, ${shields.length} shield spots: ${(JSON.stringify(out).length / 1024).toFixed(0)} KB`)
