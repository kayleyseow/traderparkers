#!/usr/bin/env node
/**
 * Precomputes the "By the numbers" analysis under the /map atlas into
 * public/data/atlas-stats.json, so the page only reads a small file:
 *
 * - states: stores per state, the states with none, share in the top three
 * - cities: towns with the most stores; the biggest cities (scripts/cities.json)
 *   with no Trader Joe's within 25 miles, and how many big cities have one within 10
 * - nearest: each store's great-circle miles to its nearest neighbor, as a
 *   histogram and the share within 2, 5 and 10 miles
 * - hours: opening and closing times (store-hours.json), 8 vs 9 am by time zone,
 *   stores whose hours aren't the same every day
 * - elevation: a histogram of store-elevations.json and the highs and lows
 * - zones: stores per time zone (src/atlas/timezones.ts)
 * - bags: state bags released per year, states with stores but no state bag,
 *   stores per current state bag
 * - interstates: share of stores within 3 and 10 miles of an Interstate
 *   (atlas-roads.json, measured in map units, ~3.05 miles each)
 * - spread: the mean center's nearest big city, north–south and east–west reach
 *
 * Re-run after stores.json, store-coords.json, store-hours.json,
 * store-elevations.json, encyclopedia.json or atlas-roads.json change:
 *   node scripts/build-atlas-stats.mjs
 */
import fs from 'node:fs'
import { geoAlbersUsa } from 'd3-geo'
import { timeZoneOf } from '../src/atlas/timezones.ts'

const projection = geoAlbersUsa().scale(1300).translate([487.5, 305])
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'))
const stores = read('public/data/stores.json')
const coords = read('public/data/store-coords.json')
const elevations = read('public/data/store-elevations.json')
const hours = read('public/data/store-hours.json')
const bags = read('public/data/encyclopedia.json')
const routes = read('public/data/atlas-routes.json')
const roads = read('public/data/atlas-roads.json')
const bigCities = read('scripts/cities.json')
const usMap = read('public/data/us-map.json')

const R_MI = 3958.8
const rad = Math.PI / 180
function miles([lng1, lat1], [lng2, lat2]) {
  const dLat = (lat2 - lat1) * rad
  const dLng = (lng2 - lng1) * rad
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2
  return 2 * R_MI * Math.asin(Math.min(1, Math.sqrt(a)))
}
const r1 = (n) => Math.round(n * 10) / 10
const pct = (n, d) => Math.round((n / d) * 100)
const countBy = (list, key) => list.reduce((m, x) => m.set(key(x), (m.get(key(x)) ?? 0) + 1), new Map())

const STATES = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware',
  DC: 'Washington, DC', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas',
  KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi',
  MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York',
  NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island',
  SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington',
  WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
}

const list = stores.filter((s) => coords[s.storeNumber]).map((s) => ({ ...s, n: String(s.storeNumber), ll: coords[s.storeNumber] }))
const total = list.length

// ── States ────────────────────────────────────────────────────────────────
const perState = [...countBy(list, (s) => s.state)].sort((a, b) => b[1] - a[1])
const withStores = new Set(perState.map(([s]) => s))
const none = Object.keys(STATES).filter((s) => !withStores.has(s))
const top3 = perState.slice(0, 3).reduce((a, [, c]) => a + c, 0)
const states = {
  withStores: perState.filter(([s]) => s !== 'DC').length,
  dc: withStores.has('DC'),
  none,
  top: perState.slice(0, 10),
  top3Share: pct(top3, total),
  caShare: pct(perState.find(([s]) => s === 'CA')?.[1] ?? 0, total),
  // California alone against the stores in the bottom N states combined.
  caBeatsBottom: (() => {
    const ca = perState[0][1]
    let sum = 0
    let k = 0
    for (const [, c] of [...perState].reverse()) {
      if (sum + c > ca) break
      sum += c
      k++
    }
    return { states: k, stores: sum }
  })(),
  singles: perState.filter(([, c]) => c === 1).map(([s]) => s),
  // Colorado and Kentucky sell wine in separate shops, listed as stores of their own.
  wineShops: list.filter((s) => /wine shop/i.test(s.name)).map((s) => [s.n, s.state]),
}

