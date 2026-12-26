#!/usr/bin/env node
/**
 * Builds public/data/atlas-regions.json for the atlas's Census regions layer:
 * one path (975x610 Albers USA map units) for the borders between the four
 * US Census Bureau regions, drawn from the same us-atlas state shapes (US
 * Census) and simplification as scripts/build-us-map.mjs, so it sits exactly
 * on the state borders. Each state's region is listed here and in
 * src/atlas/overlays/regions.tsx.
 *
 *   node scripts/build-atlas-regions.mjs
 */
import fs from 'node:fs'
import { geoPath } from 'd3-geo'
import { mesh } from 'topojson-client'
import { presimplify, simplify } from 'topojson-simplify'

const OUT = 'public/data/atlas-regions.json'
// By state FIPS code; kept in step with REGIONS in src/atlas/overlays/regions.tsx.
const REGION = {
  West: ['02', '04', '06', '08', '15', '16', '30', '32', '35', '41', '49', '53', '56'],
  Midwest: ['17', '18', '19', '20', '26', '27', '29', '31', '38', '39', '46', '55'],
  South: ['01', '05', '10', '11', '12', '13', '21', '22', '24', '28', '37', '40', '45', '47', '48', '51', '54'],
  Northeast: ['09', '23', '25', '33', '34', '36', '42', '44', '50'],
}
const regionOf = new Map(Object.entries(REGION).flatMap(([r, ids]) => ids.map((id) => [id, r])))
const topo = simplify(presimplify(JSON.parse(fs.readFileSync('node_modules/us-atlas/counties-albers-10m.json', 'utf8'))), 0.6)
const lines = mesh(topo, topo.objects.states, (a, b) => a !== b && regionOf.get(a.id) !== regionOf.get(b.id))
const out = { lines: geoPath().digits(1)(lines) }
fs.writeFileSync(OUT, JSON.stringify(out))
console.log(`Wrote ${OUT}: ${(fs.statSync(OUT).size / 1024).toFixed(1)} KB`)
