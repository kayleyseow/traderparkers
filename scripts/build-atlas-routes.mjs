#!/usr/bin/env node
/**
 * Precomputes the atlas's two great routes into public/data/atlas-routes.json:
 *
 * - bagTrip: the shortest straight-line trip found that stops at one store in
 *   every state with a current (not retired) bag; for a state whose only
 *   current bag is a city bag, the stop is in that city. An open path.
 * - allStores: a near-shortest round trip through all the stores (the
 *   traveling-salesman problem), with `order`, the store numbers in visiting
 *   order. It starts and ends at the Arroyo Parkway store in Pasadena, the
 *   first Trader Joe's.
 *
 * Both use great-circle miles: nearest-neighbor start, then 2-opt and Or-opt
 * improvement; the bag trip also swaps which store it uses in each state.
 * Paths are in the 975x610 Albers USA map units.
 *
 *   node scripts/build-atlas-routes.mjs
 */
import fs from 'node:fs'
import { geoAlbersUsa, geoInterpolate } from 'd3-geo'

const projection = geoAlbersUsa().scale(1300).translate([487.5, 305])
const coords = JSON.parse(fs.readFileSync('public/data/store-coords.json', 'utf8'))
const stores = JSON.parse(fs.readFileSync('public/data/stores.json', 'utf8'))
const bags = JSON.parse(fs.readFileSync('public/data/encyclopedia.json', 'utf8')).filter((b) => b.type === 'state' && b.stateCode)

const R_MI = 3958.8
const rad = Math.PI / 180
const miles = ([lng1, lat1], [lng2, lat2]) => {
  const a = Math.sin(((lat2 - lat1) * rad) / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lng2 - lng1) * rad) / 2) ** 2
  return 2 * R_MI * Math.asin(Math.min(1, Math.sqrt(a)))
}
const r1 = (n) => Math.round(n * 10) / 10

/** Tour length; closed adds the leg home. */
const length = (tour, D, closed) => {
  let s = 0
  for (let i = 0; i < tour.length - 1; i++) s += D(tour[i], tour[i + 1])
  return closed ? s + D(tour[tour.length - 1], tour[0]) : s
}

function nearestNeighbor(n, D, start = 0) {
  const seen = new Uint8Array(n)
  const tour = [start]
  seen[start] = 1
  for (let k = 1; k < n; k++) {
    const last = tour[tour.length - 1]
    let best = -1
    for (let j = 0; j < n; j++) if (!seen[j] && (best < 0 || D(last, j) < D(last, best))) best = j
    tour.push(best)
    seen[best] = 1
  }
  return tour
}

/** 2-opt and Or-opt (move runs of 1-3 stops) until nothing improves. */
function improve(tour, D, closed) {
  const n = tour.length
  const at = (i) => tour[(i + n) % n]
  let better = true
  let passes = 0
  while (better && passes++ < 200) {
    better = false
    // 2-opt: reverse tour[i+1..j]
    for (let i = 0; i < n - 1; i++) {
      for (let j = i + 2; j < n; j++) {
        if (!closed && j === n - 1) {
          // Open path: reversing to the end only changes one edge.
          const delta = -D(tour[i], tour[i + 1]) + D(tour[i], tour[j])
          if (delta < -1e-9) {
            reverse(tour, i + 1, j)
            better = true
          }
          continue
        }
        if (closed && i === 0 && j === n - 1) continue
        const a = tour[i], b = tour[i + 1], c = tour[j], d = at(j + 1)
        const delta = D(a, c) + D(b, d) - D(a, b) - D(c, d)
        if (delta < -1e-9) {
          reverse(tour, i + 1, j)
          better = true
        }
      }
    }
    // Or-opt: move a run of 1-3 stops elsewhere.
    for (let len = 1; len <= 3; len++) {
      for (let i = 1; i + len < n - (closed ? 0 : 1); i++) {
        const prev = tour[i - 1], first = tour[i], last = tour[i + len - 1], next = at(i + len)
        const removeGain = D(prev, first) + D(last, next) - D(prev, next)
        let bestJ = -1, bestDelta = -1e-9
        for (let j = 0; j < n - 1; j++) {
          if (j >= i - 1 && j <= i + len - 1) continue
          const p = tour[j], q = tour[j + 1]
          const delta = D(p, first) + D(last, q) - D(p, q) - removeGain
          const deltaRev = D(p, last) + D(first, q) - D(p, q) - removeGain
          if (Math.min(delta, deltaRev) < bestDelta) {
            bestDelta = Math.min(delta, deltaRev)
            bestJ = deltaRev < delta ? -(j + 1) - 1 : j
          }
        }
        if (bestJ !== -1) {
          const rev = bestJ < -1
          const j = rev ? -bestJ - 2 : bestJ
          const run = tour.splice(i, len)
          if (rev) run.reverse()
          const insertAt = j < i ? j + 1 : j + 1 - len
          tour.splice(insertAt, 0, ...run)
          better = true
        }
      }
    }
  }
  return tour
}
function reverse(a, i, j) {
  while (i < j) {
    ;[a[i], a[j]] = [a[j], a[i]]
    i++
    j--
  }
}

const pathOf = (lls) => {
  let d = ''
  for (let i = 0; i < lls.length - 1; i++) {
    const f = geoInterpolate(lls[i], lls[i + 1])
    const leg = miles(lls[i], lls[i + 1])
    const steps = Math.max(1, Math.round(leg / 40))
    for (let s = i === 0 ? 0 : 1; s <= steps; s++) {
      const p = projection(f(s / steps))
      if (p) d += `${d ? 'L' : 'M'}${r1(p[0])},${r1(p[1])}`
    }
  }
  return d
}

