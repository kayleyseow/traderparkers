import { bagCount, plural, storeCount } from '../stats'
import { LegendRow } from '../legend'
import type { AtlasView } from '../types'

// A pale kraft paper, just darker than the page, so land still reads against the sea.
export const PLAIN_FILL = '#ece0c2'

/** A neutral map: every state the same plain paper, so the layers on top stand out. */
export const plainView: AtlasView = {
  id: 'plain',
  label: 'Plain',
  fill: () => PLAIN_FILL,
  describe: (r, d) => `${plural(bagCount(r.id, d), 'bag')}, ${plural(storeCount(r.id, d), 'store')}`,
  legend: () => (
    <>
      <LegendRow color={PLAIN_FILL} label="Every state" />
      <li className="normal-case tracking-normal font-normal italic">No shading, so the layers on top are easy to read.</li>
    </>
  ),
}
