#!/usr/bin/env node
/**
 * Builds public/data/atlas-population.webp for the atlas's Population layer:
 * how many people live where, from the US Census 2020 center of population of
 * every census tract (84,414 of them), as a small see-through image on the
 * atlas's 975x610 Albers USA map (Alaska and Hawaii in their insets).
 *
 * Each tract's people are spread around its center over about its own land
 * area (a Gaussian as wide as the tract, from the 2020 Gazetteer), so a big
 * rural tract becomes a thin wash rather than one dot, then divided by the land
 * each pixel covers, giving people per square mile. That is colored on a log scale, from
 * clear (under ~10 people per sq mi) through gold and red to ink (10,000+),
 * so cities stand out and empty land stays the paper's own color.
 *
 * Download into one folder:
 *   https://www2.census.gov/geo/docs/reference/cenpop2020/tract/CenPop2020_Mean_TR.txt
 *   https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2020_Gazetteer/2020_Gaz_tracts_national.zip (unzipped)
 * then:
 *
 *   node scripts/build-atlas-population-map.mjs <folder>
 */
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { geoAlbersUsa } from 'd3-geo'

const dir = process.argv[2]
if (!dir) throw new Error('Usage: node scripts/build-atlas-population-map.mjs <folder with CenPop2020_Mean_TR.txt>')
const OUT = 'public/data/atlas-population.webp'
const TILE_DIR = 'public/data/atlas-population'
// The overview: output pixels per map unit (a map unit is about 3.05 miles on the lower-48 map).
const RES = 4
// Zoomed in, sharper tiles: TILE_RES pixels per map unit (about 0.19 mi a pixel),
// in squares of TILE map units, written only where someone lives.
const TILE_RES = 16
const TILE = 48
const projection = geoAlbersUsa().scale(1300).translate([487.5, 305])
// Miles per map unit. Alaska's inset is drawn at 0.35 of the main scale.
const MI_PER_UNIT = 3.05
const unitMi = (fips) => MI_PER_UNIT / (fips === '02' ? 0.35 : 1)

// Each tract's land area, by GEOID.
const landSqMi = new Map()
for (const line of fs.readFileSync(path.join(dir, '2020_Gaz_tracts_national.txt'), 'utf8').trim().split(/\r?\n/).slice(1)) {
  const c = line.split('\t').map((x) => x.trim())
  landSqMi.set(c[1], Number(c[4]))
}
const lines = fs.readFileSync(path.join(dir, 'CenPop2020_Mean_TR.txt'), 'utf8').replace(/^\uFEFF/, '').trim().split(/\r?\n/).slice(1)
// Each tract on the map: its center in map units, its people, and its spread:
// a Gaussian about as wide as the tract (sigma = half the side of a square of its area).
const tracts = []
let total = 0, skipped = 0
for (const line of lines) {
  const [st, county, tract, pop, lat, lng] = line.split(',')
  const n = Number(pop)
  if (!n) continue
  total += n
  const p = projection([Number(lng), Number(lat)])
  if (!p) {
    skipped += n // Puerto Rico and the like: not on this map
    continue
  }
  const area = landSqMi.get(st + county + tract) ?? 1
  tracts.push({ x: p[0], y: p[1], n, umi: unitMi(st), sigmaU: (0.5 * Math.sqrt(area)) / unitMi(st) })
}

