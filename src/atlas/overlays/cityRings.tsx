import { CityRings } from '../../map/CityRings'
import type { AtlasOverlay } from '../types'

const ringIcon = (dashed: boolean) => (
  <svg aria-hidden width={14} height={14} viewBox="0 0 14 14" className="block shrink-0">
    <circle cx={7} cy={7} r={5} fill="none" stroke="var(--tj-ink)" strokeWidth={dashed ? 2.2 : 2.6} strokeDasharray={dashed ? '2.4 1.8' : undefined} />
    {!dashed && <circle cx={7} cy={7} r={5} fill="none" stroke="#fbf5e6" strokeWidth={1.1} />}
  </svg>
)

/** Rings on the cities that have their own bag; dashed when retired. */
export const cityRingsOverlay: AtlasOverlay = {
  id: 'cities',
  label: 'City bags',
  group: 'Bags',
  z: 40,
  icon: ringIcon(false),
  Draw: ({ scale, zoom, data, openBag }) => <CityRings scale={scale} zoom={zoom} encyclopediaById={data.byId} onOpen={openBag} />,
  legend: () => (
    <li className="flex items-center gap-2">
      {ringIcon(true)}
      <span>Retired city bag</span>
    </li>
  ),
}
