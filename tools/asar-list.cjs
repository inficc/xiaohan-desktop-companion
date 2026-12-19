// Read-only directory listing inside app.asar, run via ELECTRON_RUN_AS_NODE.
const fs = require('node:fs')
const dir = process.argv[2]
try {
  const entries = fs.readdirSync(dir, { withFileTypes: true })
  for (const entry of entries.slice(0, 500)) console.log((entry.isDirectory() ? 'd ' : 'f ') + entry.name)
} catch (error) {
  console.error('ERR ' + String(error && error.message ? error.message : error))
  process.exitCode = 1
}
