// ---------- the hand ----------
let hand = null, touched = false, pushed = 0, pushAt = 0, idleFor = 0, tried = 0
const refer = () => Math.min(innerWidth * .86, 760) // one hand's width of travel, on a phone and on a desk
const flying = () => !after && flight.t < flight.end
function begin(px, py, ghost = false) {
  const [x, y] = toWorld(px, py)
  hand = { px, py, x, y, ghost, at: performance.now(), trail: [], from: px, top: 0, y0: py, base: null, turned: px }
}
function move(px, py, now = performance.now()) {
  const h = hand; if (!h) return
  const dt = Math.max(4, now - h.at) / 1000, dx = px - h.px, dy = py - h.py
  h.trail.push([now, px, py]); while (h.trail.length > 2 && now - h.trail[0][0] > 90) h.trail.shift()
  const [t0, x0, y0] = h.trail[0], over = Math.max(.016, (now - t0) / 1000), vx = (px - x0) / over, vy = (py - y0) / over
  const [x, y] = toWorld(px, py), m = view.H / innerHeight
  stir(h.x, h.y, x, y, vx * m, -vy * m)
  h.vx = vx, h.px = px, h.py = py, h.x = x, h.y = y, h.at = now
  // A turn back is a new stroke
  if (Math.abs(px - h.from) > Math.abs(h.turned - h.from)) h.turned = px
  if (Math.sign(dx) && Math.sign(dx) !== Math.sign(h.turned - h.from) && Math.abs(px - h.turned) > refer() * .06) { h.from = h.turned, h.turned = px, h.top = 0, h.base = null, h.y0 = py }
  const speed = Math.abs(vx) / refer(), length = Math.abs(px - h.from) / refer()
  h.top = Math.max(h.top * Math.exp(-dt * 1.5), speed)
  if (length > .05 && speed > .12) blow(h, { height: toWorld(px, (h.y0 + py) / 2)[1] - 12, speed: h.top, length, side: Math.sign(px - h.from) }, x)
}
const end = () => { hand = null }
/** A stroke becomes a gust. Until it arrives, the same stroke can still make it harder and longer. */
function blow(h, stroke, x) {
  if (!flying()) return
  const now = flight.t
  if (h.base && h.flight === flight && h.gust && h.gust[0] <= now) { if (stroke.length < h.used + .4) return; h.base = null, h.from = h.px, h.turned = h.px; return } // it has arrived: what follows is a new gust
  if (!h.base || h.flight !== flight) h.base = flight.wind, h.flight = flight
  const wind = windWith(stroke, rules.fly(h.base).path, rules.step, now, h.base)
  if (!wind) return
  h.gust = wind.at(-1), h.used = stroke.length
  flight.mine ||= !h.ghost
  blowInto(wind, x)
}
/** Air pushed along the way of the finger: it whirls, and carries drops and mist with it. */
function stir(x0, y0, x1, y1, vx, vy) {
  const far = Math.hypot(x1 - x0, y1 - y0), r = Math.max(9, view.H * .062), n = clamp(Math.ceil(far / (r * .55)), 1, 12), fast = 1 + view.H / 260, cap = 46 * fast, v = Math.hypot(vx, vy), k = v > cap ? cap / v : 1
  vx *= k, vy *= k
  if (far < view.H * .002) return
  for (let i = 1; i <= n; i++) {
    const x = mix(x0, x1, i / n), y = mix(y0, y1, i / n)
    hands.push({ x: x - vx * rnd(.10), y: y + r * rnd(-.5, .5), vx: vx * rnd(.7, 1.12), vy, r: r * rnd(.8, 1.35), k: .9, age: 0, bow: Math.sign(vx) * Math.min(1, Math.abs(vx) / 30) })
    for (let q = 0; q < (small ? 5 : 8); q++) { const a = rnd(TAU), s = r * Math.sqrt(Math.random()) * 1.1; dart(x + Math.cos(a) * s - vx * rnd(-.05, .32) * Math.random(), y + Math.sin(a) * s * 1.3, rnd(-25, 25), vx * rnd(.35, 1.1), vy * rnd(.5, 1.05) + rnd(-3, 3), 0, rnd(.5, 1.25), view.H * rnd(.00055, .0011), [.10, .125, .15], 0) }
  }
  while (hands.length > 34) hands.shift()
  pushed = Math.max(pushed, clamp(v / (cap * .8))), pushAt = x1
}
const onHand = (types, hear) => types.split(' ').forEach(t => canvas.addEventListener(t, hear))
onHand('pointerdown', e => { if (hand && !hand.ghost) return; touched = true, idleFor = 0; begin(e.clientX, e.clientY); hand.id = e.pointerId; try { canvas.setPointerCapture(e.pointerId) } catch {} sound.open(); const [x, y] = [hand.x, hand.y]; for (let i = 0; i < 26; i++) { const a = rnd(TAU), v = view.H * rnd(.05, .16); dart(x, y, rnd(-10, 10), Math.cos(a) * v, Math.sin(a) * v, 0, rnd(.3, .7), view.H * .0008, [.10, .125, .15], 0) } })
onHand('pointermove', e => { if (!hand || hand.ghost || hand.id !== e.pointerId) return; for (const c of e.getCoalescedEvents?.().slice(-4) ?? [e]) move(c.clientX, c.clientY, c.timeStamp || performance.now()); if (!hand.trail.length) move(e.clientX, e.clientY) })
onHand('pointerup pointercancel', e => { if (hand && hand.id === e.pointerId) end(); sound.open() })
addEventListener('keydown', e => { // the arrows blow too
  const side = e.key === 'ArrowLeft' || e.key === 'a' ? -1 : e.key === 'ArrowRight' || e.key === 'd' ? 1 : 0
  if (!side || e.repeat) return
  e.preventDefault(), touched = true, sound.open()
  const y = flying() ? at(flight.t)[1] + 22 : 30, w = refer()
  strokes.push({ x: innerWidth / 2 - side * w * .45, dx: side * w * .85, y: innerHeight * (1 - (y - view.bottom) / view.H), t: 0, long: .34 })
})
const strokes = [] // strokes drawn by nobody's finger: the keys and the hint
function strokesOn(dt) {
  const s = strokes[0]; if (!s) return
  if (!s.on) { if (hand && !hand.ghost) { strokes.length = 0; return } begin(s.x, s.y, !!s.ghost); s.on = true, s.at = hand.at }
  if (!hand) { strokes.shift(); return }
  s.t += dt; const u = clamp(s.t / s.long), v = u * u * (3 - 2 * u) * .35 + u * .65
  move(s.x + s.dx * v, s.y + Math.sin(u * 3.1) * -innerHeight * .012, s.at + s.t * 1000)
  if (u >= 1) end(), strokes.shift()
}

