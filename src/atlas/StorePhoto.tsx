import { useState } from 'react'
import { useJson } from './useJson'
import type { Store } from '../types'

/** Storefront photo URLs by store number (scripts/scrape-store-photos.mjs); null until loaded or if missing. */
export const useStorePhotos = () => useJson<Record<string, string>>('store-photos.json')

/**
 * A store's storefront photo, loaded from Trader Joe's, with a small credit
 * linking to its store page. Shows nothing when there's no photo or it fails
 * to load.
 */
export function StorePhoto({ store, className = '', imgClassName = 'aspect-[16/9]' }: { store: Store; className?: string; imgClassName?: string }) {
  const photos = useStorePhotos()
  const src = photos?.[store.storeNumber]
  const [failed, setFailed] = useState<string | null>(null)
  if (!src || failed === src) return null
  return (
    <figure className={className}>
      <img
        src={src}
        alt={`The ${store.name} Trader Joe's storefront`}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(src)}
        className={`block w-full ${imgClassName} object-cover border border-[var(--tj-ink)] bg-[var(--tj-ink)]/10`}
      />
      <figcaption className="mt-0.5 text-right font-[var(--tj-body)] text-[0.6rem] italic opacity-70">
        {store.url ? (
          <a href={store.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-[var(--tj-red)]">
            Photo: Trader Joe’s
          </a>
        ) : (
          'Photo: Trader Joe’s'
        )}
      </figcaption>
    </figure>
  )
}
