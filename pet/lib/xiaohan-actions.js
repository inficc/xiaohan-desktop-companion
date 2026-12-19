/**
 * 小涵的受控电脑操作：
 *
 *   xiaohan_open_website 打开 http/https 网页
 *   xiaohan_open_app     打开白名单里的软件
 *   xiaohan_open_folder  打开白名单里的常用文件夹
 *
 * 每一个动作在执行前都会 await confirm(...)，由 Host 的确认队列把卡片推到
 * 桌面壳；用户点「允许一次」才启动，拒绝或超时都不执行。白名单只接受可执行
 * 程序名或绝对 exe 路径，不接受命令参数、脚本解释器或 shell 元命令。
 */

import { createHash } from 'node:crypto'
import { execFile, spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

export const APP_CATEGORIES = Object.freeze(['music', 'video', 'browser', 'notepad', 'other'])
export const APP_CATEGORY_LABELS = Object.freeze({
  music: '音乐播放器',
  video: '视频播放器',
  browser: '浏览器',
  notepad: '记事本',
  other: '其他 / 系统工具',
})

const MAX_APP_WHITELIST = 24
const BLOCKED_EXECUTABLES = new Set([
  'cmd.exe', 'cmd.com',
  'powershell.exe', 'pwsh.exe',
  'wscript.exe', 'cscript.exe', 'mshta.exe',
  'rundll32.exe', 'reg.exe', 'regedit.exe',
  'schtasks.exe', 'bitsadmin.exe', 'certutil.exe',
  'wmic.exe', 'taskkill.exe', 'net.exe', 'netsh.exe',
])

export const DEFAULT_APP_WHITELIST = Object.freeze([
  Object.freeze({ id: 'notepad', name: '记事本', category: 'notepad', command: 'notepad.exe' }),
  Object.freeze({ id: 'calculator', name: '计算器', category: 'other', command: 'calc.exe' }),
  Object.freeze({ id: 'explorer', name: '文件资源管理器', category: 'other', command: 'explorer.exe' }),
  Object.freeze({ id: 'paint', name: '画图', category: 'other', command: 'mspaint.exe' }),
  Object.freeze({ id: 'edge', name: 'Microsoft Edge', category: 'browser', command: 'msedge.exe' }),
])

const APPS = Object.freeze(Object.fromEntries(DEFAULT_APP_WHITELIST.map((entry) => [
  entry.id,
  Object.freeze({ label: entry.name, category: entry.category, command: entry.command }),
])))

const FOLDERS = Object.freeze({
  desktop: { label: '桌面', path: () => join(homedir(), 'Desktop') },
  downloads: { label: '下载', path: () => join(homedir(), 'Downloads') },
  documents: { label: '文档', path: () => join(homedir(), 'Documents') },
  'dsh-home': { label: 'DSH 数据目录', path: (home) => home },
})

function normalizedCommandText(raw) {
  let text = String(raw ?? '').trim()
  if (text.length >= 2
    && ((text.startsWith('"') && text.endsWith('"')) || (text.startsWith("'") && text.endsWith("'")))) {
    text = text.slice(1, -1).trim()
  }
  return text
}

/** Validate one executable command. Arguments and shell interpreters are rejected. */
export function normalizeAppCommand(raw) {
  const command = normalizedCommandText(raw)
  if (!command || command.length > 400 || /[\r\n\0"']/.test(command)) return null
  if (!/\.(?:exe|com)$/i.test(command)) return null
  const base = command.split(/[\\/]/).pop().toLowerCase()
  if (!base || BLOCKED_EXECUTABLES.has(base)) return null
  if (command.includes('/') || command.includes('\\')) {
    if (!/^(?:[a-z]:[\\/]|\\\\)/i.test(command)) return null
  } else if (command.length > 160) {
    return null
  }
  return command
}

function normalizeAppId(raw) {
  const id = String(raw ?? '').trim().toLowerCase()
  return /^[a-z0-9][a-z0-9_-]{0,39}$/.test(id) ? id : ''
}

function generatedAppId(command, name, used) {
  const baseName = command.split(/[\\/]/).pop().replace(/\.(?:exe|com)$/i, '')
  let slug = baseName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30)
  if (!slug) {
    const asciiName = String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24)
    slug = asciiName || ('app-' + createHash('sha1').update(String(name) + '\0' + command.toLowerCase()).digest('hex').slice(0, 8))
  }
  let id = slug
  let suffix = 2
  while (used.has(id)) {
    const tail = '-' + suffix
    id = slug.slice(0, 40 - tail.length) + tail
    suffix += 1
  }
  return id
}

/**
 * Parse a user-editable whitelist. Returns normalized entries or a user-facing
 * error; loading saved state uses normalizeAppWhitelist() as the forgiving path.
 */
export function parseAppWhitelist(raw) {
  if (!Array.isArray(raw)) return { ok: false, error: '软件白名单必须是数组。' }
  if (raw.length > MAX_APP_WHITELIST) {
    return { ok: false, error: `软件白名单最多 ${MAX_APP_WHITELIST} 项。` }
  }
  const entries = []
  const usedIds = new Set()
  const usedCommands = new Set()
  for (let index = 0; index < raw.length; index += 1) {
    const item = raw[index]
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return { ok: false, error: `白名单第 ${index + 1} 项格式不对。` }
    }
    const name = String(item.name ?? '').trim()
    if (!name || name.length > 60 || /[\r\n\0]/.test(name)) {
      return { ok: false, error: `白名单第 ${index + 1} 项需要填写 1 到 60 字的软件名称。` }
    }
    const category = String(item.category ?? '').trim()
    if (!APP_CATEGORIES.includes(category)) {
      return { ok: false, error: `「${name}」的类别无效，可选：音乐播放器、视频播放器、浏览器、记事本、其他。` }
    }
    const command = normalizeAppCommand(item.command)
    if (!command) {
      return {
        ok: false,
        error: `「${name}」的程序名或 exe 路径无效。请填例如 notepad.exe 或 C:\\Program Files\\App\\app.exe，不要填命令参数或脚本解释器。`,
      }
    }
    const commandKey = command.toLowerCase()
    if (usedCommands.has(commandKey)) {
      return { ok: false, error: `「${name}」和前面的软件重复了（${command}）。` }
    }
    let id = normalizeAppId(item.id)
    if (!id || usedIds.has(id)) id = generatedAppId(command, name, usedIds)
    usedIds.add(id)
    usedCommands.add(commandKey)
    entries.push({ id, name, category, command })
  }
  return { ok: true, entries }
}

