const BASE = import.meta.env.BASE_URL

/**
 * Jump-to-map control for state & city bags: scrolls up and lights the bag on the map.
 * `code`: the dictionary's state code itself becomes the link ("AL ↑").
 * `compass`: a small compass rose, matching the one on the map, for gallery cards.
 */
export default function SeeOnMap({
  name,
  onClick,
  variant,
  code,
  className = '',
}: {
  name: string
  onClick: () => void
  variant: 'code' | 'compass'
  code?: string
  className?: string
}) {
  const label = `Show ${name} on the map`
  if (variant === 'compass') {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        title="Show on map"
        className={`group/compass h-8 w-8 flex items-center justify-center rounded-full opacity-60 hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tj-red)] transition-[opacity,transform] duration-150 hover:scale-110 active:scale-90 ${className}`}
      >
        <img src={`${BASE}decor/icons/compass-star.png`} alt="" className="h-6 w-6 object-contain select-none" draggable={false} />
      </button>
    )
  }
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title="Show on map"
      className={`inline-flex items-center gap-1 font-[var(--tj-body)] tracking-[0.22em] text-[0.6rem] uppercase opacity-55 hover:opacity-100 hover:text-[var(--tj-red)] focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tj-red)] transition-opacity leading-tight ${className}`}
    >
      {code}
      <span aria-hidden className="text-[0.7rem] leading-none -mr-[0.22em]">↑</span>
    </button>
  )
}
