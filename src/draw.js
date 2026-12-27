// ---------- where we stand and what gives light ----------
const AZ = .349
let small = Math.min(innerWidth, innerHeight) < 560
const right0 = [Math.cos(AZ), -Math.sin(AZ)], ahead0 = [-Math.sin(AZ), -Math.cos(AZ)]
const view = { H: 640, D: 990, cx: -14, fz: 0, bottom: -77, az: AZ, aspect: 1.7, ev: 1, cam: [0, 0, 0], F: [0, 0, -1], R: [1, 0, 0], quick: 9, lens: [1, 1, 0, 0] }
const S = {} // drawing surfaces
let scale = 1, lights = [], P = {}, noiseTex, noise3, puffTex, skyTex, tri, grids, quads = {}, waveSets, blooms = []
const flame = { on: 0, th: 0, nozzle: [0, 0, 0], axis: [0, -1, 0], long: 20, bend: 0, floor: 0, near: 0 }

function look(dt) {
  view.aspect = innerWidth / innerHeight
  const least = Math.max(102, 94 / view.aspect), b = after?.b
  let H, cx = 0, quick = view.quick = near(view.quick, 4.5, 2.6, dt)
  if (!after) { const [x, y] = at(flight.t); H = Math.max(least, (y + 74) / .87, (Math.abs(x) + 34) / view.aspect * 1.6); cx = x * .45 }
  else if (after.lands) H = least * .97, cx = b.x * .4, quick = 1.1
  else { H = Math.max(least * (after.blown ? 1.32 : 1.08), 0); cx = clamp((after.at ? after.at[0] : b.x) * .6, -60, 60); quick = 1.5; H = Math.max(H, (Math.abs(cx - b.x) + 40) * 2 / view.aspect) }
  view.H = near(view.H, H, quick, dt), view.cx = near(view.cx, cx, quick * .8, dt), view.fz = near(view.fz, 0, quick * .8, dt)
  view.D = view.H * 1.55, view.bottom = -(13 + view.H * .1)
  const still = calm(), t = world.time, sh = still ? 0 : world.shake * view.H * .010, sway = still ? 0 : view.H * .0022
  view.az = AZ + (still ? 0 : Math.sin(t * .07) * .05)
  const camY = 12 + view.H * .07, s = Math.sin(view.az), c = Math.cos(view.az), dx = Math.sin(t * .8) * sway + Math.sin(t * 47) * sh, dy = Math.sin(t * .63 + 1) * sway + Math.sin(t * 53 + 2) * sh
  view.F = [-s, 0, -c], view.R = [c, 0, -s], view.cam = [view.cx + view.D * s + c * dx, camY + dy, view.fz + view.D * c - s * dx]
  const lx = .5 / 1.55 * view.aspect, ly = .5 / 1.55, sf = (view.bottom + view.H / 2 - camY) / view.D
  view.lens = [lx, ly, sf, 0]
  const [ex, ey, ez] = view.cam, F = view.F, R = view.R, n = 5, f = 14000, A = (f + n) / (f - n), B = -2 * f * n / (f - n)
  const dr = -(R[0] * ex + R[2] * ez), df = -(F[0] * ex + F[2] * ez)
  view.VP = new Float32Array([R[0] / lx, -sf * F[0] / ly, A * F[0], F[0], 0, 1 / ly, 0, 0, R[2] / lx, -sf * F[2] / ly, A * F[2], F[2], dr / lx, (-ey - sf * df) / ly, A * df + B, df])
}
/** From the picture to the plane the rocket flies in, and back. */
const toWorld = (px, py) => { const n = px / innerWidth * 2 - 1, m = 1 - py / innerHeight * 2, d = [view.F[0] + view.R[0] * n * view.lens[0], m * view.lens[1] + view.lens[2], view.F[2] + view.R[2] * n * view.lens[0]], t = (view.fz - view.cam[2]) / d[2]; return [view.cam[0] + d[0] * t, view.cam[1] + d[1] * t] }
const toScreen = (x, y, z = 0) => { const v = view.VP, w = v[3] * x + v[11] * z + v[15]; return [(v[0] * x + v[8] * z + v[12]) / w, (v[1] * x + v[5] * y + v[9] * z + v[13]) / w, w] }

