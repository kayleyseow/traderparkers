#!/usr/bin/env node
/**
 * Builds public/data/atlas-timezones.json for the atlas's Time zones layer,
 * in the 975x610 Albers USA map units the state shapes use.
 *
 * The real US zone lines follow county lines almost everywhere, so the map
 * draws them from the same us-atlas county shapes (US Census, already
 * projected) as the states, simplified the same way as scripts/build-us-map.mjs,
 * so they meet the state borders exactly. Each county takes the zone its
 * middle falls in on the Bureau of Transportation Statistics' NTAD Time Zones
 * map (public domain, US DOT). The few counties split between two zones go
 * wholly to the zone holding their middle.
 *
 * - lines: one path for every boundary between two zones
 * - zones: each zone's name and candidate spots (map units) for its big label
 * - ticks: spots along the lines, every so often, with the zone on each side,
 *   for the small "CENTRAL | EASTERN" labels shown when zoomed in
 *
 * It also prints every store where src/atlas/timezones.ts's timeZoneOf()
 * disagrees with this map, so the store hours can be checked against it.
 *
 * Download the NTAD time zones as GeoJSON into a folder:
 *
 *   curl -o <folder>/NTAD_Time_Zones.json "https://services.arcgis.com/xOi1kZaI0eWDREZv/arcgis/rest/services/NTAD_Time_Zones/FeatureServer/0/query?where=1%3D1&outFields=*&f=geojson&maxAllowableOffset=0.005&outSR=4326"
 *
 * then:
 *
 *   node scripts/build-atlas-timezones.mjs <that folder>
 */
import fs from 'node:fs'
import path from 'node:path'
import { geoAlbersUsa, geoCentroid, geoPath } from 'd3-geo'
import { feature, mesh } from 'topojson-client'
import { presimplify, simplify } from 'topojson-simplify'

const dir = process.argv[2]
if (!dir) throw new Error('Usage: node scripts/build-atlas-timezones.mjs <folder with NTAD_Time_Zones.json>')
const ntad = JSON.parse(fs.readFileSync(path.join(dir, 'NTAD_Time_Zones.json'), 'utf8'))
const OUT = 'public/data/atlas-timezones.json'
const projection = geoAlbersUsa().scale(1300).translate([487.5, 305])
const r1 = (n) => Math.round(n * 10) / 10

// Same simplification as scripts/build-us-map.mjs, so the lines sit exactly on the state borders.
const albers = simplify(presimplify(JSON.parse(fs.readFileSync('node_modules/us-atlas/counties-albers-10m.json', 'utf8'))), 0.6)
const lngLat = JSON.parse(fs.readFileSync('node_modules/us-atlas/counties-10m.json', 'utf8'))

// ── Which zone each county is in ───────────────────────────────────────────
const NAMES = { Eastern: 'Eastern', Central: 'Central', Mountain: 'Mountain', Pacific: 'Pacific', Alaska: 'Alaska', 'Hawaii-Aleutian': 'Hawaii' }
const zonePolys = ntad.features
  .filter((f) => NAMES[f.properties.zone])
  .map((f) => ({ zone: NAMES[f.properties.zone], polys: f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates }))