// ── Cities ────────────────────────────────────────────────────────────────
const perTown = [...countBy(list, (s) => `${s.city}|${s.state}`)].sort((a, b) => b[1] - a[1])
const nearestStore = (ll) => {
  let best = { n: '', mi: Infinity }
  for (const s of list) {
    const d = miles(ll, s.ll)
    if (d < best.mi) best = { n: s.n, mi: d }
  }
  return best
}
const lower48 = (st) => st !== 'AK' && st !== 'HI'
// Each city is measured from its Census point, moved to where people live when
// that point sits in empty land or water (scripts/build-atlas-population.mjs),
// the same way as Who lives near one; a city with no Census match keeps its listed point.
const cityFix = read('scripts/census-2020.json').cityPoints ?? {}
const cityRows = bigCities.map((c) => {
  const fix = cityFix[`${c.name}|${c.state}`]
  const ll = fix ? fix.ll : [c.lng, c.lat]
  const near = nearestStore(ll)
  const p = projection(ll)
  return { n: c.name, s: c.state, pop: fix ? Math.round(fix.pop / 1000) : c.pop, near, xy: p ? [r1(p[0]), r1(p[1])] : null }
})
const cities = {
  topTowns: perTown.slice(0, 5).map(([k, c]) => [...k.split('|'), c]),
  // The source list is the biggest US cities plus every state capital.
  listed: cityRows.length,
  within10: cityRows.filter((c) => c.near.mi <= 10).length,
  far: cityRows
    .filter((c) => lower48(c.s) && c.near.mi > 25)
    .sort((a, b) => b.pop - a.pop)
    .slice(0, 6)
    .map((c) => ({ city: c.n, state: c.s, pop: c.pop, miles: Math.round(c.near.mi), store: c.near.n, xy: c.xy })),
}

// ── Nearest neighbor ──────────────────────────────────────────────────────
const nn = list.map((a) => {
  let best = Infinity
  for (const b of list) if (a !== b) best = Math.min(best, miles(a.ll, b.ll))
  return best
})
const sortedNn = [...nn].sort((a, b) => a - b)
const NN_EDGES = [0, 1, 2, 3, 4, 5, 6, 8, 10, 15, 20, 30, 50, Infinity]
const nearest = {
  median: r1(sortedNn[Math.floor(sortedNn.length / 2)]),
  within: Object.fromEntries([1, 2, 5, 10].map((m) => [m, pct(nn.filter((d) => d <= m).length, total)])),
  over25: nn.filter((d) => d > 25).length,
  bins: NN_EDGES.slice(0, -1).map((lo, i) => [lo, NN_EDGES[i + 1] === Infinity ? null : NN_EDGES[i + 1], nn.filter((d) => d >= lo && d < NN_EDGES[i + 1]).length]),
  // Same block: stores under a quarter mile apart.
  twins: (() => {
    const out = []
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        const d = miles(list[i].ll, list[j].ll)
        if (d < 0.25) out.push([list[i].n, list[j].n, Math.round(d * 5280)])
      }
    return out.sort((a, b) => a[2] - b[2])
  })(),
}

// ── Hours ─────────────────────────────────────────────────────────────────
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const blank = (v) => !v || (v[0] === '00:00' && v[1] === '00:00')
const listedHours = list.filter((s) => hours[s.n] && DAYS.every((d) => !blank(hours[s.n][d])))
const opens = countBy(listedHours.flatMap((s) => DAYS.map((d) => hours[s.n][d][0])), (x) => x)
const closes = countBy(listedHours.flatMap((s) => DAYS.map((d) => hours[s.n][d][1])), (x) => x)
const sameAllWeek = listedHours.filter((s) => DAYS.every((d) => hours[s.n][d].join() === hours[s.n].Monday.join()))
const zoneName = (tz) =>
  ({ 'America/Los_Angeles': 'Pacific', 'America/Phoenix': 'Mountain', 'America/Denver': 'Mountain', 'America/Boise': 'Mountain', 'America/Chicago': 'Central', 'America/New_York': 'Eastern', 'America/Detroit': 'Eastern' })[tz] ?? tz
const zoneOf = (s) => zoneName(timeZoneOf(s.state, s.ll[0], s.ll[1]))
const at8 = (s) => hours[s.n].Monday[0] === '08:00'
const hoursOut = {
  listed: listedHours.length,
  unlisted: total - listedHours.length,
  opens: [...opens].sort((a, b) => b[1] - a[1]),
  closes: [...closes].sort((a, b) => b[1] - a[1]),
  allCloseAt: closes.size === 1 ? [...closes.keys()][0] : null,
  open8: listedHours.filter(at8).length,
  open9: listedHours.filter((s) => hours[s.n].Monday[0] === '09:00').length,
  sameAllWeek: sameAllWeek.length,
  different: listedHours
    .filter((s) => !sameAllWeek.includes(s))
    .map((s) => ({ store: s.n, name: s.name, state: s.state, week: hours[s.n].Monday, sunday: hours[s.n].Sunday })),
  // Share opening at 8 in each time zone.
  open8ByZone: Object.fromEntries(
    ['Pacific', 'Mountain', 'Central', 'Eastern'].map((z) => {
      const inZone = listedHours.filter((s) => zoneOf(s) === z)
      return [z, pct(inZone.filter(at8).length, inZone.length)]
    }),
  ),
  // From the first store opening to the last closing, on a weekday, in hours (standard time).
  openSpan: (() => {
    const offset = { Pacific: 8, Mountain: 7, Central: 6, Eastern: 5 }
    const utc = (s, i) => parseInt(hours[s.n].Monday[i]) + offset[zoneOf(s)]
    const first = listedHours.reduce((a, b) => (utc(b, 0) < utc(a, 0) ? b : a))
    const last = listedHours.reduce((a, b) => (utc(b, 1) > utc(a, 1) ? b : a))
    return { hours: utc(last, 1) - utc(first, 0), first: [zoneOf(first), hours[first.n].Monday[0]], last: [zoneOf(last), hours[last.n].Monday[1]] }
  })(),
  // Daily opening hours across all listed stores, per week.
  weeklyHours: listedHours.reduce((a, s) => a + DAYS.reduce((b, d) => b + (parseInt(hours[s.n][d][1]) - parseInt(hours[s.n][d][0])), 0), 0),
}

