import { photoUrl, type Angle } from '../../../bagPhotos'
import { type Item, type Model, angleLabel } from './model'
import { PanelGrain } from './ui'

export function PhotoFrame({ item, angle, model, className = '' }: { item: Item; angle: Angle | undefined; model: Model; className?: string }) {
  const src = angle ? item.photos[angle] : undefined
  const alt = `${model.displayName}${model.single ? '' : `, ${item.name}`}${angle ? `, ${angleLabel(item, angle).toLowerCase()} view` : ''}`
  return (
    <div
      className={`relative mx-auto w-full max-w-[440px] bg-[var(--tj-cream-dark)] border-2 border-[var(--tj-ink)] overflow-hidden shadow-[4px_4px_0_var(--tj-ink)] ${className}`}
      style={{ aspectRatio: '4 / 5' }}
    >
      <PanelGrain />
      <span className="pointer-events-none absolute inset-2 border border-[var(--tj-ink)]/25 z-10" aria-hidden />
      {src ? (
        <img key={src} src={photoUrl(src)} alt={alt} className="relative z-0 w-full h-full object-contain p-6 md:p-8" draggable={false} />
      ) : (
        <div className="relative z-10 w-full h-full flex items-center justify-center px-6 text-center italic opacity-60 text-sm">
          No reference photo on file yet.
        </div>
      )}
    </div>
  )
}
