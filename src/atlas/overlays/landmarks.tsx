import { LabelGrid, SIDES, inView, labelScale, sideBox, sideText, textWidth, type Box } from '../labels'
import { useJson } from '../useJson'
import { placeStateNames } from './stateNames'
import type { AtlasData, AtlasOverlay, DrawContext } from '../types'
import { Cite } from '../sources'

export type Landmark = { bag: string; name: string; where: string; x: number; y: number }

const WHERE: Record<string, string> = { front: 'the front', back: 'the back', side: 'a side', underside: 'the underside' }
export const landmarkCaption = (l: Landmark, d: AtlasData) => `On ${WHERE[l.where] ?? 'the'} of the ${d.byId.get(l.bag)?.name ?? l.bag} bag`

// Names show once zoomed in this far (always in the close-up).
const LABEL_ZOOM = 2

/**
 * Where each landmark's name goes: the first side of its pin (right, left,
 * above, below) that misses the other pins and names, and the state names
 * when those are on. Landmarks go in before city names, which then work
 * around them. A name that fits nowhere still shows on hover.
 */
export function placeLandmarks(marks: Landmark[], ctx: DrawContext) {
  const { scale, zoom, inset, view, unitPx, layers } = ctx
  const eff = scale * zoom
  const u = 1 / (unitPx * eff)
  const size = 10 * labelScale(unitPx) * u
  const pinR = 4.6 * u
  const grid = new LabelGrid(40 * u)
  if (layers.has('states')) for (const s of placeStateNames(ctx)) grid.add(s.box)
  const pins: Box[] = marks.map((l) => [l.x - pinR, l.y - pinR, l.x + pinR, l.y + pinR])
  pins.forEach((b) => grid.add(b))
  const labels = new Map<string, { box: Box; tx: ReturnType<typeof sideText> }>()
  if (eff >= LABEL_ZOOM || inset) {
    for (const l of marks) {
      if (!inView(view, l.x, l.y, 40 * u)) continue
      const w = textWidth(l.name, size)
      const h = size * 1.1
      for (const side of SIDES) {
        const box = sideBox(side, l.x, l.y, w, h, pinR + 1.5 * u)
        if (grid.tryAdd(box)) {
          labels.set(`${l.bag}-${l.name}`, { box, tx: sideText(side, box) })
          break
        }
      }
    }
  }
  return { pins, labels, size }
}

function Draw(ctx: DrawContext) {
  const { data, scale, zoom, inset, openBag } = ctx
  const marks = useJson<Landmark[]>('landmarks.json')
  if (!marks) return null
  const k = scale * zoom
  const s = 4.2 / k
  const { labels: placedLabels, size } = placeLandmarks(marks, ctx)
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
            {(() => {
              // A placed name sits where it fits; one that fit nowhere shows on hover, to the right.
              const at = placedLabels.get(`${l.bag}-${l.name}`)
              const tx = at?.tx ?? { x: l.x + s * 1.3, y: l.y, textAnchor: 'start' as const }
              return (
                <text
                  {...tx}
                  dy="0.35em"
                  fill="var(--tj-ink)"
                  stroke="#fbf5e6"
                  strokeWidth={2.4 / k}
                  paintOrder="stroke"
                  className={`font-[var(--tj-body)] italic ${at ? '' : 'opacity-0 group-hover/lm:opacity-100 group-focus-visible/lm:opacity-100'}`}
                  style={{ fontSize: size, fontWeight: 600 }}
                >
                  {l.name}
                </text>
              )
            })()}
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
  // Above the city and state names, so a name's paper outline covers what it touches.
  z: 47,
  icon: (
    <svg aria-hidden width={10} height={12} viewBox="0 0 10 12" className="block shrink-0">
      <path d="M5 1L9 6L5 11L1 6Z" fill="var(--tj-red)" stroke="var(--tj-ink)" strokeWidth={0.8} />
    </svg>
  ),
  Draw,
  legend: () => <li className="normal-case tracking-normal font-normal italic">Places pictured on the bags. Hover a pin for which bag and panel; click to open the bag.<Cite to={['landmarks', 'encyclopedia']} /></li>,
}
