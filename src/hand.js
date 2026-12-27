// A finger's stroke becomes one gust of wind. Pure, so hands.mjs measures exactly what the page does.
// stroke: { height, speed, length, side }: metres over the deck; hand widths a second; hand widths; -1 or 1.
// flight: the path the rocket would fly with the wind it has so far, one row for each step of rocket.js.
const sky = { gusts: 8, breath: 300, fastest: 34, soonest: 0.3 }
function whenAt(path, step, height, now) {
  let i = Math.max(0, Math.floor(now / step))
  while (i < path.length - 1 && path[i][1] > height) i++
  return (i + 1) * step
}
const held = wind => wind.reduce((sum, [, lasts, speed]) => sum + lasts * Math.abs(speed), 0)
// The wind with this stroke in it. Air that has not blown yet can be drawn again: the new stroke takes its place.
function windWith(stroke, flight, step, now, wind) {
  const hard = Math.min(1, Math.max(0, (stroke.speed - 0.35) / 2.2))
  const speed = Math.round(8 + (sky.fastest - 8) * Math.pow(hard, 0.8))
  let lasts = Math.min(2.6, 0.7 + 1.4 * stroke.length)
  const meets = whenAt(flight, step, stroke.height, now)
  const starts = Math.max(now + sky.soonest, meets - lasts * 0.5)
  const kept = wind.filter(([from, long]) => from <= now || from >= starts + lasts || from + long <= starts)
  if (kept.length >= sky.gusts) return null
  // Never more than a quarter of what is left at once, so a hand that never stops still has some for the end.
  lasts = Math.min(lasts, (sky.breath - held(kept)) * 0.25 / speed)
  if (lasts < 0.5 || starts > 40) return null
  return [...kept, [Math.round(starts * 100) / 100, Math.floor(lasts * 100) / 100, speed * stroke.side]]
}
