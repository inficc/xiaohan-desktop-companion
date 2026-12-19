// 小涵语音链路自动化回归：真实本地桥 + SenseVoice + 唤醒匹配 + TTS（可选 /chat）。
// 用法：node tools/bridge-voice-e2e.cjs [--with-chat]
// 需要桌面壳正在运行；token 默认从 shell.json 端口 + electron 进程命令行自动发现。
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')

const root = path.resolve(__dirname, '..')
const home = process.env.DSH_HOME || path.join(process.env.USERPROFILE || process.env.HOME || '', '.dsh')
const dataDir = path.join(home, 'xiaohan-pet')
const stateFile = path.join(dataDir, 'state.json')
const logFile = path.join(dataDir, 'xiaohan.log')
const shellFile = path.join(dataDir, 'shell.json')
const clientPath = path.join(root, 'pet', 'lib', 'client.js')
const selftestWav = path.join(root, 'pet', 'assets', 'voice-selftest.wav')
const withChat = process.argv.includes('--with-chat')

function discoverToken() {
  if (process.env.XH_BRIDGE_TOKEN) return process.env.XH_BRIDGE_TOKEN
  try {
    const cmd = "Get-CimInstance Win32_Process -Filter \"Name='electron.exe'\" | Select-Object -ExpandProperty CommandLine"
    const out = execFileSync('powershell.exe', ['-NoProfile', '-Command', cmd], { encoding: 'utf8' }).trim()
    const line = out.split(/\r?\n/).find((item) => /xiaohan\\shell\\app/i.test(item) && /--token=/i.test(item)) || ''
    const match = line.match(/--token=([a-f0-9]+)/i)
    return match ? match[1] : ''
  } catch {
    return ''
  }
}

function loadMatchWakeWord() {
  const src = fs.readFileSync(clientPath, 'utf8')
  const start = src.indexOf('const XH_WAKE_IGNORABLE')
  const end = src.indexOf('function shouldFinalizeVoiceSegment')
  if (start < 0 || end < 0) throw new Error('client.js 中找不到唤醒词函数区块')
  const sandbox = { RegExp }
  vm.createContext(sandbox)
  vm.runInContext(src.slice(start, end) + '\nthis.matchWakeWord = matchWakeWord;\n', sandbox, { filename: clientPath })
  return sandbox.matchWakeWord
}

const port = Number(process.env.XH_BRIDGE_PORT) || JSON.parse(fs.readFileSync(shellFile, 'utf8')).port
const token = discoverToken()
assert.ok(port, '无法确定桥端口')
assert.ok(token, '无法发现桥 token（请设置 XH_BRIDGE_TOKEN）')
const base = `http://127.0.0.1:${port}`
const cookie = `xiaohan_shell_token=${token}`

async function request(method, pathname, body, timeoutMs = 20000) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(base + pathname, {
      method,
      headers: {
        cookie,
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    })
    const text = await response.text()
    let json = null
    try { json = JSON.parse(text) } catch { /* non-json */ }
    return { status: response.status, ok: response.ok, text, json }
  } finally {
    clearTimeout(timer)
  }
}

async function transcribeWithRetry(audioBase64) {
  let response = await request('POST', '/api/xiaohan-pet/voice/transcribe', { audioBase64 }, 30000)
  if (response.status === 202 && response.json && response.json.needsPrepare) {
    for (let i = 0; i < 120; i++) {
      const st = await request('GET', '/api/xiaohan-pet/voice/status?prepare=1')
      if (st.json && st.json.ready) break
      if (st.json && (st.json.ok === false || st.json.available === false || st.json.phase === 'failed' || st.json.phase === 'cancelled')) {
        throw new Error('语音模型不可用：' + JSON.stringify(st.json))
      }
      await new Promise((resolve) => setTimeout(resolve, 1500))
    }
    response = await request('POST', '/api/xiaohan-pet/voice/transcribe', { audioBase64 }, 30000)
  }
  return response
}

