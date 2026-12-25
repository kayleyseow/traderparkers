import { useEffect, useState } from 'react'

const BASE = import.meta.env.BASE_URL
const cache = new Map<string, unknown>()
const pending = new Map<string, Promise<unknown>>()

/** Fetches a file from public/data once per page load, the first time a layer needs it. */
export function useJson<T>(file: string): T | null {
  const [value, setValue] = useState<T | null>(() => (cache.get(file) as T | undefined) ?? null)
  useEffect(() => {
    if (cache.has(file)) return
    // A missing or unreadable file (e.g. data not built yet) just means the layer has nothing to show.
    if (!pending.has(file))
      pending.set(
        file,
        fetch(`${BASE}data/${file}`)
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      )
    let live = true
    pending.get(file)!.then((v) => {
      cache.set(file, v)
      if (live) setValue(v as T)
    })
    return () => {
      live = false
    }
  }, [file])
  return value
}
