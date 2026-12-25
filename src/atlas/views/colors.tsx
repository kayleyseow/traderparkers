import { NOBAG } from '../../map/geometry'
import { LegendRow } from '../legend'
import type { AtlasData, AtlasView } from '../types'
import type { MapRegion } from '../../map/geometry'

/** The state's current bag (a retired design only if nothing newer). */
const currentBag = (r: MapRegion, d: AtlasData) => {
  const list = d.bagsByRegion.get(r.id)
  return list?.find((b) => !b.retired) ?? list?.[0]
}

/** V6: every state wears its bag's main color, a quilt of the actual bags. */
export const colorsView: AtlasView = {
  id: 'colors',
  label: 'Bag colors',
  fill: (r, d) => {
    const bag = currentBag(r, d)
    return (bag && d.bagColors[bag.id]) || NOBAG.fill
  },
  interactive: (r, d) => Boolean(currentBag(r, d)),
  describe: (r, d) => {
    const bag = currentBag(r, d)
    return bag ? `the main color of the ${bag.name} bag` : 'no bag yet'
  },
  legend: () => (
    <>
      <li className="normal-case tracking-normal font-normal italic">Each state wears the main color of its current bag, picked automatically from the bag’s photo.</li>
      <LegendRow color={NOBAG.fill} label="No bag yet" />
    </>
  ),
}
