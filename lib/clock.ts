/** What time it is for someone else. Pure functions. */

/** Minutes ahead of UTC at that moment, which follows daylight saving. */
export function offsetOf(timeZone: string, at: number): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric',
    }).formatToParts(at).map((x) => [x.type, Number(x.value)]));
  return Math.round((Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!) - Math.floor(at / 60_000) * 60_000) / 60_000);
}

export type Light = 'morning' | 'day' | 'evening' | 'night';
export interface There {
  light: Light;
  /** Such as "7:10 in the evening". */
  time: string;
  /** A reasonable hour to ring someone: from eight in the morning until nine at night. */
  good: boolean;
}

export function timeThere(offset: number, now: number): There {
  const minutes = (((Math.floor(now / 60_000) + offset) % 1440) + 1440) % 1440;
  const h = Math.floor(minutes / 60);
  const part = h < 4 ? 'at night' : h < 12 ? 'in the morning' : h < 16 ? 'in the afternoon' : h < 21 ? 'in the evening' : 'at night';
  return {
    light: h < 5 ? 'night' : h < 10 ? 'morning' : h < 16 ? 'day' : h < 19 ? 'evening' : 'night',
    time: `${h % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${part}`,
    good: h >= 8 && h < 21,
  };
}
