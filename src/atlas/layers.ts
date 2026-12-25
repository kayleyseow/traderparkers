import { bagsView } from './views/bags'
import { cityRingsOverlay } from './overlays/cityRings'
import { storesOverlay } from './overlays/stores'
import { stickersOverlay } from './overlays/stickers'
import type { AtlasOverlay, AtlasView } from './types'

/** Every view, in the order the Map Key lists them. The first is the default. */
export const VIEWS: AtlasView[] = [bagsView]

/** Every overlay, in the order the Map Key lists them (and draws them, bottom to top). */
export const OVERLAYS: AtlasOverlay[] = [stickersOverlay, storesOverlay, cityRingsOverlay]

/** Overlays that are on when the page opens with no link settings. */
export const DEFAULT_OVERLAYS = ['cities']