/** People per square mile over a region of the map (in map units), at `res` pixels per unit. */
function render(res, ux, uy, uw, uh, list) {
  const W = Math.round(uw * res), H = Math.round(uh * res)
  const density = new Float64Array(W * H)
  for (const t of list) {
    const sigma = Math.max(0.7, t.sigmaU * res)
    const r = Math.ceil(sigma * 2.5)
    const cx = (t.x - ux) * res, cy = (t.y - uy) * res
    const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(W - 1, Math.ceil(cx + r))
    const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(H - 1, Math.ceil(cy + r))
    if (x0 > x1 || y0 > y1) continue
    // The weights over the tract's whole footprint (not just this region), so
    // its people are spread the same however the map is cut into tiles.
    let wsum = 0
    if (sigma < 4) {
      const fx = Math.floor(cx - r), fy = Math.floor(cy - r)
      for (let y = fy; y <= Math.ceil(cy + r); y++) for (let x = fx; x <= Math.ceil(cx + r); x++) wsum += Math.exp(-((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2) / (2 * sigma * sigma))
    } else wsum = 2 * Math.PI * sigma * sigma * 0.9963 // the Gaussian's mass inside 2.5 sigma
    const pxSqMi = (t.umi / res) ** 2
    const perSqMi = t.n / pxSqMi / wsum
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) density[y * W + x] += perSqMi * Math.exp(-((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2) / (2 * sigma * sigma))
  }
  return { W, H, density }
}

// Color ramp on log10(people per sq mi): stops [log10 density, r, g, b, alpha].
const STOPS = [
  [1, 240, 168, 28, 0], // 10: clear
  [1.7, 240, 168, 28, 0.35], // 50: faint gold
  [2.5, 226, 120, 40, 0.6], // ~300: amber
  [3.2, 200, 16, 46, 0.78], // ~1,600: TJ red
  [3.9, 120, 14, 30, 0.88], // ~8,000: deep red
  [4.5, 42, 31, 20, 0.92], // ~32,000: ink
]
const color = (d) => {
  if (d <= 0) return [0, 0, 0, 0]
  const v = Math.log10(d)
  if (v <= STOPS[0][0]) return [0, 0, 0, 0]
  for (let i = 1; i < STOPS.length; i++) {
    if (v <= STOPS[i][0]) {
      const a = STOPS[i - 1], b = STOPS[i]
      const t = (v - a[0]) / (b[0] - a[0])
      return [0, 1, 2, 3].map((k) => a[k + 1] + (b[k + 1] - a[k + 1]) * t)
    }
  }
  return STOPS[STOPS.length - 1].slice(1)
}
const toRgba = ({ W, H, density }) => {
  const rgba = Buffer.alloc(W * H * 4)
  let any = false
  for (let i = 0; i < W * H; i++) {
    const [r, g, b, a] = color(density[i])
    rgba[i * 4] = Math.round(r)
    rgba[i * 4 + 1] = Math.round(g)
    rgba[i * 4 + 2] = Math.round(b)
    rgba[i * 4 + 3] = Math.round(a * 255)
    if (rgba[i * 4 + 3]) any = true
  }
  return { rgba, any }
}
const webp = (img, rgba, file) => sharp(rgba, { raw: { width: img.W, height: img.H, channels: 4 } }).webp({ quality: 72, alphaQuality: 75, effort: 6 }).toFile(file)

// The overview.
const over = render(RES, 0, 0, 975, 610, tracts)
await webp(over, toRgba(over).rgba, OUT)
console.log(`${lines.length} tracts, ${total.toLocaleString()} people; ${skipped.toLocaleString()} off the map`)
console.log(`Wrote ${OUT} (${over.W}x${over.H}, ${(fs.statSync(OUT).size / 1024).toFixed(0)} KB)`)

// The tiles: each tract goes in every tile its footprint reaches.
fs.rmSync(TILE_DIR, { recursive: true, force: true })
fs.mkdirSync(TILE_DIR, { recursive: true })
const cols = Math.ceil(975 / TILE), rows = Math.ceil(610 / TILE)
const buckets = Array.from({ length: cols * rows }, () => [])
for (const t of tracts) {
  const reach = 2.5 * Math.max(0.7 / TILE_RES, t.sigmaU) + 1 / TILE_RES
  for (let j = Math.max(0, Math.floor((t.y - reach) / TILE)); j <= Math.min(rows - 1, Math.floor((t.y + reach) / TILE)); j++)
    for (let i = Math.max(0, Math.floor((t.x - reach) / TILE)); i <= Math.min(cols - 1, Math.floor((t.x + reach) / TILE)); i++) buckets[j * cols + i].push(t)
}
const written = []
let bytes = 0
for (let j = 0; j < rows; j++)
  for (let i = 0; i < cols; i++) {
    const list = buckets[j * cols + i]
    if (!list.length) continue
    const img = render(TILE_RES, i * TILE, j * TILE, TILE, TILE, list)
    const { rgba, any } = toRgba(img)
    if (!any) continue
    const file = `${TILE_DIR}/${i}-${j}.webp`
    await webp(img, rgba, file)
    bytes += fs.statSync(file).size
    written.push(`${i}-${j}`)
  }
fs.writeFileSync(`${TILE_DIR}/index.json`, JSON.stringify({ tile: TILE, res: TILE_RES, tiles: written }))
console.log(`Wrote ${written.length} tiles of ${cols * rows} to ${TILE_DIR} (${(bytes / 1024 / 1024).toFixed(1)} MB, largest ${TILE * TILE_RES}px square)`)
