import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createXiaohanTts } from '../pet/lib/xiaohan-tts.js'

const tempHome = mkdtempSync(join(tmpdir(), 'xiaohan-tts-test-'))
const t = createXiaohanTts({
  pythonPath: process.env.XIAOHAN_PYTHON,
  home: tempHome,
  note: (message) => console.log('NOTE', message),
})

try {
  const result = await t.synthesize('你好，我是小涵。这是一条语音合成测试。')
  console.log('tts result', {
    ok: result.ok,
    bytes: result.bytes,
    voice: result.voice,
    cached: result.cached,
    error: result.error && String(result.error).slice(0, 200),
  })
  if (!result.ok) process.exitCode = 1
} finally {
  t.dispose()
  rmSync(tempHome, { recursive: true, force: true })
}
