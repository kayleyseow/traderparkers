import { useGeo } from '../useGeo'
import type { AtlasOverlay, DrawContext } from '../types'

function Draw({ data, scale, zoom, inset }: DrawContext) {
  const geo = useGeo()
  if (!geo || inset) return null
  const f = geo.farthest
  const k = scale * zoom
  const st = data.stores.get(f.store)
  const s = 5 / k
  return (
    <g>
      <path d={f.circle} fill="rgba(251,245,230,0.25)" stroke="var(--tj-red)" strokeWidth={1.4 / k} strokeDasharray={`${5 / k} ${3 / k}`} className="pointer-events-none" />
      {st && data.storePoints[f.store] && (
        <line
          x1={f.x}
          y1={f.y}
          x2={data.storePoints[f.store][0]}
          y2={data.storePoints[f.store][1]}
          stroke="var(--tj-red)"
          strokeWidth={0.9 / k}
          strokeDasharray={`${2 / k} ${2 / k}`}
          className="pointer-events-none"
        />
      )}
      <g>
        <title>{`Farthest from any Trader Joe's in the lower 48: ${f.lat.toFixed(2)}° N, ${Math.abs(f.lng).toFixed(2)}° W, ${f.miles} miles from ${st ? `${st.name}, ${st.state}` : 'the nearest store'}`}</title>
        <path d={`M${f.x - s},${f.y - s}L${f.x + s},${f.y + s}M${f.x + s},${f.y - s}L${f.x - s},${f.y + s}`} stroke="var(--tj-red)" strokeWidth={2.4 / k} strokeLinecap="round" />
        <text
          x={f.x}
          y={f.y + 14 / k}
          textAnchor="middle"
          fill="var(--tj-red)"
          stroke="#fbf5e6"
          strokeWidth={2.6 / k}
          paintOrder="stroke"
          style={{ fontFamily: 'var(--tj-script)', fontSize: 13 / k }}
        >
          {f.miles} miles to a Trader Joe’s
        </text>
      </g>
    </g>
  )
}

/** O14: the spot in the lower 48 farthest from any store, and the empty circle around it. */
export const farthestOverlay: AtlasOverlay = {
  id: 'farthest',
  label: 'Farthest point',
  group: 'Store geography',
  z: 50,
  icon: (
    <svg aria-hidden width={12} height={12} viewBox="0 0 12 12" className="block shrink-0">
      <path d="M2 2L10 10M10 2L2 10" stroke="var(--tj-red)" strokeWidth={2} strokeLinecap="round" />
    </svg>
  ),
  Draw,
  legend: () => <FarthestLegend />,
}

function FarthestLegend() {
  const geo = useGeo()
  if (!geo) return null
  const f = geo.farthest
  return (
    <li className="normal-case tracking-normal font-normal italic">
      {f.lat.toFixed(2)}° N, {Math.abs(f.lng).toFixed(2)}° W{f.state ? ` (${f.state})` : ''}: {f.miles} miles from the nearest store. The dashed circle is the biggest one in the lower 48 with no store inside.
    </li>
  )
}
