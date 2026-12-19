// Read a line range from a file inside app.asar (run via ELECTRON_RUN_AS_NODE).
const fs = require('node:fs')
const path = require('node:path')
const file = process.argv[2]
const start = Number(process.argv[3])
const end = Number(process.argv[4])
const text = fs.readFileSync(file, 'utf8')
const lines = text.split(/\r?\n/)
for (let i = start; i <= end && i <= lines.length; i++) {
  console.log(String(i) + ': ' + lines[i - 1])
}