// ── Every store ───────────────────────────────────────────────────────────
const all = stores.filter((s) => coords[s.storeNumber])
const ll = all.map((s) => coords[s.storeNumber])
const n = all.length
const M = new Float64Array(n * n)
for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) M[i * n + j] = M[j * n + i] = miles(ll[i], ll[j])
const D = (i, j) => M[i * n + j]
let bestAll = null
for (const start of [0, Math.floor(n / 3), Math.floor((2 * n) / 3)]) {
  const t = improve(nearestNeighbor(n, D, start), D, true)
  const L = length(t, D, true)
  if (!bestAll || L < bestAll.L) bestAll = { t, L }
}
// A round trip has no start; begin it in Pasadena (store 51, the first Trader Joe's).
const START_STORE = '51'
const startAt = Math.max(0, bestAll.t.findIndex((i) => all[i].storeNumber === START_STORE))
const allTour = [...bestAll.t.slice(startAt), ...bestAll.t.slice(0, startAt)]
console.log(`All stores: ${Math.round(bestAll.L).toLocaleString()} miles round trip`)

// ── One stop per bag you can still buy ────────────────────────────────────
// Where each current bag is sold (our best reading; the data doesn't say):
// - a state bag: any store in its state
// - a city bag (Boston, Chicago, Philadelphia, Portland): stores in that city
// - California's two bags: Northern California from stores clearly in the
//   north, Southern California from stores clearly in the south; the
//   ambiguous middle of the state (Fresno to San Luis Obispo) is left out.
const CA_SPLIT = { 'ca-norcal': (lat) => lat >= 37.0, 'ca-socal': (lat) => lat <= 34.6 }
const regions = bags
  .filter((b) => !b.retired)
  .map((b) => {
    const state = b.stateCode
    let options = all.map((s, i) => ({ s, i })).filter(({ s }) => s.state === state)
    let city = null
    if (CA_SPLIT[b.id]) options = options.filter(({ i }) => CA_SPLIT[b.id](ll[i][1]))
    else if (b.id !== state.toLowerCase()) {
      city = b.name
      const inCity = options.filter(({ s }) => s.city.toLowerCase() === b.name.toLowerCase())
      if (inCity.length) options = inCity
      else console.warn(`No store in ${b.name} for ${b.id}; using any ${state} store`)
    }
    return { state, city, bags: [b.id], options: options.map((o) => o.i) }
  })
  .filter((r) => r.options.length)
console.log(`${regions.length} bags you can still buy, each with stores that sell it`)

// Start each state at the store nearest the average of all states' stores, then
// alternate: route the chosen stops, re-pick each state's store given its neighbors.
const centroid = (idx) => {
  const ps = idx.map((i) => ll[i])
  return [ps.reduce((a, p) => a + p[0], 0) / ps.length, ps.reduce((a, p) => a + p[1], 0) / ps.length]
}
let pick = regions.map((r) => {
  const c = centroid(r.options)
  return r.options.reduce((best, i) => (miles(ll[i], c) < miles(ll[best], c) ? i : best), r.options[0])
})
let order = null
let tripLen = Infinity
for (let round = 0; round < 8; round++) {
  const k = regions.length
  const Dk = (a, b) => D(pick[a], pick[b])
  let best = null
  for (let s = 0; s < k; s++) {
    const t = improve(nearestNeighbor(k, Dk, s), Dk, false)
    const L = length(t, Dk, false)
    if (!best || L < best.L) best = { t, L }
  }
  order = best.t
  tripLen = best.L
  // Re-pick each stop's store to shorten its two legs.
  const next = [...pick]
  order.forEach((r, pos) => {
    const prev = pos > 0 ? next[order[pos - 1]] : null
    const after = pos < order.length - 1 ? next[order[pos + 1]] : null
    next[r] = regions[r].options.reduce((bestI, i) => {
      const cost = (x) => (prev !== null ? D(prev, x) : 0) + (after !== null ? D(x, after) : 0)
      return cost(i) < cost(bestI) ? i : bestI
    }, next[r])
  })
  const changed = next.some((v, i) => v !== pick[i])
  pick = next
  if (!changed) break
}
// Two bags from the same store (if a route ever lands that way) make one stop.
const tripStops = []
for (const r of order) {
  const store = all[pick[r]].storeNumber
  const last = tripStops[tripStops.length - 1]
  if (last && last.store === store) last.bags.push(...regions[r].bags)
  else tripStops.push({ store, state: regions[r].state, bags: [...regions[r].bags] })
}
const tripLl = tripStops.map((t) => coords[t.store])
const tripMiles = tripLl.slice(1).reduce((s, p, i) => s + miles(tripLl[i], p), 0)
console.log(`Bag trip: ${tripStops.length} stops, ${Math.round(tripMiles).toLocaleString()} miles, ${tripStops[0].state} to ${tripStops.at(-1).state}`)

const out = {
  bagTrip: {
    miles: Math.round(tripMiles),
    stops: tripStops.map((s) => ({ ...s, xy: projection(coords[s.store]).map(r1) })),
    d: pathOf(tripLl),
  },
  allStores: {
    miles: Math.round(bestAll.L),
    stores: allTour.length,
    order: allTour.map((i) => all[i].storeNumber),
    d: pathOf([...allTour, allTour[0]].map((i) => ll[i])),
  },
}
fs.writeFileSync('public/data/atlas-routes.json', JSON.stringify(out))
console.log(`Wrote public/data/atlas-routes.json (${(fs.statSync('public/data/atlas-routes.json').size / 1024).toFixed(0)} KB)`)