export function normalizeAppWhitelist(raw) {
  const parsed = parseAppWhitelist(raw)
  if (parsed.ok) return parsed.entries
  return DEFAULT_APP_WHITELIST.map((entry) => ({ ...entry }))
}

/** Runtime id -> executable map used by xiaohan_open_app. */
export function appsMapFromWhitelist(whitelist) {
  const source = Array.isArray(whitelist) ? whitelist : DEFAULT_APP_WHITELIST
  const out = {}
  for (const entry of source) {
    if (!entry || typeof entry !== 'object') continue
    const id = normalizeAppId(entry.id)
    const command = normalizeAppCommand(entry.command)
    const name = String(entry.name ?? '').trim()
    if (!id || !command || !name) continue
    out[id] = {
      label: name,
      category: APP_CATEGORIES.includes(entry.category) ? entry.category : 'other',
      command,
    }
  }
  return out
}

/** Return a normalized http/https URL, or null for anything else (file:, javascript:, …). */
export function normalizeWebsite(raw) {
  let text = String(raw ?? '').trim()
  if (!text || text.length > 2048) return null
  if (!/^[a-z][a-z0-9+.-]*:/i.test(text)) text = 'https://' + text
  let url
  try { url = new URL(text) } catch { return null }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
  if (!url.hostname) return null
  return url.toString()
}

