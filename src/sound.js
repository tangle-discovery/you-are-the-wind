// ---------- sound: real recordings, played by what happens ----------
const sound = (() => {
  let ctx, out, bank = {}, live = {}, ready = false, last = {}
  const bytes = text => Uint8Array.from(atob(text), c => c.charCodeAt(0)).buffer
  const looped = (b, over = .35) => { // lay the end over the start, so it turns without a click
    const d = b.getChannelData(0), r = b.sampleRate; let i = 0, j = d.length - 1
    while (i < r * .2 && Math.abs(d[i]) < .002) i++; while (j > d.length - r * .2 && Math.abs(d[j]) < .002) j--
    const f = Math.floor(over * r), n = j - i - f, o = ctx.createBuffer(1, n, r), e = o.getChannelData(0)
    for (let k = 0; k < n; k++) { const q = k < f ? k / f : 1; e[k] = d[i + k] * Math.sqrt(q) + (k < f ? d[i + n + k] * Math.sqrt(1 - q) : 0) }
    return o
  }
  const side = x => { const p = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain(); if (p.pan) p.pan.value = clamp(x / (view.H * view.aspect * .5), -.8, .8); return p }
  async function open() {
    const A = window.AudioContext || window.webkitAudioContext
    if (ctx || !A) return ctx?.state === 'suspended' && ctx.resume()
    ctx = new A
    ctx.resume()
    out = ctx.createDynamicsCompressor(); out.threshold.value = -14, out.ratio.value = 5, out.attack.value = .004, out.release.value = .3
    const all = ctx.createGain(); all.gain.value = .85; out.connect(all), all.connect(ctx.destination)
    await Promise.all(Object.entries(SOUNDS).map(([k, v]) => new Promise(done => ctx.decodeAudioData(bytes(v), b => { bank[k] = b, done() }, done))))
    for (const k of ['near', 'far', 'wind', 'gust', 'sea']) {
      if (!bank[k]) continue
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), p = side(0)
      s.buffer = looped(bank[k]), s.loop = true, f.type = 'lowpass', f.frequency.value = 9000, g.gain.value = 0
      s.connect(f)
      let from = f
      if (k === 'near' || k === 'far') { live.delay ??= {}; const d = live.delay[k] = ctx.createDelay(5); d.delayTime.value = Math.min(4.5, view.D / 343); f.connect(d); from = d } // it takes its time over the water
      from.connect(g), g.connect(p), p.connect(out), s.start(0, Math.random() * 3)
      live[k] = { s, f, g, p }
    }
    ready = true
  }
  const to = (param, v, t = .08) => param.setTargetAtTime(v, ctx.currentTime, t)
  return {
    open,
    frame(dt, push, px) {
      if (!ready || !dt) return
      const th = flame.th, d = view.D, L = live
      if (L.near) to(L.near.g.gain, th * Math.min(1, Math.pow(240 / d, 1.5)) * .95), to(L.near.f.frequency, 500 + 11000 * Math.exp(-d / 420)), to(L.near.s.playbackRate, .82 + .22 * th, .2)
      if (L.far) to(L.far.g.gain, th * clamp(d / 700, .12, .75) * .7), to(L.far.f.frequency, 900 + 3600 * Math.exp(-d / 900))
      for (const k in L.delay) to(L.delay[k].delayTime, Math.min(4.5, d / 343), .5)
      const g = clamp(push)
      if (L.wind) to(L.wind.g.gain, .10 + g * .62, .12), to(L.wind.f.frequency, 420 + g * g * 7000, .12), to(L.wind.s.playbackRate, .8 + g * .35, .2), L.wind.p.pan && to(L.wind.p.pan, px * .7 * g, .1)
      if (L.gust) to(L.gust.g.gain, g * g * .5, .1), to(L.gust.s.playbackRate, .72 + g * .6, .15), L.gust.p.pan && to(L.gust.p.pan, px * .9, .06)
      if (L.sea) to(L.sea.g.gain, .16 + .12 * clamp(1 - d / 900), .3), to(L.sea.f.frequency, 5200)
    },
    play(name, k = 1, rate = 1, x = 0, late = 0) {
      if (!ready || !bank[name] || ctx.currentTime - (last[name] ?? -9) < .12) return
      last[name] = ctx.currentTime
      const s = ctx.createBufferSource(), g = ctx.createGain(), p = side(x)
      s.buffer = bank[name], s.playbackRate.value = rate, g.gain.value = k, s.connect(g), g.connect(p), p.connect(out), s.start(ctx.currentTime + late)
    },
    quake(late) { setTimeout(() => { world.shake = Math.max(world.shake, .8) }, late * 1000) },
    thump() { this.play('boom', .16, 1.7, 0); setTimeout(() => { last.boom = -9; this.play('boom', .14, 1.6, 0) }, 210) },
  }
})()
