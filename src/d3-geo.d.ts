// Minimal types for the parts of d3-geo the atlas uses (no @types package installed).
declare module 'd3-geo' {
  type LngLat = [number, number]
  interface Projection {
    (point: LngLat): [number, number] | null
    invert?: (point: [number, number]) => LngLat | null
    scale(s: number): Projection
    translate(t: [number, number]): Projection
  }
  export function geoAlbersUsa(): Projection
  export function geoDistance(a: LngLat, b: LngLat): number
  export function geoInterpolate(a: LngLat, b: LngLat): (t: number) => LngLat
}
