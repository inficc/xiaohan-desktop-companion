// 软件白名单回归：分类校验、命令安全、设置 patch、动作实时读取白名单、候选发现。
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import {
  APP_CATEGORIES,
  DEFAULT_APP_WHITELIST,
  appsMapFromWhitelist,
  createXiaohanActions,
  discoverAppCandidates,
  normalizeAppCommand,
  parseAppWhitelist,
} from '../pet/lib/xiaohan-actions.js'
import {
  applyXiaohanSettingsPatch,
  installXiaohan,
  normalizeLoadedSettings,
} from '../pet/lib/xiaohan.js'

const custom = [
  { id: 'demo-music', name: '示例音乐', category: 'music', command: 'C:\\Program Files\\Example\\Music\\music.exe' },
  { id: 'demo-video', name: '示例视频', category: 'video', command: 'C:\\Program Files\\Example\\Video\\video.exe' },
  { id: 'demo-browser', name: '示例浏览器', category: 'browser', command: 'C:\\Program Files\\Example\\Browser\\browser.exe' },
  { id: 'demo-notes', name: '示例记事本', category: 'notepad', command: '"C:\\Program Files\\Example\\Notes\\notes.exe"' },
]

const parsed = parseAppWhitelist(custom)
assert.equal(parsed.ok, true)
assert.equal(parsed.entries.length, 4)
assert.deepEqual(parsed.entries.map((entry) => entry.category), ['music', 'video', 'browser', 'notepad'])
assert.equal(parsed.entries[3].command, 'C:\\Program Files\\Example\\Notes\\notes.exe')

assert.equal(parseAppWhitelist('not-an-array').ok, false)
assert.equal(parseAppWhitelist([{ name: '命令提示符', category: 'other', command: 'cmd.exe' }]).ok, false)
assert.equal(parseAppWhitelist([{ name: 'PowerShell', category: 'other', command: 'powershell.exe' }]).ok, false)
assert.equal(parseAppWhitelist([{ name: '带参数', category: 'other', command: 'notepad.exe --foo' }]).ok, false)
assert.equal(parseAppWhitelist([{ name: '脚本', category: 'other', command: 'C:\\temp\\run.cmd' }]).ok, false)
assert.equal(parseAppWhitelist([
  { name: 'A', category: 'music', command: 'C:\\Apps\\a.exe' },
  { name: 'B', category: 'video', command: 'c:\\apps\\A.EXE' },
]).ok, false)
assert.equal(normalizeAppCommand('"C:\\Program Files\\App\\demo.exe"'), 'C:\\Program Files\\App\\demo.exe')

const defaults = normalizeLoadedSettings({})
assert.equal(defaults.userName, '你')
assert.match(defaults.persona, /第二人称「你」/)
assert.ok(DEFAULT_APP_WHITELIST.length >= 5)
assert.ok(defaults.appWhitelist.some((entry) => entry.category === 'notepad'))
assert.ok(defaults.appWhitelist.some((entry) => entry.category === 'browser'))
assert.deepEqual([...new Set(defaults.appWhitelist.map((entry) => entry.category))].sort(), ['browser', 'notepad', 'other'].sort())

const patched = applyXiaohanSettingsPatch(defaults, { appWhitelist: custom })
assert.equal(patched.ok, true)
assert.equal(patched.settings.appWhitelist.length, 4)
assert.deepEqual(patched.settings.appWhitelist.map((entry) => entry.category),
  ['music', 'video', 'browser', 'notepad'])
assert.equal(applyXiaohanSettingsPatch(defaults, { appWhitelist: [{ name: '坏程序', category: 'music', command: 'cmd.exe' }] }).ok, false)
assert.equal(applyXiaohanSettingsPatch(defaults, { appWhitelist: [] }).ok, true)
const named = applyXiaohanSettingsPatch(defaults, { userName: '测试用户' })
assert.equal(named.ok, true)
assert.equal(named.settings.userName, '测试用户')
assert.match(named.settings.persona, /称呼对方为「测试用户」/)
assert.equal(applyXiaohanSettingsPatch(defaults, { userName: 'x'.repeat(25) }).ok, false)
const resetName = applyXiaohanSettingsPatch(named.settings, { userName: '   ' })
assert.equal(resetName.ok, true)
assert.equal(resetName.settings.userName, '你')
assert.match(resetName.settings.persona, /第二人称「你」/)

let whitelist = patched.settings.appWhitelist
let confirmCalls = 0
const launched = []
const actions = createXiaohanActions({
  confirm: async () => { confirmCalls += 1; return true },
  note: () => {},
  home: join(tmpdir(), 'xiaohan-actions-test-home'),
  getApps: () => appsMapFromWhitelist(whitelist),
  launch: async (command, args) => { launched.push({ command, args }); return { ok: true } },
})
const registered = {}
actions.register({ tools: { register(definition) { registered[definition.name] = definition } } })
assert.ok(registered.xiaohan_open_app)
assert.equal(Object.prototype.hasOwnProperty.call(registered.xiaohan_open_app.parameters.properties.app, 'enum'), false,
  'app enum must stay dynamic instead of being frozen at registration')

const opened = await registered.xiaohan_open_app.execute({ app: 'demo-music' })
assert.equal(opened.ok, true)
assert.equal(confirmCalls, 1)
assert.equal(launched.length, 1)
assert.equal(launched[0].command, custom[0].command)
assert.deepEqual(launched[0].args, [])

whitelist = []
const missing = await registered.xiaohan_open_app.execute({ app: 'demo-music' })
assert.equal(missing.ok, false)
assert.match(missing.message, /白名单为空/)
assert.equal(confirmCalls, 1, 'unlisted app must be rejected before asking for confirmation')

