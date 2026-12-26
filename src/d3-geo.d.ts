// Minimal types for the parts of d3-geo the atlas uses (no @types package installed).
declare module 'd3-geo' {
  type LngLat = [number, number]
  interface Projection {
    (point: LngLat): [number, number] | null
    invert?: (point: [number, number]) => LngLat | null
    scale(s: number): Projection
    translate(t: [number, number]): Projection
  }
  /** A single conic projection (not the composite Albers USA), with its setup methods. */
  interface ConicProjection extends Projection {
    scale(s: number): ConicProjection
    translate(t: [number, number]): ConicProjection
    rotate(r: [number, number] | [number, number, number]): ConicProjection
    center(c: LngLat): ConicProjection
    parallels(p: [number, number]): ConicProjection
    clipExtent(e: [[number, number], [number, number]]): ConicProjection
  }
  type Polygon = { type: 'Polygon'; coordinates: LngLat[][] }
  interface CircleGenerator {
    (): Polygon
    center(c: LngLat): CircleGenerator
    radius(r: number): CircleGenerator
    precision(p: number): CircleGenerator
  }
  interface GeoPath {
    (object: Polygon): string | null
    digits(d: number): GeoPath
  }
  export function geoAlbersUsa(): Projection
  export function geoAlbers(): ConicProjection
  export function geoConicEqualArea(): ConicProjection
  export function geoCircle(): CircleGenerator
  export function geoPath(projection?: Projection): GeoPath
  export function geoDistance(a: LngLat, b: LngLat): number
  export function geoInterpolate(a: LngLat, b: LngLat): (t: number) => LngLat
}
