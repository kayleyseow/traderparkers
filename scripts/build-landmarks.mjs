#!/usr/bin/env node
/**
 * Projects scripts/landmarks.json (places pictured on each bag, with
 * latitude/longitude) onto the 975x610 Albers USA map canvas and writes
 * public/data/landmarks.json for the atlas's Landmarks layer.
 *
 *   node scripts/build-landmarks.mjs
 */
import fs from 'node:fs'
import { geoAlbersUsa } from 'd3-geo'

const projection = geoAlbersUsa().scale(1300).translate([487.5, 305])
const src = JSON.parse(fs.readFileSync('scripts/landmarks.json', 'utf8'))
const ids = new Set(JSON.parse(fs.readFileSync('public/data/encyclopedia.json', 'utf8')).map((b) => b.id))
const out = src.map((l) => {
  if (!ids.has(l.bag)) throw new Error(`Unknown bag id: ${l.bag}`)
  const p = projection([l.lng, l.lat])
  if (!p) throw new Error(`Off the map: ${l.name}`)
  return { ...l, x: +p[0].toFixed(1), y: +p[1].toFixed(1) }
})
fs.writeFileSync('public/data/landmarks.json', JSON.stringify(out))
console.log(`Wrote ${out.length} landmarks for ${new Set(out.map((l) => l.bag)).size} bags`)
