import { useJson } from '../useJson'
import type { AtlasData, AtlasOverlay, DrawContext } from '../types'

export type Landmark = { bag: string; name: string; where: string; x: number; y: number }

const WHERE: Record<string, string> = { front: 'the front', back: 'the back', side: 'a side', underside: 'the underside' }
export const landmarkCaption = (l: Landmark, d: AtlasData) => `On ${WHERE[l.where] ?? 'the'} of the ${d.byId.get(l.bag)?.name ?? l.bag} bag`

function Draw({ data, scale, zoom, inset, openBag }: DrawContext) {
  const marks = useJson<Landmark[]>('landmarks.json')
  if (!marks) return null
  const k = scale * zoom
  const s = 4.2 / k
  const labels = zoom >= 2 || inset
  return (
    <g>
      {marks.map((l) => {
        const caption = landmarkCaption(l, data)
        return (
          <g
            key={`${l.bag}-${l.name}`}
            role={inset ? undefined : 'link'}
            tabIndex={inset ? -1 : 0}
            aria-hidden={inset ? true : undefined}
            aria-label={inset ? undefined : `${l.name}. ${caption}. Open the bag.`}
            className="group/lm cursor-pointer outline-none"
            onClick={(e) => {
              e.stopPropagation()
              openBag(l.bag)
            }}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' && e.key !== ' ') return
              e.preventDefault()
              openBag(l.bag)
            }}
          >
            <title>{`${l.name}: ${caption.toLowerCase()}`}</title>
            <circle cx={l.x} cy={l.y} r={s * 2} fill="transparent" />
            <path
              d={`M${l.x},${l.y - s}L${l.x + s * 0.75},${l.y}L${l.x},${l.y + s}L${l.x - s * 0.75},${l.y}Z`}
              fill="var(--tj-red)"
              stroke="#fbf5e6"
              strokeWidth={1 / k}
              className="group-hover/lm:fill-[var(--tj-ink)] group-focus-visible/lm:fill-[var(--tj-ink)]"
            />
            <text
              x={l.x + s * 1.3}
              y={l.y}
              dy="0.35em"
              fill="var(--tj-ink)"
              stroke="#fbf5e6"
              strokeWidth={2.4 / k}
              paintOrder="stroke"
              className={`font-[var(--tj-body)] italic ${labels ? '' : 'opacity-0 group-hover/lm:opacity-100 group-focus-visible/lm:opacity-100'}`}
              style={{ fontSize: 10 / k, fontWeight: 600 }}
            >
              {l.name}
            </text>
          </g>
        )
      })}
    </g>
  )
}

/** O4: the real places pictured on the bags, pinned where they are. */
export const landmarksOverlay: AtlasOverlay = {
  id: 'landmarks',
  label: 'Landmarks',
  group: 'Bags',
  z: 48,
  icon: (
    <svg aria-hidden width={10} height={12} viewBox="0 0 10 12" className="block shrink-0">
      <path d="M5 1L9 6L5 11L1 6Z" fill="var(--tj-red)" stroke="var(--tj-ink)" strokeWidth={0.8} />
    </svg>
  ),
  Draw,
  legend: () => <li className="normal-case tracking-normal font-normal italic">Places pictured on the bags. Hover a pin for which bag and panel; click to open the bag.</li>,
}
