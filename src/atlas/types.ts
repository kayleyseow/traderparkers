import type { ReactNode } from 'react'
import type { EncyclopediaBag, Store } from '../types'
import type { MapData, MapRegion, View } from '../map/geometry'

/** Everything the atlas layers draw from, loaded once for the page. */
export type AtlasData = {
  map: MapData
  /** Every encyclopedia bag, by id. */
  byId: Map<string, EncyclopediaBag>
  /** State and city bags, by the state (region id) they belong to. */
  bagsByRegion: Map<string, EncyclopediaBag[]>
  /** Trader Joe's stores, by store number. */
  stores: Map<string, Store>
  /** Each store's position on the map canvas, by store number. */
  storePoints: Record<string, [number, number]>
  /** Store numbers in each state (region id). */
  storesByRegion: Map<string, string[]>
  /** Each bag's main color, picked from its photo (scripts/build-bag-colors.mjs). */
  bagColors: Record<string, string>
}

/** What a layer gets when it draws one copy of the map (main, or the Northeast inset). */
export type DrawContext = {
  data: AtlasData
  /** 1 on the main map; LENS_SCALE in the Northeast close-up, whose units are magnified. */
  scale: number
  inset: boolean
  /** How far the main map is zoomed in (1 = whole map). Divide sizes by scale * zoom to keep them constant on screen. */
  zoom: number
  /** Open a bag's encyclopedia page. */
  openBag: (entryId: string) => void
  /** Open a store's card at the click (store number). */
  openStore: (storeNumber: string, e: { clientX: number; clientY: number }) => void
  /** The store whose card is open, if any (store number). */
  activeStore?: string
  /** Center the main map on a point (map units) at a zoom level. */
  flyTo: (x: number, y: number, zoom: number) => void
  /** The part of the map this copy shows, in main-map units (the close-up's crop in the inset). */
  view: View
  /** Screen pixels per map unit at zoom 1 on the main map. Multiply by scale * zoom for this copy. */
  unitPx: number
  /** Ids of the overlays that are on, so labels can make room for each other. */
  layers: Set<string>
  /** The id of the view shading the states (e.g. 'plain', 'bags'). */
  viewId: string
}

/** A view decides how every state is shaded. Exactly one is on at a time. */
export type AtlasView = {
  id: string
  label: string
  /** Fill color for a state. */
  fill: (region: MapRegion, data: AtlasData) => string
  /** Short status read out for a state, e.g. "2 bags". */
  describe: (region: MapRegion, data: AtlasData) => string
  /** Legend entries for the Map Key. */
  legend: (data: AtlasData) => ReactNode
  /** One-line finding shown under the legend. */
  finding?: (data: AtlasData) => string
}

/** An overlay draws on top of the states. Any number can be on. */
/**
 * The Map Key's layer groups, in order: the bags and stores, then the patterns
 * the stores make, then the moving and playful layers, then the reference map
 * behind it all, and labels last, as they're more settings than layers.
 */
export const OVERLAY_GROUPS = ['Bags', 'Stores', 'Store geography', 'Fun things', 'The atlas', 'Labels'] as const

export type AtlasOverlay = {
  id: string
  label: string
  /** Heading the Map Key lists it under. */
  group: (typeof OVERLAY_GROUPS)[number]
  /** Draw order: lower draws first (underneath). Areas ~10, lines ~20, marks ~30, labels ~40. */
  z: number
  /** Small swatch or icon beside the overlay's switch in the Map Key. */
  icon?: ReactNode
  /** Draws one copy of the overlay; called for the main map and again for the inset. */
  Draw: (props: DrawContext) => ReactNode
  /** Extra legend entries shown while the overlay is on. */
  legend?: (data: AtlasData) => ReactNode
}

export type Region = MapRegion

/** A tool that takes over clicks on the map (e.g. the ruler). */
export type AtlasTool = {
  id: string
  /** Called with the clicked spot in main-map units (a click in the close-up is converted), instead of opening a state's card. */
  onClick: (x: number, y: number) => void
  /** Drawn on top of everything, on the main map only. */
  Draw?: (props: DrawContext) => ReactNode
}

/** What the page can ask of the map. */
export type AtlasApi = {
  /** Fly (smoothly, unless reduced motion) to a map point at a zoom level. */
  flyTo: (x: number, y: number, zoom: number, ms?: number) => void
  /** Fly to fit a box (map units: x0, y0, x1, y1). */
  flyToBox: (box: [number, number, number, number], ms?: number) => void
  /** Briefly ring a spot (map units) on the main map, e.g. a place just searched for. */
  mark: (x: number, y: number) => void
  /** Open a store's card at its spot after `delayMs` (default 1000, time for a flight there to land). */
  openStore: (storeNumber: string, delayMs?: number) => void
  /** Fly back out to the whole map. */
  flyHome: (ms?: number) => void
  /** Stop a flight in progress, leaving the map where it is. */
  halt: () => void
  /** The part of the map in view right now (map units). */
  getView: () => View
  reset: () => void
}