// ── Elevation ─────────────────────────────────────────────────────────────
const ft = list.map((s) => elevations[s.n]).filter((e) => typeof e === 'number')
const EL_EDGES = [-Infinity, 100, 500, 1000, 2000, 3000, 4000, 5000, 6000, Infinity]
const sortedFt = [...ft].sort((a, b) => a - b)
const elevation = {
  count: ft.length,
  median: sortedFt[Math.floor(sortedFt.length / 2)],
  over5000: ft.filter((e) => e > 5000).length,
  under100: ft.filter((e) => e < 100).length,
  under100Share: pct(ft.filter((e) => e < 100).length, ft.length),
  belowSea: list.filter((s) => elevations[s.n] < 0).map((s) => s.n),
  highStates: [...countBy(list.filter((s) => elevations[s.n] > 5000), (s) => s.state)].sort((a, b) => b[1] - a[1]),
  bins: EL_EDGES.slice(0, -1).map((lo, i) => [lo === -Infinity ? null : lo, EL_EDGES[i + 1] === Infinity ? null : EL_EDGES[i + 1], ft.filter((e) => e >= lo && e < EL_EDGES[i + 1]).length]),
}

// ── Time zones ────────────────────────────────────────────────────────────
const zones = ['Pacific', 'Mountain', 'Central', 'Eastern'].map((z) => [z, list.filter((s) => zoneOf(s) === z).length])
const arizona = list.filter((s) => timeZoneOf(s.state, s.ll[0], s.ll[1]) === 'America/Phoenix').length

// ── Bags ──────────────────────────────────────────────────────────────────
const stateBags = bags.filter((b) => b.type === 'state' && b.stateCode)
const current = stateBags.filter((b) => !b.retired)
const years = [...countBy(stateBags, (b) => b.year)].sort((a, b) => a[0] - b[0])
const bagStates = new Set(stateBags.map((b) => b.stateCode))
const perStateMap = new Map(perState)
const ratio = [...new Set(current.map((b) => b.stateCode))].map((s) => [s, perStateMap.get(s) ?? 0, current.filter((b) => b.stateCode === s).length])
const byOld = [...current].sort((a, b) => a.year - b.year)
const bagsOut = {
  total: stateBags.length,
  current: current.length,
  retired: stateBags.length - current.length,
  states: bagStates.size,
  years,
  peak: years.reduce((a, b) => (b[1] > a[1] ? b : a)),
  noBag: perState.filter(([s]) => !bagStates.has(s)).map(([s, c]) => [s, c]),
  noBagStores: perState.filter(([s]) => !bagStates.has(s)).reduce((a, [, c]) => a + c, 0),
  storesPerBag: r1(total / current.length),
  // Fewest stores per current bag, and most.
  fewest: [...ratio].sort((a, b) => a[1] / a[2] - b[1] / b[2]).slice(0, 3),
  most: [...ratio].sort((a, b) => b[1] / b[2] - a[1] / a[2]).slice(0, 3),
  oldest: byOld.filter((b) => b.year === byOld[0].year).map((b) => [b.name, b.stateCode]),
  newest: byOld.filter((b) => b.year === byOld.at(-1).year).map((b) => [b.name, b.stateCode]),
  firstYear: byOld[0].year,
  lastYear: byOld.at(-1).year,
}

// ── Interstates ───────────────────────────────────────────────────────────
const MI_PER_UNIT = R_MI / 1300
const segs = []
for (const r of roads.roads) {
  let prev = null
  for (const [, cmd, xs, ys] of r.d.matchAll(/([ML])(-?[\d.]+),(-?[\d.]+)/g)) {
    const p = [Number(xs), Number(ys)]
    if (cmd === 'L' && prev) segs.push([prev, p])
    prev = p
  }
}
const segDist = ([x, y], [[ax, ay], [bx, by]]) => {
  const dx = bx - ax
  const dy = by - ay
  const t = dx || dy ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))) : 0
  return Math.hypot(x - ax - t * dx, y - ay - t * dy)
}
const roadMiles = list.map((s) => {
  const p = projection(s.ll)
  let best = Infinity
  for (const sg of segs) best = Math.min(best, segDist(p, sg))
  return best * MI_PER_UNIT
})
const interstates = {
  within3: pct(roadMiles.filter((d) => d <= 3).length, total),
  within10: pct(roadMiles.filter((d) => d <= 10).length, total),
  farthest: (() => {
    const i = roadMiles.indexOf(Math.max(...roadMiles))
    return { store: list[i].n, miles: Math.round(roadMiles[i]) }
  })(),
}

