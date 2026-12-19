// Parse-check an ESM file via dynamic import; a SyntaxError means broken syntax,
// any other error (missing dependency etc.) means the syntax parsed fine.
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const target = path.resolve(process.argv[2])
import(pathToFileURL(target).href)
  .then(() => console.log('SYNTAX OK (imported clean)'))
  .catch((error) => {
    const name = error && error.name
    if (name === 'SyntaxError') {
      console.error('SYNTAX ERROR: ' + error.message)
      process.exitCode = 1
    } else {
      console.log('SYNTAX OK (parsed; import stopped at: ' + name + ': ' + (error && error.message))
    }
  })