// ---------- one moment after another ----------
let slow = 1, puffed = 0, thumped = 0, smokeAt = 0
const nextAfter = () => after.lands ? (after.near ? 4.6 : 3.4) : after.blown ? after.blown + 4.6 : 99
function live(dt) {
  world.time += dt
  if (!after) {
    flight.t += dt
    for (const g of flight.gusts) if (flight.t > g.g[0]) g.passed = 1
    if (flight.t >= flight.end) flight.t = flight.end, touchdown()
  } else {
    stepAfter(dt)
    if (after.t > nextAfter()) next()
  }
  engine(dt), burning(dt)
  world.shake *= Math.exp(-dt * 2.6), world.flash *= Math.exp(-dt * 5)
  if (world.fire) { const f = world.fire; if (f.gone) world.fire = null; else f.k *= Math.exp(-dt * (f.k > .35 ? 1.5 : .35)), f.y += dt * 5 * f.k }
  for (let i = hands.length - 1; i >= 0; i--) { const h = hands[i]; h.age += dt; h.x += h.vx * dt * .55, h.y += h.vy * dt * .55, h.k = .9 * Math.exp(-h.age * 1.9), h.vx *= 1 - dt * .8, h.vy *= 1 - dt * .8, h.r += dt * h.r * .35; if (h.age > 2.2) hands.splice(i, 1) }
  weather(), lifted(dt), movePuffs(dt), moveDarts(dt), moveMist(dt), moveRain(dt)
  // What is loud enough to be seen makes the camera close its eye a little
  const bright = flame.th * Math.pow(112 / view.H, 1.1) * .95 + (world.fire ? world.fire.k * 1.7 : 0) + world.flash * 2.2, goal = 1.35 / (1 + bright)
  view.ev = near(view.ev, goal, goal < view.ev ? 7 : 1.6, dt)
}
function next() {
  if (flight.mine) tried++
  startFlight({}), thumped = 0
  ghosted = false
}
/** The engine as rocket.js has it, and what its jet does to the deck, the sea and the air. */
let spinWas = 0
function engine(dt) {
  const f = flame, wind = rules.push(flight.wind, after ? flight.end + after.t : flight.t)
  let x, y, a, th, vx
  if (after) {
    const b = after.b, on = !b.burst && after.engine > 0
    a = b.a; [x, y] = [b.x - Math.sin(a) * rocket.centre, b.y - Math.cos(a) * rocket.centre]; vx = b.vx
    th = on ? (after.over ? .42 : clamp(after.engine / .22) * .38) : 0
  } else { const p = at(flight.t); [x, y, a] = p; th = p[3] / 26; [vx] = speedAt(flight.t); const cx = x, cy = y + rocket.centre; x = cx - Math.sin(a) * rocket.centre, y = cy - Math.cos(a) * rocket.centre
    const [, , w] = speedAt(flight.t), jerk = clamp((w - spinWas) / Math.max(dt, .004) * .02, -.4, .4); spinWas = w
    for (let i = 0; i < 4; i++) fins[i] = near(fins[i], jerk * (i % 2 ? 1 : -1) + Math.sin(world.time * 9 + i * 2) * .03, 12, dt)
    // Cold gas at the top when it has to turn quickly
    if (Math.abs(w) > .09 && Math.random() < dt * 60 * Math.min(1, Math.abs(w) * 4)) { const s = Math.sign(w), h = 42, p = puff(4, x + Math.sin(a) * h - s * 3, y + Math.cos(a) * h + rnd(-.3, .3), rnd(-.4, .4), vx - s * rnd(20, 40), rnd(-2, 2), rnd(-2, 2), .5, rnd(3, 6), rnd(.2, .4), rnd(.3, .5)); if (p) p.wide = rnd(1, 2) }
    legs = clamp(legs + (y < 135 ? dt / 1.7 : 0)); if (legs >= 1 && legsWas < 1) sound.play('clang', .3, 1.5, x); legsWas = legs
  }
  const lit = th > .02
  f.th = near(f.th, th, lit ? 14 : 24, dt); if (f.th < .012) f.th = 0
  f.power = (6 + .5 * Math.sin(world.time * 53)) * (1 + 2.2 * Math.exp(-(after ? 9 : flight.t) * 3))
  f.axis = [-Math.sin(a), -Math.cos(a), 0], f.nozzle = [x + Math.sin(a) * 1.6, y + Math.cos(a) * 1.6, 0]
  f.long = 13 + 27 * f.th, f.bend = clamp(wind * 1.0 - vx * .5, -40, 40)
  f.floor = Math.abs(x) < deck.half ? 0 : sea
  const high = f.nozzle[1] - f.floor
  f.near = f.th > 0 ? ease(f.long * 1.05, f.long * .3, high) : 0
  if (!f.th) return
  // Steam and spray torn off the wet deck and the sea
  const wide = f.long * 1.7, close = ease(wide, 3, high)
  // The jet lands where the flame bends to. It runs out along the deck first, low and ragged, and only then rolls up.
  const drop = high / Math.max(.3, -f.axis[1]), hitX = clamp(f.nozzle[0] + f.axis[0] * drop + f.bend * drop * drop * .00034, x - 16, x + 16)
  if (close > .015) puffed += dt * (.5 + close * .5) * f.th * (small ? 100 : 165)
  while (puffed > 1) {
    puffed--
    const b = rnd(TAU), v = rnd(16, 40) * (.5 + close * .55), r = rnd(1, 5) + rnd(9) * (1 - close), px = hitX + Math.cos(b) * r, pz = Math.sin(b) * r, wet = under(px + Math.cos(b) * 14, pz + Math.sin(b) * 14) < -1
    const p = puff(0, px, f.floor + rnd(.1, .7), pz, Math.cos(b) * v, rnd(0, .8), Math.sin(b) * v, rnd(.5, 1.3) + close * .5, rnd(3, 7) + close * 3, rnd(1.1, 3) * clamp(20 / v, .4, 1), rnd(.16, .40) * ease(-.05, .5, close))
    if (p) p.ring = 1, p.from = hitX, p.wide = rnd(.7, 1.6)
    if (wet && Math.random() < .5) dart(px + Math.cos(b) * 12, sea + .4, pz + Math.sin(b) * 12, Math.cos(b) * v * .9, rnd(2, 12), Math.sin(b) * v * .7, rnd(.6, 1.4), .07, [.1, .12, .14], 1)
  }
  if (close > .5 && Math.random() < dt * 40) sparks(x + rnd(-2, 2), f.floor, 1, rnd(-9, 9))
}
function burning(dt) {
  smokeAt += dt
  const go = smokeAt > .055; if (go) smokeAt = 0
  const list = after ? after.bits : []
  if (go) for (const p of list) if (p.burning > .08) {
    const l = rnd(-.45, .45) * (p.to - p.from), x = p.x + Math.sin(p.a) * l, y = p.y + Math.cos(p.a) * l
    if (y > sea - 1.5) puff(1, x, Math.max(y, sea + .5), p.z + rnd(-1, 1), p.vx * .4 + rnd(-1, 1), rnd(1, 4), rnd(-1, 1), rnd(1.2, 2.4), rnd(1.6, 3.4), rnd(1.5, 3.2), .8, rnd(.7, 1.15) * p.burning)
    if (y < sea + 2 && Math.random() < .4) puff(0, x, sea + 1, p.z, rnd(-2, 2), rnd(3, 7), 0, rnd(1.5, 3), rnd(3, 6), rnd(1.5, 3), .4)
  }
  if (go && after?.at && after.t - after.blown < 9) puff(1, after.at[0] + rnd(-7, 7), under(after.at[0], 0) + 1, rnd(-5, 5), rnd(-1, 1), rnd(2, 5), 0, rnd(1.5, 3), rnd(2.5, 4.5), rnd(1.8, 3.8), .8, rnd(.7, 1.1))
  for (const b of barges) if (b !== barges.at(-1) && b.fire) {
    b.fire.k = Math.max(.12, b.fire.k - dt * .02)
    if (Math.random() < dt * 9 * b.fire.k) puff(1, b.x + b.fire.x + rnd(-6, 6), sea + 4, b.z + rnd(-5, 5), rnd(-1, 1), rnd(3, 6), 0, rnd(3, 5), rnd(3, 5), rnd(2.5, 5), .7, rnd(.6, 1) * b.fire.k)
    for (const w of b.wreck) { w.y = near(w.y, w.wet ? sea - .8 : w.y, .3, dt) }
  }
  if (after?.lands && after.engine <= 0 && Math.random() < dt * 7 * Math.max(0, 1 - after.t / 5)) puff(0, after.b.x + rnd(-2, 2), rnd(2, 5), 2, rnd(-3, 3), rnd(1, 4), rnd(0, 3), 1.2, rnd(2, 4), rnd(1.5, 3), .22)
}
// Nobody has touched it: a light stroke shows how, and it is a true one
let ghosted = false
function hint() {
  if (touched && tried + 1 >= flights - ghostFrom || ghosted || !flying() || hand) return
  if (!touched && flights === 1 && flight.t > 3.4) { ghosted = true; const y = at(flight.t)[1] - 60; stroke(y, .9, 1) }
  else if (!touched && flights > 1 && flight.end - flight.t < 3.7) { ghosted = true; stroke(at(flight.t)[1] - 2, .36, flights % 2 ? 1 : -1) }
}
let ghostFrom = 0
function stroke(y, long, side) { const w = refer(); strokes.push({ ghost: true, x: innerWidth / 2 - side * w * .48, dx: side * w * .92, y: innerHeight * (1 - (y - view.bottom) / view.H), t: 0, long }) }

