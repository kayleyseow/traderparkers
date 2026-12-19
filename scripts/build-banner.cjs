// Sepia ribbon -> clean SVG with "Coast to Coast" envelope-warped to 80% of the front band's height.
// Rebuilds public/decor/ribbons/banner-coast-to-coast.svg from the staged sepia ribbon art.
// One-off dev tool: needs `npm i --no-save potrace opentype.js` first.
const fs = require('fs')
const path = require('path')
const potrace = require('potrace')
const opentype = require('opentype.js')
const sharp = require('sharp')
const ROOT = path.resolve(__dirname, '..')
const S = 6, INK_T = 140, TEXT_FRAC = 0.75, SAG = Number(process.env.SAG ?? 280)
const crop = { left: 100, top: 170, width: 540, height: 140 }
const W = crop.width * S, H = crop.height * S
const trace = (buf, o) => new Promise((res, rej) => potrace.trace(buf, o, (e, svg) => (e ? rej(e) : res(svg))))
const pathOf = (svg) => [...svg.matchAll(/<path d="([^"]+)"/g)].map((m) => m[1]).join(' ')
const png1 = (b) => sharp(b, { raw: { width: W, height: H, channels: 1 } }).png().toBuffer()

;(async () => {
  const up = sharp(ROOT + '/staging/banner2/sepia-raw.png').extract(crop).resize(W, H, { kernel: 'lanczos3' }).greyscale()
  const g = await up.clone().blur(2.2).raw().toBuffer()
  const raw = await up.clone().raw().toBuffer()
  const inkMask = Buffer.from(g.map((v) => (v < INK_T ? 0 : 255)))

  // paper silhouette: not-white, holes filled, then eroded so it tucks under the ink outline
  const out = new Uint8Array(W * H), st = []
  const bg = (i) => inkMask[i] === 255
  for (let x = 0; x < W; x++) st.push(x, (H - 1) * W + x)
  for (let y = 0; y < H; y++) st.push(y * W, y * W + W - 1)
  for (const i of st) if (bg(i)) out[i] = 1
  while (st.length) {
    const i = st.pop(); if (!out[i]) continue
    const x = i % W, y = (i / W) | 0
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue
      const j = ny * W + nx
      if (!out[j] && bg(j)) { out[j] = 1; st.push(j) }
    }
  }
  // inside = black; blurring then keeping only near-pure black shrinks the inside
  const sil = Buffer.from(out.map((o) => (o ? 255 : 0)))
  const eroded = await sharp(sil, { raw: { width: W, height: H, channels: 1 } }).blur(2).threshold(8).png().toBuffer()

  const paperD = pathOf(await trace(eroded, { turdSize: 4000, optTolerance: 0.6, alphaMax: 1.1 }))
  const inkD = pathOf(await trace(await png1(inkMask), { turdSize: 90, optTolerance: 0.5, alphaMax: 1.1, threshold: 128 }))

  // front band edges: scan from the midline to the nearest ink, then min/max filter and quadratic fit
  const ink = (x, y) => g[y * W + x] < INK_T
  const mid = Math.round(H / 2), pts = []
  for (let x = 880; x <= 2360; x += 4) {
    if (ink(x, mid)) continue
    let t = mid; while (t > 0 && !ink(x, t)) t--
    let b = mid; while (b < H - 1 && !ink(x, b)) b++
    pts.push([x, t, b])
  }
  const win = (k) => pts.map(([x], i) => {
    const near = pts.filter(([x2]) => Math.abs(x2 - x) <= 80)
    return [x, k === 't' ? Math.min(...near.map((p) => p[1])) : Math.max(...near.map((p) => p[2]))]
  })
  const fit = (xy) => { // least-squares y = a + b x + c x^2
    let s = [0, 0, 0, 0, 0], r = [0, 0, 0]
    for (const [x0, y] of xy) { const x = x0 / 1000; for (let k = 0; k < 5; k++) s[k] += x ** k; for (let k = 0; k < 3; k++) r[k] += y * x ** k }
    const M = [[s[0], s[1], s[2], r[0]], [s[1], s[2], s[3], r[1]], [s[2], s[3], s[4], r[2]]]
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) { const f = M[j][i] / M[i][i]; for (let k = i; k < 4; k++) M[j][k] -= f * M[i][k] }
    const c = [0, 0, 0]
    for (let i = 2; i >= 0; i--) { let v = M[i][3]; for (let k = i + 1; k < 3; k++) v -= M[i][k] * c[k]; c[i] = v / M[i][i] }
    return (x) => c[0] + c[1] * (x / 1000) + c[2] * (x / 1000) ** 2
  }
  const top = fit(win('t')), bot = fit(win('b'))
  console.log('band @1000/1620/2240 top', [1000, 1620, 2240].map((x) => top(x).toFixed(0)), 'bot', [1000, 1620, 2240].map((x) => bot(x).toFixed(0)))

  // lettering at the font's true proportions, TEXT_FRAC of the band's height
  const font = opentype.loadSync(ROOT + '/public/fonts/TraderJoes-JYrx.otf')
  const title = process.argv[2] || 'Coast to Coast'
  // words set separately so the gaps around short words like "to" can be widened
  const WORD_GAP = 3.2 // multiples of the font's normal space
  const gap = font.getAdvanceWidth(' ', 1000) * WORD_GAP
  const p = new opentype.Path()
  let penX = 0
  for (const w of title.split(/\s+/)) {
    p.extend(font.getPath(w, penX, 0, 1000))
    penX += font.getAdvanceWidth(w, 1000) + gap
  }
  const bb = p.getBoundingBox()
  const tw = bb.x2 - bb.x1, th = bb.y2 - bb.y1
  const xL = 960, xR = 2280 // text area inside the folds, in source px
  const bandH = bot(1620) - top(1620)
  const need = (tw / th) * TEXT_FRAC * bandH

  // stretch only the front band: horizontal scale eases from 1 up to k (smoothstep) so edges stay smooth
  const RAMP = 120
  const ss = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t))
  const makeF = (k) => {
    const step = 1, n = W + 1, F = new Float64Array(n)
    for (let x = 1; x < n; x++) {
      const w = Math.min(ss((x - (xL - RAMP)) / RAMP), ss(((xR + RAMP) - x) / RAMP))
      F[x] = F[x - 1] + (1 + (k - 1) * w) * step
    }
    const f = (x) => { const i = Math.max(0, Math.min(n - 2, Math.floor(x))), t = x - i; return F[i] + (F[i + 1] - F[i]) * t }
    return f
  }
  let lo = 1, hi = 6
  for (let it = 0; it < 50; it++) { const k = (lo + hi) / 2, f = makeF(k); (f(xR) - f(xL) < need ? (lo = k) : (hi = k)) }
  const K = Math.max(1, (lo + hi) / 2), f = makeF(K)
  const finv = (X) => { let a = 0, b = W; for (let it = 0; it < 40; it++) { const m = (a + b) / 2; f(m) < X ? (a = m) : (b = m) } return (a + b) / 2 }
  // bow the front band downward (zero at the folds, deepest mid-band, flat where it meets the folds)
  const A = xL - RAMP, B = xR + RAMP
  const dy = (x) => { const u = (x - A) / (B - A); return u <= 0 || u >= 1 ? 0 : SAG * (4 * u * (1 - u)) ** 1.5 }
  const warpD = (d) => d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (_, x, y) => `${f(+x).toFixed(1)} ${(+y + dy(+x)).toFixed(1)}`)

  const X0 = f(xL), span = f(xR) - f(xL)
  const warp = (x, y) => {
    const X = X0 + ((x - bb.x1) / tw) * span
    const sx = finv(X), t = top(sx), b = bot(sx), h = b - t
    return [X, dy(sx) + t + ((1 - TEXT_FRAC) / 2) * h + ((y - bb.y1) / th) * TEXT_FRAC * h]
  }
  let d = '', cur = [0, 0]
  const seg = (pts) => { for (const [x, y] of pts) { const [X, Y] = warp(x, y); d += `L${X.toFixed(1)} ${Y.toFixed(1)}` } }
  for (const c of p.commands) {
    if (c.type === 'M') { const [X, Y] = warp(c.x, c.y); d += `M${X.toFixed(1)} ${Y.toFixed(1)}`; cur = [c.x, c.y] }
    else if (c.type === 'L') { seg([[c.x, c.y]]); cur = [c.x, c.y] }
    else if (c.type === 'Q' || c.type === 'C') {
      const N = 12, out = []
      for (let i = 1; i <= N; i++) {
        const t = i / N, u = 1 - t
        out.push(c.type === 'Q'
          ? [u * u * cur[0] + 2 * u * t * c.x1 + t * t * c.x, u * u * cur[1] + 2 * u * t * c.y1 + t * t * c.y]
          : [u ** 3 * cur[0] + 3 * u * u * t * c.x1 + 3 * u * t * t * c.x2 + t ** 3 * c.x, u ** 3 * cur[1] + 3 * u * u * t * c.y1 + 3 * u * t * t * c.y2 + t ** 3 * c.y])
      }
      seg(out); cur = [c.x, c.y]
    } else if (c.type === 'Z') d += 'Z'
  }
  // trim the viewBox to the ribbon's own bounds
  let y0 = H, y1 = 0, x0 = W, x1 = 0
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (inkMask[y * W + x] === 0) { const Y = y + dy(x); if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; if (x < x0) x0 = x; if (x > x1) x1 = x }
  const pad = 4
  const vb = [Math.floor(f(x0)) - pad, Math.floor(y0) - pad, Math.ceil(f(x1) - f(x0)) + 2 * pad, Math.ceil(y1 - y0) + 2 * pad]
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.join(' ')}">
<path d="${warpD(paperD)}" fill="#fbf5e6"/><path d="${warpD(inkD)}" fill="#3a2414" fill-rule="evenodd"/>
<path d="${d}" fill="#a01c1c"/>
</svg>`
  fs.writeFileSync(ROOT + '/public/decor/ribbons/banner-coast-to-coast.svg', svg)
  console.log('wrote', vb.join(' '), (svg.length / 1024).toFixed(0) + 'KB', 'band stretch', K.toFixed(2))
})()
