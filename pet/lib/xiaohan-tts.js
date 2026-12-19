/**
 * 小涵的语音合成：默认用 Microsoft Edge 的晓伊 (zh-CN-XiaoyiNeural) 在线音色，
 * 由随插件 vendored 的 Python 包 edge-tts 7.4.2 调用（需要联网）。
 *
 * 只合成经过裁剪的文本，缓存到 DSH_HOME/xiaohan-pet/tts-cache，返回 MP3 的
 * base64 给浏览器播放。Python 使用 DSH 自带运行时，不依赖系统 Python。
 */

import { spawn } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, unlinkSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const MODULE_DIR = dirname(fileURLToPath(import.meta.url))
const VENDOR_PY = join(MODULE_DIR, '..', 'vendor', 'py')
const WORKER_SCRIPT = join(MODULE_DIR, 'xiaohan-tts-worker.py')
const DEFAULT_VOICE = 'zh-CN-XiaoyiNeural'
const ALLOWED_VOICES = new Set(['zh-CN-XiaoyiNeural', 'zh-CN-XiaoxiaoNeural'])
const DEFAULT_RATE = '+4%'
const MAX_TTS_CHARS = 1200
const TTS_TIMEOUT_MS = 45000
const TTS_WORKER_TIMEOUT_MS = 20000
const CACHE_KEEP = 60

function findPython(extra = []) {
  const candidates = []
  for (const value of extra) {
    if (value && existsSync(value)) candidates.push(value)
  }
  try {
    const exeDir = dirname(process.execPath)
    const base = join(exeDir, 'resources', 'runtime', 'primary-runtime', 'dependencies', 'python')
    candidates.push(join(base, 'python.exe'), join(base, 'pythonw.exe'))
  } catch { /* ignore */ }
  const home = process.env.DSH_HOME || join(homedir(), '.dsh')
  try {
    const runtimes = join(home, 'dsh-runtimes')
    for (const entry of readdirSync(runtimes).sort().reverse()) {
      const base = join(runtimes, entry, 'dependencies', 'python')
      candidates.push(join(base, 'python.exe'), join(base, 'pythonw.exe'))
    }
  } catch { /* ignore */ }
  return candidates.find((candidate) => existsSync(candidate)) || null
}

