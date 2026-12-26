import { useEffect, useRef, useState } from 'react'

// Site colors: TJ red, cream, kraft, gold, ink, and the sea's blue.
const COLORS = ['#c8102e', '#fbf5e6', '#c9a26b', '#f0a81c', '#2a1f14', '#7fb0d8']
const FALL_MS = 3400
const BANNER_DELAY_MS = 700

type Piece = { x: number; y: number; w: number; h: number; vy: number; sway: number; phase: number; spin: number; rot: number; color: string; round: boolean }

/**
 * The road trip's finish: confetti falls from the top of the map to the
 * bottom, and a "Road Trip Complete!" banner pops out. With reduced motion,
 * just the banner. Sits over the map and never takes clicks.
 */
export default function Celebration({ stops, miles }: { stops: number; miles: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [reduce] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)
  const [banner, setBanner] = useState(reduce)

  useEffect(() => {
    if (reduce) return
    const t = window.setTimeout(() => setBanner(true), BANNER_DELAY_MS)
    const el = canvas.current
    const ctx = el?.getContext('2d')
    if (!el || !ctx) return () => window.clearTimeout(t)
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const W = el.clientWidth
    const H = el.clientHeight
    el.width = W * dpr
    el.height = H * dpr
    ctx.scale(dpr, dpr)
    // Pieces start above the top, staggered, and fall the whole height in about FALL_MS.
    const pieces: Piece[] = Array.from({ length: Math.round(Math.min(220, W / 5)) }, () => ({
      x: Math.random() * W,
      y: -20 - Math.random() * H * 0.6,
      w: 5 + Math.random() * 6,
      h: 7 + Math.random() * 8,
      vy: (H * 1.25) / (FALL_MS / 1000) * (0.75 + Math.random() * 0.5),
      sway: 12 + Math.random() * 28,
      phase: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 9,
      rot: Math.random() * Math.PI,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      round: Math.random() < 0.25,
    }))
    let frame = 0
    const t0 = performance.now()
    let last = t0
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const age = now - t0
      ctx.clearRect(0, 0, W, H)
      // The last stretch fades out so nothing snaps away.
      ctx.globalAlpha = age > FALL_MS ? Math.max(0, 1 - (age - FALL_MS) / 600) : 1
      let alive = false
      for (const p of pieces) {
        p.y += p.vy * dt
        p.rot += p.spin * dt
        const x = p.x + Math.sin(p.phase + p.y / 60) * p.sway
        if (p.y < H + 20) alive = true
        ctx.save()
        ctx.translate(x, p.y)
        ctx.rotate(p.rot)
        ctx.fillStyle = p.color
        // A thin ink edge keeps cream pieces visible on the paper.
        ctx.strokeStyle = 'rgba(42,31,20,0.35)'
        ctx.lineWidth = 0.6
        if (p.round) {
          ctx.beginPath()
          ctx.arc(0, 0, p.w / 2, 0, Math.PI * 2)
          ctx.fill()
          ctx.stroke()
        } else {
          // Flutter: the piece's visible height wobbles as it turns.
          const h = p.h * Math.abs(Math.cos(p.rot * 1.7))
          ctx.fillRect(-p.w / 2, -h / 2, p.w, h)
          ctx.strokeRect(-p.w / 2, -h / 2, p.w, h)
        }
        ctx.restore()
      }
      if ((alive || age < FALL_MS) && age < FALL_MS + 600) frame = requestAnimationFrame(step)
      else ctx.clearRect(0, 0, W, H)
    }
    frame = requestAnimationFrame(step)
    return () => {
      window.clearTimeout(t)
      cancelAnimationFrame(frame)
    }
  }, [reduce])

  return (
    <div aria-hidden={!banner} className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
      <style>{`
        @keyframes atlas-banner-pop {
          0% { opacity: 0; transform: translate(-50%, 0) scale(0.55) rotate(-4deg); }
          60% { opacity: 1; transform: translate(-50%, 0) scale(1.06) rotate(1deg); }
          100% { opacity: 1; transform: translate(-50%, 0) scale(1) rotate(0deg); }
        }
      `}</style>
      {!reduce && <canvas ref={canvas} className="absolute inset-0 h-full w-full" />}
      {banner && (
        <div
          role="status"
          className="absolute left-1/2 top-[16%] w-[min(30rem,calc(100%-2rem))] text-center"
          style={{ transform: 'translate(-50%, 0)', animation: reduce ? undefined : 'atlas-banner-pop 650ms cubic-bezier(.2,.9,.25,1.15) both' }}
        >
          <div className="relative border-2 border-[var(--tj-ink)] bg-[var(--tj-red)] px-6 py-3.5 shadow-[4px_4px_0_var(--tj-ink)]">
            {/* Ribbon tails, like the site's engraved banners. */}
            <span aria-hidden className="absolute -left-3 top-2 -z-10 h-full w-6 border-2 border-[var(--tj-ink)] bg-[#9a0d24] [clip-path:polygon(0_0,100%_0,100%_100%,0_100%,45%_50%)]" />
            <span aria-hidden className="absolute -right-3 top-2 -z-10 h-full w-6 border-2 border-[var(--tj-ink)] bg-[#9a0d24] [clip-path:polygon(0_0,100%_0,55%_50%,100%_100%,0_100%)]" />
            <p className="text-[#fbf5e6] text-3xl sm:text-4xl leading-none" style={{ fontFamily: 'var(--tj-script)' }}>
              Road Trip Complete!
            </p>
            <p className="mt-1.5 font-[var(--tj-body)] tracking-[0.2em] text-[0.6rem] sm:text-[0.65rem] uppercase font-semibold text-[#fbf5e6]/90">
              {stops} stops · {Math.round(miles).toLocaleString('en-US')} miles · every bag
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
