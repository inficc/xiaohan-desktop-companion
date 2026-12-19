/**
 * 小涵的本地语音识别桥。
 *
 * 复用 DSH 官方「语音输入」bundle 已经下载并托管的 SenseVoiceSmall (ONNX int8)：
 * 通过 host.get('speechToText') 拿到注册表，并明确指定 SenseVoice provider，
 * 不经过云端，也不会再下载一份模型。
 *
 * 协议与边界参考了 biliye/dsh-voice-call（MIT，上游文件
 * lib/host/speech/stt-local.js）；这里按 DSH 0.3 的 SpeechSnapshot 形状改写：
 * 0.3 里 snapshot().providers[i].preparation 是状态值，而不是带 snapshot() 的控制器。
 */

const MAX_AUDIO_BYTES = 4 * 1024 * 1024
const MAX_DURATION_SECONDS = 120
const WAKE_TIMEOUT_MS = 12000
const WAKE_POLL_MS = 250

/** 规范 16kHz / 单声道 / PCM16 WAV 校验；合法时返回秒数，否则返回 null。 */
export function canonicalWavSeconds(buf) {
  const b = buf
  if (!b || b.length < 46) return null
  if (b.toString('ascii', 0, 4) !== 'RIFF') return null
  if (b.toString('ascii', 8, 12) !== 'WAVE') return null
  if (b.toString('ascii', 12, 16) !== 'fmt ') return null
  if (b.readUInt32LE(16) !== 16) return null
  if (b.readUInt16LE(20) !== 1) return null
  if (b.readUInt16LE(22) !== 1) return null
  if (b.readUInt32LE(24) !== 16000) return null
  if (b.readUInt32LE(28) !== 32000) return null
  if (b.readUInt16LE(32) !== 2) return null
  if (b.readUInt16LE(34) !== 16) return null
  if (b.toString('ascii', 36, 40) !== 'data') return null
  if (b.readUInt32LE(4) !== b.length - 8) return null
  if (b.readUInt32LE(40) !== b.length - 44) return null
  if ((b.length - 44) % 2 !== 0) return null
  return (b.length - 44) / 32000
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function phaseLabel(state) {
  if (!state) return ''
  const step = state.step ? `（${state.step}）` : ''
  switch (state.phase) {
    case 'checking': return '正在检查本地模型' + step
    case 'downloading': {
      const done = Number(state.completedBytes) || 0
      const total = Number(state.totalBytes) || 0
      const pct = total > 0 ? ` ${Math.round((done / total) * 100)}%` : ''
      return `正在下载语音模型${pct}（约 240MB，仅首次）`
    }
    case 'loading': return '正在加载语音模型'
    case 'waking': return '正在唤醒识别进程'
    case 'ready': return '本地识别已就绪'
    case 'standby': return '模型已缓存，首句会自动唤醒'
    case 'failed': return '本地识别准备失败：' + String(state.message || '未知原因')
    case 'unavailable': return '本地识别暂不可用'
    case 'cancelled': return '本地识别准备已取消'
    default: return ''
  }
}

export function createXiaohanSpeech(host, options = {}) {
  const note = options.note || (() => {})

  function serviceOf() {
    try {
      return typeof host.get === 'function' ? host.get('speechToText') : host.speechToText
    } catch {
      return undefined
    }
  }

  function providersOf(service) {
    try {
      const snapshot = service?.snapshot?.()
      return Array.isArray(snapshot?.providers) ? snapshot.providers : []
    } catch {
      return []
    }
  }

  function pickProvider(providers) {
    const exact = providers.find((p) => p?.id === 'sensevoice-local')
    if (exact) return exact
    const fuzzy = providers.filter((p) => /sensevoice/i.test(String(p?.id || '') + ' ' + String(p?.name || '')))
    return fuzzy.length === 1 ? fuzzy[0] : undefined
  }

  function stateOf(provider) {
    // 0.3: preparation is the state value. Older shapes exposed a controller object;
    // tolerate that too so a future/older bundle does not make the whole feature fail.
    const preparation = provider?.preparation
    if (!preparation) return { phase: 'ready' }
    if (typeof preparation.snapshot === 'function') {
      try { return preparation.snapshot() || { phase: 'unprepared' } } catch { return { phase: 'unprepared' } }
    }
    return preparation
  }

  function unavailable() {
    return {
      ok: false,
      available: false,
      error: 'DSH 本地语音识别服务（speechToText）不可用：请在「设置 → 插件」启用官方语音输入后重试。小涵会复用它已经下载的 SenseVoice 模型，不会再下载一份。',
    }
  }

  async function status(options = {}) {
    const wants = options.prepare === true
    const wait = options.wait !== false
    const service = serviceOf()
    if (!service || typeof service.snapshot !== 'function') return unavailable()
    let providers = providersOf(service)
    let provider = pickProvider(providers)
    if (!provider) {
      const ids = providers.map((p) => p?.id).filter(Boolean)
      return { ok: false, available: false, providers: ids, error: ids.length ? `本地语音识别里找不到 SenseVoice（现有：${ids.join('、')}）` : '本地语音识别服务已加载，但还没有注册任何识别器。' }
    }
    let state = stateOf(provider)
    let prepareError = ''
    if (wants && state.phase !== 'ready') {
      try { service.prepare(provider.id) } catch (error) { prepareError = String(error?.message || error) }
      if (wait) {
        const startedAt = Date.now()
        while (Date.now() - startedAt < WAKE_TIMEOUT_MS) {
          await sleep(WAKE_POLL_MS)
          providers = providersOf(service)
          provider = pickProvider(providers) || provider
          state = stateOf(provider)
          if (state.phase === 'ready' || state.phase === 'failed' || state.phase === 'cancelled' || state.phase === 'unavailable') break
        }
      }
    }
    const phase = state.phase || 'ready'
    return {
      ok: true,
      available: true,
      provider: provider.id,
      providerName: provider.name || provider.id,
      languages: Array.isArray(provider.languages) ? provider.languages : [],
      phase,
      ready: phase === 'ready',
      hot: phase === 'ready',
      message: phaseLabel(state),
      ...(prepareError ? { prepareError } : {}),
    }
  }

  // 插件加载后后台预热本地 SenseVoice，避免第一次点麦克风时卡在模型唤醒上。
  function warm() {
    const service = serviceOf()
    if (!service || typeof service.snapshot !== 'function' || typeof service.prepare !== 'function') return false
    const provider = pickProvider(providersOf(service))
    if (!provider) return false
    const state = stateOf(provider)
    if ((state.phase || 'ready') === 'ready') return true
    try {
      service.prepare(provider.id)
      note(`speech warm requested (phase=${state.phase || 'unknown'})`)
      return true
    } catch (error) {
      note('speech warm error: ' + String(error?.message || error))
      return false
    }
  }

  async function recognize(audioBase64) {
    const encoded = String(audioBase64 || '')
    if (!encoded) return { ok: false, code: 'empty', error: '没有收到音频数据' }
    let buf
    try { buf = Buffer.from(encoded, 'base64') } catch { return { ok: false, code: 'bad-audio', error: '音频 base64 解码失败' } }
    if (buf.length > MAX_AUDIO_BYTES) return { ok: false, code: 'too-large', error: '这段录音太长了，最多 4MB。' }
    const seconds = canonicalWavSeconds(buf)
    if (seconds === null) {
      return { ok: false, code: 'bad-format', error: '本地语音识别只接受 16kHz 单声道 PCM16 的 WAV。' }
    }
    if (seconds > MAX_DURATION_SECONDS) return { ok: false, code: 'too-long', error: '这段录音太长了，请分成更短的句子。' }

    const service = serviceOf()
    if (!service || typeof service.resolve !== 'function') return { ok: false, code: 'unavailable', ...unavailable() }
    let provider = pickProvider(providersOf(service))
    if (!provider) return { ok: false, code: 'unavailable', error: '找不到本地 SenseVoice 识别器。' }

    const started = Date.now()
    let state = stateOf(provider)
    let phase = state.phase || 'ready'
    if (phase !== 'ready') {
      try { service.prepare(provider.id) } catch (error) { note('speech prepare error: ' + String(error?.message || error)) }
      note(`speech transcribe deferred until ready (phase=${phase}, seconds=${seconds.toFixed(2)})`)
      return { ok: false, needsPrepare: true, phase, message: phaseLabel(state) || '本地模型尚未就绪', seconds }
    }

    try {
      const spec = service.resolve({ audio: buf, language: 'zh', providerId: provider.id })
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 120000)
      timer.unref?.()
      try {
        const out = await service.transcribe(spec, controller.signal)
        clearTimeout(timer)
        const text = String(out?.text || '').trim()
      const transcript = process.env.XIAOHAN_DEBUG_TRANSCRIPTS === '1' ? ` text=${JSON.stringify(text)}` : ''
      note(`speech transcribed seconds=${Number(out?.audioSeconds) || seconds.toFixed(2)} ms=${Date.now() - started} chars=${text.length}${transcript}`)
        return { ok: true, text, seconds: Number(out?.audioSeconds) || seconds, inferenceSeconds: Number(out?.inferenceSeconds) || 0 }
      } catch (error) {
        clearTimeout(timer)
        throw error
      }
    } catch (error) {
      const message = String(error?.message || error)
      if (/prepare|not ready|unprepared|speech.?provider/i.test(message)) {
        try { service.prepare(provider.id) } catch { /* rethrow path returns the original message */ }
        const current = pickProvider(providersOf(service)) || provider
        const currentState = stateOf(current)
        note(`speech needs prepare: ${message.slice(0, 200)} phase=${currentState.phase || 'unknown'}`)
        return { ok: false, needsPrepare: true, phase: currentState.phase || 'unprepared', message: phaseLabel(currentState) || '本地模型尚未就绪', error: message }
      }
      note(`speech failed: ${message.slice(0, 240)}`)
      return { ok: false, code: 'failed', error: /abort/i.test(message) ? '本地识别超时了，再试一次吧。' : message }
    }
  }

  return { status, recognize, warm }
}
