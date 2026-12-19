// Identity, not a CLI switch: wire fields alone cannot select the rehearsal route.
export const legacyEnds = Object.freeze([5, 10, 15, 17]);
export const bounded = Object.freeze({ version: 'offline-3-plus-2-r1', ends: Object.freeze([3, 5, 8, 10, 13, 15, 17]) });
export function nextBootstrap(prefix, schedule) {
  if (schedule === undefined) return legacyEnds.find(end => end > prefix);
  if (schedule !== bounded) throw new Error('UNKNOWN_BOOTSTRAP_SCHEDULE');
  if (prefix === 0) return bounded.ends[0];
  const previous = bounded.ends.indexOf(prefix);
  return previous < 0 ? undefined : bounded.ends[previous + 1];
}