// ── Spread ────────────────────────────────────────────────────────────────
const pts = list.map((s) => projection(s.ll))
const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length
const cy = pts.reduce((a, p) => a + p[1], 0) / pts.length
const centerLL = projection.invert([cx, cy])
// Each state's outline as rings of [x, y] (the paths are only M/L/Z), for point in polygon.
const inRegion = (r, [x, y]) => {
  let inside = false
  for (const part of r.d.split(/Z/i).filter((t) => t.trim())) {
    const poly = part.replace(/^M/i, '').split(/[LM]/i).map((xy) => xy.split(',').map(Number))
    for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) {
      const [xa, ya] = poly[a]
      const [xb, yb] = poly[b]
      if (ya > y !== yb > y && x < ((xb - xa) * (y - ya)) / (yb - ya) + xa) inside = !inside
    }
  }
  return inside
}
const centerState = usMap.regions.find((r) => r.id !== 'DC' && inRegion(r, [cx, cy]))?.id ?? null
const compass = (from, to) => {
  const [l1, p1] = from.map((v) => v * rad)
  const [l2, p2] = to.map((v) => v * rad)
  const brg = Math.atan2(Math.sin(l2 - l1) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(l2 - l1)) / rad
  return ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(((brg + 360) % 360) / 45) % 8]
}
const closestCity = bigCities.map((c) => ({ c, mi: miles(centerLL, [c.lng, c.lat]) })).sort((a, b) => a.mi - b.mi)[0]
const extreme = (f) => list.reduce((a, b) => (f(b) > f(a) ? b : a))
const north = extreme((s) => s.ll[1])
const south = extreme((s) => -s.ll[1])
const east = extreme((s) => s.ll[0])
const west = extreme((s) => -s.ll[0])
const spread = {
  center: {
    xy: [r1(cx), r1(cy)],
    state: centerState,
    city: closestCity.c.name,
    cityState: closestCity.c.state,
    miles: Math.round(closestCity.mi),
    // Which way the center lies from that city.
    direction: compass([closestCity.c.lng, closestCity.c.lat], centerLL),
  },
  northSouth: Math.round(miles([north.ll[0], north.ll[1]], [north.ll[0], south.ll[1]])),
  eastWest: Math.round(miles(east.ll, west.ll)),
  north: north.n,
  south: south.n,
  east: east.n,
  west: west.n,
}

// ── People (US Census 2020, from scripts/build-atlas-population.mjs) ─────
const census = read('scripts/census-2020.json')
const popOf = (st) => census.states[st].pop
const withStoreCodes = [...withStores]
const nearRank = withStoreCodes.filter((s) => s !== 'DC').map((s) => [s, census.states[s].near10]).sort((a, b) => b[1] - a[1])
const people = {
  total: census.total,
  tracts: census.tracts,
  within: census.within,
  share: Object.fromEntries(Object.entries(census.within).map(([d, n]) => [d, r1((n / census.total) * 100)])),
  curve: census.curve,
  // Share of each state's people within 10 miles of a store (states with stores, DC aside).
  best: nearRank.slice(0, 5),
  worst: nearRank.slice(-5).reverse(),
  dc: census.states.DC.near10,
  farPlaces: census.farPlaces.map((p) => {
    const xy = projection(p.ll)
    return { ...p, xy: xy ? [r1(xy[0]), r1(xy[1])] : null }
  }),
}

// ── Stores per area and per person, by state ──────────────────────────────
const perStateCount = new Map(perState)
const density = (() => {
  const rows = withStoreCodes.map((st) => {
    const c = perStateCount.get(st)
    return { st, stores: c, per10k: (c / census.states[st].landSqMi) * 10000, perM: (c / popOf(st)) * 1e6 }
  })
  const states = rows.filter((r) => r.st !== 'DC')
  const dc = rows.find((r) => r.st === 'DC')
  const rankOf = (key) => [...states].sort((a, b) => b[key] - a[key])
  const byArea = rankOf('per10k')
  const byPeople = rankOf('perM')
  return {
    nationalPer10k: r1((total / Object.values(census.states).reduce((a, s) => a + s.landSqMi, 0)) * 10000),
    nationalPerM: r1((total / census.total) * 1e6),
    byArea: byArea.slice(0, 12).map((r) => [r.st, r1(r.per10k)]),
    byPeople: byPeople.slice(0, 12).map((r) => [r.st, r1(r.perM)]),
    lowestPerM: byPeople.slice(-3).reverse().map((r) => [r.st, r1(r.perM)]),
    caRank: { area: byArea.findIndex((r) => r.st === 'CA') + 1, people: byPeople.findIndex((r) => r.st === 'CA') + 1 },
    dc: dc ? { stores: dc.stores, per10k: Math.round(dc.per10k), perM: r1(dc.perM), landSqMi: census.states.DC.landSqMi } : null,
  }
})()

