// 公开发布前的只读自检：核对候选文件、必需材料、忽略规则、敏感模式和 Markdown 链接。
// 不依赖 DSH/Electron，可在普通 Node 环境与干净验收环境中直接运行。
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const errors = []

function git(args, options = {}) {
  return execFileSync('git', args, {
    cwd: root,
    encoding: options.encoding ?? 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
}

function listNul(args) {
  const raw = execFileSync('git', args, { cwd: root, encoding: 'buffer', stdio: ['ignore', 'pipe', 'pipe'] })
  return raw.toString('utf8').split('\0').filter(Boolean)
}

let candidateFiles = []
let gitSummary = null
try {
  const tracked = listNul(['ls-files', '-z'])
  const untracked = listNul(['ls-files', '--others', '--exclude-standard', '-z'])
  candidateFiles = [...new Set([...tracked, ...untracked])].sort()
  const branch = git(['branch', '--show-current']).trim()
  const staged = listNul(['diff', '--cached', '--name-only', '-z']).length
  const remotes = git(['remote']).trim() ? git(['remote']).trim().split(/\r?\n/).length : 0
  let commits = 0
  try { commits = Number(git(['rev-list', '--count', '--all']).trim()) || 0 } catch { commits = 0 }
  gitSummary = { branch, staged, commits, remotes }
} catch (error) {
  errors.push('git repository check failed: ' + String(error?.message || error))
}

const requiredFiles = [
  '.gitignore',
  'LICENSE',
  'README.md',
  'THIRD_PARTY_NOTICES.md',
  'CHANGELOG.md',
  'CONTRIBUTING.md',
  'SECURITY.md',
  'docs/ARCHITECTURE.md',
  'docs/DEVELOPMENT.md',
  'docs/PRIVACY_AND_DATA.md',
  'docs/RELEASE_CHECKLIST.md',
  'docs/CLEAN_ENVIRONMENT_ACCEPTANCE.md',
  'docs/COMMIT_CANDIDATES.md',
  'pet/package.json',
  'pet/requirements-tts.txt',
  'shell/electron/package-lock.json',
  'licenses/README.md',
]
for (const rel of requiredFiles) {
  if (!existsSync(join(root, rel))) errors.push('missing required file: ' + rel)
}

const forbidden = candidateFiles.filter((rel) => /^(HANDOVER\.md|STATUS\.md|runtime\/|research\/|upstream\/|py\/|\.npm-cache\/|shell\/userdata\/|shell\/electron\/node_modules\/|tools\/asar\/node_modules\/|pet\/vendor\/py\/|pet\/pets\/haru\/|node_modules\/)/.test(rel))
for (const rel of forbidden) errors.push('ignored path entered candidate set: ' + rel)

const patterns = [
  ['private-address', new RegExp(String.fromCodePoint(0x8d85, 0x54e5))],
  ['owner-private-name', new RegExp(String.fromCodePoint(0x5c0f, 0x8d70, 0x53ec))],
  ['local-user-path', /[A-Za-z]:[\\/]Users[\\/](?!<|%|\$env)[^\\/\s"'`]+/i],
  ['local-project-path', /[A-Za-z]:[\\/]DeepSeek Harness/i],
  ['local-soft-path', /[A-Za-z]:[\\/]soft[\\/]/i],
  ['session-id', new RegExp('4e8e' + '507b', 'i')],
  ['user-id', /usr_[a-f0-9]{16,}/i],
  ['secret-prefix', new RegExp('(?:sk-' + '[A-Za-z0-9_-]{16,}|ghp_' + '[A-Za-z0-9]{20,}|github_' + 'pat_)')],
  ['private-key', /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
]

const binaryExt = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.wav', '.mp3', '.ogg', '.moc3', '.pyd', '.exe', '.ico'])
let textFilesScanned = 0
let candidateBytes = 0
for (const rel of candidateFiles) {
  const full = join(root, rel)
  if (!existsSync(full)) continue
  const bytes = statSync(full).size
  candidateBytes += bytes
  if (binaryExt.has(extname(rel).toLowerCase())) continue
  const buffer = readFileSync(full)
  if (buffer.subarray(0, 8192).includes(0)) continue
  textFilesScanned += 1
  const lines = buffer.toString('utf8').split(/\r?\n/)
  for (let index = 0; index < lines.length; index += 1) {
    for (const [name, pattern] of patterns) {
      if (pattern.test(lines[index])) errors.push(`${rel}:${index + 1} [${name}]`)
    }
  }
}

let packageCheck = null
try {
  const pkg = JSON.parse(readFileSync(join(root, 'pet', 'package.json'), 'utf8'))
  packageCheck = {
    name: pkg.name,
    version: pkg.version,
    license: pkg.license,
    repository: pkg.repository?.url || '',
  }
  if (pkg.license !== 'MIT') errors.push('pet/package.json license must be MIT')
  if (pkg.repository?.url !== 'git+https://github.com/inficc/xiaohan-desktop-companion.git') {
    errors.push('pet/package.json repository URL is not the confirmed target')
  }
} catch (error) {
  errors.push('pet/package.json parse failed: ' + String(error?.message || error))
}

const markdownFiles = [
  'README.md',
  'CHANGELOG.md',
  'CONTRIBUTING.md',
  'SECURITY.md',
  'THIRD_PARTY_NOTICES.md',
  ...candidateFiles.filter((rel) => /^docs\/[^/]+\.md$/.test(rel) || /^licenses\/[^/]+\.md$/.test(rel)),
]
let markdownLinks = 0
let missingLinks = 0
for (const rel of markdownFiles) {
  const full = join(root, rel)
  if (!existsSync(full)) continue
  const text = readFileSync(full, 'utf8')
  const targets = [
    ...Array.from(text.matchAll(/\[[^\]]*\]\(([^)]+)\)/g), (match) => match[1]),
    ...Array.from(text.matchAll(/<img\b[^>]*\bsrc=["']([^"']+)["']/gi), (match) => match[1]),
  ]
  for (let target of targets) {
    target = String(target).trim().split('#')[0]
    if (!target || /^(https?:|mailto:|data:)/i.test(target)) continue
    target = target.replace(/^<|>$/g, '')
    markdownLinks += 1
    if (!existsSync(resolve(dirname(full), decodeURIComponent(target)))) {
      missingLinks += 1
      errors.push(`missing Markdown link in ${rel}: ${target}`)
    }
  }
}

const ignoreTargets = [
  'HANDOVER.md',
  'STATUS.md',
  'shell/userdata',
  'shell/electron/node_modules',
  'pet/vendor/py',
  'pet/pets/haru',
  'research',
  'upstream',
  'runtime',
  '.npm-cache',
]
const ignoreChecks = []
for (const rel of ignoreTargets) {
  if (!existsSync(join(root, rel))) continue
  let ignored = false
  try {
    execFileSync('git', ['check-ignore', '-q', rel], { cwd: root, stdio: 'ignore' })
    ignored = true
  } catch { ignored = false }
  ignoreChecks.push({ path: rel, ignored })
  if (!ignored) errors.push('required ignore rule is missing: ' + rel)
}

const result = {
  ok: errors.length === 0,
  generatedAt: new Date().toISOString(),
  project: {
    repository: packageCheck?.repository || '',
    license: packageCheck?.license || '',
  },
  git: gitSummary,
  candidates: {
    files: candidateFiles.length,
    sizeMB: Number((candidateBytes / 1048576).toFixed(2)),
    textFilesScanned,
  },
  markdown: { files: markdownFiles.length, checkedLinks: markdownLinks, missingLinks },
  ignoreChecks,
  errors,
}

console.log(JSON.stringify(result, null, 2))
if (!result.ok) process.exitCode = 1
