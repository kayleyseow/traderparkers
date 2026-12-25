import { useEffect, useMemo, useState } from 'react'
import { useJson } from '../useJson'
import { localClock, timeZoneOf } from '../timezones'
import { nightClock, useNightClock } from '../night'
import type { AtlasData, AtlasOverlay, DrawContext } from '../types'

type Hours = Record<string, Record<string, [string, string]>>
type Status = 'open' | 'closed' | 'unknown'

const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))

function useStatuses(data: AtlasData) {
  const hours = useJson<Hours>('store-hours.json')
  const coords = useJson<Record<string, [number, number]>>('store-coords.json')
  const { at } = useNightClock()
  // Live mode ticks every minute.
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (at !== null) return
    const t = window.setInterval(() => setTick((n) => n + 1), 60_000)
    return () => window.clearInterval(t)
  }, [at])
  const zones = useMemo(() => {
    const out = new Map<string, string>()
    if (!coords) return out
    for (const [n, st] of data.stores) {
      const c = coords[n]
      if (c) out.set(n, timeZoneOf(st.state, c[0], c[1]))
    }
    return out
  }, [data, coords])
  return useMemo(() => {
    const now = new Date(at ?? Date.now())
    const out = new Map<string, Status>()
    if (!hours) return { statuses: out, ready: false, now }
    for (const n of data.stores.keys()) {
      const week = hours[n]
      const tz = zones.get(n)
      if (!week || !tz) {
        out.set(n, 'unknown')
        continue
      }
      const { weekday, minutes } = localClock(now, tz)
      const day = week[weekday]
      if (!day || (day[0] === '00:00' && day[1] === '00:00')) out.set(n, 'unknown')
      else out.set(n, minutes >= toMin(day[0]) && minutes < toMin(day[1]) ? 'open' : 'closed')
    }
    return { statuses: out, ready: true, now }
  }, [hours, zones, at, tick, data])
}

function Draw({ data, scale, zoom, inset }: DrawContext) {
  const { statuses, ready } = useStatuses(data)
  if (!ready) return null
  const k = scale * Math.sqrt(zoom)
  const kk = scale * zoom
  const clip = inset ? 'atlas-night-inset' : 'atlas-night'
  return (
    <g aria-hidden className="pointer-events-none">
      <clipPath id={clip}>
        <path d={data.map.nation} />
      </clipPath>
      <rect x={-50} y={-50} width={1500} height={800} fill="rgb(22,24,44)" fillOpacity={0.55} clipPath={`url(#${clip})`} />
      {Object.entries(data.storePoints).map(([n, [x, y]]) => {
        const s = statuses.get(n)
        if (s === 'open')
          return (
            <g key={n}>
              <circle cx={x} cy={y} r={6 / k} fill="#ffd36b" fillOpacity={0.22} />
              <circle cx={x} cy={y} r={2.2 / k} fill="#ffe7a3" stroke="#f0a81c" strokeWidth={0.6 / kk} />
            </g>
          )
        if (s === 'closed') return <circle key={n} cx={x} cy={y} r={1.5 / k} fill="#0d0e1c" stroke="#6b6f8a" strokeWidth={0.5 / kk} />
        return <circle key={n} cx={x} cy={y} r={1.6 / k} fill="none" stroke="#c9c3d8" strokeWidth={0.6 / kk} />
      })}
    </g>
  )
}

const fmtTime = (d: Date) => d.toLocaleTimeString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' })

function Legend({ data }: { data: AtlasData }) {
  const { statuses, ready, now } = useStatuses(data)
  const { at, playing } = useNightClock()
  // "Watch a day" runs from 5 a.m. Eastern to 1 a.m. Eastern, 15 minutes a frame.
  useEffect(() => {
    if (!playing) return
    const t = window.setInterval(() => {
      const cur = nightClock.get().at
      if (cur === null) return
      const next = cur + 15 * 60_000
      const etHour = localClock(new Date(next), 'America/New_York').minutes / 60
      if (etHour >= 1 && etHour < 5) {
        nightClock.play(false)
        return
      }
      nightClock.set(next)
    }, 140)
    return () => window.clearInterval(t)
  }, [playing])
  useEffect(() => () => {
    nightClock.play(false)
    nightClock.set(null)
  }, [])
  if (!ready) return <li className="normal-case tracking-normal font-normal italic">Reading store hours…</li>
  const count = (s: Status) => [...statuses.values()].filter((v) => v === s).length
  const startDay = () => {
    // Today at 5:00 a.m. Eastern.
    const d = new Date()
    const { minutes } = localClock(d, 'America/New_York')
    nightClock.set(d.getTime() - minutes * 60_000 + 5 * 60 * 60_000)
    nightClock.play(true)
  }
  return (
    <>
      <li className="flex items-center gap-2">
        <svg aria-hidden width={10} height={10} viewBox="0 0 10 10" className="block shrink-0">
          <circle cx={5} cy={5} r={4.5} fill="#ffd36b" fillOpacity={0.35} />
          <circle cx={5} cy={5} r={2.2} fill="#ffe7a3" stroke="#f0a81c" strokeWidth={0.6} />
        </svg>
        <span>Open ({count('open')})</span>
      </li>
      <li className="flex items-center gap-2">
        <svg aria-hidden width={10} height={10} viewBox="0 0 10 10" className="block shrink-0">
          <circle cx={5} cy={5} r={2} fill="#0d0e1c" stroke="#6b6f8a" strokeWidth={0.6} />
        </svg>
        <span>Closed ({count('closed')})</span>
      </li>
      <li className="flex items-center gap-2">
        <svg aria-hidden width={10} height={10} viewBox="0 0 10 10" className="block shrink-0">
          <circle cx={5} cy={5} r={2.2} fill="none" stroke="var(--tj-ink)" strokeWidth={0.8} />
        </svg>
        <span>Hours not listed ({count('unknown')})</span>
      </li>
      <li className="list-none normal-case tracking-normal font-normal mt-1">
        <p className="font-[var(--tj-body)] text-[0.8rem]">
          <strong className="text-[var(--tj-red)] text-base" style={{ fontFamily: 'var(--tj-script)' }}>
            {at === null ? 'Right now' : 'Watching a day'}
          </strong>{' '}
          · {fmtTime(now)}
        </p>
        <div className="mt-1 flex items-center gap-3">
          <button type="button" onClick={playing ? () => nightClock.play(false) : startDay} className="underline underline-offset-4 hover:text-[var(--tj-red)]">
            {playing ? 'Pause' : 'Watch a day'}
          </button>
          {at !== null && (
            <button
              type="button"
              onClick={() => {
                nightClock.play(false)
                nightClock.set(null)
              }}
              className="underline underline-offset-4 hover:text-[var(--tj-red)]"
            >
              Back to now
            </button>
          )}
        </div>
        <p className="mt-1 italic opacity-80">From each store’s posted weekly hours (holidays not included); time zones worked out from where the store is.</p>
      </li>
    </>
  )
}

/** O18: which stores are open right now, glowing across a darkened map. */
export const nightOverlay: AtlasOverlay = {
  id: 'night',
  label: 'Open now',
  group: 'Stores',
  z: 36,
  icon: (
    <svg aria-hidden width={12} height={12} viewBox="0 0 12 12" className="block shrink-0">
      <path d="M8.5 1.5a4.5 4.5 0 1 0 2 6.6A3.7 3.7 0 0 1 8.5 1.5z" fill="var(--tj-ink)" />
    </svg>
  ),
  Draw,
  legend: (d) => <Legend data={d} />,
}
