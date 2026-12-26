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
const cityRows = bigCities.map((c) => {
  const near = nearestStore([c.lng, c.lat])
  const p = projection([c.lng, c.lat])
  return { n: c.name, s: c.state, pop: c.pop, near, xy: p ? [r1(p[0]), r1(p[1])] : null }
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
}
fs.writeFileSync('public/data/atlas-stats.json', JSON.stringify(out) + '\n')
console.log(JSON.stringify(out, null, 1))
