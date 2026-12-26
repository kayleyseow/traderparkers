#!/usr/bin/env node
/**
 * Works out how many people live near a Trader Joe's from US Census 2020 data,
 * and writes the small summary to scripts/census-2020.json, which
 * scripts/build-atlas-stats.mjs folds into public/data/atlas-stats.json.
 *
 * Inputs (public domain, US Census Bureau; download into a scratch dir, not the repo):
 *   CenPop2020_Mean_TR.txt          2020 population and center of population of every tract
 *     https://www2.census.gov/geo/docs/reference/cenpop2020/tract/CenPop2020_Mean_TR.txt
 *   2020_Gaz_tracts_national.txt    tract land areas (summed to each state's land area)
 *     https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2020_Gazetteer/2020_Gaz_tracts_national.zip
 *   2020_Gaz_place_national.txt     each city or town's internal point
 *     https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2020_Gazetteer/2020_Gaz_place_national.zip
 *   sub-est2022.csv                 each city's April 2020 population base (from the 2020 Census)
 *     https://www2.census.gov/programs-surveys/popest/datasets/2020-2022/cities/totals/sub-est2022.csv
 *
 * Distances are great-circle miles from each tract's center of population to
 * the nearest store. The 50 states and DC only (Puerto Rico has no store and
 * isn't on the map).
 *
 * Re-run after store-coords.json changes:
 *   node scripts/build-atlas-population.mjs /path/to/census-dir
 * then node scripts/build-atlas-stats.mjs
 */
import fs from 'node:fs'
import path from 'node:path'

const dir = process.argv[2]
if (!dir) throw new Error('usage: node scripts/build-atlas-population.mjs <dir with the Census files>')
const file = (f) => fs.readFileSync(path.join(dir, f), 'utf8').replace(/^﻿/, '')

const FIPS = {
  '01': 'AL', '02': 'AK', '04': 'AZ', '05': 'AR', '06': 'CA', '08': 'CO', '09': 'CT', '10': 'DE', '11': 'DC', '12': 'FL', '13': 'GA',
  '15': 'HI', '16': 'ID', '17': 'IL', '18': 'IN', '19': 'IA', '20': 'KS', '21': 'KY', '22': 'LA', '23': 'ME', '24': 'MD', '25': 'MA',
  '26': 'MI', '27': 'MN', '28': 'MS', '29': 'MO', '30': 'MT', '31': 'NE', '32': 'NV', '33': 'NH', '34': 'NJ', '35': 'NM', '36': 'NY',
  '37': 'NC', '38': 'ND', '39': 'OH', '40': 'OK', '41': 'OR', '42': 'PA', '44': 'RI', '45': 'SC', '46': 'SD', '47': 'TN', '48': 'TX',
  '49': 'UT', '50': 'VT', '51': 'VA', '53': 'WA', '54': 'WV', '55': 'WI', '56': 'WY',
}

const R_MI = 3958.8
const rad = Math.PI / 180
function miles([lng1, lat1], [lng2, lat2]) {
  const dLat = (lat2 - lat1) * rad
  const dLng = (lng2 - lng1) * rad
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2
  return 2 * R_MI * Math.asin(Math.min(1, Math.sqrt(a)))
}
const r1 = (n) => Math.round(n * 10) / 10
const r3 = (n) => Math.round(n * 1000) / 1000

const coords = JSON.parse(fs.readFileSync('public/data/store-coords.json', 'utf8'))
const stores = Object.entries(coords).map(([n, ll]) => ({ n, ll }))

