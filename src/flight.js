// ---------- the flight: rocket.js decides it, the rest shows it ----------
let flight, flights = 0
/** Starts a flight. The barge of the last one moves back and stays. */
function startFlight({ wind = [], mine = false } = {}) {
  flight = { id: ++flights, wind: [], gusts: [], path: [], lands: false, t: 0, mine, ended: false }
  const from = barges.at(-1)
  barges.push({ x: 0, z: 0, lamp: from ? 1 : 1, stands: null, wreck: [], scorch: [0, 0, 0], roll: rnd(TAU) })
  if (from) stepAside()
  blowInto(wind)
  legs = 0, legsWas = 0, puffed = 0
  return flight
}
/** Gives the flight in the air this wind. What has blown already stays, so the flight up to now is the same. */
function blowInto(wind, x = null) {
  const { path, lands } = rules.fly(wind)
  const redrawn = flight.gusts.find(({ g, passed }) => !passed && !wind.includes(g))
  for (const g of wind) if (!flight.gusts.some(({ g: old }) => old === g || old[0] === g[0] && old[1] === g[1] && old[2] === g[2])) {
    const h = t => path[clamp(Math.round(t / rules.step) - 1, 0, path.length - 1)]
    const top = h(g[0]), low = h(g[0] + g[1]), mid = h(g[0] + g[1] / 2)
    flight.gusts.push({ g, x: x ?? mid[0], y: mid[1] + 17, half: Math.max(17, (top[1] - low[1]) * .55), born: redrawn ? redrawn.born : world.time, passed: 0,
      // It comes in from the side it blows from, and is at the rocket exactly when rocket.js says.
      pace: redrawn ? redrawn.pace : clamp((view.H * (view.aspect || 1) * .5 + 20) / Math.max(.12, g[0] - flight.t), view.H * .55, view.H * 2.6) })
  }
  flight.gusts = flight.gusts.filter(({ g, passed }) => passed || wind.includes(g))
  Object.assign(flight, { wind, path, lands, end: path.length * rules.step })
}
/** Where the rocket is at t, drawn smoothly through the steps of rocket.js. */
function at(t, path = flight.path) {
  const f = clamp(t / rules.step - 1, 0, path.length - 1), i = Math.floor(f), u = f - i, k = n => path[clamp(n, 0, path.length - 1)]
  const a = k(i - 1), b = k(i), c = k(i + 1), d = k(i + 2)
  return [0, 1, 2, 3].map(j => b[j] + .5 * u * (c[j] - a[j] + u * (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j] + u * (3 * (b[j] - c[j]) + d[j] - a[j]))))
}
const speedAt = t => { const a = at(Math.max(t - .1, .05)), b = at(t), w = Math.min(.1, Math.max(t - .05, .02)); return [(b[0] - a[0]) / w, (b[1] - a[1]) / w, (b[2] - a[2]) / w] }

