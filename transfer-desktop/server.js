'use strict'
const http = require('node:http')
const fs = require('node:fs/promises')
const path = require('node:path')
const { randomBytes, timingSafeEqual } = require('node:crypto')
const { startTransfer, validateTarget, CURRENT_VERSION } = require('./transfer')
const root = path.join(__dirname, 'public')
const originalAssets = path.join(__dirname, '..', 'app', 'src', 'main', 'res')
const token = randomBytes(32).toString('hex')
const events = []
let active = null
let busy = false
const log = msg => { events.unshift(new Date().toLocaleTimeString('fr-FR') + ' · ' + msg); events.splice(30) }
const files = { '/': ['index.html','text/html'], '/style.css': ['style.css','text/css'],
  '/app.js': ['app.js','text/javascript'], '/mc_regular.otf': ['font/mc_regular.otf','font/otf',originalAssets],
  '/mc_title.ttf': ['font/mc_title.ttf','font/ttf',originalAssets], '/logo_v2_round.png': ['mipmap-xhdpi/logo_v2_round.png','image/png',originalAssets] }
function reply(res, code, body) {
  res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(body))
}
async function body(req) {
  let s = ''
  for await (const chunk of req) {
    s += chunk
    if (s.length > 2048) throw new Error('Requête trop longue.')
  }
  return JSON.parse(s || '{}')
}
const server = http.createServer(async (req, res) => {
  // Reject DNS rebinding and cross-origin control requests.
  const allowed = ['127.0.0.1:8787', 'localhost:8787']
  if (!allowed.includes(req.headers.host)) return reply(res, 403, {})
  const url = new URL(req.url, 'http://' + req.headers.host)
  if (req.method === 'GET' && url.pathname === '/api/state') {
    return reply(res, 200, { active: !!active, busy, events, version: CURRENT_VERSION, token })
  }
  if (req.method === 'POST' && url.pathname.startsWith('/api/')) {
    const supplied = Buffer.from(req.headers['x-local-token'] || '')
    const expected = Buffer.from(token)
    if (req.headers.origin !== 'http://' + req.headers.host || supplied.length !== expected.length ||
        !timingSafeEqual(supplied, expected)) return reply(res, 403, {})
    if (busy) return reply(res, 409, { error: 'Opération en cours.' })
    busy = true
    try {
      if (url.pathname === '/api/start') {
        if (active) throw new Error('Le transfert est déjà actif.')
        const data = await body(req)
        const settings = validateTarget(data.host, data.port, data.version || CURRENT_VERSION)
        active = await startTransfer(settings, log)
      } else if (url.pathname === '/api/stop') {
        if (active) { await active.close(); active = null; log('Serveur temporaire arrêté.') }
      } else return reply(res, 404, {})
      return reply(res, 200, { ok: true })
    } catch (e) { log('Erreur : ' + e.message); return reply(res, 400, { error: e.message }) }
    finally { busy = false }
  }
  const file = files[url.pathname]
  if (req.method !== 'GET' || !file) return reply(res, 404, {})
  try {
    let data = await fs.readFile(path.join(file[2] || root, file[0]))
    res.writeHead(200, { 'Content-Type': file[1], 'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'self'; style-src 'self'; object-src 'none'; frame-ancestors 'none'" })
    res.end(data)
  } catch { reply(res, 500, {}) }
})
server.listen(8787, '127.0.0.1', () => console.log('Interface locale http://127.0.0.1:8787'))
async function shutdown () {
  if (active) await active.close().catch(() => {})
  server.close(() => process.exit(0))
  setTimeout(() => process.exit(0), 2000).unref()
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
