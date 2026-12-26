const RAD = Math.PI / 180

/**
 * Where the sun is straight overhead at a moment, as [lng, lat], from the
 * standard low-precision solar position (the US Naval Observatory's
 * approximate formula: good to about a hundredth of a degree this century).
 * Latitude is the sun's declination; longitude comes from the time of day,
 * corrected by the equation of time.
 */
export function subsolarPoint(at: Date): [number, number] {
  const d = (at.getTime() - Date.UTC(2000, 0, 1, 12)) / 864e5 // days since J2000.0
  const g = (357.529 + 0.98560028 * d) * RAD // mean anomaly
  const q = 280.459 + 0.98564736 * d // mean longitude (degrees)
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD // ecliptic longitude
  const e = (23.439 - 0.00000036 * d) * RAD // obliquity of the ecliptic
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)) / RAD / 15 // right ascension (hours)
  const decl = Math.asin(Math.sin(e) * Math.sin(L)) / RAD
  // Equation of time (hours), wrapped to ±12.
  const eqt = ((((q / 15 - ra) % 24) + 36) % 24) - 12
  const utcHours = (((at.getTime() / 3_600_000) % 24) + 24) % 24
  let lng = -15 * (utcHours - 12 + eqt)
  lng = ((((lng + 180) % 360) + 360) % 360) - 180
  return [lng, decl]
}

/** The point opposite the sun: the middle of the night. */
export function antisolarPoint(at: Date): [number, number] {
  const [lng, lat] = subsolarPoint(at)
  return [lng > 0 ? lng - 180 : lng + 180, -lat]
}