let deniedLaunchCount = 0
const deniedActions = createXiaohanActions({
  confirm: async () => false,
  note: () => {},
  home: join(tmpdir(), 'xiaohan-actions-test-home'),
  getApps: () => appsMapFromWhitelist(patched.settings.appWhitelist),
  launch: async () => { deniedLaunchCount += 1; return { ok: true } },
})
const deniedDefs = {}
deniedActions.register({ tools: { register(definition) { deniedDefs[definition.name] = definition } } })
const denied = await deniedDefs.xiaohan_open_app.execute({ app: 'demo-video' })
assert.equal(denied.ok, false)
assert.equal(denied.denied, true)
assert.equal(deniedLaunchCount, 0)

const builtinCandidates = await discoverAppCandidates({ force: true, skipDetect: true })
assert.ok(builtinCandidates.length >= 5)
assert.ok(builtinCandidates.every((entry) => APP_CATEGORIES.includes(entry.category)))
assert.ok(builtinCandidates.some((entry) => entry.category === 'browser'))
assert.ok(builtinCandidates.some((entry) => entry.category === 'notepad'))

const discovered = await discoverAppCandidates({ force: true, timeoutMs: 12000 })
assert.ok(Array.isArray(discovered))
assert.ok(discovered.every((entry) => APP_CATEGORIES.includes(entry.category)))
assert.ok(discovered.every((entry) => normalizeAppCommand(entry.command) !== null))

// Host route integration without starting DSH: GET/POST /settings and candidate route.
const tempHome = mkdtempSync(join(tmpdir(), 'xiaohan-app-whitelist-'))
let route = null
const disposers = []
const host = {
  webServer: {
    register(next) {
      route = next
      return () => {}
    },
  },
  effect(fn) {
    try {
      const dispose = fn()
      if (typeof dispose === 'function') disposers.push(dispose)
    } catch { /* optional host service */ }
    return () => {}
  },
  on() { return () => {} },
  get() { return undefined },
  agentDefaultModel: {
    currentSelection() {
      return { provider: 'deepseek-account', model: 'deepseek-flash' }
    },
  },
}

async function callRoute(method, pathname, body) {
  assert.ok(route, 'xiaohan route was not registered')
  const payload = body === undefined ? [] : [Buffer.from(JSON.stringify(body), 'utf8')]
  const request = Readable.from(payload)
  request.headers = {
    host: '127.0.0.1:63542',
    ...(body === undefined ? {} : { 'content-type': 'application/json' }),
  }
  request.method = method
  request.url = pathname
  request.socket = { remoteAddress: '127.0.0.1' }
  const chunks = []
  const response = {
    statusCode: 200,
    headers: {},
    writeHead(status, headers) {
      this.statusCode = status
      this.headers = headers
      return this
    },
    write(chunk) {
      if (chunk !== undefined) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)))
      return true
    },
    end(chunk) {
      if (chunk !== undefined && chunk !== null) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)))
      return this
    },
    on() { return this },
    once() { return this },
  }
  await route.handler(request, response)
  const text = Buffer.concat(chunks).toString('utf8')
  let parsed = null
  try { parsed = text ? JSON.parse(text) : null } catch { /* keep null */ }
  return { status: response.statusCode, body: parsed, text }
}

try {
  installXiaohan(host, { home: tempHome })
  const initial = await callRoute('GET', '/api/xiaohan-pet/settings')
  assert.equal(initial.status, 200)
  assert.equal(initial.body.ok, true)
  assert.equal(initial.body.settings.appWhitelist.length, 5)

  const updated = await callRoute('POST', '/api/xiaohan-pet/settings', { appWhitelist: custom })
  assert.equal(updated.status, 200, updated.text)
  assert.equal(updated.body.settings.appWhitelist.length, 4)
  assert.deepEqual(updated.body.settings.appWhitelist.map((entry) => entry.category),
    ['music', 'video', 'browser', 'notepad'])

  const namedRoute = await callRoute('POST', '/api/xiaohan-pet/settings', { userName: '演示用户' })
  assert.equal(namedRoute.status, 200, namedRoute.text)
  assert.equal(namedRoute.body.settings.userName, '演示用户')

  const persisted = JSON.parse(readFileSync(join(tempHome, 'xiaohan-pet', 'state.json'), 'utf8'))
  assert.equal(persisted.settings.appWhitelist.length, 4)
  assert.equal(persisted.settings.appWhitelist[0].name, '示例音乐')
  assert.equal(persisted.settings.userName, '演示用户')

  const invalid = await callRoute('POST', '/api/xiaohan-pet/settings', {
    appWhitelist: [{ name: '危险程序', category: 'other', command: 'cmd.exe' }],
  })
  assert.equal(invalid.status, 400)
  assert.equal(invalid.body.ok, false)

  const candidatesResponse = await callRoute('GET', '/api/xiaohan-pet/apps/candidates')
  assert.equal(candidatesResponse.status, 200, candidatesResponse.text)
  assert.equal(candidatesResponse.body.ok, true)
  assert.ok(Array.isArray(candidatesResponse.body.candidates))
  assert.ok(candidatesResponse.body.candidates.length >= 5)
  assert.ok(candidatesResponse.body.categories.some((entry) => entry.id === 'music' && entry.label === '音乐播放器'))
} finally {
  for (const dispose of disposers.reverse()) {
    try { await dispose() } catch { /* ignore test cleanup */ }
  }
  try { rmSync(tempHome, { recursive: true, force: true }) } catch { /* ignore temp cleanup */ }
}

console.log('ALL APP WHITELIST TESTS PASSED', JSON.stringify({
  custom: parsed.entries.map((entry) => ({ name: entry.name, category: entry.category, id: entry.id })),
  detectedCount: discovered.filter((entry) => entry.source === 'detected').length,
}, null, 2))
