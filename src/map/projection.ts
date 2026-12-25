import { geoAlbersUsa, geoDistance, geoInterpolate } from 'd3-geo'

// The projection the state shapes and store points were made with
// (scripts/build-us-map.mjs, scripts/build-store-points.mjs).
export const projection = geoAlbersUsa().scale(1300).translate([487.5, 305])

const EARTH_MI = 3958.8

/** [lng, lat] for a map-unit point, or null off the map. */
export const toLngLat = (x: number, y: number) => projection.invert?.([x, y]) ?? null
/** Map-unit point for [lng, lat], or null outside the lower 48, Alaska and Hawaii. */
export const toMap = (lngLat: [number, number]) => projection(lngLat)
/** Great-circle miles between two [lng, lat] points. */
export const milesBetween = (a: [number, number], b: [number, number]) => geoDistance(a, b) * EARTH_MI

/** Points along the great circle from a to b, projected, for drawing a true-distance line. */
export function greatCirclePath(a: [number, number], b: [number, number], steps = 24) {
  const f = geoInterpolate(a, b)
  const pts: [number, number][] = []
  for (let i = 0; i <= steps; i++) {
    const p = toMap(f(i / steps) as [number, number])
    if (p) pts.push(p as [number, number])
  }
  return pts
}

export function formatLngLat([lng, lat]: [number, number]) {
  return `${Math.abs(lat).toFixed(2)}° ${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lng).toFixed(2)}° ${lng >= 0 ? 'E' : 'W'}`
}
