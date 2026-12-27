// ---------- small helpers ----------
const TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t
const ease = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v) }
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a), near = (now, to, rate, dt) => to + (now - to) * Math.exp(-rate * dt)
const canvas = document.querySelector('canvas')
const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' })
if (gl) { gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'); gl.getExtension('OES_texture_float_linear') }
const programs = []
function program(vs, fs) {
  const p = gl.createProgram(), u = {}
  for (const [type, text] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type)
    gl.shaderSource(s, '#version 300 es\nprecision highp float;precision highp int;precision highp sampler3D;\n' + text)
    gl.compileShader(s), gl.attachShader(p, s), programs.push([s, text])
  }
  gl.linkProgram(p)
  return { p, u, use() { gl.useProgram(p); return this }, at(name) { return name in u ? u[name] : u[name] = gl.getUniformLocation(p, name) },
    set(values) { for (const k in values) { const v = values[k], l = this.at(k); if (l) typeof v === 'number' ? gl.uniform1f(l, v) : v.length === 2 ? gl.uniform2fv(l, v) : v.length === 3 ? gl.uniform3fv(l, v) : v.length === 4 ? gl.uniform4fv(l, v) : gl.uniformMatrix4fv(l, false, v) } return this },
    tex(name, t, unit, type = gl.TEXTURE_2D) { gl.activeTexture(gl.TEXTURE0 + unit), gl.bindTexture(type, t), gl.uniform1i(this.at(name), unit); return this } }
}
function texture(w, h, { inner = gl.RGBA16F, format = gl.RGBA, type = gl.HALF_FLOAT, data = null, wrap = gl.CLAMP_TO_EDGE, mips = false, aniso = 0 } = {}) {
  const t = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, t)
  gl.texImage2D(gl.TEXTURE_2D, 0, inner, w, h, 0, format, type, data)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap), gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR), gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
  if (aniso) { const e = gl.getExtension('EXT_texture_filter_anisotropic'); e && gl.texParameterf(gl.TEXTURE_2D, e.TEXTURE_MAX_ANISOTROPY_EXT, aniso) }
  if (mips) gl.generateMipmap(gl.TEXTURE_2D)
  return t
}
function target(w, h, options = {}) {
  w = Math.max(1, w | 0), h = Math.max(1, h | 0)
  const f = gl.createFramebuffer(), t = { w, h, f, tex: texture(w, h, options), depth: null }
  gl.bindFramebuffer(gl.FRAMEBUFFER, f)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0)
  if (options.depth) {
    t.depth = gl.createRenderbuffer(), gl.bindRenderbuffer(gl.RENDERBUFFER, t.depth), gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h)
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, t.depth)
  }
  return t
}
function smooth(w, h, samples) { // a drawing surface with clean edges, copied into a texture when done
  const f = gl.createFramebuffer(), c = gl.createRenderbuffer(), d = gl.createRenderbuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER, f)
  gl.bindRenderbuffer(gl.RENDERBUFFER, c), gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA16F, w, h)
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c)
  gl.bindRenderbuffer(gl.RENDERBUFFER, d), gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h)
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d)
  return { w, h, f, c, d, ok: gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE }
}
const drop = t => { if (t) { gl.deleteFramebuffer(t.f); t.tex && gl.deleteTexture(t.tex); for (const b of [t.depth, t.c, t.d]) b && gl.deleteRenderbuffer(b) } }
const onto = t => { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.f : null); gl.viewport(0, 0, t ? t.w : canvas.width, t ? t.h : canvas.height) }
function buffer(data, use = gl.STATIC_DRAW, kind = gl.ARRAY_BUFFER) { const b = gl.createBuffer(); gl.bindBuffer(kind, b); gl.bufferData(kind, data, use); return b }
// parts: [location, buffer, size, stride, offset, divisor]
function shape(parts, index) {
  const v = gl.createVertexArray()
  gl.bindVertexArray(v)
  for (const [at, b, size, stride, offset, each] of parts) { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, size, gl.FLOAT, false, stride * 4, offset * 4); each && gl.vertexAttribDivisor(at, each) }
  if (index) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index)
  gl.bindVertexArray(null)
  return v
}
const M = {
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o },
  move: (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]),
  size: (x, y, z) => new Float32Array([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1]),
  spin(axis, a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array(axis === 'x' ? [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1] : axis === 'y' ? [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1] : [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]) },
  all: (...m) => m.reduce(M.mul),
}