export function launchDetached(command, args, options = {}) {
  return new Promise((resolve) => {
    let settled = false
    let exited = null
    const finish = (result) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(result)
    }
    let child
    try {
      child = spawn(command, args, {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
        cwd: options.cwd,
      })
    } catch (error) {
      resolve({ ok: false, error: String(error?.message || error) })
      return
    }
    child.once('error', (error) => finish({ ok: false, error: String(error?.message || error) }))
    child.once('exit', (code) => { exited = code })
    child.once('spawn', () => {
      setTimeout(() => {
        if (settled) return
        if (exited !== null && exited !== 0) {
          finish({ ok: false, error: command + ' exit ' + exited })
          return
        }
        try { child.unref() } catch { /* ignore */ }
        finish({ ok: true })
      }, 500)
    })
    const timer = setTimeout(() => {
      try { child.unref() } catch { /* ignore */ }
      finish({ ok: true })
    }, 1500)
    timer.unref?.()
  })
}

const SHORTCUT_SCAN_SCRIPT = `
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
$OutputEncoding = [Console]::OutputEncoding
$roots = @(
  (Join-Path $env:ProgramData 'Microsoft\\Windows\\Start Menu\\Programs'),
  (Join-Path $env:APPDATA 'Microsoft\\Windows\\Start Menu\\Programs')
)
$ws = New-Object -ComObject WScript.Shell
$seen = @{}
$out = New-Object System.Collections.ArrayList
foreach ($root in $roots) {
  if (-not (Test-Path -LiteralPath $root)) { continue }
  Get-ChildItem -LiteralPath $root -Recurse -Filter '*.lnk' -ErrorAction SilentlyContinue | ForEach-Object {
    try {
      $shortcut = $ws.CreateShortcut($_.FullName)
      $target = [string]$shortcut.TargetPath
      if ($target -and $target -match '\\.exe$' -and (Test-Path -LiteralPath $target)) {
        $key = $target.ToLowerInvariant()
        if (-not $seen.ContainsKey($key)) {
          $seen[$key] = $true
          [void]$out.Add(@{ name = $_.BaseName; command = $target })
        }
      }
    } catch {}
  }
}
@($out) | ConvertTo-Json -Compress
`

const CANDIDATE_REJECT = /(?:uninstall|卸载|updater|update|crash|report|helper|service|setup|installer|repair|proxy|daemon|launcher|bootstrap|crashpad|webview|诊断|修复|安装|教程|培训)/i
const CANDIDATE_RULES = [
  { category: 'notepad', pattern: /(?:记事本|notepad|sublime|ultraedit|editplus)/i },
  { category: 'browser', pattern: /(?:浏览器|browser|chrome|msedge|firefox|brave|opera|\buc\b|twinkstar|星愿|qqbrowser|360se|360chrome|sogou)/i },
  { category: 'music', pattern: /(?:音乐|music|cloudmusic|qqmusic|kugou|酷狗|酷我|spotify|itunes|foobar|aimp|musicbee)/i },
  { category: 'video', pattern: /(?:视频|播放器|potplayer|vlc|mpc-hc|\bmpv\b|bilibili|哔哩|爱奇艺|iqiyi|腾讯视频|优酷|youku|jianpian|荐片|media player|wmplayer|ffplay)/i },
]

function candidateCategory(name, command) {
  const text = name + ' ' + command.split(/[\\/]/).pop().replace(/\.exe$/i, '')
  if (CANDIDATE_REJECT.test(text)) return null
  return CANDIDATE_RULES.find((rule) => rule.pattern.test(text))?.category ?? null
}

let candidateCache = { at: 0, items: [] }

function execFileCapture(file, args, options) {
  return new Promise((resolve) => {
    execFile(file, args, options, (error, stdout) => {
      resolve({ error, stdout: String(stdout || '') })
    })
  })
}

/**
 * Suggest installed apps from Start Menu shortcuts, grouped only into the four
 * user-requested categories. The result is advisory: nothing is allowed until
 * the user saves it into settings.appWhitelist.
 */
