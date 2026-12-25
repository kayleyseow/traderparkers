import { bagsView } from './views/bags'
import { storesView } from './views/stores'
import { rarityView } from './views/rarity'
import { storesBagsView } from './views/storesBags'
import { stickersOverlay } from './overlays/stickers'
import { cityRingsOverlay } from './overlays/cityRings'
import { storesOverlay } from './overlays/stores'
import { storeCountsOverlay } from './overlays/storeCounts'
import { territoriesOverlay } from './overlays/territories'
import { contoursOverlay } from './overlays/contours'
import { hexagonsOverlay } from './overlays/hexagons'
import { hotspotsOverlay } from './overlays/hotspots'
import { farthestOverlay } from './overlays/farthest'
import type { AtlasOverlay, AtlasView } from './types'

/** Every view, in the order the Map Key lists them. The first is the default. */
export const VIEWS: AtlasView[] = [bagsView, storesView, storesBagsView, rarityView]

/** Every overlay, in the order the Map Key lists them (within their group). Drawn in `z` order. */
export const OVERLAYS: AtlasOverlay[] = [
  stickersOverlay,
  cityRingsOverlay,
  storesOverlay,
  storeCountsOverlay,
  hexagonsOverlay,
  hotspotsOverlay,
  territoriesOverlay,
  contoursOverlay,
  farthestOverlay,
]

/** Overlays that are on when the page opens with no link settings. */
export const DEFAULT_OVERLAYS = ['cities']