// ── For map nerds ─────────────────────────────────────────────────────────
// Seeded random numbers, so the permutation test gives the same p each run.
let seed = 20201
const random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648)
const L48 = Object.keys(STATES).filter(lower48)
const l48Land = L48.reduce((a, s) => a + census.states[s].landSqMi, 0)
const nerds = {}

// Nearest-neighbor G-function: share of stores whose nearest store is within d,
// against complete spatial randomness at the same density: 1 - exp(-λπd²).
{
  const lambda = total / l48Land
  const G = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40].map((d) => [d, r1((nn.filter((x) => x <= d).length / total) * 100), r1((1 - Math.exp(-lambda * Math.PI * d * d)) * 100)])
  // Where the gap between the two curves is widest.
  const widest = G.reduce((a, b) => (b[1] - b[2] > a[1] - a[2] ? b : a))
  nerds.g = { curve: G, widest, randomMedian: r1(Math.sqrt(Math.log(2) / (lambda * Math.PI))), median: nearest.median, landSqMi: l48Land }
}

// Minimum spanning tree (Prim's), then single-linkage clusters by cutting long edges.
{
  const n = list.length
  const inTree = new Uint8Array(n)
  const dist = new Float64Array(n).fill(Infinity)
  const from = new Int32Array(n).fill(-1)
  dist[0] = 0
  const edges = []
  for (let k = 0; k < n; k++) {
    let u = -1
    for (let i = 0; i < n; i++) if (!inTree[i] && (u < 0 || dist[i] < dist[u])) u = i
    inTree[u] = 1
    if (from[u] >= 0) edges.push([from[u], u, dist[u]])
    for (let v = 0; v < n; v++) {
      if (inTree[v]) continue
      const d = miles(list[u].ll, list[v].ll)
      if (d < dist[v]) {
        dist[v] = d
        from[v] = u
      }
    }
  }
  const clusters = (cut) => {
    const parent = list.map((_, i) => i)
    const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])))
    for (const [a, b, d] of edges) if (d <= cut) parent[find(a)] = find(b)
    const groups = new Map()
    list.forEach((s, i) => (groups.get(find(i)) ?? groups.set(find(i), []).get(find(i))).push(s))
    return [...groups.values()].sort((a, b) => b.length - a.length)
  }
  // A cluster's name: the big city nearest its middle.
  const describe = (g) => ({
    stores: g.length,
    near: (() => {
      const m = [g.reduce((a, s) => a + s.ll[0], 0) / g.length, g.reduce((a, s) => a + s.ll[1], 0) / g.length]
      const c = bigCities.reduce((a, b) => (miles(m, [b.lng, b.lat]) < miles(m, [a.lng, a.lat]) ? b : a))
      return `${c.name}, ${c.state}`
    })(),
    states: [...countBy(g, (s) => s.state)].sort((a, b) => b[1] - a[1]).map(([st]) => st),
  })
  const sorted = [...edges].sort((a, b) => b[2] - a[2])
  const at = (cut) => {
    const g = clusters(cut)
    return { cut, count: g.length, singles: g.filter((x) => x.length === 1).length, top: g.slice(0, 3).map(describe) }
  }
  nerds.mst = {
    totalMiles: Math.round(edges.reduce((a, e) => a + e[2], 0)),
    longest: sorted.slice(0, 3).map(([a, b, d]) => [list[a].n, list[b].n, Math.round(d)]),
    // Cut just the longest edge: the two halves it leaves (stores, with the side holding Wichita's store first).
    split: (() => {
      const g = clusters(sorted[0][2] - 0.01)
      const side = g.find((x) => x.includes(list[sorted[0][0]]))
      return [side.length, total - side.length]
    })(),
    cuts: [10, 25, 50].map(at),
    curve: [2, 3, 5, 7, 10, 15, 25, 35, 50, 75, 100, 150, 200].map((c) => [c, clusters(c).length]),
    medianEdge: r1([...edges].sort((a, b) => a[2] - b[2])[Math.floor(edges.length / 2)][2]),
  }
}

