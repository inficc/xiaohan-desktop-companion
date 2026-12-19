// Electron 隐藏窗口截图入口。由 tools/run-demo-screenshot-capture.cjs 启动。
// 所有页面数据均来自本文件内的虚构演示对象，真实聊天状态会在截图前被覆盖。
const { app, BrowserWindow, session } = require('electron')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const args = {}
for (const arg of process.argv.slice(2)) {
  if (!arg.startsWith('--')) continue
  const index = arg.indexOf('=')
  if (index > 0) args[arg.slice(2, index)] = arg.slice(index + 1)
}
const bridge = String(args.bridge || '').replace(/\/$/, '')
const token = String(args.token || '')
const outDir = path.resolve(String(args.out || path.join(__dirname, '..', 'docs', 'assets', 'screenshots')))
const tempDir = path.join(os.tmpdir(), 'xiaohan-demo-capture-' + process.pid)

try { fs.mkdirSync(tempDir, { recursive: true }) } catch { /* ignore */ }
try { app.setPath('userData', tempDir) } catch { /* ignore */ }
try { fs.mkdirSync(outDir, { recursive: true }) } catch { /* ignore */ }

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function waitFor(win, expression, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs
  let lastError = ''
  while (Date.now() < deadline) {
    try {
      const value = await win.webContents.executeJavaScript(expression, true)
      if (value) return value
    } catch (error) {
      lastError = String(error && error.message ? error.message : error)
    }
    await sleep(150)
  }
  throw new Error('timeout waiting for: ' + expression + (lastError ? ' (' + lastError + ')' : ''))
}

const DEMO_APPS = [
  { id: 'demo-music', name: '示例音乐', category: 'music', command: 'C:\\Program Files\\Example\\Music\\music.exe' },
  { id: 'demo-video', name: '示例视频', category: 'video', command: 'C:\\Program Files\\Example\\Video\\video.exe' },
  { id: 'demo-notes', name: '示例记事本', category: 'notepad', command: 'C:\\Program Files\\Example\\Notes\\notes.exe' },
]
const DEMO_CANDIDATES = [
  { id: '', name: '示例浏览器', category: 'browser', command: 'C:\\Program Files\\Example\\Browser\\browser.exe', source: 'detected' },
  { id: '', name: '示例音乐', category: 'music', command: 'C:\\Program Files\\Example\\Music\\music.exe', source: 'detected' },
]
const DEMO_SETTINGS = {
  wakeWord: '小涵',
  userName: '演示用户',
  persona: '你是小涵，一位可靠、自然的桌面 AI 虚拟人伙伴。',
  replyLength: 'short',
  shareContext: true,
  ttsEnabled: false,
  ttsVoice: 'zh-CN-XiaoyiNeural',
  ttsRate: '+4%',
  desktopShell: true,
  appWhitelist: DEMO_APPS,
}
const DEMO_MESSAGES = [
  { role: 'user', text: '帮我把今天的 3 项进展整理成一句话。', time: 1797648000000 },
  { role: 'assistant', text: '好呀：桌面壳、语音链路和发布材料都已经完成。', time: 1797648001000 },
  { role: 'user', text: '再给我一句简短提醒。', time: 1797648002000 },
  { role: 'assistant', text: '发布前记得检查截图里的隐私信息。', time: 1797648003000 },
]
const DEMO_CONFIRMATION = {
  id: 'demo-confirmation',
  kind: 'open_website',
  title: '打开网页',
  detail: '小涵想用默认浏览器打开 https://example.com。',
  createdAt: 1797648004000,
}

async function capture(win, name, readLatest) {
  // offscreen 窗口通过 paint 事件给最新帧；等待多次绘制，避免拿到切换前的缓存帧。
  await win.webContents.executeJavaScript(
    'new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 350))))',
    true,
  )
  const deadline = Date.now() + 5000
  let image = readLatest()
  while (!image && Date.now() < deadline) {
    await sleep(100)
    image = readLatest()
  }
  if (!image) image = await win.webContents.capturePage()
  const file = path.join(outDir, name)
  fs.writeFileSync(file, image.toPNG())
  console.log('DEMO_SCREENSHOT ' + name + ' ' + image.getSize().width + 'x' + image.getSize().height)
}

