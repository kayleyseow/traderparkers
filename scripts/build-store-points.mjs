/**
 * Projects public/data/store-coords.json ({ storeNumber: [lng, lat] }) onto the
 * Pantry map's 975x610 Albers USA canvas (the projection us-atlas used for the
 * state shapes) and writes public/data/store-points.json ({ storeNumber: [x, y] }).
 *
 *   node scripts/build-store-points.mjs
 */
import fs from 'node:fs'
import { geoAlbersUsa } from 'd3-geo'

const projection = geoAlbersUsa().scale(1300).translate([487.5, 305])
const coords = JSON.parse(fs.readFileSync('public/data/store-coords.json', 'utf8'))
const points = {}
for (const [n, lngLat] of Object.entries(coords)) {
  const p = projection(lngLat)
  if (p) points[n] = p.map((v) => +v.toFixed(1))
}
fs.writeFileSync('public/data/store-points.json', JSON.stringify(points))
console.log(`Wrote ${Object.keys(points).length} store points`)