// Lower-48 land on the equal-area map: the state outlines as rings, and
// polygon clipping against a convex window (Sutherland-Hodgman), so areas of
// territories and the hull are exact on the map. Square miles per map unit²
// follow from the projection's scale.
const SQMI_PER_UNIT2 = (R_MI / 1300) ** 2
const ringsOf = (d) => d.split(/Z/i).filter((t) => t.trim()).map((part) => part.replace(/^M/i, '').split(/[LM]/i).map((xy) => xy.split(',').map(Number)))
const signedArea = (ring) => ring.reduce((a, q, i) => a + q[0] * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * q[1], 0) / 2
const bboxOf = (ring) => ring.reduce(([x0, y0, x1, y1], [x, y]) => [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)], [Infinity, Infinity, -Infinity, -Infinity])
const landRings = usMap.regions.filter((r) => lower48(r.id)).flatMap((r) => ringsOf(r.d).map((ring) => ({ st: r.id, ring, box: bboxOf(ring) })))
// Each state's area from its rings, signed so lakes cut out of a state subtract.
const stateSqMi = {}
for (const { st, ring } of landRings) stateSqMi[st] = (stateSqMi[st] ?? 0) + signedArea(ring)
for (const st in stateSqMi) stateSqMi[st] = Math.abs(stateSqMi[st]) * SQMI_PER_UNIT2
const lower48SqMi = Object.values(stateSqMi).reduce((a, b) => a + b, 0)
/** Land area (sq mi) inside a convex polygon given counter-clockwise or clockwise. */
function landInside(win) {
  const box = bboxOf(win)
  const orient = Math.sign(signedArea(win))
  let total = 0
  for (const { ring, box: b } of landRings) {
    if (b[0] > box[2] || b[2] < box[0] || b[1] > box[3] || b[3] < box[1]) continue
    let poly = ring
    for (let k = 0; k < win.length && poly.length; k++) {
      const a = win[k]
      const c = win[(k + 1) % win.length]
      const side = (q) => orient * ((c[0] - a[0]) * (q[1] - a[1]) - (c[1] - a[1]) * (q[0] - a[0]))
      const out = []
      for (let i = 0; i < poly.length; i++) {
        const p = poly[i]
        const q = poly[(i + 1) % poly.length]
        const sp = side(p)
        const sq = side(q)
        if (sp >= 0) out.push(p)
        if ((sp >= 0) !== (sq >= 0)) {
          const t = sp / (sp - sq)
          out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])])
        }
      }
      poly = out
    }
    if (poly.length >= 3) total += signedArea(poly)
  }
  return Math.abs(total) * SQMI_PER_UNIT2
}

// Voronoi territories clipped to the lower 48: each store's Voronoi cell on the
// map (as the Store territories layer draws it), cut to the land. Stores at the
// very same spot (a grocery store and its wine shop) split their cell.
{
  const sites = new Map()
  list.forEach((s) => {
    const p = projection(s.ll)
    const k = p.join()
    ;(sites.get(k) ?? sites.set(k, { p, stores: [] }).get(k)).stores.push(s)
  })
  const siteList = [...sites.values()]
  const BOX = [[-20, -20], [usMap.width + 20, -20], [usMap.width + 20, usMap.height + 20], [-20, usMap.height + 20]]
  const halfPlane = (poly, a, b) => {
    const mx = (a[0] + b[0]) / 2
    const my = (a[1] + b[1]) / 2
    const side = (p) => (p[0] - mx) * (b[0] - a[0]) + (p[1] - my) * (b[1] - a[1])
    const out = []
    for (let k = 0; k < poly.length; k++) {
      const p = poly[k]
      const q = poly[(k + 1) % poly.length]
      const sp = side(p)
      const sq = side(q)
      if (sp <= 0) out.push(p)
      if ((sp < 0 && sq > 0) || (sp > 0 && sq < 0)) {
        const t = sp / (sp - sq)
        out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])])
      }
    }
    return out
  }
  const area = new Map()
  for (const site of siteList) {
    const d = (o) => Math.hypot(o.p[0] - site.p[0], o.p[1] - site.p[1])
    let cell = BOX
    for (const o of siteList.filter((o) => o !== site).sort((x, y) => d(x) - d(y))) {
      const reach = Math.max(...cell.map(([x, y]) => Math.hypot(x - site.p[0], y - site.p[1])))
      if (d(o) > 2 * reach) break
      cell = halfPlane(cell, site.p, o.p)
    }
    const sq = landInside(cell) / site.stores.length
    for (const st of site.stores) area.set(st.n, sq)
  }
  const sum = [...area.values()].reduce((a, b) => a + b, 0)
  if (Math.abs(sum - lower48SqMi) > 1) throw new Error(`territories add up to ${sum}, not ${lower48SqMi}`)
  const order = [...area.entries()].sort((a, b) => a[1] - b[1])
  const sortedA = order.map(([, a]) => a)
  let cum = 0
  let prevY = 0
  let g = 0
  const lorenz = [[0, 0]]
  sortedA.forEach((a, k) => {
    cum += a
    const y = cum / sum
    g += (y + prevY) / sortedA.length
    prevY = y
    if ((k + 1) % Math.ceil(sortedA.length / 20) === 0 || k === sortedA.length - 1) lorenz.push([r1(((k + 1) / sortedA.length) * 100), r1(y * 100)])
  })
  const top10 = sortedA.slice(-Math.round(sortedA.length / 10)).reduce((a, b) => a + b, 0)
  nerds.voronoi = {
    lower48SqMi: Math.round(lower48SqMi),
    check: Object.fromEntries(['CA', 'TX', 'RI'].map((st) => [st, Math.round(stateSqMi[st])])),
    median: Math.round(sortedA[Math.floor(sortedA.length / 2)]),
    mean: Math.round(sum / sortedA.length),
    biggest: { store: order.at(-1)[0], sqMi: Math.round(order.at(-1)[1]) },
    smallest: { store: order[0][0], sqMi: r1(order[0][1]) },
    under10: sortedA.filter((a) => a < 10).length,
    over10k: sortedA.filter((a) => a > 10000).length,
    top10Share: Math.round((top10 / sum) * 100),
    gini: +(1 - g).toFixed(2),
    lorenz,
  }
}

