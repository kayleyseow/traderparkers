import type { Angle } from '../../../bagPhotos'
import type { Item } from './model'

/** Phones: a row of dots under the photo showing which side is up, like a photo carousel. */
export function PhotoDots({ item, angle }: { item: Item; angle: Angle | undefined }) {
  if (item.angles.length < 2) return null
  return (
    <div aria-hidden className="md:hidden mt-3 flex items-center justify-center gap-1.5">
      {item.angles.map((a) => (
        <span
          key={a}
          className={`h-1.5 rounded-full bg-[var(--tj-ink)] transition-all duration-200 ${a === angle ? 'w-4 opacity-90' : 'w-1.5 opacity-25'}`}
        />
      ))}
    </div>
  )
}
