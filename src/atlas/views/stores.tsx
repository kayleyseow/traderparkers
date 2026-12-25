import { Box, LegendRow } from '../legend'
import { binOf, listNames, plural, regionName, storeCount, waitingStates } from '../stats'
import type { AtlasView } from '../types'

// Pale gold to deep brown, like aged ink on the paper.
export const STORE_RAMP = ['#f1dca2', '#ddb36c', '#c4864a', '#9c5a32', '#6d3620', '#3e1c12']
const UPPERS = [2, 5, 10, 25, 50]
const LABELS = ['1–2', '3–5', '6–10', '11–25', '26–50', '51+']
export const NO_STORES = '#cfc7b4'

/** V2: states shaded by how many Trader Joe's stores they have. */
export const storesView: AtlasView = {
  id: 'stores',
  label: 'Store density',
  fill: (r, d) => {
    const n = storeCount(r.id, d)
    return n === 0 ? NO_STORES : STORE_RAMP[binOf(n, UPPERS)]
  },
  interactive: () => true,
  describe: (r, d) => {
    const n = storeCount(r.id, d)
    return n === 0 ? 'no Trader Joe’s stores' : plural(n, 'store')
  },
  legend: () => (
    <>
      {LABELS.map((l, i) => (
        <LegendRow key={l} color={STORE_RAMP[i]} label={`${l} stores`} />
      ))}
      <LegendRow swatch={<Box style={{ background: NO_STORES }} />} label="No stores" />
    </>
  ),
  finding: (d) => {
    const waiting = waitingStates(d).map((r) => r.name)
    const noStores = d.map.regions.filter((r) => storeCount(r.id, d) === 0).length
    const top = [...d.storesByRegion.entries()].sort((a, b) => b[1].length - a[1].length)[0]
    return `Every bag state has a store. ${listNames(waiting)} have stores but no bag yet; ${noStores} have no store at all. ${regionName(top[0], d)} leads with ${top[1].length}.`
  },
}