function inPoly(rings, [x, y]) {
  let inside = false
  for (const ring of rings)
    for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) {
      const [xa, ya] = ring[a], [xb, yb] = ring[b]
      if (ya > y !== yb > y && x < ((xb - xa) * (y - ya)) / (yb - ya) + xa) inside = !inside
    }
  return inside
}
const ntadZoneAt = (p) => zonePolys.find((z) => z.polys.some((poly) => inPoly(poly, p)))?.zone
// Whole-state zones, for the odd island or coastal county whose middle misses NTAD's shapes.
const STATE_ZONE = {
  '02': 'Alaska', '15': 'Hawaii', '04': 'Mountain', '08': 'Mountain', '30': 'Mountain', '35': 'Mountain', '49': 'Mountain', '56': 'Mountain',
  '06': 'Pacific', '32': 'Pacific', '41': 'Pacific', '53': 'Pacific',
  '01': 'Central', '05': 'Central', '17': 'Central', '19': 'Central', '20': 'Central', '22': 'Central', '27': 'Central', '28': 'Central',
  '29': 'Central', '31': 'Central', '38': 'Central', '40': 'Central', '46': 'Central', '47': 'Central', '48': 'Central', '55': 'Central',
}
const zoneOfCounty = new Map()
let fallbacks = 0
for (const g of lngLat.objects.counties.geometries) {
  const c = geoCentroid(feature(lngLat, g))
  let z = ntadZoneAt(c)
  if (!z) {
    z = STATE_ZONE[g.id.slice(0, 2)] ?? 'Eastern'
    fallbacks++
  }
  zoneOfCounty.set(g.id, z)
}
const counties = albers.objects.counties
const zoneOf = (g) => zoneOfCounty.get(g.id) ?? STATE_ZONE[g.id.slice(0, 2)] ?? 'Eastern'

// Summary of the split states, to eyeball against the official list (49 CFR 71).
const SPLIT = { '12': 'FL', '16': 'ID', '18': 'IN', '20': 'KS', '21': 'KY', '26': 'MI', '31': 'NE', '38': 'ND', '41': 'OR', '46': 'SD', '47': 'TN', '48': 'TX', '32': 'NV' }
const nameOf = new Map(lngLat.objects.counties.geometries.map((g) => [g.id, g.properties.name]))
for (const [fips, st] of Object.entries(SPLIT)) {
  const by = {}
  for (const [id, z] of zoneOfCounty) if (id.startsWith(fips)) (by[z] ??= []).push(nameOf.get(id))
  const counts = Object.entries(by).map(([z, l]) => `${z} ${l.length}`).join(', ')
  const minority = Object.entries(by).sort((a, b) => a[1].length - b[1].length)[0]
  console.log(`${st}: ${counts}${Object.keys(by).length > 1 ? `  (${minority[0]}: ${minority[1].sort().join(', ')})` : ''}`)
}

// ── Lines between zones ────────────────────────────────────────────────────
const lines = mesh(albers, counties, (a, b) => a !== b && zoneOf(a) !== zoneOf(b))
const d = geoPath().digits(1)(lines)

// ── Ticks: every TICK_EVERY units along the lines, with the zone on each side ─
const countyShapes = feature(albers, counties).features.map((f) => ({
  zone: zoneOf(f),
  polys: f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates,
  box: (() => {
    const pts = (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).flat(2)
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1])
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
  })(),
}))
const mapZoneAt = ([x, y]) =>
  countyShapes.find((c) => x >= c.box[0] && x <= c.box[2] && y >= c.box[1] && y <= c.box[3] && c.polys.some((poly) => inPoly(poly, [x, y])))?.zone
// Stitch the mesh's many short arcs into long runs, so ticks space out evenly.
const key = (p) => `${p[0]},${p[1]}`
const arcs = lines.coordinates.map((l) => l.slice())
const runs = []
while (arcs.length) {
  let run = arcs.pop()
  for (let grew = true; grew; ) {
    grew = false
    for (let i = 0; i < arcs.length; i++) {
      const a = arcs[i]
      const [s, e] = [key(run[0]), key(run[run.length - 1])]
      if (key(a[0]) === e) run = run.concat(a.slice(1))
      else if (key(a[a.length - 1]) === e) run = run.concat(a.slice(0, -1).reverse())
      else if (key(a[a.length - 1]) === s) run = a.concat(run.slice(1))
      else if (key(a[0]) === s) run = a.slice().reverse().concat(run.slice(1))
      else continue
      arcs.splice(i, 1)
      grew = true
      break
    }
  }
  runs.push(run)
}
const TICK_EVERY = 28
const ticks = []
for (const run of runs) {
  let next = TICK_EVERY / 2
  let s = 0
  for (let i = 1; i < run.length; i++) {
    const [xa, ya] = run[i - 1], [xb, yb] = run[i]
    const seg = Math.hypot(xb - xa, yb - ya)
    while (s + seg >= next) {
      const t = (next - s) / (seg || 1)
      const x = xa + (xb - xa) * t, y = ya + (yb - ya) * t
      // Direction from a smoothed stretch either side, so a jog in a county line doesn't skew it.
      const pa = run[Math.max(0, i - 3)], pb = run[Math.min(run.length - 1, i + 2)]
      const len = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]) || 1
      const nx = -(pb[1] - pa[1]) / len, ny = (pb[0] - pa[0]) / len
      const plus = mapZoneAt([x + nx * 1.5, y + ny * 1.5]), minus = mapZoneAt([x - nx * 1.5, y - ny * 1.5])
      if (plus && minus && plus !== minus) ticks.push({ x: r1(x), y: r1(y), nx: +nx.toFixed(2), ny: +ny.toFixed(2), p: plus, m: minus })
      next += TICK_EVERY
    }
    s += seg
  }
}

