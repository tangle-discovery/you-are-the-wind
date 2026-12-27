// ---------- the barge and the rocket, in metres ----------
// Materials: 0 painted tank, 1 black, 2 engine metal, 3 deck, 4 hull, 5 grey steel, 6 white lamp, 7 leg, 8 titanium fin, 9 red lamp, 10 container
function mesher() {
  const v = [], ix = []
  const put = (p, n, m) => { v.push(p[0], p[1], p[2], n[0], n[1], n[2], m); return v.length / 7 - 1 }
  const face = (a, b, c, d, n, m) => { const i = put(a, n, m); put(b, n, m); put(c, n, m); put(d, n, m); ix.push(i, i + 1, i + 2, i, i + 2, i + 3) }
  const self = {
    box(x0, y0, z0, x1, y1, z1, m) {
      face([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], m); face([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], m)
      face([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], m); face([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], m)
      face([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], m); face([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], m)
      return self
    },
    // a round piece along y: rings of [height, radius]
    round(rings, m, { sides = 40, x = 0, z = 0, cap = false } = {}) {
      for (let k = 0; k + 1 < rings.length; k++) {
        const [y0, r0] = rings[k], [y1, r1] = rings[k + 1], slope = (r0 - r1) / (Math.hypot(y1 - y0, r0 - r1) || 1), up = Math.sqrt(1 - slope * slope)
        for (let i = 0; i <= sides; i++) {
          const a = i / sides * TAU, c = Math.cos(a), s = Math.sin(a), n = [c * up, slope, s * up]
          const at = put([x + c * r0, y0, z + s * r0], n, m); put([x + c * r1, y1, z + s * r1], n, m)
          if (i < sides) ix.push(at, at + 1, at + 3, at, at + 3, at + 2)
        }
      }
      if (cap) { const [y, r] = rings[rings.length - 1], mid = put([x, y, z], [0, 1, 0], m); for (let i = 0; i <= sides; i++) { const a = i / sides * TAU, at = put([x + Math.cos(a) * r, y, z + Math.sin(a) * r], [0, 1, 0], m); if (i) ix.push(mid, at, at - 1) } }
      return self
    },
    // a bar from a to b with a square or flat section
    bar(a, b, w, h, m) {
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), f = d.map(k => k / l)
      let u = Math.abs(f[1]) > .95 ? [1, 0, 0] : [0, 1, 0]
      let r = [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]]; const rl = Math.hypot(...r); r = r.map(k => k / rl)
      u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]]
      const q = (p, i, j) => [0, 1, 2].map(k => p[k] + r[k] * i * w / 2 + u[k] * j * h / 2), neg = k => -k
      face(q(a, -1, 1), q(b, -1, 1), q(b, 1, 1), q(a, 1, 1), u, m); face(q(a, 1, -1), q(b, 1, -1), q(b, -1, -1), q(a, -1, -1), u.map(neg), m)
      face(q(a, 1, 1), q(b, 1, 1), q(b, 1, -1), q(a, 1, -1), r, m); face(q(a, -1, -1), q(b, -1, -1), q(b, -1, 1), q(a, -1, 1), r.map(neg), m)
      face(q(b, -1, -1), q(b, 1, -1), q(b, 1, 1), q(b, -1, 1), f, m); face(q(a, 1, -1), q(a, -1, -1), q(a, -1, 1), q(a, 1, 1), f.map(neg), m)
      return self
    },
    done() { const b = buffer(new Float32Array(v)), i = buffer(new Uint32Array(ix), gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER); return { vao: shape([[0, b, 3, 7, 0], [1, b, 3, 7, 3], [2, b, 1, 7, 6]], i), n: ix.length } },
  }
  return self
}
const deck = { half: 26, long: 45.5, high: 6, ring: 14 }, sea = -deck.high
const masts = [[-24, -36], [24, -36], [-24, 36], [24, 36]]
const rocket = { centre: 15, radius: 1.83, top: 46.5, foot: 9 }
let meshes
function buildMeshes() {
  // The barge: a cargo barge with wings, blast walls round its machines, thrusters at the corners.
  const b = mesher(), { half: w, long: l } = deck
  b.box(-w, -1.1, -l, w, 0, l, 3)
  b.box(-16.5, -9, -l + 1, 16.5, -1.1, l - 1, 4)
  for (let z = -40; z <= 40; z += 10) for (const s of [-1, 1]) b.bar([s * 25, -1.1, z], [s * 16.5, -4.6, z], .5, .5, 5)
  for (const s of [-1]) { // machines at the far end, behind a wall
    b.box(-14, 0, s * 38 - .3, 14, 4.2, s * 38 + .3, 5)
    b.box(-13, 0, s * 42 - 2.4, -1, 2.7, s * 42 + 2.4, 10); b.box(1, 0, s * 42 - 2.4, 8, 2.7, s * 42 + 2.4, 10); b.box(9.4, 0, s * 42 - 1.6, 13, 3.8, s * 42 + 1.6, 5)
    for (let x = -13; x <= 13; x += 2.6) b.box(x - .12, 0, s * 38 - s * .3 - .5, x + .12, 4.2, s * 38 - s * .3 + .5, 5)
    b.round([[2.7, .9], [3.6, .9], [3.9, .5]], 5, { sides: 14, x: -6, z: s * 42, cap: true })
    b.round([[2.7, .05], [9.5, .04]], 5, { sides: 5, x: 11, z: s * 41 })
    for (const x of [-23.5, 23.5]) b.box(x - 1.5, -1.1, s * 42 - 1.6, x + 1.5, 1.9, s * 42 + 1.6, 5), b.round([[-7.5, .75], [1.9, .75]], 5, { sides: 12, x, z: s * 45.6 })
  }
  for (const x of [-23.5, 23.5]) b.box(x - 1.5, -1.1, 40.4, x + 1.5, 1.7, 43.6, 5), b.round([[-7.5, .75], [1.7, .75]], 5, { sides: 12, x, z: 45.6 })
  for (let x = -18; x <= 18; x += 6) b.round([[0, .22], [.7, .22], [.75, .34], [.85, .34]], 5, { sides: 8, x, z: 44.4, cap: true })
  for (const [x, z] of masts) { b.round([[0, .16], [7.6, .1]], 5, { sides: 8, x, z }); b.box(x - .75, 7.3, z - .28, x + .75, 7.9, z + .28, 6) }
  for (const [x, z] of [[-25.7, -45], [25.7, -45], [-25.7, 45], [25.7, 45], [-25.7, 0], [25.7, 0]]) b.box(x - .16, 0, z - .16, x + .16, .5, z + .16, 9)
  for (const s of [-1, 1]) for (let z = -34; z <= 34; z += 4) b.box(s * 25.6 - .05, 0, z - .05, s * 25.6 + .05, 1, z + .05, 5) // rail posts, folded wires
  for (const s of [-1, 1]) b.bar([s * 25.6, .95, -34], [s * 25.6, .95, 34], .05, .05, 5)
  // tyres and rubbing strakes on the hull
  for (let z = -36; z <= 36; z += 9) for (const s of [-1, 1]) b.box(s * 16.5 - .5, -5.4, z - .8, s * 16.5 + .5, -3.4, z + .8, 1)

  // The rocket's first stage, feet at 0.
  const R = rocket.radius, t = mesher()
  t.round([[2.9, R * 1.02], [4.8, R * 1.02]], 1)
  t.round([[4.8, R], [39, R]], 0, { sides: 56 })
  t.round([[39, R], [46.2, R], [46.5, R * .97]], 1, { sides: 56, cap: true })
  t.round([[2.9, 0.02], [2.9, R * 1.02]], 1)
  for (const [y, h] of [[4.8, .16], [19.6, .1], [22.4, .1], [38.9, .16]]) t.round([[y, R + .035], [y + h, R + .035]], 1, { sides: 56 })
  t.box(-.3, 5, R - .05, .3, 39, R + .2, 0).box(-.18, 39, R - .05, .18, 45, R + .16, 1) // the cable duct
  for (const a of [.8, 2.4, 3.9, 5.5]) t.round([[6 + a, .05], [38, .05]], 0, { sides: 6, x: Math.cos(a) * (R + .06), z: Math.sin(a) * (R + .06) })
  for (const s of [-1, 1]) t.box(s * (R + .12) - .22, 41.4, -.5, s * (R + .12) + .22, 42.6, .5, 5) // cold gas pods
  const bell = (x, z) => t.round([[1.55, .47], [2.0, .43], [2.5, .3], [2.9, .16], [3.1, .2]], 2, { sides: 18, x, z })
  bell(0, 0); for (let i = 0; i < 8; i++) bell(Math.cos(i * TAU / 8) * 1.28, Math.sin(i * TAU / 8) * 1.28)

  // A leg, hinged at 0: folded it lies up the tank along y. Out, it turns away by 123 degrees.
  const g = mesher(), long = 8.5
  g.bar([0, 0, 0], [.1, long * .55, 0], 1.7, .34, 7).bar([.1, long * .55, 0], [.16, long, 0], 1.15, .3, 7)
  g.bar([-.2, long - .1, 0], [.9, long - .05, 0], 1.0, 1.3, 1)
  const strut = mesher(); strut.round([[0, .2], [.34, .2], [.34, .15], [.67, .15], [.67, .1], [1, .1]], 5, { sides: 10 })
  // A grid fin, flat in x and y with its hinge at 0.
  const f = mesher(), wide = 1.25, tall = 2.3
  for (const s of [-1, 1]) f.box(s * wide - .05, .25, -.16, s * wide + .05, tall, .16, 8)
  f.box(-wide, .22, -.16, wide, .34, .16, 8).box(-wide, tall - .1, -.16, wide, tall, .16, 8).box(-.14, -.1, -.14, .14, .3, .14, 5)
  for (let i = -5; i <= 9; i++) for (const s of [-1, 1]) { // the lattice
    let x0 = -wide, y0 = .3 + (i + .5) * .42, x1 = wide, y1 = y0 + s * 2 * wide * .84
    const cut = y => clamp(y, .3, tall - .05), k = (x1 - x0) / (y1 - y0), a = cut(y0), b2 = cut(y1)
    x0 += (a - y0) * k; x1 += (b2 - y1) * k
    if (Math.abs(a - b2) > .05) f.bar([x0, a, 0], [x1, b2, 0], .3, .045, 8)
  }
  meshes = { barge: b.done(), tank: t.done(), leg: g.done(), strut: strut.done(), fin: f.done() }
}
