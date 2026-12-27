// The flight, twenty steps a second. The program sees where the rocket is, how fast it moves and how it leans. It never sees the wind.
// wind: gusts, each [the second it starts, the seconds it lasts, metres a second]
const rules = (() => {
const pilot = ([x, y, vx, vy, tilt, spin]) => {
  const fall = -Math.sqrt(12 * Math.max(y - 3, 0)) - 1.8
  const lean = Math.max(-0.25, Math.min(0.25, -0.034 * x - 0.12 * vx)) * Math.min(1, Math.max(y, 0) / 90)
  return [(9.81 + (fall - vy) * 4) / 26 / Math.cos(tilt), (lean - tilt) * 4 - spin * 3.5]
}
const step = 1 / 20
const push = (wind, t) => wind.reduce((sum, [from, lasts, speed]) => t >= from && t < from + lasts ? sum + speed * Math.sin(Math.PI * (t - from) / lasts) : sum, 0)
function fly(wind) {
  const path = []
  let x = -36, y = 560, vx = 5, vy = -80, tilt = 0, spin = 0, fuel = 14
  for (let t = 0; t < 45; t += step) {
    const [burn, turn] = pilot([x, y, vx, vy, tilt, spin, fuel])
    const thrust = fuel > 0 ? 26 * Math.min(1, Math.max(0, burn)) : 0, swing = Math.min(1, Math.max(-1, turn)) * (0.3 + thrust / 26)
    const air = push(wind, t) - vx
    vx += (thrust * Math.sin(tilt) + 0.08 * air) * step
    vy += (thrust * Math.cos(tilt) - 9.81 - 0.01 * vy) * step
    spin += (0.9 * swing - 0.25 * spin + 0.02 * air) * step
    x += vx * step, y += vy * step, tilt += spin * step, fuel -= thrust / 26 * step
    path.push([x, y, tilt, thrust].map(n => Math.round(n * 1000) / 1000))
    // The feet stand nine metres out, so a leaning rocket touches with one foot first.
    if (y <= 9 * Math.abs(Math.sin(tilt))) return { path, lands: Math.abs(x) < 14 && Math.abs(vx) < 3 && vy > -5 && Math.abs(tilt) < 0.12 }
  }
  return { path, lands: false }
}
return { fly, push, step }
})()
