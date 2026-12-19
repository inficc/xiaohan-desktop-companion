// 语音唤醒/录音编码回归测试（纯 Node，无外部依赖）。
// 直接抽取 pet/lib/client.js 里的实际函数执行，避免测试副本与线上实现漂移。
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const assert = require('node:assert/strict')

const root = path.resolve(__dirname, '..')
const clientPath = path.join(root, 'pet', 'lib', 'client.js')
const src = fs.readFileSync(clientPath, 'utf8')

const wakeStart = src.indexOf('const XH_WAKE_IGNORABLE')
const concatStart = src.indexOf('function concatVoicePcm')
const concatEnd = src.indexOf('function voiceWavBase64')
const wavEnd = src.indexOf('function resetVoiceVad')
if (wakeStart < 0 || concatStart < 0 || concatEnd < 0 || wavEnd < 0) {
  throw new Error('无法在 client.js 中定位语音函数区块')
}

const block = [
  src.slice(wakeStart, concatStart),
  src.slice(concatStart, concatEnd),
  src.slice(concatEnd, wavEnd),
].join('\n')

const sandbox = {
  quick: {
    btoa: (binary) => Buffer.from(binary, 'binary').toString('base64'),
  },
  Int16Array,
  ArrayBuffer,
  DataView,
  Uint8Array,
  Math,
}
vm.createContext(sandbox)
vm.runInContext(
  block + '\nthis.__voice = { matchWakeWord, shouldFinalizeVoiceSegment, voiceWavBase64 }\n',
  sandbox,
  { filename: clientPath },
)
const { matchWakeWord, shouldFinalizeVoiceSegment, voiceWavBase64 } = sandbox.__voice

let passed = 0
function check(name, fn) {
  fn()
  passed += 1
  console.log('PASS ' + name)
}

// ── 唤醒词匹配 ───────────────────────────────────────────────────────────────
const cases = [
  ['小涵', '小涵', ''],
  ['小涵，你在吗？', '小涵', '你在吗？'],
  ['小涵 帮我开个网页', '小涵', '帮我开个网页'],
  ['你好，小韩。', '小涵', '你好'],
  ['你好，小航。', '小涵', '你好'],
  ['你好，小凡。', '小涵', '你好'],
  ['小韩，你好。', '小涵', '你好。'],
  ['小寒。', '小涵', ''],
  ['晓涵，帮我查一下天气', '小涵', '帮我查一下天气'],
  ['小，涵，帮我一下', '小涵', '帮我一下'],
  ['小 涵', '小涵', ''],
  ['你好，小韩。', '小涵', '你好'],
  ['小助手，帮我打开网页', '小助手', '帮我打开网页'],
  ['小韩，你在吗？', '小韩', '你在吗？'],
]
for (const [raw, wake, expected] of cases) {
  check('wake match ' + JSON.stringify(raw) + ' @ ' + wake, () => {
    const got = matchWakeWord(raw, wake)
    assert.ok(got, 'should match')
    assert.equal(got.rest, expected)
  })
}

const rejectCases = [
  ['今天天气不错', '小涵'],
  ['你好。', '小涵'],
  ['小', '小涵'],
  ['小涵，你好', '小助手'],
  ['小航，帮我', '小助手'],
]
for (const [raw, wake] of rejectCases) {
  check('wake reject ' + JSON.stringify(raw) + ' @ ' + wake, () => {
    assert.equal(matchWakeWord(raw, wake), null)
  })
}

// ── VAD 分段门限 ─────────────────────────────────────────────────────────────
check('VAD drops single spike', () => {
  assert.equal(shouldFinalizeVoiceSegment(1, 0.2), false)
  assert.equal(shouldFinalizeVoiceSegment(0, 0), false)
})
check('VAD drops weak two-chunk noise', () => {
  assert.equal(shouldFinalizeVoiceSegment(2, 0.02), false)
})
check('VAD keeps clear speech', () => {
  assert.equal(shouldFinalizeVoiceSegment(2, 0.035), true)
  assert.equal(shouldFinalizeVoiceSegment(3, 0.022), true)
})

// ── 录音 WAV 编码与静音归一化 ─────────────────────────────────────────────────
function decodeWav(samples) {
  const b64 = voiceWavBase64(samples)
  const buf = Buffer.from(b64, 'base64')
  assert.equal(buf.toString('ascii', 0, 4), 'RIFF')
  assert.equal(buf.toString('ascii', 8, 12), 'WAVE')
  assert.equal(buf.readUInt32LE(24), 16000)
  assert.equal(buf.readUInt32LE(40), buf.length - 44)
  const pcm = new Int16Array(buf.buffer, buf.byteOffset + 44, (buf.length - 44) / 2)
  let peak = 0
  for (const v of pcm) peak = Math.max(peak, Math.abs(v))
  return { buf, pcm, peak }
}

check('WAV header is canonical 16kHz mono PCM16', () => {
  const pcm = new Int16Array(1600)
  for (let i = 0; i < pcm.length; i++) pcm[i] = i % 2 ? 500 : -500
  const { buf, peak } = decodeWav(pcm)
  assert.equal(buf.length, 44 + 1600 * 2)
  assert.equal(buf.readUInt16LE(20), 1)
  assert.equal(buf.readUInt16LE(22), 1)
  assert.equal(buf.readUInt16LE(34), 16)
  // 峰值 500 放大 20 倍 → 10000
  assert.ok(peak >= 9500 && peak <= 10500, 'normalized peak=' + peak)
})

check('WAV loud input is not amplified', () => {
  const pcm = new Int16Array(800)
  for (let i = 0; i < pcm.length; i++) pcm[i] = i % 2 ? 10000 : -10000
  const { peak } = decodeWav(pcm)
  assert.equal(peak, 10000)
})

// ── 源码防回退断言 ───────────────────────────────────────────────────────────
check('awake window is 30s and TTS busy pauses VAD', () => {
  assert.match(src, /const XH_VOICE_SLEEP_MS = 30000;/)
  assert.match(src, /if \(sending \|\| voiceTranscribing \|\| ttsPlaying \|\| ttsBusy\)/)
})

console.log(`ALL ${passed} VOICE TESTS PASSED`)
