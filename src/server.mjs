import { spawn } from 'node:child_process'
import { createReadStream, existsSync, statSync } from 'node:fs'
import http from 'node:http'
import path from 'node:path'

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain'
}

/**
 * Gets the app running and returns { baseURL, stop }.
 * - app.serve: built-in static server for a folder (SPA fallback to index.html)
 * - app.start: runs your dev/start command and waits for app.url to answer
 * - app.url only: assumes it is already running
 */
export async function startApp(app, log = () => {}) {
  if (app.serve) return serveStatic(app.serve, app.port ?? 0)
  if (await isUp(app.url)) {
    log(`Using the app already running at ${app.url}`)
    return { baseURL: app.url, stop: async () => {} }
  }
  if (!app.start) throw new Error(`Nothing answers at ${app.url}. Start your app, or set app.start in the config.`)
  log(`Starting: ${app.start}`)
  const child = spawn(app.start, {
    shell: true, cwd: app.cwd ?? process.cwd(), env: { ...process.env, ...(app.env ?? {}) },
    stdio: ['ignore', 'pipe', 'pipe'], detached: process.platform !== 'win32'
  })
  let output = ''
  const keep = (d) => { output = (output + d).slice(-4000) }
  child.stdout.on('data', keep)
  child.stderr.on('data', keep)
  const stop = async () => {
    if (child.exitCode !== null) return
    try {
      if (process.platform === 'win32') spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'])
      else process.kill(-child.pid, 'SIGTERM')
    } catch {}
  }
  const deadline = Date.now() + app.readyTimeout
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`"${app.start}" exited with code ${child.exitCode}.\n${output}`)
    if (await isUp(app.url)) return { baseURL: app.url, stop }
    await new Promise((r) => setTimeout(r, 500))
  }
  await stop()
  throw new Error(`Timed out waiting for ${app.url} after "${app.start}".\n${output}`)
}

async function isUp(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(2000), redirect: 'manual' })
    return res.status < 500
  } catch {
    return false
  }
}

function serveStatic(root, port) {
  if (!existsSync(root)) throw new Error(`app.serve folder not found: ${root}`)
  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://x')
    let file = path.join(root, decodeURIComponent(url.pathname))
    if (!file.startsWith(root)) { res.writeHead(403).end(); return }
    if (existsSync(file) && statSync(file).isDirectory()) file = path.join(file, 'index.html')
    if (!existsSync(file)) file = path.join(root, 'index.html')
    res.writeHead(200, { 'content-type': TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream' })
    createReadStream(file).pipe(res)
  })
  return new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () => {
      const { port: p } = server.address()
      resolve({ baseURL: `http://127.0.0.1:${p}`, stop: () => new Promise((r) => server.close(() => r())) })
    })
  })
}