// Nearest store by a 1° lat/long bucket grid, searched outward ring by ring.
// A ring k cells out is at least (k - 1) * 69 * cos(lat) miles away, so stop
// once that passes the best distance found.
const buckets = new Map()
const key = (i, j) => `${i},${j}`
for (const s of stores) {
  const k = key(Math.floor(s.ll[0]), Math.floor(s.ll[1]))
  ;(buckets.get(k) ?? buckets.set(k, []).get(k)).push(s)
}
function nearest(ll) {
  const i0 = Math.floor(ll[0])
  const j0 = Math.floor(ll[1])
  let best = { s: null, mi: Infinity }
  for (let k = 0; k < 120; k++) {
    // The closest a cell k rings out can be (longitude degrees shrink toward the poles).
    const minMi = (k - 1) * 69 * Math.cos(Math.min(72, Math.abs(ll[1]) + k) * rad)
    if (k > 1 && minMi > best.mi) break
    for (let i = i0 - k; i <= i0 + k; i++)
      for (let j = j0 - k; j <= j0 + k; j++) {
        if (Math.max(Math.abs(i - i0), Math.abs(j - j0)) !== k) continue
        for (const s of buckets.get(key(i, j)) ?? []) {
          const d = miles(ll, s.ll)
          if (d < best.mi) best = { s, mi: d }
        }
      }
  }
  return best
}
// Spot-check the grid search against brute force.
for (const ll of [[-106.44, 31.76], [-149.9, 61.2], [-157.85, 21.3], [-100.5, 47], [-73.99, 40.75]]) {
  const brute = Math.min(...stores.map((s) => miles(ll, s.ll)))
  if (Math.abs(nearest(ll).mi - brute) > 1e-9) throw new Error(`grid search disagrees at ${ll}`)
}

// ── Tracts ────────────────────────────────────────────────────────────────
const tracts = file('CenPop2020_Mean_TR.txt')
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .map((line) => line.split(','))
  .filter(([st]) => FIPS[st])
  .map(([st, , , pop, lat, lng]) => ({ st: FIPS[st], pop: Number(pop), ll: [Number(lng), Number(lat)] }))
for (const t of tracts) t.mi = nearest(t.ll).mi

const total = tracts.reduce((a, t) => a + t.pop, 0)
const within = (d, list = tracts) => list.reduce((a, t) => a + (t.mi <= d ? t.pop : 0), 0)
const CURVE = [1, 2, 3, 5, 10, 15, 25, 50, 100, 250]

const statePop = {}
for (const t of tracts) statePop[t.st] = (statePop[t.st] ?? 0) + t.pop
const stateNear = {}
for (const t of tracts) if (t.mi <= 10) stateNear[t.st] = (stateNear[t.st] ?? 0) + t.pop

// Land area per state: the sum of its tracts' land (ALAND, square meters).
const SQM_PER_SQMI = 2589988.110336
const land = {}
for (const line of file('2020_Gaz_tracts_national.txt').trim().split(/\r?\n/).slice(1)) {
  const [usps, , aland] = line.split('\t').map((c) => c.trim())
  if (Object.values(FIPS).includes(usps)) land[usps] = (land[usps] ?? 0) + Number(aland)
}

