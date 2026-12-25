import { NOBAG } from '../../map/geometry'
import { LegendRow } from '../legend'
import { bagCount, binOf, storeCount } from '../stats'
import type { AtlasData, AtlasView } from '../types'
import type { MapRegion } from '../../map/geometry'

// Rarest bags deepest red, most common palest.
const RAMP = ['#6b0c10', '#9a151b', '#c2473f', '#d9837a', '#ebbcb3']
const UPPERS = [2, 4, 8, 20]
const LABELS = ['1–2 · rarest', '3–4', '5–8', '9–20', '21+ · easiest']

/** Stores selling each of a state's bags, on average: its stores split across its designs. */
export const storesPerBag = (id: string, d: AtlasData) => {
  const bags = bagCount(id, d)
  return bags ? storeCount(id, d) / bags : 0
}

const ranked = (d: AtlasData) =>
  d.map.regions.filter((r) => bagCount(r.id, d) > 0).sort((a, b) => storesPerBag(a.id, d) - storesPerBag(b.id, d))

const fmt = (n: number) => (Number.isInteger(n) || n >= 10 ? String(Math.round(n)) : n.toFixed(1))

/** V4: how many stores you could find each state's bag in. Fewer stores, rarer bag. */
export const rarityView: AtlasView = {
  id: 'rarity',
  label: 'Rarity',
  fill: (r, d) => (bagCount(r.id, d) ? RAMP[binOf(storesPerBag(r.id, d), UPPERS)] : NOBAG.fill),
  interactive: (r, d) => bagCount(r.id, d) > 0,
  describe: (r, d) => {
    const bags = bagCount(r.id, d)
    if (!bags) return 'no bag yet'
    const stores = storeCount(r.id, d)
    return bags === 1
      ? `rarity: ${stores} store${stores === 1 ? '' : 's'} sell this bag`
      : `rarity: about ${fmt(stores / bags)} stores per bag (${stores} stores, ${bags} bags)`
  },
  legend: () => (
    <>
      <li className="opacity-60">Stores selling each bag</li>
      {LABELS.map((l, i) => (
        <LegendRow key={l} color={RAMP[i]} label={l} />
      ))}
      <LegendRow color={NOBAG.fill} label="No bag yet" />
    </>
  ),
  finding: (d) => {
    const list = ranked(d)
    const low = storesPerBag(list[0].id, d)
    const rarest = list.filter((r) => storesPerBag(r.id, d) === low)
    const common = list[list.length - 1]
    const names = (rs: MapRegion[]) => rs.map((r) => r.name).join(' and ')
    return `Rarest: ${names(rarest)}, with ${fmt(low)} store${low === 1 ? '' : 's'} per bag. Easiest: ${common.name}, with about ${fmt(storesPerBag(common.id, d))}.`
  },
}
