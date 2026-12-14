/**
 * Builds public/data/us-map.json: one SVG path per state for the Pantry map.
 *
 * Source: us-atlas counties-albers-10m (already projected to a 975x610
 * Albers USA canvas, so no projection is needed here). Re-run only if the
 * shapes need regenerating:
 *
 *   node scripts/build-us-map.mjs
 */

import fs from 'node:fs'
import { geoPath } from 'd3-geo'
import { feature } from 'topojson-client'
import { presimplify, simplify } from 'topojson-simplify'

const OUT = 'public/data/us-map.json'
// Smooth away sub-pixel zigzags (shared arcs keep borders seamless) and drop
// island specks smaller than MIN_RING_AREA square units.
const SIMPLIFY_AREA = 0.6
const MIN_RING_AREA = 3
const topo = simplify(
  presimplify(JSON.parse(fs.readFileSync('node_modules/us-atlas/counties-albers-10m.json', 'utf8'))),
  SIMPLIFY_AREA,
)

const FIPS = {
  '01': ['AL', 'Alabama'], '02': ['AK', 'Alaska'], '04': ['AZ', 'Arizona'], '05': ['AR', 'Arkansas'],
  '06': ['CA', 'California'], '08': ['CO', 'Colorado'], '09': ['CT', 'Connecticut'], '10': ['DE', 'Delaware'],
  '11': ['DC', 'Washington DC'], '12': ['FL', 'Florida'], '13': ['GA', 'Georgia'], '15': ['HI', 'Hawaii'],
  '16': ['ID', 'Idaho'], '17': ['IL', 'Illinois'], '18': ['IN', 'Indiana'], '19': ['IA', 'Iowa'],
  '20': ['KS', 'Kansas'], '21': ['KY', 'Kentucky'], '22': ['LA', 'Louisiana'], '23': ['ME', 'Maine'],
  '24': ['MD', 'Maryland'], '25': ['MA', 'Massachusetts'], '26': ['MI', 'Michigan'], '27': ['MN', 'Minnesota'],
  '28': ['MS', 'Mississippi'], '29': ['MO', 'Missouri'], '30': ['MT', 'Montana'], '31': ['NE', 'Nebraska'],
  '32': ['NV', 'Nevada'], '33': ['NH', 'New Hampshire'], '34': ['NJ', 'New Jersey'], '35': ['NM', 'New Mexico'],
  '36': ['NY', 'New York'], '37': ['NC', 'North Carolina'], '38': ['ND', 'North Dakota'], '39': ['OH', 'Ohio'],
  '40': ['OK', 'Oklahoma'], '41': ['OR', 'Oregon'], '42': ['PA', 'Pennsylvania'], '44': ['RI', 'Rhode Island'],
  '45': ['SC', 'South Carolina'], '46': ['SD', 'South Dakota'], '47': ['TN', 'Tennessee'], '48': ['TX', 'Texas'],
  '49': ['UT', 'Utah'], '50': ['VT', 'Vermont'], '51': ['VA', 'Virginia'], '53': ['WA', 'Washington'],
  '54': ['WV', 'West Virginia'], '55': ['WI', 'Wisconsin'], '56': ['WY', 'Wyoming'],
}

const path = geoPath().digits(1)

function ringArea(ring) {
  let a = 0
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1])
  return Math.abs(a / 2)
}

// Keep each polygon whose outer ring is big enough to see.
function dropSpecks(f) {
  if (f.type === 'FeatureCollection') return { ...f, features: f.features.map(dropSpecks) }
  const g = f.geometry ?? f
  if (g.type !== 'MultiPolygon') return f
  const polys = g.coordinates.filter((poly) => ringArea(poly[0]) >= MIN_RING_AREA)
  const geometry = { type: 'MultiPolygon', coordinates: polys.length ? polys : g.coordinates }
  return f.geometry ? { ...f, geometry } : geometry
}
const regions = []

for (const geom of topo.objects.states.geometries) {
  const entry = FIPS[geom.id]
  if (!entry) continue
  const [code, name] = entry
  const f = dropSpecks(feature(topo, geom))
  regions.push({ id: code, state: code, name, d: path(f), centroid: path.centroid(f).map((n) => +n.toFixed(1)) })
}

regions.sort((a, b) => a.id.localeCompare(b.id))
const nation = path(dropSpecks(feature(topo, topo.objects.nation)))

fs.writeFileSync(OUT, JSON.stringify({ width: 975, height: 610, nation, regions }))
console.log(`Wrote ${OUT}: ${regions.length} regions, ${(fs.statSync(OUT).size / 1024).toFixed(0)} KB`)
