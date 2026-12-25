import { bagsView } from './views/bags'
import { storesView } from './views/stores'
import { rarityView } from './views/rarity'
import { storesBagsView } from './views/storesBags'
import { storeCountsOverlay } from './overlays/storeCounts'
import { cityRingsOverlay } from './overlays/cityRings'
import { storesOverlay } from './overlays/stores'
import { stickersOverlay } from './overlays/stickers'
import type { AtlasOverlay, AtlasView } from './types'

/** Every view, in the order the Map Key lists them. The first is the default. */
export const VIEWS: AtlasView[] = [bagsView, storesView, storesBagsView, rarityView]

/** Every overlay, in the order the Map Key lists them (and draws them, bottom to top). */
export const OVERLAYS: AtlasOverlay[] = [stickersOverlay, storesOverlay, cityRingsOverlay, storeCountsOverlay]

/** Overlays that are on when the page opens with no link settings. */
export const DEFAULT_OVERLAYS = ['cities']
