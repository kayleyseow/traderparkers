import { fromInset } from '../../map/geometry'
import { greatCirclePath, milesBetween, toLngLat } from '../../map/projection'
import type { AtlasTool, DrawContext } from '../types'

export type RulerPoints = [number, number][]

const fmtMi = (mi: number) => (mi < 10 ? mi.toFixed(1) : Math.round(mi).toLocaleString('en-US'))

/** Miles of each leg between consecutive ruler points, along the great circle. */
export function legs(points: RulerPoints) {
  const ll = points.map(([x, y]) => toLngLat(x, y))
  return points.slice(1).map((_, i) => {
    const a = ll[i]
    const b = ll[i + 1]
    return a && b ? milesBetween(a, b) : 0
  })
}

/**
 * T5: click points on the map to measure true (great-circle) distance, like a
 * cartographer's dividers. Each leg is labeled; the last point shows the total.
 */
export function rulerTool(points: RulerPoints, setPoints: (p: RulerPoints) => void): AtlasTool {
  return {
    id: 'ruler',
    onClick: (x, y) => setPoints([...points, fromInset(x, y)]),
    Draw: ({ scale, zoom }: DrawContext) => {
      const k = scale * zoom
      const ll = points.map(([x, y]) => toLngLat(x, y))
      const miles = legs(points)
      const total = miles.reduce((a, b) => a + b, 0)
      return (
        <g className="pointer-events-none">
          {points.slice(1).map((p, i) => {
            const a = ll[i]
            const b = ll[i + 1]
            const path = a && b ? greatCirclePath(a, b) : [points[i], p]
            const mid = path[Math.floor(path.length / 2)] ?? p
            return (
              <g key={i}>
                <path
                  d={'M' + path.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L')}
                  fill="none"
                  stroke="var(--tj-ink)"
                  strokeWidth={1.6 / k}
                  strokeDasharray={`${5 / k} ${3 / k}`}
                />
                <text
                  x={mid[0]}
                  y={mid[1] - 5 / k}
                  textAnchor="middle"
                  fill="var(--tj-ink)"
                  stroke="#fbf5e6"
                  strokeWidth={2.6 / k}
                  paintOrder="stroke"
                  className="font-[var(--tj-body)]"
                  style={{ fontSize: 9 / k, fontWeight: 700 }}
                >
                  {fmtMi(miles[i])} mi
                </text>
              </g>
            )
          })}
          {points.map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={3 / k} fill={i === points.length - 1 ? 'var(--tj-red)' : 'var(--tj-ink)'} stroke="#fbf5e6" strokeWidth={1 / k} />
          ))}
          {points.length > 2 && (
            <text
              x={points[points.length - 1][0] + 6 / k}
              y={points[points.length - 1][1] + 12 / k}
              fill="var(--tj-red)"
              stroke="#fbf5e6"
              strokeWidth={2.8 / k}
              paintOrder="stroke"
              style={{ fontFamily: 'var(--tj-script)', fontSize: 13 / k }}
            >
              {fmtMi(total)} mi total
            </text>
          )}
        </g>
      )
    },
  }
}

export { fmtMi }
