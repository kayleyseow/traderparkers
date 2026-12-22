#!/usr/bin/env node
/**
 * Face-only crops of state/city and special-edition polypropylene bag photos for the
 * Encyclopedia gallery cards:
 * shaves the handles off the top so the printed face fills the card. The full
 * photos (handles included) stay as they are for each bag's own page.
 *
 * Every other card photo (front, back, and the first carousel frame) gets a plain resized
 * copy in public/bags/cards/ so the gallery never downloads a full-size PNG; carousel
 * frames past the first stay full size and only load once a card is hovered.
 *
 * Writes public/bags/faces/<same path>.webp, public/bags/cards/<same path>.webp and
 * public/data/face-crops.json ({ "<photo path>": "<card photo path>" }).
 * Re-run after replacing any bag photo.
 *
 * Usage: node scripts/build-face-crops.mjs
 */
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const PUB = resolve(ROOT, 'public')
// Kayley keeps these two with their handles showing.
const SKIP_IDS = new Set(['ri', 'ca-norcal'])
const VIEWS = /\/(front|back)\.png$/
// Cards render about 250px wide; this stays sharp at 2x.
const CARD_WIDTH = 560
const toCardWebp = (img) => img.resize({ width: CARD_WIDTH, withoutEnlargement: true }).webp({ quality: 82 })

/** First row (from the top) where the bag is at least `frac` of its widest row, held for a few rows. */
async function faceTop(file) {
  const { data, info } = await sharp(file).ensureAlpha().extractChannel(3).raw().toBuffer({ resolveWithObject: true })
  const { width: W, height: H } = info
  const cover = new Array(H).fill(0)
  for (let y = 0; y < H; y++) {
    let a = -1, b = -1
    for (let x = 0; x < W; x++) if (data[y * W + x] > 128) { if (a < 0) a = x; b = x }
    // count opaque pixels between the outer edges (handles are thin, the face is solid)
    let n = 0
    for (let x = a; a >= 0 && x <= b; x++) if (data[y * W + x] > 128) n++
    cover[y] = n
  }
  const max = Math.max(...cover)
  const hold = Math.max(4, Math.round(H * 0.01))
  for (let y = 0; y < H - hold; y++) {
    let ok = true
    for (let k = 0; k < hold && ok; k++) if (cover[y + k] < max * 0.62) ok = false
    if (ok) return { top: y, H, W }
  }
  return { top: 0, H, W }
}

const entries = JSON.parse(await readFile(resolve(PUB, 'data/encyclopedia.json'), 'utf8'))
const photos = new Set()
for (const e of entries) {
  // State bags, plus the special editions built the same way (rectangular polypropylene totes).
  const poly = e.type === 'special' && (e.materials ?? []).includes('polypropylene')
  if ((e.type !== 'state' && !poly) || SKIP_IDS.has(e.id)) continue
  const all = [...(e.referencePhotos ?? []), ...(e.variants ?? []).flatMap((v) => [...(v.referencePhotos ?? []), ...(v.colorways ?? []).map((c) => c.photo)])]
  for (const p of all) if (p && VIEWS.test(p)) photos.add(p)
}

await rm(resolve(PUB, 'bags/faces'), { recursive: true, force: true })
const manifest = {}
for (const p of [...photos].sort()) {
  const src = resolve(PUB, p)
  const { top, H, W } = await faceTop(src)
  // Photos cut at the bag's top edge still have the strap tabs sewn onto the face,
  // so they get the same shave below the edge as everything else.
  // Like the Rhode Island photo: keep the whole face and a short stub of the straps above its top edge.
  const STUB = 0.05
  const cut = Math.max(0, top - Math.round(H * STUB))
  // two passes: sharp would otherwise trim before extracting
  const cropped = await sharp(src).extract({ left: 0, top: cut, width: W, height: H - cut }).png().toBuffer()
  const face = await sharp(cropped).trim({ threshold: 1 }).toBuffer({ resolveWithObject: true })
  // no margin: the card shows these edge to edge
  const m = 0
  const out = p.replace(/^bags\//, 'bags/faces/').replace(/\.png$/, '.webp')
  await mkdir(dirname(resolve(PUB, out)), { recursive: true })
  await toCardWebp(sharp(face.data).extend({ top: m, bottom: m, left: m, right: m, background: { r: 0, g: 0, b: 0, alpha: 0 } })).toFile(resolve(PUB, out))
  manifest[p] = out
  console.log(`${p}  shaved ${((cut / H) * 100).toFixed(1)}%`)
}
const faceCount = Object.keys(manifest).length

/* Plain card-size copies for every other photo a gallery card shows at rest. */
const ANGLES = ['front', 'back', 'left', 'right', 'bottom']
const angleOf = (p) => {
  const base = p.split('/').pop().replace(/\.[^./]+$/, '').toLowerCase()
  return ANGLES.find((a) => base === a || base.endsWith('_' + a))
}
// Mirrors defaultReferencePhotos() + the card's front/back/first-carousel-frame picks in Encyclopedia.tsx.
function cardPhotos(e) {
  const v0 = e.variants?.[0]
  const photos = e.referencePhotos?.length
    ? e.referencePhotos
    : v0?.colorways?.length
      ? v0.colorways.map((c) => c.photo)
      : v0?.referencePhotos?.length
        ? v0.referencePhotos
        : e.referencePhoto
          ? [e.referencePhoto]
          : []
  const out = new Set()
  const front = photos.find((p) => angleOf(p) === 'front') ?? photos[0]
  const back = photos.find((p) => angleOf(p) === 'back')
  if (front) out.add(front)
  if (back) out.add(back)
  const variants = e.variants ?? []
  if (variants.some((v) => v.colorways?.length)) {
    const first = variants.flatMap((v) => (v.colorways ?? []).map((c) => c.photo))[0]
    if (first) out.add(first)
  } else if (variants.length > 1) {
    for (const a of ANGLES) {
      const hit = variants.map((v) => (v.referencePhotos ?? []).find((p) => angleOf(p) === a)).find(Boolean)
      if (hit) {
        out.add(hit)
        break
      }
    }
  }
  return out
}

await rm(resolve(PUB, 'bags/cards'), { recursive: true, force: true })
let cardCount = 0
for (const e of entries) {
  for (const p of cardPhotos(e)) {
    if (manifest[p] || /^https?:/.test(p) || !/\.(png|jpe?g|webp)$/i.test(p)) continue
    const out = p.replace(/^bags\//, 'bags/cards/').replace(/\.[^./]+$/, '.webp')
    await mkdir(dirname(resolve(PUB, out)), { recursive: true })
    await toCardWebp(sharp(resolve(PUB, p))).toFile(resolve(PUB, out))
    manifest[p] = out
    cardCount++
  }
}

await writeFile(resolve(PUB, 'data/face-crops.json'), JSON.stringify(manifest, null, 2) + '\n')
console.log(`${faceCount} face crops, ${cardCount} card photos`)