// Stores against people by state: a Lorenz curve, its Gini, and location
// quotients (a state's stores per person over the national rate).
{
  const rows = Object.keys(STATES).map((st) => ({ st, pop: popOf(st), stores: perStateCount.get(st) ?? 0 }))
  rows.sort((a, b) => a.stores / a.pop - b.stores / b.pop)
  let x = 0
  let y = 0
  let area = 0
  const curve = [[0, 0]]
  for (const r of rows) {
    const nx = x + r.pop / census.total
    const ny = y + r.stores / total
    area += (nx - x) * (ny + y)
    x = nx
    y = ny
    curve.push([r1(x * 100), r1(y * 100)])
  }
  const rate = total / census.total
  const lq = rows.map((r) => [r.st, +(r.stores / r.pop / rate).toFixed(2)])
  const statesOnly = lq.filter(([st]) => st !== 'DC')
  // Half the people: the share of stores in the states with the fewest stores per person that hold half the population.
  let px = 0
  let sy = 0
  for (const r of rows) {
    if (px + r.pop / census.total > 0.5) break
    px += r.pop / census.total
    sy += r.stores / total
  }
  nerds.lorenz = {
    gini: +(1 - area).toFixed(2),
    curve,
    lqTop: [...statesOnly].reverse().slice(0, 4),
    lqBottom: statesOnly.filter(([, v]) => v > 0).slice(0, 4),
    zeroStates: statesOnly.filter(([, v]) => v === 0).length,
    lqDC: lq.find(([st]) => st === 'DC')?.[1] ?? null,
    lowHalf: { people: Math.round(px * 100), stores: Math.round(sy * 100) },
  }
}

// Moran's I of stores per million people across neighboring states (queen
// contiguity: sharing a border or just a corner, from the us-atlas topology),
// lower 48 and DC, with a 9,999-permutation test.
{
  const topo = read('node_modules/us-atlas/states-10m.json')
  const fipsToCode = Object.fromEntries(Object.entries({ ...census.states }).map(([st]) => [st, st]))
  const nameToCode = Object.fromEntries(Object.entries(STATES).map(([c, nm]) => [nm, c]))
  nameToCode['District of Columbia'] = 'DC'
  // Each arc's two end points (absolute, quantized), which are where borders meet.
  const ends = topo.arcs.map((arc) => {
    let x = 0
    let y = 0
    const pts = arc.map(([dx, dy]) => [(x += dx), (y += dy)])
    return [pts[0].join(), pts.at(-1).join()]
  })
  const units = []
  const nodes = []
  const arcSets = []
  for (const g of topo.objects.states.geometries) {
    const code = nameToCode[g.properties.name]
    if (!code || !lower48(code)) continue
    const arcs = (g.type === 'Polygon' ? [g.arcs] : g.arcs).flat(2).map((a) => (a < 0 ? ~a : a))
    units.push(code)
    arcSets.push(new Set(arcs))
    nodes.push(new Set(arcs.flatMap((a) => ends[a])))
  }
  let W = units.map((_, i) => units.map((__, j) => (i !== j && [...nodes[i]].some((p) => nodes[j].has(p)) ? 1 : 0)))
  const rook = units.map((_, i) => units.map((__, j) => (i !== j && [...arcSets[i]].some((a) => arcSets[j].has(a)) ? 1 : 0)))
  const cornerOnly = []
  units.forEach((a, i) => units.forEach((b, j) => i < j && W[i][j] && !rook[i][j] && cornerOnly.push(`${a}-${b}`)))
  const v = units.map((st) => ((perStateCount.get(st) ?? 0) / popOf(st)) * 1e6)
  const moran = (vals) => {
    const n = vals.length
    const mean = vals.reduce((a, b) => a + b, 0) / n
    const z = vals.map((x) => x - mean)
    let num = 0
    let wsum = 0
    for (let i = 0; i < n; i++) {
      const row = W[i].reduce((a, b) => a + b, 0)
      for (let j = 0; j < n; j++) if (W[i][j]) num += (W[i][j] / row) * z[i] * z[j]
      wsum += 1
    }
    return (n / wsum) * (num / z.reduce((a, b) => a + b * b, 0))
  }
  const I = moran(v)
  // Moran scatter: each state's stores per person (as a z-score) against its neighbors' average.
  const mean = v.reduce((a, b) => a + b, 0) / v.length
  const sdv = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / v.length)
  const zs = v.map((x) => (x - mean) / sdv)
  const scatter = units.map((st, i) => {
    const nb = W[i].map((w, j) => (w ? zs[j] : null)).filter((x) => x !== null)
    return [st, +zs[i].toFixed(2), +(nb.reduce((a, b) => a + b, 0) / nb.length).toFixed(2)]
  })
  const dcAt = units.indexOf('DC')
  const Wfull = W.map((r) => [...r])
  const PERMS = 9999
  let atLeast = 0
  const perm = [...v]
  for (let k = 0; k < PERMS; k++) {
    for (let i = perm.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      ;[perm[i], perm[j]] = [perm[j], perm[i]]
    }
    if (moran(perm) >= I) atLeast++
  }
  // Again without DC, whose stores per person are off the chart, to see it isn't doing all the work.
  W = Wfull.filter((_, i) => i !== dcAt).map((r) => r.filter((_, j) => j !== dcAt))
  const vNoDC = v.filter((_, i) => i !== dcAt)
  const INoDC = moran(vNoDC)
  let atLeastNoDC = 0
  const permNoDC = [...vNoDC]
  for (let k = 0; k < PERMS; k++) {
    for (let i = permNoDC.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      ;[permNoDC[i], permNoDC[j]] = [permNoDC[j], permNoDC[i]]
    }
    if (moran(permNoDC) >= INoDC) atLeastNoDC++
  }
  nerds.moran = {
    I: +I.toFixed(2),
    expected: +(-1 / (units.length - 1)).toFixed(3),
    p: +((atLeast + 1) / (PERMS + 1)).toFixed(4),
    perms: PERMS,
    units: units.length,
    links: Wfull.flat().filter(Boolean).length / 2,
    cornerOnly,
    rookCheck: rook.flat().filter(Boolean).length / 2,
    scatter,
    noDC: { I: +INoDC.toFixed(2), p: +((atLeastNoDC + 1) / (PERMS + 1)).toFixed(4) },
  }
}

