/**
 * 小涵桌面壳的本地桥 + Electron 启动器。
 *
 * 为什么需要它：DSH 自己的 Web 服务器有登录门禁，独立的 Electron 窗口拿不到
 * 那张登录票。所以插件宿主在自己的进程里再起一个只绑定 127.0.0.1 的小 HTTP
 * 服务，把同一批 Live2D / 小涵路由挂上去，并用一次性的随机 token cookie
 * 保护；Electron 窗口从 http://127.0.0.1:<port>/shell/ 载入页面。
 *
 * 页面只是 A8Chann client.js 的独立运行版本（复用它的 React/PIXI/Live2D 代码与
 * 我们加入的小涵聊天/语音 UI），不依赖 DSH 的页面外壳。
 */

import { createServer } from 'node:http'
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const LIB_DIR = dirname(fileURLToPath(import.meta.url))
const XIAOHAN_ROOT = resolve(LIB_DIR, '..', '..')
const ELECTRON_NODE_MODULES = join(XIAOHAN_ROOT, 'shell', 'electron', 'node_modules')
const ELECTRON_EXE = process.env.XIAOHAN_ELECTRON_EXE || join(ELECTRON_NODE_MODULES, 'electron', 'dist', 'electron.exe')
const SHELL_APP_DIR = join(XIAOHAN_ROOT, 'shell', 'app')
const SHELL_TOKEN_COOKIE = 'xiaohan_shell_token'

const CONTENT_TYPES = {
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
}

function sendText(response, status, body, contentType = 'text/plain; charset=utf-8', extra = {}) {
  const bytes = Buffer.from(String(body ?? ''), 'utf8')
  response.writeHead(status, {
    'content-type': contentType,
    'content-length': String(bytes.length),
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    ...extra,
  })
  response.end(bytes)
}

function sendJson(response, status, value) {
  const body = JSON.stringify(value)
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': String(Buffer.byteLength(body)),
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  })
  response.end(body)
}

