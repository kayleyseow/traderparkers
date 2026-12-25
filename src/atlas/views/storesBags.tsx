import { bagCount, plural, storeCount } from '../stats'
import type { AtlasData, AtlasView } from '../types'

// Rows: bags (none, 1, 2+). Columns: stores (none, 1–9, 10+).
// Ink-brown deepens with stores; red deepens with bags.
const GRID = [
  ['#e9e1cd', '#bcae91', '#7f725c'],
  ['#ecbcb0', '#c27f71', '#86493e'],
  ['#de7f72', '#b2453b', '#6e1d18'],
]
const STORE_CLASSES = ['No stores', '1–9 stores', '10+ stores']
const BAG_CLASSES = ['No bag', '1 bag', '2+ bags']

const storeClass = (n: number) => (n === 0 ? 0 : n < 10 ? 1 : 2)
const bagClass = (n: number) => Math.min(n, 2)
const cell = (id: string, d: AtlasData) => [bagClass(bagCount(id, d)), storeClass(storeCount(id, d))] as const

function counts(d: AtlasData) {
  const grid = GRID.map((row) => row.map(() => 0))
  for (const r of d.map.regions) {
    const [b, s] = cell(r.id, d)
    grid[b][s]++
  }
  return grid
}

/** V3: stores and bags together, one of nine colors from a 3×3 key. */
export const storesBagsView: AtlasView = {
  id: 'stores-bags',
  label: 'Stores × bags',
  fill: (r, d) => {
    const [b, s] = cell(r.id, d)
    return GRID[b][s]
  },
  interactive: () => true,
  describe: (r, d) => `${plural(storeCount(r.id, d), 'store')}, ${plural(bagCount(r.id, d), 'bag')}`,
  legend: (d) => {
    const n = counts(d)
    return (
      <li className="list-none">
        <div className="flex items-end gap-1.5">
          <span className="[writing-mode:vertical-rl] rotate-180 text-[0.55rem] opacity-70">Bags ↑</span>
          <table className="border-collapse" aria-label="States by stores and bags">
            <tbody>
              {[2, 1, 0].map((b) => (
                <tr key={b}>
                  <th scope="row" className="pr-1.5 text-right font-semibold text-[0.55rem] whitespace-nowrap">
                    {BAG_CLASSES[b]}
                  </th>
                  {[0, 1, 2].map((s) => (
                    <td key={s} className="p-0">
                      <span
                        className={`flex h-7 w-9 items-center justify-center border border-[var(--tj-ink)]/40 text-[0.65rem] tracking-normal ${b + s >= 3 ? 'text-[#fbf5e6]' : ''}`}
                        style={{ background: GRID[b][s] }}
                        title={`${BAG_CLASSES[b]}, ${STORE_CLASSES[s].toLowerCase()}: ${n[b][s]} states`}
                      >
                        {n[b][s]}
                      </span>
                    </td>
                  ))}
                </tr>
              ))}
              <tr>
                <td />
                {STORE_CLASSES.map((l) => (
                  <th key={l} scope="col" className="pt-1 font-semibold text-[0.5rem] leading-tight align-top">
                    {l.replace(' stores', '')}
                  </th>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
        <span className="mt-1 block text-right text-[0.55rem] opacity-70">Stores →</span>
      </li>
    )
  },
  finding: (d) => {
    const n = counts(d)
    const bagNoStore = n[1][0] + n[2][0]
    const storeNoBag = n[0][1] + n[0][2]
    const busy = n[0][2] + n[1][2] + n[2][2]
    return `Numbers are states in each box. ${bagNoStore === 0 ? 'No state has a bag without a store' : `${bagNoStore} states have a bag but no store`}; ${storeNoBag} have stores but no bag. Of the ${busy} states with 10+ stores, ${n[2][2]} have two or more bags.`
  },
}
