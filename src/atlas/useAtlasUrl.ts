import { useMemo } from 'react'
import { useSearchParams } from 'react-router'
import type { View } from '../map/geometry'
import { ATLAS_FULL as FULL_VIEW, ATLAS_H as VIEW_H, ATLAS_W as VIEW_W, clampAtlas as clampView } from './canvas'
import { ATLAS_MAX_ZOOM } from './useZoom'

/**
 * The atlas's state lives in its link, so any map can be shared:
 *   /map?view=rarity&layers=stores,contours&at=612,240,3
 * `view` and `layers` are left out when they're the defaults; `at` is the
 * map-unit center and zoom, left out at full size. Switching views or layers
 * adds a history step (Back undoes it); zooming and panning only update the
 * current one.
 */
export function useAtlasUrl(viewIds: string[], overlayIds: string[], defaultOverlays: string[]) {
  const [params, setParams] = useSearchParams()

  const viewId = viewIds.includes(params.get('view') ?? '') ? params.get('view')! : viewIds[0]
  const layersParam = params.get('layers')
  const layers = useMemo(
    () => new Set(layersParam === null ? defaultOverlays : layersParam.split(',').filter((id) => overlayIds.includes(id))),
    [layersParam],
  )
  const initialView = useMemo(() => parseAt(params.get('at')), [])
  const lens = params.get('lens') === '1'

  const update = (patch: Record<string, string | null>, replace: boolean) =>
    setParams(
      () => {
        // Start from the address as it is right now, not the copy from the last
        // render: a zoom update landing a moment after a layer switch would
        // otherwise write the old layers back.
        const next = new URLSearchParams(window.location.search)
        for (const [k, v] of Object.entries(patch)) {
          if (v === null) next.delete(k)
          else next.set(k, v)
        }
        return next
      },
      { replace, preventScrollReset: true },
    )

  const setView = (id: string) => update({ view: id === viewIds[0] ? null : id }, false)
  const setLayer = (id: string, on: boolean) => setLayers({ [id]: on })
  /** Switches several layers at once, in one history step. */
  const setLayers = (patch: Record<string, boolean>) => {
    const next = new Set(layers)
    for (const [id, on] of Object.entries(patch)) {
      if (on) next.add(id)
      else next.delete(id)
    }
    const ordered = overlayIds.filter((o) => next.has(o))
    const isDefault = ordered.length === defaultOverlays.length && defaultOverlays.every((o) => next.has(o))
    update({ layers: isDefault ? null : ordered.join(',') }, false)
  }
  const setAt = (v: View) => {
    const zoom = VIEW_W / v.w
    // Whole map units are fine for the center until the view is only a few dozen across.
    const r = (n: number) => (zoom >= 16 ? +n.toFixed(1) : Math.round(n))
    update({ at: zoom <= 1.01 ? null : `${r(v.x + v.w / 2)},${r(v.y + v.h / 2)},${+zoom.toFixed(2)}` }, true)
  }

  const setLens = (open: boolean) => update({ lens: open ? '1' : null }, false)

  return { viewId, layers, initialView, setView, setLayer, setLayers, setAt, lens, setLens }
}

function parseAt(at: string | null): View | undefined {
  if (!at) return undefined
  const [x, y, z] = at.split(',').map(Number)
  if (![x, y, z].every(Number.isFinite) || z <= 1) return undefined
  const zoom = Math.min(ATLAS_MAX_ZOOM, z)
  const w = VIEW_W / zoom
  const h = (w * VIEW_H) / VIEW_W
  return clampView({ x: x - w / 2, y: y - h / 2, w, h }, ATLAS_MAX_ZOOM) ?? FULL_VIEW
}
