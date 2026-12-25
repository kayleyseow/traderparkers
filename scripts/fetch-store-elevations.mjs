#!/usr/bin/env node
/**
 * Looks up each store's ground elevation (feet) from the USGS Elevation Point
 * Query Service (public domain data), using the store coordinates in
 * public/data/store-coords.json, and writes public/data/store-elevations.json:
 * { storeNumber: feet }. One request at a time with a pause between them.
 *
 *   node scripts/fetch-store-elevations.mjs
 */
import fs from 'node:fs'

const coords = JSON.parse(fs.readFileSync('public/data/store-coords.json', 'utf8'))
const OUT = 'public/data/store-elevations.json'
const out = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

let done = 0
let failed = 0
for (const [n, [lng, lat]] of Object.entries(coords)) {
  if (out[n] !== undefined) continue
  const url = `https://epqs.nationalmap.gov/v1/json?x=${lng}&y=${lat}&wkid=4326&units=Feet&includeDate=false`
  let feet = null
  for (let attempt = 0; attempt < 3 && feet === null; attempt++) {
    try {
      const res = await fetch(url)
      if (res.ok) {
        const v = Number((await res.json()).value)
        if (Number.isFinite(v) && v > -1000) feet = Math.round(v)
      }
    } catch {}
    if (feet === null) await sleep(1500 * (attempt + 1))
  }
  if (feet === null) failed++
  else out[n] = feet
  if (++done % 50 === 0) {
    fs.writeFileSync(OUT, JSON.stringify(out))
    console.log(`${done} looked up, ${failed} failed`)
  }
  await sleep(500)
}
fs.writeFileSync(OUT, JSON.stringify(out))
console.log(`Wrote elevations for ${Object.keys(out).length} stores (${failed} failed)`)
