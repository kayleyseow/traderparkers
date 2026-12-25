import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router'
import type { EncyclopediaBag, EncyclopediaVariant } from '../../../types'
import { ANGLE_LABEL, ANGLE_ORDER, type Angle, inferAngleMap } from '../../../bagPhotos'
import { US_LOCALES } from '../../../usLocales'
import { SPECIAL_MATERIAL_GROUPS } from '../sections'

/**
 * One version of a bag: a single thing you could hold in your hand (a color, a print, a misprint).
 * Every entry normalizes to a flat list of these, whatever shape its JSON has.
 */
export type Item = {
  /** Stable id used in the URL (?v=). */
  id: string
  editionId: string
  colorwayId?: string
  name: string
  /** Release/collection label the version sits under on the shelf. */
  group?: string
  groupOrder: number
  year?: number | string
  /** Release label for this version: "June 4, 2024", "Holiday 2024", "2026"… */
  released?: string
  description?: string
  photos: Partial<Record<Angle, string>>
  angles: Angle[]
  thumb: string
  captions?: Partial<Record<Angle, string>>
  sources: Partial<Record<Angle, string>>
  fallbackSource?: string
  itemNo?: string
  price?: string
}

export type Group = { key: string; label?: string; items: Item[] }

export type Model = {
  entry: EncyclopediaBag
  displayName: string
  items: Item[]
  groups: Group[]
  /** Whether the versions are colors or editions (drives "Color:" vs "Edition:"). */
  noun: 'Color' | 'Edition'
  /** Every angle any version has, in ANGLE_ORDER. */
  angleColumns: Angle[]
  single: boolean
}

const COLOR_WORDS =
  /\b(red|blue|green|teal|magenta|pink|purple|lavender|peach|orange|yellow|emerald|lime|navy|lilac|olive|tangerine|white|black|violet|coral|mint|ruby|sapphire|tan|cream|brown|gold|silver|grey|gray|aqua|turquoise|maroon|stripe)\b/i