export async function discoverAppCandidates(options = {}) {
  const now = Date.now()
  const ttl = Number(options.ttlMs) > 0 ? Number(options.ttlMs) : 5 * 60 * 1000
  if (options.force !== true && candidateCache.at > 0 && now - candidateCache.at < ttl) {
    return candidateCache.items.map((entry) => ({ ...entry }))
  }

  const candidates = DEFAULT_APP_WHITELIST.map((entry) => ({ ...entry, source: 'builtin' }))
  if (process.platform === 'win32' && options.skipDetect !== true) {
    const timeout = Math.min(15000, Math.max(1500, Number(options.timeoutMs) || 8000))
    const result = await execFileCapture(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', SHORTCUT_SCAN_SCRIPT],
      { encoding: 'utf8', timeout, windowsHide: true, maxBuffer: 2 * 1024 * 1024 },
    )
    if (!result.error) {
      let parsed = []
      try {
        const raw = result.stdout.trim()
        if (raw) {
          const value = JSON.parse(raw)
          parsed = Array.isArray(value) ? value : [value]
        }
      } catch { parsed = [] }
      for (const item of parsed) {
        if (!item || typeof item !== 'object') continue
        const name = String(item.name ?? '').trim().slice(0, 60)
        const command = normalizeAppCommand(item.command)
        if (!name || !command) continue
        const category = candidateCategory(name, command)
        if (!category) continue
        candidates.push({
          id: '',
          name,
          category,
          command,
          source: 'detected',
        })
      }
    }
  }

  const seen = new Set()
  const perCategory = new Map()
  const limited = []
  for (const candidate of candidates) {
    const key = candidate.command.toLowerCase()
    if (seen.has(key)) continue
    const count = perCategory.get(candidate.category) ?? 0
    if (count >= 10) continue
    seen.add(key)
    perCategory.set(candidate.category, count + 1)
    limited.push({ ...candidate })
  }
  limited.sort((a, b) => {
    const ai = APP_CATEGORIES.indexOf(a.category)
    const bi = APP_CATEGORIES.indexOf(b.category)
    return ai - bi || a.name.localeCompare(b.name, 'zh-CN')
  })
  candidateCache = { at: now, items: limited }
  return limited.map((entry) => ({ ...entry }))
}

function toolOutput(message, ok, extra = {}) {
  return { ok, message, ...extra }
}

function resultRenderer(_args, value) {
  const message = value && typeof value.message === 'string' ? value.message : '没有返回消息'
  return [{ type: 'text', text: message }]
}

const OUTPUT_SCHEMA = {
  type: 'object',
  additionalProperties: true,
  properties: {
    ok: { type: 'boolean' },
    message: { type: 'string' },
    denied: { type: 'boolean' },
    target: { type: 'string' },
  },
}

