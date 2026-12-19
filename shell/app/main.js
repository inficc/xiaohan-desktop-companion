// 小涵的 Windows 桌面壳（Electron）。
// 启动参数：--bridge=http://127.0.0.1:<port> --token=<一次性随机 token>
// 页面资源与 API 来自插件宿主起的 127.0.0.1 桥；这个进程负责主显示器上的透明置顶
// 窗口（小涵只在主屏显示，副屏不显示）、全局光标的视线喂入、按命中结果切换鼠标穿透，
// 以及麦克风权限。

const { app, BrowserWindow, screen, session, Tray, Menu, nativeImage } = require('electron')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const DSH_HOME = process.env.XIAOHAN_DSH_HOME || path.join(os.homedir(), '.dsh')
const LOG_DIR = path.join(DSH_HOME, 'xiaohan-pet')
const LOG_FILE = process.env.XIAOHAN_SHELL_LOG || path.join(LOG_DIR, 'shell.log')
const USER_DATA_DIR = path.join(__dirname, '..', 'userdata')
const FALLBACK_LOG = path.join(USER_DATA_DIR, 'main.log')
try { fs.mkdirSync(LOG_DIR, { recursive: true }) } catch { /* ignore */ }
try { fs.mkdirSync(USER_DATA_DIR, { recursive: true }) } catch { /* ignore */ }

function log(...parts) {
  const line = new Date().toISOString() + ' [electron] ' + parts.map((part) => {
    if (typeof part === 'string') return part
    try { return JSON.stringify(part) } catch { return String(part) }
  }).join(' ') + '\n'
  for (const target of [LOG_FILE, FALLBACK_LOG]) {
    try { fs.appendFileSync(target, line, 'utf8'); return } catch { /* try next */ }
  }
}

let bridge = ''
let token = ''
for (const arg of process.argv.slice(1)) {
  if (arg.startsWith('--bridge=')) bridge = arg.slice('--bridge='.length).replace(/\/$/, '')
  else if (arg.startsWith('--token=')) token = arg.slice('--token='.length)
}

process.on('uncaughtException', (error) => log('uncaught', String((error && error.stack) || error)))
process.on('unhandledRejection', (error) => log('unhandled-rejection', String((error && error.stack) || error)))
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')
try { app.setPath('userData', USER_DATA_DIR) } catch (error) { log('setPath userData failed', String(error)) }

if (!bridge || !token) {
  log('missing --bridge/--token', process.argv.slice(1).map((v) => v.replace(/token=.*/, 'token=<redacted>')))
  app.quit()
}

// 每个显示器一个透明置顶窗口；忽略状态按窗口各记各的。
let wins = []
const ignoreState = new Map()
let loopTimer = null
let tray = null

function liveWindows() {
  return wins.filter((w) => w && !w.isDestroyed())
}

function allHidden() {
  return liveWindows().every((w) => !w.isVisible())
}

function toggleVisibility() {
  const show = allHidden()
  for (const w of liveWindows()) {
    if (show) w.showInactive()
    else w.hide()
  }
}

// 系统托盘：给一个随时隐藏/显示小涵、以及干净退出（而不是从任务管理器强杀）的入口。
function ensureTray() {
  if (tray) return
  try {
    const iconPath = path.join(__dirname, '..', '..', 'pet', 'icon.png')
    if (!fs.existsSync(iconPath)) { log('tray icon missing: ' + iconPath); return }
    tray = new Tray(nativeImage.createFromPath(iconPath))
    tray.setToolTip('小涵 · 桌面伙伴')
    const sync = () => {
      const visible = !allHidden()
      tray.setContextMenu(Menu.buildFromTemplate([
        { label: visible ? '隐藏小涵' : '显示小涵', click: toggleVisibility },
        { type: 'separator' },
        { label: '退出小涵', click: () => app.quit() },
      ]))
    }
    tray.on('click', toggleVisibility)
    sync()
    for (const w of liveWindows()) {
      w.on('show', sync)
      w.on('hide', sync)
    }
    log('tray ready')
  } catch (error) {
    log('tray failed', String((error && error.stack) || error))
  }
}

function setWindowIgnore(w, ignore) {
  if (!w || w.isDestroyed()) return
  if (ignoreState.get(w) === ignore) return
  ignoreState.set(w, ignore)
  try { w.setIgnoreMouseEvents(ignore, { forward: true }); log('mouse ignore ->', String(ignore)) } catch (error) { log('setIgnoreMouseEvents failed', String(error)) }
}

