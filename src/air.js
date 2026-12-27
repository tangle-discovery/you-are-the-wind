// ---------- the air: gusts, the hand, and all that floats in it ----------
const world = { time: 0, shake: 0, flash: 0 }
const barges = [] // the last one is where the next rocket lands; the others lie behind it
const hands = [] // what a finger just pushed: { x, y, vx, vy, r, age }
const breeze = t => 2.2 + Math.sin(t * .31) * 1.1
const grid = { w: 36, h: 44, u: new Float32Array(37 * 45), v: new Float32Array(37 * 45), x0: 0, y0: 0, dx: 1, dy: 1 }
function weather() { // the wind over the whole picture, once a frame
  const g = grid, wide = view.H * view.aspect, x0 = g.x0 = view.cx - wide * .62, y0 = g.y0 = sea - 4, now = world.time
  g.dx = wide * 1.24 / g.w, g.dy = (view.bottom + view.H * 1.04 - y0) / g.h
  const list = [], t = gustTime(), rx = rocketX()
  for (const s of flight.gusts) {
    const [from, lasts, speed] = s.g, side = Math.sign(speed), early = Math.min(1, (now - s.born) / .16) * ease(.25, -.1, t - from) * .28
    list.push([s.y, s.half, speed, from, lasts, side / s.pace, s.x, early, (now - s.born) * view.H * 1.5 + view.H * .08])
  }
  const base = breeze(now)
  for (let j = 0, n = 0; j <= g.h; j++) for (let i = 0; i <= g.w; i++, n++) {
    const x = x0 + i * g.dx, y = y0 + j * g.dy
    let u = base * (.6 + .4 * ease(-6, 60, y)) + Math.sin(x * .021 + y * .034 + now * .7) * 1.3, v = Math.cos(x * .027 - y * .018 - now * .5) * .7
    for (const [gy, half, speed, from, lasts, lag, gx, early, front] of list) {
      const d = (y - gy) / (y < gy ? half * 1.9 : half * 1.1); if (d > 2 || d < -2) continue // it reaches down to the water
      const q = (t - (x - rx) * lag - from) / lasts, mass = q > 0 && q < 1.25 ? ease(0, .16, q) * ease(1.25, .55, q) : 0
      const w = Math.exp(-d * d * 1.2) * Math.max(mass, early * ease(front, front * .3, Math.abs(x - gx))); if (w < .004) continue
      u += speed * w * (1 + .16 * Math.sin(x * .05 - now * 9 + y * .2)), v += speed * w * .13 * Math.sin(x * .034 - now * 6.1) - d * w * Math.abs(speed) * .03
    }
    for (const h of hands) {
      const dy = (y - h.y) / h.r, dx = (x - h.x) / h.r + h.bow * (dy * dy * .5 + Math.sin(y / h.r * 3.1 + h.x * .3) * .45), q = dx * dx + dy * dy // the middle runs ahead of the edges
      if (q > 7) continue
      const w = Math.exp(-q) * h.k, cross = (dx * h.vy - dy * h.vx) // a push drags a pair of whirls behind it
      u += w * (h.vx * (1.15 - .8 * dy * dy) + dy * cross * .45), v += w * (h.vy * (1.15 - .8 * dx * dx) - dx * cross * .45)
    }
    g.u[n] = u, g.v[n] = v
  }
}
const gustTime = () => after ? flight.end + after.t : flight.t
const rocketX = () => after ? after.b.x : at(flight.t)[0]
/** The same gusts on the water and the deck, a little ahead of the air above. For the drawing and for the spray. */
const paws = new Float32Array(12)
function pawing() {
  paws.fill(0)
  const list = flight.gusts.filter(s => gustTime() < s.g[0] + s.g[1] * 1.3 + 2).slice(-3)
  list.forEach((s, i) => paws.set([s.g[0], s.g[1], Math.sign(s.g[2]) / s.pace, s.g[2] / 34 * mix(.35, 1, ease(330, 70, s.y))], i * 4))
}
function pawAt(x, z) {
  const t = gustTime() + .3, along = (x - rocketX()) * .94 - z * .342; let g = 0
  for (let i = 0; i < 12; i += 4) if (paws[i + 1]) { const q = (t - along * paws[i + 2] - paws[i]) / paws[i + 1]; g += paws[i + 3] * ease(0, .3, q) * ease(1.25, .6, q) }
  return g * Math.exp(-z * z / 48400)
}
let U = 0, V = 0
function air(x, y) {
  const g = grid, fx = clamp((x - g.x0) / g.dx, 0, g.w - .001), fy = clamp((y - g.y0) / g.dy, 0, g.h - .001), i = fx | 0, j = fy | 0, a = fx - i, b = fy - j, n = j * 37 + i
  U = (g.u[n] * (1 - a) + g.u[n + 1] * a) * (1 - b) + (g.u[n + 37] * (1 - a) + g.u[n + 38] * a) * b
  V = (g.v[n] * (1 - a) + g.v[n + 1] * a) * (1 - b) + (g.v[n + 37] * (1 - a) + g.v[n + 38] * a) * b
}

