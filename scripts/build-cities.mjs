#!/usr/bin/env node
/**
 * Builds public/data/cities.json for the atlas's City names layer, in the
 * 975x610 Albers USA map units the state shapes use:
 *
 * - t1: the biggest US cities and every state capital, from
 *   scripts/cities.json (name, state, lat/lng, population in thousands)
 * - t2: every town with a Trader Joe's (one label per city and state, at the
 *   mean of its stores), from stores.json and store-coords.json, leaving out
 *   towns already in t1
 *
 * Every t1 city must land inside its own state's outline (point in polygon
 * against us-map.json); the script stops and names any that don't.
 *
 *   node scripts/build-cities.mjs
 */
import fs from 'node:fs'
import { geoAlbersUsa } from 'd3-geo'

const projection = geoAlbersUsa().scale(1300).translate([487.5, 305])
const src = JSON.parse(fs.readFileSync('scripts/cities.json', 'utf8'))
const map = JSON.parse(fs.readFileSync('public/data/us-map.json', 'utf8'))
const stores = JSON.parse(fs.readFileSync('public/data/stores.json', 'utf8'))
const coords = JSON.parse(fs.readFileSync('public/data/store-coords.json', 'utf8'))

const r1 = (n) => Math.round(n * 10) / 10

// Each state's outline as rings of [x, y] (the paths are only M/L/Z).
const rings = new Map(
  map.regions.map((r) => [
    r.id,
    r.d
      .split(/Z/i)
      .filter((s) => s.trim())
      .map((part) => part.replace(/^M/i, '').split(/[LM]/i).map((xy) => xy.split(',').map(Number))),
  ]),
)
function inState(id, [x, y]) {
  let inside = false
  for (const poly of rings.get(id) ?? []) {
    for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) {
      const [xa, ya] = poly[a], [xb, yb] = poly[b]
      if (ya > y !== yb > y && x < ((xb - xa) * (y - ya)) / (yb - ya) + xa) inside = !inside
    }
  }
  return inside
}
// DC is drawn as a dot, not a shape the size of the city; check against Maryland's hole instead.
const stateOf = (p) => map.regions.find((r) => r.id !== 'DC' && inState(r.id, p))?.id ?? 'nowhere'

const bad = []
const t1 = src.map((c) => {
  const p = projection([c.lng, c.lat])
  if (!p) throw new Error(`Off the map: ${c.name}, ${c.state}`)
  const ok = c.state === 'DC' ? Math.hypot(...p.map((v, i) => v - map.regions.find((r) => r.id === 'DC').centroid[i])) < 3 : inState(c.state, p)
  if (!ok) bad.push(`${c.name}, ${c.state} lands in ${stateOf(p)} at ${p.map(r1)}`)
  return { n: c.name, s: c.state, x: r1(p[0]), y: r1(p[1]), p: c.pop, ...(c.capital ? { c: 1 } : {}) }
})
if (bad.length) {
  console.error(`${bad.length} cities outside their state:\n  ${bad.join('\n  ')}`)
  process.exit(1)
}

const key = (name, state) => `${name.toLowerCase().replace(/^saint /, 'st. ')}|${state}`
const inT1 = new Set(src.map((c) => key(c.name, c.state)))
const towns = new Map()
for (const st of stores) {
  const ll = coords[st.storeNumber]
  if (!ll) continue
  const k = key(st.city, st.state)
  const t = towns.get(k) ?? { n: st.city, s: st.state, lng: 0, lat: 0, k: 0 }
  t.lng += ll[0]
  t.lat += ll[1]
  t.k++
  towns.set(k, t)
}
const t2 = []
for (const [k, t] of towns) {
  if (inT1.has(k)) continue
  const p = projection([t.lng / t.k, t.lat / t.k])
  if (!p) continue
  t2.push({ n: t.n, s: t.s, x: r1(p[0]), y: r1(p[1]), k: t.k })
}
t2.sort((a, b) => b.k - a.k || a.n.localeCompare(b.n))
t1.sort((a, b) => b.p - a.p)

fs.writeFileSync('public/data/cities.json', JSON.stringify({ t1, t2 }))
console.log(`Wrote ${t1.length} cities (${t1.filter((c) => c.c).length} capitals) and ${t2.length} store towns`)