let last = 0, spent = [], still = 0
const hasSize = () => innerWidth > 0 && innerHeight > 0
function tick(now) {
  requestAnimationFrame(tick)
  const real = Math.min(.05, (now - (last || now)) / 1000); last = now
  if (!hasSize()) return // folded away: nothing to show, and no shape to reckon with
  pace(real), step(real), draw()
}
function step(real) {
  // The last instant before the feet touch, and the first of the fire, last a little longer.
  let goal = 1
  if (!calm()) {
    if (!after && flight.end - flight.t < .55 && flight.wind.length) goal = .5
    else if (after && !after.lands && !after.blown && after.t < 6) goal = after.over ? .9 : .82
    else if (after?.blown && after.t - after.blown < .5) goal = .34
    else if (after?.near && after.t < 1.6) goal = .7
  }
  slow = near(slow, goal, goal < slow ? 12 : 3, real)
  strokesOn(real), hint()
  let left = real * slow
  while (left > 1e-5) { const h = Math.min(left, 1 / 40); live(h); left -= h }
  look(real * (slow < .6 ? slow + .2 : 1))
  if (flight.t > 1.5 && thumped !== flight.id) thumped = flight.id, sound.thump()
  pushed *= Math.exp(-real * 2.4)
  const near2 = after ? 0 : Math.abs(rules.push(flight.wind, flight.t)) / 36
  sound.frame(real, Math.max(pushed, near2 * .9), clamp((pushAt - view.cx) / (view.H * view.aspect * .5), -1, 1))
}
/** Keeps sixty pictures a second: fewer points when the machine cannot follow. */
function pace(real) {
  if (!real || real > .049) return
  spent.push(real); if (spent.length < 50) return
  const mid = spent.sort((a, b) => a - b)[25]; spent = []
  if (mid > .0205 && scale > .36) scale *= .8
  else if (mid < .0172 && scale < 1 && ++still > 8) scale = Math.min(1, scale * 1.1), still = 0
}
async function start() {
  if (!gl) return document.body.classList.add('plain')
  while (!hasSize()) await new Promise(requestAnimationFrame) // a frame may have no size yet while its page opens
  small = Math.min(innerWidth, innerHeight) < 560
  startFlight()
  await setup()
  while (!hasSize()) await new Promise(requestAnimationFrame)
  look(.001), view.H = 700
  for (let i = 0; i < 60; i++) weather(), moveMist(.05), moveRain(.05), look(.05) // the air is already moving when it opens
  if (!self.byHand) requestAnimationFrame(tick)
  self.ready = true
}
start()