// Soft pieces. kind: 0 steam, 1 smoke and fire, 2 spray, 3 drifting mist, 4 fine spray torn off by the wind
const most = 1500, soft = [], idle = []
function puff(kind, x, y, z, vx, vy, vz, size, grow, life, o = 1, heat = 0) {
  if (soft.length >= most) { if (kind === 3) return; soft.splice(soft.findIndex(p => p.kind !== 3), 1) }
  const p = idle.pop() ?? {}
  p.lift = 0, p.ring = 0
  p.kind = kind, p.x = x, p.y = y, p.z = z, p.vx = vx, p.vy = vy, p.vz = vz, p.size = size, p.grow = grow, p.life = life, p.age = 0, p.o = o, p.heat = heat, p.heat0 = heat, p.cool = rnd(.75, 1.5)
  p.rot = rnd(TAU), p.turn = rnd(-.35, .35), p.tile = (Math.random() * 16) | 0, p.wide = 0
  soft.push(p); return p
}
const under = (x, z) => Math.abs(x) < deck.half && Math.abs(z) < deck.long ? 0 : sea
function movePuffs(dt) {
  let n = 0
  for (const p of soft) {
    p.age += dt
    if (p.ring) p.o *= Math.exp(-dt * 6 * ease(14, 25, Math.hypot(p.x - p.from, p.z))) // what runs ahead of the rest thins out first
    if (p.age > p.life) { idle.push(p); continue }
    air(p.x, p.y)
    const drag = p.kind === 2 ? .55 : p.kind === 3 ? 1.6 : p.kind === 4 ? 2.6 : p.kind === 1 ? 1.1 : 1.5, k = 1 - Math.exp(-drag * dt)
    p.vx += (U * (p.kind === 3 ? .8 : .9) - p.vx) * k, p.vz -= p.vz * k * .9
    if (p.kind === 2) p.vy -= pull * .75 * dt
    else p.vy += ((V + (p.kind === 1 ? 5.5 * Math.min(1, 2.2 - p.age / p.life * 1.6) + p.heat * 12 : p.kind === 0 ? (p.ring ? 6.5 * ease(.12, .5, p.age / p.life) * (1.3 - p.age / p.life) : 1.6 * (1 - p.age / p.life)) + p.heat * 5 : p.kind === 4 ? p.lift : 0)) - p.vy) * k
    p.x += p.vx * dt, p.y += p.vy * dt, p.z += p.vz * dt
    p.size += p.grow * dt, p.grow *= 1 - dt * (p.kind === 0 ? .25 : .55), p.rot += p.turn * dt * (1 + Math.abs(p.vx) * .03)
    if (p.heat) p.heat = p.heat0 * Math.pow(Math.max(0, 1 - p.age / Math.min(p.cool, p.life * .7)), 1.3)
    const g = under(p.x, p.z) + p.size * .22
    if (p.y < g && p.kind !== 3) { p.y = g; if (p.kind === 2) p.life = Math.min(p.life, p.age + .5); if (p.vy < 0) { p.vx += p.vx * .1; p.vy *= -.05 } }
    soft[n++] = p
  }
  soft.length = n
}
function steam(x, n, k = 1, z = 0, y = under(x, z)) { for (let i = 0; i < n; i++) { const a = rnd(TAU), v = rnd(6, 24) * k; puff(0, x + Math.cos(a) * 2, y + 1, z + Math.sin(a) * 2, Math.cos(a) * v, rnd(2, 12) * k, Math.sin(a) * v, rnd(2, 4), rnd(4, 9) * k, rnd(1.6, 3.6), rnd(.35, .7)) } }
function splash(x, v, z = 0) {
  const k = clamp(v / 26, .15, 1.3)
  for (let i = 0; i < 26 * k; i++) { const a = rnd(-1, 1); puff(2, x + a * 3, sea + .5, z + rnd(-3, 3), a * v * .32 + rnd(-2, 2), rnd(.35, 1) * v * 1.05, rnd(-4, 4), rnd(1.2, 3), rnd(2, 6) * k, rnd(1.4, 3), rnd(.4, .85)) }
  for (let i = 0; i < 40 * k; i++) dart(x + rnd(-3, 3), sea + .5, z + rnd(-3, 3), rnd(-.5, .5) * v, rnd(.4, 1.25) * v, rnd(-6, 6), rnd(1.2, 2.6), .10, [.10, .12, .14], 1)
  if (world.time - (splash.last ?? -9) > .25) sound.play('splash', clamp(k * .9, .2, 1), rnd(.85, 1.1), x), splash.last = world.time
}
// Sharp things: sparks and drops
const darts = []
function dart(x, y, z, vx, vy, vz, life, w, c, heavy = 1) { if (darts.length < 1200) darts.push({ x, y, z, vx, vy, vz, life, age: 0, w, c, heavy }) }
function sparks(x, y, n, push = 0) { for (let i = 0; i < n; i++) dart(x, y + .2, rnd(-3, 3), push + rnd(-9, 9), rnd(1, 13), rnd(-7, 7), rnd(.4, 1.3), .06, [5, 2.1, .6]) }
function moveDarts(dt) {
  let n = 0
  for (const p of darts) {
    p.age += dt; if (p.age > p.life) continue
    air(p.x, p.y); p.vx += (U - p.vx) * dt * (p.heavy ? .35 : 1.4), p.vy -= pull * dt * (p.heavy || .12), p.vy *= 1 - dt * .2
    p.x += p.vx * dt, p.y += p.vy * dt, p.z += p.vz * dt
    const g = under(p.x, p.z); if (p.y < g) { if (g === 0 && p.vy < 0 && p.heavy) p.y = g, p.vy *= -.35, p.vx *= .6; else continue }
    darts[n++] = p
  }
  darts.length = n
}
function boom(x, y, b, wet) {
  world.flash = 1, world.fire = { x, y: y + 6, k: 1 }, world.shake = 1
  for (let i = 0; i < 95; i++) { const a = rnd(TAU), e = Math.acos(rnd(-.25, 1)), v = rnd(6, 40); puff(1, x + rnd(-3, 3), y + rnd(1, 5), rnd(-4, 4), Math.cos(a) * Math.sin(e) * v + b.vx * .4, Math.cos(e) * v * 1.15 * rnd(.6, 1.35) + 8, Math.sin(a) * Math.sin(e) * v * .8, rnd(2, 6), rnd(7, 17), rnd(1.8, 5), rnd(.7, 1), rnd(1, 1.45)) }
  for (let i = -4; i <= 6; i++) { const [rx, ry] = place(b, [0, i * 5]); for (let k = 0; k < 6; k++) puff(1, b.x + rx + rnd(-2, 2), Math.max(under(b.x + rx, 0) + 1, b.y + ry), rnd(-2, 2), rnd(-10, 10), rnd(3, 17), rnd(-8, 8), rnd(2, 4), rnd(5, 9), rnd(1.6, 3.6), .9, rnd(.8, 1.2)) }
  for (let i = 0; i < 320; i++) { const a = rnd(TAU), v = 14 + 74 * Math.pow(Math.random(), 1.6); dart(x, y + 2, rnd(-3, 3), Math.cos(a) * v, Math.abs(Math.sin(a)) * v * .95 + 5, rnd(-18, 18), rnd(1, 3.6), rnd(.10, .26), [9, 3.4, .8], .7) }
  if (wet) { splash(x, 38); splash(x + 6, 27); splash(x - 6, 27); steam(x, 40, 1.2) } else { splash(x + b.vx, 30); splash(x + 8, 22) }
  const late = view.D / 343 // the flash first, then the sound
  sound.play('boom', 1, rnd(.92, 1.04), x, calm() ? 0 : late); sound.quake(late)
}