async function probeLoop() {
  try {
    const point = screen.getCursorScreenPoint()
    for (const w of liveWindows()) {
      const bounds = w.getContentBounds()
      const x = Math.round(point.x - bounds.x)
      const y = Math.round(point.y - bounds.y)
      let hit = false
      try {
        hit = await w.webContents.executeJavaScript(
          '(() => { const f = window.__xiaohanShellPoint; return typeof f === "function" ? !!f(' + x + ',' + y + ') : false; })()',
          true,
        )
      } catch { /* page not ready yet */ }
      setWindowIgnore(w, !hit)
    }
  } catch (error) {
    log('probe failed', String(error))
  }
  loopTimer = setTimeout(probeLoop, 48)
}

function createWindowForDisplay(display) {
  const area = display.workArea
  const w = new BrowserWindow({
    x: area.x,
    y: area.y,
    width: area.width,
    height: area.height,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: false,
    resizable: false,
    movable: false,
    fullscreenable: false,
    show: false,
    title: '小涵',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
      spellcheck: false,
    },
  })
  try { w.setAlwaysOnTop(true, 'screen-saver') } catch { /* ignore */ }
  w.setIgnoreMouseEvents(true, { forward: true })
  ignoreState.set(w, true)

  w.webContents.on('console-message', (...args) => {
    try {
      let details = args[0]
      if (!details || typeof details !== 'object' || !('message' in details)) {
        details = { level: args[1], message: args[2], line: args[3], sourceId: args[4] }
      }
      log('console', String(details.level ?? ''), String(details.message ?? '').slice(0, 1200))
    } catch { /* ignore */ }
  })
  w.webContents.on('did-finish-load', () => {
    log('did-finish-load', bridge + '/shell/')
    try { w.showInactive() } catch (error) { log('showInactive failed', String(error)) }
    if (!loopTimer) probeLoop()
  })
  w.webContents.on('did-fail-load', (_event, code, description, url) => log('did-fail-load', String(code), String(description), String(url)))
  w.webContents.on('render-process-gone', (_event, details) => log('render-process-gone', JSON.stringify(details)))
  w.webContents.on('unresponsive', () => log('webContents unresponsive'))
  w.on('closed', () => {
    ignoreState.delete(w)
    wins = wins.filter((x) => x !== w)
    if (wins.length === 0) app.quit()
  })

  wins.push(w)
  return w
}

// 每会话只做一次：权限、桥 token cookie、心跳。
function setupSession() {
  const allowedOriginOk = (contents) => liveWindows().some((w) => contents === w.webContents)
  session.defaultSession.setPermissionRequestHandler((contents, permission, callback) => {
    const allowed = allowedOriginOk(contents) && (permission === 'media' || permission === 'audioCapture')
    log('permission-request', permission, allowed ? 'allow' : 'deny')
    callback(allowed)
  })
  session.defaultSession.setPermissionCheckHandler((contents, permission) => {
    return allowedOriginOk(contents) && (permission === 'media' || permission === 'audioCapture')
  })

  // Bridge 死掉（插件卸载/DSH 关了）后自动退出，避免留下点不开的幽灵窗。
  let misses = 0
  const heartbeat = setInterval(async () => {
    try {
      const response = await fetch(bridge + '/shell/health', { headers: { cookie: 'xiaohan_shell_token=' + token } })
      if (!response.ok) throw new Error('health HTTP ' + response.status)
      misses = 0
    } catch (error) {
      misses += 1
      log('heartbeat miss', String(misses), String(error?.message || error))
      if (misses >= 3) { clearInterval(heartbeat); log('bridge gone; quitting shell'); app.quit() }
    }
  }, 10000)
  heartbeat.unref?.()

  return (async () => {
    try {
      await session.defaultSession.cookies.set({
        url: bridge,
        name: 'xiaohan_shell_token',
        value: token,
        path: '/',
        httpOnly: true,
        sameSite: 'lax',
      })
    } catch (error) { log('cookie set failed', String(error)) }
  })()
}

async function createWindows() {
  const primary = screen.getPrimaryDisplay()
  const displays = screen.getAllDisplays()
  if (!primary) {
    log('no primary display; quitting')
    app.quit()
    return
  }
  const w = createWindowForDisplay(primary)
  try {
    await w.loadURL(bridge + '/shell/')
  } catch (error) {
    log('loadURL failed', String(error))
  }
  log('window created on primary display (1 of ' + Math.max(1, displays.length) + ' display(s))')
}

app.whenReady().then(async () => {
  log('ready electron=' + process.versions.electron + ' bridge=' + bridge + ' pid=' + process.pid)
  try {
    await setupSession()
    await createWindows()
  } catch (error) { log('startup failed', String((error && error.stack) || error)) }
  ensureTray()
}).catch((error) => log('whenReady failed', String((error && error.stack) || error)))

app.on('window-all-closed', () => app.quit())
app.on('before-quit', () => { if (loopTimer) clearTimeout(loopTimer); loopTimer = null })