app.whenReady().then(async () => {
  if (!bridge || !token) throw new Error('missing --bridge/--token')
  await session.defaultSession.cookies.set({
    url: bridge,
    name: 'xiaohan_shell_token',
    value: token,
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
  })

  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    show: false,
    skipTaskbar: true,
    backgroundColor: '#eef5ff',
    webPreferences: {
      offscreen: true,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  })
  let latestFrame = null
  let paintSeq = 0
  win.webContents.setFrameRate(30)
  win.webContents.on('paint', (_event, _dirty, image) => {
    latestFrame = image
    paintSeq += 1
  })
  const readLatest = () => latestFrame
  const consoleErrors = []
  win.webContents.on('console-message', (...params) => {
    try {
      let details = params[0]
      if (!details || typeof details !== 'object' || !('message' in details)) {
        details = { level: params[1], message: params[2] }
      }
      if (String(details.level) === '3' || String(details.level).includes('error')) {
        consoleErrors.push(String(details.message || '').slice(0, 300))
      }
    } catch { /* ignore */ }
  })

  await win.loadURL(bridge + '/shell/')
  await waitFor(win, `window.__xiaohanShellBooted === true && !!window.__xiaohanUi && !!window.__dshLive2dPet`)
  await win.webContents.executeJavaScript(`(() => {
    const key = 'dsh-live2d-pet.state.v1';
    let state = {};
    try { state = JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch { state = {}; }
    state.petId = 'ds-whale-girl';
    localStorage.setItem(key, JSON.stringify(state));
    location.reload();
  })()`, true).catch(() => {})

  await waitFor(win, `window.__xiaohanShellBooted === true
    && !!window.__xiaohanUi
    && !!window.__dshLive2dPet
    && !!document.querySelector('[data-stage] canvas')
    && typeof window.__dshLive2dPet.headBox === 'function'
    && !!window.__dshLive2dPet.headBox()
    && document.querySelector('[data-dsh-live2d-pet]')?.getBoundingClientRect().width > 80`, 30000)
  await sleep(700)

  const demoData = {
    state: {
      ok: true,
      busy: false,
      messages: DEMO_MESSAGES,
      sessionId: null,
      persona: '小涵',
      settings: DEMO_SETTINGS,
      desktopShellActive: true,
      confirmation: null,
      tasks: [],
    },
    confirmation: DEMO_CONFIRMATION,
    candidates: DEMO_CANDIDATES,
    categories: [
      { id: 'music', label: '音乐播放器' },
      { id: 'video', label: '视频播放器' },
      { id: 'browser', label: '浏览器' },
      { id: 'notepad', label: '记事本' },
      { id: 'other', label: '其他 / 系统工具' },
    ],
  }

  await win.webContents.executeJavaScript(`(() => {
    const demo = ${JSON.stringify(demoData)};
    const originalFetch = window.fetch.bind(window);
    window.__demoMode = 'hero';
    const json = (body, status = 200) => new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json; charset=utf-8' },
    });
    window.fetch = async (url, init) => {
      const target = String(url);
      if (target.includes('/api/xiaohan-pet/state')) {
        return json(Object.assign({}, demo.state, {
          confirmation: window.__demoMode === 'confirm' ? demo.confirmation : null,
        }));
      }
      if (target.includes('/api/xiaohan-pet/settings')) return json({ ok: true, settings: demo.state.settings });
      if (target.includes('/api/xiaohan-pet/apps/candidates')) {
        return json({ ok: true, candidates: demo.candidates, categories: demo.categories });
      }
      if (target.includes('/api/xiaohan-pet/tts')) return json({ ok: false, error: 'demo muted' }, 503);
      return originalFetch(url, init);
    };

    document.documentElement.style.setProperty('background',
      'radial-gradient(circle at 82% 18%, rgba(130,190,255,.30), transparent 28%), radial-gradient(circle at 14% 78%, rgba(255,190,220,.25), transparent 24%), linear-gradient(135deg,#eef6ff 0%,#f9fcff 48%,#eef2ff 100%)',
      'important');
    document.body.style.setProperty('background', 'transparent', 'important');

    const old = document.getElementById('xh-demo-brand');
    if (old) old.remove();
    const brand = document.createElement('div');
    brand.id = 'xh-demo-brand';
    brand.innerHTML = '<strong>小涵 · Live2D 桌面伙伴</strong><span>演示画面 · 虚构数据</span>';
    Object.assign(brand.style, {
      position: 'fixed', left: '22px', top: '20px', zIndex: '2147483647',
      display: 'flex', flexDirection: 'column', gap: '4px', padding: '11px 15px',
      borderRadius: '13px', background: 'rgba(255,255,255,.80)', color: '#24324a',
      border: '1px solid rgba(120,160,220,.26)', boxShadow: '0 10px 30px rgba(55,86,130,.12)',
      fontFamily: '"Microsoft YaHei UI", "Segoe UI", sans-serif', pointerEvents: 'none',
    });
    brand.querySelector('strong').style.cssText = 'font-size:17px;letter-spacing:.03em';
    brand.querySelector('span').style.cssText = 'font-size:12px;color:#60728f';
    document.body.appendChild(brand);
  })()`, true)

  let expectedPaint = paintSeq + 3
  const waitPaints = async () => {
    const deadline = Date.now() + 5000
    while (paintSeq < expectedPaint && Date.now() < deadline) await sleep(80)
    expectedPaint = paintSeq + 3
  }
  await waitPaints()

  // 触发一次 /state 拉取，把真实消息替换为虚构演示消息。
  await win.webContents.executeJavaScript(`document.querySelector('.xh-history-open').click()`, true)
  await waitFor(win, `window.__xiaohanUi.historyState().rendered >= 4`, 6000)
  await win.webContents.executeJavaScript(`document.querySelector('.xh-history-close').click()`, true)
  await waitFor(win, `document.querySelector('.xh-history').hidden === true`, 4000)

  // 01 · 桌面壳主画面
  await win.webContents.executeJavaScript(`(() => {
    window.__demoMode = 'hero';
    window.__xiaohanUi.resetDockPosition();
    window.__xiaohanUi.previewVoiceButton(true);
    window.__xiaohanUi.previewReply('演示回复：我已经准备好啦，随时可以开始。', { holdMs: 600000, lock: true, voice: false });
  })()`, true)
  await waitPaints()
  await capture(win, '01-desktop-shell.png', readLatest)

  // 02 · 聊天记录
  await win.webContents.executeJavaScript(`(() => {
    const bubble = document.querySelector('[data-bubble]');
    if (bubble) bubble.style.display = 'none';
    document.querySelector('.xh-history-open').click();
  })()`, true)
  await waitFor(win, `window.__xiaohanUi.historyState().open === true && window.__xiaohanUi.historyState().rendered >= 4`, 6000)
  await waitPaints()
  await capture(win, '02-chat-history.png', readLatest)

  // 03 · 设置面板
  await win.webContents.executeJavaScript(`(() => {
    document.querySelector('.xh-history-close').click();
    window.__demoMode = 'settings';
    document.querySelector('.xh-settings-open').click();
  })()`, true)
  await waitFor(win, `document.querySelector('.xh-settings').hidden === false
    && document.querySelectorAll('.xh-wl-row').length >= 3`, 8000)
  await waitPaints()
  await capture(win, '03-settings.png', readLatest)

  // 04 · 受控操作确认卡
  await win.webContents.executeJavaScript(`(() => {
    document.querySelector('.xh-set-cancel').click();
    window.__demoMode = 'confirm';
    document.querySelector('.xh-history-open').click();
  })()`, true)
  await waitFor(win, `document.querySelector('.xh-confirm').hidden === false`, 8000)
  await win.webContents.executeJavaScript(`document.querySelector('.xh-history-close').click(); window.__xiaohanUi.resetDockPosition();`, true)
  await waitPaints()
  await capture(win, '04-controlled-action.png', readLatest)

  console.log('DEMO_SCREENSHOT_CONSOLE_ERRORS ' + JSON.stringify(consoleErrors))
  console.log('DEMO_SCREENSHOTS_OK ' + outDir)
  app.exit(consoleErrors.length ? 1 : 0)
}).catch((error) => {
  console.error('DEMO_SCREENSHOTS_FAILED ' + String((error && error.stack) || error))
  app.exit(1)
})
