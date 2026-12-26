import { bagsView } from './views/bags'
import { storesView } from './views/stores'
import { rarityView } from './views/rarity'
import { storesBagsView } from './views/storesBags'
import { yearsView } from './views/years'
import { colorsView } from './views/colors'
import { plainView } from './views/plain'
import { stickersOverlay } from './overlays/stickers'
import { cityRingsOverlay } from './overlays/cityRings'
import { landmarksOverlay } from './overlays/landmarks'
import { storesOverlay } from './overlays/stores'
import { storeCountsOverlay } from './overlays/storeCounts'
import { nightOverlay } from './overlays/night'
import { territoriesOverlay } from './overlays/territories'
import { contoursOverlay } from './overlays/contours'
import { hexagonsOverlay } from './overlays/hexagons'
import { hotspotsOverlay } from './overlays/hotspots'
import { farthestOverlay } from './overlays/farthest'
import { centerOverlay } from './overlays/center'
import { cityNamesOverlay } from './overlays/cityNames'
import { stateNamesOverlay } from './overlays/stateNames'
import { waterOverlay } from './overlays/water'
import { interstatesOverlay } from './overlays/interstates'
import { allStoresTourOverlay, bagTripOverlay } from './overlays/routes'
import { terrainOverlay } from './overlays/terrain'
import { populationOverlay } from './overlays/population'
import { neighborsOverlay } from './overlays/neighbors'
import { regionsOverlay } from './overlays/regions'
import { timeZonesOverlay } from './overlays/timezones'
import { railroadsOverlay } from './overlays/railroads'
import { dayNightOverlay } from './overlays/daynight'
import type { AtlasOverlay, AtlasView } from './types'

/** Every view, in the order the Map Key lists them. The first is the default. */
export const VIEWS: AtlasView[] = [bagsView, plainView, yearsView, colorsView, storesView, storesBagsView, rarityView]

/** Every overlay, in the order the Map Key lists them (within their group). Drawn in `z` order. */
export const OVERLAYS: AtlasOverlay[] = [
  // Bags
  stickersOverlay,
  cityRingsOverlay,
  landmarksOverlay,
  // Stores
  storesOverlay,
  storeCountsOverlay,
  nightOverlay,
  // Store geography: the stores' own patterns, from each store's patch to where they bunch up to their middle
  territoriesOverlay,
  contoursOverlay,
  farthestOverlay,
  hexagonsOverlay,
  hotspotsOverlay,
  centerOverlay,
  // Fun things: the trips, and the live day and night
  bagTripOverlay,
  allStoresTourOverlay,
  dayNightOverlay,
  // The atlas: the land, then people, then getting around, then time
  terrainOverlay,
  waterOverlay,
  regionsOverlay,
  populationOverlay,
  interstatesOverlay,
  railroadsOverlay,
  timeZonesOverlay,
  // Labels: biggest to smallest
  stateNamesOverlay,
  cityNamesOverlay,
  neighborsOverlay,
]

/** Overlays that are on when the page opens with no link settings. */
export const DEFAULT_OVERLAYS = ['cities', 'states', 'places']
