import type { View } from '../map/geometry'

/** Labels are set a little smaller on a phone-sized map (unitPx = screen px per map unit at zoom 1). */
export const labelScale = (unitPx: number) => Math.min(1, Math.max(0.78, Math.sqrt(unitPx) / 1.05))

/** [x0, y0, x1, y1] in map units. */
export type Box = [number, number, number, number]

/** Rough width of a line of the site's body font, in the units `size` is in. */
export const textWidth = (text: string, size: number, spacing = 0) => text.length * size * (0.6 + spacing)

/**
 * Greedy label collision: boxes go in by priority and a new one is kept only
 * if it misses everything already placed. A coarse grid keeps it quick.
 * Everything is in map units, which stay proportional to screen pixels for
 * one copy of the map, so this is a screen-space check.
 */
export class LabelGrid {
  private cells = new Map<string, Box[]>()
  constructor(private cell: number) {}
  private keys([x0, y0, x1, y1]: Box) {
    const out: string[] = []
    for (let i = Math.floor(x0 / this.cell); i <= Math.floor(x1 / this.cell); i++)
      for (let j = Math.floor(y0 / this.cell); j <= Math.floor(y1 / this.cell); j++) out.push(`${i},${j}`)
    return out
  }
  hits(b: Box) {
    for (const k of this.keys(b))
      for (const o of this.cells.get(k) ?? []) if (b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]) return true
    return false
  }
  add(b: Box) {
    for (const k of this.keys(b)) {
      const list = this.cells.get(k)
      if (list) list.push(b)
      else this.cells.set(k, [b])
    }
  }
  /** Adds the boxes and returns true if none of them hit anything placed. */
  tryAdd(...boxes: Box[]) {
    if (boxes.some((b) => this.hits(b))) return false
    boxes.forEach((b) => this.add(b))
    return true
  }
}

/** Is a point inside a view, with a margin (map units)? */
export const inView = (v: View, x: number, y: number, m = 0) => x >= v.x - m && x <= v.x + v.w + m && y >= v.y - m && y <= v.y + v.h + m

/** Where a label sits beside its point, in the order tried. */
export type Side = 'right' | 'left' | 'above' | 'below'
export const SIDES: Side[] = ['right', 'left', 'above', 'below']

/** The box of a label of width w and height h placed on a side of (x, y), `gap` away. */
export function sideBox(side: Side, x: number, y: number, w: number, h: number, gap: number): Box {
  switch (side) {
    case 'right':
      return [x + gap, y - h / 2, x + gap + w, y + h / 2]
    case 'left':
      return [x - gap - w, y - h / 2, x - gap, y + h / 2]
    case 'above':
      return [x - w / 2, y - gap - h, x + w / 2, y - gap]
    case 'below':
      return [x - w / 2, y + gap, x + w / 2, y + gap + h]
  }
}

/** SVG text attributes that put a label in the box `sideBox` gave for that side. */
export function sideText(side: Side, box: Box) {
  const cy = (box[1] + box[3]) / 2
  if (side === 'right') return { x: box[0], y: cy, textAnchor: 'start' as const }
  if (side === 'left') return { x: box[2], y: cy, textAnchor: 'end' as const }
  return { x: (box[0] + box[2]) / 2, y: cy, textAnchor: 'middle' as const }
}