/** The next barge is nearer and to the right. All that happened stays where it was, further off now. */
function stepAside() {
  const go = clamp(view.H * view.aspect * 1.5, 150, 520), off = [ahead0[0] * 620 - right0[0] * go, ahead0[1] * 620 - right0[1] * go]
  const last = barges.at(-2)
  if (after) { last.wreck = after.blown ? after.bits : []; last.stands = after.blown ? null : after.b; last.leg = after.leg; if (after.at) last.fire = { x: after.at[0], y: after.at[1], k: 1 } }
  for (const b of barges) if (b !== barges.at(-1)) b.x += off[0], b.z += off[1]
  for (const p of soft) p.x += off[0], p.z += off[1]
  for (const p of darts) p.x += off[0], p.z += off[1]
  if (world.fire) world.fire.gone = true
  view.cx += off[0], view.fz += off[1], view.quick = .9, after = null
  while (barges.length > 5) barges.shift()
}
function gatherLights() {
  lights = []
  const add = (a, b, c, k, r, aim = 0) => { if (k > .01 && lights.length < LIGHTS) lights.push({ a, b, c: c.map(v => v * k), r, k, aim }) }
  const f = flame
  if (f.th > .01) {
    const far = Math.min(f.long * .7, Math.max(1.5, (f.nozzle[1] - f.floor) / Math.max(.2, -f.axis[1]))), flick = 1 + .07 * Math.sin(world.time * 61) + .05 * Math.sin(world.time * 97)
    add(f.nozzle.map((v, i) => v + f.axis[i] * .8), f.nozzle.map((v, i) => v + f.axis[i] * far), [1, .60, .30], 11000 * f.th * flick, 2.6)
  }
  if (world.fire && world.fire.k > .02) { const w = world.fire; add([w.x, w.y, w.z ?? 0], [w.x, w.y + 8, w.z ?? 0], [1, .52, .20], 42000 * w.k * w.k + 1500 * w.k * (1 + .2 * Math.sin(world.time * 23)), 9) }
  const here = barges.at(-1), lamp = [.96, .93, .82]
  for (const [x, z] of masts) add([here.x + x, 7.4, here.z + z], [here.x + x, 7.4, here.z + z], lamp, 1400 * here.lamp, .6, 1)
  if (after) for (const p of after.bits) if (p.burning > .05) add([p.x, Math.max(p.y, sea) + 2, p.z], [p.x, Math.max(p.y, sea) + 5, p.z], [1, .45, .14], 420 * p.burning * (1 + .25 * Math.sin(world.time * 19 + p.from)), 2.5)
  for (const b of [...barges].reverse()) if (b !== here) {
    const k = b.fire ? 1500 * b.fire.k * (1 + .2 * Math.sin(world.time * 17 + b.roll)) : 0
    if (k > 5) add([b.x + b.fire.x, 4, b.z], [b.x + b.fire.x, 10, b.z], [1, .47, .15], k, 5)
    add([b.x, 7.4, b.z + 30], [b.x, 7.4, b.z - 30], lamp, 900 * b.lamp, 2)
  }
}
const lightArrays = { a: new Float32Array(LIGHTS * 4), b: new Float32Array(LIGHTS * 4), c: new Float32Array(LIGHTS * 3) }
function scene(p) { // what every drawing step needs to know
  p.use().set({ VP: view.VP, cam: view.cam, F: view.F, R: view.R, lens: view.lens, size: [canvas.width, canvas.height], time: world.time % 1000, moon: [-.30, .42, -.857], flameSky: [...flame.nozzle, flame.th + (world.fire ? world.fire.k * 2.6 : 0)] })
  const la = p.at('La'), { a, b, c } = lightArrays
  if (la) { gl.uniform4fv(la, a), gl.uniform4fv(p.at('Lb'), b), gl.uniform3fv(p.at('Lc'), c), gl.uniform1i(p.at('Ln'), lights.length) }
  const gu = p.at('Gu'); if (gu) gl.uniform4fv(gu, paws), gl.uniform2f(p.at('Gt'), gustTime(), rocketX())
  p.at('skyTex') && p.tex('skyTex', skyTex, 0); p.at('noiseTex') && p.tex('noiseTex', noiseTex, 1); p.at('noise3') && p.tex('noise3', noise3, 2, gl.TEXTURE_3D)
  return p
}