// ---------- after the last step: what a rocket of this size does next ----------
// Bodies in the plane of the flight, metres and seconds, mass one. A lean to the right is positive.
const pull = 9.81
function solid(points, x, y, a, vx, vy, w, spread, from, to) { return { points, x, y, a, vx, vy, w, i: spread * spread, from, to, burst: false, wet: 0, burning: 0, dead: 0, roll: 0, z: 0, vz: 0 } }
const place = (b, p) => { const c = Math.cos(b.a), s = Math.sin(b.a); return [p[0] * c + p[1] * s, -p[0] * s + p[1] * c] }
const wave = (x, t) => Math.sin(x * .05 + t * .9) * .5 + Math.sin(x * .13 - t * 1.3) * .25
function fall(b, dt, hit) {
  let fx = 0, fy = -pull, turn = 0
  const n = b.points.length
  b.touch = 0
  for (const p of b.points) {
    if (p.off) continue
    const [rx, ry] = place(b, p), x = b.x + rx, y = b.y + ry, vx = b.vx + b.w * ry, vy = b.vy - b.w * rx
    let px = 0, py = 0
    if (Math.abs(x) < deck.half && y < 0 && y > -3.2) {
      if (y < -1.4 && Math.abs(x) > deck.half - 2.2) px = Math.sign(x) * 40 - vx * 3
      else {
        py = Math.max(0, -y * p.k - vy * p.c); px = -clamp(vx * 6, -1, 1) * py * p.rub
        b.touch++, p.load = py
        if (p.body && vy < -5.5) hit(b, p, x, 0, -vy)
      }
    } else p.load = 0
    const under = sea + wave(x, world.time) - y
    if (under > 0) {
      const k = Math.min(1, under / 3.4), lift = b.float * k / n, v = Math.hypot(vx, vy)
      py += lift * pull - vy * (1.2 + v * .13) * k * 6 / n; px += -vx * (1.2 + v * .13) * k * 6 / n
      if (p.body && v > 12 && under < 2.5 && p.dry !== 0) hit(b, p, x, sea, v)
      if (p.dry && v > 3) splash(x, v, b.z)
      p.dry = 0; b.wet = Math.max(b.wet, k)
    } else p.dry = 1
    fx += px, fy += py, turn += px * ry - py * rx
  }
  // The edge of the deck against the side of the rocket
  if (b.long && !b.burst) for (const s of [-1, 1]) {
    const c = Math.cos(b.a), n2 = Math.sin(b.a), dx = s * deck.half - b.x, dy = 0 - b.y, along = dx * n2 + dy * c, side = dx * c - dy * n2
    if (along > b.long[0] && along < b.long[1] && Math.abs(side) < 1.9 && Math.sign(b.a) === s && Math.abs(b.a) > .5) hit(b, { edge: 1 }, s * deck.half, 0, 9, along)
  }
  b.vx += fx * dt, b.vy += fy * dt, b.w += turn / b.i * dt
  b.w *= 1 - .02 * dt
  b.x += b.vx * dt, b.y += b.vy * dt, b.a += b.w * dt
}
const footed = () => [[-9, -15], [9, -15]].map(p => Object.assign(p, { k: 34, c: 7, rub: .75, foot: 1 }))
const tube = (from, to) => { const o = []; for (let y = from; y <= to + .01; y += Math.max(2, (to - from) / 6)) for (const s of [-1, 1]) o.push(Object.assign([s * 1.8, y], { k: 60, c: 9, rub: .45, body: 1 })); return o }

