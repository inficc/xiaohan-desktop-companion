// Electron 无头（隐藏窗口）UI 冒烟测试：
// 1) 控制条默认位于桌宠头像上方、可拖动并持久化、双击恢复；
// 2) 聊天记录在控制条内展开，不出现旧独立对话框；
// 3) 语音回复气泡锁定，不被普通相位气泡覆盖；
// 4) DSH done/waiting/asking/failed 使用不同动效与提示音方案。
// 由 tools/run-shell-ui-smoke.cjs 启动，参数：--bridge=http://127.0.0.1:<port> --token=<token>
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
const tempDir = path.join(os.tmpdir(), 'xiaohan-ui-smoke-' + process.pid)
try {
  for (const entry of fs.readdirSync(os.tmpdir())) {
    if (!entry.startsWith('xiaohan-ui-smoke-') || entry === path.basename(tempDir)) continue
    try { fs.rmSync(path.join(os.tmpdir(), entry), { recursive: true, force: true }) } catch { /* ignore */ }
  }
} catch { /* ignore */ }
try { fs.mkdirSync(tempDir, { recursive: true }) } catch { /* ignore */ }
try { app.setPath('userData', tempDir) } catch { /* ignore */ }

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function waitFor(win, expression, timeoutMs = 15000) {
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

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

const READY = `window.__xiaohanShellBooted === true
  && !!window.__dshLive2dPet
  && !!window.__xiaohanUi
  && document.querySelector('[data-xiaohan-chat-root]')?.parentElement === document.body
  && window.__xiaohanUi.dockState().anchor !== 'floating'`

const GEOMETRY = `(() => {
  const pet = document.querySelector('[data-dsh-live2d-pet]');
  const dock = document.querySelector('[data-xiaohan-chat-root]');
  const stage = pet.querySelector('[data-stage]');
  const api = window.__dshLive2dPet;
  const pr = pet.getBoundingClientRect();
  const dr = dock.getBoundingClientRect();
  const sr = stage ? stage.getBoundingClientRect() : pr;
  let anchor = {
    left: pr.left,
    right: pr.right,
    top: pr.top,
    centerX: pr.left + pr.width / 2,
  };
  try {
    const head = api && typeof api.headBox === 'function' ? api.headBox() : null;
    if (head && typeof api.modelToStage === 'function') {
      const a = api.modelToStage(head.minX, head.minY);
      const b = api.modelToStage(head.maxX, head.maxY);
      if (a && b) {
        const l = sr.left + Math.min(a.x, b.x);
        const r = sr.left + Math.max(a.x, b.x);
        const t = sr.top + Math.min(a.y, b.y);
        if ([l, r, t].every(Number.isFinite)) {
          anchor = { left: l, right: r, top: t, centerX: (l + r) / 2 };
        }
      }
    }
  } catch { /* fall back to pet root */ }
  return {
    petRect: { left: pr.left, right: pr.right, top: pr.top, bottom: pr.bottom, width: pr.width, height: pr.height },
    dockRect: { left: dr.left, right: dr.right, top: dr.top, bottom: dr.bottom, width: dr.width, height: dr.height },
    anchor,
    position: getComputedStyle(dock).position,
    display: getComputedStyle(dock).display,
    state: window.__xiaohanUi.dockState(),
  };
})()`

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
    width: 1280,
    height: 800,
    show: false,
    skipTaskbar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  })
  const consoleErrors = []
  win.webContents.on('console-message', (...params) => {
    try {
      let details = params[0]
      if (!details || typeof details !== 'object' || !('message' in details)) {
        details = { level: params[1], message: params[2], line: params[3], sourceId: params[4] }
      }
      if (String(details.level) === '3' || String(details.level).includes('error')) {
        consoleErrors.push(String(details.message || '').slice(0, 300))
      }
    } catch { /* ignore */ }
  })
  await win.loadURL(bridge + '/shell/')
  await waitFor(win, READY, 20000)
  console.log('UI_SMOKE_STAGE boot')

  const geometry = await win.webContents.executeJavaScript(GEOMETRY, true)
  const controls = await win.webContents.executeJavaScript(`(() => {
    const dock = document.querySelector('[data-xiaohan-chat-root]');
    return {
      hasFab: !!document.querySelector('.xh-fab'),
      hasOldPanel: !!document.querySelector('.xh-panel'),
      hasOldLayer: !!document.querySelector('.xh-layer'),
      dockInBody: dock.parentElement === document.body,
      hasVoice: !!dock.querySelector('.xh-voice'),
      hasTts: !!dock.querySelector('.xh-tts'),
      hasKeyboard: !!dock.querySelector('.xh-keyboard'),
      hasHistory: !!dock.querySelector('.xh-history-open'),
      hasSettings: !!dock.querySelector('.xh-settings-open'),
      hasDragHandle: !!dock.querySelector('.xh-drag'),
      settingsHidden: dock.querySelector('.xh-settings').hidden,
      historyHidden: dock.querySelector('.xh-history').hidden,
      quickHidden: dock.querySelector('.xh-quick').hidden,
      voicebarHidden: dock.querySelector('.xh-voicebar').hidden,
      confirmHidden: dock.querySelector('.xh-confirm').hidden,
      errors: Array.isArray(window.__errors) ? window.__errors.slice(0, 5) : [],
    };
  })()`, true)
  const initial = Object.assign({}, geometry, controls)

  assert(initial.hasFab === false && initial.hasOldPanel === false && initial.hasOldLayer === false, 'old separate dialog still exists')
  assert(initial.dockInBody === true, 'voice dock should be mounted directly on document.body')
  assert(initial.hasVoice && initial.hasTts && initial.hasKeyboard && initial.hasHistory && initial.hasSettings && initial.hasDragHandle, 'voice dock controls missing')
  assert(initial.settingsHidden && initial.historyHidden && initial.quickHidden && initial.voicebarHidden && initial.confirmHidden, 'dock subpanels should start hidden')
  assert(initial.position === 'fixed', 'dock should be position:fixed, got ' + initial.position)
  assert(initial.state.positioned === false && initial.state.position === 'default', 'fresh dock should use default placement')
  assert(initial.dockRect.width >= 150 && initial.dockRect.height >= 28, 'dock collapsed: ' + JSON.stringify(initial.dockRect))
  assert(initial.dockRect.left >= 0 && initial.dockRect.right <= 1280 && initial.dockRect.top >= 0 && initial.dockRect.bottom <= 800, 'dock is outside viewport: ' + JSON.stringify(initial.dockRect))
  assert(initial.dockRect.bottom <= initial.anchor.top + 2, 'dock should sit above the pet head: ' + JSON.stringify({ dock: initial.dockRect, anchor: initial.anchor }))
  assert(Math.abs((initial.dockRect.left + initial.dockRect.right) / 2 - initial.anchor.centerX) <= 12, 'dock should be horizontally centered above the pet head')

  // 语音唤醒按钮：关闭与打开状态必须有明显不同的视觉样式。
  const voiceStates = await win.webContents.executeJavaScript(`(async () => {
    const off = window.__xiaohanUi.voiceButtonState();
    window.__xiaohanUi.previewVoiceButton(true);
    await new Promise((resolve) => setTimeout(resolve, 260));
    const on = window.__xiaohanUi.voiceButtonState();
    window.__xiaohanUi.previewVoiceButton(false);
    await new Promise((resolve) => setTimeout(resolve, 260));
    const reset = window.__xiaohanUi.voiceButtonState();
    return { off, on, reset };
  })()`, true)
  assert(voiceStates.off.pressed === 'false' && voiceStates.off.classOn === false && voiceStates.off.state === 'off', 'voice button should start visually off')
  assert(voiceStates.on.pressed === 'true' && voiceStates.on.classOn === true && voiceStates.on.state === 'on', 'voice button should expose an on state')
  assert(voiceStates.on.background !== voiceStates.off.background || voiceStates.on.boxShadow !== voiceStates.off.boxShadow, 'voice button on/off styles are not visually distinct: ' + JSON.stringify(voiceStates))
  assert(voiceStates.reset.pressed === 'false' && voiceStates.reset.classOn === false, 'voice button preview did not restore off state')
  console.log('UI_SMOKE_STAGE voice-button')

  // 设置与软件白名单：用页面内 mock 隔离真实设置，验证分类、候选加入、手动添加与保存请求。
  const whitelistTest = await win.webContents.executeJavaScript(`(async () => {
    const originalFetch = window.fetch;
    const defaultApps = [
      { id: 'notepad', name: '记事本', category: 'notepad', command: 'notepad.exe' },
      { id: 'calculator', name: '计算器', category: 'other', command: 'calc.exe' },
      { id: 'explorer', name: '文件资源管理器', category: 'other', command: 'explorer.exe' },
      { id: 'paint', name: '画图', category: 'other', command: 'mspaint.exe' },
      { id: 'edge', name: 'Microsoft Edge', category: 'browser', command: 'msedge.exe' },
    ];
    const candidates = [
      { id: '', name: '示例音乐', category: 'music', command: 'C:\\\\Program Files\\\\Example\\\\Music\\\\music.exe', source: 'detected' },
      { id: '', name: '示例视频', category: 'video', command: 'C:\\\\Program Files\\\\Example\\\\Video\\\\video.exe', source: 'detected' },
      { id: '', name: '示例浏览器', category: 'browser', command: 'C:\\\\Program Files\\\\Example\\\\Browser\\\\browser.exe', source: 'detected' },
      { id: '', name: '示例记事本', category: 'notepad', command: 'C:\\\\Program Files\\\\Example\\\\Notes\\\\notes.exe', source: 'detected' },
    ];
    let currentSettings = {
      wakeWord: '小涵', replyLength: 'short', shareContext: true, ttsEnabled: true,
      ttsVoice: 'zh-CN-XiaoyiNeural', userName: '示例用户', persona: '测试人设', desktopShell: true, appWhitelist: defaultApps,
    };
    let savedPayload = null;
    window.fetch = async (url, init) => {
      const target = String(url);
      if (target.endsWith('/api/xiaohan-pet/apps/candidates')) {
        return new Response(JSON.stringify({ ok: true, candidates }), {
          status: 200, headers: { 'content-type': 'application/json' },
        });
      }
      if (target.endsWith('/api/xiaohan-pet/settings')) {
        if (String(init && init.method || 'GET').toUpperCase() === 'POST') {
          savedPayload = JSON.parse(String(init.body || '{}'));
          currentSettings = Object.assign({}, currentSettings, savedPayload);
        }
        return new Response(JSON.stringify({ ok: true, settings: currentSettings }), {
          status: 200, headers: { 'content-type': 'application/json' },
        });
      }
      return originalFetch.call(window, url, init);
    };
    try {
      document.querySelector('.xh-settings-open').click();
      await new Promise((resolve) => setTimeout(resolve, 220));
      const panel = document.querySelector('.xh-settings');
      if (panel.hidden) throw new Error('settings panel did not open');
      const deadline = Date.now() + 4000;
      while (Date.now() < deadline && window.__xiaohanUi.whitelistState().candidateChips < 4) {
        await new Promise((resolve) => setTimeout(resolve, 60));
      }
      const initial = window.__xiaohanUi.whitelistState();
      const categoryLabels = Array.from(document.querySelector('.xh-wl-category').options).map((option) => option.textContent);
      const musicChip = Array.from(document.querySelectorAll('.xh-wl-chip')).find((chip) => chip.textContent.includes('示例音乐'));
      if (!musicChip) throw new Error('music candidate chip missing');
      musicChip.click();
      document.querySelector('.xh-set-username').value = '演示用户';
      document.querySelector('.xh-wl-add').click();
      const rows = Array.from(document.querySelectorAll('.xh-wl-row'));
      const manual = rows[rows.length - 1];
      manual.querySelector('.xh-wl-category').value = 'video';
      manual.querySelector('.xh-wl-name').value = '测试视频播放器';
      manual.querySelector('.xh-wl-command').value = 'C:\\\\Apps\\\\DemoVideo.exe';
      manual.querySelector('.xh-wl-command').dispatchEvent(new Event('input', { bubbles: true }));
      const beforeSave = window.__xiaohanUi.whitelistState();
      const panelRect = panel.getBoundingClientRect();
      const settingsRect = {
        width: Math.round(panelRect.width),
        height: Math.round(panelRect.height),
        left: Math.round(panelRect.left),
        top: Math.round(panelRect.top),
        right: Math.round(panelRect.right),
        bottom: Math.round(panelRect.bottom),
      };
      document.querySelector('.xh-set-save').click();
      const saveDeadline = Date.now() + 3000;
      while (Date.now() < saveDeadline && !savedPayload) {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      const messageDeadline = Date.now() + 2000;
      while (Date.now() < messageDeadline && !document.querySelector('.xh-set-msg').textContent.includes('已保存')) {
        await new Promise((resolve) => setTimeout(resolve, 40));
      }
      return {
        initial,
        categoryLabels,
        beforeSave,
        savedPayload,
        message: document.querySelector('.xh-set-msg').textContent,
        settingsRect,
      };
    } finally {
      window.fetch = originalFetch;
    }
  })()`, true)
  assert(whitelistTest.initial.rows === 5, 'default whitelist should start with 5 entries: ' + JSON.stringify(whitelistTest.initial))
  assert(whitelistTest.initial.candidateChips >= 4, 'candidate chips did not load')
  for (const label of ['音乐播放器', '视频播放器', '浏览器', '记事本']) {
    assert(whitelistTest.categoryLabels.includes(label), 'whitelist category missing: ' + label)
  }
  assert(whitelistTest.beforeSave.rows === 7, 'candidate/manual rows were not added: ' + JSON.stringify(whitelistTest.beforeSave))
  const savedApps = whitelistTest.savedPayload && whitelistTest.savedPayload.appWhitelist
  assert(whitelistTest.savedPayload && whitelistTest.savedPayload.userName === '演示用户', 'save did not include userName')
  assert(Array.isArray(savedApps) && savedApps.length === 7, 'save did not include appWhitelist: ' + JSON.stringify(whitelistTest.savedPayload))
  assert(['music', 'video', 'browser', 'notepad'].every((category) => savedApps.some((entry) => entry.category === category)), 'saved whitelist does not cover all requested categories')
  assert(savedApps.some((entry) => entry.name === '测试视频播放器' && entry.command === 'C:\\Apps\\DemoVideo.exe'), 'manually added whitelist app missing from saved payload')
  assert(whitelistTest.message.includes('已保存'), 'whitelist save did not report success: ' + whitelistTest.message)
  await waitFor(win, 'document.querySelector(".xh-settings").hidden === true', 4000)
  const settingsRect = whitelistTest.settingsRect
  assert(settingsRect.width >= 220 && settingsRect.height >= 120, 'settings popover collapsed: ' + JSON.stringify(settingsRect))
  assert(settingsRect.left >= 0 && settingsRect.right <= 1280 && settingsRect.top >= 0 && settingsRect.bottom <= 800, 'settings popover is clipped outside viewport: ' + JSON.stringify(settingsRect))
  console.log('UI_SMOKE_STAGE whitelist')

  await win.webContents.executeJavaScript('document.querySelector(".xh-keyboard").click()', true)
  await waitFor(win, 'document.querySelector(".xh-quick").hidden === false', 4000)
  const quickRect = await win.webContents.executeJavaScript(`(() => { const r = document.querySelector('.xh-quick').getBoundingClientRect(); return { width: Math.round(r.width), height: Math.round(r.height) }; })()`, true)
  assert(quickRect.width >= 220 && quickRect.height >= 34, 'text input popover collapsed: ' + JSON.stringify(quickRect))
  await win.webContents.executeJavaScript('document.querySelector(".xh-input").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))', true)
  await waitFor(win, 'document.querySelector(".xh-quick").hidden === true', 4000)
  console.log('UI_SMOKE_STAGE keyboard')

  // 聊天记录：点击控制条按钮查看，内容来自 /state 消息。
  await win.webContents.executeJavaScript('document.querySelector(".xh-history-open").click()', true)
  await waitFor(win, 'window.__xiaohanUi.historyState().open === true && window.__xiaohanUi.historyState().rendered > 0', 6000)
  const history = await win.webContents.executeJavaScript(`(() => {
    const panel = document.querySelector('.xh-history');
    const list = document.querySelector('.xh-history-list');
    const r = panel.getBoundingClientRect();
    const rows = Array.from(list.querySelectorAll('.xh-msg'));
    return {
      state: window.__xiaohanUi.historyState(),
      rows: rows.length,
      roles: Array.from(new Set(rows.map((row) => row.dataset.role))),
      width: Math.round(r.width),
      height: Math.round(r.height),
      left: Math.round(r.left),
      top: Math.round(r.top),
      right: Math.round(r.right),
      bottom: Math.round(r.bottom),
    };
  })()`, true)
  assert(history.state.rendered === history.rows && history.rows > 0, 'history rows did not render')
  assert(history.roles.includes('user') && history.roles.includes('assistant'), 'history should include both roles: ' + JSON.stringify(history.roles))
  assert(history.width >= 240 && history.height >= 60, 'history popover collapsed: ' + JSON.stringify(history))
  assert(history.left >= 0 && history.right <= 1280 && history.top >= 0 && history.bottom <= 800, 'history popover is clipped outside viewport: ' + JSON.stringify(history))

  // 打开文字输入时，历史面板应互斥关闭。
  await win.webContents.executeJavaScript('document.querySelector(".xh-keyboard").click()', true)
  await waitFor(win, 'window.__xiaohanUi.historyState().open === false && document.querySelector(".xh-quick").hidden === false', 4000)
  await win.webContents.executeJavaScript('document.querySelector(".xh-input").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))', true)
  await waitFor(win, 'document.querySelector(".xh-quick").hidden === true', 4000)
  console.log('UI_SMOKE_STAGE history')

  // 桌宠自带动作/装扮面板打开时控制条临时让位，关闭后恢复。
  await win.webContents.executeJavaScript(`(() => {
    const hit = document.querySelector('[data-hit]');
    if (hit) hit.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2 }));
  })()`, true)
  const panelOpened = await waitFor(win, '!!document.querySelector("[data-dsh-live2d-pet] [data-panel]")', 4000).catch(() => false)
  let dockHiddenForPetPanel = null
  if (panelOpened) {
    await waitFor(win, '(() => { const d = document.querySelector("[data-xiaohan-chat-root]"); return d.dataset.petPanel === "open" && getComputedStyle(d).display === "none"; })()', 4000)
    dockHiddenForPetPanel = true
    await win.webContents.executeJavaScript('document.querySelector("[data-dsh-live2d-pet] [data-panel] [data-close]").click()', true)
    await waitFor(win, '(() => { const d = document.querySelector("[data-xiaohan-chat-root]"); return d.dataset.petPanel === "closed" && getComputedStyle(d).display !== "none"; })()', 4000)
  }
  console.log('UI_SMOKE_STAGE pet-panel')

  // 实时语音回复气泡：走完整的语音 send() → /chat → 锁定气泡 → /tts 路径。
  // 只替换页面内的网络函数，不向真实小涵会话发消息。
  const replyText = '这是一条实时语音回复气泡测试，应该稳稳留在小涵身边。'
  const voiceSend = await win.webContents.executeJavaScript(`(async () => {
    const originalFetch = window.fetch;
    const reply = ${JSON.stringify(replyText)};
    const before = window.__xiaohanUi.historyState().count;
    window.fetch = async (url, init) => {
      const target = String(url);
      if (target.endsWith('/api/xiaohan-pet/chat')) {
        return new Response(JSON.stringify({ ok: true, text: reply, time: Date.now() }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (target.endsWith('/api/xiaohan-pet/tts')) {
        return new Response(JSON.stringify({ ok: false, error: 'smoke tts skipped' }), {
          status: 503,
          headers: { 'content-type': 'application/json' },
        });
      }
      return originalFetch.call(window, url, init);
    };
    try {
      await window.__xiaohanUi.sendVoiceTest('语音气泡回归测试');
      await new Promise((resolve) => setTimeout(resolve, 220));
      const bubble = document.querySelector('[data-dsh-live2d-pet] [data-bubble]');
      return {
        reply,
        before,
        after: window.__xiaohanUi.historyState().count,
        bubble: bubble ? bubble.textContent : '',
        state: window.__dshLive2dPet.bubbleState(),
        status: document.querySelector('.xh-status').textContent,
      };
    } finally {
      window.fetch = originalFetch;
    }
  })()`, true)
  assert(voiceSend.after === voiceSend.before + 2, 'voice send did not append user + assistant messages: ' + JSON.stringify(voiceSend))
  await waitFor(win, `(() => { const b = document.querySelector('[data-dsh-live2d-pet] [data-bubble]'); return !!(b && b.hasAttribute('data-placed') && b.textContent.includes(${JSON.stringify(replyText)})); })()`, 5000)
  const bubbleBefore = await win.webContents.executeJavaScript('window.__dshLive2dPet.bubbleState()', true)
  const phaseOverwrite = await win.webContents.executeJavaScript(`window.__dshLive2dPet.showBubble('普通相位气泡不应覆盖语音回复', 4200)`, true)
  await sleep(100)
  const bubbleAfter = await win.webContents.executeJavaScript(`(() => {
    const b = document.querySelector('[data-dsh-live2d-pet] [data-bubble]');
    return { text: b ? b.textContent : '', state: window.__dshLive2dPet.bubbleState() };
  })()`, true)
  assert(bubbleBefore.locked === true && bubbleBefore.remainingMs > 1000, 'voice reply bubble was not locked: ' + JSON.stringify(bubbleBefore))
  assert(phaseOverwrite === false, 'ordinary phase bubble should be rejected while a voice reply is locked')
  assert(bubbleAfter.text.includes(replyText) && bubbleAfter.state.text === bubbleBefore.text, 'voice reply bubble was overwritten: ' + JSON.stringify(bubbleAfter))
  assert(!voiceSend.status.includes(replyText), 'speech failure should stay in status pill, not replace the reply bubble')
  console.log('UI_SMOKE_STAGE bubble')

  // DSH 状态反馈：done / waiting / asking / failed 各自触发不同动作类与不同声音方案。
  const feedback = []
  for (const phase of ['done', 'waiting', 'asking', 'failed']) {
    const accepted = await win.webContents.executeJavaScript(`window.__xiaohanUi.simulatePhase(${JSON.stringify(phase)}, { silent: true, key: "smoke-${phase}-" + Date.now() })`, true)
    assert(accepted === true, 'phase feedback not accepted for ' + phase)
    feedback.push(await win.webContents.executeJavaScript(`(() => ({ state: window.__xiaohanUi.feedbackState(), reaction: window.__xiaohanUi.petReaction() }))()`, true))
  }
  const actions = feedback.map((item) => item.state && item.state.action)
  const sounds = feedback.map((item) => item.state && item.state.soundPhase)
  assert(new Set(actions).size === 4, 'phase actions are not distinct: ' + JSON.stringify(actions))
  assert(new Set(sounds).size === 4, 'phase sounds are not distinct: ' + JSON.stringify(sounds))
  assert(feedback.map((item) => item.reaction).join(',') === 'done,waiting,asking,failed', 'pet reaction attributes did not follow phases')
  await sleep(1100)
  const reactionCleared = await win.webContents.executeJavaScript('window.__xiaohanUi.petReaction()', true)
  assert(reactionCleared === '', 'pet reaction attribute did not clear after animation, got ' + reactionCleared)
  console.log('UI_SMOKE_STAGE feedback')

  // 拖动控制条：pointerdown → pointermove → pointerup，位置应改变并写入 localStorage。
  const drag = await win.webContents.executeJavaScript(`(() => {
    const dock = document.querySelector('[data-xiaohan-chat-root]');
    const grip = dock.querySelector('.xh-drag');
    const before = dock.getBoundingClientRect();
    const gr = grip.getBoundingClientRect();
    const startX = gr.left + 6;
    const startY = gr.top + 6;
    const targetLeft = 280;
    const targetTop = 280;
    const common = { bubbles: true, cancelable: true, button: 0, pointerId: 41 };
    grip.dispatchEvent(new PointerEvent('pointerdown', Object.assign({}, common, { clientX: startX, clientY: startY })));
    window.dispatchEvent(new PointerEvent('pointermove', Object.assign({}, common, { clientX: targetLeft + (startX - before.left), clientY: targetTop + (startY - before.top) })));
    window.dispatchEvent(new PointerEvent('pointerup', Object.assign({}, common, { clientX: targetLeft + (startX - before.left), clientY: targetTop + (startY - before.top) })));
    const after = dock.getBoundingClientRect();
    return {
      before: { left: before.left, top: before.top },
      after: { left: after.left, top: after.top },
      state: window.__xiaohanUi.dockState(),
      saved: localStorage.getItem('xiaohan-live2d-pet.dock.position.v1'),
    };
  })()`, true)
  const saved = drag.saved ? JSON.parse(drag.saved) : null
  assert(drag.state.positioned === true && drag.state.position === 'custom', 'drag did not switch dock to custom position')
  assert(Math.abs(drag.after.left - 280) <= 4 && Math.abs(drag.after.top - 280) <= 4, 'drag did not move dock to requested point: ' + JSON.stringify(drag))
  assert(saved && Math.abs(saved.x - 280) <= 4 && Math.abs(saved.y - 280) <= 4, 'dock position was not persisted: ' + drag.saved)
  console.log('UI_SMOKE_STAGE drag')

  // 重新加载同一页面，位置应从 localStorage 恢复；双击拖动柄回到桌宠上方。
  win.webContents.reload()
  await waitFor(win, READY + ' && window.__xiaohanUi.dockState().positioned === true', 20000)
  const restored = await win.webContents.executeJavaScript(GEOMETRY, true)
  assert(restored.state.positioned === true && restored.state.position === 'custom', 'dock position did not restore after reload')
  assert(Math.abs(restored.dockRect.left - 280) <= 4 && Math.abs(restored.dockRect.top - 280) <= 4, 'restored dock position is wrong: ' + JSON.stringify(restored.dockRect))
  await win.webContents.executeJavaScript(`document.querySelector('.xh-drag').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))`, true)
  await waitFor(win, 'window.__xiaohanUi.dockState().positioned === false && window.__xiaohanUi.dockState().anchor !== "floating"', 5000)
  const reset = await win.webContents.executeJavaScript(GEOMETRY, true)
  const resetSaved = await win.webContents.executeJavaScript(`localStorage.getItem('xiaohan-live2d-pet.dock.position.v1')`, true)
  assert(reset.dockRect.bottom <= reset.anchor.top + 2, 'double-click did not restore dock above pet head')
  assert(resetSaved === null, 'double-click did not clear saved dock position: ' + resetSaved)
  console.log('UI_SMOKE_STAGE reload-reset')

  // Haru 是可选的第三方示例模型，公开仓库首批不包含它。只有本机存在 Haru 时才运行
  // 这段专属相位动作断言；没有时明确记录 skipped，而不是让整套 UI 冒烟失败。
  const haruAvailable = await win.webContents.executeJavaScript(`
    fetch('/api/live2d-pet/catalog', { cache: 'no-store' })
      .then((response) => response.ok ? response.json() : null)
      .then((data) => JSON.stringify(data || null).includes('"haru"'))
      .catch(() => false)
  `, true)
  const haruPhases = []
  if (haruAvailable) {
    await win.webContents.executeJavaScript(`(() => {
      const key = 'dsh-live2d-pet.state.v1';
      let state = {};
      try { state = JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch { state = {}; }
      state.petId = 'haru';
      localStorage.setItem(key, JSON.stringify(state));
      location.reload();
    })()`).catch(() => { /* reload destroys the execution context */ })
    await waitFor(win, `window.__xiaohanShellBooted === true
      && !!window.__dshLive2dPet
      && Array.isArray(window.__dshLive2dPet.groups?.().HaruDone)
      && Array.isArray(window.__dshLive2dPet.groups?.().HaruWait)
      && Array.isArray(window.__dshLive2dPet.groups?.().HaruAsk)
      && Array.isArray(window.__dshLive2dPet.groups?.().HaruFailed)
      && document.querySelector('[data-dsh-live2d-pet]')?.dataset.phase === 'idle'`, 20000)
    await sleep(250)
    for (const phase of ['done', 'waiting', 'asking', 'failed']) {
      await win.webContents.executeJavaScript(`window.dispatchEvent(new CustomEvent('dsh-live2d-pet:local-phase', { detail: { phase: ${JSON.stringify(phase)} } }))`, true)
      await waitFor(win, `document.querySelector('[data-dsh-live2d-pet]')?.dataset.phase === ${JSON.stringify(phase)}`, 4000)
      await sleep(160)
      haruPhases.push(await win.webContents.executeJavaScript(`(() => {
        const pet = document.querySelector('[data-dsh-live2d-pet]');
        return { phase: pet.dataset.phase, motion: pet.dataset.motion };
      })()`, true))
    }
    assert(haruPhases.map((item) => item.motion).join(',') === 'HaruDone,HaruWait,HaruAsk,HaruFailed', 'Haru phase motions did not map distinctly: ' + JSON.stringify(haruPhases))
    console.log('UI_SMOKE_STAGE haru')
  } else {
    console.log('UI_SMOKE_STAGE haru-skipped')
  }

  const summary = {
    ok: true,
    initial,
    settingsRect,
    voiceStates,
    whitelist: {
      initial: whitelistTest.initial,
      categories: whitelistTest.categoryLabels,
      beforeSave: whitelistTest.beforeSave,
      savedApps,
      message: whitelistTest.message,
    },
    quickRect,
    history,
    petPanelOpened: !!panelOpened,
    dockHiddenForPetPanel,
    bubble: { before: bubbleBefore, after: bubbleAfter, phaseOverwrite },
    feedback,
    drag: { before: drag.before, after: drag.after, saved, restored: restored.dockRect, reset: reset.dockRect },
    haruPhases,
    haruSkipped: !haruAvailable,
    consoleErrors,
  }
  console.log('UI_SMOKE_RESULT ' + JSON.stringify(summary))
  app.exit(0)
}).catch((error) => {
  console.error('UI_SMOKE_FAILED ' + String((error && error.stack) || error))
  app.exit(1)
})