// ── Big labels: candidate spots per zone, best first ([lng, lat]) ──────────
const ANCHORS = {
  Pacific: [[-120.6, 43.6], [-119.2, 38.6], [-121.3, 40.3], [-120.2, 46.2]],
  Mountain: [[-108.9, 43.4], [-111.3, 41.1], [-106.4, 38.4], [-110.6, 46.8]],
  Central: [[-96.4, 40.0], [-96.5, 42.2], [-92.9, 38.6], [-98.4, 35.2], [-94.2, 46.0]],
  Eastern: [[-80.4, 38.9], [-83.0, 34.3], [-78.0, 42.4], [-82.2, 40.4]],
  Alaska: [[-152, 66.6], [-150, 63.3]],
  Hawaii: [[-157.9, 19.9], [-158.4, 22.3]],
}
const zones = Object.entries(ANCHORS).map(([name, pts]) => ({
  n: name,
  at: pts.map((p) => {
    const q = projection(p)
    if (!q) throw new Error(`Anchor off the map: ${name} ${p}`)
    if (mapZoneAt(q) !== name && !(name === 'Hawaii' || name === 'Alaska')) console.warn(`  ${name} anchor ${p} lands in ${mapZoneAt(q)}`)
    return q.map(r1)
  }),
}))

const out = { lines: d, zones, ticks }
fs.writeFileSync(OUT, JSON.stringify(out))
console.log(`Wrote ${OUT}: ${ticks.length} ticks, ${fallbacks} counties by state default, ${(fs.statSync(OUT).size / 1024).toFixed(0)} KB`)

// ── Do the store hours agree? ──────────────────────────────────────────────
// src/atlas/timezones.ts is TypeScript; Node strips the types on import.
try {
  const { timeZoneOf } = await import('../src/atlas/timezones.ts')
  const CLASS = {
    'America/Los_Angeles': 'Pacific', 'America/Denver': 'Mountain', 'America/Boise': 'Mountain', 'America/Phoenix': 'Mountain',
    'America/Chicago': 'Central', 'America/New_York': 'Eastern', 'America/Detroit': 'Eastern', 'America/Anchorage': 'Alaska', 'Pacific/Honolulu': 'Hawaii',
  }
  const stores = JSON.parse(fs.readFileSync('public/data/stores.json', 'utf8'))
  const coords = JSON.parse(fs.readFileSync('public/data/store-coords.json', 'utf8'))
  let checked = 0
  for (const s of stores) {
    const c = coords[s.storeNumber]
    if (!c) continue
    checked++
    const tz = CLASS[timeZoneOf(s.state, c[0], c[1])]
    const truth = ntadZoneAt(c)
    const q = projection(c)
    const drawn = q && mapZoneAt(q)
    if (tz !== truth || tz !== drawn) console.log(`  store ${s.storeNumber} ${s.city}, ${s.state}: timeZoneOf ${tz}, NTAD ${truth}, map ${drawn}`)
  }
  console.log(`Checked ${checked} stores against timeZoneOf()`)
} catch (e) {
  console.log(`(Skipped the store check: ${e.message})`)
}