const MONTHS = 'January|February|March|April|May|June|July|August|September|October|November|December'
const FULL_DATE = new RegExp(`(\\bby\\s+)?\\b(${MONTHS})\\s+(\\d{1,2}),\\s+((?:19|20)\\d{2})\\b`, 'i')
const LEAD_MONTH_YEAR = new RegExp(`^\\s*(?:the\\s+)?(?:original\\s+)?(?:(?:early|mid|late)-?\\s*)?(${MONTHS})\\s+((?:19|20)\\d{2})\\b`, 'i')
const DATE_LIKE_GROUP = /^((jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*\.?\s+|(spring|summer|fall|autumn|winter|holiday)\s+)?(19|20)\d{2}$/i
const HAS_YEAR = /\b(19|20)\d{2}\b/

const parseItemNo = (s?: string) => s?.match(/item\s*(?:no\.?\s*|#\s*)?(\d{5,6})/i)?.[1]
const parsePrice = (s?: string) => s?.match(/\$\d+\.\d{2}/)?.[0]

/** A date in the version's description beats its group, which beats the variant/entry year. */
function releasedFor(description: string | undefined, group: string | undefined, year: number | undefined, entryYear: unknown) {
  const full = description?.match(FULL_DATE)
  if (full) {
    const month = full[2][0].toUpperCase() + full[2].slice(1).toLowerCase()
    return `${full[1] ? 'By ' : ''}${month} ${full[3]}, ${full[4]}`
  }
  const lead = description?.match(LEAD_MONTH_YEAR)
  if (lead) return `${lead[1][0].toUpperCase()}${lead[1].slice(1).toLowerCase()} ${lead[2]}`
  if (group && DATE_LIKE_GROUP.test(group.trim())) return group.trim()
  if (year != null) return String(year)
  if (entryYear == null || entryYear === '') return undefined
  const e = String(entryYear)
  return e[0].toUpperCase() + e.slice(1)
}

function photosFor(v: EncyclopediaVariant | undefined, entry: EncyclopediaBag): string[] {
  if (v?.referencePhotos?.length) return v.referencePhotos
  if (entry.referencePhotos?.length) return entry.referencePhotos
  if (entry.referencePhoto) return [entry.referencePhoto]
  return []
}

function angleMapOf(photos: string[]): Partial<Record<Angle, string>> {
  const m = inferAngleMap(photos)
  if (Object.keys(m).length === 0 && photos[0]) return { front: photos[0] }
  return m
}

type Draft = Omit<Item, 'groupOrder' | 'angles' | 'thumb'>

export function buildModel(entry: EncyclopediaBag): Model {
  const design = entry.design ?? {}
  const variants = entry.variants ?? []
  const drafts: Draft[] = []
  const used = new Set<string>()
  const uniq = (id: string) => {
    let out = id
    for (let n = 2; used.has(out); n++) out = `${id}-${n}`
    used.add(out)
    return out
  }

  // No variants: one version from the entry's own photos.
  if (variants.length === 0) {
    drafts.push({
      id: uniq('main'),
      editionId: '_',
      name: entry.region ?? entry.name,
      year: entry.year,
      released: releasedFor(undefined, undefined, undefined, entry.year),
      photos: angleMapOf(photosFor(undefined, entry)),
      captions: design.angleCaptions,
      sources: entry.referencePhotoSources ?? {},
      fallbackSource: entry.source,
    })
  }

  for (const v of variants) {
    // Colorway set: one version per colorway.
    if (v.colorways?.length) {
      const group = v.group ?? v.name
      for (const c of v.colorways) {
        drafts.push({
          id: uniq(v.colorways.length === 1 && c.id === v.id ? v.id : `${v.id}-${c.id}`),
          editionId: v.id,
          colorwayId: c.id,
          name: c.name,
          group,
          year: v.year ?? entry.year,
          released: releasedFor(v.description, group, v.year, entry.year),
          description: v.description,
          photos: { front: c.photo },
          sources: c.photoSource ? { front: c.photoSource } : {},
          fallbackSource: v.source ?? entry.source,
          itemNo: parseItemNo(v.description),
          price: parsePrice(v.description),
        })
      }
      continue
    }
    // One version with its own angles. Some entries store the release in `name` and the
    // color in `group` ("Holiday 2026" / "Jewel Tone"); flip those so the shelf shows the color.
    let name = v.name
    let group = v.group
    if (group && HAS_YEAR.test(name) && !HAS_YEAR.test(group)) [name, group] = [group, name]
    drafts.push({
      id: uniq(v.id),
      editionId: v.id,
      name,
      group,
      year: v.year ?? entry.year,
      released: releasedFor(v.description, group, v.year, entry.year),
      description: v.description,
      photos: angleMapOf(photosFor(v, entry)),
      captions: v.angleCaptions ?? design.angleCaptions,
      sources: v.referencePhotoSources ?? (v.referencePhotos?.length ? {} : entry.referencePhotoSources ?? {}),
      fallbackSource: v.source ?? entry.source,
      itemNo: parseItemNo(v.description),
      price: parsePrice(v.description),
    })
  }

  const anyColorways = variants.some((v) => v.colorways?.length)
  const noun: Model['noun'] =
    anyColorways || (drafts.length > 1 && drafts.every((d) => COLOR_WORDS.test(d.name))) ? 'Color' : 'Edition'

  // Every shelf bag shows the same side when possible (OK's misprint only has back/bottom).
  const common = ANGLE_ORDER.find((a) => drafts.every((d) => d.photos[a]))
  const groupKeys: string[] = []
  const items: Item[] = drafts.map((d) => {
    const gk = d.group ?? '__none'
    if (groupKeys[groupKeys.length - 1] !== gk) groupKeys.push(gk)
    const angles = ANGLE_ORDER.filter((a) => d.photos[a])
    return {
      ...d,
      groupOrder: groupKeys.length - 1,
      angles,
      thumb: (common && d.photos[common]) ?? d.photos.front ?? d.photos[angles[0]] ?? '',
    }
  })

  const groups: Group[] = []
  for (const it of items) {
    const last = groups[groups.length - 1]
    if (last && groups.length - 1 === it.groupOrder) last.items.push(it)
    else groups.push({ key: `${it.groupOrder}:${it.group ?? ''}`, label: it.group, items: [it] })
  }

  return {
    entry,
    displayName: entry.region ?? entry.name,
    items,
    groups,
    noun,
    angleColumns: ANGLE_ORDER.filter((a) => items.some((i) => i.photos[a])),
    single: items.length <= 1,
  }
}

export function sourceFor(item: Item, angle: Angle | undefined) {
  return (angle && item.sources[angle]) || item.fallbackSource
}

/** Short angle label; "Side" when a version only has one of left/right. */
export function angleLabel(item: Pick<Item, 'photos'>, a: Angle) {
  if ((a === 'left' || a === 'right') && !(item.photos.left && item.photos.right)) return 'Side'
  return ANGLE_LABEL[a]
}

/* ───────── ordering: same as the Encyclopedia gallery ───────── */

export type OrderedEntry = { entry: EncyclopediaBag; section: string; index: number; total: number }

function orderedEntries(all: EncyclopediaBag[]): OrderedEntry[] {
  const stateOrder = new Map(US_LOCALES.map((l, i) => [l.code, i]))
  const states = all
    .filter((b) => b.type === 'state' && b.stateCode && stateOrder.has(b.stateCode))
    .sort((a, b) => stateOrder.get(a.stateCode!)! - stateOrder.get(b.stateCode!)! || all.indexOf(a) - all.indexOf(b))
  const matIndex = new Map(SPECIAL_MATERIAL_GROUPS.map((g, i) => [g.material as string, i]))
  const rank = (b: EncyclopediaBag) => matIndex.get(b.materials?.[0] ?? '') ?? Number.MAX_SAFE_INTEGER
  const specials = all.filter((b) => b.type === 'special').sort((a, b) => rank(a) - rank(b) || all.indexOf(a) - all.indexOf(b))
  const standards = all.filter((b) => b.type === 'standard')
  const tag = (list: EncyclopediaBag[], section: string) => list.map((entry, i) => ({ entry, section, index: i + 1, total: list.length }))
  return [...tag(states, 'States'), ...tag(specials, 'Special Editions'), ...tag(standards, 'Standard Bags')]
}

export type Neighbors = { here?: OrderedEntry; prev?: EncyclopediaBag; next?: EncyclopediaBag }

export function neighbors(all: EncyclopediaBag[], id: string): Neighbors {
  const list = orderedEntries(all)
  const i = list.findIndex((o) => o.entry.id === id)
  if (i < 0) return {}
  return { here: list[i], prev: list[i - 1]?.entry, next: list[i + 1]?.entry }
}

export const shortName = (b: EncyclopediaBag) => b.region ?? b.name

/** The version `dir` away in shelf order, wrapping; undefined when the bag has only one. */
export function stepItem(model: Model, item: Item, dir: 1 | -1): Item | undefined {
  const n = model.items.length
  if (n < 2) return undefined
  const i = model.items.indexOf(item)
  return model.items[(i + dir + n) % n]
}

/* ───────── selection in the URL (?v=version&a=angle) ───────── */

export function useSelection(model: Model) {
  const [params, setParams] = useSearchParams()
  const vParam = params.get('v')
  const aParam = params.get('a')

  const item = useMemo(() => model.items.find((i) => i.id === vParam) ?? model.items[0], [model, vParam])
  const rawAngle = aParam as Angle | null
  const angle: Angle | undefined = item && rawAngle && item.angles.includes(rawAngle) ? rawAngle : item?.angles[0]

  const write = useCallback(
    (next: Item, nextAngle: Angle | undefined) => {
      setParams(
        (p) => {
          const q = new URLSearchParams(p)
          if (next === model.items[0]) q.delete('v')
          else q.set('v', next.id)
          if (nextAngle && nextAngle !== next.angles[0]) q.set('a', nextAngle)
          else q.delete('a')
          return q
        },
        { replace: true },
      )
    },
    [setParams, model],
  )

  /** Pick a version; the current angle follows if the new version has it. */
  const select = useCallback(
    (next: Item, nextAngle?: Angle) => {
      const keep = nextAngle ?? (angle && next.angles.includes(angle) ? angle : undefined)
      write(next, keep && next.angles.includes(keep) ? keep : next.angles[0])
    },
    [write, angle],
  )

  const setAngle = useCallback((a: Angle) => item && write(item, a), [item, write])

  /** Next/previous side of this version; a version with one side steps to the next/previous version instead (wrapping). */
  const stepAngle = useCallback(
    (dir: 1 | -1) => {
      if (!item) return
      // One run through every photo: the sides of this color, then on into the next color.
      const i = angle ? item.angles.indexOf(angle) : -1
      const j = i + dir
      if (angle && j >= 0 && j < item.angles.length) return write(item, item.angles[j])
      const to = stepItem(model, item, dir)
      if (to) return write(to, dir > 0 ? to.angles[0] : to.angles[to.angles.length - 1])
      if (angle && item.angles.length > 1) write(item, item.angles[(j + item.angles.length) % item.angles.length])
    },
    [item, angle, write, model],
  )

  return { item, angle, select, setAngle, stepAngle }
}

/* ───────── text helpers ───────── */

/** Blank-line paragraphs; one long paragraph is broken at sentence ends every ~target chars. */
export function toParagraphs(text: string | undefined, target = 420): string[] {
  if (!text) return []
  const out: string[] = []
  for (const block of text.split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean)) {
    if (block.length <= target * 1.4) {
      out.push(block)
      continue
    }
    const sentences = block.split(/(?<=[.!?][”"’)]?)\s+(?=[A-Z“"‘(])/)
    let cur = ''
    for (const s of sentences) {
      if (cur && cur.length + s.length > target) {
        out.push(cur)
        cur = s
      } else cur = cur ? `${cur} ${s}` : s
    }
    if (cur) out.push(cur)
  }
  return out
}

export function hostname(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

export function typeKicker(entry: EncyclopediaBag) {
  if (entry.type === 'state') return entry.region ? `${entry.state} · State bag` : 'State bag'
  if (entry.type === 'special') return 'Special edition'
  return 'Standard bag'
}

export function yearSpan(model: Model) {
  const years = model.items.map((i) => i.year).filter((y): y is number => typeof y === 'number')
  if (years.length > 1) {
    const lo = Math.min(...years)
    const hi = Math.max(...years)
    if (lo !== hi) return `${lo}–${hi}`
  }
  return model.entry.year != null ? String(model.entry.year) : undefined
}

export function materialsLabel(entry: EncyclopediaBag) {
  return entry.materials?.map((m) => m[0].toUpperCase() + m.slice(1)).join(' + ')
}

export function countLabel(model: Model) {
  const n = model.items.length
  if (n < 2) return undefined
  return `${n} ${model.noun === 'Color' ? 'colors' : 'editions'}`
}

/** One frame shape per bag type, so the frame stays put while browsing. State and special bags run tall; standard bags are closer to 4:5. */
export const FRAME_ASPECT: Record<string, number> = { state: 3 / 4, special: 3 / 4, standard: 4 / 5 }