// Spread: standard distance around the mean center, and the convex hull's area.
{
  const p = list.map((s) => projection(s.ll))
  const cxy = [p.reduce((a, q) => a + q[0], 0) / p.length, p.reduce((a, q) => a + q[1], 0) / p.length]
  const cLL = projection.invert(cxy)
  const sd = Math.sqrt(list.reduce((a, s) => a + miles(s.ll, cLL) ** 2, 0) / list.length)
  // Andrew's monotone chain hull on the equal-area map.
  const sorted = [...p].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const half = (pts) => {
    const h = []
    for (const q of pts) {
      while (h.length >= 2 && cross(h.at(-2), h.at(-1), q) <= 0) h.pop()
      h.push(q)
    }
    h.pop()
    return h
  }
  const hull = [...half(sorted), ...half([...sorted].reverse())]
  const hullArea = Math.abs(signedArea(hull)) * SQMI_PER_UNIT2
  const hullLand = landInside(hull)
  // Share of stores within one standard distance of the center.
  const inside = list.filter((s) => miles(s.ll, cLL) <= sd).length
  // Half the stores lie within this many miles of the center.
  const radii = list.map((s) => miles(s.ll, cLL)).sort((a, b) => a - b)
  nerds.spread = {
    standardMiles: Math.round(sd),
    insideShare: pct(inside, total),
    medianRadius: Math.round(radii[Math.floor(radii.length / 2)]),
    hullSqMi: Math.round(hullArea),
    hullLandSqMi: Math.round(hullLand),
    lower48SqMi: Math.round(lower48SqMi),
    // Share of the lower 48 inside the hull, and of the hull that's land.
    hullShare: pct(hullLand, lower48SqMi),
    hullLandShare: pct(hullLand, hullArea),
    hullStores: hull.length,
    // Hull corners as map points, for the little outline chart.
    hull: hull.map(([x, y]) => [Math.round(x), Math.round(y)]),
    center: [Math.round(cxy[0]), Math.round(cxy[1])],
  }
}

const out = {
  stores: total,
  routes: { everyStore: routes.allStores.miles, bagTrip: routes.bagTrip.miles, bagStops: routes.bagTrip.stops.length },
  states,
  cities,
  nearest,
  hours: hoursOut,
  elevation,
  zones,
  arizona,
  bags: bagsOut,
  interstates,
  spread,
  people,
  density,
  nerds,
}
fs.writeFileSync('public/data/atlas-stats.json', JSON.stringify(out) + '\n')
console.log(JSON.stringify({ people, density, nerds }, null, 1))
console.log(`${(fs.statSync('public/data/atlas-stats.json').size / 1024).toFixed(1)} KB`)