// Mist: always there, thin, and the first thing a hand moves
const mist = []
function moveMist(dt) {
  const want = small ? 46 : 74, wide = view.H * view.aspect
  while (mist.length < want) mist.push({ dead: true, lane: mist.length / want })
  for (const p of mist) {
    const zone = p.x === undefined || p.x < view.cx - wide * .75 || p.x > view.cx + wide * .75 || p.y > view.bottom + view.H * 1.15 || p.y < sea - 6 || p.size > view.H * .42
    if (p.dead || zone && p.o < .02) {
      const low = p.lane < .55
      p.x = view.cx + rnd(-.7, .7) * wide, p.y = low ? sea + rnd(1, 16) + view.H * rnd(0, .07) : view.bottom + view.H * rnd(.12, 1.05), p.z = rnd(-90, 60) * (view.H / 180 + .4), p.vx = 0, p.vy = 0
      p.size = view.H * (low ? rnd(.05, .11) : rnd(.05, .13)), p.o = 0, p.tile = (Math.random() * 16) | 0, p.rot = rnd(TAU), p.dead = false, p.gone = false, p.full = low ? rnd(.10, .24) : rnd(.03, .10), p.wide = rnd(.3, 1.4)
    }
    if (zone) p.gone = true
    p.o = near(p.o, p.gone ? 0 : p.full, p.gone ? 3 : 1.1, dt)
    air(p.x, p.y)
    const k = 1 - Math.exp(-3 * dt), fast = 1 + view.H / 420
    p.vx += (U * fast - p.vx) * k, p.vy += (V * fast - p.vy) * k
    p.x += p.vx * dt, p.y += p.vy * dt, p.rot += dt * .03 * (p.lane - .5)
    p.wide = near(p.wide, .4 + p.lane * .9 + Math.min(2.4, Math.abs(p.vx) * .05), 1.6, dt)
  }
}
/** What the gust lifts: spray off the wave tops, the water on the deck, haze past the lamps, and rain bursting on the rocket. */
let torn = 0, burst = 0
function tear(x, y, z, u, size, grow, life, o, lift = .6) { const p = puff(4, x, y, z, u * rnd(.4, .8), rnd(0, 1.5), rnd(-1, 1), size, grow, life, o); if (p) p.wide = rnd(1.3, 3.4), p.tile = rnd(999), p.lift = lift * rnd(.3, 1.6) }
function lifted(dt) {
  pawing()
  const wide = Math.min(view.H * view.aspect, 420), big = Math.pow(view.H / 110, .6)
  torn += dt * (small ? 1000 : 1150)
  while (torn > 1) {
    torn--
    const z = rnd(-120, view.D * .45), x = view.cx + rnd(-.62, .62) * wide * (1 - z / view.D * .5) + z * .36, g = pawAt(x, z), k = Math.abs(g); if (k < .22 || Math.random() > k) continue
    const wet = under(x, z) < -1, u = g * 34
    if (wet) {
      if (Math.random() < .55) tear(x, sea + rnd(.4, 1.6), z, u, rnd(1, 2.6) * big, rnd(2, 5.5) * big, rnd(.7, 1.9), rnd(.16, .5) * k * (small ? 1.5 : 1), 2.4)
      for (let i = 0; i < 2; i++) dart(x + rnd(-2, 2), sea + rnd(.2, .8), z + rnd(-2, 2), u * rnd(.4, .95), rnd(.5, 6), rnd(-1, 1), rnd(.3, .8), rnd(.03, .07) * big, [.075, .092, .11], .5)
    } else if (Math.random() < .5) dart(x, rnd(.05, .4), z, u * rnd(.5, 1), rnd(.1, 1.2), 0, rnd(.25, .6), .035 * big, [.06, .07, .08], .25)
  }
  const here = barges.at(-1)
  for (const [mx, mz] of masts) { const g = pawAt(here.x + mx, here.z + mz), k = Math.abs(g); if (k > .15 && Math.random() < dt * 60 * k) { const w = Math.sign(g), p = puff(4, here.x + mx + w * rnd(.6, 2.2), 7.4 + rnd(-.45, .5), here.z + mz + rnd(-.6, .6), w * rnd(6, 13), rnd(-.8, .8), 0, rnd(.35, .7), rnd(1, 2.4), rnd(.4, 1), rnd(.05, .15) * k); if (p) p.wide = rnd(1, 2.4), p.lift = rnd(-1.6, 1.4) } }
  // Rain bursts on the side of the rocket the wind comes from, and trails off the other side.
  if (after && (after.b.burst || after.over)) return
  const [bx, by, ba] = after ? [after.b.x - Math.sin(after.b.a) * rocket.centre, after.b.y - Math.cos(after.b.a) * rocket.centre, after.b.a] : at(flight.t)
  air(bx + Math.sin(ba) * 22, by + 22); const u = U, side = Math.sign(u)
  if (Math.abs(u) < 9) return
  burst += dt * Math.abs(u) * (small ? 7 : 11)
  while (burst > 1) {
    burst--
    const h = rnd(3, 46), x = bx + Math.sin(ba) * h, y = by + Math.cos(ba) * h; if (y < .4) continue
    if (Math.random() < .55) dart(x - side * rnd(1.8, 2.3), y, rnd(-1.4, 1.6), -side * rnd(1, 7), rnd(-5, 5), rnd(-4, 7), rnd(.08, .24), rnd(.03, .06), [.17, .2, .235], 0)
    else dart(x + side * rnd(1.2, 2.2), y, rnd(-1.9, 1.9), u * rnd(.35, .8), rnd(-6, 6), rnd(-4, 4), rnd(.2, .5), rnd(.03, .055), [.10, .12, .14], 0)
    if (Math.random() < .16) tear(x + side * 2, y, rnd(-1, 1), u, rnd(.5, 1.1), rnd(2, 4), rnd(.3, .6), rnd(.15, .4), 0)
  }
}
// Rain: a few thousand drops around the flight. In still air they fall. In a gust they fly.
let drops, aside, rainWas = [0, 0]
function moveRain(dt) {
  const n = small ? 5200 : 6800, wide = view.H * view.aspect * 1.1, low = view.bottom, high = view.H * 1.06
  drops ??= new Float32Array(n * 7), aside ??= new Float32Array(n)
  const body = !after ? at(flight.t) : after.b.burst ? null : [after.b.x - Math.sin(after.b.a) * rocket.centre, after.b.y - Math.cos(after.b.a) * rocket.centre, after.b.a], lean = body ? Math.tan(clamp(body[2], -1.2, 1.2)) : 0
  const fast = Math.pow(Math.max(1, view.H / 150), .72), moving = Math.abs(view.H - rainWas[0]) + Math.abs(view.cx - rainWas[1]) > view.H * dt * .02
  rainWas = [view.H, view.cx]
  for (let i = 0; i < n; i++) {
    const k = i * 7
    let x = drops[k], y = drops[k + 1]
    if (!drops[k + 6] || x < view.cx - wide / 2 || x > view.cx + wide / 2 || y < low || y > low + high) {
      if (drops[k + 6]) { // back in at the side it left, or anywhere if the picture has closed in
        x += x < view.cx - wide / 2 ? wide : x > view.cx + wide / 2 ? -wide : 0; y += y < low ? high : y > low + high ? -high : 0
        if (moving || Math.abs(x - view.cx) > wide / 2 || y < low || y > low + high) x = view.cx + rnd(-.5, .5) * wide, y = low + rnd(high)
      } else x = view.cx + rnd(-.5, .5) * wide, y = low + rnd(high)
      drops[k + 2] = rnd(-70, 70) * (.5 + view.H / 300), drops[k + 5] = 0, drops[k + 6] = rnd(.5, 1.25)
    }
    air(x, y)
    const m = drops[k + 6], r = 1 - Math.exp(-(2.6 + 13 * (1.3 - m)) * dt), eager = 1.22 - .34 * m // big drops are slow to start and slow to stop
    aside[i] = 0
    if (body && y > body[1] - 2 && y < body[1] + 49 && Math.abs(U) > 5) {
      const z = drops[k + 2], dx = x - body[0] - (y - body[1]) * lean, q = dx * dx + z * z, down = dx * Math.sign(U)
      if (q < 900) { // air parts before a round body, runs faster past its sides and tumbles behind it
        const f = 9 / Math.max(q, 9) / Math.max(q, 9)
        aside[i] = -U * 2 * dx * z * f; const u = U * (1 - (dx * dx - z * z) * f)
        if (down > 0 && Math.abs(z) < 6) { const w = ease(30, 4, down) * ease(6, 2, Math.abs(z)); U = u * (1 - .55 * w); V += Math.sin(down * .55 - world.time * 13 + y * .35) * Math.abs(U) * .42 * w } else U = u
        drops[k + 2] += aside[i] * dt
      }
    }
    drops[k + 3] += (U * fast * eager - drops[k + 3]) * r; drops[k + 4] += ((V - 7.5 * m) * fast - drops[k + 4]) * r
    drops[k] = x + drops[k + 3] * dt, drops[k + 1] = y + drops[k + 4] * dt, drops[k + 5] = Math.min(1, drops[k + 5] + dt * 5)
  }
}