// ---------- drawing the solid things ----------
let legs = 0, legsWas = 0
const legTurn = 2.147 // folded up to standing out
const show = (p, mesh, model) => { gl.uniformMatrix4fv(p.at('model'), false, model); gl.bindVertexArray(mesh.vao); gl.drawElements(gl.TRIANGLES, mesh.n, gl.UNSIGNED_INT, 0) }
const fins = [0, 0, 0, 0]
function drawRocket(p, frame, open, folded, from = -1, to = 60) {
  if (from <= 2 || to >= 0) show(p, meshes.tank, frame)
  p.set({ cut: [0, 0, 0, 0] })
  if (from < 5) for (let i = 0; i < 4; i++) {
    const g = i === 0 ? folded[1] : i === 2 ? folded[0] : 0, a = open * legTurn - g * .5, turn = M.spin('y', i * TAU / 4), hx = rocket.radius + .12, hy = 4.65
    show(p, meshes.leg, M.all(frame, turn, M.move(hx, hy, 0), M.spin('z', -a - .02)))
    const kx = hx + Math.sin(a) * 6.1, ky = hy + Math.cos(a) * 6.1, ax = rocket.radius, ay = 11.6, l = Math.hypot(kx - ax, ky - ay)
    if (open > .02 && g < .6) show(p, meshes.strut, M.all(frame, turn, M.move(ax, ay, 0), M.spin('z', -Math.atan2(kx - ax, ky - ay)), M.size(1, l, 1)))
  }
  if (to > 43) for (let i = 0; i < 4; i++) show(p, meshes.fin, M.all(frame, M.spin('y', i * TAU / 4 + TAU / 8), M.move(rocket.radius + .05, 41.8, 0), M.spin('z', -TAU / 4), M.spin('y', TAU / 4 + fins[i])))
}
const frameOf = (x, y, a, z = 0, mid = rocket.centre, roll = 0) => M.all(M.move(x, y, z), M.spin('z', -a), M.spin('y', roll), M.move(0, -mid, 0))
function solids(p, flip = 0) {
  p.set({ flip, seaY: sea, cut: [0, 0, 0, 0] })
  barges.forEach((b, i) => {
    const here = i === barges.length - 1, blink = Math.sin(world.time * 2.2 + b.roll) > .75 ? 1 : .12
    if (flip && !here && i < barges.length - 3) return
    p.set({ lampOn: b.lamp, redOn: blink, shine: 0, scorch: b.scorch[2], heat: [0, b.scorch[0], b.scorch[1]] })
    const t = world.time, bob = Math.sin(t * .55 + b.roll) * .14
    show(p, meshes.barge, M.all(M.move(b.x, bob, b.z), M.spin('z', Math.sin(t * .43 + b.roll) * .0022), M.spin('x', Math.sin(t * .37 + b.roll) * .003)))
    if (b.stands) drawRocket(p, frameOf(b.x + b.stands.x, b.stands.y + bob, b.stands.a, b.z), 1, b.leg)
    for (const w of here && after ? after.bits : b.wreck) {
      p.set({ cut: [w.from, w.to, w.from, 1], heat: [w.burning, 0, 0] })
      const f = M.all(M.move(b.x * !here + w.x, w.y, b.z * !here + w.z), M.spin('z', -w.a), M.spin('y', w.roll), M.move(0, -w.mid, 0))
      drawRocket(p, f, .9, [w.from < 5 ? 1 : 0, .4], w.from, w.to); p.set({ cut: [0, 0, 0, 0] })
    }
  })
  if (after ? !after.b.burst : true) {
    p.set({ shine: flame.th * 5.5, heat: [0, 0, 0] })
    if (after) drawRocket(p, frameOf(after.b.x, after.b.y, after.b.a), 1, after.leg)
    else { const [x, y, a] = at(flight.t); drawRocket(p, frameOf(x, y + rocket.centre, a), ease(0, 1, legs), [0, 0]) }
  }
}