;(async () => {
  const results = {}

  const health = await request('GET', '/shell/health')
  assert.equal(health.status, 200)
  assert.equal(health.json?.ok, true)
  results.bridge = { port, ok: true }

  const stateRes = await request('GET', '/api/xiaohan-pet/state')
  assert.equal(stateRes.status, 200)
  assert.equal(stateRes.json?.ok, true)
  const wakeWord = stateRes.json.settings?.wakeWord
  assert.equal(wakeWord, '小涵', '当前持久化唤醒词应为「小涵」，实际为 ' + JSON.stringify(wakeWord))
  results.state = {
    wakeWord,
    desktopShellActive: stateRes.json.desktopShellActive === true,
    messages: Array.isArray(stateRes.json.messages) ? stateRes.json.messages.length : 0,
  }

  const served = await request('GET', '/plugins/xiaohan-live2d-pet/client.js')
  assert.equal(served.status, 200)
  assert.match(served.text, /XH_WAKE_ALIAS_TAIL = "[^"]*航/)
  assert.match(served.text, /const XH_VOICE_SLEEP_MS = 30000;/)
  assert.match(served.text, /\|\| ttsBusy\)/)
  results.client = { served: true, hasAliasHang: true, awakeMs: 30000 }

  assert.ok(fs.existsSync(selftestWav), '缺少 voice-selftest.wav')
  const audioBase64 = fs.readFileSync(selftestWav).toString('base64')
  const tr = await transcribeWithRetry(audioBase64)
  assert.ok(tr.json?.ok === true, '转写失败：HTTP ' + tr.status + ' ' + tr.text.slice(0, 200))
  const transcript = String(tr.json.text || '')
  assert.ok(transcript, '转写文本为空')
  results.transcribe = {
    text: transcript,
    seconds: tr.json.seconds,
    inferenceSeconds: tr.json.inferenceSeconds,
  }

  const matchWakeWord = loadMatchWakeWord()
  const matched = matchWakeWord(transcript, wakeWord)
  assert.ok(matched, `转写「${transcript}」未匹配唤醒词「${wakeWord}」`)
  results.wakeMatch = matched

  const ttsText = matched.rest && matched.rest.length >= 2 ? matched.rest : '语音测试通过'
  const tts = await request('POST', '/api/xiaohan-pet/tts', { text: ttsText }, 60000)
  assert.equal(tts.status, 200)
  assert.equal(tts.json?.ok, true, 'TTS 失败：' + tts.text.slice(0, 200))
  assert.ok(typeof tts.json.audioBase64 === 'string' && tts.json.audioBase64.length > 2000, 'TTS 音频过短')
  results.tts = { text: ttsText, bytes: Buffer.from(tts.json.audioBase64, 'base64').length, mime: tts.json.mime }

  if (withChat) {
    const logBefore = fs.existsSync(logFile) ? fs.readFileSync(logFile, 'utf8').length : 0
    const chat = await request('POST', '/api/xiaohan-pet/chat', { text: '收到请只回：语音测试通过' }, 195000)
    assert.equal(chat.status, 200, 'chat 失败：' + chat.text.slice(0, 300))
    assert.equal(chat.json?.ok, true)
    assert.ok(typeof chat.json.text === 'string' && chat.json.text.trim().length > 0, 'chat 回复为空')
    const replyTts = await request('POST', '/api/xiaohan-pet/tts', { text: chat.json.text }, 60000)
    assert.equal(replyTts.status, 200)
    assert.equal(replyTts.json?.ok, true, '回复 TTS 失败：' + replyTts.text.slice(0, 200))
    const logAfter = fs.readFileSync(logFile, 'utf8')
    const freshLog = logAfter.slice(logBefore)
    assert.match(freshLog, /chat request \d+ chars/)
    assert.match(freshLog, /tts ok chars=/)
    results.chat = {
      reply: chat.json.text,
      ttsBytes: Buffer.from(replyTts.json.audioBase64, 'base64').length,
    }
  }

  console.log(JSON.stringify({ ok: true, results }, null, 2))
})().catch((error) => {
  console.error('VOICE E2E FAILED: ' + (error && error.stack ? error.stack : error))
  process.exitCode = 1
})
