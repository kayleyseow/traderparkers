#!/usr/bin/env node
/**
 * Picks each state/city bag's main color from its cutout thumbnail
 * (public/bags/thumbs/<id>.webp) for the atlas's Bag colors view, and writes
 * public/data/bag-colors.json: { id: "#rrggbb" }.
 *
 * Hand corrections in scripts/bag-color-overrides.json ({ id: "#rrggbb" })
 * win over the automatic pick.
 *
 * Pixels are binned into a coarse color grid; the winner is the biggest bin,
 * weighted toward saturated colors so a bag's printed design beats its
 * off-white fabric, handles and shadows. Transparent pixels are skipped.
 *
 *   node scripts/build-bag-colors.mjs
 */
import fs from 'node:fs'
import sharp from 'sharp'

const dir = 'public/bags/thumbs'
const out = {}
for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.webp'))) {
  const id = file.replace(/\.webp$/, '')
  const { data, info } = await sharp(`${dir}/${file}`).resize(48, 72, { fit: 'inside' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const bins = new Map()
  for (let i = 0; i < data.length; i += info.channels) {
    const [r, g, b, a] = [data[i], data[i + 1], data[i + 2], data[i + 3]]
    if (a < 200) continue
    const max = Math.max(r, g, b)
    const min = Math.min(r, g, b)
    const sat = max === 0 ? 0 : (max - min) / max
    const light = (max + min) / 2
    if (light < 28 || light > 238) continue
    const key = `${r >> 5},${g >> 5},${b >> 5}`
    const bin = bins.get(key) ?? { n: 0, w: 0, r: 0, g: 0, b: 0 }
    const w = 0.35 + sat
    bin.n++
    bin.w += w
    bin.r += r
    bin.g += g
    bin.b += b
    bins.set(key, bin)
  }
  const best = [...bins.values()].sort((a, b) => b.w - a.w)[0]
  if (!best) continue
  const hex = (v) => Math.round(v / best.n).toString(16).padStart(2, '0')
  out[id] = `#${hex(best.r)}${hex(best.g)}${hex(best.b)}`
}
Object.assign(out, JSON.parse(fs.readFileSync('scripts/bag-color-overrides.json', 'utf8')))
fs.writeFileSync('public/data/bag-colors.json', JSON.stringify(out, null, 0))
console.log(`Wrote colors for ${Object.keys(out).length} bags`)
console.log(out)