// ---------- setting up ----------
const picture = src => new Promise(done => { const i = new Image(); i.onload = () => done(i), i.src = src })
function wavesOf(tile, low, high, height) { // a wind sea: long crests down the wind, many small ones across it
  const o = new Float32Array(44 * 4), list = []
  let sum = 0
  for (let i = 0; i < 44; i++) {
    const f = Math.pow(i / 43, 1.15), k = low * Math.pow(high / low, f), a = AZ + rnd(-1, 1) * (.75 + .6 * f) + (Math.random() < .12 ? Math.PI : 0)
    const kx = Math.round(Math.cos(a) * k), ky = Math.round(-Math.sin(a) * k) || (Math.random() < .5 ? 1 : 0), kk = Math.hypot(kx, ky) || 1, amp = Math.pow(kk / low, -1.3) * rnd(.35, 1.3)
    sum += amp * amp / 2; list.push([kx, ky, amp, Math.sqrt(pull * TAU * kk / tile), rnd(TAU)])
  }
  const k = height / 4 / Math.sqrt(sum); for (const w of list) w[2] *= k
  return { tile, list, o, set(t) { list.forEach((w, i) => { o[i * 4] = w[0], o[i * 4 + 1] = w[1], o[i * 4 + 2] = w[2], o[i * 4 + 3] = (w[4] - w[3] * t) % TAU }); return o } }
}
async function setup() {
  buildMeshes()
  for (const k in shaders) P[k] = program(...shaders[k])
  for (const k in P) if (!gl.getProgramParameter(P[k].p, gl.LINK_STATUS)) console.error(k, gl.getProgramInfoLog(P[k].p), programs.filter(([s]) => !gl.getShaderParameter(s, gl.COMPILE_STATUS)).map(([s]) => gl.getShaderInfoLog(s)).join('\n').slice(0, 900))
  tri = gl.createVertexArray()
  const wide = small ? 110 : 190, tall = small ? 150 : 170, g = new Float32Array((wide + 1) * (tall + 1) * 2), ix = new Uint32Array(wide * tall * 6)
  for (let j = 0, n = 0; j <= tall; j++) for (let i = 0; i <= wide; i++) g[n++] = i / wide * 2 - 1, g[n++] = j / tall
  for (let j = 0, n = 0; j < tall; j++) for (let i = 0; i < wide; i++) { const a = j * (wide + 1) + i; ix[n++] = a, ix[n++] = a + 1, ix[n++] = a + wide + 1, ix[n++] = a + 1, ix[n++] = a + wide + 2, ix[n++] = a + wide + 1 }
  const gb = buffer(g), ib = buffer(ix, gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER)
  grids = { vao: shape([[0, gb, 2, 2, 0]], ib), n: ix.length }
  quads.puff = { data: new Float32Array((most + 90) * 16) }, quads.puff.b = buffer(quads.puff.data, gl.DYNAMIC_DRAW), quads.puff.vao = shape([0, 1, 2, 3].map(i => [i, quads.puff.b, 4, 16, i * 4, 1]))
  quads.streak = { data: new Float32Array(8000 * 12) }, quads.streak.b = buffer(quads.streak.data, gl.DYNAMIC_DRAW), quads.streak.vao = shape([0, 1, 2].map(i => [i, quads.streak.b, 4, 12, i * 4, 1]))
  // Noise that repeats without a seam
  const n = 256, d = new Uint8Array(n * n * 4)
  const lattice = Array.from({ length: 4 }, () => Float32Array.from({ length: 65536 }, () => Math.random()))
  const value = (l, x, y, p) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u), v = v * v * (3 - 2 * v); const g = (a, b) => l[((b % p + p) % p) * 256 + (a % p + p) % p]; return mix(mix(g(i, j), g(i + 1, j), u), mix(g(i, j + 1), g(i + 1, j + 1), u), v) }
  for (let y = 0, k = 0; y < n; y++) for (let x = 0; x < n; x++) for (let c = 0; c < 4; c++) { let s = 0, a = .55, p = [4, 8, 6, 16][c]; for (let o = 0; o < 5; o++, p *= 2, a *= .5) if (p <= 256) s += a * value(lattice[c], x / n * p, y / n * p, p); d[k++] = clamp((s - .53) * 1.5 + .5) * 255 }
  noiseTex = texture(n, n, { inner: gl.RGBA8, type: gl.UNSIGNED_BYTE, data: d, wrap: gl.REPEAT, mips: true, aniso: 8 })
  const m = 32, e = new Uint8Array(m * m * m * 4), r = Float32Array.from({ length: 32768 }, () => Math.random()), three = (x, y, z, p) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), h = v => v * v * (3 - 2 * v), u = h(x - i), v = h(y - j), w = h(z - k), g = (a, b, c) => r[(c % p) * 1024 + (b % p) * 32 + a % p]; return mix(mix(mix(g(i, j, k), g(i + 1, j, k), u), mix(g(i, j + 1, k), g(i + 1, j + 1, k), u), v), mix(mix(g(i, j, k + 1), g(i + 1, j, k + 1), u), mix(g(i, j + 1, k + 1), g(i + 1, j + 1, k + 1), u), v), w) }
  for (let z = 0, k = 0; z < m; z++) for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) for (let c = 0; c < 4; c++) { let s = 0, a = .6; for (let p = c ? 8 : 4; p <= 32; p *= 2, a *= .5) s += a * three(x / m * p, y / m * p, z / m * p, p); e[k++] = clamp((s - .52) * 1.6 + .5) * 255 }
  noise3 = gl.createTexture(), gl.bindTexture(gl.TEXTURE_3D, noise3), gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, m, m, m, 0, gl.RGBA, gl.UNSIGNED_BYTE, e)
  for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, w, gl.REPEAT)
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR), gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  waveSets = [wavesOf(260, 4, 30, 1.9), wavesOf(37, 3, 34, .5)]
  S.w0 = target(256, 256, { wrap: gl.REPEAT }), S.w1 = target(256, 256, { wrap: gl.REPEAT })
  for (const t of [S.w0, S.w1]) { gl.bindTexture(gl.TEXTURE_2D, t.tex), gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR), gl.generateMipmap(gl.TEXTURE_2D); const x = gl.getExtension('EXT_texture_filter_anisotropic'); x && gl.texParameterf(gl.TEXTURE_2D, x.TEXTURE_MAX_ANISOTROPY_EXT, 8) }
  const [skyPic, puffPic] = await Promise.all([picture(SKY), picture(PUFFS)])
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
  const put = (pic, wrap) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, pic); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR), gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap), gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap); return t }
  skyTex = put(skyPic, gl.CLAMP_TO_EDGE), gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true), puffTex = put(puffPic, gl.CLAMP_TO_EDGE), gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
}
let sized = ''
function resize() {
  const most = (small ? 1.25e6 : 2.3e6) * scale, dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(most / (innerWidth * innerHeight))), w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr), key = w + 'x' + h
  if (key === sized) return
  sized = key, canvas.width = w, canvas.height = h
  for (const k of ['ms', 'hdr', 'soft', 'mirror']) drop(S[k])
  blooms.forEach(drop), blooms = []
  S.ms = smooth(w, h, Math.min(4, gl.getParameter(gl.MAX_SAMPLES))), S.hdr = target(w, h, { depth: true })
  S.soft = target(w / 2, h / 2, { depth: true }), S.mirror = target(w / 2, h / 2, { depth: true })
  for (let k = 0, x = w / 2, y = h / 2; k < 7 && Math.min(x, y) > 6; k++, x /= 2, y /= 2) blooms.push(target(x, y))
}
const full = () => { gl.bindVertexArray(tri), gl.drawArrays(gl.TRIANGLES, 0, 3) }

