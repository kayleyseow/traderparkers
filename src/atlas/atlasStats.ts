import { useJson } from './useJson'

type Bin = [number | null, number | null, number]

/** scripts/build-atlas-stats.mjs: the analysis behind By the numbers (and a few facts). */
export type AtlasStats = {
  stores: number
  routes: { everyStore: number; bagTrip: number; bagStops: number }
  states: {
    withStores: number
    dc: boolean
    none: string[]
    top: [string, number][]
    top3Share: number
    caShare: number
    caBeatsBottom: { states: number; stores: number }
    singles: string[]
    wineShops: [string, string][]
  }
  cities: {
    topTowns: [string, string, number][]
    listed: number
    within10: number
    far: { city: string; state: string; pop: number; miles: number; store: string; xy: [number, number] }[]
  }
  nearest: {
    median: number
    within: Record<'1' | '2' | '5' | '10', number>
    over25: number
    bins: Bin[]
    twins: [string, string, number][]
  }
  hours: {
    listed: number
    unlisted: number
    opens: [string, number][]
    closes: [string, number][]
    allCloseAt: string | null
    open8: number
    open9: number
    sameAllWeek: number
    different: { store: string; name: string; state: string; week: [string, string]; sunday: [string, string] }[]
    open8ByZone: Record<string, number>
    weeklyHours: number
    openSpan: { hours: number; first: [string, string]; last: [string, string] }
  }
  elevation: {
    count: number
    median: number
    over5000: number
    under100: number
    under100Share: number
    belowSea: string[]
    highStates: [string, number][]
    bins: Bin[]
  }
  zones: [string, number][]
  arizona: number
  bags: {
    total: number
    current: number
    retired: number
    states: number
    years: [number, number][]
    peak: [number, number]
    noBag: [string, number][]
    noBagStores: number
    storesPerBag: number
    fewest: [string, number, number][]
    most: [string, number, number][]
    oldest: [string, string][]
    newest: [string, string][]
    firstYear: number
    lastYear: number
  }
  interstates: { within3: number; within10: number; farthest: { store: string; miles: number } }
  spread: {
    center: { xy: [number, number]; state: string | null; city: string; cityState: string; miles: number; direction: string }
    northSouth: number
    eastWest: number
    north: string
    south: string
    east: string
    west: string
  }
  /** US Census 2020 tract populations against the stores (scripts/build-atlas-population.mjs). */
  people: {
    total: number
    tracts: number
    within: Record<'5' | '10' | '25' | '50' | '100', number>
    share: Record<'5' | '10' | '25' | '50' | '100', number>
    /** [miles, % of Americans within that distance of a store] */
    curve: [number, number][]
    best: [string, number][]
    worst: [string, number][]
    dc: number
    farPlaces: { name: string; state: string; pop: number; miles: number; store: string; ll: [number, number]; xy: [number, number] | null }[]
  }
  density: {
    nationalPer10k: number
    nationalPerM: number
    byArea: [string, number][]
    byPeople: [string, number][]
    lowestPerM: [string, number][]
    caRank: { area: number; people: number }
    dc: { stores: number; per10k: number; perM: number; landSqMi: number } | null
  }
  nerds: {
    /** [miles, % of stores with a neighbor that close, % at random] */
    g: { curve: [number, number, number][]; widest: [number, number, number]; randomMedian: number; median: number; landSqMi: number }
    mst: {
      totalMiles: number
      longest: [string, string, number][]
      split: [number, number]
      cuts: { cut: number; count: number; singles: number; top: { stores: number; near: string; states: string[] }[] }[]
      curve: [number, number][]
      medianEdge: number
    }
    voronoi: {
      lower48SqMi: number
      median: number
      mean: number
      biggest: { store: string; sqMi: number }
      smallest: { store: string; sqMi: number }
      under10: number
      over10k: number
      top10Share: number
      gini: number
      lorenz: [number, number][]
    }
    lorenz: {
      gini: number
      curve: [number, number][]
      lqTop: [string, number][]
      lqBottom: [string, number][]
      zeroStates: number
      lqDC: number | null
      lowHalf: { people: number; stores: number }
    }
    moran: {
      I: number
      expected: number
      p: number
      perms: number
      units: number
      links: number
      cornerOnly: string[]
      /** [state, z-score of stores per person, neighbors' average z-score] */
      scatter: [string, number, number][]
      noDC: { I: number; p: number }
    }
    spread: {
      standardMiles: number
      insideShare: number
      medianRadius: number
      hullSqMi: number
      hullLandSqMi: number
      lower48SqMi: number
      hullShare: number
      hullLandShare: number
      hullStores: number
      hull: [number, number][]
      center: [number, number]
    }
  }
}

/** Loads atlas-stats.json the first time the numbers or facts need it. */
export const useAtlasStats = () => useJson<AtlasStats>('atlas-stats.json')

/** "09:00" → "9 am", "21:00" → "9 pm", "13:00" → "1 pm". */
export function clock(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number)
  const h12 = h % 12 || 12
  return `${h12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`
}

/** ["A", "B", "C"] → "A, B and C". */
export function andList(items: string[]) {
  // With a serial comma: "Arkansas, Maine, and Vermont".
  if (items.length < 2) return items[0] ?? ''
  if (items.length === 2) return `${items[0]} and ${items[1]}`
  return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`
}
