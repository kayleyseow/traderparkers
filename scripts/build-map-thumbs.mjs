/**
 * Writes small front-photo thumbnails for every state/city bag to
 * public/bags/thumbs/<id>.webp, used by the Pantry map's hover card (the
 * full reference photos are over 1 MB each). Re-run after adding a state bag:
 *
 *   node scripts/build-map-thumbs.mjs
 */

import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'

const OUT_DIR = 'public/bags/thumbs'
const WIDTH = 200
const entries = JSON.parse(fs.readFileSync('public/data/encyclopedia.json', 'utf8'))

const frontOf = (photos) =>
  photos.find((p) => /(^|[/_])front\.[a-z]+$/i.test(p)) ?? photos[0]

fs.mkdirSync(OUT_DIR, { recursive: true })
let written = 0
const missing = []
for (const e of entries) {
  if (e.type !== 'state') continue
  const photos = e.referencePhotos ?? e.variants?.[0]?.referencePhotos ?? (e.referencePhoto ? [e.referencePhoto] : [])
  const src = photos.length ? path.join('public', frontOf(photos)) : null
  if (!src || !fs.existsSync(src)) {
    missing.push(e.id)
    continue
  }
  await sharp(src).resize({ width: WIDTH }).webp({ quality: 80 }).toFile(path.join(OUT_DIR, `${e.id}.webp`))
  written++
}
console.log(`Wrote ${written} thumbnails to ${OUT_DIR}${missing.length ? `; no photo for: ${missing.join(', ')}` : ''}`)
