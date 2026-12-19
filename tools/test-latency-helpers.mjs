// 语音延迟相关纯函数回归（无需桌面壳/网络）：
// - 小涵会话强制用 deepseek-flash 的 off 推理档，委托任务保持原档位
// - SenseVoice 状态接口 wait:false 不阻塞（麦克风可以立即打开），warm() 会触发热身
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const { petReasoningSelection } = await import(pathToFileURL(path.join(root, 'pet', 'lib', 'xiaohan.js')).href)
const { createXiaohanSpeech } = await import(pathToFileURL(path.join(root, 'pet', 'lib', 'xiaohan-voice.js')).href)

assert.deepEqual(
  petReasoningSelection({ provider: 'deepseek-account', model: 'deepseek-flash', reasoningEffort: 'high' }),
  { provider: 'deepseek-account', model: 'deepseek-flash', reasoningEffort: 'off' },
)
assert.equal(
  petReasoningSelection({ provider: 'deepseek-account', model: 'deepseek-v4-pro', reasoningEffort: 'high' }).reasoningEffort,
  'high',
)
assert.equal(petReasoningSelection(null), undefined)

let prepared = 0
const provider = { id: 'sensevoice-local', name: 'SenseVoice', preparation: { phase: 'standby' } }
const service = {
  snapshot: () => ({ providers: [provider] }),
  prepare: () => { prepared += 1 },
  resolve: () => ({}),
  transcribe: async () => ({ text: 'ok' }),
}
const speech = createXiaohanSpeech({ get: (name) => (name === 'speechToText' ? service : undefined) }, {})
const startedAt = Date.now()
const fastStatus = await speech.status({ prepare: true, wait: false })
const elapsed = Date.now() - startedAt
assert.equal(prepared, 1, 'wait:false should still trigger prepare')
assert.ok(elapsed < 200, 'wait:false should not block on provider preparation: ' + elapsed + 'ms')
assert.equal(fastStatus.available, true)
assert.equal(fastStatus.phase, 'standby')

provider.preparation = { phase: 'ready' }
const readyStatus = await speech.status({ prepare: true })
assert.equal(readyStatus.ready, true)

provider.preparation = { phase: 'standby' }
assert.equal(speech.warm(), true)
assert.equal(prepared, 2)

console.log('ALL LATENCY HELPER TESTS PASSED')
