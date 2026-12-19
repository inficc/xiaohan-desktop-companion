// 从正在运行的桌面壳发现本地桥端口和一次性令牌，再用隐藏 Electron 页面生成
// 使用虚构数据的公开演示截图。不会读取或保存真实聊天内容，也不会操作当前桌面壳。
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { execFileSync, spawnSync } = require('node:child_process')

const root = path.resolve(__dirname, '..')
const home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
const shellFile = path.join(home, 'xiaohan-pet', 'shell.json')
const electron = process.env.XIAOHAN_ELECTRON_EXE || path.join(root, 'shell', 'electron', 'node_modules', 'electron', 'dist', 'electron.exe')
const entry = path.join(__dirname, 'capture-demo-screenshots.cjs')
const outDir = process.argv[2] ? path.resolve(process.argv[2]) : path.join(root, 'docs', 'assets', 'screenshots')

const port = Number(process.env.XH_BRIDGE_PORT) || JSON.parse(fs.readFileSync(shellFile, 'utf8')).port
let token = process.env.XH_BRIDGE_TOKEN || ''
if (!token) {
  const out = execFileSync('powershell.exe', [
    '-NoProfile',
    '-Command',
    "Get-CimInstance Win32_Process -Filter \"Name='electron.exe'\" | Select-Object -ExpandProperty CommandLine",
  ], { encoding: 'utf8' })
  const line = out.split(/\r?\n/).find((item) => /xiaohan\\shell\\app/i.test(item) && /--token=/i.test(item)) || ''
  const match = line.match(/--token=([a-f0-9]+)/i)
  token = match ? match[1] : ''
}
if (!port || !token) {
  console.error('cannot discover running shell bridge port/token')
  process.exit(1)
}

const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE
const result = spawnSync(electron, [
  '--no-sandbox',
  entry,
  '--bridge=http://127.0.0.1:' + port,
  '--token=' + token,
  '--out=' + outDir,
], { encoding: 'utf8', env, timeout: 90000 })

if (result.stdout) process.stdout.write(result.stdout)
if (result.status !== 0 || !/DEMO_SCREENSHOTS_OK/.test(result.stdout || '')) {
  if (result.stderr) process.stderr.write(result.stderr)
  console.error('demo screenshot capture failed' + (result.error ? ': ' + result.error.message : ''))
  process.exit(result.status || 1)
}

