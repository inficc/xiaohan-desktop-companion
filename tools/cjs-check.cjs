// CommonJS syntax check via vm.Script (no execution).
const fs = require('node:fs')
const vm = require('node:vm')
const file = process.argv[2]
try {
  const source = fs.readFileSync(file, 'utf8')
  new vm.Script(source, { filename: file })
  console.log('CJS SYNTAX OK: ' + file)
} catch (error) {
  console.error('CJS SYNTAX ERROR: ' + (error && error.message))
  process.exitCode = 1
}
