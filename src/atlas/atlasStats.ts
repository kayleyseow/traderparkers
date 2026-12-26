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
  return items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}