/** Create the action layer around a confirm callback (the Host owns the queue). */
export function createXiaohanActions(options) {
  const confirm = options.confirm
  const note = options.note || (() => {})
  const home = options.home
  const launch = typeof options.launch === 'function' ? options.launch : launchDetached
  const getApps = typeof options.getApps === 'function'
    ? options.getApps
    : () => appsMapFromWhitelist(DEFAULT_APP_WHITELIST)

  async function ask(action, title, detail) {
    let allowed = false
    try {
      allowed = await confirm({ kind: action, title, detail })
    } catch (error) {
      note(`action confirm error (${action}): ${String(error?.message || error)}`)
      allowed = false
    }
    note(`action ${action} ${allowed ? 'allowed' : 'denied'}`)
    return allowed
  }

  const definitions = [
    {
      name: 'xiaohan_open_website',
      description: '用系统默认浏览器打开一个 http/https 网页。适合用户明确让你打开某个网址或网站时使用。执行前小涵会请用户确认；不要把 file:、javascript: 等地址传进来。',
      parameters: {
        type: 'object',
        additionalProperties: false,
        required: ['url'],
        properties: {
          url: { type: 'string', description: '要打开的网页地址，例如 https://example.com' },
        },
      },
      output: { schema: OUTPUT_SCHEMA, render: resultRenderer },
      async execute(args) {
        const url = normalizeWebsite(args?.url)
        if (!url) return toolOutput('这不是一个可以打开的 http/https 网页地址，没有执行。', false)
        const allowed = await ask('open_website', '打开网页', url)
        if (!allowed) return toolOutput('用户没有允许，所以没有打开这个网页。', false, { denied: true, target: url })
        const launched = await launch('rundll32.exe', ['url.dll,FileProtocolHandler', url])
        if (!launched.ok) return toolOutput('网页没有打开：' + launched.error, false, { target: url })
        return toolOutput('已经请系统用默认浏览器打开：' + url, true, { target: url })
      },
    },
    {
      name: 'xiaohan_open_app',
      description: '打开用户在设置里加入白名单的音乐播放器、视频播放器、浏览器、记事本或其他软件。执行前会请用户确认；app 必须是当前系统上下文列出的白名单 id。',
      parameters: {
        type: 'object',
        additionalProperties: false,
        required: ['app'],
        properties: {
          app: {
            type: 'string',
            description: '当前白名单中的软件 id；每轮系统上下文会列出可用 id，不要猜测未列出的 id。',
          },
        },
      },
      output: { schema: OUTPUT_SCHEMA, render: resultRenderer },
      async execute(args) {
        const apps = getApps() || {}
        const appId = String(args?.app ?? '')
        const app = Object.prototype.hasOwnProperty.call(apps, appId) ? apps[appId] : null
        if (!app) {
          const available = Object.keys(apps).slice(0, 24)
          return toolOutput(
            available.length > 0
              ? '这个应用不在当前白名单里，没有执行。可用 id：' + available.join('、')
              : '当前软件白名单为空，没有执行。请用户先在设置里加入软件。',
            false,
          )
        }
        const allowed = await ask('open_app', '打开应用：' + app.label, '小涵想在你的电脑上打开「' + app.label + '」。')
        if (!allowed) return toolOutput('用户没有允许，所以没有打开' + app.label + '。', false, { denied: true, target: app.label })
        const launched = await launch(app.command, [])
        if (!launched.ok) return toolOutput('「' + app.label + '」没有打开：' + launched.error, false, { target: app.label })
        return toolOutput('已经打开「' + app.label + '」。', true, { target: app.label })
      },
    },
    {
      name: 'xiaohan_open_folder',
      description: '用文件资源管理器打开一个常用文件夹。可选 folder：desktop（桌面）、downloads（下载）、documents（文档）、dsh-home（DSH 数据目录）。执行前小涵会请用户确认。',
      parameters: {
        type: 'object',
        additionalProperties: false,
        required: ['folder'],
        properties: {
          folder: {
            type: 'string',
            enum: Object.keys(FOLDERS),
            description: '要打开的文件夹 id：desktop、downloads、documents 或 dsh-home',
          },
        },
      },
      output: { schema: OUTPUT_SCHEMA, render: resultRenderer },
      async execute(args) {
        const item = Object.prototype.hasOwnProperty.call(FOLDERS, args?.folder) ? FOLDERS[args.folder] : null
        if (!item) return toolOutput('这个文件夹不在小涵的白名单里，没有执行。', false)
        const folderPath = item.path(home)
        if (!folderPath || !existsSync(folderPath)) return toolOutput('「' + item.label + '」文件夹在这个电脑上找不到。', false, { target: item.label })
        const allowed = await ask('open_folder', '打开文件夹：' + item.label, folderPath)
        if (!allowed) return toolOutput('用户没有允许，所以没有打开这个文件夹。', false, { denied: true, target: item.label })
        const launched = await launch('explorer.exe', [folderPath])
        if (!launched.ok) return toolOutput('「' + item.label + '」没有打开：' + launched.error, false, { target: item.label })
        return toolOutput('已经打开「' + item.label + '」文件夹。', true, { target: folderPath })
      },
    },
  ]

  function register(scope) {
    if (!scope?.tools || typeof scope.tools.register !== 'function') throw new Error('agent tools registry unavailable')
    for (const definition of definitions) scope.tools.register(definition)
  }

  return {
    register,
    get apps() { return getApps() },
    folders: FOLDERS,
  }
}