let after = null, vxWas = 0
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
function touchdown() {
  const e = flight.path.at(-1), [vx, vy, w] = speedAt(flight.end), [x, y, a] = e
  const b = solid([...footed(), ...tube(-12.4, 31)], x, y + rocket.centre, a, vx, vy, w, 14.2, 0, rocket.top)
  b.float = 5, b.long = [-12, 31]
  const over = Math.abs(x) > deck.half + 1, side = Math.sign(Math.abs(x) > 14 ? x : vx * .6 + a * 14 + x * .05) || 1
  const near = flight.lands && (Math.abs(vx) > 1.7 || Math.abs(x) > 9.5 || Math.abs(a) > .07)
  if (near) b.vx *= .4
  after = { b, t: 0, lands: flight.lands, over, side, engine: over ? 1 : .22, blown: 0, done: 0, near, bits: [], leg: [0, 0, 0, 0] }
  flight.ended = true, vxWas = vx
  if (!over) sound.play('clang', .5 + Math.min(.5, Math.abs(vx) * .15), 1, x)
}
function rupture(b, p, x, y, v, along) {
  if (after.lands || b.burst) return
  b.burst = true, after.blown = after.t, after.at = [x, Math.max(y, sea) + 3]
  const cutAt = clamp(along ?? (p[1] ?? 0), -6, 24), wetHit = y < -1
  boom(x, Math.max(y, sea + 1), b, wetHit)
  // It tears in two or three. Every piece goes on by itself.
  const cuts = cutAt > 4 ? [-15, cutAt - 9, cutAt, 31.5] : [-15, cutAt + 8, cutAt + 21, 31.5]
  after.bits = []
  for (let k = 0; k < 3; k++) {
    const lo = cuts[k], hi = cuts[k + 1], mid = (lo + hi) / 2, [rx, ry] = place(b, [0, mid]), out = (k - 1) * 3
    const s = solid(tube(Math.max(lo, -12.4) - mid, hi - mid), b.x + rx, b.y + ry, b.a, b.vx * .7 + b.w * ry * .7 + Math.sin(b.a) * out + rnd(-2, 2), Math.max(-9, (b.vy - b.w * rx) * .35) + rnd(3, 9), b.w * .6 + rnd(-.7, .7), Math.max(3, (hi - lo) / 3.4), lo + 15, hi + 15)
    s.mid = mid + 15, s.float = k === 1 ? .72 : 1.5, s.burning = rnd(.7, 1), s.burst = true, s.vz = rnd(-4, 4), s.spin = rnd(-1, 1)
    after.bits.push(s)
  }
}
function stepAfter(dt) {
  const s = after, b = s.b
  s.t += dt
  s.engine = s.over ? s.engine : Math.max(0, s.engine - dt)
  if (!s.blown || s.lands) {
    for (let left = dt; left > 0; left -= 1 / 300) {
      const h = Math.min(left, 1 / 300)
      if (s.over && b.y - rocket.centre > sea + 1.5) { // still on its engine, coming down beside the barge
        const goal = -2.6 - Math.max(0, b.y - rocket.centre) * .4
        b.vy += clamp((goal - b.vy) * 4, -9, 14) * h; b.vx *= 1 - .1 * h; b.w += (-b.a * 1.2 - b.w * 1.4) * h
        b.x += b.vx * h, b.y += b.vy * h, b.a += b.w * h
        const edge = Math.abs(b.x) - deck.half
        if (edge < rocket.foot && b.y - rocket.centre < .1) { s.over = false; s.side = Math.sign(b.x) } // a foot catches the deck
      } else {
        if (s.over) { s.over = false; s.engine = 0; s.swam = 1; b.float = 3.2; b.w += s.side * .1; world.fire = { x: b.x, y: sea + 1, k: .34 }; steam(b.x, 60, 1.5); splash(b.x, 16, 0); splash(b.x + 3, 14, 0); sound.play('hiss', .9, .8, b.x) }
        fall(b, h, s.lands ? () => {} : rupture)
        if (b.burst) break
        if (s.near && !s.rocked && s.t > .42) s.rocked = b.w = s.side * clamp(.20 + Math.abs(vxWas) * .03, .2, .27) // it rocks over one foot, and thinks about it
        if (s.lands) { b.w *= 1 - (s.t > 2.6 ? 2.4 : .22) * h; if (Math.abs(b.a) > .21) b.w -= Math.sign(b.a) * 1.6 * h; b.vx *= 1 - 1.4 * h; const down = b.touch > 1; if (down && !s.down && s.t > .5) { sound.play('clang', clamp(Math.abs(s.spun) * 5, .15, .9), rnd(.8, 1.05), b.x); if (Math.abs(s.spun) > .05) sparks(b.x - Math.sign(b.a || s.side) * 9, .2, 26), steam(b.x - Math.sign(b.a || s.side) * 9, 5, .4) } s.down = down; if (!down) s.spun = b.w }
        else if (!s.swam) {
          // The leg on the far side takes more than it was built for and folds.
          const k = s.side > 0 ? 1 : 0, foot = b.points[k], other = b.points[1 - k]
          if (!s.folded && s.t > .16 && (foot.load > 9 || s.t > .8)) { s.folded = s.t; sound.play('clang', .9, .7, b.x); sound.play('groan', .85, rnd(.9, 1.1), b.x); sparks(b.x + s.side * 8, .4, 60, s.side * 6) }
          if (s.folded) { const g = clamp((s.t - s.folded) / 1.1); foot[0] = s.side * mix(9, 3.4, g * g); foot[1] = mix(-15, -12.6, g); s.leg[k] = g; b.w += s.side * (.05 + .10 * Math.min(2.5, s.t - s.folded)) * h; if (other.load > 0 && s.t - s.folded > 1.2) b.w += s.side * .25 * h }
        } else b.w += s.side * .16 * h
      }
    }
    if (!s.lands && !s.swam && b.touch && Math.abs(b.vx) > .8 && Math.random() < dt * 60) sparks(b.x - Math.sign(b.vx) * 5 + rnd(-4, 4), .2, 5, b.vx * 1.5)
    if (!s.blown && s.t > 9 && !s.lands) rupture(b, [0, 6], b.x, Math.max(b.y - 8, sea), 10)
  }
  for (const p of s.bits) {
    for (let left = dt; left > 0; left -= 1 / 300) fall(p, Math.min(left, 1 / 300), () => {})
    p.z += p.vz * dt, p.vz *= 1 - dt * .8, p.roll += p.spin * dt, p.spin *= 1 - dt * (p.touch || p.wet ? 1.5 : .1)
    if (p.wet) p.float = Math.max(.35, p.float - dt * .16), p.burning = Math.max(p.y < sea - 1 ? 0 : .25, p.burning - dt * .05)
  }
}