function cleanSpeechText(input) {
  let text = String(input ?? '')
  text = text.replace(/```[\s\S]*?```/g, ' 代码块 ')
  text = text.replace(/`([^`]*)`/g, '$1')
  text = text.replace(/!\[[^\]]*\]\([^)]*\)/g, '')
  text = text.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  text = text.replace(/^\s{0,3}#{1,6}\s+/gm, '')
  text = text.replace(/\*\*|__|~~|[*>|#]/g, ' ')
  return text.replace(/\s+/g, ' ').trim()
}

function run(command, args, options = {}) {
  return new Promise((resolve) => {
    let stdout = ''
    let stderr = ''
    let settled = false
    let child
    try {
      child = spawn(command, args, {
        windowsHide: true,
        env: options.env || process.env,
        cwd: options.cwd,
        stdio: ['ignore', 'pipe', 'pipe'],
      })
    } catch (error) {
      resolve({ code: -1, stdout, stderr: String(error?.message || error) })
      return
    }
    const finish = (result) => {
      if (settled) return
      settled = true
      if (timer) clearTimeout(timer)
      resolve(result)
    }
    const timer = setTimeout(() => {
      try { child.kill() } catch { /* ignore */ }
      finish({ code: -1, stdout, stderr: stderr + '\ntimeout' })
    }, options.timeoutMs || TTS_TIMEOUT_MS)
    timer.unref?.()
    child.stdout?.on('data', (chunk) => { stdout = (stdout + chunk).slice(-4000) })
    child.stderr?.on('data', (chunk) => { stderr = (stderr + chunk).slice(-4000) })
    child.on('error', (error) => finish({ code: -1, stdout, stderr: String(error?.message || error) }))
    child.on('close', (code) => finish({ code: code ?? -1, stdout, stderr }))
  })
}

export function createXiaohanTts(options = {}) {
  const note = options.note || (() => {})
  const home = options.home || process.env.DSH_HOME || join(homedir(), '.dsh')
  const cacheDir = join(home, 'xiaohan-pet', 'tts-cache')
  const python = findPython(
    [options.pythonPath, process.env.XIAOHAN_PYTHON].filter(Boolean),
  )
  const workerEnv = {
    ...process.env,
    PYTHONPATH: VENDOR_PY + (process.env.PYTHONPATH ? delimiter + process.env.PYTHONPATH : ''),
    PYTHONIOENCODING: 'utf-8',
  }

  // 常驻 Python worker：edge_tts 及其依赖的 import 本身约 2.4s，每次回复都新起进程
  // 会让 TTS 固定多等几秒。worker 只启动一次、逐行 JSON 收发，合成失败时回退 CLI。
  let worker = null
  let workerBuffer = ''
  let workerError = ''
  let workerSeq = 1
  let workerQueue = Promise.resolve()
  const workerPending = new Map()

  function spawnWorker() {
    if (worker && !worker.killed) return worker
    if (!python || !existsSync(WORKER_SCRIPT) || !existsSync(VENDOR_PY)) return null
    let proc
    try {
      proc = spawn(python, ['-u', WORKER_SCRIPT], {
        env: workerEnv,
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
      })
    } catch (error) {
      note('tts worker spawn failed: ' + String(error?.message || error))
      return null
    }
    worker = proc
    workerBuffer = ''
    workerError = ''
    proc.stdout?.on('data', (chunk) => {
      workerBuffer += chunk.toString('utf8')
      let nl
      while ((nl = workerBuffer.indexOf('\n')) >= 0) {
        const line = workerBuffer.slice(0, nl).trim()
        workerBuffer = workerBuffer.slice(nl + 1)
        if (!line) continue
        let message
        try { message = JSON.parse(line) } catch { continue }
        const entry = workerPending.get(message.id)
        if (!entry) continue
        clearTimeout(entry.timer)
        workerPending.delete(message.id)
        entry.resolve(message.ok ? { ok: true } : { ok: false, error: String(message.error || 'tts worker failed') })
      }
    })
    proc.stderr?.on('data', (chunk) => { workerError = (workerError + chunk.toString('utf8')).slice(-4000) })
    const fail = (reason) => {
      if (worker === proc) worker = null
      const detail = String(reason || 'worker stopped') + (workerError ? ': ' + workerError.slice(-320) : '')
      const entries = Array.from(workerPending.values())
      workerPending.clear()
      for (const entry of entries) {
        clearTimeout(entry.timer)
        entry.resolve({ ok: false, error: detail })
      }
    }
    proc.on('error', (error) => fail(String(error?.message || error)))
    proc.on('exit', (code) => fail('exit ' + String(code)))
    return proc
  }

  function workerCall(payload, timeoutMs = TTS_WORKER_TIMEOUT_MS) {
    const task = workerQueue.then(() => new Promise((resolve) => {
      const proc = spawnWorker()
      if (!proc) { resolve({ ok: false, error: 'tts worker unavailable' }); return }
      const id = workerSeq++
      const timer = setTimeout(() => {
        if (!workerPending.has(id)) return
        workerPending.delete(id)
        try { proc.kill() } catch { /* ignore */ }
        if (worker === proc) worker = null
        resolve({ ok: false, error: 'tts worker timeout', timeout: true })
      }, timeoutMs)
      timer.unref?.()
      workerPending.set(id, { resolve, timer })
      try {
        proc.stdin.write(JSON.stringify({ id, ...payload }) + '\n', 'utf8')
      } catch (error) {
        clearTimeout(timer)
        workerPending.delete(id)
        resolve({ ok: false, error: 'tts worker write failed: ' + String(error?.message || error) })
      }
    }))
    workerQueue = task.catch(() => ({ ok: false }))
    return task
  }

  function warmWorker() {
    if (!python || !existsSync(WORKER_SCRIPT) || !existsSync(VENDOR_PY)) return
    void workerCall({ cmd: 'ping' }, 15000)
  }

  function disposeWorker() {
    const proc = worker
    worker = null
    if (proc && !proc.killed) { try { proc.kill() } catch { /* ignore */ } }
    const entries = Array.from(workerPending.values())
    workerPending.clear()
    for (const entry of entries) {
      clearTimeout(entry.timer)
      entry.resolve({ ok: false, error: 'tts worker disposed' })
    }
  }

  function pruneCache() {
    try {
      const files = readdirSync(cacheDir)
        .filter((name) => name.endsWith('.mp3'))
        .map((name) => ({ name, at: statSync(join(cacheDir, name)).mtimeMs }))
        .sort((a, b) => b.at - a.at)
      for (const old of files.slice(CACHE_KEEP)) {
        try { unlinkSync(join(cacheDir, old.name)) } catch { /* ignore */ }
      }
    } catch { /* ignore */ }
  }

  async function synthesize(input, opts = {}) {
    const text = cleanSpeechText(input)
    if (!text) return { ok: false, error: '没有可朗读的文字。' }
    let speech = text
    if (speech.length > MAX_TTS_CHARS) speech = speech.slice(0, MAX_TTS_CHARS) + '……'
    const voice = ALLOWED_VOICES.has(String(opts.voice || '')) ? String(opts.voice) : DEFAULT_VOICE
    const rate = /^[+-]\d+%$/.test(String(opts.rate || '')) ? String(opts.rate) : DEFAULT_RATE
    if (!python) {
      note('tts: DSH Python runtime not found')
      return { ok: false, error: '找不到 DSH 自带的 Python 运行时，无法使用 Edge TTS。' }
    }
    if (!existsSync(VENDOR_PY)) {
      note('tts: vendored edge-tts missing: ' + VENDOR_PY)
      return { ok: false, error: '找不到内置的 edge-tts 组件。' }
    }
    try { mkdirSync(cacheDir, { recursive: true }) } catch { /* ignore */ }
    const hash = createHash('sha256').update(voice + '|' + rate + '|' + speech).digest('hex').slice(0, 24)
    const cacheFile = join(cacheDir, hash + '.mp3')
    if (existsSync(cacheFile)) {
      try {
        const bytes = readFileSync(cacheFile)
        if (bytes.length > 500) {
          return { ok: true, audioBase64: bytes.toString('base64'), mime: 'audio/mpeg', cached: true, voice, rate, bytes: bytes.length }
        }
      } catch { /* regenerate */ }
    }

    const tempFile = join(cacheDir, hash + '.part-' + randomUUID() + '.mp3')
    const started = Date.now()
    let usedWorker = false
    const workerResult = await workerCall({ cmd: 'synth', text: speech, voice, rate, out: tempFile })
    if (workerResult.ok) {
      usedWorker = true
    } else {
      try { unlinkSync(tempFile) } catch { /* ignore */ }
      note(`tts worker fallback ms=${Date.now() - started} err=${String(workerResult.error || '').slice(-240)}`)
      if (workerResult.timeout) {
        return { ok: false, error: 'Edge TTS 合成超时了，再试一次吧。' }
      }
      const result = await run(python, [
        '-m', 'edge_tts',
        '--voice', voice,
        '--rate=' + rate,
        '--text', speech,
        '--write-media', tempFile,
        '--no-progress',
      ], { env: workerEnv, timeoutMs: TTS_TIMEOUT_MS })
      if (result.code !== 0 || !existsSync(tempFile)) {
        try { unlinkSync(tempFile) } catch { /* ignore */ }
        note(`tts failed code=${result.code} ms=${Date.now() - started} stderr=${String(result.stderr).slice(-400)}`)
        return { ok: false, error: 'Edge TTS 合成失败：' + String(result.stderr || '未知错误').slice(-260) }
      }
    }
    let bytes
    try {
      bytes = readFileSync(tempFile)
      renameSync(tempFile, cacheFile)
    } catch (error) {
      try { unlinkSync(tempFile) } catch { /* ignore */ }
      note('tts cache write failed: ' + String(error?.message || error))
      return { ok: false, error: '语音文件保存失败。' }
    }
    pruneCache()
    note(`tts ok chars=${speech.length} bytes=${bytes.length} ms=${Date.now() - started}${usedWorker ? ' worker=1' : ''}`)
    return { ok: true, audioBase64: bytes.toString('base64'), mime: 'audio/mpeg', cached: false, voice, rate, bytes: bytes.length }
  }

  return { synthesize, warm: warmWorker, dispose: disposeWorker, findPython: () => python, cacheDir }
}
