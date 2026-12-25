import { heatFill } from '../../map/geometry'
import { LegendRow } from '../legend'
import type { AtlasView } from '../types'

const count = (id: string, bags: Map<string, unknown[]>) => bags.get(id)?.length ?? 0

/** V1: the Encyclopedia heat map. More bag designs, deeper red; no bag yet, ink. */
export const bagsView: AtlasView = {
  id: 'bags',
  label: 'Bags',
  fill: (r, d) => heatFill(count(r.id, d.bagsByRegion)),
  interactive: (r, d) => count(r.id, d.bagsByRegion) > 0,
  describe: (r, d) => {
    const n = count(r.id, d.bagsByRegion)
    return n === 0 ? 'no bag yet' : `${n} bag${n === 1 ? '' : 's'}`
  },
  legend: (d) => {
    const max = Math.max(0, ...[...d.bagsByRegion.values()].map((l) => l.length))
    return (
      <>
        <LegendRow color={heatFill(1)} label="1 bag" />
        <LegendRow color={heatFill(2)} label="2 bags" />
        {max > 2 && <LegendRow color={heatFill(3)} label="3+ bags" />}
        <LegendRow color={heatFill(0)} label="No bag yet" />
      </>
    )
  },
  finding: (d) => {
    const withBags = d.map.regions.filter((r) => count(r.id, d.bagsByRegion) > 0)
    const states = withBags.filter((r) => r.id !== 'DC').length
    const dc = withBags.some((r) => r.id === 'DC')
    const bags = [...d.bagsByRegion.values()].reduce((n, l) => n + l.length, 0)
    return `${bags} state and city bags across ${states} states${dc ? ' and DC' : ''}.`
  },
}
