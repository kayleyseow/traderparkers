// IANA time zone for a store, from its state and, in states split between
// two zones, which side of the line it sits on. The lines are simplified to
// a longitude or latitude near each real boundary; good for stores in or near
// metro areas, which is where Trader Joe's are.
const BY_STATE: Record<string, string> = {
  AL: 'America/Chicago', AR: 'America/Chicago', AZ: 'America/Phoenix', CA: 'America/Los_Angeles', CO: 'America/Denver',
  CT: 'America/New_York', DC: 'America/New_York', DE: 'America/New_York', FL: 'America/New_York', GA: 'America/New_York',
  IA: 'America/Chicago', ID: 'America/Boise', IL: 'America/Chicago', IN: 'America/New_York', KS: 'America/Chicago',
  KY: 'America/New_York', LA: 'America/Chicago', MA: 'America/New_York', MD: 'America/New_York', ME: 'America/New_York',
  MI: 'America/Detroit', MN: 'America/Chicago', MO: 'America/Chicago', MS: 'America/Chicago', MT: 'America/Denver',
  NC: 'America/New_York', ND: 'America/Chicago', NE: 'America/Chicago', NH: 'America/New_York', NJ: 'America/New_York',
  NM: 'America/Denver', NV: 'America/Los_Angeles', NY: 'America/New_York', OH: 'America/New_York', OK: 'America/Chicago',
  OR: 'America/Los_Angeles', PA: 'America/New_York', RI: 'America/New_York', SC: 'America/New_York', SD: 'America/Chicago',
  TN: 'America/Chicago', TX: 'America/Chicago', UT: 'America/Denver', VA: 'America/New_York', VT: 'America/New_York',
  WA: 'America/Los_Angeles', WI: 'America/Chicago', WV: 'America/New_York', WY: 'America/Denver', AK: 'America/Anchorage',
  HI: 'Pacific/Honolulu',
}

export function timeZoneOf(state: string, lng: number, lat: number) {
  switch (state) {
    case 'FL': // panhandle west of the Apalachicola River
      return lng < -85.0 ? 'America/Chicago' : 'America/New_York'
    case 'IN': // north-west (Chicago area) and south-west (Evansville) corners
      return (lat > 41 && lng < -86.75) || (lat < 38.6 && lng < -86.6) ? 'America/Chicago' : 'America/New_York'
    case 'KY':
      return lng < -86.0 ? 'America/Chicago' : 'America/New_York'
    case 'TN': // East Tennessee, including Chattanooga
      return lng > -84.95 || (lat < 35.2 && lng > -85.5) ? 'America/New_York' : 'America/Chicago'
    case 'TX': // El Paso
      return lng < -104.5 ? 'America/Denver' : 'America/Chicago'
    case 'NE':
    case 'KS':
      return lng < -101.4 ? 'America/Denver' : 'America/Chicago'
    case 'SD':
      return lng < -100.5 ? 'America/Denver' : 'America/Chicago'
    case 'ID': // the panhandle
      return lat > 45.7 ? 'America/Los_Angeles' : 'America/Boise'
    default:
      return BY_STATE[state] ?? 'America/New_York'
  }
}

const FORMATS = new Map<string, Intl.DateTimeFormat>()
/** Weekday name and minutes after midnight at `date` in a time zone. */
export function localClock(date: Date, tz: string) {
  let f = FORMATS.get(tz)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    FORMATS.set(tz, f)
  }
  const parts = Object.fromEntries(f.formatToParts(date).map((p) => [p.type, p.value]))
  return { weekday: parts.weekday as string, minutes: Number(parts.hour) * 60 + Number(parts.minute) }
}