function drawPuffs() {
  const all = [], F = view.F, R = view.R, cam = view.cam
  for (const p of soft) { p.d = (p.x - cam[0]) * F[0] + (p.z - cam[2]) * F[2]; if (p.d > 8) all.push(p) }
  for (const p of mist) { p.d = (p.x - cam[0]) * F[0] + (p.z - cam[2]) * F[2]; p.kind = 3; if (p.d > 8 && p.o > .004) all.push(p) }
  all.sort((a, b) => b.d - a.d)
  const o = quads.puff.data
  let n = 0
  for (const p of all) {
    const k = n * 16, age = p.kind === 3 ? 0 : p.age / p.life
    const far = p.kind > 2, pale = p.kind === 3 ? Math.min(.05, p.vx * p.vx * .000012) : p.kind === 4 ? .05 : 0; let r = pale * .85, g = pale, b = pale * 1.15, lx = .05, ly = .25, lz = .1
    for (const l of lights) {
      const ax = l.a[0], ay = l.a[1], az = l.a[2], bx = l.b[0] - ax, by = l.b[1] - ay, bz = l.b[2] - az, q = bx * bx + by * by + bz * bz, t = q > .01 ? clamp(((p.x - ax) * bx + (p.y - ay) * by + (p.z - az) * bz) / q) : 0
      const x = ax + bx * t - p.x, y = ay + by * t - p.y, z = az + bz * t - p.z, d2 = x * x + y * y + z * z, w = (l.aim ? .3 : 1) / (d2 + p.size * p.size * .5 + 9), e = l.k * w, i = e / Math.sqrt(d2 + 1)
      r += l.c[0] * w, g += l.c[1] * w, b += l.c[2] * w
      lx += (x * R[0] + z * R[2]) * i, ly += y * i, lz += -(x * F[0] + z * F[2]) * i
    }
    const len = Math.hypot(lx, ly, lz), u = .30, fadeIn = p.kind === 3 ? 1 : Math.min(1, p.age * 9), alpha = p.o * fadeIn * (p.kind === 3 ? 1 + Math.min(3, Math.abs(p.vx) * .05) : p.kind === 1 ? 1 : p.kind === 0 || p.kind === 4 ? Math.pow(1 - age, 1.35) : 1 - age * age)
    o[k] = p.x, o[k + 1] = p.y, o[k + 2] = p.z, o[k + 3] = p.size
    o[k + 4] = far ? 0 : p.rot, o[k + 5] = p.tile, o[k + 6] = alpha, o[k + 7] = p.heat || 0
    o[k + 8] = r * u, o[k + 9] = g * u, o[k + 10] = b * u, o[k + 11] = p.kind === 4 ? 10 + p.wide : far ? 3.5 + p.wide : p.ring ? 3.5 + p.wide * ease(.6, .1, age) : p.kind
    o[k + 12] = lx / len, o[k + 13] = ly / len, o[k + 14] = lz / len, o[k + 15] = p.kind === 3 ? .02 : p.kind === 1 ? Math.max(0, age * 1.1 - .12) : p.kind === 0 ? age * .16 : p.kind === 4 ? age * .22 : age * .6
    if (++n >= most + 80) break
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, quads.puff.b), gl.bufferSubData(gl.ARRAY_BUFFER, 0, o, 0, n * 16)
  scene(P.puff).tex('puffs', puffTex, 3), gl.bindVertexArray(quads.puff.vao), gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n)
}
function drawStreaks() {
  const o = quads.streak.data, fast = view.H / 150, shut = 1 / 34, long = 1 / 11
  let n = 0
  const [, ry] = after ? [0, after.b.y - rocket.centre] : at(flight.t), roof = Math.max(ry, 0) + 47
  const glow = (x, y, z) => { let s = 0, t = 0; for (let i = 0; i < lights.length; i++) { const l = lights[i], my = clamp(y, Math.min(l.a[1], l.b[1]), Math.max(l.a[1], l.b[1])), f = (my - l.a[1]) / ((l.b[1] - l.a[1]) || 1), dx = x - mix(l.a[0], l.b[0], f), dy = y - my, dz = z - l.a[2], e = l.k * (l.aim ? .3 : 1) / (dx * dx + dy * dy + dz * dz + 30); l.c[2] / l.c[0] > .6 ? t += e : s += e } return [s, t] }
  if (drops) for (let i = 0; i < drops.length; i += 7) {
    const x = drops[i], y = drops[i + 1], z = drops[i + 2], vx = drops[i + 3], vy = drops[i + 4], a = drops[i + 5], k = n * 12, v = Math.abs(vx) / Math.pow(Math.max(1, fast), .72)
    if (y < sea) continue
    const [s, t] = glow(x, y, z), veil = .55 + .45 * Math.sin((x - Math.sign(vx) * world.time * 26) * .075 + Math.sin(y * .06 + world.time * .7) * 1.7 + z * .03) * Math.sin(y * .11 - x * .013 + world.time * 1.1), lit = .02 + Math.min(1.1, v * v * .0009) * (.25 + veil) * (small ? 1.3 : 1), dim = ease(roof + view.H * .16, roof - view.H * .10, y) * ease(view.D * .42, view.D * .12, z), e = Math.min(s * .02, 2), f = Math.min(t * .05, .5) // rain shows where there is light, and fades out in the clear sky above
    o[k] = x, o[k + 1] = y, o[k + 2] = z, o[k + 3] = (.034 + .0002 * view.H) * (small ? 1.45 : 1)
    o[k + 4] = vx * long, o[k + 5] = vy * long, o[k + 6] = aside[i / 7] * long, o[k + 7] = 0
    o[k + 8] = lit * .82 + e + f, o[k + 9] = lit * .95 + e * .62 + f, o[k + 10] = lit * 1.1 + e * .32 + f * .9, o[k + 11] = a * drops[i + 6] * (.06 + .94 * dim); n++
  }
  for (const p of darts) {
    const k = n * 12, q = 1 - p.age / p.life, cool = p.c[0] > 1 ? [p.c[0] * q, p.c[1] * q * q, p.c[2] * q * q * q] : p.c, [s] = p.c[0] > 1 ? [0] : glow(p.x, p.y, p.z), e = Math.min(s * .05, 2)
    o[k] = p.x, o[k + 1] = p.y, o[k + 2] = p.z, o[k + 3] = p.w, o[k + 4] = p.vx * shut, o[k + 5] = p.vy * shut, o[k + 6] = p.vz * shut, o[k + 7] = 0
    o[k + 8] = cool[0] + e, o[k + 9] = cool[1] + e * .6, o[k + 10] = cool[2] + e * .3, o[k + 11] = Math.min(1, q * 2.5); n++
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, quads.streak.b), gl.bufferSubData(gl.ARRAY_BUFFER, 0, o, 0, n * 12)
  scene(P.streak), gl.bindVertexArray(quads.streak.vao), gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n)
}
function drawPlume() {
  const f = flame; if (f.th < .01) return
  // Only the part of the picture the plume can reach
  let x0 = 9, y0 = 9, x1 = -9, y1 = -9
  const see = (x, y, z, r) => { const [a, b, w] = toScreen(x, y, z), rx = r / (w * view.lens[0]), ry = r / (w * view.lens[1]); x0 = Math.min(x0, a - rx), x1 = Math.max(x1, a + rx), y0 = Math.min(y0, b - ry), y1 = Math.max(y1, b + ry) }
  const [nx, ny, nz] = f.nozzle, bend = s => f.bend * s * s * .00034
  see(nx, ny, nz, 4 + view.H * .004); for (const s of [.5, 1, 1.4]) see(nx + f.axis[0] * f.long * s + bend(f.long * s), Math.max(f.floor, ny + f.axis[1] * f.long * s), nz, 5 + f.long * s * .22 + view.H * .006)
  if (f.near > .01) for (const a of [0, 1, 2, 3]) see(nx + [1, -1, 0, 0][a] * f.long * .95, f.floor, nz + [0, 0, 1, -1][a] * f.long * .95, 3)
  const c = v => clamp(v, -1, 1); x0 = c(x0), x1 = c(x1), y0 = c(y0), y1 = c(y1); if (x1 <= x0 || y1 <= y0) return
  scene(P.plume).set({ box: [x0, y0, x1, y1], nozzle: f.nozzle, axis: f.axis, burn: [f.th, f.long, f.bend, f.power], floorAt: [f.floor, 0, 0, f.near], wideBy: view.H * .0011 })
  gl.bindVertexArray(tri), gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
}
function draw() {
  resize(), gatherLights()
  lights.forEach((l, i) => { lightArrays.a.set([...l.a, l.r], i * 4), lightArrays.b.set([...l.b, l.aim], i * 4), lightArrays.c.set(l.c, i * 3) })
  gl.disable(gl.BLEND), gl.disable(gl.DEPTH_TEST), gl.depthMask(false)
  for (const [t, w] of [[S.w0, waveSets[0]], [S.w1, waveSets[1]]]) { onto(t), P.waves.use().set({ tile: w.tile, grid: 256 }), gl.uniform4fv(P.waves.at('W'), w.set(world.time)), full(), gl.bindTexture(gl.TEXTURE_2D, t.tex), gl.generateMipmap(gl.TEXTURE_2D) }
  const swell = 1
  // The world upside down, for the water
  onto(S.mirror), gl.depthMask(true), gl.clearColor(0, 0, 0, 0), gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT), gl.enable(gl.DEPTH_TEST), gl.depthFunc(gl.LEQUAL)
  solids(scene(P.mesh), sea)
  const main = S.ms.ok ? S.ms : S.hdr
  onto(main), gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
  solids(scene(P.mesh))
  gl.bindVertexArray(grids.vao)
  const low = flame.near > 0 && flame.floor < -1 ? flame.near : flame.near * .3, bx = flame.nozzle[0]
  scene(P.sea).tex('w0', S.w0.tex, 3).tex('w1', S.w1.tex, 4).tex('mirror', S.mirror.tex, 5).set({ seaY: sea, swell, wash: [bx, 0, 26, low * flame.th * 1.3] })
  gl.drawElements(gl.TRIANGLES, grids.n, gl.UNSIGNED_INT, 0)
  scene(P.sky), full()
  gl.disable(gl.DEPTH_TEST), gl.depthMask(false)
  if (main === S.ms) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, S.ms.f), gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, S.hdr.f), gl.blitFramebuffer(0, 0, S.ms.w, S.ms.h, 0, 0, S.ms.w, S.ms.h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST) }
  // Soft things at half size, behind and before the solid ones
  onto(S.soft), gl.depthMask(true), gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT), gl.enable(gl.DEPTH_TEST), gl.colorMask(false, false, false, false), solids(scene(P.mesh)), gl.colorMask(true, true, true, true), gl.depthMask(false)
  gl.enable(gl.BLEND), gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA), drawPuffs()
  gl.disable(gl.DEPTH_TEST)
  onto(S.hdr), P.lay.use().tex('t', S.soft.tex, 0).set({ px: [1 / S.hdr.w, 1 / S.hdr.h] }), full()
  gl.blendFunc(gl.ONE, gl.ONE), drawPlume(), gl.enable(gl.DEPTH_TEST), drawStreaks(), gl.disable(gl.DEPTH_TEST) // what flies behind the rocket stays behind it
  gl.disable(gl.BLEND)
  let from = S.hdr
  blooms.forEach((t, i) => { onto(t), P.down.use().tex('t', from.tex, 0).set({ px: [1 / from.w, 1 / from.h], first: i ? 0 : 1 }), full(), from = t })
  gl.enable(gl.BLEND), gl.blendFunc(gl.ONE, gl.ONE)
  for (let i = blooms.length - 1; i > 0; i--) { const t = blooms[i], b = blooms[i - 1]; onto(b), P.lift ??= program(flat, `uniform sampler2D t;uniform vec2 px,mine;uniform float k;out vec4 o;void main(){vec2 u=gl_FragCoord.xy*mine;vec3 c=texture(t,u).rgb*4.;for(int i=0;i<4;i++){vec2 s=vec2(i&1,i>>1)*2.-1.;c+=texture(t,u+s*px).rgb;}for(int i=0;i<4;i++){vec2 s=i<2?vec2(i*2-1,0):vec2(0,i*2-5);c+=texture(t,u+s*px).rgb*2.;}o=vec4(c/16.*k,1);}`), P.lift.use().tex('t', t.tex, 0).set({ px: [1 / t.w, 1 / t.h], mine: [1 / b.w, 1 / b.h], k: .92 }), full() }
  gl.disable(gl.BLEND)
  const [hx, hy] = toScreen(flame.nozzle[0], flame.nozzle[1] - 11, 0)
  onto(null), P.last.use().tex('t', S.hdr.tex, 0).tex('b', blooms[0].tex, 1).set({ px: [1 / canvas.width, 1 / canvas.height], ev: view.ev, gain: .07, time: world.time % 7, hot: [hx * .5 + .5, hy * .5 + .5, 15 / view.H, flame.th] }), full()
}
