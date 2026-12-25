#!/usr/bin/env node
/**
 * Reads each store's weekly opening hours from its locations.traderjoes.com
 * page (the schema.org openingHoursSpecification block) and writes
 * public/data/store-hours.json: { storeNumber: { Monday: ["09:00", "21:00"], ... } }.
 *
 * One page at a time with a pause between requests, to go easy on the site.
 * Stores whose page can't be read are left out (the atlas then treats them as
 * having unknown hours). Re-run occasionally; hours change.
 *
 *   node scripts/scrape-store-hours.mjs
 */

import { readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const PAUSE_MS = 2000
const RETRIES = 2

const __dirname = dirname(fileURLToPath(import.meta.url))
const STORES = resolve(__dirname, '..', 'public', 'data', 'stores.json')
const OUTPUT = resolve(__dirname, '..', 'public', 'data', 'store-hours.json')

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function parseHours(html) {
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    if (!m[1].includes('openingHoursSpecification')) continue
    try {
      const spec = JSON.parse(m[1]).openingHoursSpecification
      const week = {}
      for (const d of spec ?? []) if (d.dayOfWeek && d.opens && d.closes) week[d.dayOfWeek] = [d.opens, d.closes]
      return Object.keys(week).length ? week : null
    } catch {
      return null
    }
  }
  return null
}

async function fetchPage(url) {
  for (let attempt = 0; attempt <= RETRIES; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA } })
      if (res.ok) return await res.text()
    } catch {}
    await sleep(PAUSE_MS * (attempt + 2))
  }
  return null
}

const stores = JSON.parse(await readFile(STORES, 'utf8'))
const out = {}
let missing = 0
for (const [i, st] of stores.entries()) {
  const html = await fetchPage(st.url)
  const hours = html && parseHours(html)
  if (hours) out[st.storeNumber] = hours
  else missing++
  if ((i + 1) % 50 === 0) console.log(`${i + 1}/${stores.length} read, ${missing} without hours`)
  await sleep(PAUSE_MS)
}
await writeFile(OUTPUT, JSON.stringify(out))
console.log(`Wrote hours for ${Object.keys(out).length} of ${stores.length} stores (${missing} missing)`)
