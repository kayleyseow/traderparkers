#!/usr/bin/env node
/**
 * Builds public/data/atlas-relief.webp for the atlas's Terrain layer: Natural
 * Earth's public-domain 1:50m Shaded Relief (SR_50M), warped from its plain
 * lat/long grid onto the atlas's 975x610 Albers USA map (Alaska and Hawaii in
 * their insets), as a small grayscale image.
 *
 * Every output pixel is run back through the projection's invert to the
 * lng/lat it shows, and the relief is sampled there (bilinear). Flat land is
 * lifted to white, so the map can multiply it over the states and only the
 * shadows of the hills and mountains show.
 *
 * Download SR_50M.zip from naciscdn.org/naturalearth/50m/raster/SR_50M.zip,
 * unzip it into a folder, then:
 *
 *   node scripts/build-atlas-relief.mjs <folder with SR_50M.tif>
 */
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { geoAlbersUsa } from 'd3-geo'

const dir = process.argv[2]
if (!dir) throw new Error('Usage: node scripts/build-atlas-relief.mjs <folder with SR_50M.tif>')
const OUT = 'public/data/atlas-relief.webp'
// Output pixels per map unit. SR_50M has about 1.3 pixels per map unit at this scale, so more adds nothing.
const RES = 1.5
const W = Math.round(975 * RES), H = Math.round(610 * RES)
const projection = geoAlbersUsa().scale(1300).translate([487.5, 305])

const { data: src, info } = await sharp(path.join(dir, 'SR_50M.tif'), { limitInputPixels: false }).greyscale().raw().toBuffer({ resolveWithObject: true })
const SW = info.width, SH = info.height
// SR_50M.tfw: pixel centers from -179.9833 by 1/30 degree.
const sample = (lng, lat) => {
  const fx = (lng + 180) * (SW / 360) - 0.5, fy = (90 - lat) * (SH / 180) - 0.5
  const x0 = Math.max(0, Math.min(SW - 2, Math.floor(fx))), y0 = Math.max(0, Math.min(SH - 2, Math.floor(fy)))
  const tx = fx - x0, ty = fy - y0
  const i = y0 * SW + x0
  return (src[i] * (1 - tx) + src[i + 1] * tx) * (1 - ty) + (src[i + SW] * (1 - tx) + src[i + SW + 1] * tx) * ty
}

const raw = new Float32Array(W * H).fill(-1)
const hist = new Uint32Array(256)
for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++) {
    const ll = projection.invert([(x + 0.5) / RES, (y + 0.5) / RES])
    if (!ll || !projection(ll)) continue
    const v = sample(ll[0], ll[1])
    raw[y * W + x] = v
    hist[Math.round(v)]++
  }
// Flat land is the most common shade; lift it to white and stretch the shadows below it.
let flat = 0
for (let v = 100; v < 256; v++) if (hist[v] > hist[flat]) flat = v
const out = Buffer.alloc(W * H, 255)
for (let i = 0; i < raw.length; i++) {
  if (raw[i] < 0) continue
  const t = Math.min(1, raw[i] / flat)
  // A gentle curve keeps the faint folds of the plains from turning the whole map grey.
  out[i] = Math.round(255 * Math.pow(t, 1.35))
}
await sharp(out, { raw: { width: W, height: H, channels: 1 } }).webp({ quality: 62, effort: 6 }).toFile(OUT)
console.log(`Wrote ${OUT}: ${W}x${H}, flat land at ${flat}, ${(fs.statSync(OUT).size / 1024).toFixed(0)} KB`)