export function createXiaohanShell(options = {}) {
  const home = options.home || process.env.DSH_HOME || ''
  const logDir = join(home, 'xiaohan-pet')
  const logFile = join(logDir, 'shell.log')
  try { mkdirSync(logDir, { recursive: true }) } catch { /* ignore */ }

  function record(message) {
    const line = `${new Date().toISOString()} [bridge] ${message}`
    try { appendFileSync(logFile, line + '\n', 'utf8') } catch { /* ignore */ }
    try { options.log?.(message) } catch { /* ignore */ }
  }

  // 由 index.js 填入：原版 Live2D 路由 + 小涵的 /api/xiaohan-pet 路由（含口型/设置）。
  const routes = []
  const token = randomBytes(24).toString('hex')
  let server = null
  let port = null
  let started = null
  let child = null
  let launching = null
  let disposed = false

  function cookiesFrom(request) {
    const header = String(request.headers.cookie || '')
    const out = {}
    for (const part of header.split(';')) {
      const index = part.indexOf('=')
      if (index < 0) continue
      out[part.slice(0, index).trim()] = part.slice(index + 1).trim()
    }
    return out
  }

  function isAuthorized(request, url) {
    if (cookiesFrom(request)[SHELL_TOKEN_COOKIE] === token) return true
    return url.searchParams.get('token') === token
  }

  function fileOr(name) {
    return join(LIB_DIR, name)
  }

  function serveFile(response, file, contentType) {
    try {
      const bytes = readFileSync(file)
      response.writeHead(200, {
        'content-type': contentType || CONTENT_TYPES[extname(file).toLowerCase()] || 'application/octet-stream',
        'content-length': String(bytes.length),
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      })
      response.end(bytes)
    } catch (error) {
      record('static file failed: ' + String(error?.message || error))
      sendText(response, 404, 'not found')
    }
  }

  function staticFileFor(pathname) {
    switch (pathname) {
      case '/shell/':
      case '/shell':
      case '/shell/index.html':
        return { file: fileOr('xiaohan-shell-page.html'), html: true }
      case '/shell/runtime.js':
        return { file: fileOr('xiaohan-shell-runtime.js') }
      case '/shell/boot.js':
        return { file: fileOr('xiaohan-shell-boot.js') }
      case '/shell/meta.js':
        return { file: fileOr('xiaohan-shell-meta.js') }
      case '/react/react.js':
        return { file: join(ELECTRON_NODE_MODULES, 'react', 'umd', 'react.production.min.js') }
      case '/react/react-dom.js':
        return { file: join(ELECTRON_NODE_MODULES, 'react-dom', 'umd', 'react-dom.production.min.js') }
      case '/plugins/xiaohan-live2d-pet/client.js':
        return { file: join(LIB_DIR, 'client.js') }
      default:
        return null
    }
  }

  async function handle(request, response) {
    let url
    try { url = new URL(String(request.url || '/'), 'http://127.0.0.1') } catch {
      sendText(response, 400, 'bad url')
      return
    }
    const pathname = url.pathname

    if (pathname === '/shell/health') {
      sendJson(response, 200, { ok: true, service: 'xiaohan-shell-bridge', running: !!child })
      return
    }

    const tokenQuery = url.searchParams.get('token') === token
    const authorized = isAuthorized(request, url)
    const extraHeaders = {}
    if (tokenQuery) {
      extraHeaders['set-cookie'] = `${SHELL_TOKEN_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400`
    }

    const staticFile = staticFileFor(pathname)
    if (staticFile) {
      if (!authorized) {
        sendText(response, 403, 'forbidden')
        return
      }
      try {
        const bytes = readFileSync(staticFile.file)
        response.writeHead(200, {
          'content-type': CONTENT_TYPES[extname(staticFile.file).toLowerCase()] || 'application/octet-stream',
          'content-length': String(bytes.length),
          'cache-control': 'no-store',
          'x-content-type-options': 'nosniff',
          ...extraHeaders,
        })
        response.end(bytes)
      } catch (error) {
        record('static file failed: ' + String(error?.message || error) + ' ' + staticFile.file)
        sendText(response, 404, 'not found')
      }
      return
    }

    if (!authorized) {
      sendText(response, 401, 'unauthorized')
      return
    }

    const route = routes.find((item) => {
      if (!item || typeof item.path !== 'string' || typeof item.handler !== 'function') return false
      if (item.kind === 'exact') return pathname === item.path
      return pathname === item.path || pathname.startsWith(item.path + '/')
    })
    if (!route) {
      sendJson(response, 404, { ok: false, error: 'not found' })
      return
    }
    await route.handler(request, response)
  }

  function start() {
    if (started) return started
    started = new Promise((resolveStart, rejectStart) => {
      // 尽量复用上一次的端口：localStorage 以 origin 为界，端口稳定后原版 Live2D
      // 的位置/外观等设置才能在插件重载和 DSH 重启之间保留下来。
      let preferredPort = 0
      try {
        const previous = JSON.parse(readFileSync(join(logDir, 'shell.json'), 'utf8'))
        if (Number.isInteger(previous.port) && previous.port >= 20000 && previous.port <= 65535) preferredPort = previous.port
      } catch { /* first run */ }

      let attempt = 0
      const listen = (requestedPort) => {
        attempt += 1
        const current = createServer((request, response) => {
          Promise.resolve(handle(request, response)).catch((error) => {
            record('request failed: ' + String(error?.stack || error))
            try { sendJson(response, 500, { ok: false, error: 'bridge error' }) } catch { /* ignore */ }
          })
        })
        server = current
        let settled = false
        current.once('error', (error) => {
          if (!settled && requestedPort !== 0 && attempt === 1 && error?.code === 'EADDRINUSE') {
            record('preferred port ' + requestedPort + ' busy, falling back to a random port')
            try { current.close() } catch { /* ignore */ }
            listen(0)
            return
          }
          record('server error: ' + String(error?.message || error))
          rejectStart(error)
        })
        current.listen(requestedPort, '127.0.0.1', () => {
          settled = true
          port = current.address().port
          record('bridge listening on 127.0.0.1:' + port)
          resolveStart({ port, url: 'http://127.0.0.1:' + port })
        })
      }
      listen(preferredPort)
    })
    return started
  }

  async function ensureShell() {
    if (disposed || process.env.XIAOHAN_SHELL_DISABLED === '1') return
    if (launching) return launching
    launching = (async () => {
      try {
        await start()
      } catch (error) {
        record('cannot start bridge: ' + String(error?.message || error))
        return
      }
      if (child && !child.killed) return
      if (!existsSync(ELECTRON_EXE)) {
        record('electron runtime missing: ' + ELECTRON_EXE)
        return
      }
      if (!existsSync(SHELL_APP_DIR)) {
        record('shell app missing: ' + SHELL_APP_DIR)
        return
      }
      const env = { ...process.env, XIAOHAN_DSH_HOME: home, XIAOHAN_SHELL_LOG: logFile }
      delete env.ELECTRON_RUN_AS_NODE
      let next
      try {
        // 这个 desktop-host 子进程在 Windows 的受限令牌/Job 里起 Chromium 子进程时
        // 默认沙箱会 CHECK 崩溃（exit 0x80000003）；和很多本地 Electron 壳一样
        // 关闭 Chromium 沙箱，页面只加载我们自己 127.0.0.1 桥上的资源。
        next = spawn(ELECTRON_EXE, ['--no-sandbox', SHELL_APP_DIR, '--bridge=http://127.0.0.1:' + port, '--token=' + token], {
          env,
          stdio: 'ignore',
          windowsHide: false,
          detached: false,
        })
      } catch (error) {
        record('spawn electron failed: ' + String(error?.message || error))
        return
      }
      child = next
      record('electron launched pid=' + next.pid)
      next.once('error', (error) => {
        record('electron spawn error: ' + String(error?.message || error))
        if (child === next) child = null
      })
      next.once('exit', (code, signal) => {
        record('electron exited pid=' + next.pid + ' code=' + String(code) + ' signal=' + String(signal))
        if (child === next) child = null
      })
      try {
        const info = { port, pid: next.pid, startedAt: Date.now(), app: SHELL_APP_DIR }
        const { writeFileSync } = await import('node:fs')
        writeFileSync(join(logDir, 'shell.json'), JSON.stringify(info, null, 2), 'utf8')
      } catch { /* non-fatal diagnostics */ }
    })()
    try { await launching } finally { launching = null }
  }

  function dispose() {
    disposed = true
    record('disposing bridge / closing shell')
    stopShell()
    try { server?.closeAllConnections?.() } catch { /* ignore */ }
    try { server?.close() } catch { /* ignore */ }
    server = null
  }

  function stopShell() {
    if (!child) return
    const current = child
    child = null
    try { current.kill() } catch { /* ignore */ }
    record('shell stopped by request pid=' + current.pid)
  }

  return {
    addRoutes(list) { if (Array.isArray(list)) routes.push(...list) },
    start,
    ensureShell,
    dispose,
    stopShell,
    isAvailable() { return existsSync(ELECTRON_EXE) && existsSync(SHELL_APP_DIR) },
    get port() { return port },
    get url() { return port ? 'http://127.0.0.1:' + port : null },
  }
}
