// Usage (through ELECTRON_RUN_AS_NODE with DSH's Electron):
//   node asar-search.cjs <package-name> <regexp> [maxHits]
// Searches text source/declaration files in one @deepseek-ai package, read-only.
const fs = require('node:fs')
const path = require('node:path')

const base = path.dirname(process.env.DSH_INSTALL_DIR)
const pkg = process.argv[2]
const pattern = new RegExp(process.argv[3], 'i')
const maxHits = Number(process.argv[4] || 60)
const root = path.join(base, pkg)
const exts = new Set(['.ts', '.js', '.mjs', '.cjs', '.json', '.md', '.d.ts'])
let hits = 0
let files = 0

function walk(dir, depth) {
  if (depth > 5 || hits >= maxHits) return
  let entries
  try { entries = fs.readdirSync(dir, { withFileTypes: true }) } catch { return }
  for (const entry of entries) {
    if (hits >= maxHits) return
    if (entry.name === 'node_modules' || entry.name === '.git') continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) { walk(full, depth + 1); continue }
    if (![...exts].some((ext) => entry.name.endsWith(ext))) continue
    let stat
    try { stat = fs.statSync(full) } catch { continue }
    if (stat.size > 2 * 1024 * 1024) continue
    files++
    let text
    try { text = fs.readFileSync(full, 'utf8') } catch { continue }
    const lines = text.split(/\r?\n/)
    for (let i = 0; i < lines.length && hits < maxHits; i++) {
      if (!pattern.test(lines[i])) continue
      hits++
      console.log(`${path.relative(root, full)}:${i + 1}: ${lines[i].slice(0, 500)}`)
    }
  }
}

console.log(`# ${pkg} (${root})`)
walk(root, 0)
console.log(`# ${files} files scanned; ${hits} hits${hits >= maxHits ? ' (limit)' : ''}`)