// ── Places: the biggest cities and towns far from a store ─────────────────
const placePop = new Map()
for (const line of file('sub-est2022.csv').trim().split(/\r?\n/).slice(1)) {
  // A few names are quoted and hold commas ("Lynchburg, Moore County ...").
  const c = line.match(/("[^"]*"|[^,]*)(,|$)/g).map((x) => x.replace(/,$/, '').replace(/^"|"$/g, ''))
  // SUMLEV 162: a whole incorporated place.
  if (c[0] === '162' && FIPS[c[1]]) placePop.set(c[1] + c[3], { name: c[8], pop: Number(c[10]) })
}
const places = []
for (const line of file('2020_Gaz_place_national.txt').trim().split(/\r?\n/).slice(1)) {
  const c = line.split('\t').map((x) => x.trim())
  const p = placePop.get(c[1])
  if (!p) continue
  const ll = [Number(c[11]), Number(c[10])]
  const near = nearest(ll)
  places.push({ name: p.name.replace(/ (city|town|village|municipality|borough)$/, '').replace(/ (city and borough|consolidated government \(balance\)|metro government \(balance\)|unified government \(balance\))$/i, ''), st: c[0], pop: p.pop, mi: near.mi, store: near.s.n, ll })
}
if (places.some((p) => !Number.isFinite(p.pop))) throw new Error('a city population did not parse')
// The cities in the Big cities list (scripts/cities.json) are measured from
// their listed downtown point, not the Census internal point, which for a
// sprawling city can sit far from its people (New Orleans East, Orlando's
// airport); both sections of By the numbers then measure every city alike.
const norm = (n) => n.toLowerCase().replace(/^st\.? /, 'saint ').replace(/[^a-z]/g, '')
const listed = JSON.parse(fs.readFileSync('scripts/cities.json', 'utf8'))
const listedPlace = new Map()
const unmatched = []
for (const c of listed) {
  // Exact name first; else the Census name starting with it ("Nashville-Davidson metropolitan government", "Boise City").
  const inState = places.filter((p) => p.st === c.state).sort((a, b) => b.pop - a.pop)
  const match = inState.find((p) => norm(p.name) === norm(c.name)) ?? inState.find((p) => norm(p.name).startsWith(norm(c.name)))
  if (!match) {
    unmatched.push(`${c.name}, ${c.state}`)
    continue
  }
  const near = nearest([c.lng, c.lat])
  Object.assign(match, { ll: [c.lng, c.lat], mi: near.mi, store: near.s.n })
  listedPlace.set(`${c.name}|${c.state}`, match)
}
if (unmatched.length) console.log(`Big cities with no Census place match (they keep their listed population): ${unmatched.join('; ')}`)

// A city's internal point can sit off in an empty part of it (San Francisco's
// is out on the Farallon Islands, Corpus Christi's in its bay). When no tract
// with 500+ people has its center within 5 miles, measure from the nearest
// one that does instead.
const peopled = tracts.filter((t) => t.pop >= 500)
const moved = []
const kept = []
for (const p of places.filter((p) => p.mi > 25 && p.st !== 'AK' && p.st !== 'HI').sort((a, b) => b.pop - a.pop)) {
  if (kept.length === 6) break
  let best = null
  for (const t of peopled) if (Math.abs(t.ll[1] - p.ll[1]) < 1 && (!best || miles(t.ll, p.ll) < miles(best.ll, p.ll))) best = t
  if (!best || miles(best.ll, p.ll) > 5) {
    if (best) {
      const near = nearest(best.ll)
      moved.push(`${p.name}, ${p.st}: ${Math.round(p.mi)} -> ${Math.round(near.mi)} mi`)
      Object.assign(p, { ll: best.ll, mi: near.mi, store: near.s.n })
    }
    if (p.mi <= 25) continue
  }
  kept.push(p)
}
const fixPoint = (ll) => {
  let best = null
  for (const t of peopled) if (Math.abs(t.ll[1] - ll[1]) < 1 && (!best || miles(t.ll, ll) < miles(best.ll, ll))) best = t
  return best && miles(best.ll, ll) > 5 ? best.ll : ll
}
const cityPoints = {}
for (const c of listed) {
  const m = listedPlace.get(`${c.name}|${c.state}`)
  cityPoints[`${c.name}|${c.state}`] = { ll: fixPoint([c.lng, c.lat]).map(r3), pop: m ? m.pop : c.pop * 1000 }
}

const farPlaces = kept
  .map((p) => ({ name: p.name, state: p.st, pop: p.pop, miles: Math.round(p.mi), store: p.store, ll: p.ll.map(r3) }))

const out = {
  source: 'US Census Bureau, 2020 Census: tract centers of population, 2020 Gazetteer tracts and places, city population base (sub-est2022)',
  tracts: tracts.length,
  total,
  within: Object.fromEntries([5, 10, 25, 50, 100].map((d) => [d, within(d)])),
  curve: CURVE.map((d) => [d, r1((within(d) / total) * 100)]),
  states: Object.fromEntries(
    Object.values(FIPS)
      .sort()
      .map((st) => [st, { pop: statePop[st], landSqMi: Math.round(land[st] / SQM_PER_SQMI), near10: r1(((stateNear[st] ?? 0) / statePop[st]) * 100) }]),
  ),
  farPlaces,
  cityPoints,
}
fs.writeFileSync('scripts/census-2020.json', JSON.stringify(out, null, 1) + '\n')
console.log(JSON.stringify({ ...out, states: undefined }, null, 1))
console.log('moved', moved)
console.log('CA', out.states.CA, 'TX', out.states.TX, 'DC', out.states.DC)
