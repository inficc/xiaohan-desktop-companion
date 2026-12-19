// Run with DSH's own Electron binary in ELECTRON_RUN_AS_NODE mode so that
// require('node:fs') can read inside app.asar. Read-only exploration helper.
const fs = require('node:fs')
const path = require('node:path')

const root = process.env.DSH_INSTALL_DIR
console.log('electron', process.versions.electron || '(not electron)', 'node', process.versions.node)
console.log('root', root)
// DSH_INSTALL_DIR is the @deepseek-ai/dsh package itself; sibling packages are
// one directory up.
const base = path.dirname(root)
const entries = fs.readdirSync(base)
const filters = (process.argv[2] || 'session|speech|voice|client-module|desktop|ui-session').split('|').map((s) => new RegExp(s, 'i'))
for (const name of entries) {
  if (filters.some((re) => re.test(name))) console.log(name)
}
