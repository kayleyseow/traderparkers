import type { AtlasOverlay } from '../types'

/** Every Trader Joe's store as a small dot; hover one for its name. */
export const storesOverlay: AtlasOverlay = {
  id: 'stores',
  label: 'Stores',
  icon: (
    <svg aria-hidden width={8} height={8} viewBox="0 0 8 8" className="block shrink-0">
      <circle cx={4} cy={4} r={3} fill="#fbf5e6" stroke="var(--tj-ink)" strokeWidth={1} />
    </svg>
  ),
  Draw: ({ data, scale, zoom }) => {
    const k = scale * Math.sqrt(zoom)
    return (
      <g aria-hidden className="us-map-stores-in">
        {Object.entries(data.storePoints).map(([n, [x, y]]) => {
          const st = data.stores.get(n)
          return (
            <circle key={n} cx={x} cy={y} r={1.7 / k} fill="#fbf5e6" stroke="var(--tj-ink)" strokeWidth={0.45 / k}>
              {st && <title>{`${st.name} #${n} · ${st.city}, ${st.state}`}</title>}
            </circle>
          )
        })}
      </g>
    )
  },
}
